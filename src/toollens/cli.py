"""ToolLens Rich + Typer CLI entrypoint."""

from __future__ import annotations

import asyncio
import concurrent.futures
import json
import sys
import time
from collections.abc import Coroutine
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated, Any, Optional

import typer
from rich.console import Console
from rich.table import Table

from toollens import __version__
from toollens.analyzers.llm_judge import LLMJudgeConfig
from toollens.analyzers.orchestrator import scan_target
from toollens.analyzers.skills_plugins import scan_skills_and_plugins
from toollens.benchmark.export import export_html, export_json, export_sarif_json
from toollens.cli_banner import render_banner
from toollens.cli_extras import (
    build_doctor_payload,
    execute_honeypot_cli,
    print_honeypot_payload,
    register_phase4_commands,
    register_phase5_commands,
    render_scan_extras,
    version_callback,
)
from toollens.core.config import load_config
from toollens.core.i18n import localize_finding, resolve_lang, t, verdict_label
from toollens.core.models import Finding, Verdict
from toollens.core.rules import load_custom_rules, scan_text_with_rules
from toollens.core.scoring import compute_risk_score, deduplicate_findings
from toollens.proxy.client_config import (
    SUPPORTED_CLIENTS,
    discover_all_client_mcps,
    get_client_config_targets,
    unwrap_client_config,
    wrap_client_config,
)
from toollens.proxy.guardrails import ProxyGuardrails
from toollens.proxy.http_proxy import create_http_proxy_app
from toollens.proxy.live_test import run_live_proxy_attack_test
from toollens.proxy.pins import PinStore
from toollens.proxy.stdio import run_stdio_proxy

_VERDICT_RANK = {
    Verdict.SAFE: 0,
    Verdict.CAUTION: 1,
    Verdict.HIGH_RISK: 2,
    Verdict.CRITICAL_RISK: 3,
}
_FAIL_ON_MAP = {"safe": 0, "caution": 1, "high": 2, "high_risk": 2, "critical": 3, "critical_risk": 3}

app = typer.Typer(
    name="toollens",
    help="ToolLens — Local-first MCP security scanner, AST analyzer, and runtime proxy.",
    no_args_is_help=False,
)
pins_app = typer.Typer(help="Manage cryptographic MCP contract pins (pins.json).")
app.add_typer(pins_app, name="pins")
_console = Console(stderr=False)


@dataclass(slots=True)
class CliState:
    lang: str | None = None
    json_output: bool = False


def _run_async(coro: Coroutine[Any, Any, Any]) -> Any:
    """Run an async coroutine safely even if invoked inside an active event loop."""
    try:
        asyncio.get_running_loop()
    except RuntimeError:
        return asyncio.run(coro)
    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
        return pool.submit(asyncio.run, coro).result()


def _state(ctx: typer.Context) -> CliState:
    return ctx.obj if isinstance(ctx.obj, CliState) else CliState()


def _lang(ctx: typer.Context, override: str | None = None) -> str:
    return resolve_lang(lang_override=override or _state(ctx).lang, config_lang=load_config().lang)


def _is_json(ctx: typer.Context, flag: bool = False) -> bool:
    return bool(flag or _state(ctx).json_output)


def _emit(text: str, out: Path | None = None) -> None:
    if out is not None:
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(text, encoding="utf-8")
        _console.print(f"[green]Wrote output to[/green] {out}")
        return
    sys.stdout.write(text if text.endswith("\n") else text + "\n")
    sys.stdout.flush()


@app.callback(invoke_without_command=True)
def root_callback(
    ctx: typer.Context,
    lang: Annotated[Optional[str], typer.Option("--lang", help="Output language: tr or en.")] = None,
    json_out: Annotated[bool, typer.Option("--json", help="Emit JSON output.")] = False,
    version: Annotated[bool, typer.Option("--version", callback=version_callback, is_eager=True, help="Show version.")] = False,
) -> None:
    """Configure global CLI options (--lang, --json)."""
    ctx.obj = CliState(lang=lang, json_output=json_out)
    if ctx.invoked_subcommand is None and not json_out:
        has_help = any(a in ("-h", "--help") for a in sys.argv[1:])
        if sys.stdin.isatty() and sys.stdout.isatty() and not has_help:
            from toollens.cli_tui import run_tui

            raise typer.Exit(code=run_tui(_console, lang=_lang(ctx, lang)))
        render_banner(_console)
        typer.echo(ctx.get_help())
        raise typer.Exit()


