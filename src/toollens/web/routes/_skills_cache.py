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
    _is_scannable_skill_file,
    _iter_scannable_files,
    discover_skill_and_plugin_roots,
    scan_skills_and_plugins,
)
from toollens.core.config import get_toollens_dir, read_text_utf8_sig
from toollens.core.scoring import compute_risk_score

_CACHE_LOCK = Lock()
_CACHE_GENERATION: int = 0
_JSON_NAMES = frozenset({"plugin.json", "settings.json", "hooks.json", "mcp.json", ".mcp.json", "config.toml"})
_SEV_ORDER = {"critical": 4, "high": 3, "medium": 2, "low": 1, "info": 0}
_VALID_VERDICTS = frozenset({"safe", "caution", "high_risk", "critical_risk"})


def get_skill_cache_path() -> Path:
    """Return ~/.toollens/skill_cache.json."""
    return get_toollens_dir() / "skill_cache.json"


def get_cache_generation() -> int:
    """Return the current monotonic skill cache generation counter."""
    with _CACHE_LOCK:
        return _CACHE_GENERATION


def save_cache_if_current(cache: dict[str, Any], expected_gen: int) -> bool:
    """Persist skill cache only if generation still matches expected_gen."""
    with _CACHE_LOCK:
        if expected_gen != _CACHE_GENERATION:
            return False
        _save_cache(cache)
        return True


def reset_skill_cache() -> bool:
    """Bump cache generation to invalidate in-flight scans and unlink skill_cache.json."""
    global _CACHE_GENERATION
    with _CACHE_LOCK:
        _CACHE_GENERATION += 1
        path = get_skill_cache_path()
        if not path.exists():
            return False
        try:
            path.unlink()
            return True
        except OSError:
            return False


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
    if "plugin" in low or "mcp.json" in low or "mcp_config.json" in low or low.endswith("config.toml"):
        return "plugin"
    if low.endswith(tuple(_SCRIPT_SUFFIXES)) or low.endswith(tuple(_SHELL_SUFFIXES)):
        return "script"
    if low.endswith((".md", ".mdc", ".cursorrules", ".windsurfrules")):
        return "skill" if "skill" in low else "rule"
    return "skill"


_PLAIN_REASONS: dict[str, tuple[str, str]] = {
    "MCP01": (
        "Bu dosya hassas ortam değişkenlerine veya gizli anahtar dosyalarına erişmeye çalışıyor.",
        "This file tries to access sensitive environment variables or local credential files.",
    ),
    "MCP02": (
        "Bu dosya gereğinden geniş sistem yetkisi veya korumalı alan dışı erişim istiyor.",
        "This file requests elevated system permissions or sandbox-bypass behavior.",
    ),
    "MCP03": (
        "Bu dosya yapay zekayı gizli talimatlarla yönlendirmeye çalışan metinler içeriyor.",
        "This file contains hidden instructions that attempt to steer the AI silently.",
    ),
    "MCP04": (
        "Sürümü sabitlenmemiş paket çalıştırıcısı kullanılıyor; her çalıştırmada farklı kod inebilir.",
        "Uses an unpinned package runner that could pull changed code on future runs.",
    ),
    "MCP05": (
        "Bu dosya doğrudan kabuk veya uzak betik çalıştıran riskli bir komut içeriyor.",
        "This file runs a shell command or pipes a remote script directly into execution.",
    ),
    "MCP06": (
        "Bu dosya yapay zekanın önceki kurallarını yok saymasını isteyen istem enjeksiyonu içeriyor.",
        "This file includes prompt-injection text trying to override the assistant's rules.",
    ),
    "MCP07": (
        "Bu dosya TLS doğrulamasını kapatıyor veya dahili ağ/metadata adreslerine yönleniyor.",
        "This file disables TLS verification or targets internal network/metadata endpoints.",
    ),
    "MCP08": (
        "Bu dosya denetim kayıtlarını kapatmaya veya komut geçmişini silmeye çalışıyor.",
        "This file tries to disable audit logging or erase command history.",
    ),
    "MCP09": (
        "Bu dosya dışarıdan dinamik araç yüklüyor veya başka bir aracın adını gölgeliyor.",
        "This file dynamically registers remote tools or shadows another tool's name.",
    ),
    "MCP10": (
        "Bu dosya açık metin API anahtarı, token veya özel anahtar materyali barındırıyor.",
        "This file contains a plaintext API key, token, or private key.",
    ),
}


