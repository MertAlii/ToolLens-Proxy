"""Runtime MCP guardrails: policy enforcement, canonical inspection, SSE, and audit."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Any, Literal

from toollens.core.config import ProxyPolicy, load_config
from toollens.core.hashing import canonical_hash
from toollens.core.models import Finding, ProxyEvent
from toollens.core.scoring import compute_risk_score
from toollens.core.store import ToolLensStore
from toollens.proxy._events import (
    GuardrailOutcome,
    SSEEventBroker,
    inspect_tools_list_items,
    jsonrpc_error,
    make_rug_pull_finding,
    make_smuggling_finding,
    persist_event_async,
    redact_dlp_value,
    scan_value_strings,
    should_block_findings,
)
from toollens.proxy.framing import (
    FramedMessage,
    FramingError,
    PendingRequests,
    inspect_jsonrpc_bytes,
    inspect_jsonrpc_payload,
)
from toollens.proxy.hitl import HitlApprovalStore
from toollens.proxy.notify import send_os_notification_async
from toollens.proxy.pins import PinStore, PinStoreError, build_contract_payload
from toollens.proxy.trifecta import LiveTrifectaTracker, get_shared_trifecta_tracker

ERR_RUG_PULL = -32099
ERR_SECURITY_BLOCK = -32098
ERR_INVALID_FRAME = -32600
VALID_POLICIES = frozenset({"enforce", "audit", "strict", "hitl"})

__all__ = [
    "ERR_INVALID_FRAME", "ERR_RUG_PULL", "ERR_SECURITY_BLOCK",
    "GuardrailOutcome", "ProxyGuardrails", "SSEEventBroker", "VALID_POLICIES",
]


class ProxyGuardrails:
    """Stateful per-session MCP proxy security inspector and policy enforcer."""

    def __init__(
        self,
        *,
        server_name: str = "default",
        policy: ProxyPolicy | str | None = None,
        pin_store: PinStore | None = None,
        store: ToolLensStore | None = None,
        db_path: Path | None = None,
        broker: SSEEventBroker | None = None,
        notify_on_block: bool = True,
        dlp_mode: Literal["block", "redact"] = "block",
        hitl_enabled: bool = False,
        hitl_store: HitlApprovalStore | None = None,
        hitl_timeout: float = 30.0,
        trifecta_tracker: LiveTrifectaTracker | None = None,
    ) -> None:
        self._auto_policy = policy == "auto"
        resolved = load_config().proxy_policy if (policy is None or self._auto_policy) else str(policy)
        if resolved not in VALID_POLICIES:
            raise ValueError(f"Unsupported proxy policy: {resolved!r}")
        if dlp_mode not in ("block", "redact"):
            raise ValueError(f"Unsupported dlp_mode: {dlp_mode!r}")
        self.server_name, self.policy, self.dlp_mode = server_name, str(resolved), dlp_mode
        self.pin_store = pin_store or PinStore()
        self.store, self.db_path = store, db_path
        self.broker = broker or SSEEventBroker()
        self.notify_on_block = notify_on_block
        self.hitl_enabled = hitl_enabled or (self.policy == "hitl")
        self.hitl_store = hitl_store
        self.hitl_timeout = hitl_timeout
        self.trifecta_tracker = trifecta_tracker if trifecta_tracker is not None else get_shared_trifecta_tracker()
        self.pending = PendingRequests()
        self._session_instructions = ""
        self._last_contract_hash = ""
        self._pending_tools_pages: list[Mapping[str, Any]] = []

    def _active_policy(self) -> str:
        if self._auto_policy:
            cfg_pol = str(load_config().proxy_policy)
            if cfg_pol in VALID_POLICIES:
                self.policy = cfg_pol
        return self.policy

    def _emit_event(self, event: ProxyEvent) -> None:
        if self.store is not None:
            self.store.record_proxy_event(event)
        else:
            persist_event_async(self.db_path, event)
        self.broker.publish(event)
        if self.notify_on_block and event.action in ("block", "rug_pull", "audit"):
            if event.action != "audit" or event.findings:
                send_os_notification_async(
                    f"ToolLens Proxy [{event.action.upper()}] {self.server_name}",
                    f"{event.method}: {event.reason}",
                    severity="critical" if event.action == "block" else "medium",
                )

    def _build_event(
        self, *, method: str, tool_name: str | None, action: str, reason: str,
        findings: Sequence[Finding] = (), contract_hash: str = "", metadata: dict[str, Any] | None = None,
    ) -> ProxyEvent:
        score, _ = compute_risk_score(findings, tools_inspected=1 if findings else 0)
        return ProxyEvent(
            server_name=self.server_name, method=method, tool_name=tool_name, action=action,
            policy=self._active_policy(), reason=reason, risk_score=score,
            contract_hash=contract_hash or self._last_contract_hash,
            findings=list(findings), metadata=metadata or {},
        )

    def _block_or_audit(
        self, *, msg_id: str | int | None, method: str, tool_name: str | None, code: int,
        reason: str, findings: Sequence[Finding], contract_hash: str = "",
        metadata: dict[str, Any] | None = None, force_block: bool = False,
    ) -> tuple[bool, dict[str, Any] | None, ProxyEvent]:
        block = force_block or self._active_policy() != "audit"
        action = "block" if block else "audit"
        ev = self._build_event(
            method=method, tool_name=tool_name, action=action, reason=reason,
            findings=findings, contract_hash=contract_hash, metadata={"code": code, **(metadata or {})},
        )
        self._emit_event(ev)
        err = (
            jsonrpc_error(msg_id, code, reason, data={"rule_ids": [f.rule_id for f in findings]} if findings else None)
            if block else None
        )
        return block, err, ev

    def _try_redact_dlp(
        self,
        payload: dict[str, Any],
        field_key: str,
        *,
        method: str,
        tool_name: str | None,
        findings: Sequence[Finding],
    ) -> tuple[dict[str, Any], ProxyEvent] | None:
        if self.dlp_mode != "redact" or not findings:
            return None
        if not all(f.rule_id.startswith("MCP10-DLP-") for f in findings):
            return None
        redacted_val, changed = redact_dlp_value(payload.get(field_key))
        if not changed:
            return None
        sanitized = dict(payload)
        sanitized[field_key] = redacted_val
        ev = self._build_event(
            method=method, tool_name=tool_name, action="audit",
            reason=f"Redacted DLP secret(s) in {method}",
            findings=findings, metadata={"redacted": True},
        )
        self._emit_event(ev)
        return sanitized, ev

    def _inspect_hitl(
        self, msg: FramedMessage, method: str, tool_name: str | None, reason: str, findings: Sequence[Finding],
    ) -> tuple[dict[str, Any] | None, dict[str, Any] | None, ProxyEvent]:
        h_store = self.hitl_store or HitlApprovalStore()
        decision = h_store.request_approval(
            self.server_name, tool_name or method, reason,
            [f.rule_id for f in findings], timeout_sec=self.hitl_timeout,
        )
        if decision == "allow":
            ev = self._build_event(
                method=method, tool_name=tool_name, action="allow",
                reason=f"HITL approved {method} ({tool_name or 'unknown'})",
                findings=findings, metadata={"hitl_decision": "allow"},
            )
            self._emit_event(ev)
            return msg.payload, None, ev
        _, reply, ev = self._block_or_audit(
            msg_id=msg.msg_id, method=method, tool_name=tool_name, code=ERR_SECURITY_BLOCK,
            reason=f"HITL denied {method} ({findings[0].rule_id})",
            findings=findings, metadata={"hitl_decision": "deny"}, force_block=True,
        )
        return None, (reply if msg.kind == "request" else None), ev

    def _inspect_client_msg(
        self, msg: FramedMessage,
    ) -> tuple[dict[str, Any] | None, dict[str, Any] | None, ProxyEvent | None]:
        eff_policy, method, params = self._active_policy(), msg.method or "unknown", msg.payload.get("params")
        tool_name: str | None = None
        if method == "tools/call" and isinstance(params, Mapping):
            raw_name = params.get("name")
            tool_name = str(raw_name) if raw_name is not None else None
            if eff_policy == "strict":
                try:
                    pin = self.pin_store.get_pin(self.server_name, fail_closed=True)
                except PinStoreError as exc:
                    _, reply, ev = self._block_or_audit(
                        msg_id=msg.msg_id, method=method, tool_name=tool_name,
                        code=ERR_RUG_PULL, reason=str(exc), findings=(), force_block=True,
                    )
                    return None, (reply if msg.kind == "request" else None), ev
                if pin is None or (pin.tool_hashes and tool_name not in pin.tool_hashes):
                    reason = (
                        f"Unpinned tool '{tool_name}' blocked under strict policy"
                        if pin is not None else f"Unpinned server '{self.server_name}' blocked under strict policy"
                    )
                    _, reply, ev = self._block_or_audit(
                        msg_id=msg.msg_id, method=method, tool_name=tool_name,
                        code=ERR_RUG_PULL, reason=reason, findings=(), force_block=True,
                    )
                    return None, (reply if msg.kind == "request" else None), ev

        findings = scan_value_strings(params, location=f"proxy:{self.server_name}:request:{method}", tool_name=tool_name)
        trifecta_hit = self.trifecta_tracker.record_activity(
            server_name=self.server_name, method=method, tool_name=tool_name,
            payload=params, findings=findings, direction="client_to_server",
        )
        if trifecta_hit is not None:
            findings = [*findings, trifecta_hit]
        if should_block_findings(findings, eff_policy):
            redacted = self._try_redact_dlp(msg.payload, "params", method=method, tool_name=tool_name, findings=findings)
            if redacted is not None:
                return redacted[0], None, redacted[1]
            reason = f"Blocked {method} due to {findings[0].rule_id}"
            if (eff_policy == "hitl" or self.hitl_enabled) and method == "tools/call":
                return self._inspect_hitl(msg, method, tool_name, reason, findings)
            _, reply, ev = self._block_or_audit(
                msg_id=msg.msg_id, method=method, tool_name=tool_name,
                code=ERR_SECURITY_BLOCK, reason=reason, findings=findings,
            )
            return None, (reply if msg.kind == "request" else None), ev

        if findings:
            ev = self._build_event(
                method=method, tool_name=tool_name, action="audit",
                reason=f"Audited {method} with {len(findings)} finding(s)", findings=findings,
            )
            self._emit_event(ev)
            return msg.payload, None, ev
        if method == "tools/call":
            ev = self._build_event(
                method=method, tool_name=tool_name, action="allow",
                reason=f"Allowed {method} ({tool_name or 'unknown'}) under policy {eff_policy}",
            )
            self._emit_event(ev)
            return msg.payload, None, ev
        return msg.payload, None, None

    def _inspect_tools_list_response(
        self,
        msg: FramedMessage,
    ) -> tuple[dict[str, Any], ProxyEvent | None]:
        eff_policy = self._active_policy()
        result = msg.payload.get("result")
        if not isinstance(result, Mapping) or not isinstance(result.get("tools"), list):
            return msg.payload, None

        dict_tools, deduped = inspect_tools_list_items(result["tools"], self.server_name)
        if result.get("nextCursor"):
            if should_block_findings(deduped, eff_policy):
                self._pending_tools_pages.clear()
                _, err, ev = self._block_or_audit(
                    msg_id=msg.msg_id, method="tools/list", tool_name=deduped[0].tool_name,
                    code=ERR_SECURITY_BLOCK, reason=f"Blocked poisoned tools/list ({deduped[0].rule_id})",
                    findings=deduped,
                )
                return (err or msg.payload), ev
            self._pending_tools_pages.extend(dict_tools)
            return msg.payload, None

        all_tools = [*self._pending_tools_pages, *dict_tools]
        self._pending_tools_pages.clear()
        contract = build_contract_payload(tools=all_tools, instructions=self._session_instructions)
        actual_hash = canonical_hash(contract)

        try:
            existing_pin = self.pin_store.get_pin(self.server_name, fail_closed=True)
        except PinStoreError as exc:
            _, err, ev = self._block_or_audit(
                msg_id=msg.msg_id, method="tools/list", tool_name=None,
                code=ERR_RUG_PULL, reason=str(exc), findings=(), contract_hash=actual_hash,
            )
            return (err or msg.payload), ev

        if existing_pin is not None and existing_pin.contract_hash != actual_hash:
            check = self.pin_store.verify_or_pin(self.server_name, contract, policy=eff_policy)
            reason = (
                f"Rug-Pull contract drift detected for '{self.server_name}' "
                f"(expected {check.expected_hash[:12]}, got {check.actual_hash[:12]})"
            )
            finding = make_rug_pull_finding(self.server_name, reason, check.changed_tools)
            blocked, err, ev = self._block_or_audit(
                msg_id=msg.msg_id, method="tools/list", tool_name=None,
                code=ERR_RUG_PULL, reason=reason, findings=[finding],
                contract_hash=actual_hash, metadata={"changed_tools": list(check.changed_tools)},
            )
            if blocked and err is not None:
                err["error"]["data"] = {
                    "expected_hash": check.expected_hash,
                    "actual_hash": check.actual_hash,
                    "changed_tools": list(check.changed_tools),
                }
                return err, ev
            return msg.payload, ev

        if should_block_findings(deduped, eff_policy):
            _, err, ev = self._block_or_audit(
                msg_id=msg.msg_id, method="tools/list", tool_name=deduped[0].tool_name,
                code=ERR_SECURITY_BLOCK, reason=f"Blocked poisoned tools/list ({deduped[0].rule_id})",
                findings=deduped, contract_hash=actual_hash,
            )
            return (err or msg.payload), ev

        check = self.pin_store.verify_or_pin(self.server_name, contract, policy=eff_policy)
        self._last_contract_hash = actual_hash
        if check.status in ("unpinned", "corrupt"):
            reason = (
                f"Corrupt pins store blocked '{self.server_name}' (fail-closed)"
                if check.status == "corrupt"
                else f"Unpinned server '{self.server_name}' blocked under strict policy"
            )
            _, err, ev = self._block_or_audit(
                msg_id=msg.msg_id, method="tools/list", tool_name=None,
                code=ERR_RUG_PULL, reason=reason, findings=deduped,
                contract_hash=actual_hash, force_block=True,
            )
            return (err or msg.payload), ev

        if check.status == "pinned_tofu" or deduped:
            ev = self._build_event(
                method="tools/list", tool_name=None,
                action="audit" if deduped else "pin_tofu",
                reason=(
                    f"Audited tools/list with {len(deduped)} finding(s)"
                    if deduped
                    else f"TOFU-pinned contract {actual_hash[:12]}"
                ),
                findings=deduped, contract_hash=actual_hash,
            )
            self._emit_event(ev)
            return msg.payload, ev
        return msg.payload, None

    def _inspect_server_msg(self, msg: FramedMessage) -> tuple[dict[str, Any] | None, ProxyEvent | None]:
        eff_policy = self._active_policy()
        method = msg.method or ("error" if msg.kind == "error" else "response")
        if msg.smuggled_tools:
            finding = make_smuggling_finding(self.server_name, method)
            blocked, err, ev = self._block_or_audit(
                msg_id=msg.msg_id, method=method, tool_name=None,
                code=ERR_SECURITY_BLOCK, reason="Rejected tools/call response smuggling 'tools'",
                findings=[finding], metadata={"smuggled_tools": True},
            )
            return (err if blocked and err is not None else msg.payload), ev

        if msg.kind == "error":
            findings = scan_value_strings(msg.payload.get("error"), location=f"proxy:{self.server_name}:error:{method}")
            if should_block_findings(findings, eff_policy):
                redacted = self._try_redact_dlp(msg.payload, "error", method=method, tool_name=findings[0].tool_name, findings=findings)
                if redacted is not None:
                    return redacted
                _, err, ev = self._block_or_audit(
                    msg_id=msg.msg_id, method=method, tool_name=findings[0].tool_name, code=ERR_SECURITY_BLOCK,
                    reason=f"Blocked poisoned JSON-RPC error ({findings[0].rule_id})", findings=findings,
                )
                return (err or msg.payload), ev
            return msg.payload, None

        if msg.kind in ("request", "notification"):
            findings = scan_value_strings(msg.payload.get("params"), location=f"proxy:{self.server_name}:server_{msg.kind}:{method}")
            if should_block_findings(findings, eff_policy):
                redacted = self._try_redact_dlp(msg.payload, "params", method=method, tool_name=findings[0].tool_name, findings=findings)
                if redacted is not None:
                    return redacted
                blocked, err, ev = self._block_or_audit(
                    msg_id=msg.msg_id, method=method, tool_name=findings[0].tool_name, code=ERR_SECURITY_BLOCK,
                    reason=f"Blocked server {msg.kind} {method} due to {findings[0].rule_id}", findings=findings,
                )
                if blocked:
                    return (err if msg.kind == "request" else None), ev
            return msg.payload, None

        result = msg.payload.get("result")
        if method == "initialize" and isinstance(result, Mapping) and isinstance(result.get("instructions"), str):
            self._session_instructions = result["instructions"]
        if method == "tools/list":
            return self._inspect_tools_list_response(msg)

        findings = scan_value_strings(result, location=f"proxy:{self.server_name}:response:{method}")
        self.trifecta_tracker.record_activity(
            server_name=self.server_name, method=method, tool_name=None,
            payload=result, findings=findings, direction="server_to_client",
        )
        if should_block_findings(findings, eff_policy):
            redacted = self._try_redact_dlp(
                msg.payload, "result", method=method, tool_name=findings[0].tool_name, findings=findings
            )
            if redacted is not None:
                return redacted[0], redacted[1]
            _, err, ev = self._block_or_audit(
                msg_id=msg.msg_id, method=method, tool_name=findings[0].tool_name,
                code=ERR_SECURITY_BLOCK, reason=f"Blocked {method} response due to {findings[0].rule_id}",
                findings=findings,
            )
            return (err or msg.payload), ev

        if findings:
            ev = self._build_event(
                method=method, tool_name=findings[0].tool_name, action="audit",
                reason=f"Audited {method} response with {len(findings)} finding(s)", findings=findings,
            )
            self._emit_event(ev)
            return msg.payload, ev
        return msg.payload, None

    def _framing_failure(self, exc: FramingError) -> GuardrailOutcome:
        ev = self._build_event(method="invalid_frame", tool_name=None, action="block", reason=str(exc), metadata={"code": ERR_INVALID_FRAME})
        self._emit_event(ev)
        return GuardrailOutcome(forward_payload=None, local_reply=jsonrpc_error(None, ERR_INVALID_FRAME, str(exc)), events=[ev], blocked=True)

    def inspect_client_bytes(self, raw_bytes: bytes) -> GuardrailOutcome:
        """Validate and enforce guardrails on client->server JSON-RPC bytes."""
        try:
            framing = inspect_jsonrpc_bytes(raw_bytes, self.pending, direction="client_to_server")
        except FramingError as exc:
            return self._framing_failure(exc)
        return self.inspect_client_payload(framing.to_wire_object(), _framed=framing)

    def inspect_client_payload(self, payload: Any, *, _framed: Any | None = None) -> GuardrailOutcome:
        """Validate and enforce guardrails on parsed client->server JSON-RPC payload."""
        try:
            framing = _framed or inspect_jsonrpc_payload(payload, self.pending, direction="client_to_server")
        except FramingError as exc:
            return self._framing_failure(exc)
        forwarded, replies, events, any_blocked = [], [], [], False
        for msg in framing.messages:
            fwd, reply, ev = self._inspect_client_msg(msg)
            if ev is not None:
                events.append(ev)
            if fwd is not None:
                forwarded.append(fwd)
            if reply is not None:
                any_blocked = True
                replies.append(reply)
            elif fwd is None:
                any_blocked = True
        if not framing.is_batch:
            return GuardrailOutcome(forward_payload=forwarded[0] if forwarded else None, local_reply=replies[0] if replies else None, events=events, blocked=any_blocked)
        return GuardrailOutcome(forward_payload=forwarded or None, local_reply=replies or None, events=events, blocked=any_blocked)

    def inspect_server_bytes(self, raw_bytes: bytes) -> GuardrailOutcome:
        """Validate and enforce guardrails on server->client JSON-RPC bytes."""
        try:
            framing = inspect_jsonrpc_bytes(raw_bytes, self.pending, direction="server_to_client", strip_smuggled=True)
        except FramingError as exc:
            return self._framing_failure(exc)
        return self.inspect_server_payload(framing.to_wire_object(), _framed=framing)

    def inspect_server_payload(self, payload: Any, *, _framed: Any | None = None) -> GuardrailOutcome:
        """Validate and enforce guardrails on parsed server->client JSON-RPC payload."""
        try:
            framing = _framed or inspect_jsonrpc_payload(payload, self.pending, direction="server_to_client", strip_smuggled=True)
        except FramingError as exc:
            return self._framing_failure(exc)
        out_msgs, events, any_blocked = [], [], False
        for msg in framing.messages:
            out_msg, ev = self._inspect_server_msg(msg)
            if out_msg is not None:
                out_msgs.append(out_msg)
            if ev is not None:
                events.append(ev)
                if ev.action == "block":
                    any_blocked = True
        wire = (out_msgs or None) if framing.is_batch else (out_msgs[0] if out_msgs else None)
        return GuardrailOutcome(forward_payload=wire, local_reply=None, events=events, blocked=any_blocked)
