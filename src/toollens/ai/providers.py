"""AI provider discovery, SSRF-safe HTTP callers, BatBadBut-safe CLI runner, and StreamTagParser."""

from __future__ import annotations

import asyncio
import json
import os
import re
import shutil
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any, Literal

import httpx

from toollens.core.ssrf import ResolverFn, safe_fetch, safe_http_client, validate_url

LOCAL_CLI_NAMES = ("agy", "codex", "claude", "gemini", "ollama")

_THOUGHT_OPEN_RE = re.compile(r"<thought\b[^>]*>", re.IGNORECASE | re.ASCII)
_THOUGHT_CLOSE_RE = re.compile(r"</thought\s*>", re.IGNORECASE | re.ASCII)
_TOOL_OPEN_RE = re.compile(r"<tool_call\b[^>]*>", re.IGNORECASE | re.ASCII)
_TOOL_CLOSE_RE = re.compile(r"</tool_call\s*>", re.IGNORECASE | re.ASCII)
_FENCE_RE = re.compile(r"```")


@dataclass(frozen=True, slots=True)
class StreamEvent:
    """Typed output emitted by StreamTagParser."""

    kind: Literal["text", "thought", "tool_call"]
    text: str = ""
    tool_name: str = ""
    arguments: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class ProviderInfo:
    """Discovered local CLI or BYOK HTTP AI provider."""

    name: str
    kind: Literal["cli", "http"]
    available: bool
    target: str = ""
    model: str = ""
    details: str = ""


class StreamTagParser:
    """Stateful streaming parser for <thought> and <tool_call> tags.

    Matches with re.IGNORECASE | re.ASCII directly on the raw buffer so Turkish
    uppercase 'İ' (U+0130) never shifts string slice offsets, and ignores tags
    inside fenced ``` code blocks.
    """

    _HOLD_BACK = 14  # Enough to span partial <tool_call> / </tool_call> / ```

    def __init__(self) -> None:
        self._buf = ""
        self._mode: Literal["text", "code_fence", "thought", "tool_call"] = "text"

    def _safe_prefix_len(self, buf: str) -> int:
        if len(buf) <= self._HOLD_BACK:
            return 0
        cut = len(buf) - self._HOLD_BACK
        # Never split inside a trailing '<' or '`' marker sequence
        for marker in ("<", "`"):
            idx = buf.rfind(marker, cut)
            if idx != -1:
                cut = min(cut, idx)
        return max(0, cut)

    def _parse_tool_payload(self, raw_inner: str) -> StreamEvent:
        stripped = raw_inner.strip()
        if stripped.startswith("```"):
            lines = stripped.splitlines()
            if len(lines) >= 2 and lines[-1].strip().startswith("```"):
                stripped = "\n".join(lines[1:-1]).strip()
        try:
            obj = json.loads(stripped)
            if isinstance(obj, dict) and isinstance(obj.get("name"), str):
                args = obj.get("arguments")
                return StreamEvent(
                    kind="tool_call",
                    text=raw_inner,
                    tool_name=obj["name"].strip(),
                    arguments=dict(args) if isinstance(args, dict) else {},
                )
        except json.JSONDecodeError:
            pass
        return StreamEvent(kind="text", text=f"<tool_call>{raw_inner}</tool_call>")

    def _step_once(self, events: list[StreamEvent], *, final: bool) -> bool:
        if self._mode == "code_fence":
            if m_fence := _FENCE_RE.search(self._buf):
                events.append(StreamEvent(kind="text", text=self._buf[: m_fence.end()]))
                self._buf = self._buf[m_fence.end() :]
                self._mode = "text"
                return True
        elif self._mode == "thought":
            if m_close := _THOUGHT_CLOSE_RE.search(self._buf):
                if m_close.start() > 0:
                    events.append(StreamEvent(kind="thought", text=self._buf[: m_close.start()]))
                self._buf = self._buf[m_close.end() :]
                self._mode = "text"
                return True
        elif self._mode == "tool_call":
            if m_close := _TOOL_CLOSE_RE.search(self._buf):
                events.append(self._parse_tool_payload(self._buf[: m_close.start()]))
                self._buf = self._buf[m_close.end() :]
                self._mode = "text"
                return True
            if final:
                events.append(StreamEvent(kind="text", text=f"<tool_call>{self._buf}"))
                self._buf = ""
            return False

        if self._mode in ("code_fence", "thought"):
            kind: Literal["text", "thought"] = "thought" if self._mode == "thought" else "text"
            if final:
                events.append(StreamEvent(kind=kind, text=self._buf))
                self._buf = ""
            elif (cut := self._safe_prefix_len(self._buf)) > 0:
                events.append(StreamEvent(kind=kind, text=self._buf[:cut]))
                self._buf = self._buf[cut:]
            return False

        candidates = [
            (m.start(), label, m)
            for label, rx in (("code_fence", _FENCE_RE), ("thought", _THOUGHT_OPEN_RE), ("tool_call", _TOOL_OPEN_RE))
            if (m := rx.search(self._buf))
        ]
        if candidates:
            pos, label, match = min(candidates, key=lambda item: item[0])
            if label == "code_fence":
                events.append(StreamEvent(kind="text", text=self._buf[: match.end()]))
                self._mode = "code_fence"
            else:
                if pos > 0:
                    events.append(StreamEvent(kind="text", text=self._buf[:pos]))
                self._mode = label  # type: ignore[assignment]
            self._buf = self._buf[match.end() :]
            return True

        if final:
            events.append(StreamEvent(kind="text", text=self._buf))
            self._buf = ""
        elif (cut := self._safe_prefix_len(self._buf)) > 0:
            events.append(StreamEvent(kind="text", text=self._buf[:cut]))
            self._buf = self._buf[cut:]
        return False

    def _step(self, *, final: bool) -> list[StreamEvent]:
        events: list[StreamEvent] = []
        while self._buf and self._step_once(events, final=final):
            pass
        return events

    def feed(self, chunk: str) -> list[StreamEvent]:
        """Consume a raw text chunk and emit any complete StreamEvents."""
        if not chunk:
            return []
        self._buf += chunk
        return self._step(final=False)

    def flush(self) -> list[StreamEvent]:
        """Flush any buffered text or unclosed tags at end-of-stream."""
        return self._step(final=True)


