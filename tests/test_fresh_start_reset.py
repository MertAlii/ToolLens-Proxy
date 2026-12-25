"""Tests for fresh-start skill cache gating, generation guards, and Guard/Factory reset."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient

from toollens.core.models import ProxyEvent
from toollens.core.store import ToolLensStore
from toollens.web.app import create_app
from toollens.web.routes import _skills_cache as skills_cache_mod
from toollens.web.routes._skills_cache import (
    get_cache_generation,
    get_skill_cache_path,
    reset_skill_cache,
    run_cached_discovery,
    save_cache_if_current,
    scan_changed_skills_if_needed,
)


def _make_event(
    event_id: str,
    *,
    server_name: str = "demo-srv",
    action: str = "block",
    timestamp: datetime | None = None,
) -> ProxyEvent:
    return ProxyEvent(
        event_id=event_id,
        timestamp=timestamp or datetime.now(timezone.utc),
        server_name=server_name,
        method="tools/call",
        tool_name="read_file",
        action=action,
        policy="enforce",
        reason="test event",
        risk_score=80.0,
        contract_hash="abc123",
    )


def test_scan_changed_skills_noop_when_cache_empty(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("TOOLLENS_HOME", str(tmp_path / "home"))
    skills_dir = tmp_path / "skills"
    skill_dir = skills_dir / "my-skill"
    skill_dir.mkdir(parents=True)
    (skill_dir / "SKILL.md").write_text("# My Skill\nSafe content.\n", encoding="utf-8")

    monkeypatch.setattr(
        skills_cache_mod,
        "discover_skill_and_plugin_roots",
        lambda workspace=None: [skills_dir],
    )

    assert not get_skill_cache_path().exists()
    rescanned = scan_changed_skills_if_needed()
    assert rescanned == 0
    assert not get_skill_cache_path().exists()


def test_scan_changed_skills_scans_changes_after_baseline(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("TOOLLENS_HOME", str(tmp_path / "home"))
    skills_dir = tmp_path / "skills"
    first_dir = skills_dir / "skill-a"
    first_dir.mkdir(parents=True)
    first_file = first_dir / "SKILL.md"
    first_file.write_text("# Skill A\nBaseline.\n", encoding="utf-8")

    monkeypatch.setattr(
        skills_cache_mod,
        "discover_skill_and_plugin_roots",
        lambda workspace=None: [skills_dir],
    )

    # Establish baseline cache manually.
    baseline = run_cached_discovery(force=True, refresh=True)
    assert baseline["rescanned_count"] == 1
    assert get_skill_cache_path().is_file()

    # No changes -> 0 rescanned.
    assert scan_changed_skills_if_needed() == 0

    # Add a new skill file -> detected and scanned.
    second_dir = skills_dir / "skill-b"
    second_dir.mkdir(parents=True)
    (second_dir / "SKILL.md").write_text("# Skill B\nNewly added.\n", encoding="utf-8")
    assert scan_changed_skills_if_needed() == 1

    # Modify the existing skill file -> detected and scanned.
    first_file.write_text("# Skill A\nModified content that changes size.\n", encoding="utf-8")
    assert scan_changed_skills_if_needed() == 1


def test_reset_skill_cache_blocks_stale_save_and_inflight_discovery(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("TOOLLENS_HOME", str(tmp_path / "home"))
    cache_path = get_skill_cache_path()
    cache_path.parent.mkdir(parents=True, exist_ok=True)
    cache_path.write_text(json.dumps({"old": {"verdict": "safe"}}), encoding="utf-8")

    old_gen = get_cache_generation()
    existed = reset_skill_cache()
    assert existed is True
    assert not cache_path.exists()
    assert get_cache_generation() == old_gen + 1

    # Stale write using pre-reset generation must not resurrect skill_cache.json.
    saved = save_cache_if_current({"old": {"verdict": "safe"}}, old_gen)
    assert saved is False
    assert not cache_path.exists()

    # Second reset when file is already gone returns False and still bumps generation.
    gen_before_second = get_cache_generation()
    assert reset_skill_cache() is False
    assert get_cache_generation() == gen_before_second + 1

    # Fresh write with current generation succeeds.
    current_gen = get_cache_generation()
    assert save_cache_if_current({"fresh": {"verdict": "safe"}}, current_gen) is True
    assert cache_path.is_file()

    # Mid-discovery reset prevents run_cached_discovery from overwriting/resurrecting cache.
    skills_dir = tmp_path / "skills"
    skill_dir = skills_dir / "inflight"
    skill_dir.mkdir(parents=True)
    skill_file = skill_dir / "SKILL.md"
    skill_file.write_text("# Inflight\nContent.\n", encoding="utf-8")

    real_scan_one = skills_cache_mod._scan_one

    def _reset_during_scan(path: Path, now_iso: str, st):
        entry = real_scan_one(path, now_iso, st)
        skills_cache_mod._CACHE_GENERATION += 1
        cache_path.unlink(missing_ok=True)
        return entry

    monkeypatch.setattr(skills_cache_mod, "_scan_one", _reset_during_scan)
    run_cached_discovery(paths=[skill_file], force=True)
    assert not cache_path.exists()


def test_delete_guard_events_clears_all_and_allows_historical_events(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("TOOLLENS_HOME", str(tmp_path))
    pins_path = tmp_path / "pins.json"
    pins_path.write_text('{"srv-a": {"contract_hash": "123"}}\n', encoding="utf-8")

    with ToolLensStore() as store:
        store.record_proxy_event(_make_event("ev-1", action="block"))
        store.record_proxy_event(_make_event("ev-2", action="allow"))

    app = create_app()
    # Run without lifespan background poller so _init_store() cannot race clear_published_ids()
    # (see poller race note reported for web/app.py).
    client = TestClient(app)
    app.state.web.mark_published("ev-1")
    app.state.web.mark_published("ev-2")
    assert app.state.web.was_published("ev-1") is True

    # Default DELETE /api/guard/events preserves pins.json.
    res = client.delete("/api/guard/events")
    assert res.status_code == 200
    assert res.json() == {"deleted": 2, "pins_cleared": False}
    assert app.state.web.was_published("ev-1") is False
    assert app.state.web.was_published("ev-2") is False
    assert pins_path.exists()

    with ToolLensStore() as store:
        assert store.list_proxy_events(include_synthetic=True) == []

    # Re-populate and delete with include_pins=true.
    with ToolLensStore() as store:
        store.record_proxy_event(_make_event("ev-3", action="block"))
    app.state.web.mark_published("ev-3")

    res_pins = client.delete("/api/guard/events?include_pins=true")
    assert res_pins.status_code == 200
    assert res_pins.json() == {"deleted": 1, "pins_cleared": True}
    assert app.state.web.was_published("ev-3") is False
    assert not pins_path.exists()

    # Inserting historical/demo events after clearing must remain visible (no cleared_at filter).
    old_ts = datetime.now(timezone.utc) - timedelta(days=30)
    with ToolLensStore() as store:
        store.record_proxy_event(_make_event("ev-demo-old", server_name="demo-history", action="block", timestamp=old_ts))

    status = client.get("/api/guard/status")
    assert status.status_code == 200
    body = status.json()
    assert body["events_count"] == 1
    assert body["recent_events"][0]["event_id"] == "ev-demo-old"


def test_factory_reset_clears_proxy_events_published_ids_and_bumps_cache_gen(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("TOOLLENS_HOME", str(tmp_path))
    cache_path = get_skill_cache_path()
    cache_path.parent.mkdir(parents=True, exist_ok=True)
    cache_path.write_text(json.dumps({"k": {"verdict": "safe"}}), encoding="utf-8")

    with ToolLensStore() as store:
        store.record_proxy_event(_make_event("ev-reset-1", action="block"))
        store.record_proxy_event(_make_event("ev-reset-2", action="allow"))

    gen_before = get_cache_generation()
    app = create_app()
    client = TestClient(app)
    app.state.web.mark_published("ev-reset-1")
    app.state.web.pending_approvals["ap-1"] = ("x", "y")
    app.state.web.notifications.push(
        kind="system_test",
        severity="info",
        title_tr="t",
        title_en="t",
        body_tr="b",
        body_en="b",
    )

    resp = client.post("/api/system/factory-reset", json={"confirm": True})
    assert resp.status_code == 200
    data = resp.json()
    assert data["reset"] is True
    assert data["deleted_rows"]["proxy_events"] == 2
    assert "skill_cache.json" in data["cleared_files"]
    assert not cache_path.exists()
    assert get_cache_generation() > gen_before
    assert app.state.web.was_published("ev-reset-1") is False
    assert app.state.web.pending_approvals == {}
    items, unread = app.state.web.notifications.list_items()
    assert items == []
    assert unread == 0

    with ToolLensStore() as store:
        assert store.list_proxy_events(include_synthetic=True) == []

    # Stale cache write using pre-reset generation is rejected.
    assert save_cache_if_current({"stale": {"verdict": "safe"}}, gen_before) is False
    assert not cache_path.exists()
