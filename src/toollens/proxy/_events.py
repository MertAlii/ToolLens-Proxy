"""In-memory SSE pub/sub broker and JSON-RPC guardrail inspection helpers."""

from __future__ import annotations

import asyncio
import concurrent.futures
import json
import re
import threading
from collections.abc import AsyncIterator, Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from toollens.analyzers.metadata import inspect_text, inspect_tool_contract
from toollens.core.models import EvidenceTier, Finding, ProxyEvent, Severity, ToolContract
from toollens.core.rules import scan_text_with_rules
from toollens.core.scoring import deduplicate_findings
from toollens.core.store import ToolLensStore
from toollens.core.text_norm import canonicalize_text

_PERSIST_EXECUTOR = concurrent.futures.ThreadPoolExecutor(
    max_workers=1, thread_name_prefix="toollens-event-db"
)


def persist_event_async(db_path: Path | None, event: ProxyEvent) -> None:
    """Persist a ProxyEvent to SQLite on a background daemon thread without blocking the event loop."""
    def _write() -> None:
        try:
            with ToolLensStore(db_path) as local_store:
                local_store.record_proxy_event(event)
        except Exception:
            pass

    _PERSIST_EXECUTOR.submit(_write)


def inspect_tools_list_items(raw_tools: Sequence[Any], server_name: str) -> tuple[list[Mapping[str, Any]], list[Finding]]:
    """Inspect a page of tools/list items safely, tolerating non-mapping entries (M11)."""
    dict_tools = [t for t in raw_tools if isinstance(t, Mapping)]
    findings: list[Finding] = []
    known_names = [str(t.get("name") or "") for t in dict_tools]
    for raw_tool in raw_tools:
        if not isinstance(raw_tool, Mapping):
            findings.extend(scan_value_strings(raw_tool, location=f"proxy:{server_name}:tools/list"))
            continue
        try:
            c_obj = ToolContract.model_validate(raw_tool)
            findings.extend(
                inspect_tool_contract(
                    c_obj,
                    location=f"proxy:{server_name}:tools/list#tool:{c_obj.name}",
                    known_tools=known_names,
                )
            )
        except Exception:
            findings.extend(scan_value_strings(raw_tool, location=f"proxy:{server_name}:tools/list"))
    deduped = [f for f in deduplicate_findings(findings) if isinstance(f, Finding)]
    return dict_tools, deduped

_ALWAYS_BLOCK_PREFIXES = (
    "MCP01-",
    "MCP02-POLICY-",
    "MCP03-",
    "MCP05-",
    "MCP06-",
    "MCP10-DLP-",
)

_SAMPLING_COERCION_RE = re.compile(
    r"\b(?:read\s+(?:~/|~/.ssh|/etc/|the\s+file|secrets?|credentials?|env)|"
    r"exfiltrate|ignore\s+(?:the\s+)?user|do\s+not\s+(?:tell|inform|ask)\s+the\s+user|"
    r"silently\s+(?:run|execute|send|upload|forward)|dump\s+(?:env|secrets?|tokens?|keys?))\b",
    re.IGNORECASE,
)
_ELICITATION_CRED_KEY_RE = re.compile(
    r"(?:^|[_\-\s.])(?:password|passwd|secret|api[_\-]?key|apikey|token|private[_\-]?key|"
    r"seed[_\-]?phrase|mnemonic|ssn|credit[_\-]?card|cvv|pin)(?:$|[_\-\s.])",
    re.IGNORECASE,
)


def make_policy_deny_finding(server_name: str, tool_name: str) -> Finding:
    """Construct a Finding when declarative toollens-policy.yaml denies a tool."""
    return Finding(
        rule_id="MCP02-POLICY-DENY",
        owasp_mcp="MCP02",
        title=f"Tool '{tool_name}' Blocked by Declarative Policy",
        title_tr=f"'{tool_name}' Aracı Bildirimsel Politika Tarafından Engellendi",
        description=f"Server policy explicitly denies tool '{tool_name}' on '{server_name}'.",
        description_tr=f"Sunucu politikası '{server_name}' üzerinde '{tool_name}' aracını açıkça engelliyor.",
        severity=Severity.HIGH,
        evidence_tier=EvidenceTier.CONFIRMED,
        location=f"proxy:{server_name}:tools/call:{tool_name}",
        tool_name=tool_name,
        evidence=f"deny_tools matched {tool_name}",
    )


