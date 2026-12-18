"""Stdio <-> Remote HTTP/SSE MCP bridge enforcing framing, pins, and guardrails."""

from __future__ import annotations

import asyncio
import json
import os
from collections.abc import Mapping
from typing import Any
from urllib.parse import urlparse

import httpx

from toollens.core.ssrf import validate_url
from toollens.proxy.framing import MAX_FRAME_BYTES
from toollens.proxy.guardrails import ERR_INVALID_FRAME, ProxyGuardrails
from toollens.proxy.stdio import _open_process_stdio, _read_line_bounded, _write_frame

ERR_UPSTREAM_TRANSPORT = -32603


def _allow_local_env() -> bool:
    return os.environ.get("TOOLLENS_ALLOW_LOCAL_HTTP_BRIDGE", "").strip().lower() in (
        "1",
        "true",
        "yes",
    )


def _validate_bridge_url(
    upstream_url: str,
    *,
    allow_local: bool = False,
    has_custom_transport: bool = False,
) -> str:
    if has_custom_transport or allow_local or _allow_local_env():
        parsed = urlparse(upstream_url)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            raise ValueError(f"Invalid HTTP/SSE upstream URL: {upstream_url!r}")
        return upstream_url
    return validate_url(upstream_url)


def _extract_request_id(payload: Any) -> str | int | None:
    if isinstance(payload, dict):
        raw = payload.get("id")
        if isinstance(raw, (str, int)) and not isinstance(raw, bool):
            return raw
    return None


def _parse_sse_blocks(raw_text: str) -> list[str]:
    """Extract joined JSON payloads from multi-line SSE data: event blocks."""
    blocks = raw_text.replace("\r\n", "\n").split("\n\n")
    payloads: list[str] = []
    for block in blocks:
        if not block.strip():
            continue
        data_parts: list[str] = []
        for line in block.splitlines():
            if line.startswith("data:"):
                part = line[5:]
                data_parts.append(part[1:] if part.startswith(" ") else part)
        if not data_parts:
            continue
        joined = "\n".join(data_parts).strip()
        if joined and joined != "[DONE]":
            payloads.append(joined)
    return payloads


async def _emit_server_payload(
    raw_bytes: bytes,
    guardrails: ProxyGuardrails,
    writer: Any,
    write_lock: asyncio.Lock,
) -> None:
    outcome = guardrails.inspect_server_bytes(raw_bytes)
    fwd_bytes = outcome.forward_bytes()
    if fwd_bytes is not None:
        await _write_frame(writer, write_lock, fwd_bytes)
    elif outcome.local_reply is not None:
        reply_bytes = outcome.reply_bytes()
        if reply_bytes is not None:
            await _write_frame(writer, write_lock, reply_bytes)


async def run_stdio_http_bridge(
    upstream_url: str,
    *,
    guardrails: ProxyGuardrails | None = None,
    headers: Mapping[str, str] | None = None,
    max_frame_bytes: int = MAX_FRAME_BYTES,
    timeout: float = 30.0,
    allow_local: bool = False,
    transport: httpx.AsyncBaseTransport | None = None,
    client_reader: Any | None = None,
    client_writer: Any | None = None,
) -> int:
    """Bridge local stdio MCP client <-> remote HTTP/SSE MCP server through ProxyGuardrails."""
    validated_url = _validate_bridge_url(
        upstream_url,
        allow_local=allow_local,
        has_custom_transport=transport is not None,
    )
    active_guardrails = guardrails or ProxyGuardrails(server_name=validated_url)

    if client_reader is None or client_writer is None:
        c_reader, c_writer = await _open_process_stdio(limit=max_frame_bytes)
    else:
        c_reader, c_writer = client_reader, client_writer

    write_lock = asyncio.Lock()
    session_id: str | None = None
    base_headers: dict[str, str] = {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
    }
    if headers:
        base_headers.update(headers)

    async with httpx.AsyncClient(
        follow_redirects=False,
        timeout=timeout,
        transport=transport,
    ) as client:
        while True:
            try:
                raw_line = await _read_line_bounded(c_reader, max_frame_bytes)
            except ValueError as exc:
                err = {
                    "jsonrpc": "2.0",
                    "id": None,
                    "error": {"code": ERR_INVALID_FRAME, "message": str(exc)},
                }
                await _write_frame(c_writer, write_lock, json.dumps(err).encode("utf-8"))
                continue

            if raw_line is None:
                return 0
            if not raw_line.strip():
                continue

            client_outcome = active_guardrails.inspect_client_bytes(raw_line)
            if client_outcome.local_reply is not None:
                reply_bytes = client_outcome.reply_bytes()
                if reply_bytes is not None:
                    await _write_frame(c_writer, write_lock, reply_bytes)

            if client_outcome.forward_payload is None:
                continue

            req_headers = dict(base_headers)
            if session_id:
                req_headers["Mcp-Session-Id"] = session_id

            body = json.dumps(client_outcome.forward_payload, ensure_ascii=False).encode("utf-8")
            req_id = _extract_request_id(client_outcome.forward_payload)
            try:
                async with client.stream("POST", validated_url, content=body, headers=req_headers) as resp:
                    new_sid = resp.headers.get("mcp-session-id")
                    if new_sid:
                        session_id = new_sid

                    content_type = resp.headers.get("content-type", "application/json").lower()
                    if "text/event-stream" in content_type:
                        buf = ""
                        total = 0
                        async for chunk in resp.aiter_text():
                            total += len(chunk.encode("utf-8"))
                            if total > max_frame_bytes:
                                raise ValueError(
                                    f"Upstream SSE stream exceeds maximum size ({max_frame_bytes} bytes)"
                                )
                            buf += chunk.replace("\r\n", "\n")
                            while "\n\n" in buf:
                                block, buf = buf.split("\n\n", 1)
                                for item in _parse_sse_blocks(block + "\n\n"):
                                    await _emit_server_payload(
                                        item.encode("utf-8"), active_guardrails, c_writer, write_lock
                                    )
                        if buf.strip():
                            for item in _parse_sse_blocks(buf + "\n\n"):
                                await _emit_server_payload(
                                    item.encode("utf-8"), active_guardrails, c_writer, write_lock
                                )
                        continue

                    chunks: list[bytes] = []
                    total = 0
                    async for part in resp.aiter_bytes():
                        total += len(part)
                        if total > max_frame_bytes:
                            raise ValueError(
                                f"Upstream HTTP response exceeds maximum size ({max_frame_bytes} bytes)"
                            )
                        chunks.append(part)
                    resp_bytes = b"".join(chunks)
                    if resp_bytes.strip():
                        await _emit_server_payload(resp_bytes, active_guardrails, c_writer, write_lock)
            except (httpx.HTTPError, ValueError) as exc:
                err = {
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "error": {"code": ERR_UPSTREAM_TRANSPORT, "message": f"Upstream bridge error: {exc}"},
                }
                await _write_frame(c_writer, write_lock, json.dumps(err).encode("utf-8"))
