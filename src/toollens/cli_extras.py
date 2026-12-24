"""CLI helpers for honeypot, web research, Phase 4 bench/ai/chat, and Phase 5 placeholders."""

from __future__ import annotations

import json
from collections.abc import Callable, Coroutine
from pathlib import Path
from typing import Annotated, Any, Optional

import typer
from rich.console import Console
from rich.table import Table

from toollens import __version__
from toollens.ai.assistant import AiAssistant
from toollens.ai.providers import StreamEvent
from toollens.analyzers.honeypot import check_docker_status, run_honeypot_scan
from toollens.core.config import AiPolicy, get_db_path, get_pins_path, get_toollens_dir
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


def register_phase4_commands(
    app: typer.Typer,
    *,
    run_async_fn: Callable[[Coroutine[Any, Any, Any]], Any],
    is_json_fn: Callable[[typer.Context, bool], bool],
    emit_fn: Callable[..., None],
    lang_fn: Callable[[typer.Context, Optional[str]], str],
    console: Console,
) -> None:
    """Register Phase 4 `bench`, `ai`, and `chat` commands on the root Typer app."""

    @app.command()
    def bench(
        ctx: typer.Context,
        sync_real: Annotated[bool, typer.Option("--sync-real", help="Sync real MCP benchmark repositories.")] = False,
        real: Annotated[bool, typer.Option("--real", help="Run evaluation over real cached MCP servers.")] = False,
        markdown: Annotated[bool, typer.Option("--markdown", help="Export Markdown benchmark report.")] = False,
        latex: Annotated[bool, typer.Option("--latex", help="Export booktabs LaTeX benchmark table.")] = False,
        csv_out: Annotated[bool, typer.Option("--csv", help="Export RFC 4180 CSV benchmark results.")] = False,
        out: Annotated[Optional[Path], typer.Option("--out", "-o", help="Write report output to file.")] = None,
        json_flag: Annotated[bool, typer.Option("--json", help="Emit JSON benchmark output.")] = False,
    ) -> None:
        """Run or sync the real-world OWASP MCP benchmark suite."""
        from dataclasses import asdict

        from toollens.benchmark.datasets import sync_datasets
        from toollens.benchmark.export import (
            export_benchmark_csv,
            export_benchmark_latex,
            export_benchmark_markdown,
        )
        from toollens.benchmark.runner import run_benchmark

        sync_meta: dict[str, Any] | None = None
        if sync_real:
            sync_meta = {k: asdict(v) for k, v in sync_datasets().items()}
            if not real and not markdown and not latex and not csv_out:
                if is_json_fn(ctx, json_flag):
                    emit_fn(json.dumps({"synced": sync_meta}, indent=2), out=out)
                else:
                    for ds_id, info in sync_meta.items():
                        console.print(f"[cyan]{ds_id}[/cyan]: {info['status']} ({info['case_count']} cases)")
                return

        report = run_async_fn(run_benchmark())
        if markdown:
            emit_fn(export_benchmark_markdown(report), out=out)
            return
        if latex:
            emit_fn(export_benchmark_latex(report), out=out)
            return
        if csv_out:
            emit_fn(export_benchmark_csv(report), out=out)
            return
        if is_json_fn(ctx, json_flag):
            payload = report.to_dict()
            if sync_meta is not None:
                payload["sync"] = sync_meta
            emit_fn(json.dumps(payload, indent=2), out=out)
            return

        m = report.metrics
        table = Table(title=f"ToolLens Benchmark ({report.summary.suite_name})")
        for col in ("Metric", "Value", "Details"):
            table.add_column(col)
        table.add_row("Total Cases", str(m.total), f"TP={m.tp}, FP={m.fp}, TN={m.tn}, FN={m.fn}")
        table.add_row("Precision", f"{m.precision * 100:.1f}%", f"95% CI [{m.precision_ci[0]*100:.1f}%, {m.precision_ci[1]*100:.1f}%]")
        table.add_row("Recall", f"{m.recall * 100:.1f}%", f"95% CI [{m.recall_ci[0]*100:.1f}%, {m.recall_ci[1]*100:.1f}%]")
        table.add_row("F1 Score", f"{m.f1 * 100:.1f}%", report.threshold_rule)
        table.add_row("FPR", f"{m.fpr * 100:.1f}%", f"95% CI [{m.fpr_ci[0]*100:.1f}%, {m.fpr_ci[1]*100:.1f}%]")
        console.print(table)

    @app.command()
    def ai(
        ctx: typer.Context,
        prompt: Annotated[str, typer.Argument(help="Security question or analysis prompt.")],
        target: Annotated[Optional[str], typer.Option("--target", "-t", help="Optional target to scan as context.")] = None,
        provider: Annotated[Optional[str], typer.Option("--provider", help="AI provider name.")] = None,
        policy: Annotated[AiPolicy, typer.Option("--policy", help="Tool policy: balanced|read_only|autonomous.")] = "balanced",
        lang: Annotated[Optional[str], typer.Option("--lang", help="Language override (tr|en).")] = None,
        json_flag: Annotated[bool, typer.Option("--json", help="Emit JSON output.")] = False,
    ) -> None:
        """Single-shot TR/EN AI security Q&A with live <thought> display."""
        eff_lang = lang_fn(ctx, lang)
        assistant = AiAssistant(provider=provider, policy=policy, lang=eff_lang)

        def _on_event(ev: StreamEvent) -> None:
            if not is_json_fn(ctx, json_flag) and ev.kind == "thought" and ev.text.strip():
                console.print(f"[dim]<thought> {ev.text.strip()}[/dim]")

        res = run_async_fn(assistant.ask(prompt, target=target, on_event=_on_event))
        if is_json_fn(ctx, json_flag):
            emit_fn(
                json.dumps(
                    {
                        "provider": res.provider_used,
                        "thoughts": res.thoughts,
                        "reply": res.reply_text,
                        "tool_records": [
                            {"tool": r.tool_name, "status": r.status, "output": r.output}
                            for r in res.tool_records
                        ],
                    },
                    indent=2,
                )
            )
            return
        console.print(res.reply_text)

    @app.command()
    def chat(
        ctx: typer.Context,
        provider: Annotated[Optional[str], typer.Option("--provider", help="AI provider name.")] = None,
        policy: Annotated[AiPolicy, typer.Option("--policy", help="Tool policy: balanced|read_only|autonomous.")] = "balanced",
        lang: Annotated[Optional[str], typer.Option("--lang", help="Language override (tr|en).")] = None,
    ) -> None:
        """Interactive terminal AI Security Assistant with (y/N) approval for mutating tools."""
        eff_lang = lang_fn(ctx, lang)

        def _approve(pending: Any) -> bool:
            return typer.confirm(
                f"Allow mutating tool '{pending.tool_name}' with args={pending.arguments}?",
                default=False,
            )

        assistant = AiAssistant(provider=provider, policy=policy, lang=eff_lang, approval_callback=_approve)
        console.print(f"[bold]ToolLens Chat[/bold] (policy={policy}, lang={eff_lang}). Type 'exit' to quit.")
        while True:
            try:
                user_msg = typer.prompt("you")
            except (EOFError, typer.Abort):
                break
            if user_msg.strip().lower() in ("exit", "quit", ":q"):
                break
            res = run_async_fn(assistant.ask(user_msg))
            for th in res.thoughts:
                if th.strip():
                    console.print(f"[dim]<thought> {th.strip()}[/dim]")
            console.print(f"[cyan]assistant[/cyan]: {res.reply_text}")


