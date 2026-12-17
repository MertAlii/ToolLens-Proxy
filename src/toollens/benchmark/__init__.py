"""Benchmarking, dataset syncing, statistical CIs, and report export helpers."""

from __future__ import annotations

from toollens.benchmark.datasets import (
    BenchmarkCaseSpec,
    BenchmarkDatasetMeta,
    discover_benchmark_cases,
    get_benchmarks_dir,
    sync_datasets,
)
from toollens.benchmark.export import (
    export_benchmark_csv,
    export_benchmark_latex,
    export_benchmark_markdown,
    export_html,
    export_json,
    export_sarif,
    export_sarif_json,
)
from toollens.benchmark.runner import (
    RealBenchmarkReport,
    run_benchmark,
)
from toollens.benchmark.stats import (
    ClassificationMetrics,
    clopper_pearson_ci,
    compute_classification_metrics,
)

__all__ = [
    "BenchmarkCaseSpec",
    "BenchmarkDatasetMeta",
    "ClassificationMetrics",
    "RealBenchmarkReport",
    "clopper_pearson_ci",
    "compute_classification_metrics",
    "discover_benchmark_cases",
    "export_benchmark_csv",
    "export_benchmark_latex",
    "export_benchmark_markdown",
    "export_html",
    "export_json",
    "export_sarif",
    "export_sarif_json",
    "get_benchmarks_dir",
    "run_benchmark",
    "sync_datasets",
]
