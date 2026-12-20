"""Codex-style animated dot-matrix interactive terminal UI for ToolLens."""

from __future__ import annotations

import asyncio
import concurrent.futures
import math
import os
import shlex
import subprocess
import sys
import time
from collections.abc import Coroutine
from pathlib import Path
from typing import Any

from rich import box
from rich.align import Align
from rich.console import Console, Group, RenderableType
from rich.live import Live
from rich.markdown import Markdown
from rich.panel import Panel
from rich.table import Table
from rich.text import Text

from toollens import __version__
from toollens.cli_banner import _supports_unicode, render_banner

# Standard 2x4 Unicode Braille bit offsets (col 0..1, row 0..3)
_BRAILLE_BITS: tuple[tuple[int, int], ...] = (
    (0x01, 0x08),
    (0x02, 0x10),
    (0x04, 0x20),
    (0x40, 0x80),
)
_ASCII_RAMP = " .:+*#@"

_COLOR_BRIGHT = "#e4e4e7"
_COLOR_MID = "#a1a1aa"
_COLOR_DIM = "#52525b"
_COLOR_HEADER = "#f4f4f5"

SLASH_COMMANDS: tuple[tuple[str, str], ...] = (
    ("/scan", "Scan a directory, repo, or MCP URL"),
    ("/doctor", "Run local ToolLens diagnostics"),
    ("/skills", "Scan AI agent skills and plugins"),
    ("/guard", "Show local client MCP wrap & guard status"),
    ("/pins", "List pinned MCP tool contracts"),
    ("/wrap", "Preview read-only MCP proxy wrap status"),
    ("/mcp", "Show ToolLens MCP server install status"),
    ("/bench", "Run quick skill security benchmark summary"),
    ("/honeypot", "Check Docker honeypot readiness"),
    ("/app", "Launch native ToolLens desktop app"),
    ("/ui", "Open local web dashboard in browser"),
    ("/clear", "Clear screen and reset hero view"),
    ("/help", "Show available commands"),
    ("/quit", "Exit interactive session"),
)

_SLASH_NAMES: tuple[str, ...] = tuple(cmd for cmd, _ in SLASH_COMMANDS)
_TARGET_FPS = 14.0
_FRAME_DT = 1.0 / _TARGET_FPS


def _run_async(coro: Coroutine[Any, Any, Any]) -> Any:
    """Run an async coroutine safely even inside an existing event loop."""
    try:
        asyncio.get_running_loop()
    except RuntimeError:
        return asyncio.run(coro)
    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
        return pool.submit(asyncio.run, coro).result()


def _shorten_cwd(cwd: Path | None = None, max_len: int = 44) -> str:
    """Format the working directory compactly with ~ substitution."""
    try:
        cur = (cwd or Path.cwd()).resolve()
    except OSError:
        return "."
    home = Path.home().resolve()
    try:
        rel = cur.relative_to(home)
        text = "~" if str(rel) == "." else f"~{os.sep}{rel}"
    except ValueError:
        text = str(cur)
    if len(text) <= max_len:
        return text
    parts = Path(text).parts
    if len(parts) >= 3:
        compact = os.path.join(parts[0], "...", *parts[-2:])
        if len(compact) <= max_len:
            return compact
    return "..." + text[-(max_len - 3) :]


def _detect_active_provider() -> str:
    """Return a short label for the active AI provider without network I/O."""
    try:
        from toollens.web.state import load_web_settings

        settings = load_web_settings()
        provider = str(getattr(settings, "ai_provider", "") or "").strip()
        if provider:
            return provider
    except Exception:
        pass
    for env_key, label in (
        ("OPENAI_API_KEY", "openai"),
        ("ANTHROPIC_API_KEY", "anthropic"),
        ("GEMINI_API_KEY", "gemini"),
    ):
        if os.environ.get(env_key):
            return label
    return "local"


def _rotate_3d(x: float, y: float, z: float, cos_y: float, sin_y: float, cos_x: float, sin_x: float) -> tuple[float, float, float]:
    """Rotate a 3D point around Y then tilt around X."""
    x1 = x * cos_y + z * sin_y
    z1 = -x * sin_y + z * cos_y
    y2 = y * cos_x - z1 * sin_x
    z2 = y * sin_x + z1 * cos_x
    return x1, y2, z2


