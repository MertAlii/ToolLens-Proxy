"""Comprehensive tests for Phase 4 AI Security Assistant, providers, StreamTagParser, and CLI."""

from __future__ import annotations

import json
import socket
import sys
from pathlib import Path
from typing import Any

import httpx
import pytest
from typer.testing import CliRunner

from toollens.ai.assistant import AiAssistant
from toollens.ai.providers import (
    StreamTagParser,
    call_http_provider,
    discover_providers,
    merge_consecutive_tool_messages,
    run_cli_provider,
)
from toollens.cli import app
from toollens.core.ssrf import SSRFError
from toollens.proxy.pins import PinStore


def _public_resolver(host: str, port: int | None) -> list[tuple]:
    return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", port or 443))]


def test_stream_tag_parser_turkish_i_and_fenced_code_blocks() -> None:
    parser = StreamTagParser()
    payload = (
        "İyi günler! \u0130stanbul raporu:\n"
        "<THOUGHT>İçerik \u0130nceleniyor...</thought>\n"
        "```xml\n"
        "<thought>DO NOT PARSE INSIDE FENCE</thought>\n"
        '<tool_call>{"name":"wrap_client","arguments":{"client":"claude"}}</tool_call>\n'
        "```\n"
        '<TOOL_CALL>{"name":"scan_target","arguments":{"target":"./srv"}}</Tool_Call>'
        "Bitti \u0130şlem."
    )
    events = []
    # Stream in small 5-char chunks to exercise boundary splitting across tags and fences
    for i in range(0, len(payload), 5):
        events.extend(parser.feed(payload[i : i + 5]))
    events.extend(parser.flush())

    thoughts = [e.text for e in events if e.kind == "thought"]
    tool_calls = [e for e in events if e.kind == "tool_call"]
    plain_text = "".join(e.text for e in events if e.kind == "text")

    assert "".join(thoughts) == "İçerik \u0130nceleniyor..."
    assert len(tool_calls) == 1
    assert tool_calls[0].tool_name == "scan_target"
    assert tool_calls[0].arguments == {"target": "./srv"}
    assert "DO NOT PARSE INSIDE FENCE" in plain_text
    assert "wrap_client" in plain_text
    assert "İyi günler! \u0130stanbul raporu:" in plain_text
    assert "Bitti \u0130şlem." in plain_text


def test_merge_consecutive_tool_messages_and_provider_discovery(monkeypatch: pytest.MonkeyPatch) -> None:
    raw = [
        {"role": "user", "content": "scan ./app"},
        {"role": "assistant", "content": "running tools"},
        {"role": "tool", "name": "scan_target", "content": '{"verdict":"safe"}'},
        {"role": "tool", "name": "list_local_mcps", "content": '{"clients":["claude"]}'},
        {"role": "assistant", "content": "all clear"},
    ]
    merged = merge_consecutive_tool_messages(raw)
    assert [m["role"] for m in merged] == ["user", "assistant", "user", "assistant"]
    assert "[tool_result:scan_target]" in merged[2]["content"]
    assert "[tool_result:list_local_mcps]" in merged[2]["content"]

    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-fake")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-ant-test-fake")
    monkeypatch.setenv("GEMINI_API_KEY", "gem-test-fake")
    monkeypatch.setenv("TOOLLENS_CUSTOM_OPENAI_URL", "https://llm.example.org/v1")

    providers = {p.name: p for p in discover_providers()}
    assert {"agy", "codex", "claude", "gemini", "ollama"} <= set(providers)
    assert providers["openai"].available is True
    assert providers["anthropic"].available is True
    assert providers["gemini_api"].available is True
    assert providers["custom_openai"].available is True


