"""AI provider discovery, SSRF-safe HTTP callers, BatBadBut-safe CLI runner, and StreamTagParser."""

from __future__ import annotations

import asyncio
import json
import os
import re
import shutil
import subprocess
import threading
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal

import httpx

from toollens.core.ssrf import ResolverFn, safe_fetch, safe_http_client, validate_url
from toollens.core.subprocess_util import no_window_kwargs

LOCAL_CLI_NAMES = ("codex", "agy", "claude", "gemini", "ollama")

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
    category: str = ""  # "cli" | "ollama" | "api"
    label: str = ""
    binary_path: str = ""
    daemon_running: bool = False
    models: list[str] = field(default_factory=list)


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


def discover_providers(
    env: Mapping[str, str] | None = None,
    settings: Any = None,
    *,
    probe_daemon: bool = True,
) -> list[ProviderInfo]:
    """Detect local CLIs, Ollama (live daemon + models), and API providers (env + saved settings)."""
    from toollens.ai.discovery import discover_all_providers

    return discover_all_providers(env, settings, probe_daemon=probe_daemon)


async def _drain_stream(stream: asyncio.StreamReader | None, sink: list[bytes]) -> None:
    if stream is None:
        return
    try:
        while chunk := await stream.read(4096):
            sink.append(chunk)
    except asyncio.CancelledError:
        pass


_AGY_MAX_PROMPT_CHARS = 24000
_AGY_EFFORT_SUFFIX_RE = re.compile(r"-(?:none|low|medium|high|xhigh|max)$", re.IGNORECASE)
_AGY_WARM_LOCK = threading.Lock()
_AGY_SERVER_WARMED = False


def _ensure_agy_server_warm(exe: str, proc_env: Mapping[str, str]) -> None:
    """Start the shared local `agy server` once per process so `agy -p` attaches warmly."""
    global _AGY_SERVER_WARMED
    if _AGY_SERVER_WARMED:
        return
    try:
        if not Path(exe).is_file():
            return
    except OSError:
        return
    with _AGY_WARM_LOCK:
        if _AGY_SERVER_WARMED:
            return
        try:
            st = subprocess.run(
                [exe, "server", "status"],
                capture_output=True,
                text=True,
                timeout=2.0,
                check=False,
                env=dict(proc_env),
                **no_window_kwargs(),
            )
            out_low = f"{st.stdout or ''}\n{st.stderr or ''}".lower()
            if "active" not in out_low or "inactive" in out_low:
                subprocess.run(
                    [exe, "server", "start"],
                    stdin=subprocess.DEVNULL,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    timeout=8.0,
                    check=False,
                    env=dict(proc_env),
                    **no_window_kwargs(),
                )
        except Exception:
            pass
        _AGY_SERVER_WARMED = True


