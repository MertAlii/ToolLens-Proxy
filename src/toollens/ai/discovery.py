"""AI provider discovery (local CLIs, Ollama daemon, cloud APIs) and connectivity tests."""

from __future__ import annotations

import asyncio
import json
import os
import re
import shutil
import time
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import httpx

from toollens.ai.providers import (
    LOCAL_CLI_NAMES,
    ProviderInfo,
    call_http_provider,
    run_cli_provider,
)
from toollens.core.ssrf import ResolverFn, safe_http_client, validate_url
from toollens.core.subprocess_util import no_window_kwargs

OLLAMA_DEFAULT_HOST = "http://127.0.0.1:11434"
OLLAMA_PROBE_TIMEOUT = 1.2
_LOOPBACK_HOSTS = frozenset({"127.0.0.1", "localhost", "::1"})
_CLI_LABELS = {
    "agy": "Antigravity CLI",
    "claude": "Claude Code",
    "codex": "Codex CLI",
    "gemini": "Gemini CLI",
    "ollama": "Ollama",
}
_API_LABELS = {
    "openai": "OpenAI",
    "anthropic": "Anthropic",
    "gemini_api": "Google Gemini API",
    "groq": "Groq",
    "custom_openai": "Custom OpenAI-compatible",
}

DEFAULT_MODELS: dict[str, str] = {
    "agy": "gemini-4-hydrogen-low",
    "claude": "claude-sonnet-5-5",
    "codex": "",
    "gemini": "gemini-4-hydrogen",
    "openai": "gpt-6.2-sol",
    "anthropic": "claude-sonnet-5-5",
    "gemini_api": "gemini-4-hydrogen",
    "groq": "openai/gpt-oss-120b",
    "custom_openai": "",
}

FAST_DEFAULT_MODELS: dict[str, str] = {
    "agy": "gemini-4-hydrogen-low",
    "claude": "claude-haiku-5-5",
    "codex": "",
    "gemini": "gemini-3.8-flash",
    "openai": "gpt-5-mini",
    "anthropic": "claude-haiku-5-5",
    "gemini_api": "gemini-3.8-flash",
    "groq": "openai/gpt-oss-20b",
    "custom_openai": "",
}

CURATED_MODELS: dict[str, list[str]] = {
    "agy": [
        "gemini-4-hydrogen-low",
        "gemini-4-hydrogen-medium",
        "gemini-4-hydrogen-high",
        "gemini-helium-low",
        "gemini-helium-high",
        "gemini-4-neon-low",
        "gemini-4-neon-high",
        "gemini-4-carbon-low",
        "gemini-4-carbon-high",
        "claude-sonnet-5-5-low",
        "claude-sonnet-5-5-high",
        "claude-opus-5-5-high",
    ],
    "claude": [
        "claude-haiku-5-5",
        "claude-sonnet-5-5",
        "claude-opus-5-5",
    ],
    "codex": [
        "gpt-6-luna",
        "gpt-6.1-terra",
        "gpt-6.2-sol",
        "gpt-6.3-astra",
    ],
    "gemini": [
        "gemini-3.8-flash",
        "gemini-4-hydrogen",
        "gemini-4-neon",
        "gemini-4-carbon",
    ],
    "openai": [
        "gpt-6.3-astra",
        "gpt-6.2-sol",
        "gpt-6.1-terra",
        "gpt-6-luna",
        "gpt-5",
        "gpt-5-mini",
    ],
    "anthropic": [
        "claude-opus-5-5",
        "claude-sonnet-5-5",
        "claude-haiku-5-5",
        "claude-fable-5-2",
    ],
    "gemini_api": [
        "gemini-4-hydrogen",
        "gemini-4-neon",
        "gemini-4-carbon",
        "gemini-3.8-flash",
        "gemini-3.5-flash-lite",
    ],
    "groq": [
        "openai/gpt-oss-120b",
        "openai/gpt-oss-20b",
        "qwen/qwen3.8-27b",
    ],
    "custom_openai": [],
}

