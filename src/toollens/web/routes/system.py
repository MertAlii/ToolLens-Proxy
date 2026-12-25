"""System health, Docker readiness, and user settings API routes."""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import shlex
import shutil
import subprocess
import sys
import time
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Any, Literal
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from toollens import __version__
from toollens.analyzers.honeypot import check_docker_status
from toollens.analyzers.protocol import detect_target
from toollens.core.config import get_db_path, get_pins_path, get_toollens_dir
from toollens.core.i18n import resolve_lang
from toollens.core.rules import get_default_rules
from toollens.core.ssrf import SSRFError
from toollens.core.store import ToolLensStore
from toollens.core.subprocess_util import no_window_kwargs
from toollens.core.updater import apply_windows_update, check_for_update
from toollens.proxy.notify import send_os_notification_async
from toollens.proxy.pins import PinStore
from toollens.web.routes._skills_cache import reset_skill_cache
from toollens.web.state import (
    WebSettingsPatch,
    get_log_buffer,
    load_web_settings,
    save_web_settings,
)

router = APIRouter(prefix="/api/system", tags=["system"])
_log = logging.getLogger("toollens.web.terminal")

TERMINAL_ALLOWED_SUBCOMMANDS = frozenset(
    {
        "doctor",
        "scan",
        "skills",
        "pins",
        "proxy",
        "bench",
        "wrap",
        "unwrap",
        "honeypot",
        "mcp",
        "ai",
        "watch",
        "update",
        "--version",
        "--help",
    }
)
_TERMINAL_FORBIDDEN_FLAGS = frozenset({"--apply", "--out", "--output", "--force", "--rules", "-o", "-f"})
_TERMINAL_FORBIDDEN_PINS_ACTIONS = frozenset({"clear", "remove", "delete", "reset"})
_TERMINAL_ALLOWED_MCP_ACTIONS = frozenset({"status", "install", "uninstall", "--help", "-h"})
_TERMINAL_ALLOWED_PROXY_ACTIONS = frozenset({"status", "--live-test", "--help", "-h"})
_OFFICIAL_RELEASE_PREFIX = "https://github.com/MertAlii/ToolLens-Proxy/releases/download/"
_EXPORT_ALLOWED_EXTS = frozenset({".json", ".sarif", ".html", ".md", ".csv", ".tex", ".txt"})
_EXPORT_MAX_BYTES = 10 * 1024 * 1024  # 10 MiB
TERMINAL_TIMEOUT_SECONDS = 45.0


class TerminalRunRequest(BaseModel):
    """Payload for POST /api/system/terminal/run."""

    command: str = Field(..., min_length=1, max_length=2000)
    cwd: str | None = None


