"""Benchmark evaluation runner executing ToolLens across real MCP server datasets."""

from __future__ import annotations

import asyncio
import json
import time
from collections.abc import Callable
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from toollens.analyzers.orchestrator import scan_target
from toollens.benchmark.datasets import (
    BenchmarkCaseSpec,
    BenchmarkDatasetMeta,
    discover_benchmark_cases,
    get_benchmarks_dir,
)
from toollens.benchmark.stats import ClassificationMetrics, compute_classification_metrics
from toollens.core.models import (
    BenchmarkCaseResult,
    BenchmarkSummary,
    Verdict,
)

POSITIVE_VERDICTS = frozenset(
    {Verdict.CAUTION, Verdict.HIGH_RISK, Verdict.CRITICAL_RISK}
)
DEFAULT_POSITIVE_THRESHOLD = "verdict != safe (score >= 10.0)"


@dataclass(frozen=True, slots=True)
class BenchmarkCaseRecord:
    """Extended per-case benchmark telemetry including language and dataset provenance."""

    case_id: str
    dataset_id: str
    label: str
    role: str
    expected_vulnerable: bool
    predicted_vulnerable: bool
    outcome: str  # TP, FP, TN, FN
    passed: bool
    language: str
    verdict: Verdict
    score: float | None
    files_scanned: int
    tools_inspected: int
    duration_ms: float
    rule_ids: list[str]
    commit_sha: str
    commit_date: str
    description_en: str = ""
    description_tr: str = ""
    source_url: str = ""


@dataclass(frozen=True, slots=True)
class RealBenchmarkReport:
    """Full benchmark evaluation result with CIs, breakdown tables, and BenchmarkSummary."""

    summary: BenchmarkSummary
    metrics: ClassificationMetrics
    threshold_rule: str
    datasets: dict[str, BenchmarkDatasetMeta]
    cases: list[BenchmarkCaseRecord] = field(default_factory=list)
    by_dataset: dict[str, dict[str, Any]] = field(default_factory=dict)
    by_language: dict[str, dict[str, Any]] = field(default_factory=dict)
    ai_triage_enabled: bool = False

    def to_dict(self) -> dict[str, Any]:
        """Serialize benchmark report to a JSON-compatible dictionary."""
        return {
            "suite_name": self.summary.suite_name,
            "timestamp": self.summary.timestamp.isoformat(),
            "threshold_rule": self.threshold_rule,
            "ai_triage_enabled": self.ai_triage_enabled,
            "metrics": asdict(self.metrics),
            "datasets": {k: asdict(v) for k, v in self.datasets.items()},
            "by_dataset": self.by_dataset,
            "by_language": self.by_language,
            "summary": self.summary.model_dump(mode="json"),
            "cases": [
                {
                    **asdict(c),
                    "verdict": c.verdict.value,
                }
                for c in self.cases
            ],
        }


def _classify_outcome(expected_vuln: bool, predicted_vuln: bool) -> str:
    if expected_vuln and predicted_vuln:
        return "TP"
    if not expected_vuln and predicted_vuln:
        return "FP"
    if not expected_vuln and not predicted_vuln:
        return "TN"
    return "FN"


def _summarize_group(records: list[BenchmarkCaseRecord]) -> dict[str, Any]:
    tp = sum(1 for r in records if r.outcome == "TP")
    fp = sum(1 for r in records if r.outcome == "FP")
    tn = sum(1 for r in records if r.outcome == "TN")
    fn = sum(1 for r in records if r.outcome == "FN")
    m = compute_classification_metrics(tp, fp, tn, fn)
    avg_ms = sum(r.duration_ms for r in records) / len(records) if records else 0.0
    return {
        "total": len(records),
        "tp": tp,
        "fp": fp,
        "tn": tn,
        "fn": fn,
        "precision": m.precision,
        "recall": m.recall,
        "f1": m.f1,
        "fpr": m.fpr,
        "accuracy": m.accuracy,
        "recall_ci": list(m.recall_ci),
        "fpr_ci": list(m.fpr_ci),
        "avg_duration_ms": round(avg_ms, 2),
    }


