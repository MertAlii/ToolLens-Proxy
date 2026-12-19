"""Ablation study evaluating incremental defense layers across the MCP benchmark corpus."""

from __future__ import annotations

import json
import time
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from toollens.analyzers.sca import scan_sca
from toollens.analyzers.static_ast import DEFAULT_EXCLUDED_DIRS, analyze_directory
from toollens.benchmark.datasets import BenchmarkCaseSpec, discover_benchmark_cases, get_benchmarks_dir
from toollens.benchmark.stats import compute_classification_metrics
from toollens.core.config import read_text_utf8_sig
from toollens.core.models import Finding, Verdict
from toollens.core.rules import get_default_rules
from toollens.core.scoring import compute_risk_score, deduplicate_findings
from toollens.core.text_norm import canonicalize_text

POSITIVE_VERDICTS = frozenset({Verdict.CAUTION, Verdict.HIGH_RISK, Verdict.CRITICAL_RISK})
_CODE_SUFFIXES = frozenset({".py", ".pyw", ".js", ".mjs", ".cjs", ".jsx", ".ts", ".mts", ".cts", ".tsx", ".go"})


@dataclass(frozen=True, slots=True)
class AblationRow:
    """Single ablation configuration evaluation row."""

    config_id: str
    label_en: str
    label_tr: str
    tp: int
    fp: int
    tn: int
    fn: int
    precision: float
    recall: float
    f1: float
    fpr: float
    avg_ms: float


@dataclass(slots=True)
class AblationReport:
    """Full 4-configuration ablation study with Markdown and booktabs LaTeX exports."""

    suite_name: str
    total_cases: int
    timestamp: str
    rows: list[AblationRow] = field(default_factory=list)
    markdown: str = ""
    latex: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "suite_name": self.suite_name,
            "total_cases": self.total_cases,
            "timestamp": self.timestamp,
            "rows": [asdict(r) for r in self.rows],
            "markdown": self.markdown,
            "latex": self.latex,
        }


def _iter_source_files(target_path: Path) -> list[Path]:
    if target_path.is_file():
        return [target_path] if target_path.suffix.lower() in _CODE_SUFFIXES else []
    out: list[Path] = []
    for item in sorted(target_path.rglob("*")):
        if not item.is_file() or item.suffix.lower() not in _CODE_SUFFIXES:
            continue
        if any(part in DEFAULT_EXCLUDED_DIRS for part in item.relative_to(target_path).parts[:-1]):
            continue
        out.append(item)
    return out


def _scan_rules_only(target_path: Path, *, normalize: bool) -> tuple[list[Finding], int]:
    """Scan source files using regex rules only (raw text or canonicalized text)."""
    rules = get_default_rules()
    files = _iter_source_files(target_path)
    findings: list[Finding] = []
    for fpath in files:
        text = read_text_utf8_sig(fpath)
        body = canonicalize_text(text) if normalize else text
        loc = fpath.name
        for rule in rules:
            for m in rule.regex.finditer(body):
                findings.append(
                    Finding(
                        rule_id=rule.rule_id,
                        owasp_mcp=rule.owasp_mcp,
                        title=rule.title_en,
                        title_tr=rule.title_tr,
                        description=rule.description_en,
                        description_tr=rule.description_tr,
                        remediation=rule.remediation_en,
                        remediation_tr=rule.remediation_tr,
                        severity=rule.severity,
                        evidence_tier=rule.evidence_tier,
                        location=loc,
                        line=body.count("\n", 0, m.start()) + 1,
                        evidence=m.group(0)[:80],
                    )
                )
    return [f for f in deduplicate_findings(findings) if isinstance(f, Finding)], len(files)


def _eval_case_for_config(case: BenchmarkCaseSpec, config_id: str) -> tuple[bool, float]:
    t0 = time.perf_counter()
    if config_id == "rules_raw":
        findings, files_scanned = _scan_rules_only(case.path, normalize=False)
        tools_inspected = 0
    elif config_id == "rules_norm":
        findings, files_scanned = _scan_rules_only(case.path, normalize=True)
        tools_inspected = 0
    elif config_id == "rules_norm_ast":
        ast_res = analyze_directory(case.path)
        findings, files_scanned, tools_inspected = ast_res.findings, ast_res.files_scanned, len(ast_res.tools)
    else:  # full_static_sca
        ast_res = analyze_directory(case.path)
        sca_res = scan_sca(case.path, osv_check=False)
        findings = [f for f in deduplicate_findings([*ast_res.findings, *sca_res.findings]) if isinstance(f, Finding)]
        files_scanned = max(ast_res.files_scanned, ast_res.files_scanned + sca_res.files_scanned)
        tools_inspected = len(ast_res.tools)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    _score, verdict = compute_risk_score(findings, files_scanned=files_scanned, tools_inspected=tools_inspected)
    return (verdict in POSITIVE_VERDICTS), elapsed_ms


