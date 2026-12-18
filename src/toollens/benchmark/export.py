"""SARIF 2.1.0, JSON, and standalone HTML exporters for ToolLens ScanReport."""

from __future__ import annotations

import csv
import html
import io
import json
from typing import TYPE_CHECKING, Any

from toollens import __version__
from toollens.benchmark.stats import compute_classification_metrics
from toollens.core.i18n import localize_finding, resolve_lang, verdict_label
from toollens.core.models import (
    BenchmarkSummary,
    Finding,
    ScanReport,
    Severity,
    SkillFinding,
    Verdict,
)

if TYPE_CHECKING:
    from toollens.benchmark.runner import RealBenchmarkReport

_SARIF_SCHEMA = (
    "https://raw.githubusercontent.com/oasis-tcs/sarif-spec/master/"
    "Schemata/sarif-schema-2.1.0.json"
)


def _severity_to_sarif_level(severity: Severity) -> str:
    if severity in (Severity.CRITICAL, Severity.HIGH):
        return "error"
    if severity == Severity.MEDIUM:
        return "warning"
    return "note"


def _normalize_uri(raw_loc: str, fallback: str) -> str:
    cleaned = (raw_loc or fallback or "unknown").split("#", 1)[0].strip()
    return cleaned.replace("\\", "/") or "unknown"


def _iter_all_findings(report: ScanReport) -> list[Finding | SkillFinding]:
    return [*report.findings, *report.skill_findings]


def export_sarif(report: ScanReport, *, lang: str | None = None) -> dict[str, Any]:
    """Export a ScanReport as a valid SARIF 2.1.0 dictionary."""
    resolved_lang = resolve_lang(lang_override=lang)
    rules_by_id: dict[str, dict[str, Any]] = {}
    results: list[dict[str, Any]] = []

    for item in _iter_all_findings(report):
        title, desc, rem = localize_finding(item, lang=resolved_lang)
        level = _severity_to_sarif_level(item.severity)
        if item.rule_id not in rules_by_id:
            rules_by_id[item.rule_id] = {
                "id": item.rule_id,
                "name": item.rule_id,
                "shortDescription": {"text": title},
                "fullDescription": {"text": desc or title},
                "help": {"text": rem or desc or title},
                "defaultConfiguration": {"level": level},
                "properties": {
                    "owasp_mcp": item.owasp_mcp,
                    "severity": item.severity.value,
                    "tags": [item.owasp_mcp] if item.owasp_mcp else [],
                },
            }

        raw_loc = item.skill_path if isinstance(item, SkillFinding) else item.location
        uri = _normalize_uri(raw_loc, report.target)
        physical_loc: dict[str, Any] = {"artifactLocation": {"uri": uri}}
        region: dict[str, int] = {}
        if item.line is not None and item.line >= 1:
            region["startLine"] = item.line
        if isinstance(item, Finding) and item.column is not None and item.column >= 1:
            region["startColumn"] = item.column
        if region:
            physical_loc["region"] = region

        msg_text = f"[{item.rule_id}] {title}"
        if desc:
            msg_text = f"{msg_text}: {desc}"
        if item.evidence:
            msg_text = f"{msg_text} (evidence: {item.evidence})"

        props: dict[str, Any] = {
            "owasp_mcp": item.owasp_mcp,
            "severity": item.severity.value,
            "evidence_tier": item.evidence_tier.value,
        }
        if isinstance(item, Finding) and item.tool_name:
            props["tool_name"] = item.tool_name
        if isinstance(item, SkillFinding) and item.section:
            props["section"] = item.section

        results.append(
            {
                "ruleId": item.rule_id,
                "level": level,
                "message": {"text": msg_text},
                "locations": [{"physicalLocation": physical_loc}],
                "properties": props,
            }
        )

    return {
        "$schema": _SARIF_SCHEMA,
        "version": "2.1.0",
        "runs": [
            {
                "tool": {
                    "driver": {
                        "name": "ToolLens",
                        "version": __version__,
                        "informationUri": "https://github.com/MertAlii/ToolLens-Proxy",
                        "rules": list(rules_by_id.values()),
                    }
                },
                "invocations": [
                    {
                        "executionSuccessful": True,
                        "properties": {
                            "scan_id": report.scan_id,
                            "target": report.target,
                            "verdict": report.verdict.value,
                            "score": report.score,
                        },
                    }
                ],
                "results": results,
            }
        ],
    }