_TERMINAL_COMMANDS_META: tuple[dict[str, Any], ...] = (
    {
        "cmd": "toollens doctor",
        "label_tr": "Sistem Tanısı",
        "label_en": "System Doctor",
        "category": "system",
        "desc_tr": "SQLite WAL, kurallar, pinler ve istemci MCP durumunu kontrol eder.",
        "desc_en": "Check SQLite WAL, rules, pins, and local client MCP status.",
        "runnable_immediately": True,
    },
    {
        "cmd": "toollens scan .",
        "label_tr": "Dizini Tara",
        "label_en": "Scan Directory",
        "category": "scan",
        "desc_tr": "Aktif çalışma dizinini MCP güvenlik risklerine karşı tarar.",
        "desc_en": "Scan the active working directory for MCP security risks.",
        "runnable_immediately": True,
    },
    {
        "cmd": "toollens skills",
        "label_tr": "Skill ve Eklenti Tara",
        "label_en": "Scan Skills & Plugins",
        "category": "scan",
        "desc_tr": "Yerel AI ajan skill, kural ve eklenti dosyalarını analiz eder.",
        "desc_en": "Analyze local AI agent skills, instructions, and plugin files.",
        "runnable_immediately": True,
    },
    {
        "cmd": "toollens pins list",
        "label_tr": "Pinli Sözleşmeler",
        "label_en": "Pinned Contracts",
        "category": "guard",
        "desc_tr": "Kriptografik olarak sabitlenmiş MCP araç sözleşmelerini listeler.",
        "desc_en": "List cryptographically pinned MCP tool contracts.",
        "runnable_immediately": True,
    },
    {
        "cmd": "toollens wrap",
        "label_tr": "Koruma Önizlemesi",
        "label_en": "Preview Guard Wrap",
        "category": "guard",
        "desc_tr": "AI istemci yapılandırmaları için salt-okunur proxy diff önizler.",
        "desc_en": "Preview read-only proxy wrap diffs for local AI client configs.",
        "runnable_immediately": True,
    },
    {
        "cmd": "toollens unwrap --dry-run",
        "label_tr": "Kaldırma Önizlemesi",
        "label_en": "Preview Unwrap",
        "category": "guard",
        "desc_tr": "Proxy sarmalamasını kaldırmadan önce kuru çalıştırma farkı gösterir.",
        "desc_en": "Show dry-run diff before unwrapping ToolLens proxy entries.",
        "runnable_immediately": True,
    },
    {
        "cmd": "toollens proxy status",
        "label_tr": "Proxy Durumu",
        "label_en": "Proxy Status",
        "category": "guard",
        "desc_tr": "Aktif koruma politikası, DLP modu, pinler ve son olay özetini gösterir.",
        "desc_en": "Show active guard policy, DLP mode, pins, and recent event summary.",
        "runnable_immediately": True,
    },
    {
        "cmd": "toollens mcp status",
        "label_tr": "MCP Sunucu Durumu",
        "label_en": "MCP Server Status",
        "category": "guard",
        "desc_tr": "7 AI istemcisinde ToolLens MCP kurulum durumunu listeler.",
        "desc_en": "List ToolLens MCP installation status across 7 AI clients.",
        "runnable_immediately": True,
    },
    {
        "cmd": "toollens honeypot",
        "label_tr": "Honeypot Durumu",
        "label_en": "Honeypot Status",
        "category": "system",
        "desc_tr": "Docker sandbox ve yalıtılmış honeypot hazırlığını denetler.",
        "desc_en": "Check Docker sandbox and isolated honeypot readiness.",
        "runnable_immediately": True,
    },
    {
        "cmd": "toollens bench --skills",
        "label_tr": "Skill Benchmark",
        "label_en": "Skill Benchmark",
        "category": "benchmark",
        "desc_tr": "20 vakalık etiketli skill güvenlik benchmark paketini çalıştırır.",
        "desc_en": "Run the 20-case labeled skill security benchmark suite.",
        "runnable_immediately": True,
    },
    {
        "cmd": "toollens bench --latency",
        "label_tr": "Gecikme Benchmarkı",
        "label_en": "Latency Benchmark",
        "category": "benchmark",
        "desc_tr": "Runtime proxy gecikme mikro-benchmarkını ölçer.",
        "desc_en": "Measure runtime proxy latency micro-benchmark metrics.",
        "runnable_immediately": True,
    },
    {
        "cmd": "toollens bench --ablation",
        "label_tr": "Ablasyon Çalışması",
        "label_en": "Ablation Study",
        "category": "benchmark",
        "desc_tr": "4 yapılandırmalı tespit ablasyon karşılaştırmasını çalıştırır.",
        "desc_en": "Run the 4-configuration detection ablation study.",
        "runnable_immediately": True,
    },
    {
        "cmd": "toollens watch --once",
        "label_tr": "İzleme Anlık Görüntüsü",
        "label_en": "Watch Snapshot",
        "category": "guard",
        "desc_tr": "İstemci MCP ve skill dosyalarında tek seferlik kontrol yapar.",
        "desc_en": "Run a single check pass over client MCP configs and skills.",
        "runnable_immediately": True,
    },
    {
        "cmd": "toollens update",
        "label_tr": "Güncelleme Kontrolü",
        "label_en": "Check Updates",
        "category": "system",
        "desc_tr": "GitHub sürümlerinde daha yeni bir ToolLens sürümü arar.",
        "desc_en": "Check GitHub releases for a newer ToolLens version.",
        "runnable_immediately": True,
    },
    {
        "cmd": 'toollens ai "Summarize my local MCP risks"',
        "label_tr": "AI Güvenlik Sorusu",
        "label_en": "Ask AI Assistant",
        "category": "ai",
        "desc_tr": "Yapay zeka asistanına tek seferlik güvenlik sorusu sorar.",
        "desc_en": "Ask the AI security assistant a single-shot question.",
        "runnable_immediately": False,
    },
    {
        "cmd": "toollens --version",
        "label_tr": "Sürüm Bilgisi",
        "label_en": "Version Info",
        "category": "system",
        "desc_tr": "Kurulu ToolLens sürüm numarasını gösterir.",
        "desc_en": "Print the installed ToolLens version string.",
        "runnable_immediately": True,
    },
    {
        "cmd": "toollens --help",
        "label_tr": "Yardım",
        "label_en": "Help",
        "category": "system",
        "desc_tr": "Tüm CLI komutlarını ve seçeneklerini listeler.",
        "desc_en": "List available CLI commands and options.",
        "runnable_immediately": True,
    },
)


