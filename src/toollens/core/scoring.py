"""Deduplicated Noisy-OR risk scoring (0-100), monotonic up to saturation (99.9)."""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Iterable

from toollens.core.models import EvidenceTier, Finding, Severity, SkillFinding, Verdict

SEVERITY_WEIGHTS: dict[Severity, float] = {
    Severity.CRITICAL: 0.80,
    Severity.HIGH: 0.55,
    Severity.MEDIUM: 0.30,
    Severity.LOW: 0.08,
    Severity.INFO: 0.05,
}

EVIDENCE_TIER_WEIGHTS: dict[EvidenceTier, float] = {
    EvidenceTier.CONFIRMED: 1.00,
    EvidenceTier.AST: 0.85,
    EvidenceTier.SIGNATURE: 0.70,
    EvidenceTier.HEURISTIC: 0.45,
}

# Per-rule geometric decay factors prevent repeated lower-impact findings (e.g., 19x unpinned npx)
# from inflating benign developer MCP servers to 100/100 CRITICAL_RISK while preserving monotonicity up to saturation (99.9).
_SEVERITY_DIMINISHING_FACTOR: dict[Severity, float] = {
    Severity.CRITICAL: 0.60,
    Severity.HIGH: 0.45,
    Severity.MEDIUM: 0.20,
    Severity.LOW: 0.15,
    Severity.INFO: 0.10,
}

_RULE_DIMINISHING_OVERRIDE: dict[str, float] = {
    "MCP04-UNPINNED-RUNNER": 0.15,
    "MCP04-UNPINNED-DEP": 0.15,
}

AnyFinding = Finding | SkillFinding


def finding_weight(finding: AnyFinding) -> float:
    """Compute bounded per-finding risk probability in (0, 1)."""
    sev_w = SEVERITY_WEIGHTS[finding.severity]
    tier_w = EVIDENCE_TIER_WEIGHTS[finding.evidence_tier]
    # Keep strictly inside (0, 0.99) so Noisy-OR remains monotonic up to saturation.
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
    """Compute deduplicated Noisy-OR score (0-100) with per-rule geometric diminishing returns.

    Returns (None, Verdict.INSUFFICIENT_EVIDENCE) when 0 files, 0 tools,
    and 0 findings were observed.
    """
    unique = deduplicate_findings(findings)
    if files_scanned <= 0 and tools_inspected <= 0 and not unique:
        return None, Verdict.INSUFFICIENT_EVIDENCE

    if not unique:
        return 0.0, Verdict.SAFE

    grouped: dict[str, list[AnyFinding]] = defaultdict(list)
    for item in unique:
        grouped[item.rule_id].append(item)

    survival_prob = 1.0
    for rule_id, items in grouped.items():
        items.sort(key=finding_weight, reverse=True)
        group_factor = max(
            _RULE_DIMINISHING_OVERRIDE.get(rule_id, _SEVERITY_DIMINISHING_FACTOR[it.severity])
            for it in items
        )
        for idx, item in enumerate(items):
            eff_weight = max(finding_weight(item) * (group_factor**idx), 1e-6)
            survival_prob *= 1.0 - eff_weight

    raw_prob = min(0.9999, max(0.0001, 1.0 - survival_prob))
    sev_rank = {
        Severity.INFO: 0,
        Severity.LOW: 1,
        Severity.MEDIUM: 2,
        Severity.HIGH: 3,
        Severity.CRITICAL: 4,
    }
    max_sev = max((item.severity for item in unique), key=lambda s: sev_rank[s])

    has_verified_critical = any(
        item.severity == Severity.CRITICAL and item.evidence_tier != EvidenceTier.HEURISTIC
        for item in unique
    )

    # Smooth severity-band compression over raw_prob in (0.0001, 0.9999),
    # monotonic up to saturation (99.9) over deduplicated findings:
    #   LOW/INFO:              28.0 * p                 (in (0, 28.0))
    #   MEDIUM:                44.5 * (1 - (1 - p)^1.8) (in (0, 44.5))
    #   HIGH:                  74.0 * (1 - (1 - p)^2.0) (in (0, 74.0))
    #   CRITICAL (HEURISTIC):  74.0 * (1 - (1 - p)^2.5) (in (0, 74.0), 1x -> HIGH_RISK)
    #   CRITICAL (CONF/AST/SIG): 75.0 + 24.9 * p        (in (75.0, 99.9), 1x -> CRITICAL_RISK)
    # Purely heuristic CRITICAL findings stay in HIGH_RISK rather than escalating to CRITICAL_RISK.
    if has_verified_critical:
        score = 75.0 + 24.9 * raw_prob
    elif max_sev == Severity.CRITICAL:
        score = 74.0 * (1.0 - ((1.0 - raw_prob) ** 2.5))
    elif max_sev == Severity.HIGH:
        score = 74.0 * (1.0 - ((1.0 - raw_prob) ** 2.0))
    elif max_sev == Severity.MEDIUM:
        score = 44.5 * (1.0 - ((1.0 - raw_prob) ** 1.8))
    else:
        score = 28.0 * raw_prob
    score = min(100.0, max(0.0, score))
    return score, score_to_verdict(score)
