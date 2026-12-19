"""Thread-safe NotificationHub with atomic JSON persistence and asyncio SSE fan-out."""

from __future__ import annotations

import asyncio
import json
import os
import threading
from collections import deque
from collections.abc import Mapping
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

from pydantic import BaseModel, Field

from toollens.core.config import get_toollens_dir, read_text_utf8_sig

_MAX_ITEMS = 100


class NotificationItem(BaseModel):
    """Single in-app & desktop notification record."""

    id: str = Field(default_factory=lambda: uuid4().hex[:16])
    ts: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    kind: str = "system_test"  # proxy_block | rug_pull | trifecta | hitl_pending | scan_alert | system_test
    severity: str = "info"  # critical | high | medium | low | info
    title_tr: str = ""
    title_en: str = ""
    body_tr: str = ""
    body_en: str = ""
    route: str = "/guard"
    read: bool = False
    metadata: dict[str, Any] = Field(default_factory=dict)


def _put_drop_oldest(queue: asyncio.Queue[NotificationItem], item: NotificationItem) -> None:
    if queue.full():
        try:
            queue.get_nowait()
        except asyncio.QueueEmpty:
            pass
    try:
        queue.put_nowait(item)
    except asyncio.QueueFull:
        pass


class NotificationHub:
    """Thread-safe ring buffer (max 100) backed by ~/.toollens/notifications.json + SSE fan-out."""

    def __init__(self, path: Path | None = None, *, maxlen: int = _MAX_ITEMS) -> None:
        self._explicit_path = path
        self._maxlen = max(10, maxlen)
        self._lock = threading.Lock()
        self._loaded_path: Path | None = None
        self._items: deque[NotificationItem] = deque(maxlen=self._maxlen)
        self._subscribers: set[tuple[asyncio.AbstractEventLoop | None, asyncio.Queue[NotificationItem]]] = set()

    def _resolve_path(self) -> Path:
        return self._explicit_path or (get_toollens_dir() / "notifications.json")

    def _ensure_loaded_unlocked(self) -> Path:
        path = self._resolve_path()
        if self._loaded_path == path:
            return path
        self._items.clear()
        self._loaded_path = path
        if path.is_file():
            try:
                raw = read_text_utf8_sig(path).strip()
                if raw:
                    data = json.loads(raw)
                    rows = data.get("items", data) if isinstance(data, dict) else data
                    if isinstance(rows, list):
                        for row in rows[-self._maxlen :]:
                            if isinstance(row, dict):
                                self._items.append(NotificationItem.model_validate(row))
            except Exception:
                pass
        return path

    def _persist_unlocked(self, path: Path) -> None:
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            payload = {"version": 1, "items": [i.model_dump(mode="json") for i in self._items]}
            serialized = json.dumps(payload, indent=2, ensure_ascii=False) + "\n"
            tmp = path.with_name(f"{path.name}.{os.getpid()}.{uuid4().hex}.tmp")
            try:
                tmp.write_text(serialized, encoding="utf-8")
                os.replace(tmp, path)
            finally:
                if tmp.exists():
                    tmp.unlink(missing_ok=True)
        except Exception:
            pass

    def subscribe(self) -> asyncio.Queue[NotificationItem]:
        """Register an SSE subscriber queue bound to the current running event loop."""
        try:
            loop: asyncio.AbstractEventLoop | None = asyncio.get_running_loop()
        except RuntimeError:
            loop = None
        q: asyncio.Queue[NotificationItem] = asyncio.Queue(maxsize=128)
        with self._lock:
            self._subscribers.add((loop, q))
        return q

    def unsubscribe(self, queue: asyncio.Queue[NotificationItem]) -> None:
        with self._lock:
            self._subscribers = {(lp, q) for (lp, q) in self._subscribers if q is not queue}

    def _fanout(self, item: NotificationItem) -> None:
        with self._lock:
            targets = list(self._subscribers)
        for loop, q in targets:
            if loop is not None and not loop.is_closed():
                try:
                    cur = asyncio.get_running_loop()
                except RuntimeError:
                    cur = None
                if cur is loop:
                    _put_drop_oldest(q, item)
                else:
                    loop.call_soon_threadsafe(_put_drop_oldest, q, item)
            else:
                _put_drop_oldest(q, item)

    def push(
        self,
        *,
        kind: str,
        severity: str,
        title_tr: str,
        title_en: str,
        body_tr: str,
        body_en: str,
        route: str = "/guard",
        metadata: Mapping[str, Any] | None = None,
    ) -> NotificationItem:
        """Append a notification, persist atomically, and broadcast to SSE subscribers."""
        item = NotificationItem(
            kind=kind,
            severity=severity,
            title_tr=title_tr,
            title_en=title_en,
            body_tr=body_tr,
            body_en=body_en,
            route=route,
            metadata=dict(metadata or {}),
        )
        with self._lock:
            path = self._ensure_loaded_unlocked()
            self._items.append(item)
            self._persist_unlocked(path)
        self._fanout(item)
        return item

    def list_items(self) -> tuple[list[dict[str, Any]], int]:
        """Return (items newest-first, unread_count)."""
        with self._lock:
            self._ensure_loaded_unlocked()
            items = list(reversed(self._items))
        unread = sum(1 for i in items if not i.read)
        return [i.model_dump(mode="json") for i in items], unread

    def mark_read(self, item_id: str | None = None) -> int:
        """Mark one notification or all notifications as read; return remaining unread count."""
        with self._lock:
            path = self._ensure_loaded_unlocked()
            changed = False
            for item in self._items:
                if item_id is None or item.id == item_id:
                    if not item.read:
                        item.read = True
                        changed = True
            if changed:
                self._persist_unlocked(path)
            return sum(1 for i in self._items if not i.read)

    def clear(self) -> int:
        """Clear all notifications and return count cleared."""
        with self._lock:
            path = self._ensure_loaded_unlocked()
            count = len(self._items)
            self._items.clear()
            self._persist_unlocked(path)
            return count