def _resolve_terminal_argv(args: list[str]) -> list[str]:
    """Build subprocess argv for source Python or frozen PyInstaller sidecar."""
    if getattr(sys, "frozen", False):
        return [sys.executable, *args]
    return [sys.executable, "-m", "toollens.cli", *args]


def _resolve_terminal_cwd(requested_cwd: str | None = None) -> str:
    """Resolve and validate working directory for web terminal subprocess execution."""
    if requested_cwd is not None and requested_cwd.strip():
        candidate = Path(requested_cwd.strip()).expanduser()
        if not candidate.is_dir():
            raise HTTPException(
                status_code=400,
                detail=f"Working directory does not exist or is not a directory: {requested_cwd!r}",
            )
        return str(candidate.resolve())
    try:
        current = Path.cwd()
    except OSError:
        return str(Path.home())
    normalized = str(current).lower().replace("/", "\\")
    if (
        "\\programs\\toollens" in normalized
        or normalized.endswith("\\windows\\system32")
        or "\\windows\\system32\\" in normalized
        or normalized.endswith("\\windows\\syswow64")
        or "\\windows\\syswow64\\" in normalized
    ):
        return str(Path.home())
    return str(current)


class UpdateApplyRequest(BaseModel):
    """Optional explicit download URL for POST /api/system/update/apply."""

    download_url: str | None = None


class ExportFileRequest(BaseModel):
    """Payload for POST /api/system/export."""

    filename: str = Field(..., min_length=1, max_length=255)
    content: str


class PickPathRequest(BaseModel):
    """Payload for POST /api/system/pick-path."""

    mode: Literal["folder", "file"] = "folder"


_UNSAFE_FILENAME_RE = re.compile(r'[<>:"/\\|?*\x00-\x1f]+')


def _sanitize_export_filename(raw: str) -> str:
    leaf = Path(raw.replace("\\", "/")).name
    cleaned = _UNSAFE_FILENAME_RE.sub("_", leaf).strip(" .")
    if not cleaned or cleaned in (".", ".."):
        return "toollens-export.txt"
    return cleaned[:180]


def detect_os_theme() -> Literal["light", "dark"] | None:
    """Detect the active OS application color theme (light/dark) or None if unknown."""
    if sys.platform == "win32":
        try:
            import winreg

            key_path = r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize"
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, key_path) as key:
                val, _ = winreg.QueryValueEx(key, "AppsUseLightTheme")
                return "dark" if int(val) == 0 else "light"
        except Exception:
            return None
    if sys.platform == "darwin":
        try:
            res = subprocess.run(
                ["defaults", "read", "-g", "AppleInterfaceStyle"],
                capture_output=True,
                text=True,
                timeout=2,
                check=False,
            )
            return "dark" if (res.stdout or "").strip() == "Dark" else "light"
        except Exception:
            return None
    return None