_AGY_MODELS_CACHE: tuple[float, list[str]] | None = None
_AGY_MODELS_TTL_S = 60.0

_NON_CHAT_MODEL_RE = re.compile(
    r"(?:whisper|tts|dall-e|embedding|moderation|realtime|audio|transcribe|sora|babbage|davinci|omni-moderation|playai|distil-whisper|canopylabs)",
    re.IGNORECASE,
)
_WIN_EXTS = (".exe", ".cmd", ".bat", "")
_NPM_SHIM_JS_RE = re.compile(r'"%(?:dp0|~dp0)%\\([^"\r\n]+\.(?:c?m?js))"', re.IGNORECASE)


def _safe_is_file(path: Path) -> bool:
    """Return True if path is a regular file, swallowing OSError (e.g. WinError 448)."""
    try:
        return path.is_file()
    except OSError:
        return False


def _safe_is_dir(path: Path) -> bool:
    """Return True if path is a directory, swallowing OSError (e.g. WinError 448)."""
    try:
        return path.is_dir()
    except OSError:
        return False


def resolve_safe_cli_exec(exe: str) -> tuple[list[str], bool]:
    """Resolve a CLI executable safely, avoiding Windows .cmd/.bat BatBadBut (CVE-2024-24576).

    Returns (cmd_prefix, is_batch_script). If `exe` is an npm `.cmd` shim whose
    backing JS entrypoint and `node` binary exist, invokes `[node, script.js]` directly
    without cmd.exe. Otherwise flags `is_batch_script=True` so callers pass prompts
    strictly via stdin (never argv).
    """
    low = exe.strip().lower()
    if not low.endswith((".cmd", ".bat")):
        return [exe], False
    p = Path(exe)
    if _safe_is_file(p):
        # Prefer sibling .exe if present alongside .cmd shim
        sib_exe = p.with_suffix(".exe")
        if _safe_is_file(sib_exe):
            return [str(sib_exe)], False
        try:
            content = p.read_text(encoding="utf-8", errors="replace")
            m = _NPM_SHIM_JS_RE.search(content)
            if m:
                rel_js = m.group(1).replace("\\", os.sep)
                js_path = (p.parent / rel_js).resolve()
                try:
                    node_bin = shutil.which("node", path=get_effective_path() or None)
                except OSError:
                    node_bin = None
                node_bin = node_bin or find_cli_binary("node")
                if _safe_is_file(js_path) and node_bin:
                    return [node_bin, str(js_path)], False
        except OSError:
            pass
    return [exe], True


def format_openai_messages(messages: Sequence[Mapping[str, Any]], system_prompt: str) -> list[dict[str, Any]]:
    """Format messages for OpenAI/Custom OpenAI ensuring valid tool_calls + tool_call_id pairing."""
    out: list[dict[str, Any]] = [{"role": "system", "content": system_prompt}] if system_prompt else []
    idx = 0
    for raw in messages:
        role = str(raw.get("role") or "user")
        if role == "tool":
            idx += 1
            cid = str(raw.get("tool_call_id") or f"call_{idx}")
            tname = str(raw.get("name") or raw.get("tool_name") or "tool")
            targs = raw.get("arguments")
            arg_str = json.dumps(targs) if isinstance(targs, dict) else "{}"
            call_obj = {"id": cid, "type": "function", "function": {"name": tname, "arguments": arg_str}}
            if out and out[-1].get("role") == "assistant":
                tcs = list(out[-1].get("tool_calls") or [])
                if not any(tc.get("id") == cid for tc in tcs):
                    tcs.append(call_obj)
                    out[-1]["tool_calls"] = tcs
            else:
                out.append({"role": "assistant", "content": "", "tool_calls": [call_obj]})
            out.append({"role": "tool", "tool_call_id": cid, "content": str(raw.get("content") or "")})
        else:
            entry: dict[str, Any] = {"role": role, "content": str(raw.get("content") or "")}
            if role == "assistant" and isinstance(raw.get("tool_calls"), list):
                entry["tool_calls"] = list(raw["tool_calls"])
            out.append(entry)
    return out


