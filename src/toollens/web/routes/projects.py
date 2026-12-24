"""Project workspace registry and safe jailed read-only Mini-IDE routes (/api/projects)."""

from __future__ import annotations

import hashlib
import os
import re
import shlex
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from toollens.core.config import get_toollens_dir
from toollens.core.i18n import resolve_lang, verdict_label
from toollens.core.models import Finding, ScanReport, SkillFinding
from toollens.core.store import ToolLensStore
from toollens.web.state import load_web_settings

router = APIRouter(prefix="/api/projects", tags=["projects"])

_SKIP_DIRS: frozenset[str] = frozenset({
    ".git",
    "node_modules",
    ".venv",
    "__pycache__",
    "dist",
    "build",
})
_MAX_FILES = 400
_MAX_FILE_BYTES = 256 * 1024
_CACHE_KEY_RE = re.compile(r"^[a-f0-9]{16}$")
_DRIVE_ABS_RE = re.compile(r"^[A-Za-z]:")
_LINE_COL_SUFFIX_RE = re.compile(r":\d+(?::\d+)?$")
_SCRIPT_EXTS: frozenset[str] = frozenset({
    ".py", ".js", ".mjs", ".cjs", ".ts", ".mts", ".cts", ".go", ".rb", ".sh",
})
_SECRET_EXACT: frozenset[str] = frozenset({
    ".env",
    "id_rsa",
    "id_dsa",
    "id_ed25519",
    "id_ecdsa",
    "credentials.json",
    "secrets.json",
    ".npmrc",
    ".pypirc",
    ".netrc",
    ".git-credentials",
})
_SECRET_SUFFIXES: frozenset[str] = frozenset({
    ".pem",
    ".key",
    ".p12",
    ".pfx",
    ".keystore",
    ".jks",
})
_BINARY_SUFFIXES: frozenset[str] = frozenset({
    ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".bmp", ".svgz",
    ".pdf", ".zip", ".tar", ".gz", ".bz2", ".xz", ".7z",
    ".exe", ".dll", ".so", ".dylib", ".pyd", ".wasm",
    ".woff", ".woff2", ".ttf", ".otf", ".eot",
    ".mp3", ".mp4", ".wav", ".mov", ".avi",
    ".pyc", ".pyo", ".class", ".jar", ".sqlite", ".db", ".bin",
})
_LANGUAGE_BY_EXT: dict[str, str] = {
    ".py": "python",
    ".pyw": "python",
    ".js": "javascript",
    ".mjs": "javascript",
    ".cjs": "javascript",
    ".jsx": "javascript",
    ".ts": "typescript",
    ".mts": "typescript",
    ".cts": "typescript",
    ".tsx": "tsx",
    ".json": "json",
    ".jsonc": "json",
    ".toml": "toml",
    ".yaml": "yaml",
    ".yml": "yaml",
    ".md": "markdown",
    ".mdx": "markdown",
    ".rs": "rust",
    ".go": "go",
    ".sh": "bash",
    ".bash": "bash",
    ".zsh": "bash",
    ".ps1": "powershell",
    ".html": "html",
    ".htm": "html",
    ".css": "css",
    ".scss": "scss",
    ".svg": "xml",
    ".xml": "xml",
    ".sql": "sql",
    ".txt": "text",
    ".ini": "ini",
    ".cfg": "ini",
    ".conf": "ini",
    ".csv": "csv",
    ".java": "java",
    ".kt": "kotlin",
    ".c": "c",
    ".h": "c",
    ".cpp": "cpp",
    ".hpp": "cpp",
    ".cs": "csharp",
    ".rb": "ruby",
    ".php": "php",
    ".proto": "protobuf",
    ".graphql": "graphql",
    ".lock": "text",
}
_SEVERITY_RANK: dict[str, int] = {
    "info": 1,
    "low": 2,
    "medium": 3,
    "high": 4,
    "critical": 5,
}


class ProjectUpsertRequest(BaseModel):
    """Payload for POST /api/projects."""

    name: str = Field(..., min_length=1, max_length=200)
    kind: str = Field(default="directory", min_length=1, max_length=64)
    target: str = Field(..., min_length=1, max_length=2000)
    client_name: str = ""
    last_scan_id: str | None = None
    id: str | None = None


def _is_secret_file(path_or_name: str) -> bool:
    name = path_or_name.replace("\\", "/").rsplit("/", 1)[-1].lower()
    if name == ".env" or name.startswith(".env."):
        return True
    if name in _SECRET_EXACT:
        return True
    return Path(name).suffix.lower() in _SECRET_SUFFIXES