@app.command()
def tui(
    ctx: typer.Context,
    lang: Annotated[Optional[str], typer.Option("--lang", help="Language override (tr|en).")] = None,
) -> None:
    """Launch the interactive Codex-style rotating dot-matrix ToolLens CLI."""
    from toollens.cli_tui import run_tui

    raise typer.Exit(code=run_tui(_console, lang=_lang(ctx, lang)))


def _apply_custom_rules(report: Any, target: str, rules_path: Path) -> None:
    """Apply user-supplied YAML rules to local target files and inspected tool contracts."""
    custom = load_custom_rules(rules_path)
    if not custom:
        return
    extra: list[Finding] = []
    t_path = Path(target).expanduser()
    if t_path.is_file():
        files = [t_path]
    elif t_path.is_dir():
        files = [p for p in t_path.rglob("*") if p.is_file() and p.stat().st_size <= 2 * 1024 * 1024][:500]
    else:
        files = []
    for fpath in files:
        try:
            text = fpath.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        extra.extend(scan_text_with_rules(text, location=str(fpath), rules=custom))
    for tool in getattr(report, "tools", ()):
        if getattr(tool, "description", ""):
            extra.extend(scan_text_with_rules(tool.description, location=f"tool:{tool.name}", tool_name=tool.name, rules=custom))
    if extra:
        report.findings = [f for f in deduplicate_findings([*report.findings, *extra]) if isinstance(f, Finding)]
        score, verdict = compute_risk_score(
            [*report.findings, *report.skill_findings],
            files_scanned=report.files_scanned, tools_inspected=report.tools_inspected,
        )
        report.score, report.verdict = score, verdict


@app.command()
def scan(
    ctx: typer.Context,
    target: Annotated[str, typer.Argument(help="Directory, file, GitHub URL, HTTP MCP URL, or stdio command.")],
    sarif: Annotated[bool, typer.Option("--sarif", help="Export SARIF 2.1.0 report.")] = False,
    html_out: Annotated[bool, typer.Option("--html", help="Export standalone HTML report.")] = False,
    json_flag: Annotated[bool, typer.Option("--json", help="Export JSON report.")] = False,
    fmt: Annotated[Optional[str], typer.Option("--format", help="Output format: table|json|sarif|html.")] = None,
    out: Annotated[Optional[Path], typer.Option("--out", "-o", help="Write report to file.")] = None,
    lang: Annotated[Optional[str], typer.Option("--lang", help="Language override (tr|en).")] = None,
    no_persist: Annotated[bool, typer.Option("--no-persist", help="Do not save scan to SQLite store.")] = False,
    no_skills: Annotated[bool, typer.Option("--no-skills", help="Skip skill/plugin scanning.")] = False,
    no_sca: Annotated[bool, typer.Option("--no-sca", help="Skip SCA manifest scanning.")] = False,
    honeypot: Annotated[bool, typer.Option("--honeypot", help="Run hardened Docker honeypot probe.")] = False,
    research: Annotated[bool, typer.Option("--research", help="Safely fetch target README/docs.")] = False,
    browser: Annotated[bool, typer.Option("--browser", help="Use Playwright rendering for --research.")] = False,
    header: Annotated[Optional[list[str]], typer.Option("--header", "-H", help="HTTP header KEY=VALUE.")] = None,
    fail_on: Annotated[Optional[str], typer.Option("--fail-on", help="Exit 1 if verdict >= safe|caution|high|critical.")] = None,
    rules: Annotated[Optional[Path], typer.Option("--rules", help="Custom YAML rules file or directory.")] = None,
    yara: Annotated[Optional[Path], typer.Option("--yara", help="Optional YARA rules file or directory.")] = None,
    osv: Annotated[bool, typer.Option("--osv", help="Query OSV.dev API for known dependency CVEs (opt-in network call).")] = False,
    llm_judge: Annotated[bool, typer.Option("--llm-judge", help="Enable opt-in LLM semantic security judge.")] = False,
) -> None:
    """Scan an MCP server, repository, local directory, or endpoint."""
    import inspect

    threshold = None
    if fail_on is not None:
        key = fail_on.strip().lower()
        if key not in _FAIL_ON_MAP:
            raise typer.BadParameter(f"Invalid --fail-on value '{fail_on}'. Choose from: safe, caution, high, critical.")
        threshold = _FAIL_ON_MAP[key]

    eff_lang = _lang(ctx, lang)
    parsed_headers = {k.strip(): v.strip() for item in (header or []) if "=" in item for k, v in [item.split("=", 1)]}
    scan_kwargs: dict[str, Any] = dict(
        headers=parsed_headers or None, persist=not no_persist,
        include_skills=not no_skills, include_sca=not no_sca,
        osv_check=osv,
        llm_judge_config=LLMJudgeConfig(enabled=True) if llm_judge else None,
        honeypot=honeypot, research=research, use_browser=browser,
    )
    if yara is not None and "yara_path" in inspect.signature(scan_target).parameters:
        scan_kwargs["yara_path"] = yara
    report = _run_async(scan_target(target, **scan_kwargs))
    if rules is not None:
        _apply_custom_rules(report, target, rules)

    eff_fmt = (fmt or "").strip().lower()
    if sarif or eff_fmt == "sarif":
        _emit(export_sarif_json(report, lang=eff_lang), out=out)
    elif html_out or eff_fmt == "html":
        _emit(export_html(report, lang=eff_lang), out=out)
    elif _is_json(ctx, json_flag) or eff_fmt == "json":
        _emit(export_json(report, lang=eff_lang), out=out)
    else:
        v_text = verdict_label(report.verdict, lang=eff_lang)
        score_text = f"{report.score:.1f}" if report.score is not None else "N/A"
        _console.print(f"[bold]{t('app.banner', lang=eff_lang, version=__version__)}[/bold]")
        _console.print(t("scan.completed", lang=eff_lang, verdict=v_text, score=score_text))
        _console.print(
            f"Files: {report.files_scanned} | Tools: {report.tools_inspected} | "
            f"Findings: {len(report.findings)} | Skill Findings: {len(report.skill_findings)}"
        )
        if report.findings or report.skill_findings:
            table = Table(title=f"Findings ({report.target})")
            for col in ("Severity", "Rule", "Title", "Location"):
                table.add_column(col)
            for item in [*report.findings, *report.skill_findings]:
                title, _, _ = localize_finding(item, lang=eff_lang)
                table.add_row(item.severity.value.upper(), item.rule_id, title, getattr(item, "skill_path", None) or getattr(item, "location", None) or "-")
            _console.print(table)
        render_scan_extras(report, console=_console, lang=eff_lang)

    if threshold is not None and _VERDICT_RANK.get(report.verdict, 0) >= threshold:
        raise typer.Exit(code=1)


