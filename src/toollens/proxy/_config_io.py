"""Client config target resolution, atomic file I/O, backups, and TOML serialization."""

from __future__ import annotations

import json
import os
import re
import shutil
import sys
import tomllib
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

from toollens.core.config import read_text_utf8_sig

SUPPORTED_CLIENTS = (
    "antigravity",
    "codex",
    "claude_desktop",
    "claude_code",
    "cursor",
    "vscode",
    "windsurf",
)

_TOML_BARE_KEY_RE = re.compile(r"^[A-Za-z0-9_-]+$")


@dataclass(frozen=True, slots=True)
class ClientConfigTarget:
    """Resolved config file metadata for one AI client."""

    client_name: str
    path: Path
    fmt: str  # "json" | "toml"
    servers_key: str  # "mcpServers" | "servers" | "mcp_servers"


def get_client_config_targets(
    *,
    home_dir: Path | None = None,
    appdata_dir: Path | None = None,
    workspace: Path | None = None,
    platform: str | None = None,
    overrides: Mapping[str, Path] | None = None,
) -> list[ClientConfigTarget]:
    """Return config paths for all 7 supported MCP clients."""
    home = (home_dir or Path.home()).expanduser()
    plat = platform or sys.platform
    appdata = (
        appdata_dir.expanduser()
        if appdata_dir is not None
        else Path(os.environ.get("APPDATA") or (home / "AppData" / "Roaming")).expanduser()
    )

    if plat == "win32":
        claude_desktop_path = appdata / "Claude" / "claude_desktop_config.json"
        vscode_user_path = appdata / "Code" / "User" / "mcp.json"
    elif plat == "darwin":
        claude_desktop_path = home / "Library" / "Application Support" / "Claude" / "claude_desktop_config.json"
        vscode_user_path = home / "Library" / "Application Support" / "Code" / "User" / "mcp.json"
    else:
        claude_desktop_path = home / ".config" / "Claude" / "claude_desktop_config.json"
        vscode_user_path = home / ".config" / "Code" / "User" / "mcp.json"

    ws = workspace.expanduser() if workspace is not None else None
    cursor_path = (ws / ".cursor" / "mcp.json") if (ws and (ws / ".cursor" / "mcp.json").exists()) else (home / ".cursor" / "mcp.json")
    vscode_path = (ws / ".vscode" / "mcp.json") if (ws and (ws / ".vscode" / "mcp.json").exists()) else vscode_user_path
    ag_primary = home / ".gemini" / "config" / "mcp_config.json"
    ag_fallback = home / ".gemini" / "antigravity" / "mcp_config.json"
    antigravity_path = ag_primary if ag_primary.is_file() else ag_fallback

    defaults: dict[str, ClientConfigTarget] = {
        "antigravity": ClientConfigTarget("antigravity", antigravity_path, "json", "mcpServers"),
        "codex": ClientConfigTarget("codex", home / ".codex" / "config.toml", "toml", "mcp_servers"),
        "claude_desktop": ClientConfigTarget("claude_desktop", claude_desktop_path, "json", "mcpServers"),
        "claude_code": ClientConfigTarget("claude_code", home / ".claude.json", "json", "mcpServers"),
        "cursor": ClientConfigTarget("cursor", cursor_path, "json", "mcpServers"),
        "vscode": ClientConfigTarget("vscode", vscode_path, "json", "servers"),
        "windsurf": ClientConfigTarget("windsurf", home / ".codeium" / "windsurf" / "mcp_config.json", "json", "mcpServers"),
    }
    if overrides:
        for name, custom_path in overrides.items():
            if name in defaults:
                t = defaults[name]
                defaults[name] = ClientConfigTarget(t.client_name, custom_path, t.fmt, t.servers_key)
    return [defaults[c] for c in SUPPORTED_CLIENTS]


_PLUGIN_MCP_FILENAMES = ("mcp_config.json", "mcp.json", ".mcp.json")