def _detect_language(path: Path) -> str:
    lower_name = path.name.lower()
    if lower_name == "dockerfile" or lower_name.startswith("dockerfile."):
        return "dockerfile"
    if lower_name == "makefile":
        return "makefile"
    return _LANGUAGE_BY_EXT.get(path.suffix.lower(), "text")


def _load_latest_report(store: ToolLensStore, project: dict[str, Any]) -> ScanReport | None:
    scan_id = project.get("last_scan_id")
    rep = store.get_scan(str(scan_id)) if scan_id else None
    if rep is None and project.get("target"):
        recent = store.list_scans(target=str(project["target"]), limit=1)
        rep = recent[0] if recent else None
    return rep


def _enrich_project(
    store: ToolLensStore,
    project: dict[str, Any],
    lang: str,
    *,
    report: ScanReport | None = None,
) -> dict[str, Any]:
    item = dict(project)
    rep = report if report is not None else _load_latest_report(store, project)
    last_scan: dict[str, Any] | None = None
    if rep is not None:
        last_scan = {
            "scan_id": rep.scan_id,
            "score": rep.score,
            "verdict": rep.verdict.value,
            "verdict_label": verdict_label(rep.verdict, lang=lang),
            "timestamp": rep.timestamp.isoformat(),
            "findings_count": len(rep.findings) + len(rep.skill_findings),
            "tools_inspected": rep.tools_inspected,
        }
    sessions = store.list_chat_sessions(project_id=str(project["id"]), limit=200)
    item["last_scan"] = last_scan
    item["chat_count"] = len(sessions)
    return item


def _resolve_project_root(
    project: dict[str, Any],
    rep: ScanReport | None,
) -> tuple[Path | None, str, str]:
    """Resolve the safe read-only root directory for a project."""
    kind = str(project.get("kind") or "").strip().lower()
    target = str(project.get("target") or "").strip()

    if kind in ("directory", "folder", "local_mcp"):
        cand = Path(target).expanduser()
        if cand.exists():
            try:
                resolved = cand.resolve()
            except OSError:
                return None, "none", ""
            if resolved.is_dir():
                return resolved, "local", str(resolved)
            if resolved.is_file() and resolved.suffix.lower() != ".zip":
                return resolved.parent, "local", str(resolved.parent)

    if kind == "github_url":
        workspaces_dir = (get_toollens_dir() / "workspaces").resolve()
        candidate_keys: list[str] = []
        if rep is not None and isinstance(rep.metadata, dict):
            meta_key = str(rep.metadata.get("workspace_cache_key") or "").strip().lower()
            if _CACHE_KEY_RE.match(meta_key):
                candidate_keys.append(meta_key)
            clone_url = str(rep.metadata.get("clone_url") or "").strip()
            if clone_url:
                computed = hashlib.sha256(clone_url.lower().encode("utf-8")).hexdigest()[:16]
                if computed not in candidate_keys:
                    candidate_keys.append(computed)
        if target:
            computed_target = hashlib.sha256(target.lower().encode("utf-8")).hexdigest()[:16]
            if computed_target not in candidate_keys:
                candidate_keys.append(computed_target)
            if not target.lower().endswith(".git"):
                computed_git = hashlib.sha256(f"{target.rstrip('/').lower()}.git".encode("utf-8")).hexdigest()[:16]
                if computed_git not in candidate_keys:
                    candidate_keys.append(computed_git)
        for key in candidate_keys:
            if not _CACHE_KEY_RE.match(key):
                continue
            cache_dir = (workspaces_dir / key).resolve()
            if cache_dir.is_relative_to(workspaces_dir) and cache_dir.is_dir():
                return cache_dir, "github_cache", str(project.get("name") or target)

    if kind == "stdio_cmd" and target:
        try:
            tokens = shlex.split(target, posix=(os.name != "nt"))
        except ValueError:
            tokens = target.split()
        for tok in tokens:
            cleaned = tok.strip("\"'")
            if not cleaned or cleaned.startswith("-"):
                continue
            cand = Path(cleaned).expanduser()
            if cand.suffix.lower() in _SCRIPT_EXTS and cand.is_file():
                try:
                    parent = cand.resolve().parent
                except OSError:
                    continue
                return parent, "script_dir", str(parent)

    return None, "none", ""


