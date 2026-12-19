"""ToolLens MCP Server Mode (`toollens mcp`) — stdio JSON-RPC 2.0 security audit tools."""

from __future__ import annotations

import asyncio
import json
import sys
from collections.abc import Mapping
from pathlib import Path
from typing import Any

from toollens import __version__
from toollens.analyzers.orchestrator import scan_target
from toollens.analyzers.protocol import detect_target
from toollens.analyzers.skills_plugins import scan_skills_and_plugins
from toollens.core.models import Verdict
from toollens.core.scoring import compute_risk_score
from toollens.proxy.client_config import discover_all_client_mcps
from toollens.proxy._config_io import is_already_wrapped

SUPPORTED_PROTOCOL_VERSIONS = ("2025-03-26", "2024-11-05")

_TOOL_DEFINITIONS: list[dict[str, Any]] = [
    {
        "name": "scan_skill",
        "description": "Audit a local AI skill folder, SKILL.md file, or .zip bundle before installing it.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "path": {
                    "type": "string",
                    "description": "Local path to a skill directory, SKILL.md, rule/hook file, or .zip bundle.",
                }
            },
            "required": ["path"],
        },
        "annotations": {"readOnlyHint": True, "destructiveHint": False},
    },
    {
        "name": "scan_mcp",
        "description": (
            "Audit an MCP server repository, local directory, .zip archive, GitHub URL, or remote HTTP/SSE endpoint. "
            "Blocks arbitrary local stdio command execution for safety."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "target": {
                    "type": "string",
                    "description": "Local path, .zip archive, GitHub URL, or HTTP/SSE MCP URL.",
                }
            },
            "required": ["target"],
        },
        "annotations": {"readOnlyHint": True, "destructiveHint": False},
    },
    {
        "name": "check_local_mcps",
        "description": "Discover local AI client and plugin MCP servers, protection status, and cross-server risks.",
        "inputSchema": {
            "type": "object",
            "properties": {},
        },
        "annotations": {"readOnlyHint": True, "destructiveHint": False},
    },
    {
        "name": "get_guard_status",
        "description": "Return active ToolLens Guard policy, DLP mode, pin count, protected server counts, and recent real blocks.",
        "inputSchema": {
            "type": "object",
            "properties": {},
        },
        "annotations": {"readOnlyHint": True, "destructiveHint": False},
    },
]


def _public_verdict(verdict: Verdict) -> str:
    if verdict == Verdict.CRITICAL_RISK:
        return "DO_NOT_INSTALL"
    if verdict == Verdict.HIGH_RISK:
        return "HIGH_RISK"
    if verdict == Verdict.CAUTION:
        return "CAUTION"
    return "SAFE"


def _summary_pair(pub_verdict: str, finding_count: int) -> tuple[str, str]:
    if pub_verdict == "DO_NOT_INSTALL":
        return (
            f"Kritik güvenlik riski tespit edildi ({finding_count} bulgu). Kurulması önerilmez.",
            f"Critical security risk detected ({finding_count} finding(s)). Do not install.",
        )
    if pub_verdict == "HIGH_RISK":
        return (
            f"Yüksek riskli desenler bulundu ({finding_count} bulgu). Kurulum öncesi inceleyin.",
            f"High-risk patterns found ({finding_count} finding(s)). Review carefully before installing.",
        )
    if pub_verdict == "CAUTION":
        return (
            f"Dikkat gerektiren bulgular var ({finding_count} bulgu).",
            f"Caution advised ({finding_count} finding(s) found).",
        )
    return (
        "Bilinen kritik veya yüksek riskli bir tehdit bulunmadı.",
        "No known critical or high-risk threats detected.",
    )


def _tool_scan_skill(args: Mapping[str, Any]) -> dict[str, Any]:
    raw_path = str(args.get("path") or "").strip()
    if not raw_path:
        return {"error": "Missing required argument: 'path'"}
    target_path = Path(raw_path).expanduser()
    if not target_path.exists():
        return {"error": f"Path does not exist: {target_path}"}

    res = scan_skills_and_plugins([target_path], include_defaults=False)
    all_findings = [*res.skill_findings, *res.findings]
    score, verdict = compute_risk_score(all_findings, files_scanned=max(1, res.files_scanned))
    pub = _public_verdict(verdict)
    summary_tr, summary_en = _summary_pair(pub, len(all_findings))
    top_findings = [
        {
            "rule_id": f.rule_id,
            "severity": f.severity.value,
            "title": f.title,
            "title_tr": f.title_tr or f.title,
            "location": getattr(f, "skill_path", "") or getattr(f, "location", ""),
            "evidence": f.evidence,
        }
        for f in all_findings[:15]
    ]
    return {
        "path": str(target_path),
        "verdict": pub,
        "score": round(score, 1) if score is not None else 0.0,
        "files_scanned": res.files_scanned,
        "findings_count": len(all_findings),
        "summary_tr": summary_tr,
        "summary_en": summary_en,
        "top_findings": top_findings,
    }


