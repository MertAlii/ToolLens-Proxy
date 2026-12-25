"""Live Proxy Guard status, policy, 7-client wrap/restore, pins, live-test, and SSE."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from dataclasses import asdict, is_dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from toollens.core.config import ProxyPolicy, get_pins_path
from toollens.core.store import ToolLensStore
from toollens.proxy.client_config import (
    SUPPORTED_CLIENTS,
    discover_all_client_mcps,
    get_client_config_targets,
    get_plugin_mcp_targets,
    unwrap_client_config,
    wrap_client_config,
)
from toollens.proxy.guardrails import VALID_POLICIES
from toollens.proxy.live_test import run_live_proxy_attack_test
from toollens.proxy.mcp_install import (
    _parse_event_ts,
    compute_guard_telemetry,
    get_mcp_server_status,
    install_toollens_mcp,
    uninstall_toollens_mcp,
)
from toollens.proxy.pins import PinStore
from toollens.proxy._config_io import is_already_wrapped, is_toollens_mcp_self, needs_wrapper_repair
from toollens.web.notifications import is_synthetic_proxy_event
from toollens.web.state import WebSettingsPatch, load_web_settings, save_web_settings

router = APIRouter(prefix="/api/guard", tags=["guard"])


class PolicyUpdateRequest(BaseModel):
    """Payload for PUT /api/guard/policy."""

    policy: ProxyPolicy


class ClientActionRequest(BaseModel):
    """Optional workspace/policy override for client diff/wrap/restore."""

    policy: ProxyPolicy | Literal["auto"] | None = None
    workspace: str | None = None
    include_remote: bool = False


class HitlDecisionRequest(BaseModel):
    """Payload for POST /api/guard/hitl/{approval_id}/decide."""

    decision: Literal["allow", "deny"]


class ApprovePinHashRequest(BaseModel):
    """Payload for POST /api/guard/pins/{server_name}/approve."""

    contract_hash: str


def _get_hitl_store() -> Any:
    """Lazily instantiate HitlApprovalStore from toollens.proxy.hitl."""
    from toollens.proxy.hitl import HitlApprovalStore

    return HitlApprovalStore()


def _serialize_hitl_item(item: Any) -> dict[str, Any]:
    if isinstance(item, dict):
        return item
    if hasattr(item, "model_dump"):
        return item.model_dump(mode="json")
    if is_dataclass(item):
        return asdict(item)
    return dict(item)


def _is_trifecta_event(ev: Any) -> bool:
    if any(getattr(f, "rule_id", None) == "MCP10-LIVE-TRIFECTA" for f in (ev.findings or [])):
        return True
    meta_rules = (ev.metadata or {}).get("rule_ids") or []
    if "MCP10-LIVE-TRIFECTA" in meta_rules:
        return True
    return "MCP10-LIVE-TRIFECTA" in (ev.reason or "")


def _resolve_target(client_id: str, workspace: str | None = None) -> Any:
    if client_id not in SUPPORTED_CLIENTS:
        raise HTTPException(status_code=404, detail=f"Unknown client '{client_id}'")
    ws = Path(workspace) if workspace else None
    for t in get_client_config_targets(workspace=ws):
        if t.client_name == client_id:
            return t
    raise HTTPException(status_code=404, detail=f"Client target '{client_id}' not found")


@router.get("/status")
async def guard_status(workspace: str | None = None) -> dict[str, Any]:
    """Return active proxy policy, pin count, real vs synthetic counts, and recent proxy events."""
    settings = load_web_settings()
    pins = PinStore().list_pins()
    ws = Path(workspace) if workspace else None
    disc = discover_all_client_mcps(workspace=ws)
    wrapped_cnt = sum(1 for c in disc.configs if is_already_wrapped(c.command, c.args))
    wrappable_stdio_cnt = sum(
        1 for c in disc.configs if bool(c.command) and not is_toollens_mcp_self(c.command, c.args)
    )
    remote_cnt = sum(1 for c in disc.configs if not c.command and bool(c.url))
    repair_needed_cnt = sum(1 for c in disc.configs if needs_wrapper_repair(c.command, c.args))
    healthy_wrapped_cnt = sum(
        1 for c in disc.configs if is_already_wrapped(c.command, c.args) and not needs_wrapper_repair(c.command, c.args)
    )
    with ToolLensStore() as store:
        all_events = store.list_proxy_events(limit=200, include_synthetic=True)
    real_events = [e for e in all_events if not is_synthetic_proxy_event(e)]
    synthetic_cnt = len(all_events) - len(real_events)
    real_blocked = sum(1 for e in real_events if e.action == "block")
    real_allowed = sum(1 for e in real_events if e.action in ("allow", "pin_tofu"))
    trifecta_alerts = sum(1 for e in real_events if _is_trifecta_event(e))
    return {
        "policy": settings.proxy_policy,
        "dlp_mode": settings.dlp_mode,
        "pins_count": len(pins),
        "events_count": len(real_events),
        "blocked_count": real_blocked,
        "allowed_count": real_allowed,
        "real_events_count": len(real_events),
        "real_blocked_count": real_blocked,
        "real_allowed_count": real_allowed,
        "synthetic_count": synthetic_cnt,
        "wrapped_servers_count": wrapped_cnt,
        "healthy_wrapped_count": healthy_wrapped_cnt,
        "wrappable_servers_count": wrappable_stdio_cnt,
        "remote_servers_count": remote_cnt,
        "repair_needed_count": repair_needed_cnt,
        "total_servers_count": len(disc.configs),
        "all_local_protected": (
            wrappable_stdio_cnt > 0 and healthy_wrapped_cnt >= wrappable_stdio_cnt and repair_needed_cnt == 0
        ),
        "trifecta_alerts": trifecta_alerts,
        "recent_events": [e.model_dump(mode="json") for e in real_events[:50]],
    }


@router.get("/telemetry")
async def guard_telemetry(
    window: Literal["60s", "24h", "7d", "day"] = "60s",
    date: str | None = None,
    include_synthetic: bool = False,
    workspace: str | None = None,
) -> dict[str, Any]:
    """Return time-series Guard telemetry, historical calendar day map, and active server summary."""
    clean_date: str | None = None
    if date is not None and date.strip():
        clean_date = date.strip()
        try:
            datetime.strptime(clean_date, "%Y-%m-%d")
        except ValueError as exc:
            raise HTTPException(
                status_code=400,
                detail="Invalid date format; expected YYYY-MM-DD",
            ) from exc
    ws = Path(workspace) if workspace else None
    pins = {p.server_name for p in PinStore().list_pins()}
    disc = discover_all_client_mcps(workspace=ws)
    wrapped_srvs = [
        {"server_name": f"{c.client_name}:{c.server_name}", "wrapped": is_already_wrapped(c.command, c.args)}
        for c in disc.configs
        if bool(c.command) and not is_toollens_mcp_self(c.command, c.args)
    ]
    with ToolLensStore() as store:
        events = store.list_proxy_events(limit=2000, include_synthetic=True)
    return compute_guard_telemetry(
        events,
        window=window,
        date=clean_date,
        include_synthetic=include_synthetic,
        pinned_names=pins,
        wrapped_servers=wrapped_srvs,
    )


@router.get("/mcp-server")
async def guard_mcp_server_status(workspace: str | None = None) -> dict[str, Any]:
    """Return ToolLens MCP server command, snippets, tools, and 7-client install status."""
    ws = Path(workspace) if workspace else None
    return get_mcp_server_status(workspace=ws)


@router.post("/mcp-server/install/{client_id}")
async def guard_mcp_server_install(client_id: str, workspace: str | None = None) -> dict[str, Any]:
    """1-click install ToolLens (`toollens mcp`) into an AI client's MCP configuration."""
    ws = Path(workspace) if workspace else None
    try:
        return install_toollens_mcp(client_id, apply=True, workspace=ws)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.delete("/mcp-server/install/{client_id}")
