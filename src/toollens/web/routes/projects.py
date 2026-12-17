"""Project workspace registry routes (/api/projects) with latest scan & chat counts."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from toollens.core.i18n import resolve_lang, verdict_label
from toollens.core.store import ToolLensStore
from toollens.web.state import load_web_settings

router = APIRouter(prefix="/api/projects", tags=["projects"])


class ProjectUpsertRequest(BaseModel):
    """Payload for POST /api/projects."""

    name: str = Field(..., min_length=1, max_length=200)
    kind: str = Field(default="directory", min_length=1, max_length=64)
    target: str = Field(..., min_length=1, max_length=2000)
    client_name: str = ""
    last_scan_id: str | None = None
    id: str | None = None


def _enrich_project(store: ToolLensStore, project: dict[str, Any], lang: str) -> dict[str, Any]:
    item = dict(project)
    last_scan: dict[str, Any] | None = None
    scan_id = project.get("last_scan_id")
    rep = store.get_scan(str(scan_id)) if scan_id else None
    if rep is None and project.get("target"):
        recent = store.list_scans(target=str(project["target"]), limit=1)
        rep = recent[0] if recent else None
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


@router.delete("/{project_id}")
async def delete_project(project_id: str) -> dict[str, Any]:
    """Delete a project by id."""
    with ToolLensStore() as store:
        removed = store.delete_project(project_id)
    if not removed:
        raise HTTPException(status_code=404, detail="Project not found")
    return {"deleted": True, "project_id": project_id}