def export_sarif_json(
    report: ScanReport,
    *,
    lang: str | None = None,
    indent: int = 2,
) -> str:
    """Serialize a ScanReport as formatted SARIF 2.1.0 JSON."""
    return json.dumps(export_sarif(report, lang=lang), indent=indent, ensure_ascii=False) + "\n"


def export_json(
    report: ScanReport,
    *,
    lang: str | None = None,
    indent: int = 2,
) -> str:
    """Export a ScanReport as localized JSON."""
    resolved_lang = resolve_lang(lang_override=lang)
    payload = report.model_dump(mode="json", by_alias=True)
    payload["lang"] = resolved_lang
    payload["verdict_label"] = verdict_label(report.verdict, lang=resolved_lang)
    return json.dumps(payload, indent=indent, ensure_ascii=False) + "\n"


def export_html(report: ScanReport, *, lang: str | None = None) -> str:
    """Export a ScanReport as a self-contained, XSS-safe HTML document."""
    resolved_lang = resolve_lang(lang_override=lang)
    v_label = verdict_label(report.verdict, lang=resolved_lang)
    score_str = f"{report.score:.1f}" if report.score is not None else "N/A"
    all_findings = _iter_all_findings(report)

    rows_html: list[str] = []
    for item in all_findings:
        title, desc, rem = localize_finding(item, lang=resolved_lang)
        loc = item.skill_path if isinstance(item, SkillFinding) else item.location
        sev = item.severity.value
        rows_html.append(
            "<tr>"
            f"<td><span class='badge sev-{html.escape(sev)}'>{html.escape(sev.upper())}</span></td>"
            f"<td><code>{html.escape(item.rule_id)}</code></td>"
            f"<td>{html.escape(item.owasp_mcp)}</td>"
            f"<td><strong>{html.escape(title)}</strong><br><small>{html.escape(desc)}</small></td>"
            f"<td><code>{html.escape(loc or '-')}</code></td>"
            f"<td><code>{html.escape(item.evidence or '-')}</code></td>"
            f"<td>{html.escape(rem or '-')}</td>"
            "</tr>"
        )

    rows_block = (
        "\n".join(rows_html)
        if rows_html
        else "<tr><td colspan='7'>No findings reported.</td></tr>"
    )
    heading = "ToolLens Güvenlik Raporu" if resolved_lang == "tr" else "ToolLens Security Report"

    return f"""<!DOCTYPE html>
<html lang="{html.escape(resolved_lang)}">
<head>
<meta charset="utf-8">
<title>{html.escape(heading)} — {html.escape(report.target)}</title>
<style>
  body {{ font-family: system-ui, -apple-system, sans-serif; margin: 2rem; color: #111827; background: #f9fafb; }}
  .card {{ background: #fff; border: 1px solid #e5e7eb; border-radius: 8px; padding: 1.25rem; margin-bottom: 1.5rem; }}
  .meta {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 0.75rem; }}
  table {{ width: 100%; border-collapse: collapse; background: #fff; font-size: 0.9rem; }}
  th, td {{ border: 1px solid #e5e7eb; padding: 0.6rem; text-align: left; vertical-align: top; }}
  th {{ background: #f3f4f6; }}
  .badge {{ padding: 0.2rem 0.45rem; border-radius: 4px; font-weight: 600; font-size: 0.75rem; color: #fff; }}
  .sev-critical {{ background: #991b1b; }}
  .sev-high {{ background: #dc2626; }}
  .sev-medium {{ background: #d97706; }}
  .sev-low {{ background: #2563eb; }}
  .sev-info {{ background: #4b5563; }}
  code {{ background: #f3f4f6; padding: 0.1rem 0.25rem; border-radius: 3px; word-break: break-all; }}
</style>
</head>
<body>
  <div class="card">
    <h1>{html.escape(heading)}</h1>
    <div class="meta">
      <div><strong>Target:</strong> <code>{html.escape(report.target)}</code></div>
      <div><strong>Verdict:</strong> {html.escape(v_label)}</div>
      <div><strong>Risk Score:</strong> {html.escape(score_str)} / 100</div>
      <div><strong>Files Scanned:</strong> {report.files_scanned}</div>
      <div><strong>Tools Inspected:</strong> {report.tools_inspected}</div>
      <div><strong>Contract Hash:</strong> <code>{html.escape(report.contract_hash or '-')}</code></div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Severity</th><th>Rule</th><th>OWASP</th><th>Finding</th><th>Location</th><th>Evidence</th><th>Remediation</th>
      </tr>
    </thead>
    <tbody>
      {rows_block}
    </tbody>
  </table>
</body>
</html>
"""


