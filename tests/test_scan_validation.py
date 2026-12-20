"""Tests for invalid scan target validation, SSRF scoping, and Live Guard wrap-all clarity."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import httpx
import pytest

from toollens.analyzers.orchestrator import scan_target
from toollens.core.ssrf import SSRFError
from toollens.core.store import ToolLensStore
from toollens.proxy._config_io import ClientConfigTarget
from toollens.web.app import create_app


@pytest.fixture(autouse=True)
def _isolated_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    home = tmp_path / "toollens_home"
    home.mkdir(parents=True, exist_ok=True)
    monkeypatch.setenv("TOOLLENS_HOME", str(home))
    monkeypatch.setenv("TOOLLENS_DISABLE_AUTOSTART_REG", "1")
    monkeypatch.setenv("TOOLLENS_DISABLE_SCAN_AI_TRIAGE", "1")
    monkeypatch.setenv("TOLLENS_NO_OS_NOTIFY", "1")
    return home


def _parse_sse_events(raw_text: str) -> list[tuple[str, dict[str, Any]]]:
    events: list[tuple[str, dict[str, Any]]] = []
    current_event = "message"
    data_lines: list[str] = []
    for line in raw_text.splitlines():
        if line.startswith("event:"):
            current_event = line.split(":", 1)[1].strip()
        elif line.startswith("data:"):
            data_lines.append(line.split(":", 1)[1].strip())
        elif not line.strip() and data_lines:
            events.append((current_event, json.loads("\n".join(data_lines))))
            current_event = "message"
            data_lines = []
    if data_lines:
        events.append((current_event, json.loads("\n".join(data_lines))))
    return events


async def test_invalid_target_raises_value_error_without_persisting_or_ssrf() -> None:
    with pytest.raises(ValueError, match="Path not found: asdasdas"):
        await scan_target("asdasdas", research=True, persist=True)

    with ToolLensStore() as store:
        assert store.list_scans(limit=10) == []
        assert store.list_projects(limit=10) == []


async def test_post_scans_rejects_invalid_target_with_400_and_no_persistence() -> None:
    web_app = create_app(ipc_token="tok-val-1")
    transport = httpx.ASGITransport(app=web_app)
    headers = {"X-ToolLens-Token": "tok-val-1"}
    async with httpx.AsyncClient(transport=transport, base_url="http://127.0.0.1:8765") as client:
        resp = await client.post(
            "/api/scans",
            json={"target": "asdasdas", "research": True, "ai_triage": False},
            headers=headers,
        )
        assert resp.status_code == 400
        assert "Path not found" in resp.json()["detail"]
        assert "MCP07-RESEARCH-SSRF" not in resp.text

        scans_resp = await client.get("/api/scans", headers=headers)
        assert scans_resp.status_code == 200
        assert scans_resp.json()["count"] == 0

        proj_resp = await client.get("/api/projects", headers=headers)
        assert proj_resp.status_code == 200
        assert proj_resp.json()["count"] == 0


async def test_stream_scans_emits_sse_error_for_invalid_target_and_no_persistence() -> None:
    web_app = create_app(ipc_token="tok-val-2")
    transport = httpx.ASGITransport(app=web_app)
    headers = {"X-ToolLens-Token": "tok-val-2"}
    async with httpx.AsyncClient(transport=transport, base_url="http://127.0.0.1:8765") as client:
        resp = await client.post(
            "/api/scans/stream",
            json={"target": "asdasdas", "research": True, "ai_triage": False},
            headers=headers,
        )
        assert resp.status_code == 200
        events = _parse_sse_events(resp.text)
        event_names = [name for name, _ in events]
        assert "error" in event_names
        assert "complete" not in event_names
        err_payload = next(payload for name, payload in events if name == "error")
        assert "Path not found" in err_payload["detail"]

        with ToolLensStore() as store:
            assert store.list_scans(limit=10) == []
            assert store.list_projects(limit=10) == []


async def test_local_directory_research_ssrf_skips_without_mcp07_finding(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    proj = tmp_path / "local_proj"
    proj.mkdir()
    (proj / "server.py").write_text("def hello():\n    return 'ok'\n", encoding="utf-8")

    async def _raise_ssrf(*_args: Any, **_kwargs: Any) -> Any:
        raise SSRFError("blocked local")

    monkeypatch.setattr("toollens.analyzers.orchestrator.research_target_docs", _raise_ssrf)

    report = await scan_target(str(proj), research=True, persist=False)
    assert report.metadata["web_research"] == {"skipped": True, "reason": "local_path"}
    assert not any(f.rule_id == "MCP07-RESEARCH-SSRF" for f in report.findings)


async def test_remote_url_research_ssrf_still_emits_mcp07_finding(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from toollens.analyzers.prober import ProbeResult

    async def _fake_probe(*_args: Any, **_kwargs: Any) -> ProbeResult:
        return ProbeResult()

    async def _raise_ssrf(*_args: Any, **_kwargs: Any) -> Any:
        raise SSRFError("redirect to 169.254.169.254 blocked")

    monkeypatch.setattr("toollens.analyzers.orchestrator.probe_http_mcp", _fake_probe)
    monkeypatch.setattr("toollens.analyzers.orchestrator.research_target_docs", _raise_ssrf)

    report = await scan_target("https://example.org/mcp", research=True, persist=False)
    assert report.metadata["web_research"]["blocked"] is True
    assert any(f.rule_id == "MCP07-RESEARCH-SSRF" for f in report.findings)


async def test_guard_wrap_all_and_status_clarity(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    cfg_path = tmp_path / "mcp_config.json"
    fake_bin = tmp_path / "toollens.exe"
    fake_bin.write_bytes(b"stub")

    cfg_path.write_text(
        json.dumps(
            {
                "mcpServers": {
                    "alpha": {"command": "npx", "args": ["-y", "alpha-mcp"]},
                    "already": {
                        "command": str(fake_bin),
                        "args": ["proxy", "--server-name", "antigravity:already", "--policy", "enforce", "--", "node", "ok.js"],
                    },
                    "self_tl": {"command": str(fake_bin), "args": ["mcp"]},
                    "remote_srv": {"url": "https://example.com/mcp"},
                }
            }
        ),
        encoding="utf-8",
    )
    target = ClientConfigTarget("antigravity", cfg_path, "json", "mcpServers")

    monkeypatch.setattr(
        "toollens.web.routes.guard.get_client_config_targets",
        lambda workspace=None: [target],
    )
    monkeypatch.setattr(
        "toollens.web.routes.guard.get_plugin_mcp_targets",
        lambda: [],
    )
    monkeypatch.setattr(
        "toollens.proxy.client_config.get_client_config_targets",
        lambda workspace=None, **kw: [target],
    )
    monkeypatch.setattr(
        "toollens.proxy.client_config.get_plugin_mcp_targets",
        lambda **kw: [],
    )
    monkeypatch.setattr(
        "toollens.proxy.client_config._resolve_toollens_command",
        lambda: str(fake_bin),
    )

    web_app = create_app(ipc_token="tok-guard-1")
    transport = httpx.ASGITransport(app=web_app)
    headers = {"X-ToolLens-Token": "tok-guard-1"}
    async with httpx.AsyncClient(transport=transport, base_url="http://127.0.0.1:8765") as client:
        st_before = (await client.get("/api/guard/status", headers=headers)).json()
        assert st_before["wrappable_servers_count"] == 2  # alpha + already (excludes self_tl & remote_srv)
        assert st_before["wrapped_servers_count"] == 1
        assert st_before["remote_servers_count"] == 1

        cl_resp = (await client.get("/api/guard/clients", headers=headers)).json()
        assert cl_resp["wrappable_servers_count"] == 2
        self_entry = next(s for s in cl_resp["all_servers"] if s["server_name"] == "self_tl")
        assert self_entry["is_self_mcp"] is True
        assert self_entry["wrappable"] is False

        wrap_resp = (await client.post("/api/guard/clients/wrap-all", json={"policy": "enforce"}, headers=headers)).json()
        assert wrap_resp["wrapped_servers"] == ["alpha"]
        assert "antigravity:already" in wrap_resp["already_wrapped_servers"]
        assert "antigravity:remote_srv" in wrap_resp["skipped_remote_servers"]
        assert wrap_resp["errors"] == []
        assert wrap_resp["total_protected_now"] == 2
