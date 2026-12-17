"""Persistent per-file skill/plugin scan cache with explicit safe verdicts."""

from __future__ import annotations

import json
import os
from collections import defaultdict
from collections.abc import Iterable, Sequence
from datetime import datetime, timezone
from pathlib import Path
from threading import Lock
from typing import Any
from uuid import uuid4

from toollens.analyzers.skills_plugins import (
    _RULE_FILES,
    _SCRIPT_SUFFIXES,
    _SHELL_SUFFIXES,
    _iter_scannable_files,
    discover_skill_and_plugin_roots,
    scan_skills_and_plugins,
)
from toollens.core.config import get_toollens_dir, read_text_utf8_sig
from toollens.core.scoring import compute_risk_score

_CACHE_LOCK = Lock()
_JSON_NAMES = frozenset({"plugin.json", "settings.json", "hooks.json", "mcp.json", ".mcp.json", "config.toml"})
_SEV_ORDER = {"critical": 4, "high": 3, "medium": 2, "low": 1, "info": 0}


def get_skill_cache_path() -> Path:
    """Return ~/.toollens/skill_cache.json."""
    return get_toollens_dir() / "skill_cache.json"


def classify_client(raw_path: str) -> str:
    low = raw_path.replace("\\", "/").lower()
    for key, marker in (
        ("antigravity", "/.gemini/"),
        ("claude", "/.claude"),
        ("codex", "/.codex/"),
        ("cursor", "/.cursor"),
        ("windsurf", ".windsurf"),
        ("copilot", "copilot-instructions"),
    ):
        if marker in low:
            return key
    if "antigravity" in low:
        return "antigravity"
    if "claude.md" in low:
        return "claude"
    if "agents.md" in low:
        return "codex"
    return "custom"


def classify_kind(raw_path: str, section: str = "") -> str:
    low = raw_path.replace("\\", "/").lower()
    sec = section.lower()
    if "hook" in sec or "hooks.json" in low or low.endswith("settings.json"):
        return "hook"
    if "plugin" in low or "mcp.json" in low or low.endswith("config.toml"):
        return "plugin"
    if low.endswith((".md", ".mdc", ".cursorrules", ".windsurfrules")):
        return "skill" if "skill" in low else "rule"
    return "skill"


def is_scannable(path: Path) -> bool:
    """Return True if skills_plugins would analyze this file by name/suffix."""
    name, suffix = path.name.lower(), path.suffix.lower()
    return (
        name in _RULE_FILES
        or name in _JSON_NAMES
        or suffix == ".mdc"
        or suffix in _SHELL_SUFFIXES
        or suffix in _SCRIPT_SUFFIXES
    )


def _load_cache() -> dict[str, Any]:
    path = get_skill_cache_path()
    if not path.is_file():
        return {}
    try:
        data = json.loads(read_text_utf8_sig(path))
        return data if isinstance(data, dict) else {}
    except (OSError, json.JSONDecodeError):
        return {}


def _save_cache(cache: dict[str, Any]) -> None:
    path = get_skill_cache_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f"{path.name}.{os.getpid()}.{uuid4().hex}.tmp")
    try:
        tmp.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
        os.replace(tmp, path)
    finally:
        if tmp.exists():
            tmp.unlink(missing_ok=True)


def _item_name(path: Path) -> str:
    return path.parent.name if path.name.lower() == "skill.md" else path.name