def get_plugin_mcp_targets(
    *,
    home_dir: Path | None = None,
) -> list[tuple[str, ClientConfigTarget]]:
    """Discover installed Antigravity and Claude plugin MCP configs as (plugin_name, target)."""
    home = (home_dir or Path.home()).expanduser()
    roots = (
        ("antigravity", home / ".gemini" / "config" / "plugins"),
        ("claude_code", home / ".claude" / "plugins"),
    )
    found: list[tuple[str, ClientConfigTarget]] = []
    seen: set[Path] = set()
    for client_name, plugins_root in roots:
        if not plugins_root.is_dir():
            continue
        for plugin_dir in sorted((p for p in plugins_root.iterdir() if p.is_dir()), key=lambda p: p.name.lower()):
            for fname in _PLUGIN_MCP_FILENAMES:
                cand = plugin_dir / fname
                if cand.is_file():
                    resolved = cand.resolve()
                    if resolved not in seen:
                        seen.add(resolved)
                        found.append(
                            (
                                plugin_dir.name,
                                ClientConfigTarget(client_name, cand, "json", "mcpServers"),
                            )
                        )
    return found


def atomic_write_bytes(path: Path, data: bytes) -> None:
    """Atomically write bytes via pid.uuid.tmp and os.replace."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_name(f"{path.name}.{os.getpid()}.{uuid4().hex}.tmp")
    try:
        tmp_path.write_bytes(data)
        os.replace(tmp_path, path)
    finally:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)


def create_backup(path: Path) -> Path:
    """Create a timestamped backup next to the target config file."""
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    bak_path = path.with_name(f"{path.name}.{stamp}.{uuid4().hex[:6]}.bak")
    bak_path.write_bytes(path.read_bytes())
    return bak_path


def find_latest_backup(path: Path) -> Path | None:
    """Return the newest timestamped backup for path, if present."""
    if not path.parent.exists():
        return None
    candidates = sorted(path.parent.glob(f"{path.name}.*.bak"))
    return candidates[-1] if candidates else None


def _toml_key(k: str) -> str:
    return k if _TOML_BARE_KEY_RE.match(k) else json.dumps(k, ensure_ascii=False)


def _toml_scalar(val: Any) -> str:
    if isinstance(val, bool):
        return "true" if val else "false"
    if isinstance(val, (int, float)):
        return str(val)
    if isinstance(val, str):
        return json.dumps(val, ensure_ascii=False)
    if isinstance(val, Mapping):
        inner = ", ".join(f"{_toml_key(str(k))} = {_toml_scalar(v)}" for k, v in val.items())
        return "{ " + inner + " }"
    if isinstance(val, list):
        return "[" + ", ".join(_toml_scalar(item) for item in val) + "]"
    return json.dumps(str(val), ensure_ascii=False)


def _is_array_of_tables(val: Any) -> bool:
    return isinstance(val, list) and len(val) > 0 and all(isinstance(item, Mapping) for item in val)


def dump_toml(data: Mapping[str, Any]) -> str:
    """Serialize nested mappings, arrays-of-tables, and scalars into valid TOML."""
    lines: list[str] = []

    def _emit_table(tbl: Mapping[str, Any], prefix: tuple[str, ...], *, is_array_item: bool = False) -> None:
        scalars: list[tuple[str, Any]] = []
        subtables: list[tuple[str, Mapping[str, Any]]] = []
        array_tables: list[tuple[str, list[Mapping[str, Any]]]] = []
        for k, v in tbl.items():
            if isinstance(v, Mapping):
                subtables.append((str(k), v))
            elif _is_array_of_tables(v):
                array_tables.append((str(k), list(v)))
            else:
                scalars.append((str(k), v))
        if prefix:
            header = ".".join(_toml_key(p) for p in prefix)
            if is_array_item:
                lines.append(f"[[{header}]]")
            elif scalars or (not subtables and not array_tables):
                lines.append(f"[{header}]")
        for k, v in scalars:
            lines.append(f"{_toml_key(k)} = {_toml_scalar(v)}")
        if prefix and (scalars or is_array_item):
            lines.append("")
        for k, sub in subtables:
            _emit_table(sub, (*prefix, k))
        for k, items in array_tables:
            for item in items:
                _emit_table(item, (*prefix, k), is_array_item=True)

    _emit_table(data, ())
    return "\n".join(lines).rstrip() + "\n"


def load_structured_config(target: ClientConfigTarget) -> tuple[str, dict[str, Any]]:
    """Read UTF-8-SIG config file and parse JSON or TOML."""
    raw = read_text_utf8_sig(target.path)
    if not raw.strip():
        return raw, {}
    if target.fmt == "toml":
        return raw, dict(tomllib.loads(raw))
    data = json.loads(raw)
    if not isinstance(data, dict):
        raise ValueError(f"Expected JSON object in {target.path}")
    return raw, data


def _is_gui_desktop_exe(path: Path) -> bool:
    """Return True if path points to the Tauri GUI ToolLens.exe rather than the CLI binary."""
    if sys.platform != "win32":
        return False
    try:
        if path.name.lower() != "toollens.exe":
            return False
        parent = path.parent
        return (
            (parent / "toollens-backend.exe").is_file()
            or (parent / "WebView2Loader.dll").is_file()
            or (parent / "bin" / "toollens.exe").is_file()
        )
    except OSError:
        return False


def resolve_toollens_command() -> str:
    """Resolve an absolute `toollens` CLI executable path; never return the GUI desktop exe."""
    exe_name = "toollens.exe" if sys.platform == "win32" else "toollens"
    local_app = os.environ.get("LOCALAPPDATA", "").strip()

    # 1. Prefer the installed CLI sidecar under %LOCALAPPDATA%\Programs\ToolLens\bin\toollens.exe.
    if local_app:
        installed_cli = Path(local_app) / "Programs" / "ToolLens" / "bin" / exe_name
        try:
            if installed_cli.is_file():
                resolved_cli = installed_cli.resolve()
                if not _is_gui_desktop_exe(resolved_cli):
                    return str(resolved_cli)
        except OSError:
            pass

    # 2. If running frozen, prefer sibling bin/<exe_name>.
    try:
        sys_dir = Path(sys.executable).resolve().parent
        if getattr(sys, "frozen", False):
            frozen_cli = sys_dir / "bin" / exe_name
            if frozen_cli.is_file():
                resolved_frozen = frozen_cli.resolve()
                if not _is_gui_desktop_exe(resolved_frozen):
                    return str(resolved_frozen)
    except OSError:
        sys_dir = None

    # 3. Check PATH, always resolving to an absolute path and never returning the GUI desktop exe.
    found = shutil.which("toollens")
    if found:
        try:
            resolved = Path(found).resolve()
            if resolved.is_file() and resolved.is_absolute() and not _is_gui_desktop_exe(resolved):
                return str(resolved)
        except OSError:
            pass

    # 4. Fallback to sibling exe next to sys.executable if it is not the GUI desktop exe.
    if sys_dir is not None:
        try:
            cand = sys_dir / exe_name
            if cand.is_file():
                resolved_cand = cand.resolve()
                if not _is_gui_desktop_exe(resolved_cand):
                    return str(resolved_cand)
        except OSError:
            pass
    return "toollens"


def is_toollens_mcp_self(cmd: str, args: Sequence[str]) -> bool:
    """Return True if a command/args pair launches ToolLens's own `toollens mcp` server."""
    base = Path(cmd.replace("\\", "/")).name.lower()
    if base in ("toollens", "toollens.exe") and args and args[0] == "mcp":
        return True
    return "python" in base and len(args) >= 3 and args[0] == "-m" and args[1] == "toollens.cli" and args[2] == "mcp"


