"""Tests for Live Guard absolute path resolution, repair, Groq, live /models, notifications, and Copilot tools."""

from __future__ import annotations

import ipaddress
import json
import socket
import sys
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import httpx
import pytest

from toollens.ai.assistant import AiAssistant
from toollens.ai.discovery import (
    DEFAULT_MODELS,
    check_provider,
    discover_all_providers,
    list_provider_models,
)
from toollens.ai.providers import call_http_provider
from toollens.proxy._config_io import (
    ClientConfigTarget,
    is_toollens_mcp_self,
    needs_wrapper_repair,
    resolve_toollens_command,
)
from toollens.proxy.client_config import wrap_client_config
from toollens.proxy.guardrails import ProxyGuardrails
from toollens.proxy.mcp_install import compute_guard_telemetry
from toollens.proxy.notify import _WIN_TOAST_SCRIPT
from toollens.proxy.pins import PinStore
from toollens.core.models import ProxyEvent
from toollens.web.state import WebSettings, WebSettingsPatch, load_web_settings, save_web_settings


def _public_resolver(_host: str, port: int | None) -> list[Any]:
    return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", port or 443))]


def test_resolve_toollens_command_returns_absolute_path_never_relative(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    fake_name = "toollens.exe" if sys.platform == "win32" else "toollens"
    rel_hit = r".\toollens.EXE" if sys.platform == "win32" else "./toollens"
    fake_exe = tmp_path / fake_name
    fake_exe.write_bytes(b"stub")
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path / "no_local"))
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr("shutil.which", lambda _name: rel_hit)
    resolved = resolve_toollens_command()
    assert not resolved.startswith(".")
    assert Path(resolved).is_absolute()
    assert Path(resolved) == fake_exe.resolve()


def test_needs_wrapper_repair_and_wrap_client_config_upgrades_relative_path(tmp_path: Path) -> None:
    assert needs_wrapper_repair(r".\toollens.EXE", ["proxy", "--server-name", "x", "--", "node", "s.js"]) is True
    assert needs_wrapper_repair(str(tmp_path / "missing" / "toollens.exe"), ["proxy", "--", "node"]) is True

    real_bin = tmp_path / "toollens.exe"
    real_bin.write_bytes(b"stub")
    assert needs_wrapper_repair(str(real_bin), ["proxy", "--server-name", "x", "--", "node", "s.js"]) is False

    cfg_path = tmp_path / "mcp_config.json"
    cfg_path.write_text(
        json.dumps(
            {
                "mcpServers": {
                    "broken": {
                        "command": r".\toollens.EXE",
                        "args": ["proxy", "--server-name", "antigravity:broken", "--policy", "auto", "--", "npx", "-y", "srv"],
                    },
                    "remote": {"url": "https://example.com/mcp"},
                }
            }
        ),
        encoding="utf-8",
    )
    target = ClientConfigTarget("antigravity", cfg_path, "json", "mcpServers")
    res = wrap_client_config(target, policy="enforce", apply=True, toollens_bin=str(real_bin))
    assert res.applied is True
    assert res.wrapped_servers == ["broken"]
    updated = json.loads(cfg_path.read_text(encoding="utf-8"))
    assert updated["mcpServers"]["broken"]["command"] == str(real_bin)
    assert updated["mcpServers"]["broken"]["args"][0] == "proxy"