def _pick_path_sync(mode: Literal["folder", "file"]) -> str | None:
    if sys.platform == "win32":
        if mode == "folder":
            ps_script = (
                "Add-Type -AssemblyName System.Windows.Forms; "
                "$owner = New-Object System.Windows.Forms.Form; "
                "$owner.TopMost = $true; $owner.StartPosition = 'Manual'; $owner.Location = New-Object System.Drawing.Point(-32000, -32000); "
                "$d = New-Object System.Windows.Forms.FolderBrowserDialog; "
                "$d.Description = 'Select folder for ToolLens'; "
                "try { if ($d.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $d.SelectedPath } } "
                "finally { $d.Dispose(); $owner.Dispose() }"
            )
        else:
            ps_script = (
                "Add-Type -AssemblyName System.Windows.Forms; "
                "$owner = New-Object System.Windows.Forms.Form; "
                "$owner.TopMost = $true; $owner.StartPosition = 'Manual'; $owner.Location = New-Object System.Drawing.Point(-32000, -32000); "
                "$d = New-Object System.Windows.Forms.OpenFileDialog; "
                "$d.Title = 'Select file for ToolLens'; "
                "try { if ($d.ShowDialog($owner) -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $d.FileName } } "
                "finally { $d.Dispose(); $owner.Dispose() }"
            )
        try:
            res = subprocess.run(
                ["powershell", "-NoProfile", "-NonInteractive", "-STA", "-Command", ps_script],
                capture_output=True,
                text=True,
                timeout=60,
                check=False,
                **no_window_kwargs(),
            )
            chosen = (res.stdout or "").strip()
            if res.returncode == 0 and chosen:
                return chosen
            return None
        except subprocess.TimeoutExpired:
            return None
        except Exception:
            pass
    try:
        import tkinter as tk
        from tkinter import filedialog

        root = tk.Tk()
        root.withdraw()
        try:
            root.attributes("-topmost", True)
        except Exception:
            pass
        try:
            chosen = filedialog.askdirectory() if mode == "folder" else filedialog.askopenfilename()
            return chosen.strip() or None
        finally:
            root.destroy()
    except Exception:
        return None


@router.get("/os-theme")
async def get_os_theme() -> dict[str, Literal["light", "dark"] | None]:
    """Return the active OS application theme ('light', 'dark', or None)."""
    return {"theme": detect_os_theme()}


@router.get("/health")
async def system_health() -> dict[str, Any]:
    """Return backend version, SQLite WAL status, rules, and pins summary."""
    settings = load_web_settings()
    db_path = get_db_path()
    pins_path = get_pins_path()
    with ToolLensStore(db_path) as store:
        wal_mode = store.journal_mode()
        scans_count = len(store.list_scans(limit=100))
        events_count = len(store.list_proxy_events(limit=100))
    return {
        "status": "ok",
        "version": __version__,
        "python": sys.version.split()[0],
        "lang": resolve_lang(config_lang=settings.lang),
        "toollens_dir": str(get_toollens_dir()),
        "journal_mode": wal_mode,
        "rules_loaded": len(get_default_rules()),
        "pins_count": len(PinStore(pins_path).list_pins()),
        "recent_scans": scans_count,
        "recent_proxy_events": events_count,
    }


@router.get("/docker")
async def system_docker(refresh: bool = False) -> dict[str, Any]:
    """Probe local Docker daemon readiness (cached 8s unless refresh=true)."""
    ds = await check_docker_status(refresh=refresh)
    return {
        "available": ds.available,
        "daemon_running": ds.daemon_running,
        "cli_installed": ds.cli_installed,
        "version": ds.version,
        "error": ds.error,
        "guidance_en": ds.guidance_en,
        "guidance_tr": ds.guidance_tr,
    }


@router.get("/logs")
async def get_logs(limit: int = 200) -> dict[str, Any]:
    """Return the most recent backend log lines from the in-memory ring buffer."""
    return {"logs": get_log_buffer().snapshot(limit=max(1, min(limit, 500)))}


@router.get("/logs/stream")
async def stream_logs(request: Request, replay: int = 50, limit: int | None = None) -> StreamingResponse:
    """Stream backend log lines over SSE (`event: log_line`); `limit` ends the stream after N lines."""
    buf = get_log_buffer()

    async def _gen() -> AsyncIterator[str]:
        yield ": connected\n\n"
        last_id, sent = 0, 0
        if replay > 0:
            for entry in buf.snapshot(limit=min(replay, 500)):
                last_id = max(last_id, entry["id"])
                yield f"event: log_line\ndata: {json.dumps(entry, ensure_ascii=False)}\n\n"
                sent += 1
                if limit is not None and sent >= limit:
                    return
        else:
            tail = buf.snapshot(limit=1)
            last_id = tail[-1]["id"] if tail else 0
        while not await request.is_disconnected():
            fresh = buf.snapshot(limit=500, after_id=last_id)
            for entry in fresh:
                last_id = max(last_id, entry["id"])
                yield f"event: log_line\ndata: {json.dumps(entry, ensure_ascii=False)}\n\n"
                sent += 1
                if limit is not None and sent >= limit:
                    return
            if not fresh:
                yield ": keepalive\n\n"
            await asyncio.sleep(0.5)

    return StreamingResponse(_gen(), media_type="text/event-stream")


