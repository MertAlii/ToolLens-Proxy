"""Skills, plugins, hooks, and rules discovery & scanning API routes (persistently cached)."""

from __future__ import annotations

import asyncio
import email.parser
import email.policy
import inspect
import json
import tempfile
from collections.abc import AsyncIterator
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from toollens.analyzers.skill_ai_reviewer import resolve_active_ai_provider, review_skill_with_ai
from toollens.analyzers.skills_plugins import scan_skills_and_plugins
from toollens.core.scoring import compute_risk_score
from toollens.web.routes._skills_cache import (
    _CACHE_LOCK,
    _format_item,
    _load_cache,
    _pack_response,
    _save_cache,
    _scan_one,
    enumerate_skill_files,
    get_cached_skills_only,
    run_cached_discovery,
)

router = APIRouter(prefix="/api/skills", tags=["skills"])

_MAX_ZIP_BYTES = 25 * 1024 * 1024  # 25 MiB
_ZIP_MAGIC = b"PK\x03\x04"


class SkillScanRequest(BaseModel):
    """Payload for POST /api/skills/scan."""

    path: str = Field(..., min_length=1)
    force: bool = True
    yara_path: str | None = None


class SkillDiscoverStreamRequest(BaseModel):
    """Payload for POST /api/skills/discover/stream."""

    force: bool = False
    refresh: bool = True
    ai_mode: Literal["all", "flagged", "off"] = "all"
    workspace: str | None = None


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
    """Discover local Antigravity/Claude/Codex/Cursor/Windsurf skills, plugins, hooks, and rules."""
    ws = Path(workspace) if workspace else None
    return await asyncio.to_thread(run_cached_discovery, workspace=ws, force=force, refresh=refresh)


