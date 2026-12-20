"""Rich ASCII/Unicode TOOLLENS terminal banner and quick-start display."""

from __future__ import annotations

from rich import box
from rich.console import Console
from rich.panel import Panel
from rich.table import Table
from rich.text import Text

from toollens import __version__

BANNER_VERSION = "v1.2.1"

_BLOCK_WORDMARK = (
    "████████╗ ██████╗  ██████╗ ██╗     ██╗     ███████╗███╗   ██╗███████╗\n"
    "╚══██╔══╝██╔═══██╗██╔═══██╗██║     ██║     ██╔════╝████╗  ██║██╔════╝\n"
    "   ██║   ██║   ██║██║   ██║██║     ██║     █████╗  ██╔██╗ ██║███████╗\n"
    "   ██║   ██║   ██║██║   ██║██║     ██║     ██╔══╝  ██║╚██╗██║╚════██║\n"
    "   ██║   ╚██████╔╝╚██████╔╝███████╗███████╗███████╗██║ ╚████║███████║\n"
    "   ╚═╝    ╚═════╝  ╚═════╝ ╚══════╝╚══════╝╚══════╝╚═╝  ╚═══╝╚══════╝"
)

_ASCII_WORDMARK = (
    " _____ ___   ___  _     _     _____ _   _ ____  \n"
    "|_   _/ _ \\ / _ \\| |   | |   | ____| \\ | / ___| \n"
    "  | || | | | | | | |   | |   |  _| |  \\| \\___ \\ \n"
    "  | || |_| | |_| | |___| |___| |___| |\\  |___) |\n"
    "  |_| \\___/ \\___/|_____|_____|_____|_| \\_|____/ "
)

TAGLINE_UNICODE = "Local-First MCP Security Scanner · AST Analyzer · Runtime Proxy"
TAGLINE_ASCII = "Local-First MCP Security Scanner - AST Analyzer - Runtime Proxy"
QUICK_HINTS = (
    ("toollens scan .", "Scan local repo, server, or URL"),
    ("toollens wrap", "Protect 7 AI clients with runtime proxy"),
    ("toollens app", "Launch native ToolLens desktop app"),
    ("toollens ui", "Open local web dashboard in browser"),
)


def _supports_unicode(console: Console) -> bool:
    """Return True only when the console can encode full block/box/arrow glyphs."""
    if getattr(console, "legacy_windows", False):
        return False
    enc = (console.encoding or "utf-8").lower()
    if "utf" not in enc:
        return False
    try:
        "█╗▸·─│".encode(enc)
    except (LookupError, UnicodeEncodeError):
        return False
    return True


def _safe_text(text: str, encoding: str) -> str:
    try:
        text.encode(encoding)
        return text
    except (LookupError, UnicodeEncodeError):
        return text.encode(encoding, errors="replace").decode(encoding, errors="replace")


def render_banner(console: Console | None = None, *, version: str | None = None) -> None:
    """Render the wide bold TOOLLENS banner, version pill, tagline, and 4 quick hints."""
    out = console or Console(stderr=False)
    ver_tag = version or (BANNER_VERSION if __version__ in ("1.0.0", "1.2.1") else f"v{__version__}")
    unicode_ok = _supports_unicode(out)
    enc = out.encoding or "utf-8"

    art = _BLOCK_WORDMARK if unicode_ok else _ASCII_WORDMARK
    tagline = TAGLINE_UNICODE if unicode_ok else TAGLINE_ASCII
    bullet = "  ▸ " if unicode_ok else "  > "
    panel_box = box.ROUNDED if unicode_ok else box.ASCII

    body = Text()
    body.append(_safe_text(art + "\n", enc), style="bold cyan")
    body.append("  TOOLLENS ", style="bold white on blue")
    body.append(f" {_safe_text(ver_tag, enc)} ", style="bold black on bright_cyan")
    body.append(_safe_text(f"  {tagline}\n\n", enc), style="dim")

    for idx, (cmd, desc) in enumerate(QUICK_HINTS):
        sep = "\n" if idx < len(QUICK_HINTS) - 1 else ""
        body.append(_safe_text(bullet, enc), style="cyan")
        body.append(_safe_text(f"{cmd:<18}", enc), style="bold white")
        body.append(_safe_text(desc + sep, enc), style="dim")

    try:
        if unicode_ok:
            from toollens.cli_tui import render_dot_logo_frame

            mini = render_dot_logo_frame(0.35, unicode_ok=True, width=18, height=7)
            grid = Table.grid(padding=(0, 2))
            grid.add_column(vertical="middle")
            grid.add_column(vertical="middle")
            grid.add_row(mini, body)
            out.print(Panel(grid, box=panel_box, border_style="bright_blue", expand=False, padding=(1, 2)))
        else:
            out.print(Panel(body, box=panel_box, border_style="bright_blue", expand=False, padding=(1, 2)))
    except UnicodeEncodeError:
        ascii_lines = [_ASCII_WORDMARK, f"TOOLLENS {ver_tag} - {TAGLINE_ASCII}"]
        ascii_lines.extend(f"  > {cmd:<18}{desc}" for cmd, desc in QUICK_HINTS)
        out.print("\n".join(ascii_lines), markup=False)