def parse_terminal_command(raw: str) -> list[str]:
    """Parse and validate a terminal command line against the safe subcommand allowlist."""
    try:
        tokens = shlex.split(raw, posix=(os.name != "nt"))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid command syntax: {exc}") from exc
    tokens = [t.strip('"').strip("'") if os.name == "nt" else t for t in tokens]
    if tokens and tokens[0].lower() in ("toollens", "toollens.exe"):
        tokens = tokens[1:]
    if not tokens:
        raise HTTPException(status_code=400, detail="Empty command")
    sub = tokens[0]
    if sub not in TERMINAL_ALLOWED_SUBCOMMANDS:
        allowed = ", ".join(sorted(TERMINAL_ALLOWED_SUBCOMMANDS))
        raise HTTPException(status_code=400, detail=f"Subcommand not allowed: {sub!r}. Allowed: {allowed}")
    for tok in tokens[1:]:
        flag = tok.split("=", 1)[0]
        if flag in _TERMINAL_FORBIDDEN_FLAGS or (
            tok.startswith("-") and not tok.startswith("--") and tok[:2] in ("-o", "-f")
        ):
            raise HTTPException(status_code=400, detail=f"Flag not allowed in web terminal: {tok}")
    if sub == "pins":
        for tok in tokens[1:]:
            if tok.lower() in _TERMINAL_FORBIDDEN_PINS_ACTIONS:
                raise HTTPException(status_code=400, detail=f"Mutating pins action not allowed in web terminal: {tok}")
    if sub == "unwrap":
        rest = {tok.lower() for tok in tokens[1:]}
        if not (rest & {"--dry-run", "--help", "-h"}):
            raise HTTPException(
                status_code=400,
                detail="Mutating unwrap is not allowed in web terminal; pass --dry-run.",
            )
    if sub == "mcp":
        if len(tokens) < 2 or tokens[1].lower() not in _TERMINAL_ALLOWED_MCP_ACTIONS:
            raise HTTPException(
                status_code=400,
                detail="Interactive stdio MCP mode is not allowed in web terminal; use 'toollens mcp status'.",
            )
    if sub == "proxy":
        if len(tokens) < 2 or tokens[1].lower() not in _TERMINAL_ALLOWED_PROXY_ACTIONS or "--" in tokens[1:]:
            raise HTTPException(
                status_code=400,
                detail="Executable stdio proxy mode is not allowed in web terminal; use 'toollens proxy status' or 'toollens proxy --live-test'.",
            )
    if sub == "scan":
        positionals = [tok for tok in tokens[1:] if not tok.startswith("-")]
        for target_arg in positionals:
            try:
                spec = detect_target(target_arg)
            except Exception:
                continue
            if spec.target_type == "stdio_cmd":
                raise HTTPException(
                    status_code=400,
                    detail="Executable stdio commands are not allowed in web terminal scan.",
                )
    return tokens


@router.get("/terminal/meta")
async def terminal_meta() -> dict[str, Any]:
    """Return active terminal cwd, version, frozen state, and synced command catalog."""
    return {
        "cwd": _resolve_terminal_cwd(None),
        "version": __version__,
        "frozen": bool(getattr(sys, "frozen", False)),
        "commands": list(_TERMINAL_COMMANDS_META),
    }