def _run_live_test(ctx: typer.Context, json_flag: bool) -> None:
    res = _run_async(run_live_proxy_attack_test())
    if _is_json(ctx, json_flag):
        _emit(json.dumps({
            "passed": res.passed, "rug_pull_code": res.rug_pull_code,
            "injection_code": res.injection_code, "dlp_code": res.dlp_code,
            "events_persisted": res.events_persisted,
            "sse_events_received": res.sse_events_received, "details": res.details,
        }, indent=2))
    else:
        tag = "[green]PASS[/green]" if res.passed else "[red]FAIL[/red]"
        _console.print(f"Live Test: {tag} | rug_pull={res.rug_pull_code} | inj={res.injection_code} | dlp={res.dlp_code}")
    if not res.passed:
        raise typer.Exit(code=1)


@app.command()
def proxy(
    ctx: typer.Context,
    command: Annotated[Optional[list[str]], typer.Argument(help="Upstream stdio command and args.")] = None,
    policy: Annotated[str, typer.Option("--policy", help="Proxy policy: auto|enforce|audit|strict|hitl.")] = "enforce",
    dlp_mode: Annotated[Optional[str], typer.Option("--dlp-mode", help="DLP mode: auto|block|redact.")] = None,
    server_name: Annotated[str, typer.Option("--server-name", help="Server identifier for pinning/logs.")] = "default",
    live_test: Annotated[bool, typer.Option("--live-test", help="Run isolated -32099/-32098 live attack test.")] = False,
    http_bridge: Annotated[Optional[str], typer.Option("--http-bridge", help="Run stdio <-> HTTP/SSE bridge for remote URL.")] = None,
    http_upstream: Annotated[Optional[str], typer.Option("--http-upstream", help="Run HTTP/SSE MITM proxy for URL.")] = None,
    host: Annotated[str, typer.Option("--host", help="Bind host for HTTP/SSE proxy.")] = "127.0.0.1",
    port: Annotated[int, typer.Option("--port", help="Bind port for HTTP/SSE proxy.")] = 8765,
    json_flag: Annotated[bool, typer.Option("--json", help="Emit JSON output (for --live-test).")] = False,
) -> None:
    """Run the ToolLens MCP runtime proxy (stdio MITM, stdio-HTTP bridge, HTTP/SSE, or --live-test)."""
    if live_test:
        _run_live_test(ctx, json_flag)
        return
    if not http_bridge and not http_upstream and command and len(command) == 1 and command[0].lower() == "status":
        from toollens.core.store import ToolLensStore
        from toollens.proxy._config_io import is_already_wrapped, is_toollens_mcp_self, needs_wrapper_repair
        from toollens.proxy.client_config import discover_all_client_mcps
        from toollens.web.notifications import is_synthetic_proxy_event
        from toollens.web.state import load_web_settings

        settings = load_web_settings()
        pins = PinStore().list_pins()
        disc = discover_all_client_mcps()
        wrapped_cnt = sum(1 for c in disc.configs if is_already_wrapped(c.command, c.args))
        wrappable_cnt = sum(
            1 for c in disc.configs if bool(c.command) and not is_toollens_mcp_self(c.command, c.args)
        )
        repair_cnt = sum(1 for c in disc.configs if needs_wrapper_repair(c.command, c.args))
        with ToolLensStore() as store:
            all_events = store.list_proxy_events(limit=200, include_synthetic=True)
        real_events = [e for e in all_events if not is_synthetic_proxy_event(e)]
        synthetic_cnt = len(all_events) - len(real_events)
        real_blocked = sum(1 for e in real_events if e.action == "block")
        real_allowed = sum(1 for e in real_events if e.action in ("allow", "pin_tofu"))
        payload = {
            "policy": settings.proxy_policy,
            "dlp_mode": settings.dlp_mode,
            "pins_count": len(pins),
            "wrapped_servers_count": wrapped_cnt,
            "wrappable_servers_count": wrappable_cnt,
            "repair_needed_count": repair_cnt,
            "total_servers_count": len(disc.configs),
            "real_events_count": len(real_events),
            "real_allowed_count": real_allowed,
            "real_blocked_count": real_blocked,
            "synthetic_count": synthetic_cnt,
            "recent_events": [
                {
                    "timestamp": e.timestamp.isoformat(),
                    "action": e.action,
                    "server_name": e.server_name,
                    "method": e.method,
                    "reason": e.reason,
                }
                for e in real_events[:10]
            ],
        }
        if _is_json(ctx, json_flag):
            _emit(json.dumps(payload, indent=2, ensure_ascii=False))
        else:
            _console.print(
                f"[bold]ToolLens Guard Proxy[/bold] | policy={payload['policy']} | dlp={payload['dlp_mode']} | "
                f"wrapped={wrapped_cnt}/{wrappable_cnt} (total={len(disc.configs)}) | pins={len(pins)}"
            )
            _console.print(
                f"Events: real={len(real_events)} (allow={real_allowed}, block={real_blocked}) | "
                f"synthetic={synthetic_cnt} | repair_needed={repair_cnt}"
            )
            if payload["recent_events"]:
                for ev in payload["recent_events"][:5]:
                    _console.print(f"  - [{ev['action']}] {ev['server_name']} {ev['method']} {ev['reason'] or ''}".rstrip())
        return
    eff_dlp = dlp_mode if dlp_mode is not None else ("auto" if policy == "auto" else "block")
    if http_bridge:
        from toollens.proxy.stdio_http_bridge import run_stdio_http_bridge

        guard = ProxyGuardrails(server_name=server_name if server_name != "default" else http_bridge, policy=policy, dlp_mode=eff_dlp)  # type: ignore[arg-type]
        raise typer.Exit(code=_run_async(run_stdio_http_bridge(http_bridge, guardrails=guard)))
    if http_upstream:
        import uvicorn

        guard = ProxyGuardrails(server_name=server_name or http_upstream, policy=policy, dlp_mode=eff_dlp)  # type: ignore[arg-type]
        uvicorn.run(create_http_proxy_app(http_upstream, guardrails=guard), host=host, port=port, log_level="info")
        return
    if not command:
        raise typer.BadParameter("Provide a stdio command after '--', --http-bridge, --http-upstream, or --live-test.")
    guard = ProxyGuardrails(server_name=server_name if server_name != "default" else command[0], policy=policy, dlp_mode=eff_dlp)  # type: ignore[arg-type]
    raise typer.Exit(code=_run_async(run_stdio_proxy(command[0], command[1:], guardrails=guard)))