def test_matched_tools_list_emits_allow_event(tmp_path: Path) -> None:
    guard = ProxyGuardrails(
        server_name="real-srv",
        policy="enforce",
        pin_store=PinStore(tmp_path / "pins.json"),
        db_path=tmp_path / "toollens.db",
        notify_on_block=False,
    )
    req = {"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}}
    resp = {"jsonrpc": "2.0", "id": 1, "result": {"tools": [{"name": "ping", "description": "Ping"}]}}

    guard.inspect_client_payload(req)
    out1 = guard.inspect_server_payload(resp)
    assert any(e.action == "pin_tofu" for e in out1.events)

    req2 = {"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}}
    resp2 = {"jsonrpc": "2.0", "id": 2, "result": {"tools": [{"name": "ping", "description": "Ping"}]}}
    guard.inspect_client_payload(req2)
    out2 = guard.inspect_server_payload(resp2)
    assert any(e.action == "allow" and e.method == "tools/list" for e in out2.events)


def test_self_mcp_repaired_without_self_wrapping_and_pin_tofu_telemetry(tmp_path: Path) -> None:
    real_bin = tmp_path / "toollens.exe"
    real_bin.write_bytes(b"stub")
    assert is_toollens_mcp_self(r".\toollens.EXE", ["mcp"]) is True
    assert needs_wrapper_repair(r".\toollens.EXE", ["mcp"]) is True
    assert is_toollens_mcp_self(str(real_bin), ["proxy", "--", "node"]) is False

    cfg_path = tmp_path / "mcp_config.json"
    cfg_path.write_text(
        json.dumps(
            {
                "mcpServers": {
                    "toollens": {"command": r".\toollens.EXE", "args": ["mcp"]},
                    "blender": {
                        "command": r".\toollens.EXE",
                        "args": ["proxy", "--server-name", "antigravity:blender", "--policy", "enforce", "--", "uvx", "mcp-for-blender"],
                    },
                }
            }
        ),
        encoding="utf-8",
    )
    target = ClientConfigTarget("antigravity", cfg_path, "json", "mcpServers")
    res = wrap_client_config(target, policy="enforce", apply=True, toollens_bin=str(real_bin))
    assert res.applied is True
    assert set(res.wrapped_servers) == {"toollens", "blender"}
    updated = json.loads(cfg_path.read_text(encoding="utf-8"))
    assert updated["mcpServers"]["toollens"] == {"command": str(real_bin), "args": ["mcp"]}
    assert updated["mcpServers"]["blender"]["command"] == str(real_bin)

    ev = ProxyEvent(server_name="antigravity:blender", method="tools/list", action="pin_tofu", reason="pinned")
    tel = compute_guard_telemetry([ev], window="24h")
    assert tel["real_allowed"] == 1
    assert tel["real_total"] == 1
    assert sum(b["allowed"] for b in tel["buckets"]) == 1
    assert tel["active_servers"][0]["server_name"] == "antigravity:blender"
    assert tel["active_servers"][0]["allowed"] == 1


def test_notify_script_has_registered_aumid_and_audio_xml() -> None:
    assert "dev.toollens.desktop" in _WIN_TOAST_SCRIPT
    assert "TOOLLENS_TOAST_SOUND" in _WIN_TOAST_SCRIPT
    assert "TOOLLENS_TOAST_SILENT" in _WIN_TOAST_SCRIPT
    assert "silent" in _WIN_TOAST_SCRIPT


def test_web_settings_notification_sound_persists(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("TOOLLENS_HOME", str(tmp_path))
    assert WebSettings().notification_sound is True
    saved = save_web_settings(WebSettingsPatch(notification_sound=False))
    assert saved.notification_sound is False
    assert load_web_settings().notification_sound is False


async def test_groq_discovery_defaults_and_live_model_listing() -> None:
    # Ensure no deprecated defaults remain
    assert "gpt-4o-mini" not in DEFAULT_MODELS.values()
    assert "claude-3-5-sonnet-latest" not in DEFAULT_MODELS.values()
    assert DEFAULT_MODELS["groq"] == "openai/gpt-oss-120b"

    provs = {p.name: p for p in discover_all_providers(env={"GROQ_API_KEY": "gsk_test123"}, probe_daemon=False)}
    assert "groq" in provs
    assert provs["groq"].available is True
    assert "openai/gpt-oss-120b" in provs["groq"].models

    # Groq HTTP invocation
    def _chat_handler(request: httpx.Request) -> httpx.Response:
        assert str(request.url) == "https://api.groq.com/openai/v1/chat/completions"
        assert request.headers["authorization"] == "Bearer gsk_test123"
        return httpx.Response(200, json={"choices": [{"message": {"content": "OK"}}]})

    reply = await call_http_provider(
        "groq",
        [{"role": "user", "content": "Reply OK"}],
        api_key="gsk_test123",
        resolver=_public_resolver,
        transport=httpx.MockTransport(_chat_handler),
    )
    assert reply == "OK"

    ok = await check_provider(
        "groq",
        api_key="gsk_test123",
        resolver=_public_resolver,
        transport=httpx.MockTransport(_chat_handler),
    )
    assert ok["ok"] is True

    # Live /models listing for OpenAI / Groq / Anthropic / Gemini
    def _openai_models(req: httpx.Request) -> httpx.Response:
        assert str(req.url).endswith("/models")
        return httpx.Response(
            200,
            json={"data": [{"id": "openai/gpt-oss-120b"}, {"id": "whisper-large-v3"}, {"id": "qwen/qwen3.8-27b"}]},
        )

    groq_models = await list_provider_models(
        "groq", api_key="gsk_test123", resolver=_public_resolver, transport=httpx.MockTransport(_openai_models)
    )
    assert groq_models["ok"] is True and groq_models["source"] == "live"
    assert groq_models["models"] == ["openai/gpt-oss-120b", "qwen/qwen3.8-27b"]

    def _gemini_models(req: httpx.Request) -> httpx.Response:
        assert req.headers["x-goog-api-key"] == "AIza-test"
        return httpx.Response(
            200,
            json={
                "models": [
                    {"name": "models/gemini-4-hydrogen", "supportedGenerationMethods": ["generateContent"]},
                    {"name": "models/text-embedding-004", "supportedGenerationMethods": ["embedContent"]},
                ]
            },
        )

    gem_models = await list_provider_models(
        "gemini_api", api_key="AIza-test", resolver=_public_resolver, transport=httpx.MockTransport(_gemini_models)
    )
    assert gem_models["ok"] is True and gem_models["models"] == ["gemini-4-hydrogen"]

    # Missing key returns curated fallback
    fallback = await list_provider_models("openai", api_key="")
    assert fallback["ok"] is False and fallback["source"] == "fallback" and DEFAULT_MODELS["openai"] in fallback["models"]


async def test_extended_copilot_tools_and_sensitive_file_block(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("TOOLLENS_HOME", str(tmp_path))
    safe_file = tmp_path / "sample.py"
    safe_file.write_text("line1\nline2\nline3\n", encoding="utf-8")
    secret_file = tmp_path / ".env"
    secret_file.write_text("SECRET=should-not-leak\n", encoding="utf-8")

    assistant = AiAssistant(
        policy="balanced",
        lang="tr",
        settings=SimpleNamespace(ai_provider="", ai_api_key="", ai_model="", ai_base_url=""),
    )

    guard_out = await assistant._execute_tool("get_guard_status", {})
    assert "policy" in guard_out and "wrappable_servers_count" in guard_out

    pins_out = await assistant._execute_tool("list_pins", {})
    assert "pins" in pins_out

    events_out = await assistant._execute_tool("get_proxy_events", {"limit": 5})
    assert "events" in events_out

    bench_out = await assistant._execute_tool("get_benchmark_summary", {})
    assert "status" in bench_out

    snippet = await assistant._execute_tool("inspect_file_snippet", {"path": str(safe_file), "start_line": 1, "end_line": 2})
    assert "1: line1" in snippet["snippet"] and "2: line2" in snippet["snippet"]

    blocked = await assistant._execute_tool("inspect_file_snippet", {"path": str(secret_file)})
    assert "error" in blocked and "should-not-leak" not in json.dumps(blocked)

    # set_guard_policy is mutating -> requires approval in balanced mode
    assert assistant._requires_approval_or_block("set_guard_policy", {"policy": "strict"}) is not None
    assert assistant._requires_approval_or_block("wrap_all_clients", {}) is not None
