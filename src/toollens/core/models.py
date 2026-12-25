"""Core Pydantic models and enums for ToolLens."""

from __future__ import annotations

from datetime import datetime, timezone
from enum import StrEnum
from typing import Any
from uuid import uuid4

from pydantic import AliasChoices, BaseModel, ConfigDict, Field


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _new_id() -> str:
    return uuid4().hex


class EvidenceTier(StrEnum):
    """Confidence tier describing how a finding was established."""

    CONFIRMED = "confirmed"
    AST = "ast"
    SIGNATURE = "signature"
    HEURISTIC = "heuristic"


class Severity(StrEnum):
    """Normalized finding severity."""

    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    INFO = "info"


class Verdict(StrEnum):
    """Overall risk verdict for a scan or contract."""

    SAFE = "safe"
    CAUTION = "caution"
    HIGH_RISK = "high_risk"
    CRITICAL_RISK = "critical_risk"
    INSUFFICIENT_EVIDENCE = "insufficient_evidence"


class Finding(BaseModel):
    """A single security, policy, or DLP finding."""

    rule_id: str
    owasp_mcp: str = ""
    title: str
    title_tr: str = ""
    description: str = ""
    description_tr: str = ""
    remediation: str = ""
    remediation_tr: str = ""
    severity: Severity
    evidence_tier: EvidenceTier = EvidenceTier.SIGNATURE
    location: str = ""
    line: int | None = None
    column: int | None = None
    evidence: str = ""
    tool_name: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class SkillFinding(BaseModel):
    """A finding extracted from a skill or markdown instruction artifact."""

    rule_id: str
    owasp_mcp: str = ""
    skill_path: str = ""
    section: str = ""
    title: str
    title_tr: str = ""
    description: str = ""
    description_tr: str = ""
    remediation: str = ""
    remediation_tr: str = ""
    severity: Severity
    evidence_tier: EvidenceTier = EvidenceTier.SIGNATURE
    line: int | None = None
    evidence: str = ""
    metadata: dict[str, Any] = Field(default_factory=dict)


class ToolContract(BaseModel):
    """Normalized MCP tool contract definition."""

    model_config = ConfigDict(populate_by_name=True)

    name: str
    description: str = ""
    input_schema: dict[str, Any] = Field(
        default_factory=dict,
        validation_alias=AliasChoices("input_schema", "inputSchema"),
        serialization_alias="inputSchema",
    )
    output_schema: dict[str, Any] | None = Field(
        default=None,
        validation_alias=AliasChoices("output_schema", "outputSchema"),
        serialization_alias="outputSchema",
    )
    annotations: dict[str, Any] = Field(default_factory=dict)
    schema_hash: str = ""


class ScanReport(BaseModel):
    """Full output report from a static, skill, or MCP contract scan."""

    scan_id: str = Field(default_factory=_new_id)
    target: str
    target_type: str = "directory"
    timestamp: datetime = Field(default_factory=_utc_now)
    score: float | None = None
    verdict: Verdict = Verdict.INSUFFICIENT_EVIDENCE
    files_scanned: int = 0
    tools_inspected: int = 0
    contract_hash: str = ""
    findings: list[Finding] = Field(default_factory=list)
    tools: list[ToolContract] = Field(default_factory=list)
    skill_findings: list[SkillFinding] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)


class ProxyEvent(BaseModel):
    """Audited MCP proxy runtime interception event."""

    event_id: str = Field(default_factory=_new_id)
    timestamp: datetime = Field(default_factory=_utc_now)
    server_name: str = ""
    method: str
    tool_name: str | None = None
    action: str
    policy: str = "enforce"
    reason: str = ""
    risk_score: float | None = None
    contract_hash: str = ""
    findings: list[Finding] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)


class PinEntry(BaseModel):
    """Pinned cryptographic snapshot of an approved MCP server contract."""

    server_name: str
    contract_hash: str
    approved_hashes: list[str] = Field(default_factory=list)
    pinned_at: datetime = Field(default_factory=_utc_now)
    tool_hashes: dict[str, str] = Field(default_factory=dict)
    approved_by: str = "user"
    notes: str = ""


class BenchmarkCaseResult(BaseModel):
    """Outcome of a single security benchmark evaluation case."""

    case_id: str
    category: str = ""
    expected_verdict: Verdict | None = None
    actual_verdict: Verdict
    expected_rule_ids: list[str] = Field(default_factory=list)
    matched_rule_ids: list[str] = Field(default_factory=list)
    passed: bool
    score: float | None = None
    latency_ms: float = 0.0
    details: str = ""


class BenchmarkSummary(BaseModel):
    """Aggregated summary across a suite of benchmark cases."""

    suite_name: str
    total_cases: int
    passed_cases: int
    failed_cases: int
    pass_rate: float
    precision: float | None = None
    recall: float | None = None
    f1_score: float | None = None
    avg_latency_ms: float = 0.0
    results: list[BenchmarkCaseResult] = Field(default_factory=list)
    timestamp: datetime = Field(default_factory=_utc_now)
