"""Automated version & benchmark metric synchronization guard for ToolLens.

Verifies that all release manifests and canonical documentation files report the
exact same version string and (when ``--skip-live`` is not passed) match the
canonical 207-case benchmark metrics from the committed snapshot in
``docs/benchmarks/`` (or an explicit ``--latest-result`` JSON path).

Exit code 0 iff all checks pass.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_LATEST_RESULT = Path.home() / ".toollens" / "benchmarks" / "latest_result.json"
REPO_BENCHMARK_SUMMARY = REPO_ROOT / "docs" / "benchmarks" / "v3.4.2-summary.json"


def _resolve_repo_benchmark_summary(root: Path, version: str | None) -> Path | None:
    if version:
        candidate = root / "docs" / "benchmarks" / f"v{version}-summary.json"
        if candidate.is_file():
            return candidate
    fallback = root / "docs" / "benchmarks" / "v3.4.2-summary.json"
    return fallback if fallback.is_file() else None

BANNED_TERMS = (
    "Apple",
    "Liquid Glass",
    "cam efekti",
    "macOS 27",
    "jury-defense-demo",
)

VERSION_EXTRACTORS: dict[str, tuple[str, str]] = {
    "pyproject.toml": (r'(?m)^version\s*=\s*"([^"]+)"', "pyproject.toml"),
    "src/toollens/__init__.py": (r'(?m)^__version__\s*=\s*"([^"]+)"', "__init__.py"),
    "frontend/package.json": (r'"version"\s*:\s*"([^"]+)"', "frontend/package.json"),
    "desktop/src-tauri/tauri.conf.json": (r'"version"\s*:\s*"([^"]+)"', "tauri.conf.json"),
    "installer/ToolLens.iss": (r'(?m)^#define\s+MyAppVersion\s+"([^"]+)"', "ToolLens.iss"),
}

CANONICAL_DOCS = (
    "README.md",
    "README.tr.md",
    "docs/benchmark-methodology.md",
    "docs/thesis-pack.md",
)

EXTRA_VERSION_AND_BAN_DOCS = (
    "docs/architecture.md",
)

BANNED_SCAN_FILES = (
    "Dockerfile",
)

ACTIVE_STALE_PATTERNS = (
    (r"64-case.*0(?:\.0)?%\s*FPR", "active stale 64-case / 0% FPR claim"),
    (r"FPR\s*%?49[.,]0", "stale 49.0% FPR claim"),
    (r"Precision\s*%?31[.,]9", "stale 31.9% Precision claim"),
)


def _read_text(rel_path: str, root: Path) -> str:
    return (root / rel_path).read_text(encoding="utf-8")


def _fmt_pct(value: float) -> tuple[str, str]:
    rounded = f"{value * 100:.1f}"
    return rounded, rounded.replace(".", ",")


def check_versions(root: Path = REPO_ROOT) -> tuple[str | None, list[str]]:
    errors: list[str] = []
    found: dict[str, str] = {}

    for rel_path, (pattern, label) in VERSION_EXTRACTORS.items():
        path = root / rel_path
        if not path.is_file():
            errors.append(f"Missing version file: {rel_path}")
            continue
        text = path.read_text(encoding="utf-8")
        match = re.search(pattern, text)
        if not match:
            errors.append(f"Could not extract version from {label} ({rel_path})")
            continue
        found[rel_path] = match.group(1)

    unique = set(found.values())
    if len(unique) != 1:
        detail = ", ".join(f"{k}={v}" for k, v in sorted(found.items()))
        errors.append(f"Version mismatch across manifests: {detail}")
        return None, errors

    version = next(iter(unique))
    for rel_path in (*CANONICAL_DOCS, *EXTRA_VERSION_AND_BAN_DOCS, f"docs/releases/v{version}.md"):
        if not (root / rel_path).is_file():
            continue
        text = _read_text(rel_path, root)
        if f"v{version}" not in text:
            errors.append(f"{rel_path} does not mention canonical version v{version}")

    return version, errors


def check_banned_and_stale(root: Path = REPO_ROOT, version: str | None = None) -> list[str]:
    errors: list[str] = []
    doc_list = list(CANONICAL_DOCS) + list(EXTRA_VERSION_AND_BAN_DOCS)
    if version:
        rel_notes = f"docs/releases/v{version}.md"
        if (root / rel_notes).is_file():
            doc_list.append(rel_notes)
    for rel_path in doc_list:
        if not (root / rel_path).is_file():
            continue
        text = _read_text(rel_path, root)
        for term in BANNED_TERMS:
            if re.search(rf"\b{re.escape(term)}\b", text, flags=re.IGNORECASE):
                errors.append(f"Banned term {term!r} found in {rel_path}")
        for pattern, label in ACTIVE_STALE_PATTERNS:
            if re.search(pattern, text, flags=re.IGNORECASE):
                errors.append(f"Stale metric ({label}) found in {rel_path}")
    for rel_path in BANNED_SCAN_FILES:
        if not (root / rel_path).is_file():
            continue
        text = _read_text(rel_path, root)
        for term in BANNED_TERMS:
            if re.search(rf"\b{re.escape(term)}\b", text, flags=re.IGNORECASE):
                errors.append(f"Banned term {term!r} found in {rel_path}")
    return errors


def check_metrics_against_live(
    latest_result_path: Path = DEFAULT_LATEST_RESULT,
    root: Path = REPO_ROOT,
) -> list[str]:
    errors: list[str] = []
    data: dict[str, Any] = json.loads(latest_result_path.read_text(encoding="utf-8"))
    metrics = data["metrics"]
    tp = int(metrics["tp"])
    fp = int(metrics["fp"])
    tn = int(metrics["tn"])
    fn = int(metrics["fn"])
    total = int(metrics["total"])

    counts_pattern = rf"\b{tp}\s*/\s*{fp}\s*/\s*{tn}\s*/\s*{fn}\b"
    p_dot, p_comma = _fmt_pct(float(metrics["precision"]))
    r_dot, r_comma = _fmt_pct(float(metrics["recall"]))
    f1_dot, f1_comma = _fmt_pct(float(metrics["f1"]))
    fpr_dot, fpr_comma = _fmt_pct(float(metrics["fpr"]))
    acc_dot, acc_comma = _fmt_pct(float(metrics["accuracy"]))

    required_metrics = {
        f"total={total}": rf"\b{total}\b",
        f"counts={tp}/{fp}/{tn}/{fn}": counts_pattern,
        f"precision={p_dot}%": rf"(?:{re.escape(p_dot)}|{re.escape(p_comma)})",
        f"recall={r_dot}%": rf"(?:{re.escape(r_dot)}|{re.escape(r_comma)})",
        f"f1={f1_dot}%": rf"(?:{re.escape(f1_dot)}|{re.escape(f1_comma)})",
        f"fpr={fpr_dot}%": rf"(?:{re.escape(fpr_dot)}|{re.escape(fpr_comma)})",
        f"accuracy={acc_dot}%": rf"(?:{re.escape(acc_dot)}|{re.escape(acc_comma)})",
    }

    for rel_path in CANONICAL_DOCS:
        text = _read_text(rel_path, root)
        for label, pat in required_metrics.items():
            if not re.search(pat, text):
                errors.append(f"{rel_path} is missing canonical benchmark value: {label}")

    return errors


def run_checks(
    *,
    root: Path = REPO_ROOT,
    latest_result_path: Path | None = None,
    skip_live: bool = False,
) -> tuple[bool, list[str], str]:
    errors: list[str] = []
    version, v_errors = check_versions(root)
    errors.extend(v_errors)
    errors.extend(check_banned_and_stale(root, version=version))

    live_status = "skipped"
    if not skip_live:
        snap = _resolve_repo_benchmark_summary(root, version)
        if latest_result_path is not None:
            if latest_result_path.is_file():
                errors.extend(check_metrics_against_live(latest_result_path, root))
                live_status = f"checked ({latest_result_path})"
            elif snap is not None:
                errors.extend(check_metrics_against_live(snap, root))
                live_status = f"checked snapshot ({snap})"
            else:
                live_status = f"missing ({latest_result_path}) — skipped"
        elif snap is not None:
            errors.extend(check_metrics_against_live(snap, root))
            live_status = f"checked snapshot ({snap})"
        elif DEFAULT_LATEST_RESULT.is_file():
            errors.extend(check_metrics_against_live(DEFAULT_LATEST_RESULT, root))
            live_status = f"checked ({DEFAULT_LATEST_RESULT})"
        else:
            live_status = f"missing ({DEFAULT_LATEST_RESULT}) — skipped"

    summary = (
        f"version={version or 'MISMATCH'} | docs={len(CANONICAL_DOCS)} | "
        f"live_metrics={live_status} | errors={len(errors)}"
    )
    return (len(errors) == 0), errors, summary


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Verify ToolLens version & doc metric sync.")
    parser.add_argument(
        "--latest-result",
        type=Path,
        default=None,
        help=(
            "Optional path to a live latest_result.json. When omitted, prefers "
            "the committed canonical snapshot in docs/benchmarks/."
        ),
    )
    parser.add_argument(
        "--skip-live",
        action="store_true",
        help="Skip comparing docs against benchmark snapshot metrics",
    )
    args = parser.parse_args(argv)

    ok, errors, summary = run_checks(
        root=REPO_ROOT,
        latest_result_path=args.latest_result,
        skip_live=args.skip_live,
    )
    if ok:
        print(f"OK: {summary}")
        return 0

    print(f"FAIL: {summary}", file=sys.stderr)
    for err in errors:
        print(f"  - {err}", file=sys.stderr)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