async def guard_mcp_server_uninstall(client_id: str, workspace: str | None = None) -> dict[str, Any]:
    """Remove only the `toollens` MCP server entry from an AI client's configuration."""
    ws = Path(workspace) if workspace else None
    try:
        return uninstall_toollens_mcp(client_id, apply=True, workspace=ws)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.put("/policy")
async def update_guard_policy(req: PolicyUpdateRequest) -> dict[str, Any]:
    """Persist updated proxy policy (enforce|audit|strict|hitl)."""
    if req.policy not in VALID_POLICIES:
        raise HTTPException(status_code=400, detail=f"Unsupported policy: {req.policy}")
    updated = save_web_settings(WebSettingsPatch(proxy_policy=req.policy))
    return {"policy": updated.proxy_policy}


@router.get("/clients")
async def guard_clients(workspace: str | None = None) -> dict[str, Any]:
    """List all 7 supported clients plus installed Antigravity/Claude plugin MCPs."""
    ws = Path(workspace) if workspace else None
    targets = get_client_config_targets(workspace=ws)
    disc = discover_all_client_mcps(workspace=ws)
    plugin_by_key = {(p.client_name, p.server_name, p.config_path): p.plugin_name for p in disc.plugin_entries}

    by_client: dict[str, list[dict[str, Any]]] = {c: [] for c in SUPPORTED_CLIENTS}
    all_servers: list[dict[str, Any]] = []
    for srv in disc.configs:
        is_self_mcp = is_toollens_mcp_self(srv.command, srv.args)
        wrapped = is_already_wrapped(srv.command, srv.args)
        needs_repair = needs_wrapper_repair(srv.command, srv.args)
        transport = "stdio" if srv.command else "remote"
        entry = {
            "client_id": srv.client_name,
            "plugin_name": plugin_by_key.get((srv.client_name, srv.server_name, srv.source_path)),
            "server_name": srv.server_name,
            "command": srv.command,
            "args": list(srv.args),
            "url": srv.url,
            "config_path": srv.source_path,
            "transport": transport,
            "is_self_mcp": is_self_mcp,
            "wrapped": wrapped,
            "needs_repair": needs_repair,
            "wrappable": bool(srv.command or srv.url) and not is_self_mcp,
            "wrappable_stdio": bool(srv.command) and not is_self_mcp,
        }
        by_client.setdefault(srv.client_name, []).append(entry)
        all_servers.append(entry)

    items = []
    for t in targets:
        servers = by_client.get(t.client_name, [])
        wrapped_count = sum(1 for s in servers if s["wrapped"])
        needs_repair_count = sum(1 for s in servers if s["needs_repair"])
        wrappable_stdio_count = sum(1 for s in servers if s["wrappable_stdio"])
        client_wrapped = (
            wrappable_stdio_count > 0
            and wrapped_count >= wrappable_stdio_count
            and needs_repair_count == 0
        )
        items.append(
            {
                "client_id": t.client_name,
                "path": str(t.path),
                "format": t.fmt,
                "exists": t.path.is_file() or bool(servers),
                "servers": servers,
                "server_count": len(servers),
                "wrapped": client_wrapped,
                "wrapped_count": wrapped_count,
                "needs_repair_count": needs_repair_count,
                "wrappable_stdio_count": wrappable_stdio_count,
            }
        )
    total_wrappable_stdio = sum(1 for s in all_servers if s["wrappable_stdio"])
    total_wrapped = sum(1 for s in all_servers if s["wrapped"])
    total_needs_repair = sum(1 for s in all_servers if s["needs_repair"])
    return {
        "clients": items,
        "all_servers": all_servers,
        "plugin_servers": [s for s in all_servers if s["plugin_name"]],
        "wrappable_servers_count": total_wrappable_stdio,
        "wrapped_servers_count": total_wrapped,
        "needs_repair_count": total_needs_repair,
        "remote_servers_count": sum(1 for s in all_servers if s["transport"] == "remote"),
        "all_local_protected": (
            total_wrappable_stdio > 0
            and total_wrapped >= total_wrappable_stdio
            and total_needs_repair == 0
        ),
        "findings": [f.model_dump(mode="json") for f in disc.findings],
    }


