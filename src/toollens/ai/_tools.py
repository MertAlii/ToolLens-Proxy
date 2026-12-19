"""Extended read-only and mutating Copilot tool handlers (keeps assistant.py concise)."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from toollens.core.config import get_toollens_dir
from toollens.core.store import ToolLensStore
from toollens.proxy._config_io import is_already_wrapped, needs_wrapper_repair
from toollens.proxy.client_config import (
    discover_all_client_mcps,
    get_client_config_targets,
    get_plugin_mcp_targets,
    wrap_client_config,
)
from toollens.proxy.guardrails import VALID_POLICIES
from toollens.proxy.live_test import run_live_proxy_attack_test
from toollens.proxy.pins import PinStore

_BLOCKED_PATH_PARTS = frozenset({".ssh", ".aws", ".gnupg", ".kube", ".azure", ".gcloud"})


def _is_synthetic_event(ev: Any) -> bool:
    meta = getattr(ev, "metadata", None) or {}
    if meta.get("synthetic") is True:
        return True
    return str(getattr(ev, "server_name", "")) == "live-test-server"
_BLOCKED_FILENAME_RE = re.compile(
    r"(?:^\.env(?:\..+)?$|id_rsa|id_ed25519|id_ecdsa|credentials|web_settings\.json|secrets?\.json|\.pem$|\.key$|\.pfx$|\.p12$)",
    re.IGNORECASE,
)


def _is_sensitive_path(path: Path) -> bool:
    for part in path.parts:
        if part.lower() in _BLOCKED_PATH_PARTS:
            return True
    return bool(_BLOCKED_FILENAME_RE.search(path.name))


def exec_get_guard_status(workspace: Path | None = None) -> dict[str, Any]:
    from toollens.web.state import load_web_settings

    settings = load_web_settings()
    pins = PinStore().list_pins()
    disc = discover_all_client_mcps(workspace=workspace)
    wrapped_cnt = sum(1 for c in disc.configs if is_already_wrapped(c.command, c.args))
    wrappable_stdio = sum(1 for c in disc.configs if bool(c.command))
    remote_cnt = sum(1 for c in disc.configs if not c.command and bool(c.url))
    repair_needed = sum(1 for c in disc.configs if needs_wrapper_repair(c.command, c.args))
    with ToolLensStore() as store:
        events = store.list_proxy_events(limit=100, include_synthetic=True)
    real = [e for e in events if not _is_synthetic_event(e)]
    blocked = sum(1 for e in real if e.action == "block")
    allowed = sum(1 for e in real if e.action == "allow")
    return {
        "policy": settings.proxy_policy,
        "dlp_mode": settings.dlp_mode,
        "pins_count": len(pins),
        "wrapped_servers_count": wrapped_cnt,
        "wrappable_servers_count": wrappable_stdio,
        "remote_servers_count": remote_cnt,
        "repair_needed_count": repair_needed,
        "total_servers_count": len(disc.configs),
        "real_events_count": len(real),
        "real_allowed_count": allowed,
        "real_blocked_count": blocked,
        "synthetic_count": len(events) - len(real),
        "recent_events": [
            {
                "server_name": e.server_name,
                "method": e.method,
                "tool_name": e.tool_name,
                "action": e.action,
                "reason": (e.reason or "")[:140],
                "ts": str(e.timestamp),
            }
            for e in real[:10]
        ],
    }


def exec_get_proxy_events(args: dict[str, Any]) -> dict[str, Any]:
    limit = max(1, min(int(args.get("limit") or 20), 50))
    action_filter = str(args.get("action") or "").strip().lower()
    server_filter = str(args.get("server_name") or "").strip().lower()
    with ToolLensStore() as store:
        all_events = store.list_proxy_events(limit=200, include_synthetic=False)
    filtered = []
    for ev in all_events:
        if _is_synthetic_event(ev):
            continue
        if action_filter and str(ev.action).lower() != action_filter:
            continue
        if server_filter and server_filter not in str(ev.server_name).lower():
            continue
        filtered.append(
            {
                "server_name": ev.server_name,
                "method": ev.method,
                "tool_name": ev.tool_name,
                "action": ev.action,
                "reason": (ev.reason or "")[:180],
                "rule_ids": [f.rule_id for f in (ev.findings or [])],
                "ts": str(ev.timestamp),
            }
        )
        if len(filtered) >= limit:
            break
    return {"events": filtered, "count": len(filtered)}


def exec_list_pins() -> dict[str, Any]:
    pins = PinStore().list_pins()
    items = [
        {
            "server_name": p.server_name,
            "contract_hash": (p.contract_hash or "")[:12],
            "tools_count": len(p.tool_hashes or {}),
            "updated_at": str(getattr(p, "updated_at", "") or getattr(p, "pinned_at", "")),
        }
        for p in pins
    ]
    return {"pins": items, "count": len(items)}


def exec_get_benchmark_summary() -> dict[str, Any]:
    candidates = [
        get_toollens_dir() / "benchmark_latest.json",
        Path(__file__).resolve().parents[3] / "docs" / "benchmark_results.json",
    ]
    for path in candidates:
        if path.is_file():
            try:
                data = json.loads(path.read_text(encoding="utf-8"))
                metrics = data.get("metrics") or data.get("overall") or data
                return {
                    "status": "ok",
                    "source": path.name,
                    "metrics": {
                        k: metrics.get(k)
                        for k in ("total_cases", "precision", "recall", "f1", "fpr", "tp", "fp", "tn", "fn")
                        if k in metrics
                    },
                    "ablation": data.get("ablation"),
                }
            except (OSError, json.JSONDecodeError):
                continue
    return {
        "status": "not_run",
        "message": "No saved benchmark summary found yet. Run `toollens bench` or open Benchmark tab.",
    }


def exec_inspect_file_snippet(args: dict[str, Any]) -> dict[str, Any]:
    raw_path = str(args.get("path") or "").strip()
    if not raw_path:
        return {"error": "path is required"}
    try:
        target = Path(raw_path).expanduser().resolve()
    except OSError as exc:
        return {"error": f"Invalid path: {exc}"}
    if _is_sensitive_path(target):
        return {"error": "Blocked: sensitive credential/secret file cannot be read."}
    if not target.is_file():
        return {"error": f"File not found: {raw_path}"}
    start_line = max(1, int(args.get("start_line") or 1))
    end_line = max(start_line, min(int(args.get("end_line") or (start_line + 40)), start_line + 59))
    try:
        lines = target.read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError as exc:
        return {"error": f"Cannot read file: {exc}"}
    excerpt_lines = [
        f"{idx}: {lines[idx - 1]}"
        for idx in range(start_line, min(end_line, len(lines)) + 1)
    ]
    excerpt = "\n".join(excerpt_lines)[:4000]
    return {
        "path": str(target),
        "start_line": start_line,
        "end_line": min(end_line, len(lines)),
        "total_lines": len(lines),
        "snippet": excerpt,
    }


async def exec_run_live_attack_test() -> dict[str, Any]:
    res = await run_live_proxy_attack_test()
    return {
        "passed": res.passed,
        "rug_pull_code": res.rug_pull_code,
        "injection_code": res.injection_code,
        "dlp_code": res.dlp_code,
        "details": res.details,
        "synthetic": True,
    }


def exec_wrap_all_clients(args: dict[str, Any], workspace: Path | None = None) -> dict[str, Any]:
    ws = Path(args["workspace"]) if args.get("workspace") else workspace
    policy = str(args.get("policy") or "auto")
    if policy != "auto" and policy not in VALID_POLICIES:
        policy = "enforce"
    targets = [t for t in get_client_config_targets(workspace=ws) if t.path.is_file()]
    targets.extend(t for _pname, t in get_plugin_mcp_targets() if t.path.is_file())
    wrapped_clients: list[str] = []
    wrapped_servers: list[str] = []
    seen: set[Path] = set()
    for target in targets:
        resolved = target.path.resolve()
        if resolved in seen:
            continue
        seen.add(resolved)
        res = wrap_client_config(target, policy=policy, apply=True, workspace=ws)
        if res.applied and res.wrapped_servers:
            if res.client_name not in wrapped_clients:
                wrapped_clients.append(res.client_name)
            wrapped_servers.extend(res.wrapped_servers)
    return {
        "wrapped_clients": wrapped_clients,
        "wrapped_servers": wrapped_servers,
        "count": len(wrapped_servers),
        "restart_required": bool(wrapped_servers),
    }


def exec_set_guard_policy(args: dict[str, Any]) -> dict[str, Any]:
    from toollens.web.state import WebSettingsPatch, save_web_settings

    policy = str(args.get("policy") or "").strip().lower()
    if policy not in VALID_POLICIES:
        return {"error": f"Unsupported policy '{policy}'. Allowed: {', '.join(sorted(VALID_POLICIES))}"}
    updated = save_web_settings(WebSettingsPatch(proxy_policy=policy))  # type: ignore[arg-type]
    return {"policy": updated.proxy_policy, "ok": True}
