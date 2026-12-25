"""Benchmark dataset sync, evaluation runner, status, and export API routes."""

from __future__ import annotations

import asyncio
import inspect
import json
import time
from collections.abc import AsyncIterator
from dataclasses import asdict, is_dataclass
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import StreamingResponse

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
_DISCOVERY_CACHE: dict[str, tuple[float, int, dict[str, Any]]] = {}
_DISCOVERY_TTL_S = 60.0
_BENCHMARK_LOCK = asyncio.Lock()


def invalidate_benchmark_discovery_cache() -> None:
    """Clear cached benchmark dataset discovery metadata."""
    _DISCOVERY_CACHE.clear()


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
        ai_triage_enabled=bool(raw.get("ai_triage_enabled", False)),
    )


@router.get("/status")
async def benchmark_status(refresh: bool = False) -> dict[str, Any]:
    """Return cached benchmark manifest, dataset discovery counts, and latest result."""
    root = get_benchmarks_dir()
    cache_key = str(root)
    manifest = await asyncio.to_thread(_load_json_if_exists, root / "manifest.json")
    latest = await asyncio.to_thread(_load_json_if_exists, root / "latest_result.json")

    discovered_cases: int | None = None
    datasets_out: dict[str, Any] | None = None
    if not refresh:
        if (
            isinstance(latest, dict)
            and isinstance(latest.get("datasets"), dict)
            and isinstance(latest.get("metrics"), dict)
            and isinstance(latest["metrics"].get("total"), (int, float))
        ):
            discovered_cases = int(latest["metrics"]["total"])
            datasets_out = dict(latest["datasets"])
        else:
            cached = _DISCOVERY_CACHE.get(cache_key)
            if cached and (time.monotonic() - cached[0]) < _DISCOVERY_TTL_S:
                discovered_cases, datasets_out = cached[1], cached[2]

    if discovered_cases is None or datasets_out is None:
        cases, ds_meta = await asyncio.to_thread(discover_benchmark_cases, root)
        discovered_cases = len(cases)
        datasets_out = {k: asdict(v) for k, v in ds_meta.items()}
        _DISCOVERY_CACHE[cache_key] = (time.monotonic(), discovered_cases, datasets_out)

    return {
        "benchmarks_dir": cache_key,
        "discovered_cases": discovered_cases,
        "datasets": datasets_out,
        "manifest": manifest,
        "latest_result": latest,
    }


@router.post("/sync")
async def benchmark_sync() -> dict[str, Any]:
    """Clone or fast-forward pull real benchmark repositories."""
    synced = await asyncio.to_thread(sync_datasets)
    invalidate_benchmark_discovery_cache()
    return {
        "datasets": {k: asdict(v) for k, v in synced.items()},
        "total_cases": sum(v.case_count for v in synced.values()),
    }


@router.post("/run")
async def benchmark_run(ai_triage: bool = False) -> dict[str, Any]:
    """Execute the benchmark evaluation across discovered real MCP servers."""
    if _BENCHMARK_LOCK.locked():
        raise HTTPException(status_code=409, detail="Benchmark evaluation is already running.")
    async with _BENCHMARK_LOCK:
        report = await run_benchmark(persist=True, ai_triage=ai_triage)
        invalidate_benchmark_discovery_cache()
        return report.to_dict()