@app.command()
def wrap(
    ctx: typer.Context,
    client: Annotated[Optional[str], typer.Option("--client", help=f"Filter client: {', '.join(SUPPORTED_CLIENTS)}")] = None,
    policy: Annotated[str, typer.Option("--policy", help="Proxy policy: auto|enforce|audit|strict|hitl.")] = "auto",
    apply: Annotated[bool, typer.Option("--apply", help="Apply atomic wrap with timestamped backup.")] = False,
    include_remote: Annotated[bool, typer.Option("--include-remote", help="Also wrap remote HTTP/SSE MCP URLs.")] = False,
    workspace: Annotated[Optional[Path], typer.Option("--workspace", help="Workspace directory.")] = None,
    json_flag: Annotated[bool, typer.Option("--json", help="Emit JSON summary.")] = False,
) -> None:
    """Preview unified diff or atomically wrap client MCP configs with ToolLens proxy."""
    targets = [t for t in get_client_config_targets(workspace=workspace) if (not client or t.client_name == client) and t.path.is_file()]
    results = [wrap_client_config(t, policy=policy, apply=apply, workspace=workspace, include_remote=include_remote) for t in targets]
    if _is_json(ctx, json_flag):
        _emit(json.dumps([{"client": r.client_name, "path": str(r.path), "changed": r.changed, "applied": r.applied, "wrapped_servers": r.wrapped_servers, "backup_path": str(r.backup_path) if r.backup_path else None, "diff": r.diff} for r in results], indent=2))
        return
    if not results:
        _console.print("No matching client MCP config files found.")
        return
    for r in results:
        _console.print(f"[bold]{r.client_name}[/bold] ({r.path}): changed={r.changed}, applied={r.applied}")
        if r.diff:
            _console.print(r.diff, markup=False)


