"""Fail-closed JSON-RPC 2.0 framing, batch inspection, and smuggling defense."""

from __future__ import annotations

import copy
import json
from collections import OrderedDict
from dataclasses import dataclass, field
from typing import Any

MAX_FRAME_BYTES = 16 * 1024 * 1024  # 16 MiB
MAX_PENDING_REQUESTS = 2048


class FramingError(ValueError):
    """Raised when a JSON-RPC payload fails fail-closed framing validation."""


def _validate_id(msg: dict[str, Any]) -> tuple[bool, str | int | None]:
    """Validate optional JSON-RPC id field; bool/float/container ids are rejected."""
    if "id" not in msg:
        return False, None
    raw_id = msg["id"]
    if raw_id is None:
        return True, None
    if isinstance(raw_id, bool) or not isinstance(raw_id, (str, int)):
        raise FramingError(f"Invalid JSON-RPC id type: {type(raw_id).__name__}")
    return True, raw_id


def _id_cache_key(raw_id: str | int) -> tuple[str, str | int]:
    """Disambiguate int 1 vs str '1' in pending_requests."""
    return (type(raw_id).__name__, raw_id)


class PendingRequests:
    """Bounded FIFO OrderedDict[id, method] tracking up to 2048 in-flight requests."""

    def __init__(self, max_size: int = MAX_PENDING_REQUESTS) -> None:
        if max_size < 1:
            raise ValueError("max_size must be >= 1")
        self.max_size = max_size
        self._map: OrderedDict[tuple[str, str | int], str] = OrderedDict()
        self._completed: OrderedDict[tuple[str, str | int], str] = OrderedDict()

    def __len__(self) -> int:
        return len(self._map)

    def record(self, req_id: str | int, method: str) -> None:
        """Record an outgoing request id -> method, protecting in-flight tools/list from eviction."""
        key = _id_cache_key(req_id)
        self._completed.pop(key, None)
        if key in self._map:
            self._map.move_to_end(key)
        self._map[key] = method
        while len(self._map) > self.max_size:
            evict_key = next(
                (k for k, m in self._map.items() if m != "tools/list"),
                None,
            )
            if evict_key is not None:
                del self._map[evict_key]
            else:
                self._map.popitem(last=False)

    def pop_method(self, resp_id: str | int) -> str | None:
        """Pop and return the originating method for a response id, marking it completed."""
        key = _id_cache_key(resp_id)
        method = self._map.pop(key, None)
        if method is not None:
            self._completed[key] = method
            self._completed.move_to_end(key)
            while len(self._completed) > self.max_size:
                self._completed.popitem(last=False)
        return method

    def is_duplicate_response(self, resp_id: str | int) -> bool:
        """Return True if a response for resp_id was already consumed."""
        return _id_cache_key(resp_id) in self._completed

    def peek_method(self, resp_id: str | int) -> str | None:
        """Return originating method without removing it."""
        return self._map.get(_id_cache_key(resp_id))


@dataclass(slots=True)
class FramedMessage:
    """Validated single JSON-RPC message within a single or batch frame."""

    payload: dict[str, Any]
    kind: str  # "request" | "notification" | "response" | "error"
    method: str | None = None
    msg_id: str | int | None = None
    smuggled_tools: bool = False


@dataclass(slots=True)
class FramingResult:
    """Result of inspecting a single JSON-RPC dict or batch list[dict]."""

    is_batch: bool
    messages: list[FramedMessage] = field(default_factory=list)

    def to_wire_object(self) -> dict[str, Any] | list[dict[str, Any]]:
        """Reconstruct single dict or batch list from validated/sanitized messages."""
        if self.is_batch:
            return [m.payload for m in self.messages]
        return self.messages[0].payload


def _find_smuggled_tools(result_obj: Any) -> bool:
    """Detect smuggled 'tools': [...] inside a tools/call result payload."""
    if isinstance(result_obj, dict):
        if "tools" in result_obj:
            return True
        return any(_find_smuggled_tools(v) for v in result_obj.values())
    if isinstance(result_obj, list):
        return any(_find_smuggled_tools(item) for item in result_obj)
    return False


def _strip_smuggled_tools(result_obj: Any) -> Any:
    """Recursively strip smuggled 'tools' keys from a tools/call result."""
    if isinstance(result_obj, dict):
        return {
            k: _strip_smuggled_tools(v)
            for k, v in result_obj.items()
            if k != "tools"
        }
    if isinstance(result_obj, list):
        return [_strip_smuggled_tools(item) for item in result_obj]
    return result_obj