def merge_consecutive_tool_messages(messages: Sequence[Mapping[str, Any]]) -> list[dict[str, Any]]:
    """Merge consecutive role=='tool' turns into a single 'user' message for Anthropic/Gemini."""
    merged: list[dict[str, Any]] = []
    tool_chunks: list[str] = []

    def _flush_tools() -> None:
        if tool_chunks:
            merged.append({"role": "user", "content": "\n\n".join(tool_chunks)})
            tool_chunks.clear()

    for msg in messages:
        role = str(msg.get("role") or "user")
        content = str(msg.get("content") or "")
        if role == "tool":
            tname = str(msg.get("name") or msg.get("tool_name") or "tool")
            tool_chunks.append(f"[tool_result:{tname}]\n{content}")
        else:
            _flush_tools()
            merged.append({"role": role, "content": content})
    _flush_tools()
    return merged


def discover_providers(env: Mapping[str, str] | None = None) -> list[ProviderInfo]:
    """Detect available local CLI providers (5) and BYOK HTTP providers (4)."""
    active_env = env if env is not None else os.environ
    providers: list[ProviderInfo] = []

    for cli in LOCAL_CLI_NAMES:
        resolved = shutil.which(cli)
        providers.append(
            ProviderInfo(
                name=cli,
                kind="cli",
                available=bool(resolved),
                target=resolved or cli,
                details="local CLI" if resolved else "not found on PATH",
            )
        )

    openai_key = (active_env.get("OPENAI_API_KEY") or "").strip()
    providers.append(
        ProviderInfo(
            name="openai",
            kind="http",
            available=bool(openai_key),
            target="https://api.openai.com/v1/chat/completions",
            model=active_env.get("TOOLLENS_OPENAI_MODEL", "gpt-4o-mini"),
        )
    )
    anth_key = (active_env.get("ANTHROPIC_API_KEY") or "").strip()
    providers.append(
        ProviderInfo(
            name="anthropic",
            kind="http",
            available=bool(anth_key),
            target="https://api.anthropic.com/v1/messages",
            model=active_env.get("TOOLLENS_ANTHROPIC_MODEL", "claude-3-5-sonnet-latest"),
        )
    )
    gem_key = (active_env.get("GEMINI_API_KEY") or active_env.get("GOOGLE_API_KEY") or "").strip()
    gem_model = active_env.get("TOOLLENS_GEMINI_MODEL", "gemini-2.5-flash")
    providers.append(
        ProviderInfo(
            name="gemini_api",
            kind="http",
            available=bool(gem_key),
            target=f"https://generativelanguage.googleapis.com/v1beta/models/{gem_model}:generateContent",
            model=gem_model,
        )
    )
    custom_url = (active_env.get("TOOLLENS_CUSTOM_OPENAI_URL") or active_env.get("OPENAI_BASE_URL") or "").strip()
    providers.append(
        ProviderInfo(
            name="custom_openai",
            kind="http",
            available=bool(custom_url),
            target=custom_url,
            model=active_env.get("TOOLLENS_CUSTOM_MODEL", "gpt-4o-mini"),
        )
    )
    return providers


