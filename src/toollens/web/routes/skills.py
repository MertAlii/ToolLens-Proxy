"""Skills, plugins, hooks, and rules discovery & scanning API routes (persistently cached)."""

from __future__ import annotations

import asyncio
import email.parser
import email.policy
import inspect
import tempfile
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from toollens.analyzers.skills_plugins import scan_skills_and_plugins
from toollens.core.scoring import compute_risk_score
from toollens.web.routes._skills_cache import get_cached_skills_only, run_cached_discovery

router = APIRouter(prefix="/api/skills", tags=["skills"])

_MAX_ZIP_BYTES = 25 * 1024 * 1024  # 25 MiB
_ZIP_MAGIC = b"PK\x03\x04"


class SkillScanRequest(BaseModel):
    """Payload for POST /api/skills/scan."""

    path: str = Field(..., min_length=1)
    force: bool = True
    yara_path: str | None = None


def _scan_direct(target: Path, *, yara_path: Path | None = None) -> dict[str, Any]:
    """Scan a .zip bundle or custom-YARA target directly via skills_plugins."""
    kwargs: dict[str, Any] = {}
    if yara_path is not None and "yara_path" in inspect.signature(scan_skills_and_plugins).parameters:
        kwargs["yara_path"] = yara_path
    res = scan_skills_and_plugins(paths=[target], **kwargs)
    all_findings = [*res.findings, *res.skill_findings]
    score, verdict = compute_risk_score(
        all_findings,
        files_scanned=res.files_scanned,
        tools_inspected=0,
    )
    findings_json = [f.model_dump(mode="json") for f in res.findings]
    skill_findings_json = [sf.model_dump(mode="json") for sf in res.skill_findings]
    return {
        "target": str(target),
        "files_scanned": res.files_scanned,
        "score": score,
        "verdict": verdict.value,
        "findings": findings_json,
        "skill_findings": skill_findings_json,
        "findings_count": len(all_findings),
        "discovered_paths": res.discovered_paths,
    }


async def _extract_zip_payload(request: Request) -> tuple[bytes, str]:
    """Extract raw or multipart .zip upload bytes with strict 25 MiB and PK magic checks."""
    cl_header = request.headers.get("content-length")
    if cl_header is not None:
        try:
            if int(cl_header) > _MAX_ZIP_BYTES + 256 * 1024:
                raise HTTPException(status_code=413, detail="ZIP archive exceeds 25 MiB limit.")
        except ValueError:
            pass

    raw = await request.body()
    content_type = request.headers.get("content-type", "")
    filename = request.headers.get("x-filename", "upload.zip")
    payload = raw

    if content_type.lower().startswith("multipart/form-data"):
        header_block = f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n".encode("latin-1")
        msg = email.parser.BytesParser(policy=email.policy.default).parsebytes(header_block + raw)
        extracted: bytes | None = None
        if msg.is_multipart():
            for part in msg.iter_parts():
                data = part.get_payload(decode=True)
                if data is None:
                    continue
                part_name = part.get_filename()
                if part_name:
                    filename = Path(part_name).name
                    extracted = data
                    break
                if extracted is None and data:
                    extracted = data
        if extracted is None:
            raise HTTPException(status_code=400, detail="No file part found in multipart upload.")
        payload = extracted

    if not payload:
        raise HTTPException(status_code=400, detail="Empty upload body.")
    if len(payload) > _MAX_ZIP_BYTES:
        raise HTTPException(status_code=413, detail="ZIP archive exceeds 25 MiB limit.")
    if not payload.startswith(_ZIP_MAGIC):
        raise HTTPException(status_code=400, detail="Invalid ZIP archive: missing PK\\x03\\x04 header.")
    return payload, filename


@router.get("/cached")
async def cached_skills(workspace: str | None = None) -> dict[str, Any]:
    """Return ONLY previously cached skills/plugins immediately without triggering a scan."""
    ws = Path(workspace) if workspace else None
    return await asyncio.to_thread(get_cached_skills_only, workspace=ws)


@router.get("/discover")
async def discover_skills(
    workspace: str | None = None,
    refresh: bool = False,
    force: bool = False,
) -> dict[str, Any]:
    """Discover local Antigravity/Claude/Codex/Cursor/Windsurf skills, plugins, hooks, and rules.

    Unchanged files (same mtime_ns and size) reuse cached verdicts unless `force=true`.
    `refresh=true` additionally prunes cache entries for files that no longer exist.
    Clean artifacts carry an explicit `verdict: "safe"`.
    """
    ws = Path(workspace) if workspace else None
    return await asyncio.to_thread(run_cached_discovery, workspace=ws, force=force, refresh=refresh)


@router.post("/scan")
async def scan_skill_path(req: SkillScanRequest) -> dict[str, Any]:
    """Scan a user-specified skill, plugin, hook, rules file/directory, or .zip archive."""
    target = Path(req.path.strip()).expanduser()
    if not target.exists():
        raise HTTPException(status_code=404, detail=f"Path not found: {target}")
    yara_p: Path | None = None
    if req.yara_path:
        yara_p = Path(req.yara_path.strip()).expanduser()
        if not yara_p.exists():
            raise HTTPException(status_code=404, detail=f"YARA path not found: {yara_p}")
    if (target.is_file() and target.suffix.lower() == ".zip") or yara_p is not None:
        try:
            return await asyncio.to_thread(_scan_direct, target, yara_path=yara_p)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
    return await asyncio.to_thread(run_cached_discovery, paths=[target], force=req.force)


@router.post("/upload-zip")
async def upload_zip_skill(request: Request, yara_path: str | None = None) -> dict[str, Any]:
    """Upload and scan a .zip skill archive (raw or multipart, up to 25 MiB)."""
    payload, filename = await _extract_zip_payload(request)
    yara_p: Path | None = None
    if yara_path:
        yara_p = Path(yara_path.strip()).expanduser()
        if not yara_p.exists():
            raise HTTPException(status_code=404, detail=f"YARA path not found: {yara_p}")

    tmp_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(prefix="toollens_skill_", suffix=".zip", delete=False) as tf:
            tf.write(payload)
            tmp_path = Path(tf.name)
        result = await asyncio.to_thread(_scan_direct, tmp_path, yara_path=yara_p)
        result["filename"] = filename
        result["size_bytes"] = len(payload)
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        if tmp_path is not None:
            tmp_path.unlink(missing_ok=True)
