"""Shared state and extended settings persistence for the ToolLens web backend."""

from __future__ import annotations

import json
import logging
import os
import re
import threading
import time
from collections import deque
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

from pydantic import BaseModel

from toollens.core.config import (
    AiPolicy,
    DlpMode,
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
from toollens.web.notifications import NotificationHub


class WebSettings(BaseModel):
    """Extended UI, AI, and runtime preferences persisted locally."""

    theme: ThemeOption = "system"
    lang: LangOption = "system"
    onboarding_completed: bool = False
    proxy_policy: ProxyPolicy = "enforce"
    dlp_mode: DlpMode = "block"
    ai_policy: AiPolicy = "balanced"
    ai_provider: str = ""
    ai_model: str = ""
    ai_base_url: str = ""
    ai_api_key: str = ""
    ai_speed_mode: str = "fast"
    ai_effort: str = "low"
    ai_fallback_providers: list[str] = []
    playwright_enabled: bool = False
    tray_background: bool = False
    autostart_enabled: bool = False
    terms_accepted: bool = False
    default_honeypot: bool = True
    default_research: bool = True
    auto_update_check: bool = True
    auto_scan_skills: bool = False
    notification_sound: bool = True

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
    dlp_mode: DlpMode | None = None
    ai_policy: AiPolicy | None = None
    ai_provider: str | None = None
    ai_model: str | None = None
    ai_base_url: str | None = None
    ai_api_key: str | None = None
    ai_speed_mode: str | None = None
    ai_effort: str | None = None
    ai_fallback_providers: list[str] | None = None
    playwright_enabled: bool | None = None
    tray_background: bool | None = None
    autostart_enabled: bool | None = None
    terms_accepted: bool | None = None
    default_honeypot: bool | None = None
    default_research: bool | None = None
    auto_update_check: bool | None = None
    auto_scan_skills: bool | None = None
    notification_sound: bool | None = None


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
        merged["onboarding_completed"] = bool(
            merged.get("onboarding_completed") and merged.get("terms_accepted")
        )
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
        dlp_mode=next_settings.dlp_mode,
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


_TOKEN_QUERY_RE = re.compile(r"([?&](?:token|api_key|key)=)[^&\s\"']+", re.IGNORECASE)


def redact_log_secrets(message: str) -> str:
    """Redact sensitive query params (such as ?token=...) before storing logs."""
    return _TOKEN_QUERY_RE.sub(r"\1***", message)


class LogRingBuffer(logging.Handler):
    """Thread-safe in-memory ring buffer of the most recent backend log records."""

    def __init__(self, maxlen: int = 500) -> None:
        super().__init__(level=logging.INFO)
        self._entries: deque[dict[str, Any]] = deque(maxlen=maxlen)
        self._buf_lock = threading.Lock()
        self._counter = 0
        self.setFormatter(logging.Formatter("%(message)s"))

    def emit(self, record: logging.LogRecord) -> None:
        try:
            message = self.format(record)
        except Exception:
            message = str(record.msg)
        self.append(record.levelname, record.name, message, record.created)

    def append(self, level: str, logger_name: str, message: str, created: float | None = None) -> dict[str, Any]:
        """Append a log entry (with sensitive query tokens redacted) and return it."""
        ts = datetime.fromtimestamp(created, timezone.utc) if created else datetime.now(timezone.utc)
        safe_msg = redact_log_secrets(message)
        with self._buf_lock:
            self._counter += 1
            entry = {
                "id": self._counter,
                "ts": ts.isoformat(),
                "level": level,
                "logger": logger_name,
                "message": safe_msg,
            }
            self._entries.append(entry)
        return entry

    def snapshot(self, limit: int = 200, after_id: int = 0) -> list[dict[str, Any]]:
        """Return up to `limit` newest entries with id > after_id (oldest first)."""
        with self._buf_lock:
            items = [e for e in self._entries if e["id"] > after_id]
        return items[-max(1, limit):]


_LOG_BUFFER = LogRingBuffer()


def get_log_buffer() -> LogRingBuffer:
    """Return the process-wide log ring buffer."""
    return _LOG_BUFFER


def attach_log_buffer() -> LogRingBuffer:
    """Attach the ring buffer to `toollens` and `uvicorn` loggers exactly once."""
    for name in ("toollens", "uvicorn", "uvicorn.error", "uvicorn.access"):
        lg = logging.getLogger(name)
        if _LOG_BUFFER not in lg.handlers:
            lg.addHandler(_LOG_BUFFER)
        if name == "toollens" and (lg.level == logging.NOTSET or lg.level > logging.INFO):
            lg.setLevel(logging.INFO)
    return _LOG_BUFFER


@dataclass(slots=True)
class WebAppState:
    """Mutable runtime state attached to FastAPI app.state.web."""

    ipc_token: str | None = None
    broker: SSEEventBroker = field(default_factory=SSEEventBroker)
    notifications: NotificationHub = field(default_factory=NotificationHub)
    pending_approvals: dict[str, tuple[Any, ...]] = field(default_factory=dict)
    _published_ids: deque[str] = field(default_factory=lambda: deque(maxlen=1000))
    _pub_lock: threading.Lock = field(default_factory=threading.Lock)

    def prune_stale_approvals(self, ttl_seconds: float = 600.0) -> int:
        """Drop pending_approvals older than ttl_seconds; return number removed."""
        now = time.monotonic()
        stale = [
            aid
            for aid, entry in self.pending_approvals.items()
            if len(entry) >= 4 and (now - float(entry[3])) > ttl_seconds
        ]
        for aid in stale:
            self.pending_approvals.pop(aid, None)
        return len(stale)

    def mark_published(self, event_id: str) -> None:
        """Record an event_id published in-process so cross-process tailer deduplicates it."""
        with self._pub_lock:
            if event_id not in self._published_ids:
                self._published_ids.append(event_id)

    def was_published(self, event_id: str) -> bool:
        """Return True if event_id was already published to the in-process broker."""
        with self._pub_lock:
            return event_id in self._published_ids

    def clear_published_ids(self) -> None:
        """Clear deduplication history of published proxy event IDs."""
        with self._pub_lock:
            self._published_ids.clear()

    def reset_runtime_state(self) -> None:
        """Clear in-memory published event IDs, pending approvals, and notifications."""
        self.clear_published_ids()
        self.pending_approvals.clear()
        self.notifications.clear()
