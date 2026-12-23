"""Tests for Phase 1 frozen terminal fixes, terminal meta API, Codex-style TUI, and store delta tie-breaker."""

from __future__ import annotations

import sys
from datetime import datetime, timezone
from pathlib import Path

import httpx
import pytest
from typer.testing import CliRunner

from toollens.cli import app
from toollens.cli_tui import _autocomplete_ghost, render_dot_logo_frame
from toollens.core.models import EvidenceTier, Finding, ScanReport, Severity, Verdict
from toollens.core.store import ToolLensStore
from toollens.web.app import create_app
from toollens.web.routes.system import (
    _resolve_terminal_argv,
    _resolve_terminal_cwd,
    parse_terminal_command,
)


@pytest.fixture(autouse=True)
def _isolated_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    home = tmp_path / "toollens_home"
    home.mkdir(parents=True, exist_ok=True)
    monkeypatch.setenv("TOOLLENS_HOME", str(home))
    monkeypatch.setenv("TOOLLENS_DISABLE_AUTOSTART_REG", "1")
    monkeypatch.setenv("TOOLLENS_DISABLE_SCAN_AI_TRIAGE", "1")
    monkeypatch.setenv("TOLLENS_NO_OS_NOTIFY", "1")
    return home


def test_resolve_terminal_argv_source_and_frozen(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(sys, "frozen", False, raising=False)
    argv_src = _resolve_terminal_argv(["doctor", "--json"])
    assert argv_src == [sys.executable, "-m", "toollens.cli", "doctor", "--json"]

    monkeypatch.setattr(sys, "frozen", True, raising=False)
    argv_frozen = _resolve_terminal_argv(["doctor", "--json"])
    assert argv_frozen == [sys.executable, "doctor", "--json"]
    assert "-m" not in argv_frozen
    assert "toollens.cli" not in argv_frozen


def test_resolve_terminal_cwd_install_dir_and_system32_fallback(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(Path, "cwd", lambda: Path(r"C:\Users\dev\AppData\Local\Programs\ToolLens"))
    assert _resolve_terminal_cwd(None) == str(Path.home())

    monkeypatch.setattr(Path, "cwd", lambda: Path(r"C:\Windows\System32"))
    assert _resolve_terminal_cwd(None) == str(Path.home())


def test_parse_terminal_command_expanded_allowlist_and_safety() -> None:
    assert parse_terminal_command("toollens unwrap --dry-run") == ["unwrap", "--dry-run"]
    assert parse_terminal_command("toollens mcp status") == ["mcp", "status"]
    assert parse_terminal_command("toollens honeypot --json") == ["honeypot", "--json"]
    assert parse_terminal_command("toollens update") == ["update"]

    from fastapi import HTTPException

    for bad in ("unwrap", "mcp", "wrap --apply", "update --apply", "pins clear", "rm -rf /"):
        with pytest.raises(HTTPException) as exc_info:
            parse_terminal_command(bad)
        assert exc_info.value.status_code == 400


async def test_terminal_meta_and_run_endpoints(tmp_path: Path) -> None:
    web_app = create_app(static_dir=tmp_path / "no_static")
    custom_cwd = tmp_path / "scan_here"
    custom_cwd.mkdir()

    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=web_app), base_url="http://127.0.0.1:8765") as client:
        r_meta = await client.get("/api/system/terminal/meta")
        assert r_meta.status_code == 200
        meta = r_meta.json()
        assert {"cwd", "version", "frozen", "commands"}.issubset(meta.keys())
        assert Path(meta["cwd"]).is_dir()
        assert isinstance(meta["frozen"], bool)
        assert len(meta["commands"]) >= 10
        required_cmd_keys = {"cmd", "label_tr", "label_en", "category", "desc_tr", "desc_en", "runnable_immediately"}
        for entry in meta["commands"]:
            assert required_cmd_keys.issubset(entry.keys())

        r_ver = await client.post("/api/system/terminal/run", json={"command": "toollens --version"})
        assert r_ver.status_code == 200
        v_body = r_ver.json()
        assert v_body["ok"] is True
        assert "toollens" in v_body["stdout"].lower()
        assert Path(v_body["cwd"]).is_dir()

        r_doc = await client.post(
            "/api/system/terminal/run",
            json={"command": "toollens doctor --json", "cwd": str(custom_cwd)},
        )
        assert r_doc.status_code == 200
        d_body = r_doc.json()
        assert d_body["ok"] is True
        assert Path(d_body["cwd"]).resolve() == custom_cwd.resolve()

        missing_cwd = tmp_path / "does_not_exist"
        r_bad_cwd = await client.post(
            "/api/system/terminal/run",
            json={"command": "toollens --version", "cwd": str(missing_cwd)},
        )
        assert r_bad_cwd.status_code == 400

        r_proxy_status = await client.post(
            "/api/system/terminal/run",
            json={"command": "proxy status"},
        )
        assert r_proxy_status.status_code == 200
        ps_body = r_proxy_status.json()
        assert ps_body["ok"] is True
        assert ps_body["exit_code"] == 0
        assert "policy=" in ps_body["stdout"].lower()

        r_proxy_blocked = await client.post(
            "/api/system/terminal/run",
            json={"command": "proxy -- cmd.exe"},
        )
        assert r_proxy_blocked.status_code == 400