def _in_workspace(path_str: str | Path, ws: Path | None) -> bool:
    if ws is None:
        return True
    try:
        return Path(path_str).resolve().is_relative_to(ws.resolve())
    except OSError:
        return False


def _collect_action_targets(ws: Path | None) -> list[Any]:
    """Return existing config targets scoped strictly to `ws` when `ws` is provided."""
    if ws is not None:
        return [
            t
            for t in get_client_config_targets(workspace=ws)
            if t.path.is_file() and _in_workspace(t.path, ws)
        ]
    targets = [t for t in get_client_config_targets(workspace=None) if t.path.is_file()]
    targets.extend(t for _pname, t in get_plugin_mcp_targets() if t.path.is_file())
    return targets


@router.post("/clients/wrap-all")
async def wrap_all_clients(req: ClientActionRequest | None = None) -> dict[str, Any]:
    """Wrap all existing unprotected client and plugin MCP configs with backups."""
    ws = Path(req.workspace) if (req and req.workspace) else None
    policy = req.policy if (req and req.policy) else "auto"
    include_remote = bool(req.include_remote) if req else False
    targets = _collect_action_targets(ws)

    pre_disc = discover_all_client_mcps(workspace=ws)
    pre_configs = [c for c in pre_disc.configs if _in_workspace(c.source_path, ws)]
    already_wrapped_servers: list[str] = []
    skipped_remote_servers: list[str] = []
    for srv in pre_configs:
        label = f"{srv.client_name}:{srv.server_name}"
        if is_toollens_mcp_self(srv.command, srv.args):
            continue
        if is_already_wrapped(srv.command, srv.args) and not needs_wrapper_repair(srv.command, srv.args):
            already_wrapped_servers.append(label)
        elif not srv.command and srv.url and not include_remote:
            skipped_remote_servers.append(label)

    wrapped_clients: list[str] = []
    wrapped_servers: list[str] = []
    backups: list[str] = []
    errors: list[dict[str, str]] = []
    seen_paths: set[Path] = set()
    for target in targets:
        resolved = target.path.resolve()
        if resolved in seen_paths:
            continue
        seen_paths.add(resolved)
        try:
            res = wrap_client_config(
                target,
                policy=policy,
                apply=True,
                workspace=ws,
                include_remote=include_remote,
            )
        except Exception as exc:
            errors.append({
                "client_id": target.client_name,
                "path": str(target.path),
                "error": str(exc),
            })
            continue
        if res.applied and res.wrapped_servers:
            if res.client_name not in wrapped_clients:
                wrapped_clients.append(res.client_name)
            wrapped_servers.extend(res.wrapped_servers)
            if res.backup_path:
                backups.append(str(res.backup_path))

    post_disc = discover_all_client_mcps(workspace=ws)
    post_configs = [c for c in post_disc.configs if _in_workspace(c.source_path, ws)]
    total_protected_now = sum(
        1 for c in post_configs
        if is_already_wrapped(c.command, c.args) and not needs_wrapper_repair(c.command, c.args)
    )

    return {
        "wrapped_clients": wrapped_clients,
        "wrapped_servers": wrapped_servers,
        "already_wrapped_servers": already_wrapped_servers,
        "skipped_remote_servers": skipped_remote_servers,
        "errors": errors,
        "total_protected_now": total_protected_now,
        "backups": backups,
        "restart_notice_tr": (
            "Koruma etkinleştirildi. Değişikliklerin geçerli olması için etkilenen AI istemcilerini "
            "(Antigravity, Claude, Codex, Cursor vb.) yeniden başlatın."
        ),
        "restart_notice_en": (
            "Protection enabled. Restart affected AI clients "
            "(Antigravity, Claude, Codex, Cursor, etc.) for changes to take effect."
        ),
    }


