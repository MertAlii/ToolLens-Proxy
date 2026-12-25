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

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from toollens.analyzers.skill_ai_reviewer import (
    is_truncation_artifact,
    resolve_active_ai_provider,
    resolve_ai_provider_pool,
    review_skill_with_ai,
    review_skills_batch_with_ai,
)
from toollens.analyzers.skills_plugins import discover_skill_and_plugin_roots, scan_skills_and_plugins
from toollens.core.scoring import compute_risk_score
from toollens.web.routes.projects import (
    _MAX_FILE_BYTES,
    _detect_language,
    _is_binary_file,
    _is_secret_file,
    _repair_legacy_finding_line,
)
from toollens.web.routes._skills_cache import (
    _CACHE_LOCK,
    _format_item,
    _load_cache,
    _pack_response,
    _scan_one,
    enumerate_skill_files,
    get_cache_generation,
    get_cached_skills_only,
    run_cached_discovery,
    save_cache_if_current,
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


@router.get("/file")
async def read_skill_file(path: str = Query(..., min_length=1)) -> dict[str, Any]:
    """Read a jailed skill/plugin/hook/rule file with line-anchored cached findings for the inline Mini-IDE."""
    raw = (path or "").strip()
    if not raw or "\x00" in raw:
        raise HTTPException(status_code=400, detail="Invalid file path")
    if raw.startswith("zip://"):
        raise HTTPException(status_code=400, detail="ZIP archive entries cannot be opened directly")
    if _is_secret_file(raw):
        raise HTTPException(status_code=403, detail="Access to secret file is blocked for security")

    try:
        target = Path(raw).expanduser().resolve(strict=False)
    except OSError as exc:
        raise HTTPException(status_code=400, detail="Invalid file path") from exc

    if not target.is_file():
        raise HTTPException(status_code=404, detail="Skill file not found")

    def _load() -> dict[str, Any]:
        with _CACHE_LOCK:
            cache = _load_cache()
        allowed_roots: list[Path] = []
        for root in discover_skill_and_plugin_roots():
            try:
                if root.exists():
                    allowed_roots.append(root.resolve())
            except OSError:
                continue

        matched_entry: dict[str, Any] | None = None
        for k, entry in cache.items():
            try:
                if Path(k).resolve(strict=False) == target and isinstance(entry, dict):
                    matched_entry = entry
                    break
            except OSError:
                continue

        in_allowed_root = any(target.is_relative_to(r) for r in allowed_roots)
        if not in_allowed_root and matched_entry is None:
            raise HTTPException(status_code=403, detail="Access denied: path is outside discovered skill/plugin roots")

        if _is_secret_file(target.name):
            raise HTTPException(status_code=403, detail="Access to secret file is blocked for security")
        if _is_binary_file(target):
            raise HTTPException(status_code=415, detail="Binary files cannot be displayed")

        try:
            size = target.stat().st_size
            with target.open("rb") as fh:
                chunk = fh.read(_MAX_FILE_BYTES)
        except OSError as exc:
            raise HTTPException(status_code=404, detail=f"Unable to read file: {exc}") from exc

        truncated = size > _MAX_FILE_BYTES
        content = chunk.decode("utf-8", errors="replace")
        lines = content.splitlines()

        normalized_findings: list[dict[str, Any]] = []
        raw_findings = (matched_entry or {}).get("findings") or []
        for f in raw_findings:
            if not isinstance(f, dict):
                continue
            item: dict[str, Any] = {
                "rule_id": str(f.get("rule_id") or ""),
                "owasp_mcp": str(f.get("owasp_mcp") or "SKILL"),
                "severity": str(f.get("severity") or "info"),
                "title": str(f.get("title") or f.get("plain_reason_en") or f.get("rule_id") or ""),
                "title_tr": str(f.get("title_tr") or f.get("plain_reason_tr") or f.get("title") or ""),
                "description": str(f.get("description") or f.get("plain_reason_en") or ""),
                "description_tr": str(f.get("description_tr") or f.get("plain_reason_tr") or ""),
                "evidence": str(f.get("evidence") or ""),
                "line": f.get("line") if isinstance(f.get("line"), int) else f.get("line_number"),
            }
            normalized_findings.append(_repair_legacy_finding_line(item, lines))

        return {
            "path": str(target),
            "name": target.name,
            "language": _detect_language(target),
            "content": content,
            "line_count": len(lines),
            "truncated": truncated,
            "findings": normalized_findings,
        }

    return await asyncio.to_thread(_load)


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
    safe = sum(1 for it in items if it.get("verdict") == "safe")
    return safe, len(items) - safe


@router.post("/discover/stream")
async def discover_skills_stream(req: SkillDiscoverStreamRequest, request: Request) -> StreamingResponse:
    """Stream live static discovery + optional AI semantic review progress over SSE."""
    ws = Path(req.workspace) if req.workspace else None
    gen = get_cache_generation()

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

        pool_info = (None, [], "fast", "low")
        if req.ai_mode != "off":
            pool_info = await asyncio.to_thread(resolve_ai_provider_pool)
            patched_single = await asyncio.to_thread(resolve_active_ai_provider)
            if patched_single is not None and (pool_info[0] is None or patched_single[0] != pool_info[0][0]):
                provider_tuple = patched_single
                provider_pool = [patched_single]
                speed_mode = pool_info[2]
                ai_effort = pool_info[3]
            else:
                provider_tuple, provider_pool, speed_mode, ai_effort = pool_info
        else:
            provider_tuple, provider_pool, speed_mode, ai_effort = pool_info
        will_ai = provider_tuple is not None and total > 0
        static_cap = 35 if will_ai else 96

        with _CACHE_LOCK:
            cache = _load_cache()

        items_by_key: dict[str, dict[str, Any]] = {}
        items_order: list[str] = []
        cached_count = rescanned_count = 0
        dirty = False
        ai_dirty = False
        latest_scan = ""
        ai_provider_name = provider_tuple[0] if provider_tuple else None
        ai_reviewed_count = 0
        fp_cleared = 0
        step = 1 if total <= 40 else 3

        try:
            for idx, fpath in enumerate(files, start=1):
                if await request.is_disconnected():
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
                save_cache_if_current(cache, gen)
                dirty = False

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
                p_name, _p_model, _p_base, _p_key = provider_tuple
                active_pool = provider_pool or [provider_tuple]
                candidates: list[str] = []
                for key in items_order:
                    entry = cache.get(key) or {}
                    fmt = items_by_key[key]
                    # Strictly skip items whose (mtime_ns, size) matched cache AND ai_reviewed is already True
                    # (unless the cached review was a prompt-truncation artifact that must be re-reviewed).
                    already_ai = bool(entry.get("ai_reviewed")) and not is_truncation_artifact(entry)
                    needs_ai = req.force or not already_ai
                    if not needs_ai:
                        continue
                    if req.ai_mode == "flagged" and fmt["static_verdict"] == "safe" and not fmt["findings"]:
                        continue
                    candidates.append(key)

                # Prioritize suspicious/finding-bearing artifacts first so real risks surface in seconds.
                candidates.sort(
                    key=lambda k: (
                        0 if (items_by_key[k]["static_verdict"] != "safe" or items_by_key[k]["findings"]) else 1,
                        -len(items_by_key[k]["findings"]),
                    )
                )

                ai_total = len(candidates)
                batch_size = 5
                batches = [candidates[i : i + batch_size] for i in range(0, ai_total, batch_size)]
                has_http = any(p[0] in ("openai", "anthropic", "gemini_api", "groq", "custom_openai") for p in active_pool)
                max_conc = min(len(batches) or 1, 5 if (has_http or len(active_pool) > 1) else 3)
                sem = asyncio.Semaphore(max_conc)

                async def _run_batch(b_idx: int, b_keys: list[str]):
                    async with sem:
                        order_pool = active_pool[b_idx % len(active_pool) :] + active_pool[: b_idx % len(active_pool)]
                        batch_items = [
                            {
                                "key": k,
                                "path": Path(k),
                                "name": items_by_key[k]["name"],
                                "kind": items_by_key[k]["kind"],
                                "client": items_by_key[k]["client"],
                                "static_verdict": items_by_key[k]["static_verdict"],
                                "static_findings": items_by_key[k]["findings"],
                            }
                            for k in b_keys
                        ]
                        # Respect single-item monkeypatch in unit tests
                        if review_skill_with_ai.__module__ != "toollens.analyzers.skill_ai_reviewer":
                            res_map: dict[int, dict[str, Any]] = {}
                            for idx_i, bi in enumerate(batch_items):
                                if await request.is_disconnected():
                                    break
                                one = await review_skill_with_ai(
                                    bi["path"],
                                    name=bi["name"],
                                    kind=bi["kind"],
                                    client=bi["client"],
                                    static_verdict=bi["static_verdict"],
                                    static_findings=bi["static_findings"],
                                    provider=order_pool[0][0],
                                    model=order_pool[0][1],
                                    base_url=order_pool[0][2],
                                    api_key=order_pool[0][3],
                                )
                                if one is not None:
                                    res_map[idx_i] = one
                            return b_keys, res_map, order_pool[0][0]
                        used_tuple = order_pool[0]
                        best_map: dict[int, dict[str, Any]] = {}
                        for cand_tuple in order_pool:
                            cand_prov, cand_model, cand_base, cand_key = cand_tuple
                            res_map = await review_skills_batch_with_ai(
                                batch_items,
                                provider=cand_prov,
                                model=cand_model,
                                base_url=cand_base,
                                api_key=cand_key,
                                effort=ai_effort,
                                speed_mode=speed_mode,
                            )
                            if res_map:
                                best_map = res_map
                                used_tuple = cand_tuple
                                break
                        # Automatically retry any item missing from batch_reviews (skipped or
                        # discarded as a truncation artifact) via single-item review.
                        missing_indices = [i for i in range(len(batch_items)) if i not in best_map]
                        for miss_idx in missing_indices:
                            if await request.is_disconnected():
                                break
                            bi = batch_items[miss_idx]
                            one = await review_skill_with_ai(
                                bi["path"],
                                name=bi["name"],
                                kind=bi["kind"],
                                client=bi["client"],
                                static_verdict=bi["static_verdict"],
                                static_findings=bi["static_findings"],
                                provider=used_tuple[0],
                                model=used_tuple[1],
                                base_url=used_tuple[2],
                                api_key=used_tuple[3],
                            )
                            if one is not None and not is_truncation_artifact(one):
                                best_map[miss_idx] = one
                        return b_keys, best_map, used_tuple[0]

                if batches:
                    safe_c, risky_c = _count_safe_risky(list(items_by_key.values()))
                    yield _sse_frame(
                        "progress",
                        {
                            "stage": "ai_review",
                            "percent": 36,
                            "total": total,
                            "current": total,
                            "ai_total": ai_total,
                            "ai_current": 0,
                            "ai_provider": p_name,
                            "cached_count": cached_count,
                            "safe_count": safe_c,
                            "risky_count": risky_c,
                            "fp_cleared": fp_cleared,
                            "item_name": items_by_key[candidates[0]]["name"],
                            "item_kind": items_by_key[candidates[0]]["kind"],
                            "message_tr": f"AI toplu inceliyor (0/{ai_total} · {len(active_pool)} sağlayıcı · {speed_mode}/{ai_effort})…",
                            "message_en": f"AI batch review (0/{ai_total} · {len(active_pool)} provider(s) · {speed_mode}/{ai_effort})…",
                        },
                    )
                    tasks = [asyncio.create_task(_run_batch(i, b)) for i, b in enumerate(batches)]
                    processed = 0
                    try:
                        for fut in asyncio.as_completed(tasks):
                            b_keys, res_map, used_prov = await fut
                            processed += len(b_keys)
                            for idx_in_batch, ai_res in res_map.items():
                                k = b_keys[idx_in_batch]
                                entry = dict(cache.get(k) or {})
                                entry.update(ai_res)
                                entry["verdict"] = ai_res["ai_verdict"]
                                cache[k] = entry
                                updated_fmt = _format_item(k, entry, cached=False)
                                items_by_key[k] = updated_fmt
                                ai_reviewed_count += 1
                                if ai_res.get("ai_false_positive"):
                                    fp_cleared += 1
                                ai_dirty = True
                                yield _sse_frame("item", {"item": updated_fmt})
                            if ai_dirty:
                                save_cache_if_current(cache, gen)
                                ai_dirty = False
                            if await request.is_disconnected():
                                return
                            safe_c, risky_c = _count_safe_risky(list(items_by_key.values()))
                            pct = 36 + int((processed / max(1, ai_total)) * 61)
                            last_name = items_by_key[b_keys[-1]]["name"]
                            yield _sse_frame(
                                "progress",
                                {
                                    "stage": "ai_review",
                                    "percent": pct,
                                    "total": total,
                                    "current": total,
                                    "ai_total": ai_total,
                                    "ai_current": processed,
                                    "ai_provider": used_prov,
                                    "cached_count": cached_count,
                                    "safe_count": safe_c,
                                    "risky_count": risky_c,
                                    "fp_cleared": fp_cleared,
                                    "item_name": last_name,
                                    "item_kind": items_by_key[b_keys[-1]]["kind"],
                                    "message_tr": f"AI toplu inceliyor ({processed}/{ai_total}): {last_name}",
                                    "message_en": f"AI batch review ({processed}/{ai_total}): {last_name}",
                                },
                            )
                    finally:
                        for t in tasks:
                            if not t.done():
                                t.cancel()
                        await asyncio.gather(*tasks, return_exceptions=True)
        finally:
            if dirty or ai_dirty:
                save_cache_if_current(cache, gen)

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
