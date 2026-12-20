"""Tests for real MCP benchmark discovery, Clopper-Pearson CIs, exports, and real runner."""

from __future__ import annotations

import csv
import io
import json
import math
import subprocess
from pathlib import Path

import pytest

from toollens.benchmark.datasets import (
    DATASET_SPECS,
    discover_benchmark_cases,
    get_benchmarks_dir,
    sync_datasets,
)
from toollens.benchmark.export import (
    export_benchmark_csv,
    export_benchmark_latex,
    export_benchmark_markdown,
)
from toollens.benchmark.runner import run_benchmark
from toollens.benchmark.stats import clopper_pearson_ci, compute_classification_metrics
from toollens.core.models import Verdict


def _binom_cdf_upper(k: int, n: int, p: float) -> float:
    return sum(math.comb(n, j) * (p**j) * ((1.0 - p) ** (n - j)) for j in range(k, n + 1))


def _binom_cdf_lower(k: int, n: int, p: float) -> float:
    return sum(math.comb(n, j) * (p**j) * ((1.0 - p) ** (n - j)) for j in range(0, k + 1))


def test_clopper_pearson_ci_exactness_and_metrics() -> None:
    lo0, hi0 = clopper_pearson_ci(0, 10, alpha=0.05)
    assert lo0 == 0.0
    assert hi0 == pytest.approx(1.0 - (0.025 ** (1.0 / 10.0)), abs=1e-10)

    lo_full, hi_full = clopper_pearson_ci(10, 10, alpha=0.05)
    assert lo_full == pytest.approx(0.025 ** (1.0 / 10.0), abs=1e-10)
    assert hi_full == 1.0

    lo_mid, hi_mid = clopper_pearson_ci(7, 10, alpha=0.05)
    assert _binom_cdf_upper(7, 10, lo_mid) == pytest.approx(0.025, abs=1e-9)
    assert _binom_cdf_lower(7, 10, hi_mid) == pytest.approx(0.025, abs=1e-9)

    lo_empty, hi_empty = clopper_pearson_ci(0, 0)
    assert (lo_empty, hi_empty) == (0.0, 1.0)

    m = compute_classification_metrics(tp=28, fp=1, tn=6, fn=1)
    assert m.total == 36
    assert m.precision == pytest.approx(28 / 29)
    assert m.recall == pytest.approx(28 / 29)
    assert m.fpr == pytest.approx(1 / 7)
    assert m.accuracy == pytest.approx(34 / 36)
    assert 0.0 <= m.precision_ci[0] < m.precision < m.precision_ci[1] <= 1.0
    assert 0.0 <= m.fpr_ci[0] < m.fpr < m.fpr_ci[1] <= 1.0


def test_discover_real_cached_benchmark_cases() -> None:
    real_dir = Path.home() / ".toollens" / "benchmarks"
    if not real_dir.is_dir():
        pytest.skip("Real cached benchmarks directory not present on this machine")

    cases, meta = discover_benchmark_cases(real_dir)
    assert len(cases) >= 120
    expected_ids = {s.id for s in DATASET_SPECS}
    assert set(meta.keys()) == expected_ids
    assert {"official_servers", "dvmcp", "vulnerable_mcp", "bad_mcp", "servers_archived", "awslabs_mcp", "neo4j_mcp", "master_mcp"}.issubset(meta.keys())

    official = [c for c in cases if c.dataset_id == "official_servers"]
    dvmcp = [c for c in cases if c.dataset_id == "dvmcp"]
    vuln_mcp = [c for c in cases if c.dataset_id == "vulnerable_mcp"]
    bad_mcp = [c for c in cases if c.dataset_id == "bad_mcp"]

    assert len(official) >= 15
    assert len(dvmcp) >= 10
    assert len(vuln_mcp) >= 4
    assert len(bad_mcp) == 10
    assert all(c.language == "Go" for c in bad_mcp)
    assert all(c.commit_sha and len(c.commit_sha) == 40 for c in cases)
    assert all(c.commit_date for c in cases)
    assert all(c.description_en and c.description_tr for c in cases)
    assert all(c.source_url.startswith("https://github.com/") for c in cases)
    assert all(m.description_en and m.description_tr and m.source_url.startswith("https://github.com/") for m in meta.values())