@app.command()
def unwrap(
    ctx: typer.Context,
    client: Annotated[Optional[str], typer.Option("--client", help="Filter client name.")] = None,
    apply: Annotated[bool, typer.Option("--apply/--dry-run", help="Unwrap or preview.")] = True,
    restore_backup: Annotated[bool, typer.Option("--restore-backup", help="Restore raw .bak instead of surgical unwrap.")] = False,
    workspace: Annotated[Optional[Path], typer.Option("--workspace", help="Workspace directory.")] = None,
    json_flag: Annotated[bool, typer.Option("--json", help="Emit JSON summary.")] = False,
) -> None:
    """Surgically unwrap ToolLens proxy wrappers (or restore raw .bak with --restore-backup)."""
    targets = [t for t in get_client_config_targets(workspace=workspace) if (not client or t.client_name == client) and t.path.is_file()]
    results = [unwrap_client_config(t, apply=apply, workspace=workspace, restore_backup=restore_backup) for t in targets]
    if _is_json(ctx, json_flag):
        _emit(json.dumps([{"client": r.client_name, "path": str(r.path), "changed": r.changed, "applied": r.applied, "restored_from_backup": r.restored_from_backup, "diff": r.diff} for r in results], indent=2))
        return
    for r in results:
        _console.print(f"[bold]{r.client_name}[/bold] ({r.path}): restored={r.changed}, from_backup={r.restored_from_backup}")


@pins_app.command("list")
def pins_list(
    ctx: typer.Context,
    json_flag: Annotated[bool, typer.Option("--json", help="Emit JSON output.")] = False,
) -> None:
    """List pinned MCP server contracts."""
    entries = PinStore().list_pins()
    if _is_json(ctx, json_flag):
        _emit(json.dumps([e.model_dump(mode="json") for e in entries], indent=2))
        return
    table = Table(title="Pinned MCP Contracts")
    for col in ("Server", "Contract Hash", "Tools", "Approved By"):
        table.add_column(col)
    for e in entries:
        table.add_row(e.server_name, e.contract_hash[:16], str(len(e.tool_hashes)), e.approved_by)
    _console.print(table)