def _depth_style(lum: float) -> str:
    """Map normalized depth/luminance [0..1] to monochrome silver/zinc/graphite."""
    if lum >= 0.68:
        return _COLOR_BRIGHT
    if lum >= 0.36:
        return _COLOR_MID
    return _COLOR_DIM


def _append_styled_line(text: Text, chars: list[str], styles: list[str]) -> None:
    """Append a single rasterized row with run-length coalesced Rich styles."""
    if not chars:
        return
    run_style = styles[0]
    run_start = 0
    for idx in range(1, len(chars)):
        if styles[idx] != run_style:
            seg = "".join(chars[run_start:idx])
            if run_style:
                text.append(seg, style=run_style)
            else:
                text.append(seg)
            run_style = styles[idx]
            run_start = idx
    tail = "".join(chars[run_start:])
    if run_style:
        text.append(tail, style=run_style)
    else:
        text.append(tail)


def _sample_lens_points(angle_rad: float) -> list[tuple[float, float, float, float]]:
    """Generate 3D points (x, y, z, base_lum) for a ToolLens iris ring & blades."""
    pts: list[tuple[float, float, float, float]] = []

    # 1) Outer sculpted lens bezel torus
    major_r = 0.78
    minor_r = 0.13
    u_steps = 44
    v_steps = 10
    for ui in range(u_steps):
        u = (2.0 * math.pi * ui) / u_steps
        cos_u, sin_u = math.cos(u), math.sin(u)
        for vi in range(v_steps):
            v = (2.0 * math.pi * vi) / v_steps
            cos_v, sin_v = math.cos(v), math.sin(v)
            r = major_r + minor_r * cos_v
            x = r * cos_u
            y = r * sin_u
            z = minor_r * sin_v * 1.15
            # Slight directional rim shading
            lum = 0.52 + 0.38 * (0.55 * sin_v + 0.45 * cos_v)
            pts.append((x, y, z, max(0.15, min(1.0, lum))))

    # 2) Six concentric curved iris aperture blades rotating smoothly
    blade_count = 6
    blade_spin = angle_rad * 0.45
    for bi in range(blade_count):
        base_theta = blade_spin + (2.0 * math.pi * bi) / blade_count
        for si in range(9):
            frac = si / 8.0
            rad = 0.28 + frac * 0.36
            theta = base_theta + frac * 0.58
            x = rad * math.cos(theta)
            y = rad * math.sin(theta)
            z = 0.04 * math.sin(frac * math.pi)
            lum = 0.42 + 0.45 * (1.0 - abs(frac - 0.5) * 1.4)
            pts.append((x, y, z, max(0.2, min(0.95, lum))))
            # Subtle second parallel ridge for blade thickness
            theta2 = theta + 0.08
            pts.append((rad * math.cos(theta2), rad * math.sin(theta2), z - 0.02, lum * 0.72))

    # 3) Crisp inner optical pupil ring
    inner_r = 0.24
    inner_steps = 28
    for ii in range(inner_steps):
        u = (2.0 * math.pi * ii) / inner_steps
        pts.append((inner_r * math.cos(u), inner_r * math.sin(u), 0.05, 0.92))

    # 4) Specular lens glint dot
    glint_a = -2.35 + 0.12 * math.sin(angle_rad)
    for gr, gl in ((0.12, 1.0), (0.09, 0.85)):
        pts.append((gr * math.cos(glint_a), gr * math.sin(glint_a), 0.08, gl))

    # 5) Subtle floating depth ticks around the outer barrel (gives 3D cue)
    for ti in range(12):
        u = (2.0 * math.pi * ti) / 12.0 + 0.15
        r_tick = 0.93
        pts.append((r_tick * math.cos(u), r_tick * math.sin(u), 0.0, 0.34))

    return pts


