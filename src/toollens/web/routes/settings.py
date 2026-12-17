"""Direct /api/settings alias backed by WebSettings persistence."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from toollens.web.state import WebSettingsPatch, load_web_settings, save_web_settings

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("")
@router.get("/")
async def get_settings_alias() -> dict[str, Any]:
    """Return persisted settings without echoing raw ai_api_key."""
    return load_web_settings().public_dict()


@router.put("")
@router.put("/")
async def update_settings_alias(patch: WebSettingsPatch) -> dict[str, Any]:
    """Update persisted settings and return sanitized representation."""
    return save_web_settings(patch).public_dict()
