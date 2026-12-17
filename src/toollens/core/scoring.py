"""Strictly monotonic deduplicated Noisy-OR risk scoring (0-100)."""

from __future__ import annotations

from collections.abc import Iterable

from toollens.core.models import EvidenceTier, Finding, Severity, SkillFinding, Verdict

SEVERITY_WEIGHTS: dict[Severity, float] = {
    Severity.CRITICAL: 0.80,
    Severity.HIGH: 0.55,
    Severity.MEDIUM: 0.30,
    Severity.LOW: 0.14,
    Severity.INFO: 0.05,
}

EVIDENCE_TIER_WEIGHTS: dict[EvidenceTier, float] = {
    EvidenceTier.CONFIRMED: 1.00,
    EvidenceTier.AST: 0.85,
    EvidenceTier.SIGNATURE: 0.70,
    EvidenceTier.HEURISTIC: 0.45,
}

AnyFinding = Finding | SkillFinding


def finding_weight(finding: AnyFinding) -> float:
    """Compute bounded per-finding risk probability in (0, 1)."""
    sev_w = SEVERITY_WEIGHTS[finding.severity]
    tier_w = EVIDENCE_TIER_WEIGHTS[finding.evidence_tier]
    # Keep strictly inside (0, 0.99) so Noisy-OR remains strictly monotonic.
    return min(max(sev_w * tier_w, 0.001), 0.95)


def finding_dedup_key(finding: AnyFinding) -> tuple[str, str, int | None, str | None]:
    """Return canonical deduplication key for a Finding or SkillFinding."""
    if isinstance(finding, SkillFinding):
        return (finding.rule_id, finding.skill_path or finding.section, finding.line, None)
    return (finding.rule_id, finding.location, finding.line, finding.tool_name)


def deduplicate_findings(findings: Iterable[AnyFinding]) -> list[AnyFinding]:
    """Collapse duplicate findings by key, keeping the highest weighted instance."""
    best: dict[tuple[str, str, int | None, str | None], AnyFinding] = {}
    for item in findings:
        key = finding_dedup_key(item)
        existing = best.get(key)
        if existing is None or finding_weight(item) > finding_weight(existing):
            best[key] = item
    return list(best.values())


def score_to_verdict(score: float | None) -> Verdict:
    """Map numeric risk score (or None) to a Verdict."""
    if score is None:
        return Verdict.INSUFFICIENT_EVIDENCE
    if score >= 75.0:
        return Verdict.CRITICAL_RISK
    if score >= 45.0:
        return Verdict.HIGH_RISK
    if score >= 10.0:
        return Verdict.CAUTION
    return Verdict.SAFE


def compute_risk_score(
    findings: Iterable[AnyFinding],
    *,
    files_scanned: int = 0,
    tools_inspected: int = 0,
) -> tuple[float | None, Verdict]:
    """Compute deduplicated Noisy-OR score (0-100) and Verdict.

    Returns (None, Verdict.INSUFFICIENT_EVIDENCE) when 0 files, 0 tools,
    and 0 findings were observed.
    """
    unique = deduplicate_findings(findings)
    if files_scanned <= 0 and tools_inspected <= 0 and not unique:
        return None, Verdict.INSUFFICIENT_EVIDENCE

    if not unique:
        return 0.0, Verdict.SAFE

    survival_prob = 1.0
    for item in unique:
        survival_prob *= 1.0 - finding_weight(item)

    score = min(100.0, max(0.0, (1.0 - survival_prob) * 100.0))
    return score, score_to_verdict(score)