async def _tool_scan_mcp(args: Mapping[str, Any]) -> dict[str, Any]:
    target = str(args.get("target") or "").strip()
    if not target:
        return {"error": "Missing required argument: 'target'"}
    spec = detect_target(target)
    if spec.target_type == "stdio_cmd":
        return {
            "error": (
                "Blocked: scan_mcp refuses arbitrary stdio command execution for safety. "
                "Provide a local directory, .zip archive, GitHub URL, or HTTP/SSE MCP URL."
            ),
            "blocked": True,
        }
    report = await scan_target(target, persist=False)
    all_findings = [*report.findings, *report.skill_findings]
    pub = _public_verdict(report.verdict)
    summary_tr, summary_en = _summary_pair(pub, len(all_findings))
    return {
        "target": target,
        "target_type": spec.target_type,
        "verdict": pub,
        "score": round(report.score, 1) if report.score is not None else 0.0,
        "files_scanned": report.files_scanned,
        "tools_inspected": report.tools_inspected,
        "findings_count": len(all_findings),
        "summary_tr": summary_tr,
        "summary_en": summary_en,
        "top_findings": [
            {
                "rule_id": f.rule_id,
                "severity": f.severity.value,
                "title": f.title,
                "title_tr": f.title_tr or f.title,
                "location": getattr(f, "skill_path", "") or getattr(f, "location", ""),
            }
            for f in all_findings[:15]
        ],
    }


def _tool_check_local_mcps() -> dict[str, Any]:
    disc = discover_all_client_mcps()
    servers = [
        {
            "client": c.client_name,
            "server": c.server_name,
            "command": c.command,
            "url": c.url,
            "protected": is_already_wrapped(c.command, c.args),
            "source_path": c.source_path,
        }
        for c in disc.configs
    ]
    plugins = [
        {
            "client": p.client_name,
            "plugin": p.plugin_name,
            "server": p.server_name,
            "protected": p.wrapped,
            "wrappable": p.wrappable,
        }
        for p in disc.plugin_entries
    ]
    graph_findings = [
        {"rule_id": f.rule_id, "severity": f.severity.value, "title": f.title}
        for f in (disc.graph_result.findings if disc.graph_result else ())
    ]
    return {
        "clients_detected": [t.client_name for t in disc.config_files],
        "servers_count": len(servers),
        "protected_count": sum(1 for s in servers if s["protected"]),
        "servers": servers,
        "plugins": plugins,
        "findings_count": len(disc.findings),
        "cross_server_risks": graph_findings,
    }


def _tool_get_guard_status() -> dict[str, Any]:
    from toollens.core.config import load_config
    from toollens.core.store import ToolLensStore
    from toollens.proxy.pins import PinStore

    cfg = load_config()
    pins = PinStore().list_pins()
    disc = discover_all_client_mcps()
    protected = sum(1 for c in disc.configs if is_already_wrapped(c.command, c.args))
    with ToolLensStore() as store:
        events = store.list_proxy_events(limit=200)
    real_events = [
        ev for ev in events
        if not ((ev.metadata or {}).get("synthetic") is True or ev.server_name == "live-test-server")
    ]
    real_blocks = [ev for ev in real_events if ev.action == "block"]
    real_allows = [ev for ev in real_events if ev.action == "allow"]
    return {
        "proxy_policy": str(cfg.proxy_policy),
        "dlp_mode": str(getattr(cfg, "dlp_mode", "block")),
        "pins_count": len(pins),
        "protected_servers_count": protected,
        "total_servers_count": len(disc.configs),
        "real_blocked_count": len(real_blocks),
        "real_allowed_count": len(real_allows),
        "recent_blocks": [
            {
                "event_id": ev.event_id,
                "timestamp": ev.timestamp.isoformat(),
                "server_name": ev.server_name,
                "method": ev.method,
                "tool_name": ev.tool_name,
                "reason": ev.reason,
                "rule_ids": [f.rule_id for f in ev.findings],
            }
            for ev in real_blocks[:5]
        ],
    }