def _scan_one(path: Path, now_iso: str, stat: os.stat_result) -> dict[str, Any]:
    res = scan_skills_and_plugins([path], include_defaults=False)
    client = classify_client(str(path))
    findings: list[dict[str, Any]] = []
    sev_pool = []
    for f in res.skill_findings:
        item = f.model_dump(mode="json")
        item["client"], item["kind"] = client, classify_kind(f.skill_path, f.section)
        findings.append(item)
        sev_pool.append(f)
    for f in res.findings:
        item = f.model_dump(mode="json")
        item["client"], item["kind"] = client, "script"
        findings.append(item)
        sev_pool.append(f)
    score, verdict = compute_risk_score(sev_pool, files_scanned=max(res.files_scanned, 1))
    verdict_value = "safe" if not findings else verdict.value
    return {
        "mtime_ns": stat.st_mtime_ns,
        "size": stat.st_size,
        "scanned_at": now_iso,
        "client": client,
        "kind": classify_kind(str(path)),
        "name": _item_name(path),
        "verdict": verdict_value,
        "score": score if findings else 0.0,
        "findings": findings,
        "extra_paths": [p for p in res.discovered_paths if Path(p).resolve() != path.resolve()],
    }


def _enumerate_files(roots: Iterable[Path]) -> list[Path]:
    seen: set[Path] = set()
    out: list[Path] = []
    for root in roots:
        if not root.exists():
            continue
        for f in _iter_scannable_files(root):
            try:
                rp = f.resolve()
            except OSError:
                continue
            if rp not in seen and is_scannable(rp):
                seen.add(rp)
                out.append(rp)
    return out


def run_cached_discovery(
    *,
    workspace: Path | None = None,
    paths: Sequence[Path] | None = None,
    force: bool = False,
    refresh: bool = False,
) -> dict[str, Any]:
    """Scan skills/plugins/hooks/rules, reusing cached verdicts for unchanged (mtime_ns, size) files."""
    roots = [Path(p).expanduser() for p in paths] if paths else discover_skill_and_plugin_roots(workspace=workspace)
    files = _enumerate_files(roots)
    now_iso = datetime.now(timezone.utc).isoformat()
    items: list[dict[str, Any]] = []
    cached_count = rescanned_count = 0
    latest_scan = ""

    with _CACHE_LOCK:
        cache = _load_cache()
        dirty = False
        for f in files:
            key = str(f)
            try:
                st = f.stat()
            except OSError:
                continue
            entry = cache.get(key)
            hit = (
                not force
                and isinstance(entry, dict)
                and entry.get("mtime_ns") == st.st_mtime_ns
                and entry.get("size") == st.st_size
            )
            if hit:
                cached_count += 1
            else:
                entry = _scan_one(f, now_iso, st)
                cache[key] = entry
                rescanned_count += 1
                dirty = True
            latest_scan = max(latest_scan, str(entry.get("scanned_at", "")))
            findings = entry.get("findings", [])
            top = max((_SEV_ORDER.get(str(x.get("severity")), 0) for x in findings), default=-1)
            items.append(
                {
                    "path": key,
                    "client": entry["client"],
                    "kind": entry["kind"],
                    "name": entry["name"],
                    "verdict": entry["verdict"],
                    "risk_level": entry["verdict"],
                    "score": entry.get("score"),
                    "finding_count": len(findings),
                    "max_severity": next((k for k, v in _SEV_ORDER.items() if v == top), None),
                    "findings": findings,
                    "cached": bool(hit),
                    "scanned_at": entry.get("scanned_at"),
                }
            )
        if refresh:
            live = {str(f) for f in files}
            stale = [k for k in cache if k not in live] if not paths else []
            for k in stale:
                del cache[k]
                dirty = True
        if dirty:
            _save_cache(cache)

    grouped: dict[str, dict[str, list[str]]] = defaultdict(lambda: defaultdict(list))
    skill_findings: list[dict[str, Any]] = []
    script_findings: list[dict[str, Any]] = []
    for it in items:
        grouped[it["client"]][it["kind"]].append(it["path"])
        for fd in it["findings"]:
            (script_findings if fd.get("kind") == "script" else skill_findings).append(fd)

    return {
        "items": items,
        "files_scanned": len(items),
        "cached_count": cached_count,
        "rescanned_count": rescanned_count,
        "scanned_at": latest_scan or now_iso,
        "discovered_paths": [it["path"] for it in items],
        "grouped": {c: dict(k) for c, k in grouped.items()},
        "skill_findings": skill_findings,
        "findings": script_findings,
    }
