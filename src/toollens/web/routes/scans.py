"""Scan execution, history with deltas, export, and local 7-client MCP inventory."""

from __future__ import annotations

import asyncio
import inspect
import json
import os
from collections.abc import AsyncIterator, Sequence
from dataclasses import asdict
from pathlib import Path
from typing import Any, Literal
from urllib.parse import urlparse

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from toollens.analyzers.orchestrator import scan_target
from toollens.analyzers.protocol import detect_target
from toollens.analyzers.scan_ai_triage import triage_scan_report_with_ai
from toollens.analyzers.skill_ai_reviewer import resolve_active_ai_provider
from toollens.analyzers.static_ast import analyze_file
from toollens.benchmark.export import export_html, export_json, export_sarif_json
from toollens.core.hashing import canonical_hash
from toollens.core.i18n import resolve_lang, verdict_label
from toollens.core.models import Finding, ScanReport, ToolContract
from toollens.core.scoring import compute_risk_score, deduplicate_findings
from toollens.core.ssrf import SSRFError
from toollens.core.store import ScanDelta, ToolLensStore
from toollens.proxy.client_config import _is_toollens_mcp_self, discover_all_client_mcps
from toollens.web.notifications import emit_scan_alert_notification
from toollens.web.state import load_web_settings

LOCAL_PC_TARGET = "__local_pc__"
_SCRIPT_EXTS = frozenset({".py", ".js", ".mjs", ".cjs", ".ts", ".mts", ".cts", ".go"})

router = APIRouter(tags=["scans"])


class ScanCreateRequest(BaseModel):
    """Payload for POST /api/scans."""

    target: str = Field(..., min_length=1)
    headers: dict[str, str] | None = None
    honeypot: bool = False
    research: bool = False
    use_browser: bool | None = None
    include_skills: bool = True
    include_sca: bool = True
    osv_check: bool = False
    ai_triage: bool = True
    yara_path: str | None = None


def _optional_yara_kwargs(yara_path: str | None) -> dict[str, Any]:
    if not yara_path:
        return {}
    p = Path(yara_path.strip()).expanduser()
    if not p.exists():
        raise ValueError(f"YARA path not found: {p}")
    if "yara_path" in inspect.signature(scan_target).parameters:
        return {"yara_path": p}
    return {}


def _optional_cache_kwargs() -> dict[str, Any]:
    if "cache_workspace" in inspect.signature(scan_target).parameters:
        return {"cache_workspace": True}
    return {}


def _serialize_delta(delta: ScanDelta | None) -> dict[str, Any] | None:
    if delta is None:
        return None
    return {
        "previous_scan_id": delta.previous_scan_id,
        "current_scan_id": delta.current_scan_id,
        "previous_score": delta.previous_score,
        "current_score": delta.current_score,
        "score_delta": delta.score_delta,
        "contract_changed": delta.contract_changed,
        "new_findings": [f.model_dump(mode="json") for f in delta.new_findings],
        "resolved_findings": [f.model_dump(mode="json") for f in delta.resolved_findings],
        "unchanged_count": delta.unchanged_count,
    }


def _derive_project_name(target: str, target_type: str) -> str:
    raw = target.strip()
    if raw == LOCAL_PC_TARGET or target_type == "local_pc":
        return "Local PC MCP Audit"
    if target_type in ("github_url", "http_url"):
        parsed = urlparse(raw)
        parts = [p for p in parsed.path.strip("/").split("/") if p]
        if target_type == "github_url" and len(parts) >= 2:
            repo = parts[1][:-4] if parts[1].endswith(".git") else parts[1]
            return f"{parts[0]}/{repo}"
        return parsed.hostname or raw[:60]
    if target_type == "directory":
        name = Path(raw).name
        return name or raw[:60]
    return raw.split()[0][:60] if raw else "MCP Project"


def _unwrap_proxy_command(command: str, args: Sequence[str]) -> tuple[str, list[str]]:
    """Extract the underlying (cmd, args) from a ToolLens-wrapped proxy command entry."""
    arg_list = list(args)
    if "--" in arg_list:
        sep = arg_list.index("--")
        if any(str(tok).lower() == "proxy" for tok in arg_list[:sep]):
            rest = [str(tok) for tok in arg_list[sep + 1 :]]
            if rest:
                return rest[0], rest[1:]
    return command, arg_list