@router.post("/terminal/run")
async def terminal_run(req: TerminalRunRequest) -> dict[str, Any]:
    """Run an allowlisted ToolLens CLI subcommand (never via a shell) and return its output."""
    args = parse_terminal_command(req.command)
    resolved_cwd = _resolve_terminal_cwd(req.cwd)
    argv = _resolve_terminal_argv(args)
    env = {**os.environ, "PYTHONUTF8": "1", "PYTHONIOENCODING": "utf-8", "NO_COLOR": "1"}
    started = time.perf_counter()
    proc = await asyncio.create_subprocess_exec(
        *argv,
        cwd=resolved_cwd,
        stdin=asyncio.subprocess.DEVNULL,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        env=env,
        **no_window_kwargs(),
    )
    timed_out = False
    try:
        out_b, err_b = await asyncio.wait_for(proc.communicate(), timeout=TERMINAL_TIMEOUT_SECONDS)
    except asyncio.TimeoutError:
        timed_out = True
        try:
            proc.kill()
        except ProcessLookupError:
            pass
        out_b, err_b = b"", b"Timed out after 45s"
        try:
            await asyncio.wait_for(proc.wait(), timeout=3.0)
        except (asyncio.TimeoutError, ProcessLookupError):
            pass
    duration_ms = round((time.perf_counter() - started) * 1000.0, 2)
    exit_code = proc.returncode if proc.returncode is not None else -1
    cmd_str = "toollens " + " ".join(args)
    _log.info("terminal: %s (cwd=%s) -> exit=%s (%.0fms)", cmd_str, resolved_cwd, exit_code, duration_ms)
    return {
        "ok": exit_code == 0 and not timed_out,
        "exit_code": exit_code,
        "stdout": out_b.decode("utf-8", errors="replace"),
        "stderr": err_b.decode("utf-8", errors="replace"),
        "duration_ms": duration_ms,
        "command": cmd_str,
        "cwd": resolved_cwd,
    }


_AUTOSTART_REG_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"
_AUTOSTART_VALUE_NAME = "ToolLens"


def apply_os_autostart(enabled: bool) -> bool:
    """Register or remove Windows HKCU Run autostart entry for ToolLens --minimized."""
    if os.environ.get("TOOLLENS_DISABLE_AUTOSTART_REG") == "1":
        return False
    if sys.platform != "win32":
        return False
    try:
        import winreg

        with winreg.CreateKeyEx(
            winreg.HKEY_CURRENT_USER,
            _AUTOSTART_REG_KEY,
            0,
            winreg.KEY_SET_VALUE,
        ) as key:
            if enabled:
                local_app = os.environ.get("LOCALAPPDATA", "").strip()
                if not local_app:
                    return False
                exe_path = Path(local_app) / "Programs" / "ToolLens" / "ToolLens.exe"
                winreg.SetValueEx(key, _AUTOSTART_VALUE_NAME, 0, winreg.REG_SZ, f'"{exe_path}" --minimized')
            else:
                try:
                    winreg.DeleteValue(key, _AUTOSTART_VALUE_NAME)
                except FileNotFoundError:
                    pass
        return True
    except Exception as exc:
        _log.warning("Failed to update Windows autostart registry entry: %s", exc)
        return False


@router.get("/settings")
async def get_settings() -> dict[str, Any]:
    """Return persisted settings without ever echoing raw ai_api_key."""
    return load_web_settings().public_dict()


@router.put("/settings")
async def update_settings(patch: WebSettingsPatch) -> dict[str, Any]:
    """Update persisted settings and return sanitized representation."""
    updated = save_web_settings(patch)
    if patch.autostart_enabled is not None:
        apply_os_autostart(updated.autostart_enabled)
    return updated.public_dict()


@router.get("/update")
async def system_check_update() -> dict[str, Any]:
    """Check GitHub Releases for a newer ToolLens version."""
    return (await check_for_update()).to_dict()


@router.post("/update/apply")
async def system_apply_update(req: UpdateApplyRequest | None = None) -> dict[str, Any]:
    """Download and silently apply a verified official GitHub Windows installer update."""
    download_url = (req.download_url or "").strip() if req else ""
    if download_url:
        if not download_url.startswith(_OFFICIAL_RELEASE_PREFIX):
            raise HTTPException(
                status_code=400,
                detail="Only official MertAlii/ToolLens-Proxy GitHub release URLs are permitted.",
            )
    else:
        status = await check_for_update()
        if not status.update_available or not status.download_url:
            raise HTTPException(
                status_code=400,
                detail=status.error or "No newer Windows installer release is available.",
            )
        download_url = status.download_url
    try:
        return await apply_windows_update(download_url)
    except SSRFError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Update failed: {exc}") from exc