async def _drain_stream(stream: asyncio.StreamReader | None, sink: list[bytes]) -> None:
    if stream is None:
        return
    try:
        while chunk := await stream.read(4096):
            sink.append(chunk)
    except asyncio.CancelledError:
        pass


async def run_cli_provider(
    cli_name: str,
    prompt: str,
    *,
    executable: str | None = None,
    extra_args: Sequence[str] = (),
    timeout: float = 45.0,
) -> str:
    """Invoke a local CLI provider passing prompt strictly via stdin (BatBadBut-safe)."""
    exe = executable or shutil.which(cli_name) or cli_name
    args = list(extra_args)
    if cli_name == "ollama" and not args:
        args = ["run", os.environ.get("TOOLLENS_OLLAMA_MODEL", "llama3.2")]

    proc_env = {**os.environ, "PYTHONUTF8": "1", "PYTHONIOENCODING": "utf-8"}
    proc = await asyncio.create_subprocess_exec(
        exe,
        *args,
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        env=proc_env,
    )
    stderr_chunks: list[bytes] = []
    stderr_task = asyncio.create_task(_drain_stream(proc.stderr, stderr_chunks))
    try:
        assert proc.stdin is not None and proc.stdout is not None
        proc.stdin.write(prompt.encode("utf-8"))
        await proc.stdin.drain()
        proc.stdin.close()
        stdout_bytes = await asyncio.wait_for(proc.stdout.read(), timeout=timeout)
        rc = await asyncio.wait_for(proc.wait(), timeout=5.0)
        await stderr_task
        if rc != 0:
            err = b"".join(stderr_chunks).decode("utf-8", errors="replace").strip()
            raise RuntimeError(f"CLI provider '{cli_name}' exited with {rc}: {err}")
        return stdout_bytes.decode("utf-8", errors="replace")
    except asyncio.TimeoutError as exc:
        proc.kill()
        await proc.wait()
        raise RuntimeError(f"CLI provider '{cli_name}' timed out after {timeout}s") from exc
    finally:
        stderr_task.cancel()
        await asyncio.gather(stderr_task, return_exceptions=True)


