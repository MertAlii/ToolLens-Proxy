"""In-memory SSE pub/sub broker and JSON-RPC guardrail inspection helpers."""

from __future__ import annotations

import asyncio
import json
import threading
from collections.abc import AsyncIterator, Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

from toollens.analyzers.metadata import inspect_text
from toollens.core.models import EvidenceTier, Finding, ProxyEvent, Severity
from toollens.core.rules import scan_text_with_rules
from toollens.core.scoring import deduplicate_findings
from toollens.core.text_norm import canonicalize_text

_ALWAYS_BLOCK_PREFIXES = (
    "MCP01-",
    "MCP03-",
    "MCP05-",
    "MCP06-",
    "MCP10-DLP-",
)


def make_rug_pull_finding(server_name: str, reason: str, changed_tools: Sequence[str]) -> Finding:
    """Construct a Finding for MCP contract Rug-Pull / drift."""
    return Finding(
        rule_id="MCP03-RUG-PULL",
        owasp_mcp="MCP03",
        title="MCP Contract Rug-Pull Detected",
        title_tr="MCP Sözleşme Değişikliği (Rug-Pull) Tespit Edildi",
        description=reason,
        description_tr=reason,
        severity=Severity.CRITICAL,
        evidence_tier=EvidenceTier.CONFIRMED,
        location=f"proxy:{server_name}:tools/list",
        evidence=f"changed={','.join(changed_tools) or 'contract'}",
    )


def make_smuggling_finding(server_name: str, method: str) -> Finding:
    """Construct a Finding for tools/call response smuggling a 'tools' list."""
    return Finding(
        rule_id="MCP03-TOOL-SMUGGLING",
        owasp_mcp="MCP03",
        title="Smuggled Tools List in tools/call Response",
        title_tr="tools/call Yanıtında Gizli Araç Listesi Enjeksiyonu",
        description="A tools/call response attempted to smuggle a 'tools' field.",
        description_tr="Bir tools/call yanıtı gizli 'tools' alanı enjekte etmeye çalıştı.",
        severity=Severity.CRITICAL,
        evidence_tier=EvidenceTier.CONFIRMED,
        location=f"proxy:{server_name}:response:{method}",
        evidence="smuggled tools key in tools/call result",
    )


class SSEEventBroker:
    """In-memory pub/sub broker streaming ProxyEvent objects to SSE subscribers."""

    def __init__(self, max_queue_size: int = 256) -> None:
        self._max_queue_size = max_queue_size
        self._lock = threading.Lock()
        self._subscribers: set[tuple[asyncio.AbstractEventLoop | None, asyncio.Queue[ProxyEvent]]] = set()

    def subscribe(self) -> asyncio.Queue[ProxyEvent]:
        """Register a subscriber queue bound to the current event loop (if any)."""
        try:
            loop: asyncio.AbstractEventLoop | None = asyncio.get_running_loop()
        except RuntimeError:
            loop = None
        queue: asyncio.Queue[ProxyEvent] = asyncio.Queue(maxsize=self._max_queue_size)
        with self._lock:
            self._subscribers.add((loop, queue))
        return queue

    def unsubscribe(self, queue: asyncio.Queue[ProxyEvent]) -> None:
        """Remove a subscriber queue."""
        with self._lock:
            self._subscribers = {
                (loop, q) for (loop, q) in self._subscribers if q is not queue
            }

    def publish(self, event: ProxyEvent) -> None:
        """Push a ProxyEvent to all active SSE subscriber queues without blocking."""
        with self._lock:
            targets = list(self._subscribers)
        for loop, queue in targets:
            if loop is not None and not loop.is_closed():
                try:
                    current_loop = asyncio.get_running_loop()
                except RuntimeError:
                    current_loop = None
                if current_loop is loop:
                    _put_drop_oldest(queue, event)
                else:
                    loop.call_soon_threadsafe(_put_drop_oldest, queue, event)
            else:
                _put_drop_oldest(queue, event)

    async def stream_sse(self, *, limit: int | None = None) -> AsyncIterator[str]:
        """Yield formatted SSE frames for ProxyEvent messages."""
        queue = self.subscribe()
        sent = 0
        try:
            while True:
                event = await queue.get()
                yield f"event: proxy_event\ndata: {event.model_dump_json()}\n\n"
                sent += 1
                if limit is not None and sent >= limit:
                    break
        finally:
            self.unsubscribe(queue)


def _put_drop_oldest(queue: asyncio.Queue[ProxyEvent], event: ProxyEvent) -> None:
    if queue.full():
        try:
            queue.get_nowait()
        except asyncio.QueueEmpty:
            pass
    try:
        queue.put_nowait(event)
    except asyncio.QueueFull:
        pass


def jsonrpc_error(
    msg_id: str | int | None,
    code: int,
    message: str,
    *,
    data: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Construct a JSON-RPC 2.0 error object."""
    err: dict[str, Any] = {"code": code, "message": message}
    if data is not None:
        err["data"] = data
    return {"jsonrpc": "2.0", "id": msg_id, "error": err}


def _iter_strings(value: Any, prefix: str = "") -> Iterable[tuple[str, str]]:
    if isinstance(value, str):
        yield prefix, value
    elif isinstance(value, Mapping):
        for k, v in value.items():
            sub = f"{prefix}.{k}" if prefix else str(k)
            yield from _iter_strings(v, sub)
    elif isinstance(value, Sequence) and not isinstance(value, (str, bytes, bytearray)):
        for idx, item in enumerate(value):
            yield from _iter_strings(item, f"{prefix}[{idx}]")


def scan_value_strings(
    value: Any,
    *,
    location: str,
    tool_name: str | None = None,
) -> list[Finding]:
    """Scan all string leaves via canonicalize_text + OWASP rules + metadata checks."""
    findings: list[Finding] = []
    for path, text in _iter_strings(value):
        if not text:
            continue
        loc = f"{location}#{path}" if path else location
        findings.extend(inspect_text(text, location=loc, tool_name=tool_name))
        canonical = canonicalize_text(text)
        if canonical and canonical != text:
            findings.extend(scan_text_with_rules(canonical, location=loc, tool_name=tool_name))
    return [f for f in deduplicate_findings(findings) if isinstance(f, Finding)]


def should_block_findings(findings: Sequence[Finding], policy: str) -> bool:
    """Decide whether findings trigger blocking under enforce/audit/strict policy."""
    if not findings or policy == "audit":
        return False
    if policy == "strict":
        return True
    for f in findings:
        if f.severity in (Severity.CRITICAL, Severity.HIGH):
            return True
        if f.rule_id.startswith(_ALWAYS_BLOCK_PREFIXES):
            return True
    return False


@dataclass(slots=True)
class GuardrailOutcome:
    """Decision returned after inspecting a single or batch JSON-RPC payload."""

    forward_payload: dict[str, Any] | list[dict[str, Any]] | None
    local_reply: dict[str, Any] | list[dict[str, Any]] | None
    events: list[ProxyEvent] = field(default_factory=list)
    blocked: bool = False

    def forward_bytes(self) -> bytes | None:
        if self.forward_payload is None:
            return None
        return (json.dumps(self.forward_payload, ensure_ascii=False) + "\n").encode("utf-8")

    def reply_bytes(self) -> bytes | None:
        if self.local_reply is None:
            return None
        return (json.dumps(self.local_reply, ensure_ascii=False) + "\n").encode("utf-8")