def _infer_local_script_root(script_path: Path) -> Path:
    """Resolve a clean plugin/package root directory from a script file path."""
    parent = script_path.parent
    if parent.name.lower() in ("dist", "build", "bin", "scripts", "src") and parent.parent != parent:
        return parent.parent
    return parent


def _run_local_pc_audit() -> ScanReport:
    """Audit all discovered local AI clients, plugin MCPs, referenced scripts, and toxic flow graph."""
    disc = discover_all_client_mcps()
    findings: list[Finding] = list(disc.findings)
    tools: list[ToolContract] = []
    counted_files: set[str] = {str(t.path.resolve()) for t in disc.config_files if t.path.is_file()}
    for p in disc.plugin_entries:
        p_path = Path(p.config_path)
        if p_path.is_file():
            counted_files.add(str(p_path.resolve()))

    script_candidates: set[Path] = set()
    server_inventory: list[dict[str, Any]] = []
    for srv in disc.configs:
        orig_cmd, orig_args = _unwrap_proxy_command(srv.command, srv.args)
        server_inventory.append(
            {
                "client": srv.client_name,
                "server": srv.server_name,
                "command": orig_cmd,
                "args": orig_args,
                "url": srv.url,
            }
        )
        for tok in (orig_cmd, *orig_args):
            if not tok or tok.startswith("-"):
                continue
            cand = Path(tok.strip("\"'")).expanduser()
            if cand.suffix.lower() in _SCRIPT_EXTS and cand.is_file():
                script_candidates.add(cand.resolve())
    for script_path in sorted(script_candidates):
        counted_files.add(str(script_path))
        ast_res = analyze_file(script_path, root_dir=script_path.parent)
        findings.extend(ast_res.findings)
        tools.extend(ast_res.tools)

    deduped = [f for f in deduplicate_findings(findings) if isinstance(f, Finding)]
    tools_inspected = max(len(tools), len(disc.configs))
    score, verdict = compute_risk_score(
        deduped,
        files_scanned=len(counted_files),
        tools_inspected=tools_inspected,
    )
    contract_hash = canonical_hash(
        [{"client": s.client_name, "server": s.server_name, "cmd": s.command, "args": list(s.args), "url": s.url} for s in disc.configs]
    ) if disc.configs else ""
    return ScanReport(
        target=LOCAL_PC_TARGET,
        target_type="local_pc",
        score=score,
        verdict=verdict,
        files_scanned=len(counted_files),
        tools_inspected=tools_inspected,
        contract_hash=contract_hash,
        findings=deduped,
        tools=tools,
        metadata={
            "target_type": "local_pc",
            "clients_found": [t.client_name for t in disc.config_files],
            "servers_found": len(disc.configs),
            "plugin_servers_found": len(disc.plugin_entries),
            "servers": server_inventory,
            "trifecta_count": sum(1 for f in deduped if f.rule_id == "MCP02-LETHAL-TRIFECTA"),
            "shadowing_count": sum(1 for f in deduped if f.rule_id == "MCP09-TOOL-NAME-SHADOWING"),
        },
    )


async def _sync_local_pc_projects(store: ToolLensStore, report: ScanReport) -> list[dict[str, Any]]:
    """Scan local script-backed MCP servers and upsert individual projects for discovered local MCPs."""
    disc = discover_all_client_mcps()
    seen: set[tuple[str, str]] = set()
    upserted: list[dict[str, Any]] = []
    for srv in disc.configs:
        if _is_toollens_mcp_self(srv.command, srv.args):
            continue
        key = (srv.client_name, srv.server_name)
        if key in seen:
            continue
        seen.add(key)

        orig_cmd, orig_args = _unwrap_proxy_command(srv.command, srv.args)
        name = f"{srv.client_name}:{srv.server_name}"

        script_path: Path | None = None
        for tok in (orig_cmd, *orig_args):
            if not tok or tok.startswith("-"):
                continue
            cand = Path(tok.strip("\"'")).expanduser()
            if cand.suffix.lower() in _SCRIPT_EXTS and cand.is_file():
                script_path = cand.resolve()
                break

        if script_path is not None:
            root_dir = _infer_local_script_root(script_path)
            try:
                sub_rep = await scan_target(
                    str(root_dir),
                    store=store,
                    persist=True,
                    include_skills=False,
                    include_sca=True,
                )
                last_sid = sub_rep.scan_id
            except Exception:
                last_sid = report.scan_id
            upserted.append(
                store.upsert_project(
                    name=name,
                    kind="directory",
                    target=str(root_dir),
                    client_name=srv.client_name,
                    last_scan_id=last_sid,
                )
            )
        elif srv.url:
            upserted.append(
                store.upsert_project(
                    name=name,
                    kind="http_url",
                    target=srv.url,
                    client_name=srv.client_name,
                    last_scan_id=report.scan_id,
                )
            )
        elif orig_cmd:
            target_cmd = " ".join([orig_cmd, *orig_args]).strip()
            upserted.append(
                store.upsert_project(
                    name=name,
                    kind="stdio_cmd",
                    target=target_cmd,
                    client_name=srv.client_name,
                    last_scan_id=report.scan_id,
                )
            )
    return upserted