def _coerce_benchmark_parts(
    report: RealBenchmarkReport | BenchmarkSummary,
) -> tuple[BenchmarkSummary, dict[str, Any]]:
    """Extract BenchmarkSummary and structured benchmark metrics/cases."""
    if isinstance(report, BenchmarkSummary):
        tp = sum(
            1
            for c in report.results
            if c.expected_verdict not in (None, Verdict.SAFE)
            and c.actual_verdict not in (Verdict.SAFE, Verdict.INSUFFICIENT_EVIDENCE)
        )
        fp = sum(
            1
            for c in report.results
            if c.expected_verdict == Verdict.SAFE
            and c.actual_verdict not in (Verdict.SAFE, Verdict.INSUFFICIENT_EVIDENCE)
        )
        tn = sum(
            1
            for c in report.results
            if c.expected_verdict == Verdict.SAFE and c.actual_verdict == Verdict.SAFE
        )
        fn = sum(
            1
            for c in report.results
            if c.expected_verdict not in (None, Verdict.SAFE)
            and c.actual_verdict in (Verdict.SAFE, Verdict.INSUFFICIENT_EVIDENCE)
        )
        metrics = compute_classification_metrics(tp, fp, tn, fn)
        data: dict[str, Any] = {
            "threshold_rule": "verdict != safe (score >= 10.0)",
            "metrics": {
                "tp": metrics.tp,
                "fp": metrics.fp,
                "tn": metrics.tn,
                "fn": metrics.fn,
                "total": metrics.total,
                "precision": metrics.precision,
                "recall": metrics.recall,
                "f1": metrics.f1,
                "fpr": metrics.fpr,
                "accuracy": metrics.accuracy,
                "precision_ci": list(metrics.precision_ci),
                "recall_ci": list(metrics.recall_ci),
                "fpr_ci": list(metrics.fpr_ci),
                "accuracy_ci": list(metrics.accuracy_ci),
            },
            "by_dataset": {},
            "by_language": {},
            "cases": [
                {
                    "case_id": c.case_id,
                    "dataset_id": c.category.split(":", 1)[0],
                    "language": c.category.split(":", 1)[1] if ":" in c.category else "",
                    "role": "benign" if c.expected_verdict == Verdict.SAFE else "vulnerable",
                    "outcome": "TP" if c.passed and c.expected_verdict != Verdict.SAFE else ("TN" if c.passed else ("FP" if c.expected_verdict == Verdict.SAFE else "FN")),
                    "verdict": c.actual_verdict.value,
                    "score": c.score,
                    "duration_ms": c.latency_ms,
                    "rule_ids": c.matched_rule_ids,
                    "commit_sha": "",
                }
                for c in report.results
            ],
        }
        return report, data
    return report.summary, report.to_dict()


def _fmt_pct(val: float) -> str:
    return f"{val * 100.0:.1f}%"


def _fmt_ci(ci: list[float] | tuple[float, float]) -> str:
    return f"[{ci[0] * 100.0:.1f}%, {ci[1] * 100.0:.1f}%]"


def export_benchmark_markdown(report: RealBenchmarkReport | BenchmarkSummary) -> str:
    """Export benchmark summary, 95% Clopper-Pearson CIs, and per-case results as Markdown."""
    summary, data = _coerce_benchmark_parts(report)
    m = data["metrics"]
    lines = [
        f"# ToolLens Benchmark Report ({summary.suite_name})",
        "",
        f"- **Threshold:** `{data['threshold_rule']}`",
        f"- **Total Cases:** {m['total']} (TP={m['tp']}, FP={m['fp']}, TN={m['tn']}, FN={m['fn']})",
        f"- **Precision:** {_fmt_pct(m['precision'])} 95% CI {_fmt_ci(m['precision_ci'])}",
        f"- **Recall:** {_fmt_pct(m['recall'])} 95% CI {_fmt_ci(m['recall_ci'])}",
        f"- **F1 Score:** {_fmt_pct(m['f1'])}",
        f"- **FPR:** {_fmt_pct(m['fpr'])} 95% CI {_fmt_ci(m['fpr_ci'])}",
        f"- **Accuracy:** {_fmt_pct(m['accuracy'])} 95% CI {_fmt_ci(m['accuracy_ci'])}",
        "",
        "| Case ID | Dataset | Lang | Outcome | Verdict | Score | Duration (ms) | Rules | Description | Source |",
        "|---|---|---|---|---|---:|---:|---|---|---|",
    ]
    for c in data["cases"]:
        score_s = f"{c['score']:.1f}" if c["score"] is not None else "N/A"
        rules_s = ", ".join(c["rule_ids"][:4]) if c["rule_ids"] else "-"
        desc_s = (c.get("description_en") or "-").replace("|", "\\|")
        src_s = f"[link]({c['source_url']})" if c.get("source_url") else "-"
        lines.append(
            f"| `{c['case_id']}` | {c['dataset_id']} | {c['language']} | "
            f"{c['outcome']} | `{c['verdict']}` | {score_s} | {c['duration_ms']:.1f} | {rules_s} | {desc_s} | {src_s} |"
        )
    return "\n".join(lines) + "\n"