async def test_cli_stdin_runner_and_http_ssrf_guard(tmp_path: Path) -> None:
    # BatBadBut-safe stdin runner test with noisy stderr and Turkish UTF-8
    echo_script = tmp_path / "cli_echo.py"
    echo_script.write_text(
        """import os, sys
sys.stderr.write("warning: noisy stderr\\n")
sys.stderr.flush()
data = sys.stdin.read()
assert os.environ.get("PYTHONUTF8") == "1"
sys.stdout.write("ECHO:" + data)
sys.stdout.flush()
""",
        encoding="utf-8",
    )
    prompt_with_meta = "İncele & calc $(whoami) | rm -rf /"
    out = await run_cli_provider(
        "agy",
        prompt_with_meta,
        executable=sys.executable,
        extra_args=[str(echo_script)],
    )
    assert out == f"ECHO:{prompt_with_meta}"

    # SSRF rejection for custom_openai pointing to loopback / metadata IPs
    for bad_url in (
        "http://127.0.0.1:11434/v1/chat/completions",
        "http://169.254.169.254/latest/meta-data/",
        "file:///etc/passwd",
    ):
        with pytest.raises(SSRFError):
            await call_http_provider(
                "custom_openai",
                [{"role": "user", "content": "hi"}],
                base_url=bad_url,
                resolver=_public_resolver,
            )

    # Anthropic HTTP mock verifies consecutive tool turns merged to user turn
    captured_bodies: list[dict[str, Any]] = []

    def anth_handler(request: httpx.Request) -> httpx.Response:
        captured_bodies.append(json.loads(request.content.decode("utf-8")))
        return httpx.Response(200, json={"content": [{"type": "text", "text": "ok"}]})

    reply = await call_http_provider(
        "anthropic",
        [
            {"role": "user", "content": "check"},
            {"role": "assistant", "content": "calling"},
            {"role": "tool", "name": "t1", "content": "r1"},
            {"role": "tool", "name": "t2", "content": "r2"},
        ],
        api_key="test-key",
        resolver=_public_resolver,
        transport=httpx.MockTransport(anth_handler),
    )
    assert reply == "ok"
    assert [m["role"] for m in captured_bodies[0]["messages"]] == ["user", "assistant", "user"]