def _truncate_agy_prompt(prompt: str, max_chars: int = _AGY_MAX_PROMPT_CHARS) -> str:
    """Truncate very long prompts for agy CLI `-p=...` keeping head summary + tail context."""
    if len(prompt) <= max_chars:
        return prompt
    head_len = min(1400, max_chars // 4)
    tail_len = max_chars - head_len - 40
    return f"{prompt[:head_len]}\n...[truncated {len(prompt) - max_chars} chars]...\n{prompt[-tail_len:]}"


def _resolve_effective_effort(effort: str | None, speed_mode: str = "fast") -> str:
    ev = (effort or "").strip().lower()
    if ev in ("low", "medium", "high"):
        return ev
    return "high" if (speed_mode or "").strip().lower() == "deep" else "low"


def _build_cli_invocation(
    cli_name: str,
    prompt: str,
    *,
    extra_args: Sequence[str] = (),
    model: str | None = None,
    effort: str | None = None,
    speed_mode: str = "fast",
    output_format: str = "text",
    is_batch: bool = False,
) -> tuple[list[str], bool]:
    """Return (argv_args, use_stdin) for each supported local AI CLI.

    When `is_batch` is True (.cmd/.bat on Windows), NEVER pass untrusted prompt text
    in argv (BatBadBut CVE-2024-24576 mitigation) — pass strictly via stdin.
    """
    if extra_args:
        return list(extra_args), True
    eff_effort = _resolve_effective_effort(effort, speed_mode)
    eff_model = (model or "").strip()
    if cli_name == "agy":
        args = ["--disable-slash-commands"]
        if not _AGY_EFFORT_SUFFIX_RE.search(eff_model):
            args.extend(["--effort", eff_effort])
        args.extend(["--output-format", output_format])
        if eff_model:
            args.extend(["--model", eff_model])
        if is_batch:
            return args, True
        args.append(f"-p={_truncate_agy_prompt(prompt)}")
        return args, False
    if cli_name == "claude":
        args = ["-p", "--output-format", "text"]
        if eff_model:
            args.extend(["--model", eff_model])
        return args, True
    if cli_name == "codex":
        args = ["exec", "--skip-git-repo-check"]
        if eff_model:
            args.extend(["--model", eff_model])
        args.append("-")
        return args, True
    if cli_name == "gemini":
        base = ["--model", eff_model] if eff_model else []
        return (base, True) if is_batch else ([*base, "-p", prompt], False)
    if cli_name == "ollama":
        return ["run", eff_model or os.environ.get("TOOLLENS_OLLAMA_MODEL", "llama3.2")], True
    return [], True


async def run_cli_provider(
    cli_name: str,
    prompt: str,
    *,
    executable: str | None = None,
    extra_args: Sequence[str] = (),
    model: str | None = None,
    effort: str | None = None,
    speed_mode: str = "fast",
    timeout: float = 180.0,
) -> str:
    """Invoke a local CLI provider using non-interactive flags and safe timeout handling."""
    from toollens.ai.discovery import find_cli_binary, get_effective_path, resolve_safe_cli_exec

    exe = executable or find_cli_binary(cli_name)
    if not exe:
        raise RuntimeError(
            f"CLI provider '{cli_name}' was not found on PATH or standard install directories. "
            f"Verify '{cli_name}' is installed or switch AI provider in Copilot settings."
        )
    cmd_prefix, is_batch = resolve_safe_cli_exec(exe)
    args, use_stdin = _build_cli_invocation(
        cli_name,
        prompt,
        extra_args=extra_args,
        model=model,
        effort=effort,
        speed_mode=speed_mode,
        is_batch=is_batch,
    )

    proc_env = {**os.environ, "PATH": get_effective_path(), "PYTHONUTF8": "1", "PYTHONIOENCODING": "utf-8"}
    if cli_name == "agy":
        await asyncio.to_thread(_ensure_agy_server_warm, exe, proc_env)
    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd_prefix, *args,
            stdin=asyncio.subprocess.PIPE if use_stdin else asyncio.subprocess.DEVNULL,
            stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
            **no_window_kwargs(), env=proc_env,
        )
    except OSError as exc:
        raise RuntimeError(
            f"CLI provider '{cli_name}' executable could not be launched ({exe}): {exc}"
        ) from exc
    stderr_chunks: list[bytes] = []
    stderr_task = asyncio.create_task(_drain_stream(proc.stderr, stderr_chunks))
    try:
        assert proc.stdout is not None
        if use_stdin:
            assert proc.stdin is not None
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
        try:
            proc.kill()
        except (ProcessLookupError, OSError):
            pass
        try:
            await asyncio.wait_for(proc.wait(), timeout=5.0)
        except (asyncio.TimeoutError, ProcessLookupError, OSError):
            pass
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
    from toollens.ai.discovery import (
        DEFAULT_MODELS,
        format_openai_messages,
        normalize_anthropic_url,
        normalize_gemini_url,
    )

    env = os.environ
    with safe_http_client(follow_redirects=False, timeout=timeout, transport=transport) as client:
        if provider in ("openai", "groq", "custom_openai"):
            default_endpoint = (
                "https://api.groq.com/openai/v1/chat/completions"
                if provider == "groq"
                else "https://api.openai.com/v1/chat/completions"
            )
            url = (
                base_url
                or (env.get("TOOLLENS_CUSTOM_OPENAI_URL") or env.get("OPENAI_BASE_URL") if provider == "custom_openai" else "")
                or default_endpoint
            ).strip().rstrip("/")
            if url.endswith("/v1") or url.endswith("/openai/v1"):
                url += "/chat/completions"
            validated = validate_url(url, resolver=resolver)
            key = api_key or (env.get("GROQ_API_KEY", "") if provider == "groq" else env.get("OPENAI_API_KEY", ""))
            hdrs = {"Content-Type": "application/json", **({"Authorization": f"Bearer {key}"} if key else {})}
            default_model = (
                env.get("TOOLLENS_GROQ_MODEL", DEFAULT_MODELS["groq"])
                if provider == "groq"
                else env.get("TOOLLENS_OPENAI_MODEL", DEFAULT_MODELS["openai"])
                if provider == "openai"
                else env.get("TOOLLENS_CUSTOM_MODEL", DEFAULT_MODELS["openai"])
            )
            body = {"model": model or default_model, "messages": format_openai_messages(messages, system_prompt)}
            resp = safe_fetch(validated, method="POST", client=client, resolver=resolver, headers=hdrs, json=body)
            resp.raise_for_status()
            return str(resp.json()["choices"][0]["message"]["content"])

        if provider == "anthropic":
            url = validate_url(normalize_anthropic_url(base_url), resolver=resolver)
            key = api_key or env.get("ANTHROPIC_API_KEY", "")
            hdrs = {"Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01"}
            anth_model = model or env.get("TOOLLENS_ANTHROPIC_MODEL", DEFAULT_MODELS["anthropic"])
            body: dict[str, Any] = {"model": anth_model, "max_tokens": 2048, "messages": merge_consecutive_tool_messages(messages)}
            if system_prompt:
                body["system"] = system_prompt
            resp = safe_fetch(url, method="POST", client=client, resolver=resolver, headers=hdrs, json=body)
            resp.raise_for_status()
            return "\n".join(str(p.get("text", "")) for p in (resp.json().get("content") or []) if isinstance(p, dict))

        if provider == "gemini_api":
            gem_model = model or env.get("TOOLLENS_GEMINI_MODEL", DEFAULT_MODELS["gemini_api"])
            key = api_key or env.get("GEMINI_API_KEY") or env.get("GOOGLE_API_KEY") or ""
            url = validate_url(normalize_gemini_url(base_url, gem_model), resolver=resolver)
            contents = [
                {"role": "model" if m["role"] == "assistant" else "user", "parts": [{"text": m["content"]}]}
                for m in merge_consecutive_tool_messages(messages)
            ]
            body = {"contents": contents, **({"systemInstruction": {"parts": [{"text": system_prompt}]}} if system_prompt else {})}
            resp = safe_fetch(url, method="POST", client=client, resolver=resolver, headers={"Content-Type": "application/json", "x-goog-api-key": key}, json=body)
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
        _call_http_sync, provider, messages,
        system_prompt=system_prompt, base_url=base_url, api_key=api_key,
        model=model, timeout=timeout, resolver=resolver, transport=transport,
    )