@router.post("/clients/unwrap-all")
async def unwrap_all_clients(req: ClientActionRequest | None = None) -> dict[str, Any]:
    """Surgically unwrap all wrapped client and plugin MCP configs (scoped to workspace when given)."""
    ws = Path(req.workspace) if (req and req.workspace) else None
    targets = _collect_action_targets(ws)

    unwrapped_clients: list[str] = []
    unwrapped_paths: list[str] = []
    seen_paths: set[Path] = set()
    for target in targets:
        resolved = target.path.resolve()
        if resolved in seen_paths:
            continue
        seen_paths.add(resolved)
        res = unwrap_client_config(target, apply=True, workspace=ws)
        if res.applied and res.changed:
            if res.client_name not in unwrapped_clients:
                unwrapped_clients.append(res.client_name)
            unwrapped_paths.append(str(res.path))

    return {
        "unwrapped_clients": unwrapped_clients,
        "unwrapped_paths": unwrapped_paths,
        "count": len(unwrapped_paths),
    }


@router.post("/clients/{client_id}/diff")
async def diff_client(client_id: str, req: ClientActionRequest | None = None) -> dict[str, Any]:
    """Preview unified diff for wrapping a client's MCP config."""
    ws = Path(req.workspace) if (req and req.workspace) else None
    policy = req.policy if (req and req.policy) else "auto"
    include_remote = bool(req.include_remote) if req else False
    target = _resolve_target(client_id, req.workspace if req else None)
    if not target.path.is_file():
        raise HTTPException(status_code=404, detail=f"Config file does not exist: {target.path}")
    res = wrap_client_config(target, policy=policy, apply=False, workspace=ws, include_remote=include_remote)
    return {
        "client_id": res.client_name,
        "path": str(res.path),
        "changed": res.changed,
        "diff": res.diff,
        "wrapped_servers": res.wrapped_servers,
    }


