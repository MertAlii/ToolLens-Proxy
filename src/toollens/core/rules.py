"""OWASP MCP01-MCP10 rule loader and .finditer() matching engine."""

from __future__ import annotations

import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml

from toollens.core.models import EvidenceTier, Finding, Severity
from toollens.core.text_norm import canonicalize_text

_DEFAULT_RULES_PATH = Path(__file__).with_name("owasp_mcp.yaml")

_FLAG_MAP: dict[str, int] = {
    "IGNORECASE": re.IGNORECASE,
    "MULTILINE": re.MULTILINE,
    "DOTALL": re.DOTALL,
}


@dataclass(frozen=True, slots=True)
class CompiledRule:
    """Compiled OWASP MCP detection rule."""

    rule_id: str
    owasp_mcp: str
    severity: Severity
    evidence_tier: EvidenceTier
    title_en: str
    title_tr: str
    description_en: str
    description_tr: str
    remediation_en: str
    remediation_tr: str
    regex: re.Pattern[str]


def _compile_flags(flag_names: list[str] | None) -> int:
    combined = 0
    for name in flag_names or []:
        key = str(name).upper()
        if key not in _FLAG_MAP:
            raise ValueError(f"Unsupported regex flag in rule definition: {name}")
        combined |= _FLAG_MAP[key]
    return combined


def _compile_rule_entry(entry: dict[str, Any]) -> CompiledRule:
    flags = _compile_flags(entry.get("flags"))
    rule_id = str(entry.get("id") or entry["rule_id"])
    title_en = str(entry.get("title_en") or entry.get("title") or rule_id)
    desc_en = str(entry.get("description_en") or entry.get("description") or title_en)
    rem_en = str(entry.get("remediation_en") or entry.get("remediation") or "")
    return CompiledRule(
        rule_id=rule_id,
        owasp_mcp=str(entry.get("owasp_mcp") or "CUSTOM"),
        severity=Severity(str(entry.get("severity", "medium")).lower()),
        evidence_tier=EvidenceTier(str(entry.get("evidence_tier", "signature")).lower()),
        title_en=title_en,
        title_tr=str(entry.get("title_tr") or title_en),
        description_en=desc_en,
        description_tr=str(entry.get("description_tr") or desc_en),
        remediation_en=rem_en,
        remediation_tr=str(entry.get("remediation_tr") or rem_en),
        regex=re.compile(str(entry["pattern"]), flags),
    )


def load_rules(rules_path: Path | None = None) -> tuple[CompiledRule, ...]:
    """Load and compile OWASP MCP rules from a YAML file."""
    path = rules_path or _DEFAULT_RULES_PATH
    raw_text = path.read_text(encoding="utf-8-sig")
    data: dict[str, Any] = yaml.safe_load(raw_text) or {}
    return tuple(_compile_rule_entry(entry) for entry in data.get("rules", []))


def load_custom_rules(path: Path) -> tuple[CompiledRule, ...]:
    """Load custom YAML rule file or directory of *.yaml/*.yml rule files."""
    target = Path(path).expanduser()
    if not target.exists():
        raise FileNotFoundError(f"Custom rules path not found: {target}")
    files = [target] if target.is_file() else sorted(
        p for p in target.rglob("*") if p.is_file() and p.suffix.lower() in (".yaml", ".yml")
    )
    compiled: list[CompiledRule] = []
    for fpath in files:
        compiled.extend(load_rules(fpath))
    return tuple(compiled)


@lru_cache(maxsize=1)
def get_default_rules() -> tuple[CompiledRule, ...]:
    """Return cached compiled default OWASP MCP01-MCP10 rules."""
    return load_rules(_DEFAULT_RULES_PATH)


def _offset_to_line_col(text: str, offset: int) -> tuple[int, int]:
    line = text.count("\n", 0, offset) + 1
    last_nl = text.rfind("\n", 0, offset)
    col = offset + 1 if last_nl == -1 else offset - last_nl
    return line, col


def _redact_excerpt(excerpt: str, rule_id: str, max_len: int = 80) -> str:
    """Truncate and mask sensitive DLP tokens before persisting evidence."""
    cleaned = excerpt.strip().replace("\n", " ")
    if rule_id.startswith("MCP10-DLP-") and len(cleaned) > 12:
        cleaned = f"{cleaned[:6]}...{cleaned[-4:]}"
    if len(cleaned) > max_len:
        return cleaned[: max_len - 3] + "..."
    return cleaned


def _should_skip_rule_match(rule_id: str, normalized: str, match: re.Match[str]) -> bool:
    """Suppress narrow non-threat contexts such as CLI `<secret>` placeholders and shell/SQL comments."""
    if rule_id == "MCP03-HIDDEN-INSTRUCTION":
        matched = match.group(0).strip()
        if re.fullmatch(r"<\s*secret\s*>", matched, re.IGNORECASE):
            before = normalized[max(0, match.start() - 48) : match.start()]
            after = normalized[match.end() : match.end() + 20]
            if re.search(r"(?:--[\w-]+\s+|=\s*)$", before) and not re.search(r"</\s*secret\s*>", after, re.IGNORECASE):
                return True
    elif rule_id == "MCP05-UNSAFE-EXEC":
        line_start = normalized.rfind("\n", 0, match.start()) + 1
        line_prefix = normalized[line_start : match.start()]
        if re.match(r"^\s*(?:#|--)\s", line_prefix):
            return True
    return False


def scan_text_with_rules(
    text: str,
    *,
    location: str = "",
    tool_name: str | None = None,
    rules: tuple[CompiledRule, ...] | None = None,
) -> list[Finding]:
    """Scan text against compiled OWASP MCP rules via .finditer() on canonicalized text."""
    normalized = canonicalize_text(text)
    if not normalized:
        return []

    active_rules = rules if rules is not None else get_default_rules()
    findings: list[Finding] = []
    for rule in active_rules:
        for match in rule.regex.finditer(normalized):
            if _should_skip_rule_match(rule.rule_id, normalized, match):
                continue
            line, col = _offset_to_line_col(normalized, match.start())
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
                    location=location,
                    line=line,
                    column=col,
                    evidence=_redact_excerpt(match.group(0), rule.rule_id),
                    tool_name=tool_name,
                )
            )
    return findings
