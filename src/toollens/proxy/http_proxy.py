"""Async HTTP/SSE MITM MCP proxy using SSRF-safe httpx client and 16 MiB frame limit."""

from __future__ import annotations

import asyncio
import json
from collections.abc import AsyncIterator, Mapping
from typing import Any

import httpx
from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse, StreamingResponse

from toollens.core.ssrf import ResolverFn, safe_http_client, validate_url
from toollens.proxy.framing import MAX_FRAME_BYTES
from toollens.proxy.guardrails import ERR_INVALID_FRAME, ProxyGuardrails

_HOP_BY_HOP_HEADERS = frozenset(
    {
        "host",
        "content-length",
        "connection",
        "keep-alive",
        "transfer-encoding",
        "te",
        "trailer",
        "upgrade",
    }
)


async def _read_request_body_bounded(
    request: Request,
    max_bytes: int = MAX_FRAME_BYTES,
) -> bytes:
    """Stream request body chunks up to max_bytes, raising ValueError on overflow."""
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > max_bytes:
                raise ValueError(
                    f"HTTP request exceeds maximum size ({content_length} > {max_bytes} bytes)"
                )
        except ValueError as exc:
            if "exceeds maximum size" in str(exc):
                raise

    chunks: list[bytes] = []
    total = 0
    async for chunk in request.stream():
        total += len(chunk)
        if total > max_bytes:
            raise ValueError(f"HTTP request exceeds maximum size ({max_bytes} bytes)")
        chunks.append(chunk)
    return b"".join(chunks)


def _forward_headers(headers: Mapping[str, str]) -> dict[str, str]:
    out = {
        k: v
        for k, v in headers.items()
        if k.lower() not in _HOP_BY_HOP_HEADERS
    }
    out.setdefault("content-type", "application/json")
    return out


def _read_bounded_sync_response(
    client: httpx.Client,
    url: str,
    body: bytes,
    headers: dict[str, str],
    max_bytes: int,
) -> tuple[int, dict[str, str], bytes]:
    with client.stream("POST", url, content=body, headers=headers) as resp:
        chunks: list[bytes] = []
        total = 0
        for part in resp.iter_bytes():
            total += len(part)
            if total > max_bytes:
                raise ValueError(f"Upstream HTTP response exceeds maximum size ({max_bytes} bytes)")
            chunks.append(part)
        return resp.status_code, dict(resp.headers), b"".join(chunks)


async def _read_bounded_async_response(
    client: httpx.AsyncClient,
    url: str,
    body: bytes,
    headers: dict[str, str],
    max_bytes: int,
) -> tuple[int, dict[str, str], bytes]:
    async with client.stream("POST", url, content=body, headers=headers) as resp:
        chunks: list[bytes] = []
        total = 0
        async for part in resp.aiter_bytes():
            total += len(part)
            if total > max_bytes:
                raise ValueError(f"Upstream HTTP response exceeds maximum size ({max_bytes} bytes)")
            chunks.append(part)
        return resp.status_code, dict(resp.headers), b"".join(chunks)


def _inspect_sse_payload(raw_bytes: bytes, guardrails: ProxyGuardrails) -> bytes:
    """Inspect JSON-RPC data: lines inside an upstream text/event-stream response."""
    text = raw_bytes.decode("utf-8", errors="replace")
    out_lines: list[str] = []
    for line in text.splitlines():
        if line.startswith("data:"):
            data_str = line[5:].strip()
            if data_str and data_str != "[DONE]":
                outcome = guardrails.inspect_server_bytes(data_str.encode("utf-8"))
                wire = outcome.forward_payload or outcome.local_reply
                if wire is not None:
                    out_lines.append(f"data: {json.dumps(wire, ensure_ascii=False)}")
                    continue
        out_lines.append(line)
    return ("\n".join(out_lines) + "\n").encode("utf-8")