def _normalize_location_path(raw_location: str) -> str:
    loc = (raw_location or "").strip()
    if not loc:
        return ""
    loc = loc.split("#", 1)[0].strip()
    loc = _LINE_COL_SUFFIX_RE.sub("", loc)
    loc = loc.replace("\\", "/")
    while loc.startswith("./"):
        loc = loc[2:]
    return loc


def _location_matches_file(raw_location: str, rel_posix: str, root_resolved: Path) -> bool:
    loc_norm = _normalize_location_path(raw_location)
    if not loc_norm:
        return False
    rel_lower = rel_posix.lower()
    loc_lower = loc_norm.lower()
    if loc_lower == rel_lower:
        return True
    # Absolute path stored in finding location
    if loc_norm.startswith("/") or _DRIVE_ABS_RE.match(loc_norm):
        try:
            loc_res = Path(loc_norm).resolve(strict=False)
            target_res = (root_resolved / rel_posix).resolve(strict=False)
            if loc_res == target_res:
                return True
            if loc_res.is_relative_to(root_resolved):
                return loc_res.relative_to(root_resolved).as_posix().lower() == rel_lower
        except OSError:
            return False
    # Relative suffix match (only when loc_norm matches a trailing full path segment)
    if "/" in loc_lower and rel_lower.endswith("/" + loc_lower):
        return True
    if "/" not in loc_lower and Path(rel_posix).name.lower() == loc_lower and "/" not in rel_posix:
        return True
    return False


def _serialize_finding_for_file(item: Finding | SkillFinding) -> dict[str, Any]:
    if isinstance(item, Finding):
        return item.model_dump(mode="json")
    return {
        "rule_id": item.rule_id,
        "owasp_mcp": "SKILL",
        "title": item.title,
        "title_tr": item.title,
        "description": item.description,
        "description_tr": item.description,
        "remediation": item.remediation,
        "remediation_tr": item.remediation,
        "severity": item.severity.value,
        "location": item.skill_path,
        "evidence": item.evidence,
        "line_number": None,
        "source": "skill",
    }


def _repair_legacy_finding_line(finding: dict[str, Any], lines: list[str]) -> dict[str, Any]:
    """Repair legacy pre-v3.4.4 metadata findings whose line points to blank/shebang/comment/import."""
    if not lines:
        return finding
    raw_line = finding.get("line")
    evidence = str(finding.get("evidence") or "").strip()
    if len(evidence) < 4:
        return finding
    ev_low = evidence.lower()
    if isinstance(raw_line, int) and 1 <= raw_line <= len(lines):
        cur_txt = lines[raw_line - 1].strip()
        is_noise = (
            not cur_txt
            or cur_txt.startswith(("#!", "//", "/*", "*"))
            or (cur_txt.startswith("#") and not cur_txt.startswith("#<"))
            or cur_txt.startswith("import ")
        )
        if ev_low in cur_txt.lower() or not is_noise:
            return finding
    tool_name = str(finding.get("tool_name") or "").strip().lower()
    tool_anchor = 0
    if tool_name:
        for idx, ln_txt in enumerate(lines):
            if tool_name in ln_txt.lower():
                tool_anchor = idx
                break
    best: int | None = None
    fallback: int | None = None
    for idx, ln_txt in enumerate(lines):
        if ev_low in ln_txt.lower():
            if idx >= tool_anchor:
                best = idx + 1
                break
            if fallback is None:
                fallback = idx + 1
    target = best if best is not None else fallback
    if target is not None:
        updated = dict(finding)
        updated["line"] = target
        return updated
    return finding


def _collect_findings_by_path(
    rep: ScanReport | None,
    rel_posix: str,
    root_resolved: Path,
    *,
    lines: list[str] | None = None,
) -> list[dict[str, Any]]:
    if rep is None:
        return []
    matched: list[dict[str, Any]] = []
    for f in rep.findings:
        if _location_matches_file(f.location, rel_posix, root_resolved):
            item = _serialize_finding_for_file(f)
            matched.append(_repair_legacy_finding_line(item, lines) if lines else item)
    for sf in rep.skill_findings:
        if _location_matches_file(sf.skill_path, rel_posix, root_resolved):
            matched.append(_serialize_finding_for_file(sf))
    return matched


def _summarize_findings_for_file(
    all_items: list[tuple[str, str, str]],
    rel_posix: str,
    root_resolved: Path,
) -> tuple[int, str | None]:
    count = 0
    max_sev: str | None = None
    max_rank = 0
    for loc, sev, _kind in all_items:
        if _location_matches_file(loc, rel_posix, root_resolved):
            count += 1
            rank = _SEVERITY_RANK.get(sev.lower(), 0)
            if rank > max_rank:
                max_rank = rank
                max_sev = sev.lower()
    return count, max_sev