@router.post("/export")
async def export_to_downloads(req: ExportFileRequest) -> dict[str, Any]:
    """Save exported report content into ~/Downloads/ToolLens/<safe-filename>."""
    encoded = req.content.encode("utf-8")
    if len(encoded) > _EXPORT_MAX_BYTES:
        raise HTTPException(status_code=413, detail="Export content exceeds 10 MiB limit.")
    safe_name = _sanitize_export_filename(req.filename)
    ext = Path(safe_name).suffix.lower()
    if ext not in _EXPORT_ALLOWED_EXTS:
        allowed = ", ".join(sorted(_EXPORT_ALLOWED_EXTS))
        raise HTTPException(
            status_code=400,
            detail=f"Export file extension {ext or '<none>'!r} not allowed. Allowed: {allowed}",
        )
    export_dir = Path.home() / "Downloads" / "ToolLens"
    export_dir.mkdir(parents=True, exist_ok=True)
    dest = export_dir / safe_name
    tmp = dest.with_name(f"{dest.name}.{os.getpid()}.{uuid4().hex}.tmp")
    try:
        tmp.write_bytes(encoded)
        os.replace(tmp, dest)
    finally:
        if tmp.exists():
            tmp.unlink(missing_ok=True)
    return {"saved": True, "path": str(dest), "filename": dest.name}


@router.post("/pick-path")
async def pick_local_path(req: PickPathRequest | None = None) -> dict[str, Any]:
    """Open a native OS folder/file picker dialog and return the chosen path."""
    mode: Literal["folder", "file"] = req.mode if req is not None else "folder"
    selected = await asyncio.to_thread(_pick_path_sync, mode)
    return {"path": selected, "cancelled": not bool(selected)}


class NotificationReadRequest(BaseModel):
    """Payload for POST /api/system/notifications/read."""

    id: str | None = None


@router.get("/notifications")
async def list_notifications(request: Request) -> dict[str, Any]:
    """Return persisted in-app notifications newest-first with unread_count."""
    items, unread = request.app.state.web.notifications.list_items()
    return {"items": items, "unread_count": unread}


@router.post("/notifications/read")
async def mark_notifications_read(request: Request, req: NotificationReadRequest | None = None) -> dict[str, Any]:
    """Mark a single notification or all notifications as read."""
    item_id = req.id if req is not None else None
    unread = request.app.state.web.notifications.mark_read(item_id)
    return {"ok": True, "unread_count": unread}


@router.delete("/notifications")
async def clear_notifications(request: Request) -> dict[str, Any]:
    """Clear all notifications from the NotificationHub."""
    cleared = request.app.state.web.notifications.clear()
    return {"ok": True, "cleared": cleared}


@router.post("/notifications/test")
async def send_test_notification(request: Request) -> dict[str, Any]:
    """Emit a synthetic system_test notification to in-app hub, SSE stream, and OS fallback."""
    settings = load_web_settings()
    item = request.app.state.web.notifications.push(
        kind="system_test",
        severity="info",
        title_tr="ToolLens Test Bildirimi",
        title_en="ToolLens Test Notification",
        body_tr="Canlı bildirim kanalı ve masaüstü uyarıları sorunsuz çalışıyor.",
        body_en="Live notification stream and desktop alerts are working properly.",
        route="/guard",
        metadata={"test": True},
    )
    is_tr = str(settings.lang).lower().startswith("tr")
    send_os_notification_async(
        item.title_tr if is_tr else item.title_en,
        item.body_tr if is_tr else item.body_en,
        severity="low",
        sound=bool(settings.notification_sound),
    )
    return item.model_dump(mode="json")


@router.get("/notifications/stream")
async def stream_notifications(request: Request, limit: int | None = None) -> StreamingResponse:
    """Stream live NotificationItem events over SSE with periodic keepalive comments."""
    hub = request.app.state.web.notifications

    async def _gen() -> AsyncIterator[str]:
        queue = hub.subscribe()
        sent = 0
        try:
            yield ": connected\n\n"
            while not await request.is_disconnected():
                try:
                    item = await asyncio.wait_for(queue.get(), timeout=15.0)
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
                    continue
                yield f"event: notification\ndata: {item.model_dump_json()}\n\n"
                sent += 1
                if limit is not None and sent >= limit:
                    return
        finally:
            hub.unsubscribe(queue)

    return StreamingResponse(_gen(), media_type="text/event-stream")