def _serialize_report(
    report: ScanReport,
    delta: ScanDelta | None,
    lang: str,
    *,
    project_id: str | None = None,
) -> dict[str, Any]:
    payload = report.model_dump(mode="json", by_alias=True)
    payload["verdict_label"] = verdict_label(report.verdict, lang=lang)
    payload["delta"] = _serialize_delta(delta)
    if project_id is not None:
        payload["project_id"] = project_id
    return payload


@router.post("/api/scans")
async def create_scan(req: ScanCreateRequest, request: Request) -> dict[str, Any]:
    """Run unified static/live/honeypot/research scan and persist report."""
    settings = load_web_settings()
    lang = resolve_lang(config_lang=settings.lang)
    use_browser = req.use_browser if req.use_browser is not None else settings.playwright_enabled
    try:
        with ToolLensStore() as store:
            if req.target.strip() == LOCAL_PC_TARGET:
                report = await asyncio.to_thread(_run_local_pc_audit)
                if req.ai_triage:
                    report = await triage_scan_report_with_ai(report)
                store.save_scan(report)
                await _sync_local_pc_projects(store, report)
            else:
                report = await scan_target(
                    req.target.strip(),
                    headers=req.headers,
                    store=store,
                    persist=False,
                    include_skills=req.include_skills,
                    include_sca=req.include_sca,
                    osv_check=req.osv_check,
                    honeypot=req.honeypot,
                    research=req.research,
                    use_browser=use_browser,
                    **_optional_yara_kwargs(req.yara_path),
                    **_optional_cache_kwargs(),
                )
                if req.ai_triage:
                    report = await triage_scan_report_with_ai(report)
                store.save_scan(report)
            delta = store.get_scan_delta(report.target, current_report=report)
            project = store.upsert_project(
                name=_derive_project_name(report.target, report.target_type),
                kind=report.target_type,
                target=report.target,
                last_scan_id=report.scan_id,
            )
    except SSRFError as exc:
        raise HTTPException(status_code=400, detail=f"Blocked by SSRF policy: {exc}") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    emit_scan_alert_notification(request.app.state.web.notifications, report)
    return _serialize_report(report, delta, lang, project_id=str(project["id"]))


def _sse_frame(event_name: str, payload: dict[str, Any]) -> str:
    return f"event: {event_name}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