async def invoke_provider(
    provider: str,
    messages: Sequence[Mapping[str, Any]],
    *,
    system_prompt: str = "",
    base_url: str | None = None,
    api_key: str | None = None,
    model: str | None = None,
    effort: str | None = None,
    speed_mode: str = "fast",
    resolver: ResolverFn | None = None,
    transport: httpx.BaseTransport | None = None,
    timeout: float = 180.0,
) -> str:
    """Invoke a local CLI (stdin/flag), Ollama (/api/chat), or an SSRF-safe HTTP provider."""
    from toollens.ai.discovery import DEFAULT_MODELS, FAST_DEFAULT_MODELS

    eff = (provider or "").strip()
    if not eff or eff.lower() == "auto":
        avail = [p.name for p in discover_providers() if p.available]
        if not avail:
            raise RuntimeError("No available AI provider detected.")
        eff = avail[0]
    eff_speed = "deep" if (speed_mode or "").strip().lower() == "deep" else "fast"
    eff_effort = _resolve_effective_effort(effort, eff_speed)
    eff_model = (model or "").strip() or (
        FAST_DEFAULT_MODELS.get(eff, "") if eff_speed == "fast" else DEFAULT_MODELS.get(eff, "")
    ) or None
    if eff == "ollama":
        from toollens.ai.discovery import call_ollama

        return await call_ollama(
            messages, model=eff_model, host=base_url, system_prompt=system_prompt, timeout=max(timeout, 120.0), resolver=resolver
        )
    if eff in LOCAL_CLI_NAMES:
        lines = [f"[SYSTEM]\n{system_prompt}"] if system_prompt else []
        lines += [f"[{str(m.get('role', 'user')).upper()}]\n{m.get('content', '')}" for m in messages]
        return await run_cli_provider(
            eff, "\n\n".join(lines), model=eff_model, effort=eff_effort, speed_mode=eff_speed, timeout=timeout
        )
    return await call_http_provider(
        eff, messages,
        system_prompt=system_prompt, base_url=base_url, api_key=api_key,
        model=eff_model, resolver=resolver, transport=transport, timeout=timeout,
    )