@router.get("/events/stream")
async def stream_unified_events(
    request: Request,
    replay: int = 5,
    limit: int | None = None,
) -> StreamingResponse:
    """Stream both ProxyEvent and NotificationItem records on a single SSE connection."""
    web_state = request.app.state.web
    broker = web_state.broker
    hub = web_state.notifications
    safe_replay = max(0, min(replay, 50))

    async def _gen() -> AsyncIterator[str]:
        proxy_q = broker.subscribe()
        notif_q = hub.subscribe()
        seen_proxy_ids: set[str] = set()
        sent = 0
        proxy_task: asyncio.Task[Any] | None = None
        notif_task: asyncio.Task[Any] | None = None
        try:
            yield ": connected\n\n"
            if safe_replay > 0:
                def _load_recent() -> list[Any]:
                    with ToolLensStore() as store:
                        return list(reversed(store.list_proxy_events(limit=safe_replay)))

                recent = await asyncio.to_thread(_load_recent)
                for ev in recent:
                    seen_proxy_ids.add(ev.event_id)
                    yield f"event: proxy_event\ndata: {ev.model_dump_json()}\n\n"
                    sent += 1
                    if limit is not None and sent >= limit:
                        return

            proxy_task = asyncio.create_task(proxy_q.get())
            notif_task = asyncio.create_task(notif_q.get())

            while not await request.is_disconnected():
                done, _pending = await asyncio.wait(
                    {proxy_task, notif_task},
                    timeout=15.0,
                    return_when=asyncio.FIRST_COMPLETED,
                )
                if not done:
                    yield ": keepalive\n\n"
                    continue

                if proxy_task in done:
                    ev = proxy_task.result()
                    proxy_task = asyncio.create_task(proxy_q.get())
                    if ev.event_id not in seen_proxy_ids:
                        seen_proxy_ids.add(ev.event_id)
                        yield f"event: proxy_event\ndata: {ev.model_dump_json()}\n\n"
                        sent += 1
                        if limit is not None and sent >= limit:
                            return

                if notif_task in done:
                    item = notif_task.result()
                    notif_task = asyncio.create_task(notif_q.get())
                    yield f"event: notification\ndata: {item.model_dump_json()}\n\n"
                    sent += 1
                    if limit is not None and sent >= limit:
                        return
        finally:
            for t in (proxy_task, notif_task):
                if t is not None and not t.done():
                    t.cancel()
            await asyncio.gather(
                *[t for t in (proxy_task, notif_task) if t is not None],
                return_exceptions=True,
            )
            broker.unsubscribe(proxy_q)
            hub.unsubscribe(notif_q)

    return StreamingResponse(_gen(), media_type="text/event-stream")


class FactoryResetRequest(BaseModel):
    """Payload for POST /api/system/factory-reset."""

    confirm: bool = False
    include_benchmarks: bool = False


_RESET_FILES = (
    "web_settings.json",
    "config.json",
    "skill_cache.json",
    "notifications.json",
    "trifecta_state.json",
    "pins.json",
    "hitl_approvals.json",
)


@router.post("/factory-reset")
async def factory_reset(request: Request, req: FactoryResetRequest) -> dict[str, Any]:
    """Reset all ToolLens user data (DB tables, caches, settings, workspaces, pins)."""
    if not req.confirm:
        raise HTTPException(status_code=400, detail="Factory reset requires confirm=true.")

    with ToolLensStore() as store:
        deleted_rows = store.reset_all()

    skill_cache_cleared = reset_skill_cache()
    request.app.state.web.reset_runtime_state()

    base_dir = get_toollens_dir()
    cleared_files: list[str] = ["skill_cache.json"] if skill_cache_cleared else []
    for fname in _RESET_FILES:
        if fname == "skill_cache.json" and skill_cache_cleared:
            continue
        fpath = base_dir / fname
        if not fpath.exists():
            continue
        try:
            fpath.unlink()
            cleared_files.append(fname)
        except OSError:
            if fname == "pins.json":
                try:
                    fpath.write_text("{}\n", encoding="utf-8")
                    cleared_files.append(fname)
                except OSError:
                    pass

    workspaces_dir = base_dir / "workspaces"
    if workspaces_dir.exists():
        shutil.rmtree(workspaces_dir, ignore_errors=True)
    workspaces_dir.mkdir(parents=True, exist_ok=True)

    benchmarks_cleared = False
    if req.include_benchmarks:
        bench_dir = base_dir / "benchmarks"
        if bench_dir.exists():
            shutil.rmtree(bench_dir, ignore_errors=True)
            benchmarks_cleared = True

    return {
        "reset": True,
        "deleted_rows": deleted_rows,
        "cleared_files": cleared_files,
        "benchmarks_cleared": benchmarks_cleared,
    }
