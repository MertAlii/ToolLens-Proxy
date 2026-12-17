"""Scan execution, history with deltas, export, and local 7-client MCP inventory."""

from __future__ import annotations

from dataclasses import asdict
from pathlib import Path
from typing import Any, Literal
from urllib.parse import urlparse

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field

from toollens.analyzers.orchestrator import scan_target
from toollens.benchmark.export import export_html, export_json, export_sarif_json
from toollens.core.i18n import resolve_lang, verdict_label
from toollens.core.models import ScanReport
from toollens.core.ssrf import SSRFError
from toollens.core.store import ScanDelta, ToolLensStore
from toollens.proxy.client_config import discover_all_client_mcps
from toollens.web.state import load_web_settings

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
async def create_scan(req: ScanCreateRequest) -> dict[str, Any]:
    """Run unified static/live/honeypot/research scan and persist report."""
    settings = load_web_settings()
    lang = resolve_lang(config_lang=settings.lang)
    use_browser = req.use_browser if req.use_browser is not None else settings.playwright_enabled
    try:
        with ToolLensStore() as store:
            report = await scan_target(
                req.target.strip(),
                headers=req.headers,
                store=store,
                persist=True,
                include_skills=req.include_skills,
                include_sca=req.include_sca,
                honeypot=req.honeypot,
                research=req.research,
                use_browser=use_browser,
            )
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
    return _serialize_report(report, delta, lang, project_id=str(project["id"]))


@router.get("/api/scans")
async def list_scans(target: str | None = None, limit: int = 50) -> dict[str, Any]:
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
    eff_lang = resolve_lang(lang_override=lang, config_lang=load_web_settings().lang)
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
        "findings": [f.model_dump(mode="json") for f in disc.findings],
        "trifecta": trifecta,
        "shadowing": shadowing,
        "clients_analyzed": disc.graph_result.clients_analyzed if disc.graph_result else 0,
        "servers_analyzed": disc.graph_result.servers_analyzed if disc.graph_result else 0,
    }
