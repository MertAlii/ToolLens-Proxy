"""System health, Docker readiness, and user settings API routes."""

from __future__ import annotations

import sys
from typing import Any

from fastapi import APIRouter

from toollens import __version__
from toollens.analyzers.honeypot import check_docker_status
from toollens.core.config import get_db_path, get_pins_path, get_toollens_dir
from toollens.core.i18n import resolve_lang
from toollens.core.rules import get_default_rules
from toollens.core.store import ToolLensStore
from toollens.proxy.pins import PinStore
from toollens.web.state import WebSettingsPatch, load_web_settings, save_web_settings

router = APIRouter(prefix="/api/system", tags=["system"])


@router.get("/health")
async def system_health() -> dict[str, Any]:
    """Return backend version, SQLite WAL status, rules, and pins summary."""
    settings = load_web_settings()
    db_path = get_db_path()
    pins_path = get_pins_path()
    with ToolLensStore(db_path) as store:
        wal_mode = store.journal_mode()
        scans_count = len(store.list_scans(limit=100))
        events_count = len(store.list_proxy_events(limit=100))
    return {
        "status": "ok",
        "version": __version__,
        "python": sys.version.split()[0],
        "lang": resolve_lang(config_lang=settings.lang),
        "toollens_dir": str(get_toollens_dir()),
        "journal_mode": wal_mode,
        "rules_loaded": len(get_default_rules()),
        "pins_count": len(PinStore(pins_path).list_pins()),
        "recent_scans": scans_count,
        "recent_proxy_events": events_count,
    }


@router.get("/docker")
async def system_docker(refresh: bool = False) -> dict[str, Any]:
    """Probe local Docker daemon readiness (cached 8s unless refresh=true)."""
    ds = await check_docker_status(refresh=refresh)
    return {
        "available": ds.available,
        "daemon_running": ds.daemon_running,
        "cli_installed": ds.cli_installed,
        "version": ds.version,
        "error": ds.error,
        "guidance_en": ds.guidance_en,
        "guidance_tr": ds.guidance_tr,
    }


@router.get("/settings")
async def get_settings() -> dict[str, Any]:
    """Return persisted settings without ever echoing raw ai_api_key."""
    return load_web_settings().public_dict()


@router.put("/settings")
async def update_settings(patch: WebSettingsPatch) -> dict[str, Any]:
    """Update persisted settings and return sanitized representation."""
    updated = save_web_settings(patch)
    return updated.public_dict()