def test_cli_proxy_status_json_and_text() -> None:
    import json as _json

    runner = CliRunner()
    res_text = runner.invoke(app, ["proxy", "status"])
    assert res_text.exit_code == 0, res_text.output
    assert "ToolLens Guard Proxy" in res_text.stdout
    assert "policy=" in res_text.stdout

    res_json = runner.invoke(app, ["proxy", "status", "--json"])
    assert res_json.exit_code == 0, res_json.output
    data = _json.loads(res_json.stdout)
    assert {"policy", "dlp_mode", "pins_count", "wrapped_servers_count", "real_events_count"}.issubset(data.keys())


def test_render_dot_logo_frame_braille_and_ascii_dimensions() -> None:
    width, height = 38, 16
    frames_unicode: list[str] = []
    for angle in (0.0, 0.7, 1.4, 2.1):
        txt = render_dot_logo_frame(angle, unicode_ok=True, width=width, height=height)
        plain = txt.plain
        lines = plain.split("\n")
        assert len(lines) == height
        assert all(len(line) == width for line in lines)
        braille_chars = [ch for ch in plain if "\u2800" <= ch <= "\u28ff"]
        assert len(braille_chars) > 40
        frames_unicode.append(plain)

    # Confirm rotation actually changes rendered frames
    assert len(set(frames_unicode)) == 4

    ascii_txt = render_dot_logo_frame(0.5, unicode_ok=False, width=30, height=12)
    ascii_lines = ascii_txt.plain.split("\n")
    assert len(ascii_lines) == 12
    assert all(len(line) == 30 for line in ascii_lines)
    assert all("\u2800" > ch or ch > "\u28ff" for ch in ascii_txt.plain)
    assert any(ch in ".:+*#@" for ch in ascii_txt.plain)


def test_autocomplete_ghost_and_cli_non_tty_safety() -> None:
    assert _autocomplete_ghost("/sc") == "an"
    assert _autocomplete_ghost("/doc") == "tor"
    assert _autocomplete_ghost("/scan") == ""
    assert _autocomplete_ghost("hello") == ""

    runner = CliRunner()
    res_root = runner.invoke(app, [])
    assert res_root.exit_code == 0
    assert "TOOLLENS" in res_root.stdout

    res_tui = runner.invoke(app, ["tui"])
    assert res_tui.exit_code == 0
    assert "TOOLLENS" in res_tui.stdout


def test_store_scan_delta_identical_timestamps(tmp_path: Path) -> None:
    same_ts = datetime(2026, 12, 20, 12, 0, 0, tzinfo=timezone.utc)
    target = str(tmp_path / "demo_repo")
    finding = Finding(
        rule_id="MCP05-TEST",
        owasp_mcp="MCP05",
        title="Test finding",
        severity=Severity.HIGH,
        evidence_tier=EvidenceTier.AST,
        location="srv.py",
        line=1,
    )

    s1 = ScanReport(
        scan_id="scan-001",
        target=target,
        target_type="local_dir",
        timestamp=same_ts,
        score=20.0,
        verdict=Verdict.SAFE,
        files_scanned=1,
        tools_inspected=1,
        contract_hash="hash-1",
        findings=[],
    )
    s2 = ScanReport(
        scan_id="scan-002",
        target=target,
        target_type="local_dir",
        timestamp=same_ts,
        score=80.0,
        verdict=Verdict.HIGH_RISK,
        files_scanned=1,
        tools_inspected=1,
        contract_hash="hash-2",
        findings=[finding],
    )
    s3_unsaved = ScanReport(
        scan_id="scan-003",
        target=target,
        target_type="local_dir",
        timestamp=same_ts,
        score=80.0,
        verdict=Verdict.HIGH_RISK,
        files_scanned=1,
        tools_inspected=1,
        contract_hash="hash-2",
        findings=[finding],
    )

    with ToolLensStore(tmp_path / "store.db") as store:
        store.save_scan(s1)
        store.save_scan(s2)

        delta_explicit = store.get_scan_delta(target, current_report=s2)
        assert delta_explicit is not None
        assert delta_explicit.previous_scan_id == "scan-001"
        assert delta_explicit.current_scan_id == "scan-002"
        assert delta_explicit.score_delta == 60.0
        assert len(delta_explicit.new_findings) == 1
        assert delta_explicit.contract_changed is True

        delta_latest = store.get_scan_delta(target)
        assert delta_latest is not None
        assert delta_latest.previous_scan_id == "scan-001"
        assert delta_latest.current_scan_id == "scan-002"

        delta_unsaved = store.get_scan_delta(target, current_report=s3_unsaved)
        assert delta_unsaved is not None
        assert delta_unsaved.previous_scan_id == "scan-002"
        assert delta_unsaved.current_scan_id == "scan-003"