def _bench_sse(event: str, payload: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


@router.post("/run/stream")
async def benchmark_run_stream(request: Request, ai_triage: bool = False) -> StreamingResponse:
    """Execute benchmark evaluation and stream per-case progress over SSE."""
    if _BENCHMARK_LOCK.locked():
        raise HTTPException(status_code=409, detail="Benchmark evaluation is already running.")

    await _BENCHMARK_LOCK.acquire()

    async def _gen() -> AsyncIterator[str]:
        loop = asyncio.get_running_loop()
        queue: asyncio.Queue[tuple[str, dict[str, Any]]] = asyncio.Queue()
        cancelled = False

        def _on_progress(payload: dict[str, Any]) -> None:
            try:
                running = asyncio.get_running_loop()
            except RuntimeError:
                running = None
            if running is loop:
                queue.put_nowait(("progress", payload))
            else:
                loop.call_soon_threadsafe(queue.put_nowait, ("progress", payload))

        async def _runner() -> None:
            try:
                report = await run_benchmark(
                    persist=True,
                    ai_triage=ai_triage,
                    on_progress=_on_progress,
                    cancel_check=lambda: cancelled,
                )
                invalidate_benchmark_discovery_cache()
                queue.put_nowait(("complete", report.to_dict()))
            except asyncio.CancelledError:
                queue.put_nowait(("cancelled", {"cancelled": True}))
            except Exception as exc:
                queue.put_nowait(("error", {"detail": str(exc)}))

        yield _bench_sse(
            "progress",
            {
                "stage": "discovering",
                "current": 0,
                "total": 0,
                "percent": 2,
                "case_id": "",
                "dataset_id": "",
                "label": "",
                "outcome": "",
                "tp": 0,
                "fp": 0,
                "tn": 0,
                "fn": 0,
                "ai_triage": ai_triage,
                "elapsed_s": 0.0,
            },
        )
        task = asyncio.create_task(_runner())
        try:
            while True:
                if await request.is_disconnected():
                    cancelled = True
                    if not task.done():
                        task.cancel()
                    break
                try:
                    ev_name, data = await asyncio.wait_for(queue.get(), timeout=0.5)
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
                    if task.done() and queue.empty():
                        break
                    continue
                if ev_name == "cancelled":
                    break
                yield _bench_sse(ev_name, data)
                if ev_name in ("complete", "error"):
                    break
        finally:
            cancelled = True
            if not task.done():
                task.cancel()
                await asyncio.gather(task, return_exceptions=True)
            if _BENCHMARK_LOCK.locked():
                _BENCHMARK_LOCK.release()

    return StreamingResponse(_gen(), media_type="text/event-stream")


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


def _skill_bench_cache_path() -> Path:
    return get_benchmarks_dir() / "latest_skill_result.json"


async def _execute_skill_benchmark() -> dict[str, Any]:
    """Run the 20-case self-contained Skill Benchmark and include LaTeX/Markdown exports."""
    from toollens.benchmark import skill_bench as sb

    runner = sb.run_skill_benchmark
    result = await runner() if inspect.iscoroutinefunction(runner) else await asyncio.to_thread(runner)

    if isinstance(result, dict):
        payload = dict(result)
    elif hasattr(result, "to_dict"):
        payload = dict(result.to_dict())
    elif hasattr(result, "model_dump"):
        payload = dict(result.model_dump(mode="json"))
    elif is_dataclass(result):
        payload = asdict(result)
    else:
        payload = dict(result)

    if "latex" not in payload and hasattr(sb, "export_skill_benchmark_latex"):
        payload["latex"] = sb.export_skill_benchmark_latex(result)
    if "markdown" not in payload and hasattr(sb, "export_skill_benchmark_markdown"):
        payload["markdown"] = sb.export_skill_benchmark_markdown(result)

    cache_path = _skill_bench_cache_path()
    try:
        cache_path.parent.mkdir(parents=True, exist_ok=True)
        cache_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    except OSError:
        pass
    return payload


@router.get("/skills")
async def benchmark_skills_get() -> dict[str, Any]:
    """Return latest 20-case Skill Benchmark result (running it on first access if uncached)."""
    cached = _load_json_if_exists(_skill_bench_cache_path())
    if cached is not None:
        return {**cached, "cached": True}
    payload = await _execute_skill_benchmark()
    return {**payload, "cached": False}


@router.post("/skills/run")
async def benchmark_skills_run() -> dict[str, Any]:
    """Execute the 20-case Skill Benchmark and return metrics, CIs, cases, and LaTeX/Markdown."""
    payload = await _execute_skill_benchmark()
    return {**payload, "cached": False}


def _ablation_cache_path() -> Path:
    return get_benchmarks_dir() / "latest_ablation.json"


def _latency_cache_path() -> Path:
    return get_benchmarks_dir() / "latest_latency.json"


@router.get("/ablation")
async def benchmark_ablation_get() -> dict[str, Any]:
    """Return latest cached ablation study result without auto-running expensive scans."""
    cached = _load_json_if_exists(_ablation_cache_path())
    if cached is not None:
        return {**cached, "cached": True, "available": True}
    return {"cached": False, "available": False, "total_cases": 0, "rows": []}


@router.post("/ablation")
async def benchmark_ablation_run() -> dict[str, Any]:
    """Execute the 4-configuration incremental ablation study across benchmark cases."""
    from toollens.benchmark.ablation import run_ablation_study

    report = await run_ablation_study(persist=True)
    return {**report.to_dict(), "cached": False, "available": True}


@router.get("/latency")
async def benchmark_latency_get() -> dict[str, Any]:
    """Return latest cached proxy latency micro-benchmark result without auto-running."""
    cached = _load_json_if_exists(_latency_cache_path())
    if cached is not None:
        return {**cached, "cached": True, "available": True}
    return {"cached": False, "available": False, "total_samples": 0, "categories": []}


@router.post("/latency")
async def benchmark_latency_run() -> dict[str, Any]:
    """Execute the 400-frame proxy latency micro-benchmark (p50/p95/p99/FPS)."""
    from toollens.benchmark.latency import run_latency_benchmark

    report = await asyncio.to_thread(run_latency_benchmark, persist=True)
    return {**report.to_dict(), "cached": False, "available": True}


def _hybrid_ai_summary_paths() -> tuple[Path, Path]:
    here = Path(__file__).resolve()
    bundled = here.parents[2] / "benchmark" / "hybrid_ai_baseline.json"
    repo_doc = here.parents[4] / "docs" / "benchmarks" / "v3.5.0-hybrid-ai-summary.json"
    return bundled, repo_doc


@router.get("/hybrid-ai")
async def benchmark_hybrid_ai_get() -> dict[str, Any]:
    """Return the committed v3.5.0 Hybrid AI Triage evaluation summary."""
    bundled, repo_doc = _hybrid_ai_summary_paths()
    for candidate in (bundled, repo_doc):
        data = await asyncio.to_thread(_load_json_if_exists, candidate)
        if data is not None:
            return data
    raise HTTPException(status_code=404, detail="Hybrid AI benchmark summary not found.")