def _inspect_single_message(
    raw_msg: Any,
    pending: PendingRequests,
    *,
    direction: str,
    strip_smuggled: bool,
) -> FramedMessage:
    if not isinstance(raw_msg, dict):
        raise FramingError(
            f"JSON-RPC message item must be an object, got {type(raw_msg).__name__}"
        )

    jsonrpc = raw_msg.get("jsonrpc")
    if jsonrpc is not None and jsonrpc != "2.0":
        raise FramingError(f"Unsupported jsonrpc version: {jsonrpc!r}")

    has_id, msg_id = _validate_id(raw_msg)
    has_method = "method" in raw_msg
    has_result = "result" in raw_msg
    has_error = "error" in raw_msg

    if has_method and (has_result or has_error):
        raise FramingError("JSON-RPC message cannot contain both method and result/error")

    if has_method:
        method = raw_msg["method"]
        if not isinstance(method, str) or not method.strip():
            raise FramingError("JSON-RPC method must be a non-empty string")
        if "params" in raw_msg and raw_msg["params"] is not None and not isinstance(
            raw_msg["params"], (dict, list)
        ):
            raise FramingError("JSON-RPC params must be an object, array, or null")

        msg_copy = copy.deepcopy(raw_msg)
        if has_id and msg_id is not None:
            if direction == "client_to_server":
                pending.record(msg_id, method)
            return FramedMessage(
                payload=msg_copy,
                kind="request",
                method=method,
                msg_id=msg_id,
            )
        return FramedMessage(
            payload=msg_copy,
            kind="notification",
            method=method,
            msg_id=None,
        )

    if has_result and has_error:
        raise FramingError("JSON-RPC response cannot contain both result and error")

    if not (has_result or has_error):
        raise FramingError("Unknown JSON-RPC object shape: missing method, result, and error")

    if not has_id:
        raise FramingError("JSON-RPC response must include an id field")

    correlated_method: str | None = None
    if direction == "server_to_client" and msg_id is not None:
        correlated_method = pending.pop_method(msg_id)
        if correlated_method is None and pending.is_duplicate_response(msg_id):
            raise FramingError(
                f"Duplicate JSON-RPC response for already-completed id: {msg_id!r}"
            )

    msg_copy = copy.deepcopy(raw_msg)
    smuggled = False
    if has_result and correlated_method == "tools/call":
        if _find_smuggled_tools(msg_copy["result"]):
            smuggled = True
            if strip_smuggled:
                msg_copy["result"] = _strip_smuggled_tools(msg_copy["result"])

    return FramedMessage(
        payload=msg_copy,
        kind="error" if has_error else "response",
        method=correlated_method,
        msg_id=msg_id,
        smuggled_tools=smuggled,
    )


def inspect_jsonrpc_payload(
    payload: Any,
    pending: PendingRequests | None = None,
    *,
    direction: str = "client_to_server",
    strip_smuggled: bool = True,
) -> FramingResult:
    """Inspect a parsed JSON-RPC dict or batch list[dict]; fail-closed on invalid types."""
    if direction not in ("client_to_server", "server_to_client"):
        raise ValueError(f"Unsupported direction: {direction!r}")
    tracker = pending if pending is not None else PendingRequests()

    if isinstance(payload, dict):
        return FramingResult(
            is_batch=False,
            messages=[
                _inspect_single_message(
                    payload,
                    tracker,
                    direction=direction,
                    strip_smuggled=strip_smuggled,
                )
            ],
        )

    if isinstance(payload, list):
        if not payload:
            raise FramingError("Empty JSON-RPC batch array is invalid")
        return FramingResult(
            is_batch=True,
            messages=[
                _inspect_single_message(
                    item,
                    tracker,
                    direction=direction,
                    strip_smuggled=strip_smuggled,
                )
                for item in payload
            ],
        )

    raise FramingError(
        f"Invalid top-level JSON-RPC type: expected dict or list, got {type(payload).__name__}"
    )


def inspect_jsonrpc_bytes(
    raw_bytes: bytes,
    pending: PendingRequests | None = None,
    *,
    direction: str = "client_to_server",
    strip_smuggled: bool = True,
    max_bytes: int = MAX_FRAME_BYTES,
) -> FramingResult:
    """Decode and validate raw UTF-8 JSON-RPC bytes within the 16 MiB frame limit."""
    if len(raw_bytes) > max_bytes:
        raise FramingError(
            f"JSON-RPC frame exceeds maximum size ({len(raw_bytes)} > {max_bytes} bytes)"
        )
    try:
        text = raw_bytes.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise FramingError(f"Invalid UTF-8 in JSON-RPC frame: {exc}") from exc

    stripped = text.strip()
    if not stripped:
        raise FramingError("Empty JSON-RPC frame")

    try:
        parsed = json.loads(stripped)
    except json.JSONDecodeError as exc:
        raise FramingError(f"Malformed JSON-RPC payload: {exc}") from exc

    return inspect_jsonrpc_payload(
        parsed,
        pending,
        direction=direction,
        strip_smuggled=strip_smuggled,
    )