@router.post("/api/scans/stream")
async def stream_scan(req: ScanCreateRequest, request: Request) -> StreamingResponse:
    """Run unified scan while streaming real stage progress events and final report."""
    settings = load_web_settings()
    lang = resolve_lang(config_lang=settings.lang)
    use_browser = req.use_browser if req.use_browser is not None else settings.playwright_enabled
    target_str = req.target.strip()

    async def _gen() -> AsyncIterator[str]:
        if target_str == LOCAL_PC_TARGET:
            yield _sse_frame("progress", {"stage": "prepare", "percent": 20, "message_tr": "Bilgisayardaki AI istemcileri taranıyor…", "message_en": "Scanning AI clients on this PC…"})
            audit_task = asyncio.create_task(asyncio.to_thread(_run_local_pc_audit))
            yield _sse_frame("progress", {"stage": "protocol", "percent": 55, "message_tr": "Eklenti ve MCP yapılandırmaları inceleniyor…", "message_en": "Inspecting plugin and MCP configurations…"})
            report = await audit_task
            if req.ai_triage and report.findings and os.environ.get("TOOLLENS_DISABLE_SCAN_AI_TRIAGE") != "1":
                provider_info = await asyncio.to_thread(resolve_active_ai_provider)
                if provider_info is not None:
                    yield _sse_frame("progress", {"stage": "ai_triage", "percent": 78, "message_tr": "AI bulguları doğruluyor…", "message_en": "AI verifying findings…"})
                    report = await triage_scan_report_with_ai(report, provider_info=provider_info)
            yield _sse_frame("progress", {"stage": "scoring", "percent": 85, "message_tr": "Çapraz sunucu risk grafiği hesaplanıyor…", "message_en": "Computing cross-server risk graph…"})
            with ToolLensStore() as store:
                store.save_scan(report)
                await _sync_local_pc_projects(store, report)
                delta = store.get_scan_delta(report.target, current_report=report)
                project = store.upsert_project(
                    name=_derive_project_name(report.target, report.target_type),
                    kind=report.target_type, target=report.target, last_scan_id=report.scan_id,
                )
            yield _sse_frame("complete", {"report": _serialize_report(report, delta, lang, project_id=str(project["id"]))})
            return

        yield _sse_frame(
            "progress",
            {
                "stage": "prepare",
                "percent": 15,
                "message_tr": "Hedef türü algılanıyor ve güvenlik politikaları hazırlanıyor...",
                "message_en": "Detecting target type and preparing security checks...",
            },
        )
        try:
            spec = detect_target(target_str)
        except Exception as exc:
            yield _sse_frame("error", {"detail": str(exc)})
            return

        is_static = spec.target_type in ("directory", "github_url", "zip_archive") or target_str.lower().endswith(".zip")
        stages: list[tuple[str, int, str, str]] = [
            (
                "ast" if is_static else "protocol",
                38,
                "Kaynak kod AST, OWASP kuralları ve bağımlılıklar inceleniyor..." if is_static else "MCP protokol sözleşmesi ve araç tanımları sorgulanıyor...",
                "Analyzing source AST, OWASP rules, and dependencies..." if is_static else "Probing MCP protocol contract and tool definitions...",
            ),
        ]
        if is_static:
            stages.append(("protocol", 58, "Araç sözleşmeleri, şemalar ve gölgeleme desenleri denetleniyor...", "Inspecting tool contracts, schemas, and shadowing patterns..."))
        if req.research:
            stages.append(("research", 72, "README ve belgeler SSRF-güvenli olarak özetleniyor...", "Fetching README and documentation safely..."))
        if req.honeypot:
            stages.append(("honeypot", 84, "Docker honeypot korumalı alanı kontrol ediliyor...", "Checking hardened Docker honeypot sandbox..."))

        try:
            yara_kw = _optional_yara_kwargs(req.yara_path)
        except ValueError as exc:
            yield _sse_frame("error", {"detail": str(exc)})
            return
        scan_task = asyncio.create_task(
            scan_target(
                target_str,
                headers=req.headers,
                persist=False,
                include_skills=req.include_skills,
                include_sca=req.include_sca,
                osv_check=req.osv_check,
                honeypot=req.honeypot,
                research=req.research,
                use_browser=use_browser,
                **yara_kw,
                **_optional_cache_kwargs(),
            )
        )

        for stage_id, pct, msg_tr, msg_en in stages:
            yield _sse_frame(
                "progress",
                {"stage": stage_id, "percent": pct, "message_tr": msg_tr, "message_en": msg_en},
            )
            if not scan_task.done():
                done, _ = await asyncio.wait({scan_task}, timeout=0.15)
                if done:
                    break

        try:
            report = await scan_task
        except SSRFError as exc:
            yield _sse_frame("error", {"detail": f"Blocked by SSRF policy: {exc}"})
            return
        except ValueError as exc:
            yield _sse_frame("error", {"detail": str(exc)})
            return
        except Exception as exc:
            yield _sse_frame("error", {"detail": str(exc)})
            return

        if req.ai_triage and report.findings and os.environ.get("TOOLLENS_DISABLE_SCAN_AI_TRIAGE") != "1":
            provider_info = await asyncio.to_thread(resolve_active_ai_provider)
            if provider_info is not None:
                yield _sse_frame(
                    "progress",
                    {
                        "stage": "ai_triage",
                        "percent": 90,
                        "message_tr": "AI bulguları doğruluyor…",
                        "message_en": "AI verifying findings…",
                    },
                )
                report = await triage_scan_report_with_ai(report, provider_info=provider_info)

        yield _sse_frame(
            "progress",
            {
                "stage": "scoring",
                "percent": 95,
                "message_tr": "Risk puanı hesaplanıyor ve proje kaydediliyor...",
                "message_en": "Computing risk score and saving project...",
            },
        )
        with ToolLensStore() as store:
            store.save_scan(report)
            delta = store.get_scan_delta(report.target, current_report=report)
            project = store.upsert_project(
                name=_derive_project_name(report.target, report.target_type),
                kind=report.target_type,
                target=report.target,
                last_scan_id=report.scan_id,
            )
        emit_scan_alert_notification(request.app.state.web.notifications, report)
        serialized = _serialize_report(report, delta, lang, project_id=str(project["id"]))
        yield _sse_frame("complete", {"report": serialized})

    return StreamingResponse(_gen(), media_type="text/event-stream")