def create_http_proxy_app(
    upstream_url: str,
    *,
    guardrails: ProxyGuardrails | None = None,
    resolver: ResolverFn | None = None,
    timeout: float = 15.0,
    transport: httpx.BaseTransport | httpx.AsyncBaseTransport | None = None,
    allow_private_upstream: bool = False,
    max_frame_bytes: int = MAX_FRAME_BYTES,
) -> FastAPI:
    """Create a FastAPI MITM MCP HTTP/SSE proxy enforcing framing + guardrails."""
    if transport is None and not allow_private_upstream:
        validated_url = validate_url(upstream_url, resolver=resolver)
    else:
        validated_url = upstream_url

    active_guardrails = guardrails or ProxyGuardrails(server_name=validated_url)
    app = FastAPI(title="ToolLens HTTP/SSE MCP Proxy")

    async def _forward_upstream(
        fwd_bytes: bytes,
        req_headers: dict[str, str],
    ) -> tuple[int, dict[str, str], bytes]:
        if isinstance(transport, httpx.AsyncBaseTransport):
            async with httpx.AsyncClient(
                follow_redirects=False,
                timeout=timeout,
                transport=transport,
            ) as async_client:
                return await _read_bounded_async_response(
                    async_client,
                    validated_url,
                    fwd_bytes,
                    req_headers,
                    max_frame_bytes,
                )

        def _sync_call() -> tuple[int, dict[str, str], bytes]:
            with safe_http_client(
                follow_redirects=False,
                timeout=timeout,
                transport=transport,
            ) as sync_client:
                return _read_bounded_sync_response(
                    sync_client,
                    validated_url,
                    fwd_bytes,
                    req_headers,
                    max_frame_bytes,
                )

        return await asyncio.to_thread(_sync_call)

    @app.get("/health")
    async def health() -> dict[str, str]:
        return {
            "status": "ok",
            "server_name": active_guardrails.server_name,
            "policy": active_guardrails.policy,
            "upstream_url": validated_url,
        }

    @app.get("/sse")
    @app.get("/events")
    async def events_sse(limit: int | None = None) -> StreamingResponse:
        async def _gen() -> AsyncIterator[str]:
            async for chunk in active_guardrails.broker.stream_sse(limit=limit):
                yield chunk

        return StreamingResponse(_gen(), media_type="text/event-stream")

    @app.post("/mcp")
    @app.post("/")
    @app.post("/messages")
    async def mcp_post(request: Request) -> Response:
        try:
            raw_body = await _read_request_body_bounded(request, max_frame_bytes)
        except ValueError as exc:
            return JSONResponse(
                {
                    "jsonrpc": "2.0",
                    "id": None,
                    "error": {"code": ERR_INVALID_FRAME, "message": str(exc)},
                },
                status_code=413,
            )

        client_outcome = active_guardrails.inspect_client_bytes(raw_body)
        if client_outcome.forward_payload is None:
            reply = client_outcome.local_reply or {
                "jsonrpc": "2.0",
                "id": None,
                "error": {"code": ERR_INVALID_FRAME, "message": "Request blocked"},
            }
            return JSONResponse(reply, status_code=200)

        fwd_bytes = json.dumps(client_outcome.forward_payload, ensure_ascii=False).encode("utf-8")
        try:
            status_code, resp_headers, resp_bytes = await _forward_upstream(
                fwd_bytes,
                _forward_headers(request.headers),
            )
        except ValueError as exc:
            return JSONResponse(
                {
                    "jsonrpc": "2.0",
                    "id": None,
                    "error": {"code": ERR_INVALID_FRAME, "message": str(exc)},
                },
                status_code=502,
            )

        content_type = resp_headers.get("content-type", "application/json").lower()
        session_header = resp_headers.get("mcp-session-id")
        extra_headers = {"Mcp-Session-Id": session_header} if session_header else {}

        if "text/event-stream" in content_type:
            sanitized_sse = _inspect_sse_payload(resp_bytes, active_guardrails)
            return Response(
                content=sanitized_sse,
                status_code=status_code,
                media_type="text/event-stream",
                headers=extra_headers,
            )

        if not resp_bytes.strip():
            return Response(status_code=status_code, headers=extra_headers)

        server_outcome = active_guardrails.inspect_server_bytes(resp_bytes)
        wire = server_outcome.forward_payload or server_outcome.local_reply
        if client_outcome.local_reply is not None and isinstance(wire, list):
            wire = [*wire, *client_outcome.local_reply] if isinstance(
                client_outcome.local_reply, list
            ) else [*wire, client_outcome.local_reply]
        return JSONResponse(
            content=wire,
            status_code=200 if server_outcome.blocked else status_code,
            headers=extra_headers,
        )

    return app
