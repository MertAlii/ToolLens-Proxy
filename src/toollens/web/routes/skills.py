"""Skills, plugins, hooks, and rules discovery & scanning API routes."""

from __future__ import annotations

from collections import defaultdict
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from toollens.analyzers.skills_plugins import scan_skills_and_plugins

router = APIRouter(prefix="/api/skills", tags=["skills"])


class SkillScanRequest(BaseModel):
    """Payload for POST /api/skills/scan."""

    path: str = Field(..., min_length=1)


def _classify_client(raw_path: str) -> str:
    low = raw_path.replace("\\", "/").lower()
    if "/.gemini/" in low or "antigravity" in low:
        return "antigravity"
    if "/.claude/" in low or "claude.md" in low or ".claude-plugin" in low:
        return "claude"
    if "/.codex/" in low or "agents.md" in low:
        return "codex"
    if "/.cursor/" in low or ".cursorrules" in low:
        return "cursor"
    if ".windsurf" in low:
        return "windsurf"
    if "copilot-instructions" in low:
        return "copilot"
    return "custom"


def _classify_kind(raw_path: str, section: str = "") -> str:
    low = raw_path.replace("\\", "/").lower()
    sec = section.lower()
    if "hook" in sec or "hooks.json" in low or "settings.json" in low:
        return "hook"
    if "plugin" in low or "mcp.json" in low or "config.toml" in low:
        return "plugin"
    if low.endswith((".md", ".mdc", ".cursorrules", ".windsurfrules")):
        return "skill" if "skill" in low else "rule"
    return "skill"


def _serialize_skill_result(res: Any) -> dict[str, Any]:
    grouped_artifacts: dict[str, dict[str, list[str]]] = defaultdict(lambda: defaultdict(list))
    for p in res.discovered_paths:
        client = _classify_client(p)
        kind = _classify_kind(p)
        grouped_artifacts[client][kind].append(p)

    skill_findings = []
    for f in res.skill_findings:
        item = f.model_dump(mode="json")
        item["client"] = _classify_client(f.skill_path)
        item["kind"] = _classify_kind(f.skill_path, f.section)
        skill_findings.append(item)

    script_findings = []
    for f in res.findings:
        item = f.model_dump(mode="json")
        item["client"] = _classify_client(f.location)
        item["kind"] = "script"
        script_findings.append(item)

    return {
        "files_scanned": res.files_scanned,
        "discovered_paths": res.discovered_paths,
        "grouped": {c: dict(kinds) for c, kinds in grouped_artifacts.items()},
        "skill_findings": skill_findings,
        "findings": script_findings,
    }


@router.get("/discover")
async def discover_skills(workspace: str | None = None) -> dict[str, Any]:
    """Discover and scan local Antigravity/Claude/Codex/Cursor/Windsurf skills, plugins, hooks, and rules."""
    ws = Path(workspace) if workspace else None
    res = scan_skills_and_plugins(workspace=ws, include_defaults=True)
    return _serialize_skill_result(res)


@router.post("/scan")
async def scan_skill_path(req: SkillScanRequest) -> dict[str, Any]:
    """Scan a user-specified skill, plugin, hook, or rules file/directory."""
    target = Path(req.path.strip()).expanduser()
    if not target.exists():
        raise HTTPException(status_code=404, detail=f"Path not found: {target}")
    res = scan_skills_and_plugins([target], include_defaults=False)
    return _serialize_skill_result(res)
