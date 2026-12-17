"""Benchmark dataset sync, evaluation runner, status, and export API routes."""

from __future__ import annotations

import asyncio
import json
from dataclasses import asdict
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Response

from toollens.benchmark.datasets import (
    BenchmarkDatasetMeta,
    discover_benchmark_cases,
    get_benchmarks_dir,
    sync_datasets,
)
from toollens.benchmark.export import (
    export_benchmark_csv,
    export_benchmark_latex,
    export_benchmark_markdown,
)
from toollens.benchmark.runner import BenchmarkCaseRecord, RealBenchmarkReport, run_benchmark
from toollens.benchmark.stats import ClassificationMetrics
from toollens.core.config import read_text_utf8_sig
from toollens.core.models import BenchmarkSummary, Verdict

router = APIRouter(prefix="/api/benchmark", tags=["benchmark"])


def _load_json_if_exists(path: Path) -> dict[str, Any] | None:
    if not path.is_file():
        return None
    try:
        data = json.loads(read_text_utf8_sig(path))
        return data if isinstance(data, dict) else None
    except (OSError, json.JSONDecodeError):
        return None


def _reconstruct_report(raw: dict[str, Any]) -> RealBenchmarkReport:
    m_raw = raw["metrics"]
    metrics = ClassificationMetrics(
        tp=int(m_raw["tp"]),
        fp=int(m_raw["fp"]),
        tn=int(m_raw["tn"]),
        fn=int(m_raw["fn"]),
        total=int(m_raw["total"]),
        precision=float(m_raw["precision"]),
        recall=float(m_raw["recall"]),
        f1=float(m_raw["f1"]),
        fpr=float(m_raw["fpr"]),
        accuracy=float(m_raw["accuracy"]),
        precision_ci=(float(m_raw["precision_ci"][0]), float(m_raw["precision_ci"][1])),
        recall_ci=(float(m_raw["recall_ci"][0]), float(m_raw["recall_ci"][1])),
        fpr_ci=(float(m_raw["fpr_ci"][0]), float(m_raw["fpr_ci"][1])),
        accuracy_ci=(float(m_raw["accuracy_ci"][0]), float(m_raw["accuracy_ci"][1])),
    )
    summary = BenchmarkSummary.model_validate(raw["summary"])
    datasets = {
        k: BenchmarkDatasetMeta(**v)
        for k, v in (raw.get("datasets") or {}).items()
        if isinstance(v, dict)
    }
    cases = [
        BenchmarkCaseRecord(**{**c, "verdict": Verdict(c["verdict"])})
        for c in (raw.get("cases") or [])
        if isinstance(c, dict)
    ]
    return RealBenchmarkReport(
        summary=summary,
        metrics=metrics,
        threshold_rule=str(raw.get("threshold_rule") or "verdict != safe (score >= 10.0)"),
        datasets=datasets,
        cases=cases,
        by_dataset=dict(raw.get("by_dataset") or {}),
        by_language=dict(raw.get("by_language") or {}),
    )


@router.get("/status")
async def benchmark_status() -> dict[str, Any]:
    """Return cached benchmark manifest, dataset discovery counts, and latest result."""
    root = get_benchmarks_dir()
    manifest = _load_json_if_exists(root / "manifest.json")
    latest = _load_json_if_exists(root / "latest_result.json")
    cases, ds_meta = discover_benchmark_cases(root)
    return {
        "benchmarks_dir": str(root),
        "discovered_cases": len(cases),
        "datasets": {k: asdict(v) for k, v in ds_meta.items()},
        "manifest": manifest,
        "latest_result": latest,
    }


@router.post("/sync")
async def benchmark_sync() -> dict[str, Any]:
    """Clone or fast-forward pull real benchmark repositories."""
    synced = await asyncio.to_thread(sync_datasets)
    return {
        "datasets": {k: asdict(v) for k, v in synced.items()},
        "total_cases": sum(v.case_count for v in synced.values()),
    }


@router.post("/run")
async def benchmark_run() -> dict[str, Any]:
    """Execute the benchmark evaluation across discovered real MCP servers."""
    report = await run_benchmark(persist=True)
    return report.to_dict()


@router.get("/export")
async def benchmark_export(
    format: Literal["latex", "markdown", "csv"] = "markdown",
) -> Response:
    """Export latest benchmark result as booktabs LaTeX, Markdown, or RFC 4180 CSV."""
    raw = _load_json_if_exists(get_benchmarks_dir() / "latest_result.json")
    if raw is None:
        raise HTTPException(status_code=404, detail="No benchmark results available; run POST /api/benchmark/run first.")

    report = _reconstruct_report(raw)
    if format == "latex":
        return Response(
            content=export_benchmark_latex(report),
            media_type="text/plain; charset=utf-8",
            headers={"Content-Disposition": 'attachment; filename="toollens-benchmark.tex"'},
        )
    if format == "csv":
        return Response(
            content=export_benchmark_csv(report),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": 'attachment; filename="toollens-benchmark.csv"'},
        )
    return Response(
        content=export_benchmark_markdown(report),
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="toollens-benchmark.md"'},
    )
