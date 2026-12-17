"""Shared state and extended settings persistence for the ToolLens web backend."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from uuid import uuid4

from pydantic import BaseModel

from toollens.core.config import (
    AiPolicy,
    LangOption,
    ProxyPolicy,
    ThemeOption,
    ToolLensConfig,
    get_toollens_dir,
    load_config,
    read_text_utf8_sig,
    save_config,
)
from toollens.proxy.guardrails import SSEEventBroker


class WebSettings(BaseModel):
    """Extended UI, AI, and runtime preferences persisted locally."""

    theme: ThemeOption = "system"
    lang: LangOption = "system"
    onboarding_completed: bool = False
    proxy_policy: ProxyPolicy = "enforce"
    ai_policy: AiPolicy = "balanced"
    ai_provider: str = ""
    ai_model: str = ""
    ai_base_url: str = ""
    ai_api_key: str = ""
    playwright_enabled: bool = False
    tray_background: bool = False

    def public_dict(self) -> dict[str, Any]:
        """Return settings payload without echoing raw ai_api_key."""
        data = self.model_dump(mode="json", exclude={"ai_api_key"})
        data["has_api_key"] = bool(self.ai_api_key.strip())
        return data


class WebSettingsPatch(BaseModel):
    """Partial update payload for PUT /api/system/settings."""

    theme: ThemeOption | None = None
    lang: LangOption | None = None
    onboarding_completed: bool | None = None
    proxy_policy: ProxyPolicy | None = None
    ai_policy: AiPolicy | None = None
    ai_provider: str | None = None
    ai_model: str | None = None
    ai_base_url: str | None = None
    ai_api_key: str | None = None
    playwright_enabled: bool | None = None
    tray_background: bool | None = None


def get_web_settings_path() -> Path:
    """Return ~/.toollens/web_settings.json."""
    return get_toollens_dir() / "web_settings.json"


def load_web_settings() -> WebSettings:
    """Load WebSettings merged with core ToolLensConfig defaults."""
    core = load_config()
    path = get_web_settings_path()
    merged: dict[str, Any] = core.model_dump(mode="python")
    if path.is_file():
        try:
            raw = read_text_utf8_sig(path).strip()
            if raw:
                data = json.loads(raw)
                if isinstance(data, dict):
                    merged.update(data)
        except (OSError, json.JSONDecodeError):
            pass
    # Keep core config authoritative for shared fields if web_settings was absent.
    if not path.is_file():
        merged.update(core.model_dump(mode="python"))
    return WebSettings.model_validate(merged)


def save_web_settings(patch: WebSettingsPatch) -> WebSettings:
    """Persist updated settings atomically to web_settings.json and core config.json."""
    current = load_web_settings()
    updates = patch.model_dump(exclude_none=True)
    next_settings = current.model_copy(update=updates)

    core_cfg = ToolLensConfig(
        theme=next_settings.theme,
        lang=next_settings.lang,
        onboarding_completed=next_settings.onboarding_completed,
        proxy_policy=next_settings.proxy_policy,
        ai_policy=next_settings.ai_policy,
    )
    save_config(core_cfg)

    path = get_web_settings_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_name(f"{path.name}.{os.getpid()}.{uuid4().hex}.tmp")
    try:
        tmp_path.write_text(next_settings.model_dump_json(indent=2) + "\n", encoding="utf-8")
        os.replace(tmp_path, path)
    finally:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)
    return next_settings


@dataclass(slots=True)
class WebAppState:
    """Mutable runtime state attached to FastAPI app.state.web."""

    ipc_token: str | None = None
    broker: SSEEventBroker = field(default_factory=SSEEventBroker)
    pending_approvals: dict[str, tuple[Any, Any]] = field(default_factory=dict)