async def invoke_provider_with_fallback(
    provider: str,
    messages: Sequence[Mapping[str, Any]],
    *,
    fallback_providers: Sequence[str] = (),
    settings: Any = None,
    system_prompt: str = "",
    base_url: str | None = None,
    api_key: str | None = None,
    model: str | None = None,
    effort: str | None = None,
    speed_mode: str = "fast",
    resolver: ResolverFn | None = None,
    transport: httpx.BaseTransport | None = None,
    timeout: float = 180.0,
    invoker: Any = None,
) -> tuple[str, str]:
    """Try primary provider, then fail over through configured fallback providers.

    Returns (reply_text, provider_used).
    """
    from toollens.ai.discovery import DEFAULT_MODELS, FAST_DEFAULT_MODELS

    fn = invoker or invoke_provider
    chain: list[str] = []
    prim = (provider or "").strip()
    if prim and prim.lower() != "auto":
        chain.append(prim)
    for fb in fallback_providers:
        fb_name = str(fb or "").strip()
        if fb_name and fb_name.lower() != "auto" and fb_name not in chain:
            chain.append(fb_name)
    if not chain:
        avail = [p.name for p in discover_providers(settings=settings) if p.available]
        chain = avail[:3]
    if not chain:
        raise RuntimeError("No available AI provider detected.")

    eff_speed = "deep" if (speed_mode or "").strip().lower() == "deep" else "fast"
    eff_effort = _resolve_effective_effort(effort, eff_speed)
    saved_prov = str(getattr(settings, "ai_provider", "") or "").strip() if settings else ""
    saved_key = str(getattr(settings, "ai_api_key", "") or "") if settings else ""
    saved_url = str(getattr(settings, "ai_base_url", "") or "") if settings else ""
    last_exc: Exception | None = None
    errors: list[str] = []

    for idx, name in enumerate(chain):
        is_primary = idx == 0
        cand_model = (model or "").strip() if is_primary else ""
        if not cand_model:
            cand_model = FAST_DEFAULT_MODELS.get(name, "") if eff_speed == "fast" else DEFAULT_MODELS.get(name, "")
        cand_key = api_key if (is_primary and api_key) else (saved_key if name == saved_prov else None)
        cand_url = base_url if (is_primary and base_url) else (saved_url if name == saved_prov else None)
        attempt_timeout = (
            min(timeout, 60.0)
            if (eff_speed == "fast" and len(chain) > 1 and timeout >= 180.0)
            else timeout
        )
        try:
            reply = await fn(
                name,
                messages,
                system_prompt=system_prompt,
                base_url=cand_url or None,
                api_key=cand_key or None,
                model=cand_model or None,
                effort=eff_effort,
                speed_mode=eff_speed,
                resolver=resolver,
                transport=transport,
                timeout=attempt_timeout,
            )
            return str(reply), name
        except Exception as exc:
            last_exc = exc
            errors.append(f"{name}: {exc}")
            continue
    if len(errors) > 1:
        raise RuntimeError(" | ".join(errors)) from last_exc
    raise last_exc or RuntimeError("All AI providers failed.")