def is_synthetic_proxy_event(ev: Any) -> bool:
    """Return True if a ProxyEvent originated from the synthetic live-test simulation."""
    meta = getattr(ev, "metadata", None) or {}
    if meta.get("synthetic") is True:
        return True
    return str(getattr(ev, "server_name", "")) == "live-test-server"


def emit_proxy_event_notification(hub: NotificationHub, ev: Any) -> NotificationItem | None:
    """Emit a NotificationItem for real (non-synthetic) proxy blocks, rug-pulls, or trifecta alerts."""
    if is_synthetic_proxy_event(ev):
        return None
    meta = getattr(ev, "metadata", None) or {}
    rule_ids = [getattr(f, "rule_id", "") for f in (getattr(ev, "findings", None) or ())]
    is_trifecta = "MCP10-LIVE-TRIFECTA" in rule_ids or "MCP10-LIVE-TRIFECTA" in (getattr(ev, "reason", "") or "")
    action = str(getattr(ev, "action", ""))
    if action != "block" and not is_trifecta:
        return None

    code = meta.get("code")
    server = str(getattr(ev, "server_name", "mcp"))
    reason = str(getattr(ev, "reason", ""))
    if is_trifecta:
        kind, sev = "trifecta", "critical"
        t_tr, t_en = f"Canlı Ölümcül Üçlü ({server})", f"Live Lethal Trifecta ({server})"
    elif code == -32099:
        kind, sev = "rug_pull", "critical"
        t_tr, t_en = f"Sözleşme Değişikliği / Rug-Pull ({server})", f"Contract Rug-Pull Blocked ({server})"
    else:
        kind, sev = "proxy_block", "high"
        t_tr, t_en = f"Proxy Tehdit Engelledi ({server})", f"Proxy Blocked Threat ({server})"

    return hub.push(
        kind=kind,
        severity=sev,
        title_tr=t_tr,
        title_en=t_en,
        body_tr=reason[:220],
        body_en=reason[:220],
        route="/guard",
        metadata={"event_id": getattr(ev, "event_id", ""), "server_name": server, "code": code, "rule_ids": rule_ids},
    )


def emit_hitl_notification(hub: NotificationHub, rec: Mapping[str, Any]) -> NotificationItem:
    """Emit a NotificationItem when a new pending HITL approval appears."""
    srv = str(rec.get("server_name") or "mcp")
    tool = str(rec.get("tool_name") or "tools/call")
    reason = str(rec.get("reason") or "High-risk tool call awaiting approval")
    return hub.push(
        kind="hitl_pending",
        severity="high",
        title_tr=f"İnsan Onayı Bekleniyor: {srv} / {tool}",
        title_en=f"HITL Approval Needed: {srv} / {tool}",
        body_tr=reason[:220],
        body_en=reason[:220],
        route="/guard",
        metadata={"approval_id": str(rec.get("id") or ""), "server_name": srv, "tool_name": tool},
    )


def emit_scan_alert_notification(hub: NotificationHub, report: Any) -> NotificationItem | None:
    """Emit a scan_alert notification when a scan finishes with HIGH_RISK or CRITICAL_RISK."""
    verdict_val = str(getattr(getattr(report, "verdict", None), "value", getattr(report, "verdict", "")))
    if verdict_val not in ("high_risk", "critical_risk"):
        return None
    target = str(getattr(report, "target", ""))
    total = len(getattr(report, "findings", None) or ()) + len(getattr(report, "skill_findings", None) or ())
    sev = "critical" if verdict_val == "critical_risk" else "high"
    return hub.push(
        kind="scan_alert",
        severity=sev,
        title_tr=f"Yüksek Riskli Tarama Sonucu ({total} bulgu)",
        title_en=f"High-Risk Scan Completed ({total} findings)",
        body_tr=f"{target} taramasında {total} güvenlik bulgusu tespit edildi.",
        body_en=f"Scan of {target} detected {total} security finding(s).",
        route="/",
        metadata={"scan_id": getattr(report, "scan_id", ""), "target": target, "verdict": verdict_val},
    )
