#!/usr/bin/env python3
"""Verify or publish ToolLens Rive (.riv) animations via the Rive CLI."""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
RIVE_ROOT = REPO_ROOT / "rive"
OUTPUT_DIR = REPO_ROOT / "frontend" / "public" / "rive"

PROJECTS = [
    "toollens-splash-lens",
    "guard-shield",
    "scan-radar",
    "copilot-orb",
]


def find_rive_cli() -> Path:
    """Locate the Rive CLI executable (`rive` / `rive.exe`)."""
    candidates: list[Path] = []
    if env_rive := os.environ.get("RIVE_CLI"):
        candidates.append(Path(env_rive))
    if path_rive := shutil.which("rive") or shutil.which("rive.exe"):
        candidates.append(Path(path_rive))

    home = Path.home()
    candidates.extend(
        [
            home / ".rive" / "bin" / ("rive.exe" if os.name == "nt" else "rive"),
            home / ".rive" / "bin" / "rive",
        ]
    )

    for candidate in candidates:
        if candidate.is_file():
            return candidate

    raise SystemExit(
        "Rive CLI not found. Install it from https://rive.app/docs/cli and ensure `rive` is on PATH."
    )


def _run(cmd: list[str], *, cwd: Path) -> subprocess.CompletedProcess[str]:
    print(f"[build_rive] $ {' '.join(cmd)}", flush=True)
    return subprocess.run(cmd, cwd=str(cwd), text=True, check=False)


def verify_all(rive_bin: Path) -> None:
    for name in PROJECTS:
        proj_dir = RIVE_ROOT / name
        if not proj_dir.is_dir():
            raise SystemExit(f"Rive project missing: {proj_dir}")
        proc = _run([str(rive_bin), str(proj_dir), "--verify"], cwd=REPO_ROOT)
        if proc.returncode != 0:
            raise SystemExit(f"Rive verify failed for {name} (exit {proc.returncode})")


def check_logged_in(rive_bin: Path) -> bool:
    proc = subprocess.run(
        [str(rive_bin), "whoami"],
        cwd=str(REPO_ROOT),
        capture_output=True,
        text=True,
        check=False,
    )
    return proc.returncode == 0


def publish_all(rive_bin: Path) -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    for name in PROJECTS:
        proj_dir = RIVE_ROOT / name
        proc = _run(
            [
                str(rive_bin),
                str(proj_dir),
                "--publish",
                "--output-dir",
                str(OUTPUT_DIR),
            ],
            cwd=REPO_ROOT,
        )
        if proc.returncode != 0:
            raise SystemExit(f"Rive publish failed for {name} (exit {proc.returncode})")
    print(f"[build_rive] Published {len(PROJECTS)} .riv files -> {OUTPUT_DIR}", flush=True)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Verify and publish ToolLens Rive animations.")
    parser.add_argument(
        "--verify-only",
        action="store_true",
        help="Run offline `rive <dir> --verify` on all projects without publishing.",
    )
    args = parser.parse_args(argv)

    rive_bin = find_rive_cli()
    verify_all(rive_bin)

    if args.verify_only:
        print(f"[build_rive] Verified all {len(PROJECTS)} Rive projects cleanly.", flush=True)
        return 0

    if not check_logged_in(rive_bin):
        print(
            "[build_rive] Rive CLI is not signed in (offline verification passed for all 4 projects).\n"
            "To compile signed .riv binaries into frontend/public/rive/, run:\n"
            "  rive login\n"
            "  uv run python scripts/build_rive.py",
            flush=True,
        )
        return 0

    publish_all(rive_bin)
    return 0


if __name__ == "__main__":
    sys.exit(main())
