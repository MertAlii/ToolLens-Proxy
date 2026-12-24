"""Async HTTP/SSE MITM MCP proxy using SSRF-safe httpx client and 16 MiB frame limit."""

from __future__ import annotations

import asyncio
import json
from collections.abc import AsyncIterator, Mapping
from typing import Any, Literal

import httpx
from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse, StreamingResponse

from toollens.core.ssrf import (
    ResolverFn,
    SSRFError,
    _verify_response_peer_ip,
    safe_http_client,
    validate_url,
    validate_url_with_ips,
)
from toollens.proxy.framing import MAX_FRAME_BYTES
from toollens.proxy.guardrails import ERR_INVALID_FRAME, ERR_SECURITY_BLOCK, ProxyGuardrails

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


def _forward_headers(headers: Mapping[str, str], *, default_ct: str | None = "application/json") -> dict[str, str]:
    out = {k: v for k, v in headers.items() if k.lower() not in _HOP_BY_HOP_HEADERS}
    if default_ct is not None:
        out.setdefault("content-type", default_ct)
    return out


def _read_bounded_sync_response(
    client: httpx.Client,
    method: str,
    url: str,
    body: bytes | None,
    headers: dict[str, str],
    max_bytes: int,
    expected_ips: tuple[str, ...] = (),
) -> tuple[int, dict[str, str], bytes]:
    with client.stream(method, url, content=body, headers=headers) as resp:
        if expected_ips:
            _verify_response_peer_ip(resp, expected_ips)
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
    method: str,
    url: str,
    body: bytes | None,
    headers: dict[str, str],
    max_bytes: int,
    expected_ips: tuple[str, ...] = (),
) -> tuple[int, dict[str, str], bytes]:
    async with client.stream(method, url, content=body, headers=headers) as resp:
        if expected_ips:
            _verify_response_peer_ip(resp, expected_ips)
        chunks: list[bytes] = []
        total = 0
        async for part in resp.aiter_bytes():
            total += len(part)
            if total > max_bytes:
                raise ValueError(f"Upstream HTTP response exceeds maximum size ({max_bytes} bytes)")
            chunks.append(part)
        return resp.status_code, dict(resp.headers), b"".join(chunks)


def _inspect_sse_event_block(block: str, guardrails: ProxyGuardrails) -> str:
    """Inspect one SSE event block (supporting multi-line data: fields) through guardrails."""
    if not block.strip():
        return ""
    meta_lines: list[str] = []
    data_parts: list[str] = []
    for raw_line in block.splitlines():
        if raw_line.startswith("data:"):
            part = raw_line[5:]
            data_parts.append(part[1:] if part.startswith(" ") else part)
        else:
            meta_lines.append(raw_line)
    if not data_parts:
        return "\n".join(meta_lines) + "\n\n"

    joined = "\n".join(data_parts).strip()
    if not joined or joined == "[DONE]":
        return "\n".join([*meta_lines, *(f"data: {p}" for p in data_parts)]) + "\n\n"

    outcome = guardrails.inspect_server_bytes(joined.encode("utf-8"))
    wire = outcome.forward_payload if outcome.forward_payload is not None else outcome.local_reply
    if wire is None:
        return ""
    out_lines = [*meta_lines, f"data: {json.dumps(wire, ensure_ascii=False)}"]
    return "\n".join(out_lines) + "\n\n"


def _inspect_sse_payload(raw_bytes: bytes, guardrails: ProxyGuardrails) -> bytes:
    """Inspect all SSE event blocks inside an upstream text/event-stream payload."""
    text = raw_bytes.decode("utf-8", errors="replace").replace("\r\n", "\n")
    blocks = text.split("\n\n")
    out_parts = [_inspect_sse_event_block(b, guardrails) for b in blocks if b.strip()]
    return "".join(out_parts).encode("utf-8")


def _bad_gateway(exc: Exception) -> JSONResponse:
    return JSONResponse(
        {
            "jsonrpc": "2.0",
            "id": None,
            "error": {"code": ERR_INVALID_FRAME, "message": f"Upstream HTTP error: {exc}"},
        },
        status_code=502,
    )


def _ssrf_blocked(exc: SSRFError) -> JSONResponse:
    return JSONResponse(
        {
            "jsonrpc": "2.0",
            "id": None,
            "error": {
                "code": ERR_SECURITY_BLOCK,
                "message": f"Blocked by SSRF/DNS-rebinding policy: {exc}",
            },
        },
        status_code=403,
    )