def normalize_anthropic_url(base_url: str | None) -> str:
    raw = (base_url or "https://api.anthropic.com/v1/messages").strip().rstrip("/")
    if raw.endswith("/messages"):
        return raw
    return f"{raw}/messages" if raw.endswith("/v1") else f"{raw}/v1/messages"


def normalize_gemini_url(base_url: str | None, model: str) -> str:
    raw = (base_url or f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent").strip().rstrip("/")
    if ":generateContent" in raw:
        return raw
    if raw.endswith(("/v1beta", "/v1")):
        return f"{raw}/models/{model}:generateContent"
    if raw.endswith("/models"):
        return f"{raw}/{model}:generateContent"
    return f"{raw}/v1beta/models/{model}:generateContent"


def _setting(settings: Any, name: str) -> str:
    return str(getattr(settings, name, "") or "").strip() if settings is not None else ""


def _read_windows_registry_path(root: Any, subkey: str) -> str:
    try:
        import winreg

        with winreg.OpenKey(root, subkey) as key:
            value, _ = winreg.QueryValueEx(key, "Path")
            return str(value or "")
    except OSError:
        return ""


def get_effective_path(env: Mapping[str, str] | None = None) -> str:
    """Return effective PATH; on Windows with env=None, merge live HKCU/HKLM registry Path."""
    if env is not None:
        return str(env.get("PATH") or env.get("Path") or "")

    raw_sources: list[str] = [os.environ.get("PATH") or os.environ.get("Path") or ""]
    if os.name == "nt":
        try:
            import winreg

            raw_sources.append(_read_windows_registry_path(winreg.HKEY_CURRENT_USER, r"Environment"))
            raw_sources.append(
                _read_windows_registry_path(
                    winreg.HKEY_LOCAL_MACHINE,
                    r"SYSTEM\CurrentControlSet\Control\Session Manager\Environment",
                )
            )
        except Exception:
            pass

    entries: list[str] = []
    seen: set[str] = set()
    for source in raw_sources:
        for part in source.split(os.pathsep):
            cleaned = os.path.expandvars(part.strip().strip('"'))
            if not cleaned:
                continue
            key = cleaned.lower() if os.name == "nt" else cleaned
            if key not in seen:
                seen.add(key)
                entries.append(cleaned)
    return os.pathsep.join(entries)


def find_cli_binary(name: str, env: Mapping[str, str] | None = None) -> str | None:
    """Locate a CLI via PATH plus common Windows/Unix user install directories."""
    active_env = env if env is not None else os.environ
    search_path = get_effective_path(env)
    try:
        found = shutil.which(name, path=search_path if env is not None else (search_path or None))
    except OSError:
        found = None
    if found:
        return found
    home = Path(active_env.get("USERPROFILE") or active_env.get("HOME") or Path.home())
    dirs: list[Path] = []
    for key, sub in (("APPDATA", "npm"), ("LOCALAPPDATA", "Programs"), ("LOCALAPPDATA", "Microsoft/WinGet/Links")):
        if active_env.get(key):
            dirs.append(Path(active_env[key]) / sub)
    if active_env.get("LOCALAPPDATA"):
        local = Path(active_env["LOCALAPPDATA"])
        dirs.extend(
            [
                local / "agy" / "bin",
                local / "Programs" / "OpenAI" / "Codex" / "bin",
                local / "Programs" / "Ollama",
                local / "Programs" / "Claude",
                local / "AnthropicClaude",
                local / "GitHubCopilotCLI",
                local / name / "bin",
                local / name,
            ]
        )
        local_programs = local / "Programs"
        if _safe_is_dir(local_programs):
            try:
                dirs.extend(
                    p / "bin"
                    for p in local_programs.iterdir()
                    if _safe_is_dir(p) and p.name.lower().startswith(name.lower())
                )
            except OSError:
                pass
    if name.lower() == "codex":
        codex_releases = home / ".codex" / "packages" / "standalone" / "releases"
        if _safe_is_dir(codex_releases):
            try:
                rel_dirs = sorted(
                    (p for p in codex_releases.iterdir() if _safe_is_dir(p)),
                    key=lambda p: p.name,
                    reverse=True,
                )
                dirs.extend(p / "bin" for p in rel_dirs)
            except OSError:
                pass
    dirs.extend([home / ".local" / "bin", home / ".bun" / "bin", home / ".npm-global" / "bin", home / ".claude" / "local"])
    exts = _WIN_EXTS if os.name == "nt" else ("",)
    for d in dirs:
        for ext in exts:
            cand = d / f"{name}{ext}"
            if _safe_is_file(cand):
                return str(cand)
    return None


def _is_loopback(host_url: str) -> bool:
    return (urlparse(host_url).hostname or "").lower() in _LOOPBACK_HOSTS


def _ollama_client(host: str, timeout: float, resolver: ResolverFn | None) -> httpx.Client:
    """Loopback Ollama daemons use a plain no-redirect client; any other host is SSRF-validated."""
    if _is_loopback(host):
        return httpx.Client(follow_redirects=False, timeout=timeout)
    validate_url(host, resolver=resolver)
    return safe_http_client(follow_redirects=False, timeout=timeout)


def probe_ollama_daemon(
    host: str | None = None,
    *,
    timeout: float = OLLAMA_PROBE_TIMEOUT,
    resolver: ResolverFn | None = None,
) -> tuple[bool, list[str]]:
    """Return (daemon_running, installed model tags) from GET {host}/api/tags."""
    base = (host or os.environ.get("OLLAMA_HOST") or OLLAMA_DEFAULT_HOST).strip().rstrip("/")
    if not base.startswith("http"):
        base = f"http://{base}"
    try:
        with _ollama_client(base, timeout, resolver) as client:
            resp = client.get(f"{base}/api/tags")
            if resp.status_code != 200:
                return False, []
            tags = [str(m.get("name")) for m in (resp.json().get("models") or []) if isinstance(m, dict) and m.get("name")]
            return True, tags
    except Exception:
        return False, []


def _ollama_chat_sync(
    host: str,
    model: str,
    messages: Sequence[Mapping[str, Any]],
    system_prompt: str,
    timeout: float,
    resolver: ResolverFn | None,
) -> str:
    msgs = ([{"role": "system", "content": system_prompt}] if system_prompt else []) + [
        {"role": "user" if m.get("role") == "tool" else str(m.get("role", "user")), "content": str(m.get("content", ""))}
        for m in messages
    ]
    with _ollama_client(host, timeout, resolver) as client:
        resp = client.post(f"{host}/api/chat", json={"model": model, "messages": msgs, "stream": False})
        resp.raise_for_status()
        return str((resp.json().get("message") or {}).get("content", ""))


async def call_ollama(
    messages: Sequence[Mapping[str, Any]],
    *,
    model: str | None = None,
    host: str | None = None,
    system_prompt: str = "",
    timeout: float = 120.0,
    resolver: ResolverFn | None = None,
) -> str:
    """Chat via Ollama `/api/chat` when the daemon is up, else fall back to `ollama run`."""
    base = (host or os.environ.get("OLLAMA_HOST") or OLLAMA_DEFAULT_HOST).strip().rstrip("/")
    if not base.startswith("http"):
        base = f"http://{base}"
    running, tags = await asyncio.to_thread(probe_ollama_daemon, base, resolver=resolver)
    chosen = model or os.environ.get("TOOLLENS_OLLAMA_MODEL") or (tags[0] if tags else "llama3.2")
    if running:
        return await asyncio.to_thread(_ollama_chat_sync, base, chosen, messages, system_prompt, timeout, resolver)
    lines = [f"[SYSTEM]\n{system_prompt}"] if system_prompt else []
    lines += [f"[{str(m.get('role', 'user')).upper()}]\n{m.get('content', '')}" for m in messages]
    return await run_cli_provider("ollama", "\n\n".join(lines), extra_args=["run", chosen], timeout=min(timeout, 90.0))


def discover_all_providers(
    env: Mapping[str, str] | None = None,
    settings: Any = None,
    *,
    probe_daemon: bool = True,
) -> list[ProviderInfo]:
    """Detect local CLIs, the Ollama daemon (with models), and API providers (env + saved settings)."""
    active_env = env if env is not None else os.environ
    saved_provider = _setting(settings, "ai_provider")
    saved_key = _setting(settings, "ai_api_key")
    saved_url = _setting(settings, "ai_base_url")
    saved_model = _setting(settings, "ai_model")
    out: list[ProviderInfo] = []

    for cli in LOCAL_CLI_NAMES:
        try:
            path = find_cli_binary(cli, active_env)
        except OSError:
            path = None
        if cli == "ollama":
            running, tags = probe_ollama_daemon(saved_url if saved_provider == "ollama" and saved_url else None) if probe_daemon else (False, [])
            out.append(
                ProviderInfo(
                    name="ollama", kind="cli", available=bool(path) or running, target=path or OLLAMA_DEFAULT_HOST,
                    model=saved_model if saved_provider == "ollama" and saved_model else (tags[0] if tags else active_env.get("TOOLLENS_OLLAMA_MODEL", "llama3.2")),
                    details="daemon running" if running else ("installed, daemon stopped" if path else "not found"),
                    category="ollama", label=_CLI_LABELS["ollama"], binary_path=path or "", daemon_running=running, models=tags,
                )
            )
            continue
        out.append(
            ProviderInfo(
                name=cli, kind="cli", available=bool(path), target=path or cli,
                details="local CLI" if path else "not found on PATH",
                category="cli", label=_CLI_LABELS[cli], binary_path=path or "",
            )
        )

    def _api(name: str, env_ok: bool, target: str, model: str, saved_ok: bool) -> None:
        out.append(
            ProviderInfo(
                name=name, kind="http", available=env_ok or saved_ok, target=target,
                model=saved_model if saved_ok and saved_model else model,
                details="API key configured" if (env_ok or saved_ok) else "no API key configured",
                category="api", label=_API_LABELS[name],
                models=list(CURATED_MODELS.get(name, ())),
            )
        )

    gem_model = active_env.get("TOOLLENS_GEMINI_MODEL", DEFAULT_MODELS["gemini_api"])
    custom_env_url = (active_env.get("TOOLLENS_CUSTOM_OPENAI_URL") or active_env.get("OPENAI_BASE_URL") or "").strip()
    _api("openai", bool((active_env.get("OPENAI_API_KEY") or "").strip()), "https://api.openai.com/v1/chat/completions",
         active_env.get("TOOLLENS_OPENAI_MODEL", DEFAULT_MODELS["openai"]), saved_provider == "openai" and bool(saved_key))
    _api("anthropic", bool((active_env.get("ANTHROPIC_API_KEY") or "").strip()), "https://api.anthropic.com/v1/messages",
         active_env.get("TOOLLENS_ANTHROPIC_MODEL", DEFAULT_MODELS["anthropic"]), saved_provider == "anthropic" and bool(saved_key))
    _api("gemini_api", bool((active_env.get("GEMINI_API_KEY") or active_env.get("GOOGLE_API_KEY") or "").strip()),
         f"https://generativelanguage.googleapis.com/v1beta/models/{gem_model}:generateContent", gem_model,
         saved_provider == "gemini_api" and bool(saved_key))
    _api("groq", bool((active_env.get("GROQ_API_KEY") or "").strip()), "https://api.groq.com/openai/v1/chat/completions",
         active_env.get("TOOLLENS_GROQ_MODEL", DEFAULT_MODELS["groq"]), saved_provider == "groq" and bool(saved_key))
    custom_saved = saved_provider == "custom_openai" and bool(saved_url)
    _api("custom_openai", bool(custom_env_url), (saved_url if custom_saved else custom_env_url),
         active_env.get("TOOLLENS_CUSTOM_MODEL", DEFAULT_MODELS["custom_openai"]), custom_saved)
    return out


async def check_provider(
    provider: str,
    *,
    model: str | None = None,
    base_url: str | None = None,
    api_key: str | None = None,
    settings: Any = None,
    resolver: ResolverFn | None = None,
    transport: httpx.BaseTransport | None = None,
) -> dict[str, Any]:
    """Probe a provider's reachability and return {ok, provider, latency_ms, message, models}."""
    started = time.perf_counter()

    def _done(ok: bool, message: str, models: list[str] | None = None) -> dict[str, Any]:
        return {"ok": ok, "provider": provider, "latency_ms": round((time.perf_counter() - started) * 1000.0, 2),
                "message": message, "models": models or []}

    if provider == "ollama":
        running, tags = await asyncio.to_thread(probe_ollama_daemon, base_url or None, resolver=resolver)
        if running:
            return _done(True, f"Ollama daemon running with {len(tags)} model(s).", tags)
        path = find_cli_binary("ollama")
        return _done(False, "Ollama installed but daemon is stopped." if path else "Ollama is not installed or running.", [])

    if provider in LOCAL_CLI_NAMES:
        path = find_cli_binary(provider)
        if not path:
            return _done(False, f"{provider} CLI not found on PATH or common install dirs.")
        try:
            proc = await asyncio.create_subprocess_exec(
                path, "--version", stdin=asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                env={**os.environ, "PATH": get_effective_path()},
                **no_window_kwargs(),
            )
            out_b, _ = await asyncio.wait_for(proc.communicate(), timeout=6.0)
            ver = out_b.decode("utf-8", errors="replace").strip().splitlines()
            return _done(True, ver[0][:120] if ver else f"{provider} found at {path}")
        except Exception:
            return _done(True, f"{provider} found at {path}")

    if provider in _API_LABELS:
        env_key_map = {
            "openai": os.environ.get("OPENAI_API_KEY", ""),
            "anthropic": os.environ.get("ANTHROPIC_API_KEY", ""),
            "gemini_api": os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or "",
            "groq": os.environ.get("GROQ_API_KEY", ""),
            "custom_openai": os.environ.get("OPENAI_API_KEY", ""),
        }
        saved_key = _setting(settings, "ai_api_key") if _setting(settings, "ai_provider") == provider else ""
        key = (api_key if api_key is not None else (saved_key or env_key_map.get(provider, ""))).strip()
        url = (
            base_url
            or (_setting(settings, "ai_base_url") if _setting(settings, "ai_provider") == provider else "")
            or (
                os.environ.get("TOOLLENS_CUSTOM_OPENAI_URL") or os.environ.get("OPENAI_BASE_URL") or ""
                if provider == "custom_openai"
                else ""
            )
        ).strip() or None
        if provider == "custom_openai" and not url:
            return _done(False, "Base URL is required.")
        if not key:
            return _done(False, "API key is required.")
        try:
            reply = await call_http_provider(
                provider, [{"role": "user", "content": "Reply with the single word OK."}],
                base_url=url, api_key=key, model=model or None, timeout=20.0, resolver=resolver, transport=transport,
            )
            return _done(True, f"Connected. Reply: {reply.strip()[:60]}")
        except Exception as exc:
            msg = str(exc)
            if key:
                msg = msg.replace(key, "***")
            return _done(False, f"{type(exc).__name__}: {msg[:200]}")

    return _done(False, f"Unknown provider: {provider!r}")


def _normalize_models_url(provider: str, base_url: str | None) -> str:
    raw = (base_url or "").strip().rstrip("/")
    if provider == "groq":
        raw = raw or "https://api.groq.com/openai/v1"
    elif provider == "openai":
        raw = raw or "https://api.openai.com/v1"
    elif provider == "anthropic":
        raw = raw or "https://api.anthropic.com/v1"
    elif provider == "gemini_api":
        raw = raw or "https://generativelanguage.googleapis.com/v1beta"
    if raw.endswith("/chat/completions"):
        raw = raw[: -len("/chat/completions")]
    if raw.endswith("/messages"):
        raw = raw[: -len("/messages")]
    if ":generateContent" in raw:
        raw = raw.split("/models/")[0]
    if raw.endswith("/models"):
        return raw
    if provider == "gemini_api":
        return f"{raw}/models" if raw.endswith(("/v1beta", "/v1")) else f"{raw}/v1beta/models"
    if raw.endswith(("/v1", "/openai/v1")):
        return f"{raw}/models"
    return f"{raw}/v1/models"


def _filter_chat_models(raw_ids: list[str]) -> list[str]:
    cleaned = []
    seen: set[str] = set()
    for mid in raw_ids:
        val = mid.strip()
        if not val or val in seen:
            continue
        if _NON_CHAT_MODEL_RE.search(val):
            continue
        seen.add(val)
        cleaned.append(val)
    return sorted(cleaned)


def _fetch_models_sync(
    provider: str,
    url: str,
    api_key: str,
    *,
    resolver: ResolverFn | None = None,
    transport: httpx.BaseTransport | None = None,
    timeout: float = 12.0,
) -> list[str]:
    from toollens.core.ssrf import safe_fetch

    validated = validate_url(url, resolver=resolver)
    headers: dict[str, str] = {"Accept": "application/json"}
    if provider == "anthropic":
        headers["x-api-key"] = api_key
        headers["anthropic-version"] = "2023-06-01"
    elif provider == "gemini_api":
        headers["x-goog-api-key"] = api_key
    elif api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    with safe_http_client(follow_redirects=False, timeout=timeout, transport=transport) as client:
        resp = safe_fetch(validated, method="GET", client=client, resolver=resolver, headers=headers)
        resp.raise_for_status()
        payload = resp.json()

    if provider == "gemini_api":
        models_raw = payload.get("models") or []
        ids: list[str] = []
        for item in models_raw:
            if not isinstance(item, dict):
                continue
            methods = item.get("supportedGenerationMethods") or []
            if methods and "generateContent" not in methods:
                continue
            name = str(item.get("name") or "").strip()
            if name.startswith("models/"):
                name = name[len("models/") :]
            if name:
                ids.append(name)
        return _filter_chat_models(ids)

    data = payload.get("data") or payload.get("models") or []
    raw_ids = [
        str(item.get("id") or item.get("name") or "")
        for item in data
        if isinstance(item, dict)
    ]
    return _filter_chat_models(raw_ids)


def _parse_agy_models_output(raw: str) -> list[str]:
    models: list[str] = []
    seen: set[str] = set()
    for line in (raw or "").splitlines():
        text = line.strip()
        if not text or text.lower().startswith("fetching"):
            continue
        tok = text.split("\t", 1)[0].split(" ", 1)[0].strip()
        if not tok or not re.match(r"^[a-z0-9][a-z0-9._-]{2,}$", tok, re.IGNORECASE):
            continue
        if tok not in seen:
            seen.add(tok)
            models.append(tok)
    return models


def _fetch_agy_models_sync(agy_bin: str) -> list[str]:
    import subprocess

    cmd_prefix, _ = resolve_safe_cli_exec(agy_bin)
    try:
        res = subprocess.run(
            [*cmd_prefix, "models"],
            capture_output=True,
            text=True,
            timeout=6,
            check=False,
            env={**os.environ, "PATH": get_effective_path()},
            **no_window_kwargs(),
        )
        combined = f"{res.stdout or ''}\n{res.stderr or ''}"
        return _parse_agy_models_output(combined)
    except Exception:
        return []


async def _list_agy_models_cached(agy_bin: str) -> list[str]:
    global _AGY_MODELS_CACHE
    now = time.monotonic()
    if _AGY_MODELS_CACHE is not None and (now - _AGY_MODELS_CACHE[0]) < _AGY_MODELS_TTL_S:
        return list(_AGY_MODELS_CACHE[1])
    found = await asyncio.to_thread(_fetch_agy_models_sync, agy_bin)
    if found:
        _AGY_MODELS_CACHE = (now, list(found))
    return found


async def list_provider_models(
    provider: str,
    *,
    base_url: str | None = None,
    api_key: str | None = None,
    settings: Any = None,
    resolver: ResolverFn | None = None,
    transport: httpx.BaseTransport | None = None,
) -> dict[str, Any]:
    """Fetch live model IDs from provider's `/models` endpoint with curated fallback."""
    prov = (provider or "").strip().lower()
    curated = list(CURATED_MODELS.get(prov, ()))
    default_model = DEFAULT_MODELS.get(prov, "")

    if prov == "ollama":
        host = (base_url or (_setting(settings, "ai_base_url") if _setting(settings, "ai_provider") == "ollama" else "") or None)
        running, tags = await asyncio.to_thread(probe_ollama_daemon, host, resolver=resolver)
        return {
            "ok": running,
            "provider": prov,
            "models": tags,
            "source": "live" if running else "fallback",
            "default_model": tags[0] if tags else "llama3.2",
            "error": "" if running else "Ollama daemon is not running.",
        }

    if prov in ("agy", "claude", "codex", "gemini"):
        cli_bin = find_cli_binary(prov)
        present = bool(cli_bin)
        if prov == "agy" and cli_bin:
            live_agy = await _list_agy_models_cached(cli_bin)
            models = live_agy or curated
            source = "live" if live_agy else "fallback"
        else:
            models = curated
            source = "cli"
        return {
            "ok": present,
            "provider": prov,
            "models": models,
            "source": source,
            "default_model": FAST_DEFAULT_MODELS.get(prov, "") or (models[0] if models else ""),
            "error": "" if present else f"{prov} CLI not found.",
        }

    if prov not in _API_LABELS:
        return {
            "ok": False,
            "provider": prov,
            "models": [],
            "source": "fallback",
            "default_model": "",
            "error": f"Unknown provider: {prov!r}",
        }

    env_key_map = {
        "openai": os.environ.get("OPENAI_API_KEY", ""),
        "anthropic": os.environ.get("ANTHROPIC_API_KEY", ""),
        "gemini_api": os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or "",
        "groq": os.environ.get("GROQ_API_KEY", ""),
        "custom_openai": os.environ.get("OPENAI_API_KEY", ""),
    }
    saved_key = _setting(settings, "ai_api_key") if _setting(settings, "ai_provider") == prov else ""
    key = (api_key if api_key is not None and api_key.strip() else (saved_key or env_key_map.get(prov, ""))).strip()
    saved_url = _setting(settings, "ai_base_url") if _setting(settings, "ai_provider") == prov else ""
    eff_base = (
        base_url
        or saved_url
        or (os.environ.get("TOOLLENS_CUSTOM_OPENAI_URL") or os.environ.get("OPENAI_BASE_URL") or "" if prov == "custom_openai" else "")
    ).strip()

    if prov == "custom_openai" and not eff_base:
        return {
            "ok": False,
            "provider": prov,
            "models": curated,
            "source": "fallback",
            "default_model": default_model,
            "error": "Base URL is required.",
        }
    if not key:
        return {
            "ok": False,
            "provider": prov,
            "models": curated,
            "source": "fallback",
            "default_model": default_model,
            "error": "API key required to fetch live models; showing recommended list.",
        }

    models_url = _normalize_models_url(prov, eff_base or None)
    try:
        live = await asyncio.to_thread(
            _fetch_models_sync,
            prov,
            models_url,
            key,
            resolver=resolver,
            transport=transport,
        )
        merged = live or curated
        chosen_default = default_model if (default_model and default_model in merged) else (merged[0] if merged else "")
        return {
            "ok": True,
            "provider": prov,
            "models": merged,
            "source": "live" if live else "fallback",
            "default_model": chosen_default,
            "error": "",
        }
    except Exception as exc:
        msg = str(exc)
        if key:
            msg = msg.replace(key, "***")
        return {
            "ok": False,
            "provider": prov,
            "models": curated,
            "source": "fallback",
            "default_model": default_model,
            "error": f"{type(exc).__name__}: {msg[:180]}",
        }