def _call_http_sync(
    provider: str,
    messages: Sequence[Mapping[str, Any]],
    *,
    system_prompt: str = "",
    base_url: str | None = None,
    api_key: str | None = None,
    model: str | None = None,
    timeout: float = 30.0,
    resolver: ResolverFn | None = None,
    transport: httpx.BaseTransport | None = None,
) -> str:
    env = os.environ
    with safe_http_client(follow_redirects=False, timeout=timeout, transport=transport) as client:
        if provider in ("openai", "custom_openai"):
            url = (
                base_url
                or (env.get("TOOLLENS_CUSTOM_OPENAI_URL") or env.get("OPENAI_BASE_URL") if provider == "custom_openai" else "")
                or "https://api.openai.com/v1/chat/completions"
            )
            if url.rstrip("/").endswith("/v1"):
                url = url.rstrip("/") + "/chat/completions"
            validated = validate_url(url, resolver=resolver)
            key = api_key or env.get("OPENAI_API_KEY", "")
            hdrs = {"Content-Type": "application/json"}
            if key:
                hdrs["Authorization"] = f"Bearer {key}"
            msgs = ([{"role": "system", "content": system_prompt}] if system_prompt else []) + [dict(m) for m in messages]
            body = {"model": model or "gpt-4o-mini", "messages": msgs}
            resp = safe_fetch(validated, method="POST", client=client, resolver=resolver, headers=hdrs, json=body)
            resp.raise_for_status()
            return str(resp.json()["choices"][0]["message"]["content"])

        if provider == "anthropic":
            url = validate_url(base_url or "https://api.anthropic.com/v1/messages", resolver=resolver)
            key = api_key or env.get("ANTHROPIC_API_KEY", "")
            hdrs = {"Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01"}
            norm_msgs = merge_consecutive_tool_messages(messages)
            body: dict[str, Any] = {"model": model or "claude-3-5-sonnet-latest", "max_tokens": 2048, "messages": norm_msgs}
            if system_prompt:
                body["system"] = system_prompt
            resp = safe_fetch(url, method="POST", client=client, resolver=resolver, headers=hdrs, json=body)
            resp.raise_for_status()
            parts = resp.json().get("content") or []
            return "\n".join(str(p.get("text", "")) for p in parts if isinstance(p, dict))

        if provider == "gemini_api":
            gem_model = model or env.get("TOOLLENS_GEMINI_MODEL", "gemini-2.5-flash")
            key = api_key or env.get("GEMINI_API_KEY") or env.get("GOOGLE_API_KEY") or ""
            url = validate_url(
                base_url or f"https://generativelanguage.googleapis.com/v1beta/models/{gem_model}:generateContent",
                resolver=resolver,
            )
            norm_msgs = merge_consecutive_tool_messages(messages)
            contents = [
                {"role": "model" if m["role"] == "assistant" else "user", "parts": [{"text": m["content"]}]}
                for m in norm_msgs
            ]
            body = {"contents": contents}
            if system_prompt:
                body["systemInstruction"] = {"parts": [{"text": system_prompt}]}
            resp = safe_fetch(
                url,
                method="POST",
                client=client,
                resolver=resolver,
                headers={"Content-Type": "application/json", "x-goog-api-key": key},
                json=body,
            )
            resp.raise_for_status()
            cands = resp.json().get("candidates") or []
            parts = ((cands[0].get("content") or {}).get("parts") or []) if cands else []
            return "\n".join(str(p.get("text", "")) for p in parts if isinstance(p, dict))

    raise ValueError(f"Unsupported HTTP provider: {provider!r}")


async def call_http_provider(
    provider: str,
    messages: Sequence[Mapping[str, Any]],
    *,
    system_prompt: str = "",
    base_url: str | None = None,
    api_key: str | None = None,
    model: str | None = None,
    timeout: float = 30.0,
    resolver: ResolverFn | None = None,
    transport: httpx.BaseTransport | None = None,
) -> str:
    """Async wrapper over SSRF-validated HTTP provider invocation."""
    return await asyncio.to_thread(
        _call_http_sync,
        provider,
        messages,
        system_prompt=system_prompt,
        base_url=base_url,
        api_key=api_key,
        model=model,
        timeout=timeout,
        resolver=resolver,
        transport=transport,
    )


async def invoke_provider(
    provider: str,
    messages: Sequence[Mapping[str, Any]],
    *,
    system_prompt: str = "",
    base_url: str | None = None,
    resolver: ResolverFn | None = None,
    transport: httpx.BaseTransport | None = None,
    timeout: float = 45.0,
) -> str:
    """Invoke either a local CLI provider (via stdin) or an SSRF-safe HTTP provider."""
    if provider in LOCAL_CLI_NAMES:
        lines = [f"[SYSTEM]\n{system_prompt}"] if system_prompt else []
        for m in messages:
            lines.append(f"[{str(m.get('role', 'user')).upper()}]\n{m.get('content', '')}")
        return await run_cli_provider(provider, "\n\n".join(lines), timeout=timeout)
    return await call_http_provider(
        provider,
        messages,
        system_prompt=system_prompt,
        base_url=base_url,
        resolver=resolver,
        transport=transport,
        timeout=timeout,
    )
