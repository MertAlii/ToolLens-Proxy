"""Async stdio MITM MCP proxy enforcing framing, pins, and guardrails."""

from __future__ import annotations

import asyncio
import json
import os
import sys
from collections import deque
from collections.abc import Callable, Mapping, Sequence
from typing import Any

from toollens.proxy.framing import MAX_FRAME_BYTES
from toollens.proxy.guardrails import ERR_INVALID_FRAME, ProxyGuardrails
from toollens.core.subprocess_util import no_window_kwargs


class _OversizedFrameConsumedError(ValueError):
    """Raised when an oversized frame already consumed its trailing newline."""


async def _read_line_bounded(
    reader: asyncio.StreamReader,
    max_bytes: int = MAX_FRAME_BYTES,
) -> bytes | None:
    """Read one newline-delimited JSON-RPC frame up to max_bytes, failing closed on overrun."""
    try:
        line = await reader.readline()
    except _OversizedFrameConsumedError:
        raise ValueError(f"Stdio frame exceeds maximum size ({max_bytes} bytes)")
    except (asyncio.LimitOverrunError, ValueError):
        # Drain the rest of the oversized frame until newline or EOF.
        while True:
            try:
                chunk = await reader.readuntil(b"\n")
                if not chunk or chunk.endswith(b"\n"):
                    break
            except asyncio.LimitOverrunError:
                discarded = await reader.read(65536)
                if not discarded:
                    break
            except asyncio.IncompleteReadError:
                break
        raise ValueError(f"Stdio frame exceeds maximum size ({max_bytes} bytes)")
    if not line:
        return None
    if len(line) > max_bytes:
        raise ValueError(f"Stdio frame exceeds maximum size ({max_bytes} bytes)")
    return line


async def _write_frame(
    writer: asyncio.StreamWriter,
    lock: asyncio.Lock,
    data: bytes,
) -> None:
    async with lock:
        writer.write(data if data.endswith(b"\n") else data + b"\n")
        await writer.drain()


async def _drain_stderr(
    stderr: asyncio.StreamReader | None,
    on_stderr: Callable[[str], None] | None = None,
    max_lines: int = 500,
) -> list[str]:
    """Concurrently drain child stderr into a bounded ring buffer so pipes never deadlock or OOM."""
    lines: deque[str] = deque(maxlen=max_lines)
    if stderr is None:
        return []
    while True:
        try:
            raw = await stderr.readline()
        except (asyncio.LimitOverrunError, ValueError):
            raw = await stderr.read(65536)
        if not raw:
            break
        text = raw.decode("utf-8", errors="replace").rstrip("\r\n")
        lines.append(text)
        if on_stderr is not None:
            on_stderr(text)
        else:
            sys.stderr.write(text + "\n")
            sys.stderr.flush()
    return list(lines)


async def run_stdio_proxy_streams(
    client_reader: asyncio.StreamReader,
    client_writer: asyncio.StreamWriter,
    upstream_reader: asyncio.StreamReader,
    upstream_writer: asyncio.StreamWriter,
    guardrails: ProxyGuardrails,
    *,
    max_frame_bytes: int = MAX_FRAME_BYTES,
) -> None:
    """Bidirectionally proxy JSON-RPC lines between client and upstream streams."""
    client_lock = asyncio.Lock()
    upstream_lock = asyncio.Lock()

    async def pump_client_to_upstream() -> None:
        try:
            while True:
                try:
                    raw_line = await _read_line_bounded(client_reader, max_frame_bytes)
                except ValueError as exc:
                    err = {
                        "jsonrpc": "2.0",
                        "id": None,
                        "error": {"code": ERR_INVALID_FRAME, "message": str(exc)},
                    }
                    await _write_frame(
                        client_writer,
                        client_lock,
                        json.dumps(err).encode("utf-8"),
                    )
                    continue
                if raw_line is None:
                    break
                if not raw_line.strip():
                    continue
                outcome = guardrails.inspect_client_bytes(raw_line)
                if outcome.local_reply is not None:
                    reply_bytes = outcome.reply_bytes()
                    if reply_bytes is not None:
                        await _write_frame(client_writer, client_lock, reply_bytes)
                fwd_bytes = outcome.forward_bytes()
                if fwd_bytes is not None:
                    await _write_frame(upstream_writer, upstream_lock, fwd_bytes)
        finally:
            try:
                upstream_writer.write_eof()
            except Exception:
                pass

    async def pump_upstream_to_client() -> None:
        while True:
            try:
                raw_line = await _read_line_bounded(upstream_reader, max_frame_bytes)
            except ValueError as exc:
                err = {
                    "jsonrpc": "2.0",
                    "id": None,
                    "error": {"code": ERR_INVALID_FRAME, "message": str(exc)},
                }
                await _write_frame(
                    client_writer,
                    client_lock,
                    json.dumps(err).encode("utf-8"),
                )
                continue
            if raw_line is None:
                break
            if not raw_line.strip():
                continue
            outcome = guardrails.inspect_server_bytes(raw_line)
            fwd_bytes = outcome.forward_bytes()
            if fwd_bytes is not None:
                await _write_frame(client_writer, client_lock, fwd_bytes)
            elif outcome.local_reply is not None:
                reply_bytes = outcome.reply_bytes()
                if reply_bytes is not None:
                    await _write_frame(client_writer, client_lock, reply_bytes)

    c2u_task = asyncio.create_task(pump_client_to_upstream())
    u2c_task = asyncio.create_task(pump_upstream_to_client())
    try:
        done, pending = await asyncio.wait(
            {c2u_task, u2c_task},
            return_when=asyncio.FIRST_COMPLETED,
        )
        if u2c_task in done and c2u_task in pending:
            c2u_task.cancel()
        await asyncio.gather(c2u_task, u2c_task, return_exceptions=True)
    finally:
        for task in (c2u_task, u2c_task):
            if not task.done():
                task.cancel()