@pins_app.command("remove")
def pins_remove(
    ctx: typer.Context,
    server_name: Annotated[str, typer.Argument(help="Server name to unpin.")],
    json_flag: Annotated[bool, typer.Option("--json", help="Emit JSON output.")] = False,
) -> None:
    """Remove a pinned MCP contract by server name."""
    removed = PinStore().remove_pin(server_name)
    if _is_json(ctx, json_flag):
        _emit(json.dumps({"server_name": server_name, "removed": removed}, indent=2))
        return
    _console.print(f"Removed '{server_name}': {removed}")


@pins_app.command("clear")
def pins_clear(
    ctx: typer.Context,
    json_flag: Annotated[bool, typer.Option("--json", help="Emit JSON output.")] = False,
) -> None:
    """Clear all pinned MCP contracts."""
    count = PinStore().clear_pins()
    if _is_json(ctx, json_flag):
        _emit(json.dumps({"cleared": count}, indent=2))
        return
    _console.print(f"Cleared {count} pin(s).")


@app.command()
def watch(
    ctx: typer.Context,
    workspace: Annotated[Optional[Path], typer.Option("--workspace", help="Workspace to monitor.")] = None,
    interval: Annotated[float, typer.Option("--interval", help="Polling interval in seconds.")] = 5.0,
    once: Annotated[bool, typer.Option("--once", help="Run a single check pass and exit.")] = False,
    json_flag: Annotated[bool, typer.Option("--json", help="Emit JSON snapshot.")] = False,
) -> None:
    """Watch client MCP configs and skill files for risky changes."""
    while True:
        discovery, skill_res = discover_all_client_mcps(workspace=workspace), scan_skills_and_plugins(workspace=workspace, include_defaults=True)
        snapshot = {
            "client_configs": len(discovery.config_files), "servers_discovered": len(discovery.configs),
            "client_findings": len(discovery.findings), "skill_files_scanned": skill_res.files_scanned,
            "skill_findings": len(skill_res.skill_findings),
        }
        if _is_json(ctx, json_flag):
            _emit(json.dumps(snapshot, indent=2))
        else:
            _console.print(f"[watch] clients={snapshot['client_configs']} servers={snapshot['servers_discovered']} findings={snapshot['client_findings'] + snapshot['skill_findings']}")
        if once:
            break
        time.sleep(max(0.5, interval))


@app.command()
def skills(
    ctx: typer.Context,
    paths: Annotated[Optional[list[Path]], typer.Argument(help="Optional paths to scan.")] = None,
    workspace: Annotated[Optional[Path], typer.Option("--workspace", help="Workspace directory.")] = None,
    json_flag: Annotated[bool, typer.Option("--json", help="Emit JSON report.")] = False,
) -> None:
    """Scan AI agent skills, plugins, hooks, and instruction files."""
    res = scan_skills_and_plugins(paths or None, workspace=workspace)
    if _is_json(ctx, json_flag):
        _emit(json.dumps({
            "files_scanned": res.files_scanned, "discovered_paths": res.discovered_paths,
            "skill_findings": [f.model_dump(mode="json") for f in res.skill_findings],
            "findings": [f.model_dump(mode="json") for f in res.findings],
        }, indent=2))
        return
    _console.print(
        f"Skills scanned: {res.files_scanned} files | "
        f"Skill findings: {len(res.skill_findings)} | Script findings: {len(res.findings)}"
    )


@app.command()
def doctor(
    ctx: typer.Context,
    workspace: Annotated[Optional[Path], typer.Option("--workspace", help="Workspace directory.")] = None,
    json_flag: Annotated[bool, typer.Option("--json", help="Emit JSON health check.")] = False,
    lang: Annotated[Optional[str], typer.Option("--lang", help="Language override (tr|en).")] = None,
) -> None:
    """Run local environment, SQLite WAL, pins, rules, and client MCP diagnostics."""
    payload = build_doctor_payload(workspace, _lang(ctx, lang), sys.version.split()[0])
    if _is_json(ctx, json_flag):
        _emit(json.dumps(payload, indent=2))
        return
    table = Table(title=f"ToolLens Doctor (v{__version__})")
    table.add_column("Check")
    table.add_column("Value")
    for k, v in payload.items():
        table.add_row(k, str(v))
    _console.print(table)