def needs_wrapper_repair(cmd: str, args: Sequence[str]) -> bool:
    """Return True if a wrapped proxy or self-MCP command uses a relative or broken executable path."""
    if not (is_already_wrapped(cmd, args) or is_toollens_mcp_self(cmd, args)):
        return False
    raw = (cmd or "").strip()
    if not raw:
        return True
    if raw.startswith("."):
        return True
    if "/" in raw or "\\" in raw:
        try:
            target_path = Path(raw)
            return not target_path.is_file() or _is_gui_desktop_exe(target_path)
        except OSError:
            return True
    if raw.lower() in ("toollens", "toollens.exe"):
        found = shutil.which("toollens")
        if not found:
            return True
        try:
            return _is_gui_desktop_exe(Path(found).resolve())
        except OSError:
            return True
    return False


def is_already_wrapped(cmd: str, args: Sequence[str]) -> bool:
    """Return True if a command/args pair is already wrapped by `toollens proxy`."""
    base = Path(cmd.replace("\\", "/")).name.lower()
    if base in ("toollens", "toollens.exe") and args and args[0] == "proxy":
        return True
    return "python" in base and len(args) >= 3 and args[0] == "-m" and args[1] == "toollens.cli" and args[2] == "proxy"


def unwrap_command(cmd: str, args: Sequence[str]) -> tuple[str, list[str]] | None:
    """Extract the original (command, args) from a `toollens proxy ... -- <cmd> <args>` wrapper."""
    if not is_already_wrapped(cmd, args) or "--" not in args:
        return None
    orig = list(args)[list(args).index("--") + 1 :]
    return (orig[0], orig[1:]) if orig else None
