"""1-click installer for registering ToolLens (`toollens mcp`) in AI client configs + Guard telemetry."""

from __future__ import annotations

import copy
import difflib
import json
from collections.abc import Mapping, Sequence
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from toollens.proxy._config_io import (
    SUPPORTED_CLIENTS,
    ClientConfigTarget,
    atomic_write_bytes,
    create_backup,
    dump_toml,
    get_client_config_targets,
    load_structured_config,
    resolve_toollens_command,
)

MCP_SERVER_KEY = "toollens"
MCP_SERVER_TOOLS = ("scan_skill", "scan_mcp", "check_local_mcps", "get_guard_status")


def _build_snippets(cmd: str) -> dict[str, str]:
    json_snippet = json.dumps(
        {"mcpServers": {MCP_SERVER_KEY: {"command": cmd, "args": ["mcp"]}}},
        indent=2,
        ensure_ascii=False,
    )
    toml_snippet = dump_toml({"mcp_servers": {MCP_SERVER_KEY: {"command": cmd, "args": ["mcp"]}}}).strip()
    return {"json": json_snippet, "toml": toml_snippet}


def _has_toollens_entry(target: ClientConfigTarget) -> bool:
    if not target.path.is_file():
        return False
    try:
        _, data = load_structured_config(target)
    except Exception:
        return False
    srv_map = data.get(target.servers_key)
    if not isinstance(srv_map, dict):
        return False
    entry = srv_map.get(MCP_SERVER_KEY)
    if not isinstance(entry, dict):
        return False
    args = [str(a) for a in (entry.get("args") or [])]
    return bool(args and args[0] == "mcp") or (len(args) >= 3 and args[:3] == ["-m", "toollens.cli", "mcp"])


def _resolve_client_target(
    client_id: str,
    *,
    workspace: Path | None = None,
    home_dir: Path | None = None,
    appdata_dir: Path | None = None,
    platform: str | None = None,
) -> ClientConfigTarget:
    if client_id not in SUPPORTED_CLIENTS:
        raise ValueError(f"Unsupported client '{client_id}'. Supported: {', '.join(SUPPORTED_CLIENTS)}")
    for target in get_client_config_targets(
        home_dir=home_dir, appdata_dir=appdata_dir, workspace=workspace, platform=platform
    ):
        if target.client_name == client_id:
            return target
    raise ValueError(f"Client target not found: {client_id}")


def get_mcp_server_status(
    *,
    workspace: Path | None = None,
    home_dir: Path | None = None,
    appdata_dir: Path | None = None,
    platform: str | None = None,
) -> dict[str, Any]:
    """Return ToolLens MCP server command, snippets, tools, and install status across all 7 clients."""
    cmd = resolve_toollens_command()
    targets = get_client_config_targets(
        home_dir=home_dir, appdata_dir=appdata_dir, workspace=workspace, platform=platform
    )
    clients = [
        {
            "client_id": t.client_name,
            "path": str(t.path),
            "format": t.fmt,
            "exists": t.path.is_file(),
            "installed": _has_toollens_entry(t),
        }
        for t in targets
    ]
    return {
        "command": cmd,
        "args": ["mcp"],
        "tools": list(MCP_SERVER_TOOLS),
        "snippets": _build_snippets(cmd),
        "clients": clients,
    }


def install_toollens_mcp(
    client_id: str,
    *,
    apply: bool = True,
    workspace: Path | None = None,
    home_dir: Path | None = None,
    appdata_dir: Path | None = None,
    platform: str | None = None,
    toollens_bin: str | None = None,
) -> dict[str, Any]:
    """Atomically upsert `"toollens": {"command": ..., "args": ["mcp"]}` into a client config."""
    target = _resolve_client_target(
        client_id, workspace=workspace, home_dir=home_dir, appdata_dir=appdata_dir, platform=platform
    )
    cmd = toollens_bin if toollens_bin is not None else resolve_toollens_command()
    if target.path.is_file():
        raw_before, data = load_structured_config(target)
    else:
        raw_before, data = "", {}

    updated = copy.deepcopy(data)
    srv_map = updated.get(target.servers_key)
    if not isinstance(srv_map, dict):
        srv_map = {}
        updated[target.servers_key] = srv_map

    desired = {"command": cmd, "args": ["mcp"]}
    if srv_map.get(MCP_SERVER_KEY) == desired:
        return {
            "client_id": client_id,
            "path": str(target.path),
            "changed": False,
            "applied": False,
            "installed": True,
            "backup_path": None,
            "diff": "",
        }

    srv_map[MCP_SERVER_KEY] = desired
    after_text = (
        dump_toml(updated)
        if target.fmt == "toml"
        else json.dumps(updated, indent=2, ensure_ascii=False) + "\n"
    )
    diff = "".join(
        difflib.unified_diff(
            raw_before.splitlines(keepends=True),
            after_text.splitlines(keepends=True),
            fromfile=f"a/{target.path.name}",
            tofile=f"b/{target.path.name}",
        )
    )
    backup_path: Path | None = None
    if apply:
        if target.path.is_file():
            backup_path = create_backup(target.path)
        atomic_write_bytes(target.path, after_text.encode("utf-8"))

    return {
        "client_id": client_id,
        "path": str(target.path),
        "changed": True,
        "applied": apply,
        "installed": True if apply else _has_toollens_entry(target),
        "backup_path": str(backup_path) if backup_path else None,
        "diff": diff,
    }