@app.command()
def honeypot(
    ctx: typer.Context,
    command: Annotated[Optional[list[str]], typer.Argument(help="Optional target command and args to sandbox.")] = None,
    timeout: Annotated[float, typer.Option("--timeout", help="Sandbox execution timeout in seconds.")] = 15.0,
    image: Annotated[str, typer.Option("--image", help="Docker image for sandbox execution.")] = "python:3.12-slim",
    refresh_docker: Annotated[bool, typer.Option("--refresh-docker", help="Bypass 8s Docker status cache.")] = False,
    lang: Annotated[Optional[str], typer.Option("--lang", help="Language override (tr|en).")] = None,
    json_flag: Annotated[bool, typer.Option("--json", help="Emit JSON output.")] = False,
) -> None:
    """Check Docker honeypot readiness or run target command inside a hardened sandbox."""
    payload = _run_async(execute_honeypot_cli(command, timeout=timeout, image=image, refresh_docker=refresh_docker, lang=_lang(ctx, lang)))
    if _is_json(ctx, json_flag):
        _emit(json.dumps(payload, indent=2))
        return
    print_honeypot_payload(payload, console=_console)


mcp_app = typer.Typer(
    help="Run ToolLens in MCP Server Mode or manage 1-click AI client installation.",
    no_args_is_help=False,
)
app.add_typer(mcp_app, name="mcp")


@mcp_app.callback(invoke_without_command=True)
def mcp_callback(ctx: typer.Context) -> None:
    """Run ToolLens in stdio JSON-RPC 2.0 MCP Server Mode when no subcommand is given."""
    if ctx.invoked_subcommand is None:
        from toollens.mcp_server import run_mcp_server

        raise typer.Exit(code=_run_async(run_mcp_server()))


@mcp_app.command("status")
def mcp_status(
    ctx: typer.Context,
    workspace: Annotated[Optional[Path], typer.Option("--workspace", help="Workspace directory.")] = None,
    json_flag: Annotated[bool, typer.Option("--json", help="Emit JSON output.")] = False,
) -> None:
    """Show ToolLens MCP server command, tools, snippets, and 7-client install status."""
    from toollens.proxy.mcp_install import get_mcp_server_status

    info = get_mcp_server_status(workspace=workspace)
    if _is_json(ctx, json_flag):
        _emit(json.dumps(info, indent=2, ensure_ascii=False))
        return
    table = Table(title="ToolLens MCP Server Status")
    for col in ("Client", "Exists", "Installed", "Config Path"):
        table.add_column(col)
    for c in info["clients"]:
        table.add_row(c["client_id"], str(c["exists"]), str(c["installed"]), c["path"])
    _console.print(table)


@mcp_app.command("install")
def mcp_install(
    ctx: typer.Context,
    client: Annotated[str, typer.Argument(help=f"Client ID: {', '.join(SUPPORTED_CLIENTS)}")],
    apply: Annotated[bool, typer.Option("--apply", help="Apply atomic config update with backup.")] = False,
    workspace: Annotated[Optional[Path], typer.Option("--workspace", help="Workspace directory.")] = None,
    json_flag: Annotated[bool, typer.Option("--json", help="Emit JSON output.")] = False,
) -> None:
    """Preview or install ToolLens (`toollens mcp`) into an AI client's MCP config."""
    from toollens.proxy.mcp_install import install_toollens_mcp

    try:
        res = install_toollens_mcp(client, apply=apply, workspace=workspace)
    except ValueError as exc:
        raise typer.BadParameter(str(exc)) from exc
    if _is_json(ctx, json_flag):
        _emit(json.dumps(res, indent=2, ensure_ascii=False))
        return
    _console.print(f"[bold]{res['client_id']}[/bold] ({res['path']}): changed={res['changed']}, applied={res['applied']}")
    if res["diff"]:
        _console.print(res["diff"], markup=False)


@mcp_app.command("uninstall")
def mcp_uninstall(
    ctx: typer.Context,
    client: Annotated[str, typer.Argument(help=f"Client ID: {', '.join(SUPPORTED_CLIENTS)}")],
    apply: Annotated[bool, typer.Option("--apply", help="Apply atomic removal with backup.")] = False,
    workspace: Annotated[Optional[Path], typer.Option("--workspace", help="Workspace directory.")] = None,
    json_flag: Annotated[bool, typer.Option("--json", help="Emit JSON output.")] = False,
) -> None:
    """Preview or remove only the `toollens` MCP server entry from an AI client's config."""
    from toollens.proxy.mcp_install import uninstall_toollens_mcp

    try:
        res = uninstall_toollens_mcp(client, apply=apply, workspace=workspace)
    except ValueError as exc:
        raise typer.BadParameter(str(exc)) from exc
    if _is_json(ctx, json_flag):
        _emit(json.dumps(res, indent=2, ensure_ascii=False))
        return
    _console.print(f"[bold]{res['client_id']}[/bold] ({res['path']}): changed={res['changed']}, applied={res['applied']}")
    if res["diff"]:
        _console.print(res["diff"], markup=False)