def _is_binary_file(path: Path) -> bool:
    if path.suffix.lower() in _BINARY_SUFFIXES:
        return True
    try:
        with path.open("rb") as fh:
            head = fh.read(8192)
    except OSError:
        return True
    return b"\x00" in head


def _validate_and_resolve_rel_path(root: Path, raw_rel_path: str) -> tuple[Path, str]:
    """Strictly validate and resolve a relative file path inside root."""
    root_resolved = root.resolve()
    raw = raw_rel_path or ""
    if not raw.strip():
        raise HTTPException(status_code=400, detail="File path must not be empty")
    if "\x00" in raw:
        raise HTTPException(status_code=400, detail="Invalid file path")

    normalized = raw.replace("\\", "/")
    if (
        normalized.startswith("/")
        or raw.startswith("\\")
        or _DRIVE_ABS_RE.match(raw)
        or Path(raw).is_absolute()
    ):
        raise HTTPException(status_code=400, detail="Absolute paths are not allowed")

    parts = [p for p in normalized.split("/") if p != ""]
    if not parts or any(p == ".." for p in parts) or any(p == "." for p in parts):
        raise HTTPException(status_code=400, detail="Path traversal is not allowed")

    if _is_secret_file(normalized):
        raise HTTPException(status_code=403, detail="Access to secret file is blocked for security")

    # Walk segments to catch symlink escapes before reading anything.
    cur = root
    for part in parts:
        cur = cur / part
        if cur.is_symlink():
            try:
                link_target = cur.resolve(strict=False)
            except OSError as exc:
                raise HTTPException(status_code=403, detail="Symlink escapes project root") from exc
            if not link_target.is_relative_to(root_resolved):
                raise HTTPException(status_code=403, detail="Symlink escapes project root")

    try:
        resolved = cur.resolve(strict=False)
    except OSError as exc:
        raise HTTPException(status_code=400, detail="Invalid file path") from exc

    if not resolved.is_relative_to(root_resolved):
        raise HTTPException(status_code=403, detail="Path escapes project root")

    rel_parts = resolved.relative_to(root_resolved).parts
    if any(p in _SKIP_DIRS for p in rel_parts):
        raise HTTPException(status_code=403, detail="Access to excluded directory is blocked")
    if _is_secret_file(resolved.name):
        raise HTTPException(status_code=403, detail="Access to secret file is blocked for security")
    if not resolved.is_file():
        raise HTTPException(status_code=404, detail="File not found")

    return resolved, resolved.relative_to(root_resolved).as_posix()


@router.get("")
@router.get("/")
async def list_projects(limit: int = 100) -> dict[str, Any]:
    """Return tracked projects with their latest scan summary and Copilot chat count."""
    lang = resolve_lang(config_lang=load_web_settings().lang)
    safe_limit = max(1, min(limit, 200))
    with ToolLensStore() as store:
        rows = store.list_projects(limit=safe_limit)
        enriched = [_enrich_project(store, row, lang) for row in rows]
    return {"projects": enriched, "count": len(enriched)}


@router.post("")
@router.post("/")
async def upsert_project(req: ProjectUpsertRequest) -> dict[str, Any]:
    """Create or update a project entry."""
    lang = resolve_lang(config_lang=load_web_settings().lang)
    with ToolLensStore() as store:
        row = store.upsert_project(
            name=req.name.strip(),
            kind=req.kind.strip(),
            target=req.target.strip(),
            client_name=req.client_name.strip(),
            last_scan_id=req.last_scan_id,
            project_id=req.id,
        )
        return _enrich_project(store, row, lang)