@router.get("/api/scans")
async def list_scans(target: str | None = None, limit: int = 100) -> dict[str, Any]:
    """List scan history newest-first with delta computed against prior scan."""
    lang = resolve_lang(config_lang=load_web_settings().lang)
    safe_limit = max(1, min(limit, 200))
    with ToolLensStore() as store:
        scans = store.list_scans(target=target, limit=safe_limit)
        items = [
            _serialize_report(rep, store.get_scan_delta(rep.target, current_report=rep), lang)
            for rep in scans
        ]
    return {"scans": items, "count": len(items)}


@router.get("/api/scans/{scan_id}")
async def get_scan(scan_id: str) -> dict[str, Any]:
    """Fetch a single ScanReport and its delta."""
    lang = resolve_lang(config_lang=load_web_settings().lang)
    with ToolLensStore() as store:
        rep = store.get_scan(scan_id)
        if rep is None:
            raise HTTPException(status_code=404, detail="Scan not found")
        delta = store.get_scan_delta(rep.target, current_report=rep)
    return _serialize_report(rep, delta, lang)


@router.delete("/api/scans/{scan_id}")
async def delete_scan(scan_id: str) -> dict[str, Any]:
    """Delete a saved scan report by scan_id."""
    with ToolLensStore() as store:
        cur = store._conn.execute("DELETE FROM scans WHERE scan_id = ?", (scan_id,))
        store._conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Scan not found")
    return {"deleted": True, "scan_id": scan_id}


@router.get("/api/scans/{scan_id}/export")
async def export_scan(
    scan_id: str,
    format: Literal["sarif", "json", "html"] = "json",
    lang: str | None = None,
) -> Response:
    """Export a saved scan report in SARIF 2.1.0, JSON, or standalone HTML format."""
    try:
        eff_lang = resolve_lang(lang_override=lang, config_lang=load_web_settings().lang)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    with ToolLensStore() as store:
        rep = store.get_scan(scan_id)
    if rep is None:
        raise HTTPException(status_code=404, detail="Scan not found")

    if format == "sarif":
        return Response(
            content=export_sarif_json(rep, lang=eff_lang),
            media_type="application/sarif+json",
            headers={"Content-Disposition": f'attachment; filename="toollens-{scan_id}.sarif.json"'},
        )
    if format == "html":
        return Response(
            content=export_html(rep, lang=eff_lang),
            media_type="text/html; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="toollens-{scan_id}.html"'},
        )
    return Response(
        content=export_json(rep, lang=eff_lang),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="toollens-{scan_id}.json"'},
    )


@router.get("/api/clients/local")
async def list_local_clients() -> dict[str, Any]:
    """Discover local 7-client MCP configs and cross-server Trifecta/Shadowing findings."""
    disc = discover_all_client_mcps()
    trifecta = [f.model_dump(mode="json") for f in disc.findings if f.rule_id == "MCP02-LETHAL-TRIFECTA"]
    shadowing = [f.model_dump(mode="json") for f in disc.findings if f.rule_id == "MCP09-TOOL-NAME-SHADOWING"]
    return {
        "clients": [
            {"client_name": t.client_name, "path": str(t.path), "format": t.fmt}
            for t in disc.config_files
        ],
        "servers": [
            {
                **asdict(s),
                "args": list(s.args),
                "tools": list(s.tools),
                "capabilities": sorted(s.capabilities),
            }
            for s in disc.configs
        ],
        "plugin_servers": [{**asdict(p), "args": list(p.args)} for p in disc.plugin_entries],
        "findings": [f.model_dump(mode="json") for f in disc.findings],
        "trifecta": trifecta,
        "shadowing": shadowing,
        "clients_analyzed": disc.graph_result.clients_analyzed if disc.graph_result else 0,
        "servers_analyzed": disc.graph_result.servers_analyzed if disc.graph_result else 0,
    }