def render_dot_logo_frame(
    angle_rad: float,
    *,
    unicode_ok: bool = True,
    width: int = 38,
    height: int = 16,
) -> Text:
    """Render one frame of the rotating 3D dot-matrix ToolLens iris emblem."""
    w = max(8, int(width))
    h = max(4, int(height))

    cos_y, sin_y = math.cos(angle_rad), math.sin(angle_rad)
    tilt_x = 0.44 + 0.14 * math.sin(angle_rad * 0.65)
    cos_x, sin_x = math.cos(tilt_x), math.sin(tilt_x)
    cam_dist = 3.2
    points = _sample_lens_points(angle_rad)

    out = Text()

    if unicode_ok:
        sub_w = w * 2
        sub_h = h * 4
        # Scale so radius ~0.95 fills ~86% of the smaller axis comfortably
        scale_x = sub_w * 0.44
        scale_y = sub_h * 0.44
        scale = min(scale_x, scale_y)
        cx0 = (sub_w - 1) * 0.5
        cy0 = (sub_h - 1) * 0.5

        cell_masks = [0] * (w * h)
        cell_lum_sum = [0.0] * (w * h)
        cell_counts = [0] * (w * h)

        for x, y, z, base_lum in points:
            rx, ry, rz = _rotate_3d(x, y, z, cos_y, sin_y, cos_x, sin_x)
            persp = cam_dist / max(0.8, cam_dist - rz)
            px = int(round(cx0 + rx * persp * scale))
            py = int(round(cy0 + ry * persp * scale))
            if 0 <= px < sub_w and 0 <= py < sub_h:
                cx = px >> 1
                cy = py >> 2
                bx = px & 1
                by = py & 3
                idx = cy * w + cx
                cell_masks[idx] |= _BRAILLE_BITS[by][bx]
                depth_boost = max(0.0, min(1.0, (rz + 1.0) * 0.5))
                lum = max(0.12, min(1.0, base_lum * (0.45 + 0.65 * depth_boost)))
                cell_lum_sum[idx] += lum
                cell_counts[idx] += 1

        for row in range(h):
            chars: list[str] = []
            styles: list[str] = []
            base = row * w
            for col in range(w):
                idx = base + col
                mask = cell_masks[idx]
                if mask:
                    chars.append(chr(0x2800 + mask))
                    avg_lum = cell_lum_sum[idx] / max(1, cell_counts[idx])
                    styles.append(_depth_style(avg_lum))
                else:
                    chars.append(" ")
                    styles.append("")
            _append_styled_line(out, chars, styles)
            if row < h - 1:
                out.append("\n")
        return out

    # Crisp ASCII dot fallback when Unicode Braille is unavailable
    scale_x = w * 0.44
    scale_y = h * 0.86
    scale = min(scale_x, scale_y)
    cx0 = (w - 1) * 0.5
    cy0 = (h - 1) * 0.5
    lum_grid = [0.0] * (w * h)

    for x, y, z, base_lum in points:
        rx, ry, rz = _rotate_3d(x, y, z, cos_y, sin_y, cos_x, sin_x)
        persp = cam_dist / max(0.8, cam_dist - rz)
        px = int(round(cx0 + rx * persp * scale))
        py = int(round(cy0 + ry * persp * scale * 0.5))
        if 0 <= px < w and 0 <= py < h:
            idx = py * w + px
            depth_boost = max(0.0, min(1.0, (rz + 1.0) * 0.5))
            lum = max(0.12, min(1.0, base_lum * (0.45 + 0.65 * depth_boost)))
            if lum > lum_grid[idx]:
                lum_grid[idx] = lum

    ramp_max = len(_ASCII_RAMP) - 1
    for row in range(h):
        chars = []
        styles = []
        base = row * w
        for col in range(w):
            lum = lum_grid[base + col]
            if lum > 0.0:
                ri = max(1, min(ramp_max, int(round(lum * ramp_max))))
                chars.append(_ASCII_RAMP[ri])
                styles.append(_depth_style(lum))
            else:
                chars.append(" ")
                styles.append("")
        _append_styled_line(out, chars, styles)
        if row < h - 1:
            out.append("\n")
    return out


def _autocomplete_ghost(buf: str) -> str:
    """Return inline gray completion suffix for slash commands, else empty string."""
    if not buf.startswith("/") or " " in buf:
        return ""
    for name in _SLASH_NAMES:
        if name.startswith(buf) and name != buf:
            return name[len(buf) :]
    return ""


