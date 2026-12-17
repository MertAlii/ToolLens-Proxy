#!/usr/bin/env python3
"""Build the ToolLens frontend SPA, embed static assets, and package the Python wheel."""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
FRONTEND_DIR = REPO_ROOT / "frontend"
FRONTEND_DIST = FRONTEND_DIR / "dist"
STATIC_TARGET = REPO_ROOT / "src" / "toollens" / "web" / "static"
DIST_DIR = REPO_ROOT / "dist"


def _npm_executable() -> str:
    if os.name == "nt":
        return shutil.which("npm.cmd") or shutil.which("npm") or "npm.cmd"
    return shutil.which("npm") or "npm"


def _run(cmd: list[str], *, cwd: Path) -> None:
    print(f"[build_wheel] $ {' '.join(cmd)} (cwd={cwd})", flush=True)
    result = subprocess.run(cmd, cwd=str(cwd), check=False)
    if result.returncode != 0:
        raise SystemExit(f"Command failed with exit code {result.returncode}: {' '.join(cmd)}")


def build_frontend() -> None:
    if not FRONTEND_DIR.is_dir():
        raise SystemExit(f"Frontend directory not found: {FRONTEND_DIR}")

    npm = _npm_executable()
    if not (FRONTEND_DIR / "node_modules").is_dir():
        _run([npm, "ci" if (FRONTEND_DIR / "package-lock.json").is_file() else "install"], cwd=FRONTEND_DIR)
    _run([npm, "run", "build"], cwd=FRONTEND_DIR)

    if not (FRONTEND_DIST / "index.html").is_file():
        raise SystemExit(f"Frontend build did not produce {FRONTEND_DIST / 'index.html'}")


def sync_static_assets() -> int:
    if not FRONTEND_DIST.is_dir():
        raise SystemExit(f"Frontend dist directory missing: {FRONTEND_DIST}")

    STATIC_TARGET.mkdir(parents=True, exist_ok=True)
    expected_rel: set[Path] = set()
    for src_file in FRONTEND_DIST.rglob("*"):
        if not src_file.is_file():
            continue
        rel = src_file.relative_to(FRONTEND_DIST)
        expected_rel.add(rel)
        dst_file = STATIC_TARGET / rel
        dst_file.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src_file, dst_file)

    for existing in sorted(STATIC_TARGET.rglob("*"), reverse=True):
        if existing.is_file():
            if existing.relative_to(STATIC_TARGET) not in expected_rel:
                existing.unlink()
        elif existing.is_dir():
            try:
                existing.rmdir()
            except OSError:
                pass

    copied = len(expected_rel)
    print(f"[build_wheel] Synced {copied} static file(s) -> {STATIC_TARGET}", flush=True)
    return copied


def build_wheel() -> list[Path]:
    uv = shutil.which("uv")
    if not uv:
        raise SystemExit("`uv` not found on PATH. Install uv from https://docs.astral.sh/uv/")

    before = set(DIST_DIR.glob("*.whl")) if DIST_DIR.is_dir() else set()
    _run([uv, "build", "--wheel"], cwd=REPO_ROOT)

    wheels = sorted(DIST_DIR.glob("*.whl"), key=lambda p: p.stat().st_mtime, reverse=True)
    if not wheels:
        raise SystemExit(f"No .whl files found in {DIST_DIR} after `uv build --wheel`")

    latest = wheels[0]
    with zipfile.ZipFile(latest, "r") as zf:
        names = set(zf.namelist())
        if "toollens/web/static/index.html" not in names:
            raise SystemExit(f"Built wheel {latest.name} is missing toollens/web/static/index.html!")
        if "toollens/core/owasp_mcp.yaml" not in names:
            raise SystemExit(f"Built wheel {latest.name} is missing toollens/core/owasp_mcp.yaml!")

    created = [w for w in wheels if w not in before] or [latest]
    for whl in created:
        print(f"[build_wheel] Built verified wheel: {whl} ({whl.stat().st_size:,} bytes)", flush=True)
    return created


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build ToolLens frontend and Python wheel.")
    parser.add_argument(
        "--skip-frontend",
        action="store_true",
        help="Skip `npm run build` and package existing src/toollens/web/static/ assets.",
    )
    args = parser.parse_args(argv)

    if not args.skip_frontend:
        build_frontend()
        sync_static_assets()
    elif not (STATIC_TARGET / "index.html").is_file():
        raise SystemExit(f"--skip-frontend specified but {STATIC_TARGET / 'index.html'} does not exist")

    build_wheel()
    return 0


if __name__ == "__main__":
    sys.exit(main())
