#!/usr/bin/env python3
"""End-to-end builder for the ToolLens Windows Setup Wizard (Inno Setup 6)."""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
DESKTOP_TAURI_DIR = REPO_ROOT / "desktop" / "src-tauri"
BINARIES_DIR = DESKTOP_TAURI_DIR / "binaries"
RELEASE_DIR = DESKTOP_TAURI_DIR / "target" / "release"
RELEASE_EXE = RELEASE_DIR / "toollens-desktop.exe"
WEBVIEW2_DLL = RELEASE_DIR / "WebView2Loader.dll"
ISS_SCRIPT = REPO_ROOT / "installer" / "ToolLens.iss"
DIST_DIR = REPO_ROOT / "dist"


def _run(cmd: list[str], *, cwd: Path) -> None:
    print(f"[build_installer] $ {' '.join(cmd)} (cwd={cwd})", flush=True)
    proc = subprocess.run(cmd, cwd=str(cwd), check=False)
    if proc.returncode != 0:
        raise SystemExit(f"Command failed with exit code {proc.returncode}: {' '.join(cmd)}")


def find_iscc() -> Path:
    """Locate Inno Setup 6 compiler (ISCC.exe)."""
    candidates: list[Path] = []
    if env_iscc := os.environ.get("ISCC_PATH"):
        candidates.append(Path(env_iscc))
    if path_iscc := shutil.which("ISCC.exe") or shutil.which("iscc"):
        candidates.append(Path(path_iscc))

    local_app = Path(os.environ.get("LOCALAPPDATA", ""))
    candidates.extend(
        [
            Path(r"C:\Program Files (x86)\Inno Setup 6\ISCC.exe"),
            Path(r"C:\Program Files\Inno Setup 6\ISCC.exe"),
            local_app / "Programs" / "Inno Setup 6" / "ISCC.exe",
        ]
    )

    for candidate in candidates:
        if candidate.is_file():
            return candidate

    raise SystemExit(
        "Inno Setup 6 compiler (ISCC.exe) not found. Install it via:\n"
        "  winget install -e --id JRSoftware.InnoSetup --accept-source-agreements --accept-package-agreements --silent"
    )


def find_sidecar_exe() -> Path:
    """Locate the newest compiled PyInstaller Windows sidecar executable."""
    if not BINARIES_DIR.is_dir():
        raise SystemExit(f"Sidecar binaries directory not found: {BINARIES_DIR}")
    candidates = sorted(
        BINARIES_DIR.glob("toollens-backend-*.exe"),
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )
    if not candidates:
        fallback = BINARIES_DIR / "toollens-backend.exe"
        if fallback.is_file():
            return fallback
        raise SystemExit(f"No toollens-backend-*.exe sidecar found in {BINARIES_DIR}")
    return candidates[0]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build ToolLens Windows Setup Wizard (Inno Setup 6).")
    parser.add_argument("--skip-wheel", action="store_true", help="Skip frontend build + wheel step.")
    parser.add_argument("--skip-sidecar", action="store_true", help="Skip PyInstaller sidecar build.")
    parser.add_argument("--skip-rust", action="store_true", help="Skip cargo build --release.")
    args = parser.parse_args(argv)

    uv = shutil.which("uv")
    if not uv:
        raise SystemExit("`uv` not found on PATH.")
    cargo = shutil.which("cargo")
    if not cargo and not args.skip_rust:
        raise SystemExit("`cargo` not found on PATH.")

    iscc = find_iscc()
    if not ISS_SCRIPT.is_file():
        raise SystemExit(f"Inno Setup script missing: {ISS_SCRIPT}")

    if not args.skip_wheel:
        _run([uv, "run", "--python", "3.12", "python", "scripts/build_wheel.py"], cwd=REPO_ROOT)

    if not args.skip_sidecar:
        _run(
            [uv, "run", "--python", "3.12", "--with", "pyinstaller", "python", "scripts/build_sidecar.py"],
            cwd=REPO_ROOT,
        )

    if not args.skip_rust:
        assert cargo is not None
        _run([cargo, "build", "--release"], cwd=DESKTOP_TAURI_DIR)

    if not RELEASE_EXE.is_file():
        raise SystemExit(f"Release desktop binary missing: {RELEASE_EXE}")
    if not WEBVIEW2_DLL.is_file():
        raise SystemExit(f"Required WebView2Loader.dll missing next to release binary: {WEBVIEW2_DLL}")

    sidecar_exe = find_sidecar_exe()
    DIST_DIR.mkdir(parents=True, exist_ok=True)

    _run(
        [
            str(iscc),
            f"/DSidecarExe={sidecar_exe}",
            f"/DDesktopExe={RELEASE_EXE}",
            f"/DWebView2Dll={WEBVIEW2_DLL}",
            str(ISS_SCRIPT),
        ],
        cwd=REPO_ROOT,
    )

    installers = sorted(DIST_DIR.glob("ToolLens-Setup-*.exe"), key=lambda p: p.stat().st_mtime, reverse=True)
    if not installers:
        raise SystemExit(f"Expected Setup installer not found in {DIST_DIR}")

    setup_exe = installers[0]
    print(f"[build_installer] Built Windows Setup Wizard: {setup_exe} ({setup_exe.stat().st_size:,} bytes)", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