def uninstall_toollens_mcp(
    client_id: str,
    *,
    apply: bool = True,
    workspace: Path | None = None,
    home_dir: Path | None = None,
    appdata_dir: Path | None = None,
    platform: str | None = None,
) -> dict[str, Any]:
    """Remove only the `"toollens"` MCP server entry from a client config with timestamped backup."""
    target = _resolve_client_target(
        client_id, workspace=workspace, home_dir=home_dir, appdata_dir=appdata_dir, platform=platform
    )
    if not target.path.is_file():
        return {
            "client_id": client_id,
            "path": str(target.path),
            "changed": False,
            "applied": False,
            "installed": False,
            "backup_path": None,
            "diff": "",
        }

    raw_before, data = load_structured_config(target)
    updated = copy.deepcopy(data)
    srv_map = updated.get(target.servers_key)
    if not isinstance(srv_map, dict) or MCP_SERVER_KEY not in srv_map:
        return {
            "client_id": client_id,
            "path": str(target.path),
            "changed": False,
            "applied": False,
            "installed": False,
            "backup_path": None,
            "diff": "",
        }

    del srv_map[MCP_SERVER_KEY]
    after_text = (
        dump_toml(updated)
        if target.fmt == "toml"
        else json.dumps(updated, indent=2, ensure_ascii=False) + "\n"
    )
    diff = "".join(
        difflib.unified_diff(
            raw_before.splitlines(keepends=True),
            after_text.splitlines(keepends=True),
            fromfile=f"a/{target.path.name}",
            tofile=f"b/{target.path.name}",
        )
    )
    backup_path: Path | None = None
    if apply:
        backup_path = create_backup(target.path)
        atomic_write_bytes(target.path, after_text.encode("utf-8"))

    return {
        "client_id": client_id,
        "path": str(target.path),
        "changed": True,
        "applied": apply,
        "installed": False if apply else True,
        "backup_path": str(backup_path) if backup_path else None,
        "diff": diff,
    }


def _parse_event_ts(raw_ts: Any) -> datetime:
    if isinstance(raw_ts, datetime):
        return raw_ts if raw_ts.tzinfo else raw_ts.replace(tzinfo=timezone.utc)
    if isinstance(raw_ts, str):
        try:
            dt = datetime.fromisoformat(raw_ts.replace("Z", "+00:00"))
            return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        except ValueError:
            pass
    return datetime.now(timezone.utc)


