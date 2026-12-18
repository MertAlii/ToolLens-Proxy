"""Skills, plugins, hooks, and rules discovery & scanning API routes (persistently cached)."""

from __future__ import annotations

import asyncio
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from toollens.web.routes._skills_cache import get_cached_skills_only, run_cached_discovery

router = APIRouter(prefix="/api/skills", tags=["skills"])


class SkillScanRequest(BaseModel):
    """Payload for POST /api/skills/scan."""

    path: str = Field(..., min_length=1)
    force: bool = True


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
    """Scan a user-specified skill, plugin, hook, or rules file/directory."""
    target = Path(req.path.strip()).expanduser()
    if not target.exists():
        raise HTTPException(status_code=404, detail=f"Path not found: {target}")
    return await asyncio.to_thread(run_cached_discovery, paths=[target], force=req.force)