def _sse_frame(event: str, payload: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _count_safe_risky(items: list[dict[str, Any]]) -> tuple[int, int]:
    safe = sum(1 for it in items if it["verdict"] == "safe" and (it.get("ai_reviewed") or not it.get("findings")))
    return safe, len(items) - safe


@router.post("/discover/stream")
async def discover_skills_stream(req: SkillDiscoverStreamRequest, request: Request) -> StreamingResponse:
    """Stream live static discovery + optional AI semantic review progress over SSE."""
    ws = Path(req.workspace) if req.workspace else None

    async def _gen() -> AsyncIterator[str]:
        now_iso = datetime.now(timezone.utc).isoformat()
        yield _sse_frame(
            "progress",
            {
                "stage": "discovering",
                "percent": 4,
                "total": 0,
                "current": 0,
                "cached_count": 0,
                "safe_count": 0,
                "risky_count": 0,
                "fp_cleared": 0,
                "item_name": "",
                "item_kind": "",
                "message_tr": "Yerel skill, eklenti, hook ve kural dosyaları taranıyor…",
                "message_en": "Discovering local skill, plugin, hook, and rule files…",
            },
        )
        files = await asyncio.to_thread(enumerate_skill_files, workspace=ws)
        total = len(files)

        provider_tuple = None
        if req.ai_mode != "off":
            provider_tuple = await asyncio.to_thread(resolve_active_ai_provider)
        will_ai = provider_tuple is not None and total > 0
        static_cap = 35 if will_ai else 96

        with _CACHE_LOCK:
            cache = _load_cache()

        items_by_key: dict[str, dict[str, Any]] = {}
        items_order: list[str] = []
        cached_count = rescanned_count = 0
        dirty = False
        latest_scan = ""
        step = 1 if total <= 40 else 3

        for idx, fpath in enumerate(files, start=1):
            if await request.is_disconnected():
                if dirty:
                    with _CACHE_LOCK:
                        _save_cache(cache)
                return
            key = str(fpath)
            try:
                st = fpath.stat()
            except OSError:
                continue
            entry = cache.get(key)
            hit = (
                not req.force
                and isinstance(entry, dict)
                and entry.get("mtime_ns") == st.st_mtime_ns
                and entry.get("size") == st.st_size
            )
            if hit:
                cached_count += 1
            else:
                entry = await asyncio.to_thread(_scan_one, fpath, now_iso, st)
                # Preserve prior AI review only if not forced & file unchanged (handled above)
                cache[key] = entry
                rescanned_count += 1
                dirty = True
            latest_scan = max(latest_scan, str(entry.get("scanned_at", "")))
            fmt = _format_item(key, entry, cached=bool(hit))
            items_by_key[key] = fmt
            items_order.append(key)

            if idx == 1 or idx == total or idx % step == 0:
                safe_c, risky_c = _count_safe_risky(list(items_by_key.values()))
                pct = 5 + int((idx / max(1, total)) * (static_cap - 5))
                yield _sse_frame(
                    "progress",
                    {
                        "stage": "static_scan",
                        "percent": pct,
                        "total": total,
                        "current": idx,
                        "cached_count": cached_count,
                        "safe_count": safe_c,
                        "risky_count": risky_c,
                        "fp_cleared": 0,
                        "item_name": fmt["name"],
                        "item_kind": fmt["kind"],
                        "message_tr": f"{total} öğe bulundu · Statik ön tarama {idx}/{total}: {fmt['name']}",
                        "message_en": f"{total} items found · Pre-scan {idx}/{total}: {fmt['name']}",
                    },
                )

        if req.refresh:
            live = set(items_order)
            for k in [k for k in list(cache.keys()) if k not in live]:
                del cache[k]
                dirty = True
        if dirty:
            with _CACHE_LOCK:
                _save_cache(cache)

        ai_provider_name = provider_tuple[0] if provider_tuple else None
        ai_reviewed_count = 0
        fp_cleared = 0
        if req.ai_mode != "off" and provider_tuple is None:
            safe_c, risky_c = _count_safe_risky(list(items_by_key.values()))
            yield _sse_frame(
                "progress",
                {
                    "stage": "ai_unavailable",
                    "percent": 98,
                    "total": total,
                    "current": total,
                    "cached_count": cached_count,
                    "safe_count": safe_c,
                    "risky_count": risky_c,
                    "fp_cleared": 0,
                    "ai_available": False,
                    "item_name": "",
                    "item_kind": "",
                    "message_tr": "Aktif AI sağlayıcısı bulunamadı; statik sonuçlar gösteriliyor.",
                    "message_en": "No active AI provider detected; showing static results.",
                },
            )
        elif provider_tuple is not None:
            p_name, p_model, p_base, p_key = provider_tuple
            candidates: list[str] = []
            for key in items_order:
                entry = cache.get(key) or {}
                fmt = items_by_key[key]
                needs_ai = (
                    req.force
                    or not entry.get("ai_reviewed")
                    or entry.get("ai_provider") != p_name
                )
                if not needs_ai:
                    continue
                if req.ai_mode == "flagged" and fmt["static_verdict"] == "safe" and not fmt["findings"]:
                    continue
                candidates.append(key)

            ai_total = len(candidates)
            ai_dirty = False
            for ai_idx, key in enumerate(candidates, start=1):
                if await request.is_disconnected():
                    if ai_dirty:
                        with _CACHE_LOCK:
                            _save_cache(cache)
                    return
                fmt = items_by_key[key]
                safe_c, risky_c = _count_safe_risky(list(items_by_key.values()))
                pct = 36 + int(((ai_idx - 1) / max(1, ai_total)) * 61)
                yield _sse_frame(
                    "progress",
                    {
                        "stage": "ai_review",
                        "percent": pct,
                        "total": total,
                        "current": total,
                        "ai_total": ai_total,
                        "ai_current": ai_idx,
                        "ai_provider": p_name,
                        "cached_count": cached_count,
                        "safe_count": safe_c,
                        "risky_count": risky_c,
                        "fp_cleared": fp_cleared,
                        "item_name": fmt["name"],
                        "item_kind": fmt["kind"],
                        "message_tr": f"AI inceliyor ({ai_idx}/{ai_total}): {fmt['name']}",
                        "message_en": f"AI reviewing ({ai_idx}/{ai_total}): {fmt['name']}",
                    },
                )
                ai_res = await review_skill_with_ai(
                    Path(key),
                    name=fmt["name"],
                    kind=fmt["kind"],
                    client=fmt["client"],
                    static_verdict=fmt["static_verdict"],
                    static_findings=fmt["findings"],
                    provider=p_name,
                    model=p_model,
                    base_url=p_base,
                    api_key=p_key,
                )
                if ai_res is not None:
                    entry = dict(cache.get(key) or {})
                    entry.update(ai_res)
                    entry["verdict"] = ai_res["ai_verdict"]
                    cache[key] = entry
                    updated_fmt = _format_item(key, entry, cached=False)
                    items_by_key[key] = updated_fmt
                    ai_reviewed_count += 1
                    if ai_res.get("ai_false_positive"):
                        fp_cleared += 1
                    ai_dirty = True
                    yield _sse_frame("item", {"item": updated_fmt})
                    if ai_reviewed_count % 3 == 0:
                        with _CACHE_LOCK:
                            _save_cache(cache)
                        ai_dirty = False
            if ai_dirty:
                with _CACHE_LOCK:
                    _save_cache(cache)

        final_items = [items_by_key[k] for k in items_order]
        payload = _pack_response(
            final_items,
            cached_count=cached_count,
            rescanned_count=rescanned_count,
            scanned_at=latest_scan or now_iso,
            scanned=True,
        )
        payload["ai_provider"] = ai_provider_name
        payload["ai_reviewed_count"] = ai_reviewed_count
        payload["fp_cleared"] = fp_cleared
        yield _sse_frame("complete", payload)

    return StreamingResponse(_gen(), media_type="text/event-stream")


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