@router.post("/clients/{client_id}/wrap")
async def wrap_client(client_id: str, req: ClientActionRequest | None = None) -> dict[str, Any]:
    """Atomically backup and wrap a client's stdio/remote MCP entries with ToolLens proxy."""
    ws = Path(req.workspace) if (req and req.workspace) else None
    policy = req.policy if (req and req.policy) else "auto"
    include_remote = bool(req.include_remote) if req else False
    target = _resolve_target(client_id, req.workspace if req else None)
    if not target.path.is_file():
        raise HTTPException(status_code=404, detail=f"Config file does not exist: {target.path}")
    res = wrap_client_config(target, policy=policy, apply=True, workspace=ws, include_remote=include_remote)
    return {
        "client_id": res.client_name,
        "path": str(res.path),
        "changed": res.changed,
        "applied": res.applied,
        "diff": res.diff,
        "backup_path": str(res.backup_path) if res.backup_path else None,
        "wrapped_servers": res.wrapped_servers,
    }


@router.post("/clients/{client_id}/restore")
async def restore_client(client_id: str, req: ClientActionRequest | None = None) -> dict[str, Any]:
    """1-click restore a client's MCP config from backup or unwrap proxy entries."""
    ws = Path(req.workspace) if (req and req.workspace) else None
    target = _resolve_target(client_id, req.workspace if req else None)
    if not target.path.is_file():
        raise HTTPException(status_code=404, detail=f"Config file does not exist: {target.path}")
    res = unwrap_client_config(target, apply=True, workspace=ws)
    return {
        "client_id": res.client_name,
        "path": str(res.path),
        "changed": res.changed,
        "applied": res.applied,
        "restored_from_backup": res.restored_from_backup,
        "diff": res.diff,
    }


@router.get("/pins")
async def list_pins() -> dict[str, Any]:
    """List all pinned MCP server contracts."""
    entries = PinStore().list_pins()
    return {"pins": [e.model_dump(mode="json") for e in entries], "count": len(entries)}


@router.post("/pins/{server_name}/approve")
async def approve_pin_hash(server_name: str, req: ApprovePinHashRequest) -> dict[str, Any]:
    """Approve an additional contract hash for a dynamic or upgraded MCP server."""
    clean_hash = req.contract_hash.strip()
    if not clean_hash:
        raise HTTPException(status_code=400, detail="contract_hash is required")
    entry = PinStore().approve_hash(server_name, clean_hash, approved_by="user")
    return {"approved": True, "pin": entry.model_dump(mode="json")}


@router.delete("/pins/{server_name}")
async def delete_pin(server_name: str) -> dict[str, Any]:
    """Remove a pinned contract by server_name."""
    removed = PinStore().remove_pin(server_name)
    if not removed:
        raise HTTPException(status_code=404, detail=f"Pin not found: {server_name}")
    return {"removed": True, "server_name": server_name}


@router.get("/hitl/pending")
async def list_hitl_pending() -> dict[str, Any]:
    """List pending HITL runtime tool-call approvals."""
    store = _get_hitl_store()
    pending = await asyncio.to_thread(store.list_pending)
    items = [_serialize_hitl_item(p) for p in pending]
    return {"approvals": items, "count": len(items)}


@router.post("/hitl/{approval_id}/decide")
async def decide_hitl_approval(approval_id: str, req: HitlDecisionRequest) -> dict[str, Any]:
    """Approve or deny a pending HITL runtime tool-call request."""
    store = _get_hitl_store()
    ok = await asyncio.to_thread(store.decide, approval_id, req.decision)
    if not ok:
        raise HTTPException(status_code=404, detail=f"Pending approval not found: {approval_id}")
    return {"approval_id": approval_id, "decision": req.decision, "ok": True}


@router.delete("/events")
async def clear_all_guard_events(
    request: Request,
    include_pins: bool = False,
) -> dict[str, Any]:
    """Delete all proxy events, clear published IDs, and optionally clear pins.json."""
    with ToolLensStore() as store:
        deleted = store.delete_all_proxy_events()
    request.app.state.web.clear_published_ids()
    if include_pins:
        pins_path = get_pins_path()
        if pins_path.exists():
            try:
                pins_path.unlink()
            except OSError:
                try:
                    pins_path.write_text("{}\n", encoding="utf-8")
                except OSError:
                    pass
    return {"deleted": deleted, "pins_cleared": include_pins}


@router.delete("/events/synthetic")
async def clear_synthetic_events() -> dict[str, int]:
    """Delete synthetic live-test rows from SQLite proxy_events."""
    with ToolLensStore() as store:
        deleted = store.delete_synthetic_proxy_events()
    return {"deleted": deleted}