def compute_guard_telemetry(
    events: Sequence[Any],
    *,
    window: str = "60s",
    date: str | None = None,
    include_synthetic: bool = False,
    pinned_names: set[str] | None = None,
    wrapped_servers: Sequence[Mapping[str, Any]] = (),
    now: datetime | None = None,
) -> dict[str, Any]:
    """Build time-series telemetry, historical calendar day map, and active server summary."""
    end_dt = now or datetime.now(timezone.utc)
    selected_date: str | None = None

    if date:
        parsed_day = datetime.strptime(date, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        selected_date = parsed_day.strftime("%Y-%m-%d")
        eff_window = "day"
        bucket_count = 24
        total_sec = 86400.0
        step_sec = 3600.0
        start_dt = parsed_day
    elif window == "day":
        parsed_day = end_dt.replace(hour=0, minute=0, second=0, microsecond=0)
        selected_date = parsed_day.strftime("%Y-%m-%d")
        eff_window = "day"
        bucket_count = 24
        total_sec = 86400.0
        step_sec = 3600.0
        start_dt = parsed_day
    elif window == "7d":
        eff_window = "7d"
        bucket_count = 7
        total_sec = 7.0 * 86400.0
        step_sec = 86400.0
        start_dt = (end_dt - timedelta(days=6)).replace(hour=0, minute=0, second=0, microsecond=0)
    elif window == "24h":
        eff_window = "24h"
        bucket_count = 24
        total_sec = 86400.0
        step_sec = total_sec / bucket_count
        start_dt = end_dt - timedelta(seconds=total_sec)
    else:
        eff_window = "60s"
        bucket_count = 24
        total_sec = 60.0
        step_sec = total_sec / bucket_count
        start_dt = end_dt - timedelta(seconds=total_sec)

    buckets: list[dict[str, Any]] = []
    for idx in range(bucket_count):
        b_dt = start_dt + timedelta(seconds=idx * step_sec)
        if eff_window == "7d":
            label = b_dt.strftime("%d.%m")
        elif eff_window in ("24h", "day"):
            label = b_dt.strftime("%H:%M")
        else:
            label = b_dt.strftime("%H:%M:%S")
        buckets.append(
            {
                "ts": b_dt.isoformat(),
                "end_ts": (b_dt + timedelta(seconds=step_sec)).isoformat(),
                "label": label,
                "allowed": 0,
                "blocked": 0,
                "hitl": 0,
                "synthetic": 0,
            }
        )

    real_allowed = real_blocked = real_hitl = synthetic_total = 0
    window_allowed = window_blocked = window_hitl = 0
    calendar_days: dict[str, dict[str, int]] = {}
    servers_acc: dict[str, dict[str, Any]] = {}
    pins_set = pinned_names or set()

    for srv in wrapped_servers:
        sname = str(srv.get("server_name") or "")
        if not sname:
            continue
        servers_acc.setdefault(
            sname,
            {
                "server_name": sname,
                "allowed": 0,
                "blocked": 0,
                "pinned": sname in pins_set or any(p.endswith(f":{sname}") for p in pins_set),
                "last_seen": None,
                "wrapped": bool(srv.get("wrapped", False)),
            },
        )

    for ev in events:
        meta = getattr(ev, "metadata", None) or {}
        is_syn = meta.get("synthetic") is True or str(getattr(ev, "server_name", "")) == "live-test-server"
        ev_dt = _parse_event_ts(getattr(ev, "timestamp", None))
        action = str(getattr(ev, "action", ""))
        is_hitl = "hitl_decision" in meta

        if is_syn:
            synthetic_total += 1
            if include_synthetic:
                day_key = ev_dt.strftime("%Y-%m-%d")
                drec = calendar_days.setdefault(day_key, {"allowed": 0, "blocked": 0, "hitl": 0, "total": 0})
                drec["total"] += 1
                if action in ("allow", "pin_tofu"):
                    drec["allowed"] += 1
                elif action == "block":
                    drec["blocked"] += 1
                if is_hitl:
                    drec["hitl"] += 1
        else:
            day_key = ev_dt.strftime("%Y-%m-%d")
            drec = calendar_days.setdefault(day_key, {"allowed": 0, "blocked": 0, "hitl": 0, "total": 0})
            if action in ("allow", "pin_tofu"):
                real_allowed += 1
                drec["allowed"] += 1
                drec["total"] += 1
            elif action == "block":
                real_blocked += 1
                drec["blocked"] += 1
                drec["total"] += 1
            else:
                drec["total"] += 1
            if is_hitl:
                real_hitl += 1
                drec["hitl"] += 1

            sname = str(getattr(ev, "server_name", "default"))
            rec = servers_acc.setdefault(
                sname,
                {
                    "server_name": sname,
                    "allowed": 0,
                    "blocked": 0,
                    "pinned": sname in pins_set,
                    "last_seen": None,
                    "wrapped": False,
                },
            )
            if action in ("allow", "pin_tofu"):
                rec["allowed"] += 1
            elif action == "block":
                rec["blocked"] += 1
            iso = ev_dt.isoformat()
            if rec["last_seen"] is None or iso > rec["last_seen"]:
                rec["last_seen"] = iso

        offset = (ev_dt - start_dt).total_seconds()
        in_window = (0.0 <= offset < total_sec) if eff_window in ("day", "7d") else (0.0 <= offset <= total_sec)
        if in_window:
            idx = min(bucket_count - 1, int(offset / step_sec))
            if is_syn:
                if include_synthetic:
                    buckets[idx]["synthetic"] += 1
            else:
                if is_hitl:
                    buckets[idx]["hitl"] += 1
                    window_hitl += 1
                if action in ("allow", "pin_tofu"):
                    buckets[idx]["allowed"] += 1
                    window_allowed += 1
                elif action == "block":
                    buckets[idx]["blocked"] += 1
                    window_blocked += 1

    active_servers = sorted(
        servers_acc.values(),
        key=lambda s: (-(s["blocked"] + s["allowed"]), not s["wrapped"], s["server_name"]),
    )
    available_dates = sorted(calendar_days.keys(), reverse=True)
    return {
        "window": eff_window,
        "selected_date": selected_date,
        "real_total": real_allowed + real_blocked,
        "real_allowed": real_allowed,
        "real_blocked": real_blocked,
        "real_hitl": real_hitl,
        "window_total": window_allowed + window_blocked,
        "window_allowed": window_allowed,
        "window_blocked": window_blocked,
        "window_hitl": window_hitl,
        "synthetic_total": synthetic_total,
        "buckets": buckets,
        "calendar_days": calendar_days,
        "available_dates": available_dates,
        "active_servers": active_servers,
    }