def _format_ablation_markdown(rows: list[AblationRow], total_cases: int) -> str:
    lines = [
        f"# ToolLens Ablation Study ($N={total_cases}$)",
        "",
        "| Configuration | TP | FP | TN | FN | Precision | Recall | F1 | FPR | Avg ms |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for r in rows:
        lines.append(
            f"| {r.label_en} (`{r.config_id}`) | {r.tp} | {r.fp} | {r.tn} | {r.fn} | "
            f"{r.precision * 100:.1f}% | {r.recall * 100:.1f}% | {r.f1 * 100:.1f}% | "
            f"{r.fpr * 100:.1f}% | {r.avg_ms:.2f} |"
        )
    return "\n".join(lines) + "\n"


def _format_ablation_latex(rows: list[AblationRow], total_cases: int) -> str:
    lines = [
        "\\begin{table}[htbp]",
        "  \\centering",
        f"  \\caption{{ToolLens Ablation Study Across Defense Layers ($N={total_cases}$)}}",
        "  \\label{tab:toollens-ablation}",
        "  \\begin{tabular}{lcccccc}",
        "    \\toprule",
        "    Configuration & TP/FP/TN/FN & Precision & Recall & F1 & FPR & Avg (ms) \\\\",
        "    \\midrule",
    ]
    for r in rows:
        lbl = r.label_en.replace("&", "\\&").replace("_", "\\_")
        lines.append(
            f"    {lbl} & {r.tp}/{r.fp}/{r.tn}/{r.fn} & {r.precision * 100:.1f}\\% & "
            f"{r.recall * 100:.1f}\\% & {r.f1 * 100:.1f}\\% & {r.fpr * 100:.1f}\\% & {r.avg_ms:.2f} \\\\"
        )
    lines.extend(["    \\bottomrule", "  \\end{tabular}", "\\end{table}"])
    return "\n".join(lines) + "\n"


async def run_ablation_study(
    benchmarks_dir: Path | None = None,
    *,
    persist: bool = True,
    cases_override: list[BenchmarkCaseSpec] | None = None,
) -> AblationReport:
    """Run 4-stage incremental ablation study across discovered or overridden MCP benchmark cases."""
    root = get_benchmarks_dir(benchmarks_dir)
    cases = cases_override if cases_override is not None else discover_benchmark_cases(root)[0]
    configs: tuple[tuple[str, str, str], ...] = (
        ("rules_raw", "Regex Rules Only (Raw)", "Yalnızca Regex Kuralları (Ham)"),
        ("rules_norm", "Rules + Canonical Normalization", "Kurallar + Kanonik Normalizasyon"),
        ("rules_norm_ast", "Rules + Norm + Multi-Lang AST & Metadata", "Kurallar + Norm + Çok Dilli AST ve Metadata"),
        ("full_static_sca", "Full Pipeline (AST + Metadata + SCA)", "Tam Boru Hattı (AST + Metadata + SCA)"),
    )
    rows: list[AblationRow] = []
    for cfg_id, lbl_en, lbl_tr in configs:
        tp = fp = tn = fn = 0
        latencies: list[float] = []
        for case in cases:
            pred, ms = _eval_case_for_config(case, cfg_id)
            latencies.append(ms)
            if case.expected_vulnerable and pred:
                tp += 1
            elif case.expected_vulnerable and not pred:
                fn += 1
            elif not case.expected_vulnerable and pred:
                fp += 1
            else:
                tn += 1
        m = compute_classification_metrics(tp, fp, tn, fn)
        avg_ms = round(sum(latencies) / len(latencies), 2) if latencies else 0.0
        rows.append(
            AblationRow(
                config_id=cfg_id,
                label_en=lbl_en,
                label_tr=lbl_tr,
                tp=tp,
                fp=fp,
                tn=tn,
                fn=fn,
                precision=m.precision,
                recall=m.recall,
                f1=m.f1,
                fpr=m.fpr,
                avg_ms=avg_ms,
            )
        )

    report = AblationReport(
        suite_name="toollens-ablation-study",
        total_cases=len(cases),
        timestamp=datetime.now(timezone.utc).isoformat(),
        rows=rows,
        markdown=_format_ablation_markdown(rows, len(cases)),
        latex=_format_ablation_latex(rows, len(cases)),
    )
    if persist and cases_override is None:
        try:
            root.mkdir(parents=True, exist_ok=True)
            (root / "latest_ablation.json").write_text(
                json.dumps(report.to_dict(), indent=2, ensure_ascii=False) + "\n",
                encoding="utf-8",
            )
        except OSError:
            pass
    return report
