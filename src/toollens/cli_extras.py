"""CLI helpers for honeypot sandboxing, web research output, and Phase 4 placeholders."""

from __future__ import annotations

import json
from collections.abc import Callable
from typing import Annotated, Any, Optional

import typer
from rich.console import Console
from rich.table import Table

from toollens import __version__
from toollens.analyzers.honeypot import check_docker_status, run_honeypot_scan
from toollens.core.config import get_db_path, get_pins_path, get_toollens_dir
from toollens.core.models import ScanReport
from toollens.core.rules import get_default_rules
from toollens.core.store import ToolLensStore
from toollens.proxy.client_config import discover_all_client_mcps
from toollens.proxy.pins import PinStore


def render_scan_extras(report: ScanReport, *, console: Console, lang: str) -> None:
    """Render honeypot and web_research metadata blocks when present on a ScanReport."""
    hp = report.metadata.get("honeypot")
    if isinstance(hp, dict):
        msg = hp.get("message_tr") if lang == "tr" else hp.get("message_en")
        console.print(f"[cyan]Honeypot[/cyan] ({hp.get('status', 'unknown')}): {msg or '-'}")

    wr = report.metadata.get("web_research")
    if isinstance(wr, dict):
        if wr.get("blocked"):
            console.print(f"[red]Research blocked (SSRF)[/red]: {wr.get('error', '')}")
        elif wr.get("summary"):
            console.print(f"[cyan]Research[/cyan] ({wr.get('source_url', '')}): {wr['summary']}")


async def execute_honeypot_cli(
    command: list[str] | None,
    *,
    timeout: float,
    image: str,
    refresh_docker: bool,
    lang: str,
) -> dict[str, Any]:
    """Run honeypot Docker status check or sandbox execution and return structured payload."""
    if not command:
        ds = await check_docker_status(refresh=refresh_docker)
        guidance = ds.guidance_tr if lang == "tr" else ds.guidance_en
        return {
            "status": "ready" if ds.available else "degraded",
            "available": ds.available,
            "daemon_running": ds.daemon_running,
            "cli_installed": ds.cli_installed,
            "version": ds.version,
            "error": ds.error,
            "guidance": guidance,
        }

    hp = await run_honeypot_scan(
        command[0],
        command[1:],
        timeout=timeout,
        image=image,
        refresh_docker=refresh_docker,
    )
    return {
        "status": hp.status,
        "available": hp.available,
        "executed": hp.executed,
        "exit_code": hp.exit_code,
        "findings": [f.model_dump(mode="json") for f in hp.findings],
        "message": hp.message_tr if lang == "tr" else hp.message_en,
        "docker_error": hp.docker_status.error,
    }


def print_honeypot_payload(payload: dict[str, Any], *, console: Console) -> None:
    """Pretty-print honeypot CLI output using Rich."""
    table = Table(title="ToolLens Honeypot")
    table.add_column("Field")
    table.add_column("Value")
    for key in ("status", "available", "executed", "exit_code", "version"):
        if key in payload:
            table.add_row(key, str(payload[key]))
    msg = payload.get("message") or payload.get("guidance")
    if msg:
        table.add_row("details", str(msg))
    findings = payload.get("findings") or []
    table.add_row("findings", str(len(findings)))
    console.print(table)


def build_doctor_payload(workspace: Any, eff_lang: str, py_version: str) -> dict[str, Any]:
    """Collect local diagnostics for the `toollens doctor` command."""
    db_path, pins_path = get_db_path(), get_pins_path()
    with ToolLensStore(db_path) as store:
        wal_mode = store.journal_mode()
        scans_count = len(store.list_scans(limit=100))
        events_count = len(store.list_proxy_events(limit=100))
    discovery = discover_all_client_mcps(workspace=workspace)
    return {
        "status": "ok",
        "version": __version__,
        "python": py_version,
        "lang": eff_lang,
        "toollens_dir": str(get_toollens_dir()),
        "db_path": str(db_path),
        "journal_mode": wal_mode,
        "pins_path": str(pins_path),
        "pins_count": len(PinStore(pins_path).list_pins()),
        "rules_loaded": len(get_default_rules()),
        "recent_scans": scans_count,
        "recent_proxy_events": events_count,
        "client_configs_found": [c.client_name for c in discovery.config_files],
        "client_servers_discovered": len(discovery.configs),
        "client_findings": len(discovery.findings),
    }


def register_phase4_placeholders(
    app: typer.Typer,
    *,
    is_json_fn: Callable[[typer.Context, bool], bool],
    emit_fn: Callable[[str], None],
    console: Console,
) -> None:
    """Register Phase 4 CLI placeholder hooks on the root Typer app."""
    hooks = (
        ("bench", "Run OWASP MCP01-MCP10 security benchmark suite"),
        ("ai", "Run AI-assisted deep contract and code audit"),
        ("chat", "Start interactive security investigation chat"),
        ("serve", "Start ToolLens local API server"),
        ("ui", "Open ToolLens local dashboard UI"),
    )
    for name, summary in hooks:
        def _make_hook(cmd_name: str, cmd_summary: str) -> None:
            @app.command(name=cmd_name, help=f"{cmd_summary} (Phase 4 hook).")
            def _hook(
                ctx: typer.Context,
                json_flag: Annotated[bool, typer.Option("--json", help="Emit JSON status.")] = False,
            ) -> None:
                info = {"command": cmd_name, "status": "placeholder", "message": cmd_summary}
                if is_json_fn(ctx, json_flag):
                    emit_fn(json.dumps(info, indent=2))
                else:
                    console.print(f"[yellow]{cmd_name}[/yellow]: {cmd_summary}")

        _make_hook(name, summary)