async def test_assistant_policy_gates_balanced_vs_read_only(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("TOOLLENS_HOME", str(tmp_path / ".toollens"))
    pins = PinStore()
    pins.pin_contract("demo-srv", {"tools": [{"name": "ping", "description": "Ping"}]})
    assert pins.get_pin("demo-srv") is not None

    sample_dir = tmp_path / "srv"
    sample_dir.mkdir()
    (sample_dir / "app.py").write_text("def hello():\n    return 'hi'\n", encoding="utf-8")

    # 1) read_only: allows scan_target, blocks reset_pin
    ro_turns = iter(
        [
            f'<thought>Checking target</thought><tool_call>{{"name":"scan_target","arguments":{{"target":"{sample_dir.as_posix()}"}}}}</tool_call>',
            '<tool_call>{"name":"reset_pin","arguments":{"server_name":"demo-srv"}}</tool_call>',
            "Pin reset was blocked by policy.",
        ]
    )

    async def ro_model(_p: str, _msgs: list[dict[str, Any]], _sys: str) -> str:
        return next(ro_turns)

    ro_assistant = AiAssistant(policy="read_only", provider_fn=ro_model)
    ro_res = await ro_assistant.ask("Scan and reset pin")
    assert ro_res.thoughts == ["Checking target"]
    assert ro_res.tool_records[0].status == "executed"
    assert ro_res.tool_records[1].status == "denied_read_only"
    assert pins.get_pin("demo-srv") is not None  # untouched

    # 2) balanced: pauses on mutating tool until approved
    bal_turns = iter(
        [
            '<tool_call>{"name":"reset_pin","arguments":{"server_name":"demo-srv"}}</tool_call>',
            "Pin removed after approval.",
        ]
    )

    async def bal_model(_p: str, _msgs: list[dict[str, Any]], _sys: str) -> str:
        return next(bal_turns)

    bal_assistant = AiAssistant(policy="balanced", provider_fn=bal_model)
    paused = await bal_assistant.ask("Remove demo-srv pin")
    assert paused.pending_approval is not None
    assert paused.pending_approval.tool_name == "reset_pin"
    assert pins.get_pin("demo-srv") is not None

    resumed = await bal_assistant.resolve_approval(paused.pending_approval, approved=True)
    assert "Pin removed" in resumed.reply_text
    assert pins.get_pin("demo-srv") is None


async def test_assistant_search_docs_normal_and_ssrf_blocked(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from toollens.analyzers.web_research import WebResearchResult

    async def _fake_research(url: str, **_kwargs: Any) -> WebResearchResult:
        if "169.254.169.254" in url:
            raise SSRFError("Blocked metadata IP")
        return WebResearchResult(
            target=url,
            source_url=url,
            title="Demo MCP",
            summary="Reads project notes safely.",
            trusted=False,
            status_code=200,
        )

    monkeypatch.setattr("toollens.ai.assistant.research_target_docs", _fake_research)
    local_secret = (tmp_path / ".env").as_posix()

    turns = iter(
        [
            '<tool_call>{"name":"search_docs","arguments":{"target_url":"https://docs.example.org/mcp"}}</tool_call>',
            f'<tool_call>{{"name":"search_docs","arguments":{{"target_url":"{local_secret}"}}}}</tool_call>',
            '<tool_call>{"name":"search_docs","arguments":{"target_url":"http://169.254.169.254/latest/meta-data/"}}</tool_call>',
            "Summary complete; local file and metadata URL blocked.",
        ]
    )

    async def doc_model(_p: str, _msgs: list[dict[str, Any]], _sys: str) -> str:
        return next(turns)

    assistant = AiAssistant(policy="read_only", provider_fn=doc_model)
    res = await assistant.ask("Summarize docs and check metadata URL")
    assert len(res.tool_records) == 3

    ok_rec, local_rec, ssrf_rec = res.tool_records
    assert ok_rec.status == "executed"
    assert ok_rec.output["blocked"] is False
    assert "Reads project notes safely" in ok_rec.output["summary"]

    assert local_rec.output["blocked"] is True
    assert "http://" in local_rec.output["error"]

    assert ssrf_rec.output["blocked"] is True
    assert "error" in ssrf_rec.output


def test_cli_ai_chat_and_bench_commands(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("TOOLLENS_HOME", str(tmp_path / ".toollens"))
    monkeypatch.setattr("shutil.which", lambda _name: None)
    monkeypatch.setattr("toollens.ai.discovery.find_cli_binary", lambda *_a, **_k: None)
    monkeypatch.setattr("toollens.ai.discovery.probe_ollama_daemon", lambda *_a, **_k: (False, []))
    for key in ("OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "TOOLLENS_CUSTOM_OPENAI_URL", "OPENAI_BASE_URL"):
        monkeypatch.delenv(key, raising=False)
    runner = CliRunner()

    for args in (["ai", "--help"], ["chat", "--help"], ["bench", "--help"]):
        r = runner.invoke(app, args)
        assert r.exit_code == 0, r.stdout

    r_ai = runner.invoke(app, ["ai", "What does ToolLens check?", "--json"])
    assert r_ai.exit_code == 0, r_ai.stdout
    payload = json.loads(r_ai.stdout)
    assert "reply" in payload

    # Phase 5 implemented serve & ui commands
    for web_cmd in ("serve", "ui"):
        r_p = runner.invoke(app, [web_cmd, "--help"])
        assert r_p.exit_code == 0


# ---------------------------------------------------------------------------
# v1.1: real CLI / Ollama / Cloud API discovery, settings wiring, and /api/ai/test
# ---------------------------------------------------------------------------


def _run_loopback_ollama(models: list[str]) -> tuple[Any, int]:
    """Start a tiny loopback HTTP server emulating Ollama /api/tags and /api/chat."""
    import threading
    from http.server import BaseHTTPRequestHandler, HTTPServer

    class _Handler(BaseHTTPRequestHandler):
        def log_message(self, *_a: Any) -> None:  # silence
            return

        def _send(self, payload: dict[str, Any]) -> None:
            raw = json.dumps(payload).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def do_GET(self) -> None:
            self._send({"models": [{"name": m} for m in models]})

        def do_POST(self) -> None:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))) or b"{}")
            self._send({"message": {"role": "assistant", "content": f"ollama:{body.get('model')}:{len(body.get('messages', []))}"}})

    server = HTTPServer(("127.0.0.1", 0), _Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, server.server_address[1]


def test_find_cli_binary_common_windows_dirs_and_discovery_categories(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    from types import SimpleNamespace

    from toollens.ai.discovery import find_cli_binary

    npm_dir = tmp_path / "appdata" / "npm"
    npm_dir.mkdir(parents=True)
    (npm_dir / "tlfakecli.cmd").write_text("@echo off\n", encoding="utf-8")
    (npm_dir / "tlfakecli").write_text("#!/bin/sh\n", encoding="utf-8")
    found = find_cli_binary("tlfakecli", {"APPDATA": str(tmp_path / "appdata"), "USERPROFILE": str(tmp_path), "HOME": str(tmp_path)})
    assert found is not None and Path(found).parent == npm_dir
    assert find_cli_binary("tlfakecli-missing", {"APPDATA": str(tmp_path / "appdata"), "HOME": str(tmp_path)}) is None

    monkeypatch.setattr("toollens.ai.discovery.probe_ollama_daemon", lambda *_a, **_k: (True, ["llama3.2:3b", "qwen2.5:7b"]))
    settings = SimpleNamespace(ai_provider="anthropic", ai_api_key="sk-ant-saved", ai_base_url="", ai_model="claude-x")
    provs = {p.name: p for p in discover_providers(env={}, settings=settings)}
    assert provs["ollama"].category == "ollama" and provs["ollama"].daemon_running is True
    assert provs["ollama"].models == ["llama3.2:3b", "qwen2.5:7b"] and provs["ollama"].available is True
    assert provs["anthropic"].category == "api" and provs["anthropic"].available is True and provs["anthropic"].model == "claude-x"
    assert provs["openai"].available is False
    for cli in ("agy", "claude", "codex", "gemini"):
        assert provs[cli].category == "cli" and provs[cli].label

    custom = SimpleNamespace(ai_provider="custom_openai", ai_api_key="", ai_base_url="https://llm.example.org/v1", ai_model="")
    assert {p.name: p for p in discover_providers(env={}, settings=custom)}["custom_openai"].available is True


async def test_ollama_daemon_probe_chat_and_check_provider(monkeypatch: pytest.MonkeyPatch) -> None:
    from toollens.ai.discovery import call_ollama, check_provider, probe_ollama_daemon

    server, port = _run_loopback_ollama(["llama3.2:3b", "mistral:7b"])
    try:
        host = f"http://127.0.0.1:{port}"
        running, tags = probe_ollama_daemon(host)
        assert running is True and tags == ["llama3.2:3b", "mistral:7b"]
        assert probe_ollama_daemon("http://127.0.0.1:1")[0] is False

        reply = await call_ollama([{"role": "user", "content": "hi"}], model="mistral:7b", host=host, system_prompt="sys")
        assert reply == "ollama:mistral:7b:2"

        res = await check_provider("ollama", base_url=host)
        assert res["ok"] is True and res["models"] == ["llama3.2:3b", "mistral:7b"] and res["latency_ms"] >= 0
    finally:
        server.shutdown()

    assert (await check_provider("not-a-provider"))["ok"] is False


async def test_check_provider_api_uses_ssrf_safe_client_and_never_echoes_key() -> None:
    from toollens.ai.discovery import check_provider

    def _ok(request: httpx.Request) -> httpx.Response:
        assert request.headers["authorization"] == "Bearer sk-test-123456"
        return httpx.Response(200, json={"choices": [{"message": {"content": "OK"}}]})

    ok = await check_provider(
        "openai", api_key="sk-test-123456", resolver=_public_resolver, transport=httpx.MockTransport(_ok)
    )
    assert ok["ok"] is True and "OK" in ok["message"]

    def _denied(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(401, json={"error": "bad key sk-test-123456"})

    bad = await check_provider(
        "openai", api_key="sk-test-123456", resolver=_public_resolver, transport=httpx.MockTransport(_denied)
    )
    assert bad["ok"] is False and "sk-test-123456" not in bad["message"]

    ssrf = await check_provider("custom_openai", base_url="http://169.254.169.254/v1", api_key="k")
    assert ssrf["ok"] is False

    # Missing API key returns clean message without sending HTTP requests
    for prov in ("openai", "anthropic", "gemini_api"):
        missing = await check_provider(prov, api_key="")
        assert missing["ok"] is False
        assert missing["message"] == "API key is required."

    missing_custom = await check_provider("custom_openai", base_url="https://llm.example.org/v1", api_key="")
    assert missing_custom["ok"] is False
    assert missing_custom["message"] == "API key is required."


async def test_assistant_passes_saved_settings_key_model_and_base_url(monkeypatch: pytest.MonkeyPatch) -> None:
    from types import SimpleNamespace

    monkeypatch.setattr("toollens.ai.discovery.probe_ollama_daemon", lambda *_a, **_k: (False, []))
    seen: dict[str, Any] = {}

    async def _fake_invoke(provider: str, messages: Any, **kwargs: Any) -> str:
        seen.update(provider=provider, **kwargs)
        return "<thought>t</thought>Merhaba"

    monkeypatch.setattr("toollens.ai.assistant.invoke_provider", _fake_invoke)
    settings = SimpleNamespace(ai_provider="openai", ai_api_key="sk-saved-key", ai_model="gpt-saved", ai_base_url="")
    assistant = AiAssistant(settings=settings)
    assert assistant.provider == "openai"
    res = await assistant.ask("selam")
    assert res.reply_text == "Merhaba"
    assert seen["provider"] == "openai" and seen["api_key"] == "sk-saved-key" and seen["model"] == "gpt-saved"


async def test_cli_invocation_flags_agy_claude_codex_gemini_and_truncation(monkeypatch: pytest.MonkeyPatch) -> None:
    import asyncio
    from toollens.ai.providers import _build_cli_invocation, _truncate_agy_prompt

    # Invocation argv + stdin policy per CLI
    agy_args, agy_stdin = _build_cli_invocation("agy", "Reply OK")
    assert agy_stdin is False
    assert agy_args == ["--disable-slash-commands", "--effort", "low", "--output-format", "text", "-p=Reply OK"]

    long_prompt = "A" * 6000 + "B" * 20000
    truncated = _truncate_agy_prompt(long_prompt)
    assert len(truncated) <= 24000
    assert "[truncated" in truncated

    cl_args, cl_stdin = _build_cli_invocation("claude", "hi")
    assert cl_args == ["-p", "--output-format", "text"] and cl_stdin is True

    cx_args, cx_stdin = _build_cli_invocation("codex", "hi")
    assert cx_args == ["exec", "--skip-git-repo-check", "-"] and cx_stdin is True

    gm_args, gm_stdin = _build_cli_invocation("gemini", "hi")
    assert gm_args == ["-p", "hi"] and gm_stdin is False

    ol_args, ol_stdin = _build_cli_invocation("ollama", "hi", model="qwen2.5")
    assert ol_args == ["run", "qwen2.5"] and ol_stdin is True

    # Verify run_cli_provider passes DEVNULL and agy flags cleanly without hanging on stdin
    captured: dict[str, Any] = {}

    class _FakeProc:
        stdin = None

        class _Out:
            async def read(self) -> bytes:
                return b"OK\n"

        class _Err:
            async def read(self, _n: int = 4096) -> bytes:
                return b""

        stdout = _Out()
        stderr = _Err()

        async def wait(self) -> int:
            return 0

    async def _fake_exec(*cmd: str, **kwargs: Any) -> Any:
        captured["cmd"] = list(cmd)
        captured["stdin"] = kwargs.get("stdin")
        return _FakeProc()

    monkeypatch.setattr(asyncio, "create_subprocess_exec", _fake_exec)
    out = await run_cli_provider("agy", "Reply OK", executable="agy.EXE")
    assert out.strip() == "OK"
    assert captured["cmd"] == ["agy.EXE", "--disable-slash-commands", "--effort", "low", "--output-format", "text", "-p=Reply OK"]
    assert captured["stdin"] == asyncio.subprocess.DEVNULL


async def test_ai_chat_sse_emits_graceful_error_event_on_exception(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from toollens.web.app import create_app

    monkeypatch.setenv("TOOLLENS_HOME", str(tmp_path / ".toollens"))

    async def _boom(self: Any, *_a: Any, **_k: Any) -> Any:
        raise RuntimeError("CLI provider 'agy' timed out after 90s")

    monkeypatch.setattr("toollens.web.routes.ai.AiAssistant.ask", _boom)
    web_app = create_app(static_dir=tmp_path / "no_static")
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=web_app), base_url="http://127.0.0.1:8765") as client:
        resp = await client.post("/api/ai/chat", json={"prompt": "hi", "provider": "agy", "stream": True})
        assert resp.status_code == 200
        assert "event: error" in resp.text
        assert "timed out after 90s" in resp.text
        assert "event: done" in resp.text


def test_cli_no_args_renders_toollens_banner_and_json_stays_clean(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("TOOLLENS_HOME", str(tmp_path / ".toollens"))
    runner = CliRunner()

    r_bare = runner.invoke(app, [])
    assert r_bare.exit_code == 0, r_bare.stdout
    assert "TOOLLENS" in r_bare.stdout
    assert "toollens app" in r_bare.stdout
    assert "Local-First MCP Security Scanner" in r_bare.stdout

    r_app_help = runner.invoke(app, ["app", "--help"])
    assert r_app_help.exit_code == 0, r_app_help.stdout

    r_ver = runner.invoke(app, ["--version"])
    assert r_ver.exit_code == 0
    assert "Local-First MCP Security Scanner" not in r_ver.stdout

    r_doc_json = runner.invoke(app, ["doctor", "--json"])
    assert r_doc_json.exit_code == 0, r_doc_json.stdout
    assert json.loads(r_doc_json.stdout)["status"] == "ok"


def test_cli_banner_cp1254_non_utf_console_safe() -> None:
    import io
    from rich.console import Console
    from toollens.cli_banner import render_banner

    raw = io.BytesIO()
    cp1254_stream = io.TextIOWrapper(raw, encoding="cp1254", errors="strict")
    console = Console(file=cp1254_stream, force_terminal=False, color_system=None)
    render_banner(console)
    cp1254_stream.flush()
    rendered = raw.getvalue().decode("cp1254")
    assert "TOOLLENS" in rendered
    assert "toollens app" in rendered
    assert "Local-First MCP Security Scanner" in rendered


async def test_copilot_generative_prompt_compact_get_report_and_tool_summary(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from toollens.ai.assistant import _build_system_prompt
    from toollens.ai.copilot_prompt import EMBEDDED_COPILOT_SYSTEM_PROMPT, load_prompt_from_doc
    from toollens.core.models import EvidenceTier, Finding, ScanReport, Severity, Verdict
    from toollens.core.store import ToolLensStore
    from toollens.web.app import create_app

    monkeypatch.setenv("TOOLLENS_HOME", str(tmp_path / ".toollens"))

    # 1) Embedded prompt stays in sync with docs/copilot-generative-ui-prompt.md and interpolates cleanly
    doc_prompt = load_prompt_from_doc()
    assert doc_prompt is not None
    assert doc_prompt == EMBEDDED_COPILOT_SYSTEM_PROMPT
    assert "EMBEDDED DESKTOP ENVIRONMENT" in doc_prompt
    assert "@keyframes" in doc_prompt
    assert "execute_blender_code" in doc_prompt
    assert "pragmatic senior security engineer" in doc_prompt
    sys_tr = _build_system_prompt("tr", "balanced")
    assert "{lang}" not in sys_tr and "{policy}" not in sys_tr
    assert "Language: tr." in sys_tr
    assert "Action policy: balanced." in sys_tr
    assert "```toollens-widget" in sys_tr
    assert "--critical-bg" in sys_tr

    # 2) Save a bulky 40-finding report -> get_report must return compact <6KB sorted top_findings
    findings = [
        Finding(
            rule_id=f"MCP04-LOW-{i}",
            owasp_mcp="MCP04",
            title=f"Low finding {i}",
            severity=Severity.LOW,
            evidence_tier=EvidenceTier.AST,
            location=f"mod_{i}.py",
            line=i + 1,
            evidence="x" * 400,
            remediation="Pin dependency " + ("y" * 300),
        )
        for i in range(38)
    ] + [
        Finding(
            rule_id="MCP05-CMD-EXEC",
            owasp_mcp="MCP05",
            title="Shell injection",
            severity=Severity.CRITICAL,
            evidence_tier=EvidenceTier.AST,
            location="server.py",
            line=12,
            evidence="os.system(cmd)",
            remediation="Use subprocess without shell=True",
        )
    ]
    report = ScanReport(
        scan_id="bulky-scan-1",
        target="https://github.com/example/mcp",
        target_type="github",
        score=92.0,
        verdict=Verdict.CRITICAL_RISK,
        files_scanned=40,
        tools_inspected=5,
        findings=findings,
    )
    with ToolLensStore() as store:
        store.save_scan(report)

    assistant = AiAssistant(provider="mock", lang="tr", policy="balanced")
    compact = await assistant._execute_tool("get_report", {"scan_id": "bulky-scan-1"})
    assert compact["scan_id"] == "bulky-scan-1"
    assert compact["total_findings"] == 39
    assert compact["severity_counts"]["critical"] == 1
    assert compact["owasp_counts"]["MCP05"] == 1
    assert len(compact["top_findings"]) == 15
    assert compact["top_findings"][0]["rule_id"] == "MCP05-CMD-EXEC"
    assert len(json.dumps(compact)) < 8000

    # 3) SSE and JSON /api/ai/chat responses emit human tool summary (no [object Object])
    calls = {"n": 0}

    async def _fake_ask(self: Any, *_a: Any, **_k: Any) -> Any:
        from toollens.ai.assistant import AssistantTurnResult, ToolExecutionRecord

        calls["n"] += 1
        return AssistantTurnResult(
            provider_used="agy",
            thoughts=["Checking report..."],
            reply_text="Kritik risk tespit edildi.\n\n```toollens-widget title=\"Risk\"\n<div class=\"tlw\">92</div>\n```",
            tool_records=[
                ToolExecutionRecord(
                    tool_name="get_report",
                    arguments={"scan_id": "bulky-scan-1"},
                    status="executed",
                    output=compact,
                )
            ],
        )

    monkeypatch.setattr("toollens.web.routes.ai.AiAssistant.ask", _fake_ask)
    web_app = create_app(static_dir=tmp_path / "no_static")
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=web_app), base_url="http://127.0.0.1:8765") as client:
        r_sse = await client.post("/api/ai/chat", json={"prompt": "ozetle", "stream": True})
        assert r_sse.status_code == 200
        assert "event: tool_result" in r_sse.text
        assert "critical_risk · score 92.0 · 39 findings" in r_sse.text

        r_json = await client.post("/api/ai/chat", json={"prompt": "ozetle", "stream": False})
        assert r_json.status_code == 200
        data = r_json.json()
        assert data["tool_records"][0]["summary"] == "critical_risk · score 92.0 · 39 findings"





async def test_v3_batbadbut_cmd_stdin_and_provider_url_openai_tool_fixes(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import asyncio
    from toollens.ai.discovery import (
        format_openai_messages,
        normalize_anthropic_url,
        normalize_gemini_url,
        resolve_safe_cli_exec,
    )
    from toollens.ai.providers import ProviderInfo, invoke_provider

    # [C5] .cmd wrapper without resolvable JS forces stdin (prompt NEVER placed in argv)
    fake_cmd = tmp_path / "gemini.cmd"
    fake_cmd.write_text("@echo off\r\n", encoding="utf-8")
    prefix, is_batch = resolve_safe_cli_exec(str(fake_cmd))
    assert is_batch is True
    assert prefix == [str(fake_cmd)]

    captured: dict[str, Any] = {}

    class _FakeStdin:
        def __init__(self) -> None:
            self.data = bytearray()

        def write(self, b: bytes) -> None:
            self.data.extend(b)

        async def drain(self) -> None:
            return None

        def close(self) -> None:
            return None

    class _FakeStdout:
        async def read(self) -> bytes:
            return b"SAFE_OUT"

    class _FakeProc:
        def __init__(self) -> None:
            self.stdin = _FakeStdin()
            self.stdout = _FakeStdout()
            self.stderr = None

        async def wait(self) -> int:
            return 0

    proc_inst = _FakeProc()

    async def _fake_exec(*cmd: str, **kwargs: Any) -> _FakeProc:
        captured["cmd"] = list(cmd)
        captured["stdin"] = kwargs.get("stdin")
        return proc_inst

    monkeypatch.setattr(asyncio, "create_subprocess_exec", _fake_exec)
    dangerous_prompt = "hello & calc.exe | %TEMP% ^ !OS!"
    out = await run_cli_provider("gemini", dangerous_prompt, executable=str(fake_cmd))
    assert out == "SAFE_OUT"
    assert dangerous_prompt not in " ".join(captured["cmd"])
    assert captured["stdin"] == asyncio.subprocess.PIPE
    assert proc_inst.stdin.data.decode("utf-8") == dangerous_prompt

    # [H15] Base URL normalization for Anthropic & Gemini
    assert normalize_anthropic_url("https://api.anthropic.com") == "https://api.anthropic.com/v1/messages"
    assert normalize_anthropic_url("https://api.anthropic.com/v1") == "https://api.anthropic.com/v1/messages"
    assert (
        normalize_gemini_url("https://generativelanguage.googleapis.com", "gemini-2.5-flash")
        == "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"
    )

    # [H16] OpenAI multi-turn tool messages include matching assistant.tool_calls + tool_call_id
    oai_msgs = format_openai_messages(
        [
            {"role": "user", "content": "check"},
            {"role": "assistant", "content": "running"},
            {"role": "tool", "name": "list_local_mcps", "tool_call_id": "call_abc", "arguments": {}, "content": "{}"},
        ],
        "sys",
    )
    assert oai_msgs[2]["role"] == "assistant"
    assert oai_msgs[2]["tool_calls"][0]["id"] == "call_abc"
    assert oai_msgs[3]["role"] == "tool"
    assert oai_msgs[3]["tool_call_id"] == "call_abc"

    # [H14] "auto" provider resolves to first available detected provider
    monkeypatch.setattr(
        "toollens.ai.providers.discover_providers",
        lambda *_a, **_k: [ProviderInfo(name="claude", kind="cli", available=True, category="cli")],
    )
    called_cli: list[str] = []

    async def _fake_cli(name: str, _prompt: str, **_k: Any) -> str:
        called_cli.append(name)
        return "auto-ok"

    monkeypatch.setattr("toollens.ai.providers.run_cli_provider", _fake_cli)
    assert await invoke_provider("auto", [{"role": "user", "content": "hi"}]) == "auto-ok"
    assert called_cli == ["claude"]


async def test_v3_assistant_stdio_scan_approval_and_tool_exception_isolation(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # [C4] scan_target on executable stdio command requires approval in balanced mode & blocked in read_only
    turns_bal = iter(
        ['<tool_call>{"name":"scan_target","arguments":{"target":"python -c print(1)"}}</tool_call>']
    )

    async def _model_bal(_p: str, _m: list[dict[str, Any]], _s: str) -> str:
        return next(turns_bal)

    bal = AiAssistant(policy="balanced", provider_fn=_model_bal)
    res_bal = await bal.ask("scan stdio")
    assert res_bal.pending_approval is not None
    assert res_bal.pending_approval.tool_name == "scan_target"
    assert res_bal.tool_records[0].status == "pending_approval"

    turns_ro = iter(
        [
            '<tool_call>{"name":"scan_target","arguments":{"target":"python -c print(1)"}}</tool_call>',
            "Blocked stdio scan.",
        ]
    )

    async def _model_ro(_p: str, _m: list[dict[str, Any]], _s: str) -> str:
        return next(turns_ro)

    ro = AiAssistant(policy="read_only", provider_fn=_model_ro)
    res_ro = await ro.ask("scan stdio")
    assert res_ro.tool_records[0].status == "denied_read_only"

    # [M8] Failing tool exception does not crash the chat turn
    def _explode(*_a: Any, **_k: Any) -> Any:
        raise RuntimeError("boom-tool")

    monkeypatch.setattr("toollens.ai.assistant.discover_all_client_mcps", _explode)
    turns_err = iter(
        [
            '<tool_call>{"name":"list_local_mcps","arguments":{}}</tool_call>',
            "Recovered from tool failure.",
        ]
    )

    async def _model_err(_p: str, _m: list[dict[str, Any]], _s: str) -> str:
        return next(turns_err)

    err_asst = AiAssistant(policy="balanced", provider_fn=_model_err)
    res_err = await err_asst.ask("list clients")
    assert res_err.tool_records[0].status == "error"
    assert "boom-tool" in res_err.tool_records[0].output["error"]
    assert "Recovered" in res_err.reply_text