def _jsonrpc_ok(msg_id: Any, result: dict[str, Any]) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": msg_id, "result": result}


def _jsonrpc_err(msg_id: Any, code: int, message: str) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": msg_id, "error": {"code": code, "message": message}}


async def handle_jsonrpc_message(msg: Any) -> dict[str, Any] | None:
    """Handle one JSON-RPC 2.0 request/notification for ToolLens MCP Server Mode."""
    if not isinstance(msg, Mapping):
        return _jsonrpc_err(None, -32600, "Invalid JSON-RPC request object")

    msg_id = msg.get("id")
    has_id = "id" in msg and msg_id is not None
    method = msg.get("method")
    if not isinstance(method, str) or not method:
        return _jsonrpc_err(msg_id, -32600, "Missing JSON-RPC method") if has_id else None

    # Notifications (no id) return None.
    if not has_id:
        return None

    params = msg.get("params") if isinstance(msg.get("params"), Mapping) else {}

    if method == "initialize":
        req_ver = str(params.get("protocolVersion") or SUPPORTED_PROTOCOL_VERSIONS[0])
        negotiated = req_ver if req_ver in SUPPORTED_PROTOCOL_VERSIONS else SUPPORTED_PROTOCOL_VERSIONS[0]
        return _jsonrpc_ok(
            msg_id,
            {
                "protocolVersion": negotiated,
                "capabilities": {"tools": {"listChanged": False}},
                "serverInfo": {"name": "toollens-mcp", "version": __version__},
                "instructions": (
                    "Use scan_skill, scan_mcp, and check_local_mcps to audit AI skills and MCP servers "
                    "for prompt injection, credential theft, rug-pull, and lethal trifecta risks."
                ),
            },
        )

    if method == "ping":
        return _jsonrpc_ok(msg_id, {})

    if method == "tools/list":
        return _jsonrpc_ok(msg_id, {"tools": _TOOL_DEFINITIONS})

    if method == "tools/call":
        name = str(params.get("name") or "")
        arguments = params.get("arguments") if isinstance(params.get("arguments"), Mapping) else {}
        try:
            if name == "scan_skill":
                payload = _tool_scan_skill(arguments)
            elif name == "scan_mcp":
                payload = await _tool_scan_mcp(arguments)
            elif name == "check_local_mcps":
                payload = _tool_check_local_mcps()
            elif name == "get_guard_status":
                payload = _tool_get_guard_status()
            else:
                return _jsonrpc_err(msg_id, -32602, f"Unknown tool: {name!r}")
        except Exception as exc:
            payload = {"error": str(exc)}
        is_err = bool(payload.get("error") or payload.get("blocked"))
        return _jsonrpc_ok(
            msg_id,
            {
                "content": [{"type": "text", "text": json.dumps(payload, ensure_ascii=False, indent=2)}],
                "structuredContent": payload,
                "isError": is_err,
            },
        )

    return _jsonrpc_err(msg_id, -32601, f"Method not found: {method}")


async def run_mcp_server() -> int:
    """Run ToolLens MCP Server Mode over stdio (newline-delimited JSON-RPC 2.0)."""
    while True:
        raw_line = await asyncio.to_thread(sys.stdin.buffer.readline)
        if not raw_line:
            return 0
        line = raw_line.decode("utf-8", errors="replace").strip()
        if not line:
            continue
        try:
            parsed = json.loads(line)
        except json.JSONDecodeError as exc:
            resp: Any = _jsonrpc_err(None, -32700, f"Parse error: {exc}")
        else:
            if isinstance(parsed, list):
                replies = [r for item in parsed if (r := await handle_jsonrpc_message(item)) is not None]
                resp = replies or None
            else:
                resp = await handle_jsonrpc_message(parsed)
        if resp is not None:
            out = (json.dumps(resp, ensure_ascii=False) + "\n").encode("utf-8")
            await asyncio.to_thread(_write_stdout, out)


def _write_stdout(data: bytes) -> None:
    sys.stdout.buffer.write(data)
    sys.stdout.buffer.flush()
