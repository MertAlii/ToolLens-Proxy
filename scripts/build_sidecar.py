#!/usr/bin/env python3
"""Compile src/toollens/cli.py into a standalone PyInstaller sidecar for Tauri v2."""

from __future__ import annotations

import argparse
import os
import platform
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
CLI_ENTRY = REPO_ROOT / "src" / "toollens" / "cli.py"
BINARIES_DIR = REPO_ROOT / "desktop" / "src-tauri" / "binaries"
CORE_YAML = REPO_ROOT / "src" / "toollens" / "core" / "owasp_mcp.yaml"
HYBRID_BASELINE_JSON = REPO_ROOT / "src" / "toollens" / "benchmark" / "hybrid_ai_baseline.json"
STATIC_DIR = REPO_ROOT / "src" / "toollens" / "web" / "static"

HIDDEN_IMPORTS = [
    "uvicorn.logging",
    "uvicorn.loops",
    "uvicorn.loops.auto",
    "uvicorn.protocols",
    "uvicorn.protocols.http",
    "uvicorn.protocols.http.auto",
    "uvicorn.protocols.websockets",
    "uvicorn.protocols.websockets.auto",
    "uvicorn.lifespan",
    "uvicorn.lifespan.on",
    "fastapi",
    "pydantic",
    "yaml",
    "httpx",
    "typer",
    "rich",
    "tree_sitter",
    "tree_sitter_python",
    "tree_sitter_javascript",
    "tree_sitter_typescript",
    "tree_sitter_go",
]

COLLECT_ALL_PACKAGES = [
    "toollens",
    "tree_sitter",
    "tree_sitter_python",
    "tree_sitter_javascript",
    "tree_sitter_typescript",
    "tree_sitter_go",
    "uvicorn",
    "fastapi",
]

COLLECT_DATA_PACKAGES = [
    "toollens",
]


def detect_target_triple() -> str:
    """Resolve the active Rust target triple for Tauri externalBin naming."""
    rustc = shutil.which("rustc")
    if rustc:
        proc = subprocess.run([rustc, "-vV"], capture_output=True, text=True, check=False)
        if proc.returncode == 0:
            for line in proc.stdout.splitlines():
                if line.startswith("host:"):
                    triple = line.split(":", 1)[1].strip()
                    if triple:
                        return triple

    system = platform.system().lower()
    machine = platform.machine().lower()
    arch = "aarch64" if machine in ("arm64", "aarch64") else "x86_64"
    if system == "windows":
        return f"{arch}-pc-windows-msvc"
    if system == "darwin":
        return f"{arch}-apple-darwin"
    return f"{arch}-unknown-linux-gnu"


def _add_data_arg(src: Path, dest: str) -> str:
    sep = ";" if os.name == "nt" else ":"
    return f"{src}{sep}{dest}"


def build_sidecar(target_triple: str, *, clean: bool = True) -> Path:
    if not CLI_ENTRY.is_file():
        raise SystemExit(f"CLI entrypoint not found: {CLI_ENTRY}")
    if not CORE_YAML.is_file():
        raise SystemExit(f"OWASP MCP rules file not found: {CORE_YAML}")

    BINARIES_DIR.mkdir(parents=True, exist_ok=True)
    ext = ".exe" if "windows" in target_triple else ""
    output_name = f"toollens-backend-{target_triple}"
    final_binary = BINARIES_DIR / f"{output_name}{ext}"

    with tempfile.TemporaryDirectory(prefix="toollens_pyinstaller_") as tmp:
        tmp_path = Path(tmp)
        work_dir = tmp_path / "build"
        spec_dir = tmp_path / "spec"
        dist_dir = tmp_path / "dist"

        cmd = [
            sys.executable,
            "-m",
            "PyInstaller",
            "--noconfirm",
            "--onefile",
            "--console",
            "--name",
            output_name,
            "--distpath",
            str(dist_dir),
            "--workpath",
            str(work_dir),
            "--specpath",
            str(spec_dir),
            "--paths",
            str(REPO_ROOT / "src"),
            "--add-data",
            _add_data_arg(CORE_YAML, "toollens/core"),
        ]

        if clean:
            cmd.append("--clean")

        if HYBRID_BASELINE_JSON.is_file():
            cmd.extend(["--add-data", _add_data_arg(HYBRID_BASELINE_JSON, "toollens/benchmark")])

        if STATIC_DIR.is_dir() and (STATIC_DIR / "index.html").is_file():
            cmd.extend(["--add-data", _add_data_arg(STATIC_DIR, "toollens/web/static")])
        else:
            print(
                "[build_sidecar] Warning: src/toollens/web/static/index.html missing; run build_wheel.py first for bundled UI.",
                file=sys.stderr,
                flush=True,
            )

        for mod in HIDDEN_IMPORTS:
            cmd.extend(["--hidden-import", mod])
        for pkg in COLLECT_ALL_PACKAGES:
            cmd.extend(["--collect-all", pkg])
        for pkg in COLLECT_DATA_PACKAGES:
            cmd.extend(["--collect-data", pkg])

        cmd.append(str(CLI_ENTRY))

        print(f"[build_sidecar] Building sidecar for target triple: {target_triple}", flush=True)
        proc = subprocess.run(cmd, cwd=str(REPO_ROOT), check=False)
        if proc.returncode != 0:
            raise SystemExit(f"PyInstaller failed with exit code {proc.returncode}")

        built_artifact = dist_dir / f"{output_name}{ext}"
        if not built_artifact.is_file():
            raise SystemExit(f"Expected PyInstaller binary not found: {built_artifact}")

        shutil.copy2(built_artifact, final_binary)
        if os.name != "nt":
            final_binary.chmod(0o755)

    print(
        f"[build_sidecar] Wrote Tauri sidecar: {final_binary} ({final_binary.stat().st_size:,} bytes)",
        flush=True,
    )
    return final_binary


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build ToolLens standalone PyInstaller sidecar for Tauri v2.")
    parser.add_argument(
        "--target-triple",
        default=None,
        help="Override Rust target triple (defaults to active rustc host triple).",
    )
    parser.add_argument(
        "--no-clean",
        action="store_true",
        help="Reuse PyInstaller cache instead of passing --clean.",
    )
    args = parser.parse_args(argv)

    triple = args.target_triple or detect_target_triple()
    build_sidecar(triple, clean=not args.no_clean)
    return 0


if __name__ == "__main__":
    sys.exit(main())