def _build_tui_screen(
    *,
    angle_rad: float,
    buf: str,
    cwd_short: str,
    provider: str,
    unicode_ok: bool,
    compact_logo: bool,
    console_width: int,
) -> RenderableType:
    """Compose the minimal Codex-style header, dot-matrix logo, composer, and footer."""
    lead = ">_ "
    prompt_glyph = "› " if unicode_ok else "> "
    sep_dot = " · " if unicode_ok else " - "
    cursor = "▍" if unicode_ok else "_"

    # Top-left header block
    header = Text()
    header.append(lead, style=f"bold {_COLOR_MID}")
    header.append("ToolLens ", style=f"bold {_COLOR_HEADER}")
    header.append(f"(v{__version__})", style=_COLOR_MID)
    header.append(f"\n   {cwd_short}", style=_COLOR_DIM)

    logo_w = 24 if compact_logo else 38
    logo_h = 9 if compact_logo else 16
    logo = render_dot_logo_frame(angle_rad, unicode_ok=unicode_ok, width=logo_w, height=logo_h)
    centered_logo = Align.center(logo)

    # Bottom composer line with live inline Tab ghost suggestion
    ghost = _autocomplete_ghost(buf)
    composer_text = Text()
    composer_text.append(prompt_glyph, style=f"bold {_COLOR_BRIGHT}")
    if buf:
        composer_text.append(buf, style=_COLOR_HEADER)
        composer_text.append(cursor, style=_COLOR_MID)
        if ghost:
            composer_text.append(ghost, style=_COLOR_DIM)
    else:
        composer_text.append(cursor, style=_COLOR_MID)
        composer_text.append("Ask ToolLens or type /command", style=_COLOR_DIM)

    composer_panel = Panel(
        composer_text,
        box=box.ROUNDED if unicode_ok else box.ASCII,
        border_style=_COLOR_DIM,
        padding=(0, 1),
    )

    # Subtle bottom status footer
    left = f"{provider}{sep_dot}{cwd_short}"
    right = f"Tab complete{sep_dot}/help{sep_dot}Ctrl+C exit"
    pad = max(2, console_width - len(left) - len(right) - 2)
    footer = Text()
    footer.append(left, style=_COLOR_DIM)
    footer.append(" " * pad)
    footer.append(right, style=_COLOR_DIM)

    if compact_logo:
        return Group(Text(""), header, centered_logo, composer_panel, footer)
    return Group(Text(""), header, Text(""), centered_logo, Text(""), composer_panel, footer)


class _NonBlockingKeyReader:
    """Cross-platform non-blocking single-key reader with safe termios restoration."""

    def __init__(self) -> None:
        self._is_win = sys.platform == "win32"
        self._fd: int | None = None
        self._old_termios: Any = None
        self._pending_chars: list[str] = []

    def __enter__(self) -> _NonBlockingKeyReader:
        if not self._is_win and sys.stdin.isatty():
            import termios
            import tty

            self._fd = sys.stdin.fileno()
            self._old_termios = termios.tcgetattr(self._fd)
            tty.setcbreak(self._fd)
        return self

    def __exit__(self, exc_type: object, exc: object, tb: object) -> None:
        if not self._is_win and self._fd is not None and self._old_termios is not None:
            import termios

            try:
                termios.tcsetattr(self._fd, termios.TCSADRAIN, self._old_termios)
            except Exception:
                pass
            self._fd = None
            self._old_termios = None

    def read_key(self) -> str | None:
        """Return next key token ('UP','DOWN','ENTER','BACKSPACE','TAB','CTRL_C', or char) or None."""
        if self._pending_chars:
            ch = self._pending_chars.pop(0)
            return self._normalize_posix_char(ch)

        if self._is_win:
            try:
                import msvcrt
            except ImportError:
                return None
            if not msvcrt.kbhit():
                return None
            ch = msvcrt.getwch()
            if ch in ("\x00", "\xe0"):
                code = msvcrt.getwch() if msvcrt.kbhit() else ""
                if code == "H":
                    return "UP"
                if code == "P":
                    return "DOWN"
                return None
            if ch == "\x03":
                return "CTRL_C"
            if ch in ("\r", "\n"):
                return "ENTER"
            if ch == "\x08":
                return "BACKSPACE"
            if ch == "\t":
                return "TAB"
            if ch == "\x1b":
                return "ESC"
            return ch if ch >= " " else None

        if self._fd is None:
            return None
        import select

        rlist, _, _ = select.select([self._fd], [], [], 0.0)
        if not rlist:
            return None
        raw = os.read(self._fd, 32)
        if not raw:
            return None
        decoded = raw.decode("utf-8", errors="ignore")
        if decoded.startswith("\x1b[A"):
            self._pending_chars.extend(decoded[3:])
            return "UP"
        if decoded.startswith("\x1b[B"):
            self._pending_chars.extend(decoded[3:])
            return "DOWN"
        if decoded.startswith("\x1b["):
            return None
        self._pending_chars.extend(decoded[1:])
        return self._normalize_posix_char(decoded[0])

    @staticmethod
    def _normalize_posix_char(ch: str) -> str | None:
        if ch == "\x03":
            return "CTRL_C"
        if ch in ("\r", "\n"):
            return "ENTER"
        if ch in ("\x7f", "\x08"):
            return "BACKSPACE"
        if ch == "\t":
            return "TAB"
        if ch == "\x1b":
            return "ESC"
        return ch if ch >= " " else None


