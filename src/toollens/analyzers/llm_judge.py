"""Optional secondary LLM semantic judge hook (off by default, advisory only)."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any, Protocol

from toollens.core.models import EvidenceTier, Finding, Severity, ToolContract


class JudgeBackend(Protocol):
    """Pluggable async backend for optional secondary semantic evaluation."""

    async def judge(
        self,
        *,
        summary_text: str,
        tools: Sequence[ToolContract],
        deterministic_findings: Sequence[Finding],
    ) -> list[Finding]:
        ...


@dataclass(frozen=True, slots=True)
class LLMJudgeConfig:
    """Configuration for the optional LLM semantic judge (disabled by default)."""

    enabled: bool = False
    model: str = ""
    timeout: float = 15.0


@dataclass(slots=True)
class LLMJudgeResult:
    """Advisory findings produced by an optional LLM semantic judge."""

    executed: bool = False
    findings: list[Finding] = field(default_factory=list)
    notes: str = ""


def has_deterministic_critical_block(findings: Sequence[Finding]) -> bool:
    """Return True if deterministic analyzers emitted a CRITICAL non-heuristic finding."""
    return any(
        f.severity == Severity.CRITICAL and f.evidence_tier != EvidenceTier.HEURISTIC
        for f in findings
    )


async def run_llm_judge(
    deterministic_findings: Sequence[Finding],
    *,
    tools: Sequence[ToolContract] = (),
    summary_text: str = "",
    config: LLMJudgeConfig | None = None,
    backend: JudgeBackend | None = None,
) -> LLMJudgeResult:
    """Run optional secondary semantic judge without ever overriding deterministic blocks.

    When `config` is None or `config.enabled` is False, this is a zero-cost no-op.
    Any returned findings are clamped to EvidenceTier.HEURISTIC.
    """
    if config is None or not config.enabled or backend is None:
        return LLMJudgeResult(executed=False)

    raw_findings = await backend.judge(
        summary_text=summary_text,
        tools=tools,
        deterministic_findings=deterministic_findings,
    )
    advisory: list[Finding] = []
    for item in raw_findings:
        # Never allow LLM judge to claim CONFIRMED/AST/SIGNATURE certainty.
        advisory.append(item.model_copy(update={"evidence_tier": EvidenceTier.HEURISTIC}))

    blocked = has_deterministic_critical_block(deterministic_findings)
    notes = "deterministic_critical_block_preserved" if blocked else "advisory_complete"
    return LLMJudgeResult(executed=True, findings=advisory, notes=notes)
