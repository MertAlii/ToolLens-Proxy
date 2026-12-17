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


async def test_assistant_search_docs_normal_and_ssrf_blocked(tmp_path: Path) -> None:
    doc_dir = tmp_path / "doc_repo"
    doc_dir.mkdir()
    (doc_dir / "README.md").write_text(
        "# Demo MCP\nReads project notes safely.\n<script>alert(1)</script>\n",
        encoding="utf-8",
    )

    turns = iter(
        [
            f'<tool_call>{{"name":"search_docs","arguments":{{"target_url":"{doc_dir.as_posix()}"}}}}</tool_call>',
            '<tool_call>{"name":"search_docs","arguments":{"target_url":"http://169.254.169.254/latest/meta-data/"}}</tool_call>',
            "Summary complete; metadata URL blocked.",
        ]
    )

    async def doc_model(_p: str, _msgs: list[dict[str, Any]], _sys: str) -> str:
        return next(turns)

    assistant = AiAssistant(policy="read_only", provider_fn=doc_model)
    res = await assistant.ask("Summarize docs and check metadata URL")
    assert len(res.tool_records) == 2

    ok_rec, ssrf_rec = res.tool_records[0], res.tool_records[1]
    assert ok_rec.status == "executed"
    assert ok_rec.output["blocked"] is False
    assert "Reads project notes safely" in ok_rec.output["summary"]
    assert "alert(1)" not in ok_rec.output["summary"]

    assert ssrf_rec.status == "executed"
    assert ssrf_rec.output["blocked"] is True
    assert "error" in ssrf_rec.output


def test_cli_ai_chat_and_bench_commands(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("TOOLLENS_HOME", str(tmp_path / ".toollens"))
    monkeypatch.setattr("shutil.which", lambda _name: None)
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

    # Placeholders should now ONLY be serve & ui
    for p_cmd in ("serve", "ui"):
        r_p = runner.invoke(app, [p_cmd, "--json"])
        assert r_p.exit_code == 0
        assert json.loads(r_p.stdout)["status"] == "placeholder"