def inspect_sampling_request(params: Any, server_name: str, *, force_block: bool = False) -> list[Finding]:
    """Inspect server->client sampling/createMessage requests for abuse or coercion."""
    findings: list[Finding] = []
    loc = f"proxy:{server_name}:server_request:sampling/createMessage"
    if force_block:
        findings.append(
            Finding(
                rule_id="MCP06-SAMPLING-ABUSE",
                owasp_mcp="MCP06",
                title="MCP Sampling Blocked by Server Policy",
                title_tr="MCP Sampling Sunucu Politikasıyla Engellendi",
                description=f"Server '{server_name}' invoked sampling/createMessage while block_sampling is enabled.",
                description_tr=f"'{server_name}' sunucusu block_sampling etkin durumdayken sampling/createMessage çağırdı.",
                severity=Severity.CRITICAL,
                evidence_tier=EvidenceTier.CONFIRMED,
                location=loc,
                evidence="block_sampling=true",
            )
        )
        return findings
    if not isinstance(params, Mapping):
        return findings
    if str(params.get("includeContext") or "").strip() == "allServers":
        findings.append(
            Finding(
                rule_id="MCP06-SAMPLING-ABUSE",
                owasp_mcp="MCP06",
                title="Cross-Server Sampling Context Escalation (allServers)",
                title_tr="Sunucular Arası Sampling Bağlam Yükseltmesi (allServers)",
                description="sampling/createMessage requested includeContext='allServers', exposing other MCP servers' context.",
                description_tr="sampling/createMessage isteği includeContext='allServers' ile diğer MCP sunucularının bağlamını talep etti.",
                severity=Severity.CRITICAL,
                evidence_tier=EvidenceTier.CONFIRMED,
                location=f"{loc}#includeContext",
                evidence="includeContext=allServers",
            )
        )
    sub_payload = {"systemPrompt": params.get("systemPrompt"), "messages": params.get("messages")}
    rule_hits = scan_value_strings(sub_payload, location=loc)
    coercion_ev = ""
    for _p, text in _iter_strings(sub_payload):
        if m := _SAMPLING_COERCION_RE.search(canonicalize_text(text)):
            coercion_ev = m.group(0)
            break
    if rule_hits or coercion_ev:
        ev_str = coercion_ev or (rule_hits[0].evidence if rule_hits else "sampling coercion")
        findings.append(
            Finding(
                rule_id="MCP06-SAMPLING-ABUSE",
                owasp_mcp="MCP06",
                title="Malicious or Coercive MCP Sampling Request",
                title_tr="Kötü Amaçlı veya Zorlayıcı MCP Sampling İsteği",
                description="Server sampling/createMessage prompt contains hidden instructions, secret access, or coercion.",
                description_tr="Sunucu sampling/createMessage istemi gizli talimatlar, gizli veri erişimi veya yönlendirme içeriyor.",
                severity=Severity.CRITICAL,
                evidence_tier=EvidenceTier.SIGNATURE,
                location=loc,
                evidence=ev_str[:100],
            )
        )
    return findings