def _print_help(console: Console) -> None:
    table = Table(title="ToolLens Interactive Commands", box=box.SIMPLE, header_style=f"bold {_COLOR_HEADER}")
    table.add_column("Command", style=f"bold {_COLOR_BRIGHT}")
    table.add_column("Description", style=_COLOR_MID)
    for cmd, desc in SLASH_COMMANDS:
        table.add_row(cmd, desc)
    table.add_row("<question>", "Ask the ToolLens AI security assistant directly")
    console.print(table)


def _dispatch_command(console: Console, raw: str, *, lang: str) -> str:
    """Execute one slash command, bare command, or AI question. Returns 'continue'|'clear'|'exit'."""
    text = raw.strip()
    if not text:
        return "continue"

    lower = text.lower()
    if lower in ("/quit", "/exit", "quit", "exit", ":q"):
        return "exit"
    if lower == "/clear":
        console.clear()
        return "clear"
    if lower in ("/help", "help", "?"):
        _print_help(console)
        return "continue"

    try:
        tokens = shlex.split(text, posix=(os.name != "nt"))
    except ValueError:
        tokens = text.split()
    tokens = [tok.strip('"').strip("'") if os.name == "nt" else tok for tok in tokens]
    head = tokens[0].lower()
    cmd = head[1:] if head.startswith("/") else head
    args = tokens[1:]

    if cmd == "scan":
        target = args[0] if args else "."
        from toollens.analyzers.orchestrator import scan_target
        from toollens.core.i18n import localize_finding, verdict_label

        with console.status(f"[{_COLOR_MID}]Scanning {target}...[/{_COLOR_MID}]", spinner="dots"):
            report = _run_async(scan_target(target))
        v_text = verdict_label(report.verdict, lang=lang)
        score_text = f"{report.score:.1f}" if report.score is not None else "N/A"
        console.print(
            f"[bold {_COLOR_HEADER}]{target}[/bold {_COLOR_HEADER}] · {v_text} · score={score_text} · "
            f"files={report.files_scanned} · tools={report.tools_inspected} · findings={len(report.findings)}"
        )
        all_findings = [*report.findings, *report.skill_findings]
        if all_findings:
            tbl = Table(box=box.SIMPLE, header_style=f"bold {_COLOR_HEADER}")
            for col in ("Severity", "Rule", "Title", "Location"):
                tbl.add_column(col)
            for item in all_findings[:25]:
                title, _, _ = localize_finding(item, lang=lang)
                loc = getattr(item, "skill_path", None) or getattr(item, "location", None) or "-"
                tbl.add_row(item.severity.value.upper(), item.rule_id, title, str(loc))
            console.print(tbl)
        return "continue"

    if cmd == "doctor":
        from toollens.cli_extras import build_doctor_payload

        with console.status(f"[{_COLOR_MID}]Running diagnostics...[/{_COLOR_MID}]", spinner="dots"):
            payload = build_doctor_payload(None, lang, sys.version.split()[0])
        tbl = Table(title=f"ToolLens Doctor (v{__version__})", box=box.SIMPLE, header_style=f"bold {_COLOR_HEADER}")
        tbl.add_column("Check", style=_COLOR_MID)
        tbl.add_column("Value", style=_COLOR_BRIGHT)
        for k, v in payload.items():
            tbl.add_row(str(k), str(v))
        console.print(tbl)
        return "continue"

    if cmd == "skills":
        from toollens.analyzers.skills_plugins import scan_skills_and_plugins

        with console.status(f"[{_COLOR_MID}]Scanning skills & plugins...[/{_COLOR_MID}]", spinner="dots"):
            res = scan_skills_and_plugins(include_defaults=True)
        console.print(
            f"Skills scanned: {res.files_scanned} files · Skill findings: {len(res.skill_findings)} · Script findings: {len(res.findings)}"
        )
        return "continue"

    if cmd in ("guard", "wrap", "pins", "mcp"):
        from toollens.proxy.mcp_install import get_mcp_server_status
        from toollens.proxy.pins import PinStore

        if cmd == "pins":
            entries = PinStore().list_pins()
            tbl = Table(title="Pinned MCP Contracts", box=box.SIMPLE, header_style=f"bold {_COLOR_HEADER}")
            for col in ("Server", "Contract Hash", "Tools", "Approved By"):
                tbl.add_column(col)
            for e in entries:
                tbl.add_row(e.server_name, e.contract_hash[:16], str(len(e.tool_hashes)), e.approved_by)
            if not entries:
                console.print(f"[{_COLOR_DIM}]No pinned MCP contracts yet.[/{_COLOR_DIM}]")
            else:
                console.print(tbl)
            return "continue"

        info = get_mcp_server_status()
        tbl = Table(title="Local AI Client MCP Status", box=box.SIMPLE, header_style=f"bold {_COLOR_HEADER}")
        for col in ("Client", "Config Exists", "ToolLens Installed", "Path"):
            tbl.add_column(col)
        for c in info["clients"]:
            tbl.add_row(c["client_id"], str(c["exists"]), str(c["installed"]), c["path"])
        console.print(tbl)
        if cmd in ("guard", "wrap"):
            entries = PinStore().list_pins()
            console.print(f"[{_COLOR_DIM}]Pinned contracts: {len(entries)} · Run `toollens wrap --apply` in shell to modify configs.[/{_COLOR_DIM}]")
        return "continue"

    if cmd == "bench":
        from toollens.benchmark.skill_bench import run_skill_benchmark

        with console.status(f"[{_COLOR_MID}]Running skill benchmark summary...[/{_COLOR_MID}]", spinner="dots"):
            res = run_skill_benchmark()
        data = res.to_dict() if hasattr(res, "to_dict") else {}
        metrics = data.get("metrics", data)
        console.print(f"Benchmark summary: {metrics}")
        return "continue"

    if cmd == "honeypot":
        from toollens.cli_extras import execute_honeypot_cli, print_honeypot_payload

        with console.status(f"[{_COLOR_MID}]Checking Docker honeypot...[/{_COLOR_MID}]", spinner="dots"):
            payload = _run_async(execute_honeypot_cli(None, timeout=15.0, image="python:3.12-slim", refresh_docker=False, lang=lang))
        print_honeypot_payload(payload, console=console)
        return "continue"

    if cmd in ("app", "ui"):
        from toollens.core.subprocess_util import no_window_kwargs

        sub_argv = [sys.executable, cmd] if getattr(sys, "frozen", False) else [sys.executable, "-m", "toollens.cli", cmd]
        try:
            subprocess.Popen(
                sub_argv,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                close_fds=True,
                **no_window_kwargs(),
            )
            console.print(f"[{_COLOR_BRIGHT}]Launching `toollens {cmd}`...[/{_COLOR_BRIGHT}]")
        except Exception as exc:
            console.print(f"[red]Failed to launch `toollens {cmd}`:[/red] {exc}")
        return "continue"

    # Unknown slash command hints user cleanly instead of sending typo to AI
    if head.startswith("/"):
        console.print(f"[{_COLOR_MID}]Unknown command: {head}. Type /help for available commands.[/{_COLOR_MID}]")
        return "continue"

    # Plain text -> AI Security Assistant with live thinking spinner & Markdown output
    from toollens.ai.assistant import AiAssistant

    assistant = AiAssistant(lang=lang)
    try:
        with console.status(f"[{_COLOR_MID}]Thinking...[/{_COLOR_MID}]", spinner="dots"):
            res = _run_async(assistant.ask(text))
        if res.thoughts:
            last_thought = res.thoughts[-1].strip()
            if last_thought:
                console.print(f"[{_COLOR_DIM}]thought: {last_thought}[/{_COLOR_DIM}]")
        console.print(Markdown(res.reply_text or "_No response._"))
    except Exception as exc:
        console.print(f"[red]AI assistant error:[/red] {exc}")
    return "continue"