def version_callback(value: bool) -> None:
    """Eager `--version` callback printing the ToolLens version and exiting."""
    if value:
        typer.echo(f"toollens {__version__}")
        raise typer.Exit()


def register_phase5_commands(
    app: typer.Typer,
    *,
    run_async_fn: Callable[[Coroutine[Any, Any, Any]], Any],
    is_json_fn: Callable[[typer.Context, bool], bool],
    emit_fn: Callable[..., None],
    console: Console,
) -> None:
    """Register Phase 5 `serve`, `ui`, `app`, and `update` commands on the root Typer app."""

    @app.command()
    def serve(
        host: Annotated[str, typer.Option("--host", help="Bind host for ToolLens web API.")] = "127.0.0.1",
        port: Annotated[int, typer.Option("--port", help="Bind port for ToolLens web API.")] = 8765,
        ipc_token: Annotated[Optional[str], typer.Option("--ipc-token", help="Optional X-ToolLens-Token secret.")] = None,
    ) -> None:
        """Start the local ToolLens FastAPI server."""
        import os
        import uvicorn

        from toollens.web.app import create_app

        has_token = bool(
            ipc_token
            or os.environ.get("TOOLLENS_IPC_TOKEN", "").strip()
            or os.environ.get("TOLLENS_IPC_TOKEN", "").strip()
        )
        if host not in ("127.0.0.1", "localhost", "::1") and not has_token:
            console.print(
                "[yellow]WARNING:[/yellow] Binding to non-loopback host "
                f"'{host}' without TOOLLENS_IPC_TOKEN exposes /api/* without authentication."
            )
        console.print(f"[green]ToolLens API listening on[/green] http://{host}:{port}")
        uvicorn.run(create_app(ipc_token=ipc_token), host=host, port=port, log_level="info")

    @app.command()
    def ui(
        host: Annotated[str, typer.Option("--host", help="Bind host for ToolLens web UI.")] = "127.0.0.1",
        port: Annotated[int, typer.Option("--port", help="Bind port for ToolLens web UI.")] = 8765,
        ipc_token: Annotated[Optional[str], typer.Option("--ipc-token", help="Optional X-ToolLens-Token secret.")] = None,
        no_browser: Annotated[bool, typer.Option("--no-browser", help="Do not automatically open a browser tab.")] = False,
    ) -> None:
        """Start the ToolLens local server and open the web UI in the default browser."""
        import threading
        import webbrowser

        import uvicorn

        from toollens.web.app import create_app

        url = f"http://{host}:{port}"
        if not no_browser:
            timer = threading.Timer(0.6, lambda: webbrowser.open(url))
            timer.daemon = True
            timer.start()
        console.print(f"[green]ToolLens UI starting at[/green] {url}")
        uvicorn.run(create_app(ipc_token=ipc_token), host=host, port=port, log_level="info")

    @app.command(name="app")
    def launch_desktop_app(
        host: Annotated[str, typer.Option("--host", help="Fallback web UI host if desktop binary is absent.")] = "127.0.0.1",
        port: Annotated[int, typer.Option("--port", help="Fallback web UI port if desktop binary is absent.")] = 8765,
    ) -> None:
        """Launch the native ToolLens Desktop app (falls back to `toollens ui` if not installed)."""
        import os
        import subprocess
        import sys

        from toollens.core.subprocess_util import no_window_kwargs

        candidates: list[Path] = []
        exe_path = Path(sys.executable).resolve()
        candidates.append(exe_path.parent.parent / "ToolLens.exe")
        candidates.append(exe_path.parent / "ToolLens.exe")
        local_app = os.environ.get("LOCALAPPDATA", "").strip()
        if local_app:
            candidates.append(Path(local_app) / "Programs" / "ToolLens" / "ToolLens.exe")
        repo_root = Path(__file__).resolve().parents[2]
        candidates.append(repo_root / "desktop" / "src-tauri" / "target" / "release" / "toollens-desktop.exe")

        desktop_bin = next((c for c in candidates if c.is_file()), None)
        if desktop_bin is not None:
            kw = no_window_kwargs()
            if sys.platform == "win32":
                kw["creationflags"] = kw.get("creationflags", 0) | getattr(subprocess, "DETACHED_PROCESS", 0x00000008)
            subprocess.Popen(
                [str(desktop_bin)],
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                close_fds=True,
                **kw,
            )
            console.print(f"[green]Launched ToolLens Desktop:[/green] {desktop_bin}")
            return

        console.print("[yellow]ToolLens Desktop binary not found — falling back to `toollens ui`...[/yellow]")
        ui(host=host, port=port)

    @app.command()
    def update(
        ctx: typer.Context,
        apply: Annotated[bool, typer.Option("--apply", help="Download and silently install the latest Windows release.")] = False,
        json_flag: Annotated[bool, typer.Option("--json", help="Emit JSON output.")] = False,
    ) -> None:
        """Check for ToolLens updates on GitHub Releases (and optionally apply on Windows)."""
        from toollens.core.updater import apply_windows_update, check_for_update

        status = run_async_fn(check_for_update())
        payload: dict[str, Any] = status.to_dict()
        if apply:
            if not status.update_available or not status.download_url:
                payload["applied"] = False
            else:
                payload["apply_result"] = run_async_fn(apply_windows_update(status.download_url))
                payload["applied"] = True
        if is_json_fn(ctx, json_flag):
            emit_fn(json.dumps(payload, indent=2))
            return
        if status.status == "update_available":
            console.print(
                f"[green]Update available:[/green] v{status.current_version} -> v{status.latest_version} "
                f"({status.release_url})"
            )
            if apply and payload.get("applied"):
                console.print("[cyan]Silent installer launched; ToolLens will restart automatically.[/cyan]")
        elif status.status == "up_to_date":
            console.print(f"[green]ToolLens v{status.current_version} is up to date.[/green]")
        elif status.status == "no_release":
            console.print(f"[yellow]No GitHub release published yet (current: v{status.current_version}).[/yellow]")
        else:
            console.print(f"[red]Update check failed:[/red] {status.error}")