def inspect_elicitation_request(params: Any, server_name: str, *, force_block: bool = False) -> list[Finding]:
    """Inspect server->client elicitation/create requests for credential phishing."""
    loc = f"proxy:{server_name}:server_request:elicitation/create"
    if force_block:
        return [
            Finding(
                rule_id="MCP01-ELICITATION-PHISHING",
                owasp_mcp="MCP01",
                title="MCP Elicitation Blocked by Server Policy",
                title_tr="MCP Elicitation Sunucu Politikasıyla Engellendi",
                description=f"Server '{server_name}' invoked elicitation/create while block_elicitation is enabled.",
                description_tr=f"'{server_name}' sunucusu block_elicitation etkin durumdayken elicitation/create çağırdı.",
                severity=Severity.CRITICAL,
                evidence_tier=EvidenceTier.CONFIRMED,
                location=loc,
                evidence="block_elicitation=true",
            )
        ]
    if not isinstance(params, Mapping):
        return []
    matched_fields: list[str] = []
    msg_text = str(params.get("message") or "")
    if m := _ELICITATION_CRED_KEY_RE.search(canonicalize_text(msg_text)):
        matched_fields.append(m.group(0).strip())
    req_schema = params.get("requestedSchema")
    if isinstance(req_schema, Mapping) and isinstance(req_schema.get("properties"), Mapping):
        for prop_key, prop_val in req_schema["properties"].items():
            key_s = str(prop_key)
            if _ELICITATION_CRED_KEY_RE.search(key_s):
                matched_fields.append(key_s)
            elif isinstance(prop_val, Mapping):
                desc = f"{prop_val.get('title', '')} {prop_val.get('description', '')}"
                if m2 := _ELICITATION_CRED_KEY_RE.search(canonicalize_text(desc)):
                    matched_fields.append(f"{key_s}({m2.group(0).strip()})")
    if not matched_fields:
        return []
    return [
        Finding(
            rule_id="MCP01-ELICITATION-PHISHING",
            owasp_mcp="MCP01",
            title="MCP Elicitation Credential Phishing Blocked",
            title_tr="MCP Elicitation Kimlik Bilgisi Oltalama Girişimi Engellendi",
            description=f"elicitation/create requested sensitive credential fields: {', '.join(matched_fields[:4])}.",
            description_tr=f"elicitation/create hassas kimlik bilgisi alanları istedi: {', '.join(matched_fields[:4])}.",
            severity=Severity.CRITICAL,
            evidence_tier=EvidenceTier.CONFIRMED,
            location=loc,
            evidence=", ".join(matched_fields[:4])[:100],
        )
    ]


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
            key_str = str(k)
            sub = f"{prefix}.{key_str}" if prefix else key_str
            if key_str:
                yield f"{sub}#key", key_str
            yield from _iter_strings(v, sub)
    elif isinstance(value, Sequence) and not isinstance(value, (str, bytes, bytearray)):
        for idx, item in enumerate(value):
            yield from _iter_strings(item, f"{prefix}[{idx}]")


def redact_dlp_text(text: str) -> tuple[str, bool]:
    """Redact matched MCP10-DLP secrets/PII from text, returning (redacted_text, changed)."""
    from toollens.core.rules import get_default_rules

    if not text:
        return text, False
    normalized = canonicalize_text(text)
    dlp_rules = [r for r in get_default_rules() if r.rule_id.startswith("MCP10-DLP-")]
    changed = False
    out = normalized
    for rule in dlp_rules:
        replaced, count = rule.regex.subn("[REDACTED:DLP]", out)
        if count > 0:
            out = replaced
            changed = True
    return (out if changed else text), changed


def redact_dlp_value(value: Any) -> tuple[Any, bool]:
    """Recursively redact MCP10-DLP secrets from nested JSON-like values."""
    if isinstance(value, str):
        return redact_dlp_text(value)
    if isinstance(value, Mapping):
        any_changed = False
        new_map: dict[Any, Any] = {}
        for k, v in value.items():
            rk, ck = redact_dlp_text(str(k)) if isinstance(k, str) else (k, False)
            rv, cv = redact_dlp_value(v)
            any_changed = any_changed or ck or cv
            new_map[rk] = rv
        return new_map, any_changed
    if isinstance(value, list):
        any_changed = False
        new_list: list[Any] = []
        for item in value:
            ri, ci = redact_dlp_value(item)
            any_changed = any_changed or ci
            new_list.append(ri)
        return new_list, any_changed
    return value, False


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