def export_benchmark_latex(report: RealBenchmarkReport | BenchmarkSummary) -> str:
    """Export a thesis-ready booktabs LaTeX table with 95% Clopper-Pearson CIs."""
    summary, data = _coerce_benchmark_parts(report)
    m = data["metrics"]

    def _tex_ci(ci: list[float] | tuple[float, float]) -> str:
        return f"[{ci[0] * 100.0:.1f}\\%, {ci[1] * 100.0:.1f}\\%]"

    lines = [
        "\\begin{table}[htbp]",
        "  \\centering",
        f"  \\caption{{ToolLens MCP Security Benchmark ({summary.suite_name}, $N={m['total']}$)}}",
        "  \\label{tab:toollens-benchmark}",
        "  \\begin{tabular}{lcccc}",
        "    \\toprule",
        "    Metric & Value & 95\\% Clopper--Pearson CI & Counts & Notes \\\\",
        "    \\midrule",
        f"    Precision & {m['precision'] * 100.0:.1f}\\% & {_tex_ci(m['precision_ci'])} & TP={m['tp']}, FP={m['fp']} & Positive: $\\text{{score}} \\ge 10$ \\\\",
        f"    Recall & {m['recall'] * 100.0:.1f}\\% & {_tex_ci(m['recall_ci'])} & TP={m['tp']}, FN={m['fn']} & Vulnerable detection \\\\",
        f"    F1 Score & {m['f1'] * 100.0:.1f}\\% & -- & -- & Harmonic mean \\\\",
        f"    FPR & {m['fpr'] * 100.0:.1f}\\% & {_tex_ci(m['fpr_ci'])} & FP={m['fp']}, TN={m['tn']} & Benign false positives \\\\",
        f"    Accuracy & {m['accuracy'] * 100.0:.1f}\\% & {_tex_ci(m['accuracy_ci'])} & {m['tp'] + m['tn']}/{m['total']} & Overall exact match \\\\",
    ]

    if data.get("by_dataset"):
        lines.append("    \\midrule")
        for ds_id, ds in data["by_dataset"].items():
            ds_label = ds_id.replace("_", "\\_")
            lines.append(
                f"    \\texttt{{{ds_label}}} & {ds['accuracy'] * 100.0:.1f}\\% & "
                f"-- & TP={ds['tp']}, FP={ds['fp']}, TN={ds['tn']}, FN={ds['fn']} & $n={ds['total']}$ \\\\"
            )

    lines.extend(
        [
            "    \\bottomrule",
            "  \\end{tabular}",
            "\\end{table}",
        ]
    )
    return "\n".join(lines) + "\n"


def export_benchmark_csv(report: RealBenchmarkReport | BenchmarkSummary) -> str:
    """Export per-case benchmark evaluation results as RFC 4180 CSV."""
    _, data = _coerce_benchmark_parts(report)
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow(
        [
            "case_id",
            "dataset_id",
            "language",
            "role",
            "outcome",
            "verdict",
            "score",
            "duration_ms",
            "rule_ids",
            "commit_sha",
            "description_en",
            "description_tr",
            "source_url",
        ]
    )
    for c in data["cases"]:
        writer.writerow(
            [
                c["case_id"],
                c["dataset_id"],
                c["language"],
                c["role"],
                c["outcome"],
                c["verdict"],
                "" if c["score"] is None else f"{c['score']:.2f}",
                f"{c['duration_ms']:.2f}",
                ";".join(c["rule_ids"]),
                c.get("commit_sha", ""),
                c.get("description_en", ""),
                c.get("description_tr", ""),
                c.get("source_url", ""),
            ]
        )
    return buf.getvalue()
