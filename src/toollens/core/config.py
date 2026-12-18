"""Configuration management and ~/.toollens/ path helpers."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Literal

from pydantic import BaseModel

ThemeOption = Literal["light", "dark", "system"]
LangOption = Literal["tr", "en", "system"]
ProxyPolicy = Literal["enforce", "audit", "strict", "hitl"]
DlpMode = Literal["block", "redact"]
AiPolicy = Literal["balanced", "read_only", "autonomous"]


class ToolLensConfig(BaseModel):
    """Persisted user configuration stored under ~/.toollens/config.json."""

    theme: ThemeOption = "system"
    lang: LangOption = "system"
    onboarding_completed: bool = False
    proxy_policy: ProxyPolicy = "enforce"
    dlp_mode: DlpMode = "block"
    ai_policy: AiPolicy = "balanced"


def get_toollens_dir() -> Path:
    """Return the ToolLens home directory (~/.toollens or TOOLLENS_HOME override)."""
    override = os.environ.get("TOOLLENS_HOME", "").strip()
    if override:
        return Path(override).expanduser()
    return Path.home() / ".toollens"


def get_config_path() -> Path:
    """Return the default config file path (~/.toollens/config.json)."""
    return get_toollens_dir() / "config.json"


def get_db_path() -> Path:
    """Return the default SQLite WAL database path (~/.toollens/toollens.db)."""
    return get_toollens_dir() / "toollens.db"


def get_pins_path() -> Path:
    """Return the default MCP contract pins file path (~/.toollens/pins.json)."""
    return get_toollens_dir() / "pins.json"


def read_text_utf8_sig(path: Path) -> str:
    """Read a text file with utf-8-sig so Windows UTF-8 BOMs are stripped cleanly."""
    return path.read_text(encoding="utf-8-sig")


def load_config(path: Path | None = None) -> ToolLensConfig:
    """Load ToolLensConfig from disk, returning defaults if missing."""
    target = path or get_config_path()
    if not target.exists():
        return ToolLensConfig()
    raw = read_text_utf8_sig(target).strip()
    if not raw:
        return ToolLensConfig()
    data = json.loads(raw)
    return ToolLensConfig.model_validate(data)


def save_config(config: ToolLensConfig, path: Path | None = None) -> Path:
    """Persist ToolLensConfig to disk as UTF-8 JSON."""
    target = path or get_config_path()
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(config.model_dump_json(indent=2) + "\n", encoding="utf-8")
    return target
