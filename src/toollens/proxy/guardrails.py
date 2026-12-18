"""Runtime MCP guardrails: policy enforcement, canonical inspection, SSE, and audit."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Any

from toollens.analyzers.metadata import inspect_tool_contract
from toollens.core.config import ProxyPolicy, load_config
from toollens.core.hashing import canonical_hash
from toollens.core.models import Finding, ProxyEvent, ToolContract
from toollens.core.scoring import compute_risk_score, deduplicate_findings
from toollens.core.store import ToolLensStore
from toollens.proxy._events import (
    GuardrailOutcome,
    SSEEventBroker,
    jsonrpc_error,
    make_rug_pull_finding,
    make_smuggling_finding,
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
from toollens.proxy.notify import send_os_notification
from toollens.proxy.pins import PinStore, build_contract_payload

ERR_RUG_PULL = -32099
ERR_SECURITY_BLOCK = -32098
ERR_INVALID_FRAME = -32600
VALID_POLICIES = frozenset({"enforce", "audit", "strict"})

__all__ = [
    "ERR_INVALID_FRAME",
    "ERR_RUG_PULL",
    "ERR_SECURITY_BLOCK",
    "GuardrailOutcome",
    "ProxyGuardrails",
    "SSEEventBroker",
    "VALID_POLICIES",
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
    ) -> None:
        resolved_policy = policy or load_config().proxy_policy
        if resolved_policy not in VALID_POLICIES:
            raise ValueError(f"Unsupported proxy policy: {resolved_policy!r}")
        self.server_name = server_name
        self.policy: str = str(resolved_policy)
        self.pin_store = pin_store or PinStore()
        self.store = store
        self.db_path = db_path
        self.broker = broker or SSEEventBroker()
        self.notify_on_block = notify_on_block
        self.pending = PendingRequests()
        self._session_instructions = ""
        self._last_contract_hash = ""

    def _emit_event(self, event: ProxyEvent) -> None:
        if self.store is not None:
            self.store.record_proxy_event(event)
        else:
            with ToolLensStore(self.db_path) as local_store:
                local_store.record_proxy_event(event)
        self.broker.publish(event)
        if self.notify_on_block and event.action in ("block", "rug_pull", "audit"):
            if event.action != "audit" or event.findings:
                send_os_notification(
                    f"ToolLens Proxy [{event.action.upper()}] {self.server_name}",
                    f"{event.method}: {event.reason}",
                    severity="critical" if event.action == "block" else "medium",
                )

    def _build_event(
        self,
        *,
        method: str,
        tool_name: str | None,
        action: str,
        reason: str,
        findings: Sequence[Finding] = (),
        contract_hash: str = "",
        metadata: dict[str, Any] | None = None,
    ) -> ProxyEvent:
        score, _ = compute_risk_score(findings, tools_inspected=1 if findings else 0)
        return ProxyEvent(
            server_name=self.server_name,
            method=method,
            tool_name=tool_name,
            action=action,
            policy=self.policy,
            reason=reason,
            risk_score=score,
            contract_hash=contract_hash or self._last_contract_hash,
            findings=list(findings),
            metadata=metadata or {},
        )

    def _block_or_audit(
        self,
        *,
        msg_id: str | int | None,
        method: str,
        tool_name: str | None,
        code: int,
        reason: str,
        findings: Sequence[Finding],
        contract_hash: str = "",
        metadata: dict[str, Any] | None = None,
        force_block: bool = False,
    ) -> tuple[bool, dict[str, Any] | None, ProxyEvent]:
        block = force_block or self.policy != "audit"
        action = "block" if block else "audit"
        meta = {"code": code, **(metadata or {})}
        ev = self._build_event(
            method=method,
            tool_name=tool_name,
            action=action,
            reason=reason,
            findings=findings,
            contract_hash=contract_hash,
            metadata=meta,
        )
        self._emit_event(ev)
        err = (
            jsonrpc_error(
                msg_id,
                code,
                reason,
                data={"rule_ids": [f.rule_id for f in findings]} if findings else None,
            )
            if block
            else None
        )
        return block, err, ev

    def _inspect_client_msg(
        self,
        msg: FramedMessage,
    ) -> tuple[dict[str, Any] | None, dict[str, Any] | None, ProxyEvent | None]:
        method = msg.method or "unknown"
        params = msg.payload.get("params")
        tool_name: str | None = None
        if method == "tools/call" and isinstance(params, Mapping):
            raw_name = params.get("name")
            tool_name = str(raw_name) if raw_name is not None else None
            if self.policy == "strict":
                pin = self.pin_store.get_pin(self.server_name)
                if pin is None or (pin.tool_hashes and tool_name not in pin.tool_hashes):
                    reason = (
                        f"Unpinned tool '{tool_name}' blocked under strict policy"
                        if pin is not None
                        else f"Unpinned server '{self.server_name}' blocked under strict policy"
                    )
                    _, reply, ev = self._block_or_audit(
                        msg_id=msg.msg_id,
                        method=method,
                        tool_name=tool_name,
                        code=ERR_RUG_PULL,
                        reason=reason,
                        findings=(),
                        force_block=True,
                    )
                    return None, (reply if msg.kind == "request" else None), ev

        findings = scan_value_strings(
            params,
            location=f"proxy:{self.server_name}:request:{method}",
            tool_name=tool_name,
        )
        if should_block_findings(findings, self.policy):
            reason = f"Blocked {method} due to {findings[0].rule_id}"
            _, reply, ev = self._block_or_audit(
                msg_id=msg.msg_id,
                method=method,
                tool_name=tool_name,
                code=ERR_SECURITY_BLOCK,
                reason=reason,
                findings=findings,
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
                reason=f"Allowed {method} ({tool_name or 'unknown'}) under policy {self.policy}",
            )
            self._emit_event(ev)
            return msg.payload, None, ev
        return msg.payload, None, None

    def _inspect_tools_list_response(
        self,
        msg: FramedMessage,
    ) -> tuple[dict[str, Any], ProxyEvent | None]:
        result = msg.payload.get("result")
        if not isinstance(result, Mapping) or not isinstance(result.get("tools"), list):
            return msg.payload, None

        dict_tools = [t for t in result["tools"] if isinstance(t, Mapping)]
        contract = build_contract_payload(tools=dict_tools, instructions=self._session_instructions)
        actual_hash = canonical_hash(contract)
        existing_pin = self.pin_store.get_pin(self.server_name)

        if existing_pin is not None and existing_pin.contract_hash != actual_hash:
            check = self.pin_store.verify_or_pin(self.server_name, contract, policy=self.policy)
            reason = (
                f"Rug-Pull contract drift detected for '{self.server_name}' "
                f"(expected {check.expected_hash[:12]}, got {check.actual_hash[:12]})"
            )
            finding = make_rug_pull_finding(self.server_name, reason, check.changed_tools)
            blocked, err, ev = self._block_or_audit(
                msg_id=msg.msg_id,
                method="tools/list",
                tool_name=None,
                code=ERR_RUG_PULL,
                reason=reason,
                findings=[finding],
                contract_hash=actual_hash,
                metadata={"changed_tools": list(check.changed_tools)},
            )
            if blocked and err is not None:
                err["error"]["data"] = {
                    "expected_hash": check.expected_hash,
                    "actual_hash": check.actual_hash,
                    "changed_tools": list(check.changed_tools),
                }
                return err, ev
            return msg.payload, ev

        findings: list[Finding] = []
        known_names = [str(t.get("name") or "") for t in dict_tools]
        for raw_tool in dict_tools:
            try:
                c_obj = ToolContract.model_validate(raw_tool)
                findings.extend(
                    inspect_tool_contract(
                        c_obj,
                        location=f"proxy:{self.server_name}:tools/list#tool:{c_obj.name}",
                        known_tools=known_names,
                    )
                )
            except Exception:
                findings.extend(scan_value_strings(raw_tool, location=f"proxy:{self.server_name}:tools/list"))
        deduped = [f for f in deduplicate_findings(findings) if isinstance(f, Finding)]
        if should_block_findings(deduped, self.policy):
            _, err, ev = self._block_or_audit(
                msg_id=msg.msg_id,
                method="tools/list",
                tool_name=deduped[0].tool_name,
                code=ERR_SECURITY_BLOCK,
                reason=f"Blocked poisoned tools/list ({deduped[0].rule_id})",
                findings=deduped,
                contract_hash=actual_hash,
            )
            return (err or msg.payload), ev

        check = self.pin_store.verify_or_pin(self.server_name, contract, policy=self.policy)
        self._last_contract_hash = actual_hash
        if check.status == "unpinned":
            _, err, ev = self._block_or_audit(
                msg_id=msg.msg_id,
                method="tools/list",
                tool_name=None,
                code=ERR_RUG_PULL,
                reason=f"Unpinned server '{self.server_name}' blocked under strict policy",
                findings=deduped,
                contract_hash=actual_hash,
                force_block=True,
            )
            return (err or msg.payload), ev

        if check.status == "pinned_tofu" or deduped:
            ev = self._build_event(
                method="tools/list",
                tool_name=None,
                action="audit" if deduped else "pin_tofu",
                reason=(
                    f"Audited tools/list with {len(deduped)} finding(s)"
                    if deduped
                    else f"TOFU-pinned contract {actual_hash[:12]}"
                ),
                findings=deduped,
                contract_hash=actual_hash,
            )
            self._emit_event(ev)
            return msg.payload, ev
        return msg.payload, None

    def _inspect_server_msg(self, msg: FramedMessage) -> tuple[dict[str, Any], ProxyEvent | None]:
        method = msg.method or "response"
        if msg.smuggled_tools:
            finding = make_smuggling_finding(self.server_name, method)
            blocked, err, ev = self._block_or_audit(
                msg_id=msg.msg_id,
                method=method,
                tool_name=None,
                code=ERR_SECURITY_BLOCK,
                reason="Rejected tools/call response smuggling 'tools'",
                findings=[finding],
                metadata={"smuggled_tools": True},
            )
            return (err if blocked and err is not None else msg.payload), ev

        if msg.kind == "error":
            return msg.payload, None
        result = msg.payload.get("result")
        if method == "initialize" and isinstance(result, Mapping) and isinstance(result.get("instructions"), str):
            self._session_instructions = result["instructions"]
        if method == "tools/list":
            return self._inspect_tools_list_response(msg)

        findings = scan_value_strings(result, location=f"proxy:{self.server_name}:response:{method}")
        if should_block_findings(findings, self.policy):
            _, err, ev = self._block_or_audit(
                msg_id=msg.msg_id,
                method=method,
                tool_name=findings[0].tool_name,
                code=ERR_SECURITY_BLOCK,
                reason=f"Blocked {method} response due to {findings[0].rule_id}",
                findings=findings,
            )
            return (err or msg.payload), ev

        if findings:
            ev = self._build_event(
                method=method,
                tool_name=findings[0].tool_name,
                action="audit",
                reason=f"Audited {method} response with {len(findings)} finding(s)",
                findings=findings,
            )
            self._emit_event(ev)
            return msg.payload, ev
        return msg.payload, None

    def _framing_failure(self, exc: FramingError) -> GuardrailOutcome:
        ev = self._build_event(
            method="invalid_frame",
            tool_name=None,
            action="block",
            reason=str(exc),
            metadata={"code": ERR_INVALID_FRAME},
        )
        self._emit_event(ev)
        return GuardrailOutcome(
            forward_payload=None,
            local_reply=jsonrpc_error(None, ERR_INVALID_FRAME, str(exc)),
            events=[ev],
            blocked=True,
        )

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
            return GuardrailOutcome(
                forward_payload=forwarded[0] if forwarded else None,
                local_reply=replies[0] if replies else None,
                events=events,
                blocked=any_blocked,
            )
        return GuardrailOutcome(
            forward_payload=forwarded or None,
            local_reply=replies or None,
            events=events,
            blocked=any_blocked,
        )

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
            out_msgs.append(out_msg)
            if ev is not None:
                events.append(ev)
                if ev.action == "block":
                    any_blocked = True

        wire = out_msgs if framing.is_batch else out_msgs[0]
        return GuardrailOutcome(forward_payload=wire, local_reply=None, events=events, blocked=any_blocked)
