"""Tests ensuring version manifests and canonical benchmark docs stay synchronized."""

from __future__ import annotations

import importlib.util
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[1]
SCRIPT_PATH = REPO_ROOT / "scripts" / "check_doc_sync.py"


def _load_sync_module():
    spec = importlib.util.spec_from_file_location("check_doc_sync", SCRIPT_PATH)
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_version_and_docs_sync() -> None:
    mod = _load_sync_module()
    ok, errors, summary = mod.run_checks(root=REPO_ROOT, skip_live=True)
    assert ok, f"Version/doc sync failed ({summary}):\n" + "\n".join(errors)


def test_live_benchmark_docs_sync_if_present() -> None:
    mod = _load_sync_module()
    latest = mod.DEFAULT_LATEST_RESULT
    if not latest.is_file() and not mod.REPO_BENCHMARK_SUMMARY.is_file():
        pytest.skip(f"Neither live nor committed benchmark snapshot found: {latest}")
    ok, errors, summary = mod.run_checks(root=REPO_ROOT, latest_result_path=latest)
    assert ok, f"Benchmark doc sync failed ({summary}):\n" + "\n".join(errors)