async def run_benchmark(
    benchmarks_dir: Path | None = None,
    *,
    persist: bool = True,
    ai_triage: bool = False,
    suite_name: str = "toollens-real-mcp-benchmark",
    cases_override: list[BenchmarkCaseSpec] | None = None,
    on_progress: Callable[[dict[str, Any]], None] | None = None,
    cancel_check: Callable[[], bool] | None = None,
) -> RealBenchmarkReport:
    """Evaluate ToolLens static + metadata + SCA pipeline across all discovered cases."""
    root = get_benchmarks_dir(benchmarks_dir)
    if cases_override is not None:
        cases = cases_override
        datasets_meta: dict[str, BenchmarkDatasetMeta] = {}
    else:
        cases, datasets_meta = await asyncio.to_thread(discover_benchmark_cases, root)

    records: list[BenchmarkCaseRecord] = []
    case_results: list[BenchmarkCaseResult] = []
    total_cases = len(cases)
    run_tp = run_fp = run_tn = run_fn = 0
    start_t = time.perf_counter()

    for idx, case in enumerate(cases, start=1):
        if cancel_check is not None and cancel_check():
            raise asyncio.CancelledError("Benchmark cancelled by caller")
        t0 = time.perf_counter()
        report = await scan_target(
            str(case.path),
            persist=False,
            include_skills=False,
            include_sca=True,
        )
        if ai_triage and (report.findings or report.skill_findings):
            from toollens.analyzers.scan_ai_triage import triage_scan_report_with_ai

            report = await triage_scan_report_with_ai(report, decompose=False)
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        predicted_vuln = report.verdict in POSITIVE_VERDICTS
        outcome = _classify_outcome(case.expected_vulnerable, predicted_vuln)
        passed = outcome in ("TP", "TN")
        if outcome == "TP":
            run_tp += 1
        elif outcome == "FP":
            run_fp += 1
        elif outcome == "TN":
            run_tn += 1
        else:
            run_fn += 1
        rule_ids = sorted({f.rule_id for f in report.findings})

        records.append(
            BenchmarkCaseRecord(
                case_id=case.case_id,
                dataset_id=case.dataset_id,
                label=case.label,
                role=case.role,
                expected_vulnerable=case.expected_vulnerable,
                predicted_vulnerable=predicted_vuln,
                outcome=outcome,
                passed=passed,
                language=case.language,
                verdict=report.verdict,
                score=report.score,
                files_scanned=report.files_scanned,
                tools_inspected=report.tools_inspected,
                duration_ms=round(elapsed_ms, 2),
                rule_ids=rule_ids,
                commit_sha=case.commit_sha,
                commit_date=case.commit_date,
                description_en=case.description_en,
                description_tr=case.description_tr,
                source_url=case.source_url,
            )
        )
        case_results.append(
            BenchmarkCaseResult(
                case_id=case.case_id,
                category=f"{case.dataset_id}:{case.language}",
                expected_verdict=Verdict.CAUTION if case.expected_vulnerable else Verdict.SAFE,
                actual_verdict=report.verdict,
                matched_rule_ids=rule_ids,
                passed=passed,
                score=report.score,
                latency_ms=round(elapsed_ms, 2),
                details=f"outcome={outcome}, lang={case.language}, sha={case.commit_sha[:12]}",
            )
        )
        if on_progress is not None:
            pct = int(round((idx / max(1, total_cases)) * 100))
            on_progress(
                {
                    "stage": "running",
                    "current": idx,
                    "total": total_cases,
                    "percent": pct,
                    "case_id": case.case_id,
                    "dataset_id": case.dataset_id,
                    "label": case.label,
                    "outcome": outcome,
                    "tp": run_tp,
                    "fp": run_fp,
                    "tn": run_tn,
                    "fn": run_fn,
                    "ai_triage": ai_triage,
                    "elapsed_s": round(time.perf_counter() - start_t, 2),
                }
            )

    tp = sum(1 for r in records if r.outcome == "TP")
    fp = sum(1 for r in records if r.outcome == "FP")
    tn = sum(1 for r in records if r.outcome == "TN")
    fn = sum(1 for r in records if r.outcome == "FN")
    metrics = compute_classification_metrics(tp, fp, tn, fn)

    total = len(records)
    passed_cnt = sum(1 for r in records if r.passed)
    avg_lat = sum(r.duration_ms for r in records) / total if total else 0.0

    summary = BenchmarkSummary(
        suite_name=suite_name,
        total_cases=total,
        passed_cases=passed_cnt,
        failed_cases=total - passed_cnt,
        pass_rate=(passed_cnt / total) if total else 0.0,
        precision=metrics.precision,
        recall=metrics.recall,
        f1_score=metrics.f1,
        avg_latency_ms=round(avg_lat, 2),
        results=case_results,
        timestamp=datetime.now(timezone.utc),
    )

    by_dataset: dict[str, dict[str, Any]] = {}
    for ds_id in sorted({r.dataset_id for r in records}):
        by_dataset[ds_id] = _summarize_group([r for r in records if r.dataset_id == ds_id])

    by_language: dict[str, dict[str, Any]] = {}
    for lang in sorted({r.language for r in records}):
        by_language[lang] = _summarize_group([r for r in records if r.language == lang])

    full_report = RealBenchmarkReport(
        summary=summary,
        metrics=metrics,
        threshold_rule=DEFAULT_POSITIVE_THRESHOLD,
        datasets=datasets_meta,
        cases=records,
        by_dataset=by_dataset,
        by_language=by_language,
        ai_triage_enabled=ai_triage,
    )

    if persist:
        root.mkdir(parents=True, exist_ok=True)
        (root / "latest_result.json").write_text(
            json.dumps(full_report.to_dict(), indent=2) + "\n",
            encoding="utf-8",
        )

    return full_report