_FAMOUS_MCP_PRESETS: tuple[dict[str, str], ...] = (
    {
        "id": "official_filesystem",
        "name": "Official Filesystem MCP",
        "bench_id": "official_servers/src/filesystem",
        "repo_url": "https://github.com/modelcontextprotocol/servers/tree/main/src/filesystem",
        "desc_tr": "Model Context Protocol resmi güvenli dosya sistemi sunucusu",
        "desc_en": "Official Model Context Protocol filesystem server",
    },
    {
        "id": "official_git",
        "name": "Official Git MCP",
        "bench_id": "official_servers/src/git",
        "repo_url": "https://github.com/modelcontextprotocol/servers/tree/main/src/git",
        "desc_tr": "Model Context Protocol resmi Git depo analiz sunucusu",
        "desc_en": "Official Model Context Protocol Git repository server",
    },
    {
        "id": "playwright_mcp",
        "name": "Playwright MCP",
        "bench_id": "playwright_mcp",
        "repo_url": "https://github.com/microsoft/playwright-mcp",
        "desc_tr": "Microsoft resmi tarayıcı otomasyon MCP sunucusu",
        "desc_en": "Microsoft official browser automation MCP server",
    },
    {
        "id": "notion_mcp",
        "name": "Notion MCP",
        "bench_id": "notion_mcp",
        "repo_url": "https://github.com/makenotion/notion-mcp-server",
        "desc_tr": "Notion resmi çalışma alanı ve doküman MCP sunucusu",
        "desc_en": "Official Notion workspace and docs MCP server",
    },
    {
        "id": "github_mcp",
        "name": "GitHub MCP Server",
        "bench_id": "github_mcp",
        "repo_url": "https://github.com/github/github-mcp-server",
        "desc_tr": "GitHub resmi depo, PR ve issue MCP sunucusu",
        "desc_en": "Official GitHub repository, PR, and issue MCP server",
    },
    {
        "id": "blender_mcp",
        "name": "Blender MCP",
        "bench_id": "blender_mcp",
        "repo_url": "https://github.com/ahujasid/mcp-for-blender",
        "desc_tr": "Blender 3B sahne kontrolü (yüksek yetkili Python exec içerir)",
        "desc_en": "Blender 3D scene control (includes high-privilege Python exec)",
    },
    {
        "id": "dvmcp",
        "name": "DVMCP Vulnerable Lab",
        "bench_id": "dvmcp",
        "repo_url": "https://github.com/harishsg993010/damn-vulnerable-MCP-server",
        "desc_tr": "Kasıtlı zafiyetli eğitim ve güvenlik test MCP laboratuvarı",
        "desc_en": "Intentionally vulnerable MCP security testing lab",
    },
)


@router.get("/famous")
async def list_famous_projects() -> dict[str, Any]:
    """Return curated famous real-world MCP presets (preferring local benchmark clones)."""
    bench_root = get_toollens_dir() / "benchmarks"
    with ToolLensStore() as store:
        existing_rows = store.list_projects(limit=200)
    existing_targets = {str(r.get("target") or "").strip().lower() for r in existing_rows}
    existing_names = {str(r.get("name") or "").strip().lower() for r in existing_rows}

    presets: list[dict[str, Any]] = []
    for item in _FAMOUS_MCP_PRESETS:
        local_dir = bench_root / item["bench_id"]
        if local_dir.is_dir():
            target = str(local_dir.resolve())
            kind = "folder"
            local_cached = True
        else:
            target = item["repo_url"]
            kind = "github"
            local_cached = False
        already_added = (
            target.lower() in existing_targets
            or item["repo_url"].lower() in existing_targets
            or item["name"].lower() in existing_names
        )
        presets.append(
            {
                "id": item["id"],
                "name": item["name"],
                "bench_id": item["bench_id"],
                "repo_url": item["repo_url"],
                "target": target,
                "kind": kind,
                "local_cached": local_cached,
                "already_added": already_added,
                "desc_tr": item["desc_tr"],
                "desc_en": item["desc_en"],
            }
        )
    return {"presets": presets, "count": len(presets)}


@router.get("/{project_id}")
async def get_project_detail(project_id: str) -> dict[str, Any]:
    """Return enriched project detail, latest full ScanReport, and Mini-IDE file root info."""
    lang = resolve_lang(config_lang=load_web_settings().lang)
    with ToolLensStore() as store:
        row = store.get_project(project_id)
        if row is None:
            raise HTTPException(status_code=404, detail="Project not found")
        rep = _load_latest_report(store, row)
        enriched = _enrich_project(store, row, lang, report=rep)

    root, root_kind, root_label = _resolve_project_root(row, rep)
    latest_report: dict[str, Any] | None = None
    if rep is not None:
        latest_report = rep.model_dump(mode="json", by_alias=True)
        latest_report["verdict_label"] = verdict_label(rep.verdict, lang=lang)

    enriched["latest_report"] = latest_report
    enriched["has_files"] = root is not None
    enriched["files_root_kind"] = root_kind
    enriched["files_root_label"] = root_label
    return enriched


