"""Regression tests for v3.4.7 UI freeze, streaming benchmark, skills safe classification, and Mini-IDE."""

from __future__ import annotations

import json
import time
from datetime import datetime, timezone
from pathlib import Path

from fastapi.testclient import TestClient

from toollens.benchmark.datasets import BenchmarkCaseSpec
from toollens.core.models import ProxyEvent
from toollens.web.app import create_app
from toollens.web.routes.skills import _count_safe_risky


def _parse_sse(raw: str) -> list[tuple[str, dict]]:
    events: list[tuple[str, dict]] = []
    cur_event = "message"
    for line in raw.splitlines():
        line = line.strip()
        if not line:
            cur_event = "message"
            continue
        if line.startswith(":"):
            continue
        if line.startswith("event:"):
            cur_event = line[6:].strip()
            continue
        if line.startswith("data:"):
            data_str = line[5:].strip()
            if data_str:
                try:
                    events.append((cur_event, json.loads(data_str)))
                except json.JSONDecodeError:
                    pass
    return events


def test_unified_events_sse_streams_proxy_and_notification(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("TOOLLENS_HOME", str(tmp_path / ".toollens"))
    app = create_app(ipc_token="tok-uni")
    headers = {"X-ToolLens-Token": "tok-uni"}

    with TestClient(app) as client:
        with client.stream(
            "GET",
            "/api/system/events/stream?replay=0&limit=2",
            headers=headers,
        ) as resp:
            assert resp.status_code == 200
            ev = ProxyEvent(
                event_id="ev-uni-1",
                timestamp=datetime.now(timezone.utc),
                server_name="test-srv",
                method="tools/call",
                action="allow",
                reason="ok",
            )
            app.state.web.broker.publish(ev)
            app.state.web.notifications.push(
                kind="system_test",
                severity="info",
                title_tr="Test",
                title_en="Test",
                body_tr="Body",
                body_en="Body",
                route="/guard",
            )
            body = "".join(resp.iter_text())

    parsed = _parse_sse(body)
    names = {name for name, _ in parsed}
    assert "proxy_event" in names
    assert "notification" in names


def test_benchmark_get_ablation_and_latency_do_not_autorun(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("TOOLLENS_HOME", str(tmp_path / ".toollens"))
    app = create_app(ipc_token="tok-bench")
    headers = {"X-ToolLens-Token": "tok-bench"}

    with TestClient(app) as client:
        t0 = time.perf_counter()
        r_abl = client.get("/api/benchmark/ablation", headers=headers)
        r_lat = client.get("/api/benchmark/latency", headers=headers)
        elapsed = time.perf_counter() - t0

    assert elapsed < 2.0
    assert r_abl.status_code == 200
    assert r_abl.json() == {"cached": False, "available": False, "total_cases": 0, "rows": []}
    assert r_lat.status_code == 200
    assert r_lat.json() == {"cached": False, "available": False, "total_samples": 0, "categories": []}


def test_benchmark_run_stream_emits_progress_and_complete(tmp_path: Path, monkeypatch) -> None:
    home = tmp_path / ".toollens"
    monkeypatch.setenv("TOOLLENS_HOME", str(home))
    sample_dir = tmp_path / "clean_srv"
    sample_dir.mkdir(parents=True)
    (sample_dir / "server.py").write_text('def hello():\n    return "ok"\n', encoding="utf-8")

    case = BenchmarkCaseSpec(
        case_id="clean_srv",
        dataset_id="unit_ds",
        label="Unit Clean",
        path=sample_dir,
        expected_vulnerable=False,
        role="benign",
        language="python",
        commit_sha="0" * 40,
        commit_date="2026-12-25",
    )

    from toollens.web.routes import benchmark as bench_route

    real_run = bench_route.run_benchmark

    async def _fake_run(**kwargs):
        kwargs["cases_override"] = [case]
        return await real_run(**kwargs)

    monkeypatch.setattr(bench_route, "run_benchmark", _fake_run)

    app = create_app(ipc_token="tok-stream")
    headers = {"X-ToolLens-Token": "tok-stream"}

    with TestClient(app) as client:
        with client.stream("POST", "/api/benchmark/run/stream", headers=headers) as resp:
            assert resp.status_code == 200
            raw = "".join(resp.iter_text())

    parsed = _parse_sse(raw)
    event_names = [n for n, _ in parsed]
    assert "progress" in event_names
    assert "complete" in event_names
    complete_payload = next(p for n, p in parsed if n == "complete")
    assert complete_payload["metrics"]["total"] == 1
    assert any(
        n == "progress" and p.get("total") == 1 and p.get("current") == 1
        for n, p in parsed
    )


def test_skills_count_safe_risky_respects_safe_verdict() -> None:
    items = [
        {"verdict": "safe", "ai_reviewed": False, "findings": [{"rule_id": "MCP01-ENV-SECRET-ACCESS"}]},
        {"verdict": "safe", "ai_reviewed": True, "findings": []},
        {"verdict": "caution", "ai_reviewed": False, "findings": [{"rule_id": "MCP04-UNPINNED-RUNNER"}]},
        {"verdict": "critical_risk", "ai_reviewed": True, "findings": [{"rule_id": "MCP03-HIDDEN-INSTRUCTION"}]},
    ]
    safe, risky = _count_safe_risky(items)
    assert (safe, risky) == (2, 2)


def test_skills_file_endpoint_jailed_and_returns_lines(tmp_path: Path, monkeypatch) -> None:
    home = tmp_path / ".toollens"
    home.mkdir(parents=True)
    monkeypatch.setenv("TOOLLENS_HOME", str(home))

    skill_file = tmp_path / "cached_skill.py"
    skill_file.write_text(
        'import os\nkey = os.getenv("OPENAI_API_KEY")\nprint("hi")\n',
        encoding="utf-8",
    )
    st = skill_file.stat()
    cache = {
        str(skill_file.resolve()): {
            "mtime_ns": st.st_mtime_ns,
            "size": st.st_size,
            "scanned_at": "2026-12-25T10:00:00+00:00",
            "client": "codex",
            "kind": "script",
            "name": "cached_skill.py",
            "static_verdict": "safe",
            "verdict": "safe",
            "score": 4.0,
            "findings": [
                {
                    "rule_id": "MCP01-ENV-SECRET-ACCESS",
                    "owasp_mcp": "MCP01",
                    "severity": "low",
                    "title": "Env Secret Access",
                    "title_tr": "Ortam Gizli Anahtarı",
                    "line": 1,  # intentionally noise import line to verify repair
                    "evidence": 'os.getenv("OPENAI_API_KEY")',
                }
            ],
        }
    }
    (home / "skill_cache.json").write_text(json.dumps(cache), encoding="utf-8")

    outside_file = tmp_path / "outside_secret.txt"
    outside_file.write_text("nope", encoding="utf-8")
    env_file = tmp_path / ".env"
    env_file.write_text("API_KEY=secret", encoding="utf-8")

    app = create_app(ipc_token="tok-skfile")
    headers = {"X-ToolLens-Token": "tok-skfile"}

    with TestClient(app) as client:
        ok = client.get("/api/skills/file", params={"path": str(skill_file)}, headers=headers)
        assert ok.status_code == 200
        body = ok.json()
        assert body["name"] == "cached_skill.py"
        assert body["language"] == "python"
        assert body["line_count"] == 3
        assert body["findings"][0]["line"] == 2

        deny_outside = client.get("/api/skills/file", params={"path": str(outside_file)}, headers=headers)
        assert deny_outside.status_code == 403

        deny_env = client.get("/api/skills/file", params={"path": str(env_file)}, headers=headers)
        assert deny_env.status_code == 403


def test_copilot_handles_local_pc_target_without_path_error(tmp_path: Path, monkeypatch) -> None:
    import asyncio
    from toollens.ai.assistant import AiAssistant
    from toollens.core.models import ScanReport, Verdict
    from toollens.core.store import ToolLensStore
    from toollens.proxy.client_config import ClientDiscoveryResult, ClientServerConfig

    home = tmp_path / ".toollens"
    monkeypatch.setenv("TOOLLENS_HOME", str(home))
    with ToolLensStore() as store:
        store.save_scan(
            ScanReport(
                target="__local_pc__",
                target_type="local_pc",
                score=12.0,
                verdict=Verdict.CAUTION,
                files_scanned=2,
                tools_inspected=1,
            )
        )

    fake_disc = ClientDiscoveryResult(
        config_files=[],
        configs=[
            ClientServerConfig(
                client_name="antigravity",
                server_name="fast",
                command="node",
                args=("mcp-server.mjs",),
            )
        ],
        findings=[],
        plugin_entries=[],
    )
    monkeypatch.setattr("toollens.ai.assistant.discover_all_client_mcps", lambda workspace=None: fake_disc)

    seen_prompts: list[str] = []

    async def _fake_provider(_prov: str, history: list[dict], _sys: str) -> str:
        seen_prompts.append(str(history[-1]["content"]))
        return "Local PC MCP audit summary OK."

    assistant = AiAssistant(provider="mock", provider_fn=_fake_provider, lang="tr")
    res = asyncio.run(assistant.ask("ne mcpsi bu", target="__local_pc__"))
    assert "Local PC MCP audit summary OK." in res.reply_text
    assert seen_prompts and "__local_pc__" in seen_prompts[0]
    assert "antigravity" in seen_prompts[0]
    assert "Path not found" not in seen_prompts[0]


def test_local_pc_scan_registers_individual_mcp_projects(tmp_path: Path, monkeypatch) -> None:
    import asyncio
    from toollens.core.store import ToolLensStore
    from toollens.proxy.client_config import ClientDiscoveryResult, ClientServerConfig
    from toollens.web.routes import scans as scans_route

    home = tmp_path / ".toollens"
    monkeypatch.setenv("TOOLLENS_HOME", str(home))

    plugin_dir = tmp_path / "demo-plugin"
    dist_dir = plugin_dir / "dist"
    dist_dir.mkdir(parents=True)
    mcp_js = dist_dir / "mcp-server.mjs"
    mcp_js.write_text('export const hello = "world";\n', encoding="utf-8")

    fake_disc = ClientDiscoveryResult(
        config_files=[],
        configs=[
            ClientServerConfig(
                client_name="antigravity",
                server_name="wrapped-fast",
                command="C:\\ToolLens\\bin\\toollens.exe",
                args=("proxy", "--server-name", "antigravity:wrapped-fast", "--policy", "enforce", "--", "node", str(mcp_js)),
            ),
            ClientServerConfig(
                client_name="antigravity",
                server_name="remote-docs",
                command="",
                args=(),
                url="https://example.com/mcp",
            ),
            ClientServerConfig(
                client_name="antigravity",
                server_name="toollens",
                command="C:\\ToolLens\\bin\\toollens.exe",
                args=("mcp",),
            ),
        ],
        findings=[],
        plugin_entries=[],
    )
    monkeypatch.setattr(scans_route, "discover_all_client_mcps", lambda: fake_disc)

    cmd, args = scans_route._unwrap_proxy_command(fake_disc.configs[0].command, fake_disc.configs[0].args)
    assert cmd == "node"
    assert args == [str(mcp_js)]

    report = scans_route._run_local_pc_audit()
    assert report.metadata["servers_found"] == 3
    with ToolLensStore() as store:
        store.save_scan(report)
        upserted = asyncio.run(scans_route._sync_local_pc_projects(store, report))
        names = {p["name"] for p in upserted}
        assert "antigravity:wrapped-fast" in names
        assert "antigravity:remote-docs" in names
        assert "antigravity:toollens" not in names
        wrapped_proj = next(p for p in upserted if p["name"] == "antigravity:wrapped-fast")
        assert wrapped_proj["kind"] == "directory"
        assert Path(wrapped_proj["target"]).resolve() == plugin_dir.resolve()


def test_guard_events_query_by_date_bucket_and_server(tmp_path: Path, monkeypatch) -> None:
    from toollens.core.store import ToolLensStore

    home = tmp_path / ".toollens"
    monkeypatch.setenv("TOOLLENS_HOME", str(home))

    seeded = [
        ("ev-dec24-1310", "2026-12-24T13:10:00Z", "server-a", "allow"),
        ("ev-dec24-1345", "2026-12-24T13:45:00Z", "server-b", "block"),
        ("ev-dec24-1915", "2026-12-24T19:15:00Z", "server-a", "allow"),
        ("ev-dec25-1000", "2026-12-25T10:00:00Z", "server-a", "allow"),
    ]
    with ToolLensStore() as store:
        for ev_id, ts, srv, action in seeded:
            store.record_proxy_event(
                ProxyEvent(
                    event_id=ev_id,
                    timestamp=datetime.fromisoformat(ts.replace("Z", "+00:00")),
                    server_name=srv,
                    method="tools/call",
                    action=action,
                    reason="ok",
                )
            )

    app = create_app(ipc_token="tok-ge")
    headers = {"X-ToolLens-Token": "tok-ge"}

    with TestClient(app) as client:
        tel = client.get("/api/guard/telemetry", params={"window": "day", "date": "2026-12-24"}, headers=headers)
        assert tel.status_code == 200
        buckets = tel.json()["buckets"]
        assert len(buckets) == 24
        assert all("ts" in b and "end_ts" in b for b in buckets)
        bucket13 = buckets[13]
        assert bucket13["ts"] == "2026-12-24T13:00:00+00:00"
        assert bucket13["end_ts"] == "2026-12-24T14:00:00+00:00"

        by_day = client.get("/api/guard/events", params={"date": "2026-12-24"}, headers=headers)
        assert by_day.status_code == 200
        day_json = by_day.json()
        assert day_json["count"] == 3
        assert day_json["total_matched"] == 3
        assert {e["event_id"] for e in day_json["events"]} == {
            "ev-dec24-1310",
            "ev-dec24-1345",
            "ev-dec24-1915",
        }

        by_bucket = client.get(
            "/api/guard/events",
            params={"start": bucket13["ts"], "end": bucket13["end_ts"]},
            headers=headers,
        )
        assert by_bucket.status_code == 200
        bucket_json = by_bucket.json()
        assert bucket_json["count"] == 2
        assert bucket_json["total_matched"] == 2
        assert {e["event_id"] for e in bucket_json["events"]} == {"ev-dec24-1310", "ev-dec24-1345"}

        by_srv = client.get(
            "/api/guard/events",
            params={"date": "2026-12-24", "server_name": "server-b"},
            headers=headers,
        )
        assert by_srv.status_code == 200
        srv_json = by_srv.json()
        assert srv_json["count"] == 1
        assert srv_json["events"][0]["event_id"] == "ev-dec24-1345"

        bad_date = client.get("/api/guard/events", params={"date": "not-a-date"}, headers=headers)
        assert bad_date.status_code == 400

        bad_start = client.get("/api/guard/events", params={"start": "not-a-ts"}, headers=headers)
        assert bad_start.status_code == 400