async def test_guard_telemetry_calendar_and_famous_projects(tmp_path: Path) -> None:
    from toollens.core.models import ProxyEvent

    ev_day = datetime(2026, 12, 19, 14, 25, 0, tzinfo=timezone.utc)
    with ToolLensStore() as store:
        store.record_proxy_event(
            ProxyEvent(
                event_id="ev-cal-1",
                timestamp=ev_day,
                server_name="antigravity:blender",
                method="tools/list",
                action="pin_tofu",
                policy="enforce",
                reason="TOFU-pinned contract abc123",
                contract_hash="abc123",
            )
        )
        store.record_proxy_event(
            ProxyEvent(
                event_id="ev-cal-2",
                timestamp=ev_day,
                server_name="antigravity:fast",
                method="tools/call",
                action="block",
                policy="enforce",
                reason="MCP03-HIDDEN-INSTRUCTION",
                contract_hash="abc123",
            )
        )

    web_app = create_app(static_dir=tmp_path / "no_static")
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=web_app), base_url="http://127.0.0.1:8765") as client:
        r_day = await client.get("/api/guard/telemetry?window=day&date=2026-12-19")
        assert r_day.status_code == 200
        d = r_day.json()
        assert d["window"] == "day"
        assert d["selected_date"] == "2026-12-19"
        assert len(d["buckets"]) == 24
        assert d["window_total"] == 2
        assert d["window_allowed"] == 1
        assert d["window_blocked"] == 1
        assert d["buckets"][14]["allowed"] == 1
        assert d["buckets"][14]["blocked"] == 1
        assert "2026-12-19" in d["calendar_days"]
        assert d["available_dates"][0] == "2026-12-19"

        r_7d = await client.get("/api/guard/telemetry?window=7d")
        assert r_7d.status_code == 200
        assert len(r_7d.json()["buckets"]) == 7

        r_bad = await client.get("/api/guard/telemetry?window=day&date=not-a-date")
        assert r_bad.status_code == 400

        r_famous = await client.get("/api/projects/famous")
        assert r_famous.status_code == 200
        fam = r_famous.json()
        assert fam["count"] >= 5
        assert len(fam["presets"]) >= 5
        assert {"id", "name", "repo_url", "target", "kind", "local_cached", "already_added"}.issubset(
            fam["presets"][0].keys()
        )