register_phase4_commands(app, run_async_fn=_run_async, is_json_fn=_is_json, emit_fn=_emit, lang_fn=_lang, console=_console)
register_phase5_commands(app, run_async_fn=_run_async, is_json_fn=_is_json, emit_fn=_emit, console=_console)

# Enhance `bench` command with `--skills`, `--ablation`, and `--latency` while preserving Phase 4 options.
_orig_bench = next((c.callback for c in app.registered_commands if (c.name or (c.callback.__name__ if c.callback else "")) == "bench"), None)
app.registered_commands = [c for c in app.registered_commands if (c.name or (c.callback.__name__ if c.callback else "")) != "bench"]


def _emit_bench_result(ctx: typer.Context, res: Any, *, label: str, latex: bool, markdown: bool, json_flag: bool, out: Path | None) -> None:
    from dataclasses import asdict, is_dataclass

    data = res.to_dict() if hasattr(res, "to_dict") else (asdict(res) if is_dataclass(res) else res)
    if latex:
        _emit(getattr(res, "latex", None) or (data.get("latex") if isinstance(data, dict) else ""), out=out)
    elif markdown:
        _emit(getattr(res, "markdown", None) or (data.get("markdown") if isinstance(data, dict) else ""), out=out)
    elif _is_json(ctx, json_flag):
        _emit(json.dumps(data, indent=2, ensure_ascii=False, default=str), out=out)
    else:
        summary = data.get("metrics", data.get("overall", data)) if isinstance(data, dict) else data
        _console.print(f"{label} completed: {json.dumps(summary, default=str)}")


@app.command()
def bench(
    ctx: typer.Context,
    skills: Annotated[bool, typer.Option("--skills", help="Run the 40-case labeled Skill Benchmark.")] = False,
    ablation: Annotated[bool, typer.Option("--ablation", help="Run 4-configuration ablation study.")] = False,
    latency: Annotated[bool, typer.Option("--latency", help="Run proxy latency micro-benchmark.")] = False,
    sync_real: Annotated[bool, typer.Option("--sync-real", help="Sync real MCP benchmark repositories.")] = False,
    real: Annotated[bool, typer.Option("--real", help="Run evaluation over real cached MCP servers.")] = False,
    markdown: Annotated[bool, typer.Option("--markdown", help="Export Markdown benchmark report.")] = False,
    latex: Annotated[bool, typer.Option("--latex", help="Export booktabs LaTeX benchmark table.")] = False,
    csv_out: Annotated[bool, typer.Option("--csv", help="Export RFC 4180 CSV benchmark results.")] = False,
    out: Annotated[Optional[Path], typer.Option("--out", "-o", help="Write report output to file.")] = None,
    json_flag: Annotated[bool, typer.Option("--json", help="Emit JSON benchmark output.")] = False,
) -> None:
    """Run the OWASP MCP, 40-case Skill, Ablation, or Latency Benchmark suite."""
    if ablation:
        from toollens.benchmark.ablation import run_ablation_study

        _emit_bench_result(ctx, _run_async(run_ablation_study()), label="Ablation Study", latex=latex, markdown=markdown, json_flag=json_flag, out=out)
        return
    if latency:
        from toollens.benchmark.latency import run_latency_benchmark

        _emit_bench_result(ctx, run_latency_benchmark(), label="Latency Benchmark", latex=latex, markdown=markdown, json_flag=json_flag, out=out)
        return
    if skills:
        from toollens.benchmark.skill_bench import run_skill_benchmark

        _emit_bench_result(ctx, run_skill_benchmark(), label="Skill Benchmark", latex=latex, markdown=markdown, json_flag=json_flag, out=out)
        return
    if _orig_bench is not None:
        _orig_bench(ctx=ctx, sync_real=sync_real, real=real, markdown=markdown, latex=latex, csv_out=csv_out, out=out, json_flag=json_flag)


def main() -> None:
    """Run the ToolLens CLI."""
    argv = sys.argv[1:]
    if argv and argv[0] in ("-h", "--help") and "--json" not in argv and "--version" not in argv:
        render_banner(_console)
    app()


if __name__ == "__main__":
    main()