def create_http_proxy_app(
    upstream_url: str,
    *,
    guardrails: ProxyGuardrails | None = None,
    resolver: ResolverFn | None = None,
    timeout: float = 15.0,
    transport: httpx.BaseTransport | httpx.AsyncBaseTransport | None = None,
    allow_private_upstream: bool = False,
    max_frame_bytes: int = MAX_FRAME_BYTES,
    dlp_mode: Literal["block", "redact"] = "block",
) -> FastAPI:
    """Create a FastAPI MITM MCP HTTP/SSE proxy enforcing framing + guardrails."""
    if transport is None and not allow_private_upstream:
        validated_url = validate_url(upstream_url, resolver=resolver)
    else:
        validated_url = upstream_url

    active_guardrails = guardrails or ProxyGuardrails(server_name=validated_url, dlp_mode=dlp_mode)
    app = FastAPI(title="ToolLens HTTP/SSE MCP Proxy")

    def _validate_upstream_per_request() -> tuple[str, ...]:
        if allow_private_upstream or (transport is not None and resolver is None):
            return ()
        _, ips = validate_url_with_ips(validated_url, resolver=resolver)
        return ips

    async def _forward_upstream(
        method: str,
        fwd_bytes: bytes | None,
        req_headers: dict[str, str],
    ) -> tuple[int, dict[str, str], bytes]:
        expected_ips = _validate_upstream_per_request()
        if isinstance(transport, httpx.AsyncBaseTransport):
            async with httpx.AsyncClient(
                follow_redirects=False, timeout=timeout, transport=transport
            ) as async_client:
                return await _read_bounded_async_response(
                    async_client,
                    method,
                    validated_url,
                    fwd_bytes,
                    req_headers,
                    max_frame_bytes,
                    expected_ips=expected_ips,
                )

        def _sync_call() -> tuple[int, dict[str, str], bytes]:
            with safe_http_client(
                follow_redirects=False, timeout=timeout, transport=transport
            ) as sync_client:
                return _read_bounded_sync_response(
                    sync_client,
                    method,
                    validated_url,
                    fwd_bytes,
                    req_headers,
                    max_frame_bytes,
                    expected_ips=expected_ips,
                )

        return await asyncio.to_thread(_sync_call)

    async def _stream_upstream_sse(req_headers: dict[str, str]) -> AsyncIterator[bytes]:
        buf = ""
        try:
            expected_ips = _validate_upstream_per_request()
        except SSRFError as exc:
            err_json = json.dumps(
                {
                    "jsonrpc": "2.0",
                    "id": None,
                    "error": {
                        "code": ERR_SECURITY_BLOCK,
                        "message": f"Blocked by SSRF/DNS-rebinding policy: {exc}",
                    },
                }
            )
            yield f"event: error\ndata: {err_json}\n\n".encode("utf-8")
            return
        if isinstance(transport, httpx.AsyncBaseTransport):
            try:
                async with httpx.AsyncClient(
                    follow_redirects=False, timeout=timeout, transport=transport
                ) as async_client:
                    async with async_client.stream("GET", validated_url, headers=req_headers) as resp:
                        if expected_ips:
                            _verify_response_peer_ip(resp, expected_ips)
                        async for text_chunk in resp.aiter_text():
                            buf += text_chunk.replace("\r\n", "\n")
                            while "\n\n" in buf:
                                block, buf = buf.split("\n\n", 1)
                                inspected = _inspect_sse_event_block(block, active_guardrails)
                                if inspected:
                                    yield inspected.encode("utf-8")
                            if len(buf.encode("utf-8")) > max_frame_bytes:
                                break
                        if buf.strip():
                            inspected = _inspect_sse_event_block(buf, active_guardrails)
                            if inspected:
                                yield inspected.encode("utf-8")
            except SSRFError as exc:
                err_json = json.dumps(
                    {
                        "jsonrpc": "2.0",
                        "id": None,
                        "error": {
                            "code": ERR_SECURITY_BLOCK,
                            "message": f"Blocked by SSRF/DNS-rebinding policy: {exc}",
                        },
                    }
                )
                yield f"event: error\ndata: {err_json}\n\n".encode("utf-8")
            except httpx.HTTPError as exc:
                err_json = json.dumps(
                    {"jsonrpc": "2.0", "id": None, "error": {"code": ERR_INVALID_FRAME, "message": str(exc)}}
                )
                yield f"event: error\ndata: {err_json}\n\n".encode("utf-8")
            return

        # Sync transport fallback: stream line-by-line via queue off the event loop.
        loop = asyncio.get_running_loop()
        q: asyncio.Queue[bytes | None] = asyncio.Queue(maxsize=64)

        def _worker() -> None:
            local_buf = ""
            try:
                with safe_http_client(
                    follow_redirects=False, timeout=timeout, transport=transport
                ) as sync_client:
                    with sync_client.stream("GET", validated_url, headers=req_headers) as resp:
                        if expected_ips:
                            _verify_response_peer_ip(resp, expected_ips)
                        for text_chunk in resp.iter_text():
                            local_buf += text_chunk.replace("\r\n", "\n")
                            while "\n\n" in local_buf:
                                block, local_buf = local_buf.split("\n\n", 1)
                                inspected = _inspect_sse_event_block(block, active_guardrails)
                                if inspected:
                                    asyncio.run_coroutine_threadsafe(
                                        q.put(inspected.encode("utf-8")), loop
                                    ).result(timeout=5.0)
                            if len(local_buf.encode("utf-8")) > max_frame_bytes:
                                break
                        if local_buf.strip():
                            inspected = _inspect_sse_event_block(local_buf, active_guardrails)
                            if inspected:
                                asyncio.run_coroutine_threadsafe(
                                    q.put(inspected.encode("utf-8")), loop
                                ).result(timeout=5.0)
            except SSRFError as exc:
                err_json = json.dumps(
                    {
                        "jsonrpc": "2.0",
                        "id": None,
                        "error": {
                            "code": ERR_SECURITY_BLOCK,
                            "message": f"Blocked by SSRF/DNS-rebinding policy: {exc}",
                        },
                    }
                )
                asyncio.run_coroutine_threadsafe(
                    q.put(f"event: error\ndata: {err_json}\n\n".encode("utf-8")), loop
                ).result(timeout=5.0)
            except httpx.HTTPError as exc:
                err_json = json.dumps(
                    {"jsonrpc": "2.0", "id": None, "error": {"code": ERR_INVALID_FRAME, "message": str(exc)}}
                )
                asyncio.run_coroutine_threadsafe(
                    q.put(f"event: error\ndata: {err_json}\n\n".encode("utf-8")), loop
                ).result(timeout=5.0)
            finally:
                asyncio.run_coroutine_threadsafe(q.put(None), loop).result(timeout=5.0)

        worker_task = asyncio.create_task(asyncio.to_thread(_worker))
        try:
            while True:
                item = await q.get()
                if item is None:
                    break
                yield item
        finally:
            await worker_task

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

    @app.get("/mcp")
    @app.get("/messages")
    async def mcp_get_sse(request: Request) -> StreamingResponse:
        headers = _forward_headers(request.headers, default_ct=None)
        headers.setdefault("accept", "text/event-stream")
        return StreamingResponse(
            _stream_upstream_sse(headers),
            media_type="text/event-stream",
        )

    @app.delete("/mcp")
    @app.delete("/")
    @app.delete("/messages")
    async def mcp_delete(request: Request) -> Response:
        try:
            status_code, resp_headers, resp_bytes = await _forward_upstream(
                "DELETE", None, _forward_headers(request.headers, default_ct=None)
            )
        except SSRFError as exc:
            return _ssrf_blocked(exc)
        except (ValueError, httpx.HTTPError) as exc:
            return _bad_gateway(exc)
        session_header = resp_headers.get("mcp-session-id")
        extra_headers = {"Mcp-Session-Id": session_header} if session_header else {}
        return Response(content=resp_bytes, status_code=status_code, headers=extra_headers)

    @app.post("/mcp")
    @app.post("/")
    @app.post("/messages")
    async def mcp_post(request: Request) -> Response:
        try:
            raw_body = await _read_request_body_bounded(request, max_frame_bytes)
        except ValueError as exc:
            return JSONResponse(
                {"jsonrpc": "2.0", "id": None, "error": {"code": ERR_INVALID_FRAME, "message": str(exc)}},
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
                "POST", fwd_bytes, _forward_headers(request.headers)
            )
        except SSRFError as exc:
            return _ssrf_blocked(exc)
        except (ValueError, httpx.HTTPError) as exc:
            return _bad_gateway(exc)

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
            if client_outcome.local_reply is not None:
                return JSONResponse(content=client_outcome.local_reply, status_code=200, headers=extra_headers)
            return Response(status_code=status_code, headers=extra_headers)

        server_outcome = active_guardrails.inspect_server_bytes(resp_bytes)
        wire: Any = (
            server_outcome.forward_payload
            if server_outcome.forward_payload is not None
            else server_outcome.local_reply
        )
        if client_outcome.local_reply is not None:
            local_items = (
                client_outcome.local_reply
                if isinstance(client_outcome.local_reply, list)
                else [client_outcome.local_reply]
            )
            if wire is None:
                wire = local_items
            elif isinstance(wire, list):
                wire = [*wire, *local_items]
            else:
                wire = [wire, *local_items]
        return JSONResponse(
            content=wire,
            status_code=200 if server_outcome.blocked else status_code,
            headers=extra_headers,
        )

    return app