@router.get("/{project_id}/files")
async def list_project_files(project_id: str) -> dict[str, Any]:
    """List safe read-only text files inside a project root with finding counts."""
    with ToolLensStore() as store:
        row = store.get_project(project_id)
        if row is None:
            raise HTTPException(status_code=404, detail="Project not found")
        rep = _load_latest_report(store, row)

    root, root_kind, root_label = _resolve_project_root(row, rep)
    if root is None:
        return {
            "available": False,
            "root_label": "",
            "root_kind": "none",
            "truncated": False,
            "files": [],
        }

    root_resolved = root.resolve()
    finding_refs: list[tuple[str, str, str]] = []
    if rep is not None:
        for f in rep.findings:
            finding_refs.append((f.location, f.severity.value, "finding"))
        for sf in rep.skill_findings:
            finding_refs.append((sf.skill_path, sf.severity.value, "skill"))

    files: list[dict[str, Any]] = []
    truncated = False
    for cur_root, dirnames, filenames in os.walk(root_resolved, topdown=True, followlinks=False):
        dirnames[:] = sorted(
            d for d in dirnames
            if d not in _SKIP_DIRS and not (Path(cur_root) / d).is_symlink()
        )
        for fname in sorted(filenames):
            if len(files) >= _MAX_FILES:
                truncated = True
                break
            fpath = Path(cur_root) / fname
            if fpath.is_symlink():
                continue
            if _is_secret_file(fname):
                continue
            try:
                f_resolved = fpath.resolve()
                if not f_resolved.is_relative_to(root_resolved):
                    continue
                stat = f_resolved.stat()
            except OSError:
                continue
            if _is_binary_file(f_resolved):
                continue
            rel_posix = f_resolved.relative_to(root_resolved).as_posix()
            rel_parent = "" if "/" not in rel_posix else rel_posix.rsplit("/", 1)[0]
            f_count, max_sev = _summarize_findings_for_file(finding_refs, rel_posix, root_resolved)
            files.append({
                "path": rel_posix,
                "name": f_resolved.name,
                "dir": rel_parent,
                "size": int(stat.st_size),
                "ext": f_resolved.suffix.lower(),
                "findings_count": f_count,
                "max_severity": max_sev,
            })
        if truncated:
            break

    files.sort(key=lambda item: item["path"].lower())
    return {
        "available": True,
        "root_label": root_label,
        "root_kind": root_kind,
        "truncated": truncated,
        "files": files,
    }


@router.get("/{project_id}/file")
async def read_project_file(
    project_id: str,
    path: str = Query(..., min_length=1, description="Relative path inside the project root"),
) -> dict[str, Any]:
    """Read a single UTF-8 text file safely inside the project root with matched findings."""
    with ToolLensStore() as store:
        row = store.get_project(project_id)
        if row is None:
            raise HTTPException(status_code=404, detail="Project not found")
        rep = _load_latest_report(store, row)

    root, _root_kind, _root_label = _resolve_project_root(row, rep)
    if root is None:
        raise HTTPException(status_code=404, detail="Project workspace files are not available")

    root_resolved = root.resolve()
    file_path, rel_posix = _validate_and_resolve_rel_path(root_resolved, path)

    try:
        with file_path.open("rb") as fh:
            raw_bytes = fh.read(_MAX_FILE_BYTES + 1)
    except OSError as exc:
        raise HTTPException(status_code=404, detail="Unable to read file") from exc

    truncated = len(raw_bytes) > _MAX_FILE_BYTES
    data = raw_bytes[:_MAX_FILE_BYTES]
    if b"\x00" in data[:8192]:
        raise HTTPException(status_code=415, detail="Binary file cannot be displayed as text")

    try:
        content = data.decode("utf-8")
    except UnicodeDecodeError as exc:
        if truncated:
            content = data.decode("utf-8", errors="ignore")
        else:
            raise HTTPException(status_code=415, detail="File is not valid UTF-8 text") from exc

    content_lines = content.splitlines()
    findings = _collect_findings_by_path(rep, rel_posix, root_resolved, lines=content_lines)
    line_count = content.count("\n") + (0 if not content else 1 if not content.endswith("\n") else 0)
    return {
        "path": rel_posix,
        "language": _detect_language(file_path),
        "line_count": line_count,
        "content": content,
        "truncated": truncated,
        "findings": findings,
    }


@router.delete("/{project_id}")
async def delete_project(project_id: str) -> dict[str, Any]:
    """Delete a project by id."""
    with ToolLensStore() as store:
        removed = store.delete_project(project_id)
    if not removed:
        raise HTTPException(status_code=404, detail="Project not found")
    return {"deleted": True, "project_id": project_id}