@router.post("/live-test")
async def trigger_live_test(request: Request) -> dict[str, Any]:
    """Execute isolated live proxy attack test (-32099/-32098) and publish synthetic events to SSE only."""
    res = await run_live_proxy_attack_test()
    broker = request.app.state.web.broker
    synthetic_events = [
        ev.model_copy(update={"metadata": {**ev.metadata, "synthetic": True}})
        for ev in res.events
    ]
    for ev in reversed(synthetic_events):
        request.app.state.web.mark_published(ev.event_id)
        broker.publish(ev)
    return {
        "passed": res.passed,
        "rug_pull_code": res.rug_pull_code,
        "injection_code": res.injection_code,
        "dlp_code": res.dlp_code,
        "events_persisted": 0,
        "sse_events_received": res.sse_events_received,
        "details": res.details,
        "synthetic": True,
        "events": [{**e.model_dump(mode="json"), "synthetic": True} for e in synthetic_events],
    }


def _parse_iso_utc(raw: str, field_name: str) -> datetime:
    val = raw.strip()
    try:
        dt = datetime.fromisoformat(val.replace("Z", "+00:00"))
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid {field_name} timestamp; expected ISO-8601",
        ) from exc
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


@router.get("/events")
async def list_guard_events(
    date: str | None = None,
    start: str | None = None,
    end: str | None = None,
    server_name: str | None = None,
    include_synthetic: bool = False,
    limit: int = 200,
) -> dict[str, Any]:
    """Return ProxyEvent rows filtered by optional date, start/end ISO range, and server_name."""
    safe_limit = max(1, min(limit, 500))
    clean_date = date.strip() if date is not None and date.strip() else None
    start_dt = _parse_iso_utc(start, "start") if (start is not None and start.strip()) else None
    end_dt = _parse_iso_utc(end, "end") if (end is not None and end.strip()) else None

    if clean_date and (start_dt is None or end_dt is None):
        try:
            day_start = datetime.strptime(clean_date, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        except ValueError as exc:
            raise HTTPException(
                status_code=400,
                detail="Invalid date format; expected YYYY-MM-DD",
            ) from exc
        start_dt = day_start
        end_dt = day_start + timedelta(days=1)

    with ToolLensStore() as store:
        events = store.list_proxy_events(
            server_name=server_name or None,
            limit=2000,
            include_synthetic=include_synthetic,
        )

    matched = [
        ev
        for ev in events
        if (ev_dt := _parse_event_ts(ev.timestamp)) is not None
        and (start_dt is None or ev_dt >= start_dt)
        and (end_dt is None or ev_dt < end_dt)
    ]
    page = matched[:safe_limit]
    return {
        "events": [e.model_dump(mode="json") for e in page],
        "count": len(page),
        "total_matched": len(matched),
        "date": clean_date,
        "start": start_dt.isoformat() if start_dt else None,
        "end": end_dt.isoformat() if end_dt else None,
        "server_name": server_name,
    }


@router.get("/events/stream")
async def stream_guard_events(
    request: Request,
    limit: int | None = None,
    replay: int = 5,
) -> StreamingResponse:
    """Stream real ProxyEvent JSON records over Server-Sent Events (SSE) without replay races."""
    broker = request.app.state.web.broker
    safe_replay = max(0, min(replay, 50))

    async def _event_gen() -> AsyncIterator[str]:
        # Subscribe BEFORE reading SQLite replay so no events drop in the race window.
        queue = broker.subscribe()
        seen_ids: set[str] = set()
        try:
            yield ": connected\n\n"
            sent = 0
            if safe_replay > 0:
                def _load_recent() -> list[Any]:
                    with ToolLensStore() as store:
                        return list(reversed(store.list_proxy_events(limit=safe_replay)))

                recent = await asyncio.to_thread(_load_recent)
                for ev in recent:
                    seen_ids.add(ev.event_id)
                    yield f"event: proxy_event\ndata: {ev.model_dump_json()}\n\n"
                    sent += 1
                    if limit is not None and sent >= limit:
                        return
            while not await request.is_disconnected():
                try:
                    ev = await asyncio.wait_for(queue.get(), timeout=15.0)
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
                    continue
                if ev.event_id in seen_ids:
                    continue
                seen_ids.add(ev.event_id)
                yield f"event: proxy_event\ndata: {ev.model_dump_json()}\n\n"
                sent += 1
                if limit is not None and sent >= limit:
                    return
        finally:
            broker.unsubscribe(queue)

    return StreamingResponse(_event_gen(), media_type="text/event-stream")