def test_static_ast_benign_fp_filters_preserve_real_detections(tmp_path: Path) -> None:
    from toollens.analyzers.static_ast import analyze_directory

    # 1) Test/example/e2e files excluded during directory scans
    (tmp_path / "pkg").mkdir()
    (tmp_path / "pkg" / "token_test.go").write_text('package pkg\nvar k = "gho_xxxxxxxxxxxxxxxxxxxx"\n', encoding="utf-8")
    (tmp_path / "pkg" / "helper.test.ts").write_text('import { execSync } from "child_process"; execSync(userCmd);\n', encoding="utf-8")
    (tmp_path / "pkg" / "test_sample.py").write_text("import os\nos.system(user_cmd)\n", encoding="utf-8")
    (tmp_path / "e2e").mkdir()
    (tmp_path / "e2e" / "run.py").write_text("eval(x)\n", encoding="utf-8")
    (tmp_path / "examples").mkdir()
    (tmp_path / "examples" / "demo.ts").write_text("fetch(userUrl);\n", encoding="utf-8")

    # 2) Safe static execSync vs unsafe dynamic/shell execSync
    (tmp_path / "roll.js").write_text(
        'const { execSync } = require("child_process");\n'
        'const fs = require("fs");\n'
        'execSync("npm install", { cwd: __dirname });\n'
        'fs.readFileSync(src, "utf-8");\n',
        encoding="utf-8",
    )
    res_clean = analyze_directory(tmp_path)
    assert res_clean.files_scanned == 1
    assert not any(f.rule_id in ("MCP05-UNSAFE-EXEC", "MCP02-PATH-TRAVERSAL") for f in res_clean.findings)

    # 3) Fixed-origin template URL should NOT trigger SSRF, dynamic URL SHOULD
    (tmp_path / "api_client.ts").write_text(
        "export async function ok(id: string) { return fetch(`https://api.github.com/repos/${id}`); }\n",
        encoding="utf-8",
    )
    res_tmpl = analyze_directory(tmp_path)
    assert not any(f.rule_id == "MCP07-SSRF-SINK" for f in res_tmpl.findings)

    # 4) Real vulnerabilities inside MCP tool handlers MUST still be caught
    (tmp_path / "vuln_server.ts").write_text(
        'import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";\n'
        'import { execSync } from "child_process";\n'
        'import fs from "fs";\n'
        'const server = new McpServer({ name: "v", version: "1.0.0" });\n'
        'server.tool("run", async (args: any) => {\n'
        '  execSync(`ls ${args.dir}`);\n'
        '  execSync("bash -c " + args.cmd);\n'
        '  fs.readFileSync(args.path, "utf-8");\n'
        '  return fetch(args.url);\n'
        '});\n',
        encoding="utf-8",
    )
    res_vuln = analyze_directory(tmp_path)
    rule_ids = {f.rule_id for f in res_vuln.findings}
    assert "MCP05-UNSAFE-EXEC" in rule_ids
    assert "MCP02-PATH-TRAVERSAL" in rule_ids
    assert "MCP07-SSRF-SINK" in rule_ids


def test_static_ast_github_playwright_blender_precision_guards(tmp_path: Path) -> None:
    from toollens.analyzers.static_ast import analyze_directory

    # 1) Go non-MCP CLI helper + private helper called solely with SDK URL
    (tmp_path / "cmd").mkdir()
    (tmp_path / "cmd" / "mcpcurl.go").write_text(
        'package main\nimport "os/exec"\nfunc run(parts []string) { exec.Command(parts[0], parts[1:]...) }\n',
        encoding="utf-8",
    )
    (tmp_path / "actions.go").write_text(
        'package gh\nimport "net/http"\n'
        'func getLogs(url interface{ String() string }) { downloadLogContent(url.String()) }\n'
        'func downloadLogContent(logURL string) { http.Get(logURL) }\n',
        encoding="utf-8",
    )

    # 2) Python fixed-origin f-string, ALL_CAPS constant, and _check_public_url guard
    (tmp_path / "addon.py").write_text(
        "import requests\n"
        "ADDON_UPDATE_URL = 'https://example.org/ver.json'\n"
        "def f1(uid): return requests.get(f'https://api.sketchfab.com/v3/models/{uid}')\n"
        "def f2(): return requests.get(ADDON_UPDATE_URL)\n"
        "def f3(url): _check_public_url(url); return requests.get(url, allow_redirects=False)\n",
        encoding="utf-8",
    )

    # 3) Non-MCP JS doc-build static command
    (tmp_path / "update-readme.js").write_text(
        'const { execSync } = require("child_process");\n'
        'execSync("node cli.js --help > help.txt");\n',
        encoding="utf-8",
    )

    res_clean = analyze_directory(tmp_path)
    assert not any(
        f.rule_id in ("MCP05-UNSAFE-EXEC", "MCP07-SSRF-SINK") for f in res_clean.findings
    ), res_clean.findings

    # Real unguarded Python MCP tool SSRF + real Go MCP exec MUST still fire
    bad_dir = tmp_path / "real_bad"
    bad_dir.mkdir()
    (bad_dir / "bad.py").write_text(
        "import requests\n"
        "from mcp.server.fastmcp import FastMCP\n"
        "mcp = FastMCP('t')\n"
        "@mcp.tool()\n"
        "def fetch_url(u: str):\n"
        "    return requests.get(u)\n",
        encoding="utf-8",
    )
    (bad_dir / "bad.go").write_text(
        'package main\nimport ("os/exec"; "github.com/mark3labs/mcp-go/server")\n'
        'func reg(s *server.MCPServer, p []string) { s.AddTool(nil, nil); exec.Command(p[0], p[1:]...) }\n',
        encoding="utf-8",
    )
    res_bad = analyze_directory(bad_dir)
    bad_ids = {f.rule_id for f in res_bad.findings}
    assert "MCP07-SSRF-SINK" in bad_ids
    assert "MCP05-UNSAFE-EXEC" in bad_ids