async def stream_provider_tokens(
    provider: str,
    messages: Sequence[Mapping[str, Any]],
    *,
    system_prompt: str = "",
    base_url: str | None = None,
    api_key: str | None = None,
    model: str | None = None,
    effort: str | None = None,
    speed_mode: str = "fast",
    resolver: ResolverFn | None = None,
    timeout: float = 180.0,
):
    """Async generator yielding live text chunks for OpenAI-compatible/Groq, Ollama, and agy CLI."""
    from toollens.ai.discovery import (
        DEFAULT_MODELS,
        FAST_DEFAULT_MODELS,
        find_cli_binary,
        format_openai_messages,
        get_effective_path,
        resolve_safe_cli_exec,
    )

    eff = (provider or "").strip()
    eff_speed = "deep" if (speed_mode or "").strip().lower() == "deep" else "fast"
    eff_effort = _resolve_effective_effort(effort, eff_speed)
    eff_model = (model or "").strip() or (
        FAST_DEFAULT_MODELS.get(eff, "") if eff_speed == "fast" else DEFAULT_MODELS.get(eff, "")
    ) or None
    env = os.environ

    if eff in ("openai", "groq", "custom_openai"):
        default_ep = (
            "https://api.groq.com/openai/v1/chat/completions"
            if eff == "groq"
            else "https://api.openai.com/v1/chat/completions"
        )
        url = (
            base_url
            or (env.get("TOOLLENS_CUSTOM_OPENAI_URL") or env.get("OPENAI_BASE_URL") if eff == "custom_openai" else "")
            or default_ep
        ).strip().rstrip("/")
        if url.endswith("/v1") or url.endswith("/openai/v1"):
            url += "/chat/completions"
        validated = validate_url(url, resolver=resolver)
        key = api_key or (env.get("GROQ_API_KEY", "") if eff == "groq" else env.get("OPENAI_API_KEY", ""))
        hdrs = {"Content-Type": "application/json", **({"Authorization": f"Bearer {key}"} if key else {})}
        body = {
            "model": eff_model or DEFAULT_MODELS.get(eff, "gpt-5-mini"),
            "messages": format_openai_messages(messages, system_prompt),
            "stream": True,
        }
        async with httpx.AsyncClient(follow_redirects=False, timeout=timeout) as client:
            async with client.stream("POST", validated, headers=hdrs, json=body) as resp:
                resp.raise_for_status()
                async for line in resp.aiter_lines():
                    if not line.startswith("data:"):
                        continue
                    raw = line[5:].strip()
                    if raw == "[DONE]":
                        return
                    try:
                        chunk = json.loads(raw)
                        delta = (chunk.get("choices") or [{}])[0].get("delta") or {}
                        text = delta.get("content")
                        if isinstance(text, str) and text:
                            yield text
                    except Exception:
                        continue
        return

    if eff == "ollama":
        host = (base_url or env.get("OLLAMA_HOST") or "http://127.0.0.1:11434").strip().rstrip("/")
        if not host.startswith("http"):
            host = f"http://{host}"
        msgs = ([{"role": "system", "content": system_prompt}] if system_prompt else []) + [
            {"role": "user" if m.get("role") == "tool" else str(m.get("role", "user")), "content": str(m.get("content", ""))}
            for m in messages
        ]
        async with httpx.AsyncClient(follow_redirects=False, timeout=max(timeout, 120.0)) as client:
            async with client.stream("POST", f"{host}/api/chat", json={"model": eff_model or "llama3.2", "messages": msgs, "stream": True}) as resp:
                resp.raise_for_status()
                async for line in resp.aiter_lines():
                    if not line.strip():
                        continue
                    try:
                        obj = json.loads(line)
                        txt = (obj.get("message") or {}).get("content")
                        if isinstance(txt, str) and txt:
                            yield txt
                        if obj.get("done"):
                            return
                    except Exception:
                        continue
        return

    if eff == "agy":
        exe = find_cli_binary("agy")
        if not exe:
            raise RuntimeError(
                "CLI provider 'agy' was not found on PATH or standard install directories. "
                "Verify 'agy' is installed or switch AI provider in Copilot settings."
            )
        cmd_prefix, is_batch = resolve_safe_cli_exec(exe)
        lines = [f"[SYSTEM]\n{system_prompt}"] if system_prompt else []
        lines += [f"[{str(m.get('role', 'user')).upper()}]\n{m.get('content', '')}" for m in messages]
        prompt = "\n\n".join(lines)
        args, use_stdin = _build_cli_invocation(
            "agy", prompt, model=eff_model, effort=eff_effort, speed_mode=eff_speed,
            output_format="stream-json", is_batch=is_batch,
        )
        proc_env = {**os.environ, "PATH": get_effective_path(), "PYTHONUTF8": "1", "PYTHONIOENCODING": "utf-8"}
        await asyncio.to_thread(_ensure_agy_server_warm, exe, proc_env)
        try:
            proc = await asyncio.create_subprocess_exec(
                *cmd_prefix, *args,
                stdin=asyncio.subprocess.PIPE if use_stdin else asyncio.subprocess.DEVNULL,
                stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
                **no_window_kwargs(), env=proc_env,
            )
        except OSError as exc:
            raise RuntimeError(
                f"CLI provider 'agy' executable could not be launched ({exe}): {exc}"
            ) from exc
        try:
            if use_stdin and proc.stdin is not None:
                proc.stdin.write(prompt.encode("utf-8"))
                await proc.stdin.drain()
                proc.stdin.close()
            assert proc.stdout is not None
            while True:
                raw_line = await asyncio.wait_for(proc.stdout.readline(), timeout=timeout)
                if not raw_line:
                    break
                text_line = raw_line.decode("utf-8", errors="replace").strip()
                if not text_line:
                    continue
                try:
                    ev = json.loads(text_line)
                    if isinstance(ev, dict):
                        delta = ev.get("delta") or ev.get("text") or ev.get("content")
                        if isinstance(delta, str) and delta:
                            yield delta
                        elif isinstance(ev.get("result"), str) and ev["result"]:
                            yield ev["result"]
                except json.JSONDecodeError:
                    yield text_line + "\n"
            await asyncio.wait_for(proc.wait(), timeout=5.0)
        finally:
            if proc.returncode is None:
                try:
                    proc.kill()
                except OSError:
                    pass
        return

    full = await invoke_provider(
        eff, messages, system_prompt=system_prompt, base_url=base_url,
        api_key=api_key, model=eff_model, effort=eff_effort, speed_mode=eff_speed,
        resolver=resolver, timeout=timeout,
    )
    if full:
        yield full