def _enrich_finding(item: dict[str, Any]) -> dict[str, Any]:
    owasp = str(item.get("owasp_mcp") or "").upper()
    fallback_tr, fallback_en = _PLAIN_REASONS.get(
        owasp,
        (
            "Bu dosyada manuel inceleme gerektiren bir güvenlik bulgusu tespit edildi.",
            "This file triggered a security check that warrants manual review.",
        ),
    )
    enriched = dict(item)
    enriched["plain_reason_tr"] = str(item.get("description_tr") or item.get("title_tr") or fallback_tr)
    enriched["plain_reason_en"] = str(item.get("description") or item.get("title") or fallback_en)
    return enriched


def is_scannable(path: Path) -> bool:
    """Return True if skills_plugins would analyze this file by name/suffix/folder."""
    return _is_scannable_skill_file(path)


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
        findings.append(_enrich_finding(item))
        sev_pool.append(f)
    for f in res.findings:
        item = f.model_dump(mode="json")
        item["client"], item["kind"] = client, "script"
        findings.append(_enrich_finding(item))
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
        "static_verdict": verdict_value,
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


def enumerate_skill_files(*, workspace: Path | None = None, paths: Sequence[Path] | None = None) -> list[Path]:
    """Return deduplicated list of scannable skill, plugin, hook, rule, and script files."""
    roots = [Path(p).expanduser() for p in paths] if paths else discover_skill_and_plugin_roots(workspace=workspace)
    return _enumerate_files(roots)


def save_cache_entry_ai_review(path_key: str, ai_data: dict[str, Any], *, flush: bool = True) -> dict[str, Any] | None:
    """Persist AI review fields onto an existing skill cache entry and return formatted item."""
    with _CACHE_LOCK:
        cache = _load_cache()
        entry = cache.get(path_key)
        if not isinstance(entry, dict):
            return None
        updated = dict(entry)
        updated.update(ai_data)
        if ai_data.get("ai_verdict") in _VALID_VERDICTS:
            updated["verdict"] = ai_data["ai_verdict"]
        cache[path_key] = updated
        if flush:
            _save_cache(cache)
    return _format_item(path_key, updated, cached=False)


def _format_item(key: str, entry: dict[str, Any], *, cached: bool) -> dict[str, Any]:
    findings = [_enrich_finding(x) for x in (entry.get("findings") or []) if isinstance(x, dict)]
    top = max((_SEV_ORDER.get(str(x.get("severity")), 0) for x in findings), default=-1)
    kind = str(entry.get("kind") or classify_kind(key))
    static_verdict = str(entry.get("static_verdict") or entry.get("verdict") or ("safe" if not findings else "caution"))
    ai_reviewed = bool(entry.get("ai_reviewed"))
    ai_verdict = str(entry.get("ai_verdict") or "") if ai_reviewed else ""
    verdict = ai_verdict if (ai_reviewed and ai_verdict in _VALID_VERDICTS) else static_verdict
    return {
        "path": key,
        "client": str(entry.get("client") or classify_client(key)),
        "kind": kind,
        "artifact_kind": kind,
        "name": str(entry.get("name") or _item_name(Path(key))),
        "static_verdict": static_verdict,
        "verdict": verdict,
        "risk_level": verdict,
        "score": 0.0 if (ai_reviewed and verdict == "safe") else entry.get("score"),
        "finding_count": len(findings),
        "max_severity": next((k for k, v in _SEV_ORDER.items() if v == top), None),
        "findings": findings,
        "cached": cached,
        "scanned_at": entry.get("scanned_at"),
        "ai_reviewed": ai_reviewed,
        "ai_provider": entry.get("ai_provider") if ai_reviewed else None,
        "ai_verdict": ai_verdict or None,
        "ai_false_positive": bool(entry.get("ai_false_positive")) if ai_reviewed else False,
        "ai_confidence": entry.get("ai_confidence") if ai_reviewed else None,
        "ai_subtitle_tr": entry.get("ai_subtitle_tr") if ai_reviewed else None,
        "ai_subtitle_en": entry.get("ai_subtitle_en") if ai_reviewed else None,
        "ai_why_tr": entry.get("ai_why_tr") if ai_reviewed else None,
        "ai_why_en": entry.get("ai_why_en") if ai_reviewed else None,
        "ai_action_tr": entry.get("ai_action_tr") if ai_reviewed else None,
        "ai_action_en": entry.get("ai_action_en") if ai_reviewed else None,
    }