def run_tui(console: Console | None = None, *, lang: str = "en") -> int:
    """Run the interactive Codex-style rotating dot-matrix ToolLens CLI loop."""
    out = console or Console(stderr=False)
    if not (sys.stdin.isatty() and sys.stdout.isatty()):
        render_banner(out)
        return 0

    unicode_ok = _supports_unicode(out)
    cwd_short = _shorten_cwd()
    provider = _detect_active_provider()
    history: list[str] = []
    history_idx: int | None = None
    buf = ""
    angle_rad = 0.2
    compact_logo = False

    with _NonBlockingKeyReader() as reader:
        while True:
            submitted: str | None = None
            aborted = False

            with Live(
                _build_tui_screen(
                    angle_rad=angle_rad,
                    buf=buf,
                    cwd_short=cwd_short,
                    provider=provider,
                    unicode_ok=unicode_ok,
                    compact_logo=compact_logo,
                    console_width=out.size.width,
                ),
                console=out,
                refresh_per_second=int(_TARGET_FPS),
                transient=True,
                auto_refresh=False,
            ) as live:
                while True:
                    t0 = time.monotonic()
                    # Drain all pending keystrokes without blocking animation
                    while True:
                        key = reader.read_key()
                        if key is None:
                            break
                        if key == "CTRL_C":
                            aborted = True
                            break
                        if key == "ENTER":
                            submitted = buf
                            buf = ""
                            history_idx = None
                            break
                        if key == "BACKSPACE":
                            buf = buf[:-1]
                            history_idx = None
                        elif key == "TAB":
                            ghost = _autocomplete_ghost(buf)
                            if ghost:
                                buf += ghost + (" " if buf + ghost in ("/scan",) else "")
                        elif key == "UP":
                            if history:
                                if history_idx is None:
                                    history_idx = len(history) - 1
                                elif history_idx > 0:
                                    history_idx -= 1
                                buf = history[history_idx]
                        elif key == "DOWN":
                            if history_idx is not None:
                                if history_idx < len(history) - 1:
                                    history_idx += 1
                                    buf = history[history_idx]
                                else:
                                    history_idx = None
                                    buf = ""
                        elif key == "ESC":
                            buf = ""
                            history_idx = None
                        elif len(key) == 1:
                            buf += key
                            history_idx = None

                    if aborted or submitted is not None:
                        break

                    angle_rad += 0.085
                    live.update(
                        _build_tui_screen(
                            angle_rad=angle_rad,
                            buf=buf,
                            cwd_short=cwd_short,
                            provider=provider,
                            unicode_ok=unicode_ok,
                            compact_logo=compact_logo,
                            console_width=out.size.width,
                        ),
                        refresh=True,
                    )
                    elapsed = time.monotonic() - t0
                    if elapsed < _FRAME_DT:
                        time.sleep(_FRAME_DT - elapsed)

            if aborted:
                out.print(f"[{_COLOR_DIM}]Exited ToolLens.[/{_COLOR_DIM}]")
                return 0

            cmd_text = (submitted or "").strip()
            if not cmd_text:
                continue

            if not history or history[-1] != cmd_text:
                history.append(cmd_text)

            glyph = "›" if unicode_ok else ">"
            out.print(f"\n[bold {_COLOR_BRIGHT}]{glyph}[/bold {_COLOR_BRIGHT}] {cmd_text}")
            action = _dispatch_command(out, cmd_text, lang=lang)
            if action == "exit":
                return 0
            if action == "clear":
                compact_logo = False
            else:
                compact_logo = True