class _ThreadLineReader:
    """Minimal StreamReader-compatible fallback when stdin is not pipe-connectable."""

    def __init__(self, stream: Any, limit: int = MAX_FRAME_BYTES) -> None:
        self._stream = stream
        self._limit = limit

    async def readline(self) -> bytes:
        line = await asyncio.to_thread(self._stream.readline, self._limit + 1)
        if len(line) > self._limit:
            if line.endswith(b"\n"):
                raise _OversizedFrameConsumedError(
                    f"Stdio frame exceeds maximum size ({self._limit} bytes)"
                )
            raise asyncio.LimitOverrunError(
                f"Stdio frame exceeds maximum size ({self._limit} bytes)",
                len(line),
            )
        return line

    async def readuntil(self, sep: bytes = b"\n") -> bytes:
        chunk_limit = min(self._limit + 1, 65536)
        chunk = await asyncio.to_thread(self._stream.readline, chunk_limit)
        if not chunk:
            raise asyncio.IncompleteReadError(b"", len(sep))
        if not chunk.endswith(sep):
            if len(chunk) >= chunk_limit:
                raise asyncio.LimitOverrunError(
                    "Separator not found within bounded chunk", len(chunk)
                )
            raise asyncio.IncompleteReadError(chunk, len(sep))
        return chunk

    async def read(self, n: int = -1) -> bytes:
        bounded = self._limit if n < 0 else min(n, self._limit)
        return await asyncio.to_thread(self._stream.read, bounded)


class _SyncWriterAdapter:
    """Minimal StreamWriter-compatible adapter wrapping sys.stdout.buffer off the event loop."""

    def __init__(self, stream: Any) -> None:
        self._stream = stream
        self._pending: list[bytes] = []

    def write(self, data: bytes) -> None:
        self._pending.append(data)

    def _write_and_flush(self, payload: bytes) -> None:
        if payload:
            self._stream.write(payload)
        self._stream.flush()

    async def drain(self) -> None:
        payload = b"".join(self._pending)
        self._pending.clear()
        await asyncio.to_thread(self._write_and_flush, payload)

    def write_eof(self) -> None:
        pass


async def _open_process_stdio(
    limit: int = MAX_FRAME_BYTES,
) -> tuple[Any, Any]:
    if sys.platform == "win32":
        return (
            _ThreadLineReader(sys.stdin.buffer, limit=limit),
            _SyncWriterAdapter(sys.stdout.buffer),
        )
    loop = asyncio.get_running_loop()
    try:
        reader = asyncio.StreamReader(limit=limit)
        protocol = asyncio.StreamReaderProtocol(reader)
        await loop.connect_read_pipe(lambda: protocol, sys.stdin.buffer)
        w_transport, w_protocol = await loop.connect_write_pipe(
            asyncio.streams.FlowControlMixin, sys.stdout.buffer
        )
        writer = asyncio.StreamWriter(w_transport, w_protocol, reader, loop)
        return reader, writer
    except Exception:
        return (
            _ThreadLineReader(sys.stdin.buffer, limit=limit),
            _SyncWriterAdapter(sys.stdout.buffer),
        )


def build_child_env(extra_env: Mapping[str, str] | None = None) -> dict[str, str]:
    """Build subprocess environment enforcing PYTHONUTF8=1."""
    env = dict(os.environ)
    env["PYTHONUTF8"] = "1"
    if extra_env:
        env.update(extra_env)
    return env


async def run_stdio_proxy(
    command: str,
    args: Sequence[str] = (),
    *,
    guardrails: ProxyGuardrails | None = None,
    extra_env: Mapping[str, str] | None = None,
    client_reader: asyncio.StreamReader | None = None,
    client_writer: asyncio.StreamWriter | None = None,
    on_stderr: Callable[[str], None] | None = None,
    max_frame_bytes: int = MAX_FRAME_BYTES,
) -> int:
    """Launch upstream MCP child process and run MITM stdio proxy until exit."""
    active_guardrails = guardrails or ProxyGuardrails(server_name=command)
    proc = await asyncio.create_subprocess_exec(
        command,
        *args,
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        **no_window_kwargs(),
        limit=max_frame_bytes,
        env=build_child_env(extra_env),
    )
    assert proc.stdin is not None
    assert proc.stdout is not None

    stderr_task = asyncio.create_task(_drain_stderr(proc.stderr, on_stderr=on_stderr))
    try:
        if client_reader is None or client_writer is None:
            c_reader, c_writer = await _open_process_stdio(limit=max_frame_bytes)
        else:
            c_reader, c_writer = client_reader, client_writer

        await run_stdio_proxy_streams(
            c_reader,
            c_writer,
            proc.stdout,
            proc.stdin,
            active_guardrails,
            max_frame_bytes=max_frame_bytes,
        )
        return await proc.wait()
    finally:
        if proc.returncode is None:
            proc.terminate()
            try:
                await asyncio.wait_for(proc.wait(), timeout=2.0)
            except asyncio.TimeoutError:
                proc.kill()
                await proc.wait()
        await stderr_task