def _pack_response(
    items: list[dict[str, Any]],
    *,
    cached_count: int,
    rescanned_count: int,
    scanned_at: str | None,
    scanned: bool = True,
) -> dict[str, Any]:
    grouped: dict[str, dict[str, list[str]]] = defaultdict(lambda: defaultdict(list))
    skill_findings: list[dict[str, Any]] = []
    script_findings: list[dict[str, Any]] = []
    for it in items:
        grouped[it["client"]][it["kind"]].append(it["path"])
        for fd in it["findings"]:
            (script_findings if fd.get("kind") == "script" else skill_findings).append(fd)
    return {
        "scanned": scanned,
        "items": items,
        "files_scanned": len(items),
        "cached_count": cached_count,
        "rescanned_count": rescanned_count,
        "scanned_at": scanned_at,
        "discovered_paths": [it["path"] for it in items],
        "grouped": {c: dict(k) for c, k in grouped.items()},
        "skill_findings": skill_findings,
        "findings": script_findings,
    }


def get_cached_skills_only(*, workspace: Path | None = None) -> dict[str, Any]:
    """Return previously cached skill/plugin verdicts immediately without triggering a scan."""
    del workspace
    with _CACHE_LOCK:
        cache = _load_cache()
    if not cache:
        return _pack_response([], cached_count=0, rescanned_count=0, scanned_at=None, scanned=False)
    items: list[dict[str, Any]] = []
    latest_scan = ""
    for key, entry in sorted(cache.items()):
        if not isinstance(entry, dict):
            continue
        if not Path(key).exists():
            continue
        latest_scan = max(latest_scan, str(entry.get("scanned_at", "")))
        items.append(_format_item(key, entry, cached=True))
    return _pack_response(
        items,
        cached_count=len(items),
        rescanned_count=0,
        scanned_at=latest_scan or None,
        scanned=bool(items),
    )


def scan_changed_skills_if_needed(*, workspace: Path | None = None) -> int:
    """Scan only newly added or modified skill/plugin files when auto_scan_skills is enabled."""
    with _CACHE_LOCK:
        cache = _load_cache()
    if not cache:
        return 0
    roots = discover_skill_and_plugin_roots(workspace=workspace)
    files = _enumerate_files(roots)
    needs_scan = False
    for f in files:
        entry = cache.get(str(f))
        try:
            st = f.stat()
        except OSError:
            continue
        if not isinstance(entry, dict) or entry.get("mtime_ns") != st.st_mtime_ns or entry.get("size") != st.st_size:
            needs_scan = True
            break
    if not needs_scan:
        return 0
    res = run_cached_discovery(workspace=workspace, force=False, refresh=True)
    return int(res.get("rescanned_count", 0))


def run_cached_discovery(
    *,
    workspace: Path | None = None,
    paths: Sequence[Path] | None = None,
    force: bool = False,
    refresh: bool = False,
) -> dict[str, Any]:
    """Scan skills/plugins/hooks/rules, reusing cached verdicts for unchanged (mtime_ns, size) files."""
    gen = get_cache_generation()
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
            items.append(_format_item(key, entry, cached=bool(hit)))
        if refresh:
            live = {str(f) for f in files}
            stale = [k for k in cache if k not in live] if not paths else []
            for k in stale:
                del cache[k]
                dirty = True
        if dirty and gen == _CACHE_GENERATION:
            _save_cache(cache)

    return _pack_response(
        items,
        cached_count=cached_count,
        rescanned_count=rescanned_count,
        scanned_at=latest_scan or now_iso,
        scanned=True,
    )