def test_sync_datasets_records_git_sha_and_manifest(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    bench_dir = tmp_path / "benchmarks"

    def fake_run(cmd: list[str], **_kwargs: object) -> subprocess.CompletedProcess[str]:
        if "clone" in cmd:
            dest = Path(cmd[-1])
            (dest / ".git").mkdir(parents=True, exist_ok=True)
            if dest.name == "official_servers":
                (dest / "src" / "time").mkdir(parents=True, exist_ok=True)
                (dest / "src" / "time" / "server.py").write_text("x = 1\n", encoding="utf-8")
            elif dest.name == "dvmcp":
                (dest / "challenges" / "easy" / "challenge1").mkdir(parents=True, exist_ok=True)
                (dest / "challenges" / "easy" / "challenge1" / "server.py").write_text("x = 1\n", encoding="utf-8")
            elif dest.name == "vulnerable_mcp":
                (dest / "src" / "tools").mkdir(parents=True, exist_ok=True)
                (dest / "src" / "tools" / "t.ts").write_text("export const x = 1;\n", encoding="utf-8")
            elif dest.name == "bad_mcp":
                (dest / "servers" / "s1").mkdir(parents=True, exist_ok=True)
                (dest / "servers" / "s1" / "main.go").write_text("package main\n", encoding="utf-8")
            return subprocess.CompletedProcess(cmd, 0, stdout="", stderr="")
        if "rev-parse" in cmd:
            return subprocess.CompletedProcess(cmd, 0, stdout="a" * 40 + "\n", stderr="")
        if "show" in cmd:
            return subprocess.CompletedProcess(cmd, 0, stdout="2026-12-17T12:00:00+00:00\n", stderr="")
        return subprocess.CompletedProcess(cmd, 0, stdout="", stderr="")

    monkeypatch.setattr("toollens.benchmark.datasets.validate_url", lambda url, resolver=None: url)
    monkeypatch.setattr("toollens.benchmark.datasets.subprocess.run", fake_run)

    meta = sync_datasets(bench_dir)
    assert (bench_dir / "manifest.json").is_file()
    manifest = json.loads((bench_dir / "manifest.json").read_text(encoding="utf-8"))
    assert len(manifest["datasets"]) == len(DATASET_SPECS)
    assert all(m.commit_sha == "a" * 40 for m in meta.values())
    assert meta["official_servers"].case_count == 1
    assert meta["bad_mcp"].case_count == 1


async def test_run_real_benchmark_and_exports(tmp_path: Path) -> None:
    real_dir = Path.home() / ".toollens" / "benchmarks"
    if not real_dir.is_dir():
        pytest.skip("Real cached benchmarks directory not present on this machine")

    # Run against real cached datasets and persist latest_result.json into real benchmarks dir
    report = await run_benchmark(real_dir, persist=True)
    assert report.summary.total_cases >= 120
    # Honest empirical CI-safe thresholds for the un-tuned 54-dataset / 207-case corpus
    # (baseline observed: TP=36, FP=77, TN=80, FN=14 -> P=0.3186, R=0.7200, FPR=0.4904).
    assert report.metrics.precision >= 0.25
    assert report.metrics.recall >= 0.65
    assert report.metrics.fpr <= 0.55
    assert report.summary.failed_cases >= 0
    assert (real_dir / "latest_result.json").is_file()

    # Zero skipped / zero insufficient_evidence across all real cases
    assert all(c.verdict != Verdict.INSUFFICIENT_EVIDENCE for c in report.cases)
    assert all(c.description_en and c.description_tr and c.source_url for c in report.cases)
    assert {"Py", "TS", "Go"}.issubset({c.language for c in report.cases})

    # Verify Markdown, booktabs LaTeX, and CSV exports
    md = export_benchmark_markdown(report)
    assert "95% CI" in md
    assert "bad_mcp/" in md
    assert "https://github.com/" in md

    tex = export_benchmark_latex(report)
    assert "\\toprule" in tex
    assert "\\midrule" in tex
    assert "\\bottomrule" in tex
    assert "Clopper--Pearson CI" in tex

    csv_text = export_benchmark_csv(report)
    rows = list(csv.DictReader(io.StringIO(csv_text)))
    assert len(rows) == report.summary.total_cases
    assert {
        "case_id",
        "dataset_id",
        "language",
        "outcome",
        "verdict",
        "score",
        "commit_sha",
        "description_en",
        "description_tr",
        "source_url",
    }.issubset(rows[0].keys())

    # Ensure get_benchmarks_dir respects default home
    assert get_benchmarks_dir().name == "benchmarks"
