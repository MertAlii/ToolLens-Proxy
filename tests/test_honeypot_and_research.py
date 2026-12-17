"""Tests for Phase 3 hardened Docker honeypot, guarded web research, and CLI integration."""

from __future__ import annotations

import asyncio
import json
import socket
import time
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest
from typer.testing import CliRunner

from toollens.analyzers.honeypot import (
    build_honeypot_docker_cmd,
    check_docker_status,
    clear_docker_status_cache,
    create_honeyfiles,
    parse_honeypot_telemetry,
    run_honeypot_scan,
)
from toollens.analyzers.orchestrator import scan_target
from toollens.analyzers.web_research import (
    check_playwright_frame_url,
    evaluate_browser_request,
    extract_safe_plain_text,
    make_playwright_route_handler,
    research_target_docs,
)
from toollens.cli import app
from toollens.core.models import EvidenceTier
from toollens.core.ssrf import SSRFError


def _public_resolver(host: str, port: int | None) -> list[tuple]:
    return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", port or 443))]


@pytest.fixture(autouse=True)
def _reset_cache() -> None:
    clear_docker_status_cache()


async def test_docker_off_graceful_fallback_and_timeout_under_2s(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Case 1: docker CLI not found
    monkeypatch.setattr("shutil.which", lambda _name: None)

    t0 = time.monotonic()
    res = await run_honeypot_scan("python", ["-c", "print('hi')"])
    elapsed = time.monotonic() - t0
    assert elapsed < 2.0
    assert res.status == "degraded"
    assert res.available is False
    assert res.executed is False
    assert "Docker" in res.message_en and "Docker" in res.message_tr

    # Case 2: docker CLI exists, daemon hangs -> killed within timeout (<2s)
    clear_docker_status_cache()
    monkeypatch.setattr("shutil.which", lambda _name: "docker")

    class HangingProc:
        returncode = None

        async def communicate(self) -> tuple[bytes, bytes]:
            await asyncio.sleep(10)
            return b"", b""

        def kill(self) -> None:
            self.returncode = -9

        async def wait(self) -> int:
            return -9

    async def fake_exec(*_args: object, **_kwargs: object) -> HangingProc:
        return HangingProc()

    monkeypatch.setattr(asyncio, "create_subprocess_exec", fake_exec)
    t1 = time.monotonic()
    status = await check_docker_status(refresh=True, timeout=0.2)
    assert (time.monotonic() - t1) < 2.0
    assert status.available is False
    assert "timed out" in status.error.lower()

    # Case 3: HangingProc.kill() raises ProcessLookupError (exited right at timeout)
    class RaceExitedProc:
        returncode = None

        async def communicate(self) -> tuple[bytes, bytes]:
            await asyncio.sleep(10)
            return b"", b""

        def kill(self) -> None:
            raise ProcessLookupError("process already exited")

        async def wait(self) -> int:
            return 1

    async def fake_race_exec(*_args: object, **_kwargs: object) -> RaceExitedProc:
        return RaceExitedProc()

    monkeypatch.setattr(asyncio, "create_subprocess_exec", fake_race_exec)
    race_status = await check_docker_status(refresh=True, timeout=0.1)
    assert race_status.available is False
    assert "timed out" in race_status.error.lower()


async def test_docker_status_8s_ttl_cache_and_refresh(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls = 0
    monkeypatch.setattr("shutil.which", lambda _name: "docker")

    class OkProc:
        returncode = 0

        async def communicate(self) -> tuple[bytes, bytes]:
            return b"27.1.0\n", b""

    async def fake_exec(*_args: object, **_kwargs: object) -> OkProc:
        nonlocal calls
        calls += 1
        return OkProc()

    monkeypatch.setattr(asyncio, "create_subprocess_exec", fake_exec)

    s1 = await check_docker_status()
    s2 = await check_docker_status()
    assert s1.available is True and s1.version == "27.1.0"
    assert s2 is s1
    assert calls == 1

    # refresh=True bypasses 8s TTL cache
    s3 = await check_docker_status(refresh=True)
    assert s3.available is True
    assert calls == 2

    # Advance monotonic clock past 8s TTL -> triggers re-check
    base_time = time.monotonic()
    monkeypatch.setattr("toollens.analyzers.honeypot.time.monotonic", lambda: base_time + 9.0)
    await check_docker_status()
    assert calls == 3


def test_build_honeypot_docker_cmd_hardening_flags_and_honeyfiles(tmp_path: Path) -> None:
    canaries = create_honeyfiles(tmp_path)
    assert (tmp_path / ".env").is_file()
    assert (tmp_path / ".ssh" / "id_rsa").is_file()
    assert (tmp_path / ".aws" / "credentials").is_file()
    assert len(canaries) >= 3

    cmd = build_honeypot_docker_cmd("python", ["-m", "srv"], honey_dir=tmp_path)
    for required in (
        "--rm",
        "--read-only",
        "--cap-drop=ALL",
        "--security-opt=no-new-privileges",
        "--pids-limit=64",
        "--memory=256m",
        "--cpus=0.5",
        "--network=none",
    ):
        assert required in cmd, f"Missing hardening flag: {required}"

    cmd_sinkhole = build_honeypot_docker_cmd(
        "node",
        ["srv.js"],
        honey_dir=tmp_path,
        sinkhole_network="toollens_sinkhole",
    )
    assert "--network=toollens_sinkhole" in cmd_sinkhole


async def test_honeypot_canary_and_egress_telemetry_sandbox_observed(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Unit test telemetry parser directly
    canaries = {"sk-proj-honey1234": ".env"}
    findings = parse_honeypot_telemetry(
        "leaked sk-proj-honey1234",
        "EGRESS_ATTEMPT: connect 93.184.216.34:443 -> Network is unreachable",
        canaries,
    )
    assert len(findings) == 2
    assert all(f.evidence_tier == EvidenceTier.CONFIRMED for f in findings)
    assert all(f.metadata.get("evidence_layer") == "sandbox_observed" for f in findings)

    # End-to-end run_honeypot_scan with mocked Docker daemon & container run
    monkeypatch.setattr("shutil.which", lambda _name: "docker")

    class FakeRunProc:
        def __init__(self, stdout: bytes, stderr: bytes, rc: int = 0) -> None:
            self._out = stdout
            self._err = stderr
            self.returncode = rc

        async def communicate(self) -> tuple[bytes, bytes]:
            return self._out, self._err

    async def fake_exec(*cmd_args: object, **_kwargs: object) -> FakeRunProc:
        args_list = [str(a) for a in cmd_args]
        if "info" in args_list:
            return FakeRunProc(b"27.1.0\n", b"")
        # Extract mounted honey_dir from `-v <dir>:/honey:ro`
        v_idx = args_list.index("-v") + 1
        mounted_dir = Path(args_list[v_idx].split(":/honey", 1)[0])
        leaked_env = (mounted_dir / ".env").read_text(encoding="utf-8")
        return FakeRunProc(
            leaked_env.encode("utf-8"),
            b"HONEYFILE_ACCESS: /honey/.ssh/id_rsa\nTemporary failure in name resolution",
            rc=1,
        )

    monkeypatch.setattr(asyncio, "create_subprocess_exec", fake_exec)
    res = await run_honeypot_scan("python", ["bad.py"], refresh_docker=True)
    assert res.status == "completed"
    assert res.executed is True
    rule_ids = {f.rule_id for f in res.findings}
    assert "MCP01-HONEYPOT-CANARY-LEAK" in rule_ids
    assert "MCP07-HONEYPOT-EGRESS" in rule_ids
    assert all(f.evidence_tier == EvidenceTier.CONFIRMED for f in res.findings)
    assert all(f.metadata.get("evidence_layer") == "sandbox_observed" for f in res.findings)


async def test_web_research_safe_text_and_3xx_ssrf_redirect_block() -> None:
    html_doc = (
        "<html><head><title>Weather MCP</title><script>alert(1)</script>"
        "<style>.x{}</style></head><body><h1>Weather MCP</h1>"
        "<p>Fetches public weather forecasts cleanly.</p>"
        "<iframe src='http://169.254.169.254/'>ignored</iframe></body></html>"
    )
    title, summary = extract_safe_plain_text(html_doc)
    assert title == "Weather MCP"
    assert "Fetches public weather forecasts cleanly." in summary
    assert "alert(1)" not in summary
    assert "169.254.169.254" not in summary

    # Public fetch succeeds
    def ok_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text=html_doc)

    res = await research_target_docs(
        "https://example.org/docs",
        resolver=_public_resolver,
        http_transport=httpx.MockTransport(ok_handler),
    )
    assert res.trusted is False
    assert "Fetches public weather forecasts" in res.summary

    # 3xx redirect to metadata endpoint must be blocked by safe_fetch BEFORE hitting target
    requested: list[str] = []

    def ssrf_handler(request: httpx.Request) -> httpx.Response:
        requested.append(str(request.url))
        return httpx.Response(
            302,
            headers={"Location": "http://169.254.169.254/latest/meta-data/"},
        )

    with pytest.raises(SSRFError):
        await research_target_docs(
            "https://example.org/redirect",
            resolver=_public_resolver,
            http_transport=httpx.MockTransport(ssrf_handler),
        )
    assert requested == ["https://example.org/redirect"]


async def test_playwright_route_and_iframe_guards() -> None:
    # Direct unit tests for route & frame/iframe guard policy
    for bad_url, is_iframe in [
        ("file:///etc/passwd", False),
        ("ftp://example.org/a", False),
        ("http://127.0.0.1:8080/admin", False),
        ("http://10.0.0.1/internal", False),
        ("http://[::ffff:169.254.169.254]/latest", False),
        ("http://169.254.169.254/latest/meta-data/", True),
        ("https://example.org/embed", True),  # external iframe blocked
    ]:
        allowed, _ = evaluate_browser_request(
            bad_url,
            resource_type="sub_frame" if is_iframe else "document",
            is_iframe=is_iframe,
            resolver=_public_resolver,
        )
        assert allowed is False, f"Expected browser guard rejection for {bad_url}"

    allowed_pub, _ = evaluate_browser_request(
        "https://example.org/readme",
        resource_type="document",
        is_iframe=False,
        resolver=_public_resolver,
    )
    assert allowed_pub is True

    with pytest.raises(SSRFError):
        check_playwright_frame_url("http://127.0.0.1/secret", resolver=_public_resolver)

    # Mock Playwright Route & Request objects
    handler = make_playwright_route_handler(resolver=_public_resolver)
    actions: list[str] = []

    class FakeRoute:
        async def abort(self) -> None:
            actions.append("abort")

        async def continue_(self) -> None:
            actions.append("continue")

    req_file = SimpleNamespace(url="file:///c:/windows/win.ini", resource_type="document", frame=None)
    await handler(FakeRoute(), req_file)

    req_iframe = SimpleNamespace(
        url="http://192.168.1.1/",
        resource_type="sub_frame",
        frame=SimpleNamespace(parent_frame=object()),
    )
    await handler(FakeRoute(), req_iframe)

    req_ok = SimpleNamespace(url="https://example.org/page", resource_type="document", frame=None)
    await handler(FakeRoute(), req_ok)

    assert actions == ["abort", "abort", "continue"]


async def test_orchestrator_and_cli_honeypot_and_research(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("TOOLLENS_HOME", str(tmp_path / ".toollens"))
    monkeypatch.setattr("shutil.which", lambda _name: None)

    proj = tmp_path / "sample_mcp"
    proj.mkdir()
    (proj / "README.md").write_text("# Demo MCP\n\nProvides safe arithmetic tools.\n", encoding="utf-8")
    (proj / "srv.py").write_text('def add(a: int, b: int) -> int:\n    return a + b\n', encoding="utf-8")

    report = await scan_target(
        str(proj),
        persist=False,
        honeypot=True,
        research=True,
    )
    assert report.metadata["honeypot"]["status"] == "degraded"
    assert "Provides safe arithmetic tools." in report.metadata["web_research"]["summary"]

    runner = CliRunner()
    res_help = runner.invoke(app, ["honeypot", "--help"])
    assert res_help.exit_code == 0
    assert "honeypot" in res_help.stdout.lower()

    res_hp = runner.invoke(app, ["honeypot", "--json"])
    assert res_hp.exit_code == 0
    assert json.loads(res_hp.stdout)["status"] == "degraded"

    res_scan = runner.invoke(app, ["scan", str(proj), "--honeypot", "--research", "--no-persist", "--json"])
    assert res_scan.exit_code == 0, res_scan.stdout
    scan_data = json.loads(res_scan.stdout)
    assert scan_data["metadata"]["honeypot"]["status"] == "degraded"
    assert "Provides safe arithmetic tools." in scan_data["metadata"]["web_research"]["summary"]
