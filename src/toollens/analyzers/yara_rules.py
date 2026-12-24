"""Optional YARA rule loader and scanner with zero-dependency pure-Python fallback."""

from __future__ import annotations

import re
from collections.abc import Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from toollens.core.config import read_text_utf8_sig
from toollens.core.models import EvidenceTier, Finding, Severity

try:
    import yara as _native_yara  # type: ignore[import-not-found]
except Exception:  # pragma: no cover - optional native dependency
    _native_yara = None

_RULE_BLOCK_RE = re.compile(
    r"\brule\s+([A-Za-z_][A-Za-z0-9_]*)(?:\s*:\s*[^\{]+)?\s*\{(.*?)\n\}",
    re.DOTALL,
)
_META_LINE_RE = re.compile(r'^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*"((?:\\.|[^"\\])*)"\s*$')
_STRING_LIT_RE = re.compile(
    r'^\s*(\$[A-Za-z0-9_]+)\s*=\s*"((?:\\.|[^"\\])*)"(?:\s+(.*))?$'
)
_STRING_REGEX_RE = re.compile(
    r"^\s*(\$[A-Za-z0-9_]+)\s*=\s*/((?:\\.|[^/\\])+)/([a-zA-Z]*)(?:\s+(.*))?$"
)
_SEVERITY_MAP = {s.value: s for s in Severity}


@dataclass(frozen=True, slots=True)
class ParsedYaraRule:
    """Pure-Python representation of a standard YARA rule."""

    name: str
    meta: dict[str, str] = field(default_factory=dict)
    patterns: dict[str, re.Pattern[str]] = field(default_factory=dict)
    condition: str = "any of them"


@dataclass(slots=True)
class LoadedYaraRules:
    """Loaded YARA rule bundle backed by native `yara` when present or pure-Python fallback."""

    source_files: list[str] = field(default_factory=list)
    native_compiled: Any = None
    fallback_rules: list[ParsedYaraRule] = field(default_factory=list)

    @property
    def count(self) -> int:
        if self.fallback_rules:
            return len(self.fallback_rules)
        return len(self.source_files) if self.native_compiled is not None else 0


def _strip_yara_comments(text: str) -> str:
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.DOTALL)
    lines = []
    for line in text.splitlines():
        # Strip // comments outside quoted strings or regexes (best-effort)
        in_str = False
        escaped = False
        cut = len(line)
        for i, ch in enumerate(line):
            if escaped:
                escaped = False
                continue
            if ch == "\\":
                escaped = True
            elif ch == '"':
                in_str = not in_str
            elif not in_str and ch == "/" and i + 1 < len(line) and line[i + 1] == "/":
                cut = i
                break
        lines.append(line[:cut])
    return "\n".join(lines)


def _unescape_yara_str(raw: str) -> str:
    return (
        raw.replace('\\"', '"')
        .replace("\\n", "\n")
        .replace("\\r", "\r")
        .replace("\\t", "\t")
        .replace("\\\\", "\\")
    )


def _parse_yara_text(text: str) -> list[ParsedYaraRule]:
    cleaned = _strip_yara_comments(text)
    rules: list[ParsedYaraRule] = []
    for m in _RULE_BLOCK_RE.finditer(cleaned):
        name, body = m.group(1), m.group(2)
        section = ""
        meta: dict[str, str] = {}
        patterns: dict[str, re.Pattern[str]] = {}
        cond_lines: list[str] = []

        for raw_line in body.splitlines():
            stripped = raw_line.strip()
            if not stripped:
                continue
            if stripped in ("meta:", "strings:", "condition:"):
                section = stripped[:-1]
                continue
            if section == "meta":
                if mm := _META_LINE_RE.match(stripped):
                    meta[mm.group(1).lower()] = _unescape_yara_str(mm.group(2))
            elif section == "strings":
                if sm := _STRING_LIT_RE.match(stripped):
                    ident, lit, mods = sm.group(1), _unescape_yara_str(sm.group(2)), (sm.group(3) or "")
                    flags = re.IGNORECASE if "nocase" in mods.lower() else 0
                    escaped_lit = re.escape(lit)
                    if "fullword" in mods.lower():
                        escaped_lit = rf"\b{escaped_lit}\b"
                    patterns[ident] = re.compile(escaped_lit, flags)
                elif rm := _STRING_REGEX_RE.match(stripped):
                    ident, rx, rx_flags, mods = rm.group(1), rm.group(2), rm.group(3), (rm.group(4) or "")
                    flags = re.IGNORECASE if ("i" in rx_flags.lower() or "nocase" in mods.lower()) else 0
                    if "s" in rx_flags.lower():
                        flags |= re.DOTALL
                    try:
                        patterns[ident] = re.compile(rx, flags)
                    except re.error:
                        continue
            elif section == "condition":
                cond_lines.append(stripped)

        if patterns:
            cond = " ".join(cond_lines).strip() or "any of them"
            rules.append(ParsedYaraRule(name=name, meta=meta, patterns=patterns, condition=cond))
    return rules


def _eval_condition(condition: str, matched: dict[str, re.Match[str]]) -> bool:
    cond = condition.strip()
    low = cond.lower()
    if low == "any of them":
        return bool(matched)
    if low == "all of them":
        return False  # Handled by caller with total pattern count
    if m := re.match(r"^(\d+)\s+of\s+them$", low):
        return len(matched) >= int(m.group(1))
    # Evaluate simple boolean expressions with $var, and, or, not, parentheses
    tokens = re.findall(r"\$[A-Za-z0-9_]+|\band\b|\bor\b|\bnot\b|\(|\)", cond, flags=re.IGNORECASE)
    if not tokens:
        return bool(matched)
    expr_parts: list[str] = []
    for tok in tokens:
        tlow = tok.lower()
        if tok.startswith("$"):
            expr_parts.append("True" if tok in matched else "False")
        elif tlow in ("and", "or", "not", "(", ")"):
            expr_parts.append(tlow)
    try:
        return bool(eval(" ".join(expr_parts), {"__builtins__": {}}, {}))  # noqa: S307
    except Exception:
        return bool(matched)


def load_yara_rules(path: Path) -> LoadedYaraRules:
    """Load a .yar/.yara file or directory of YARA rules (native yara + pure-Python fallback)."""
    target = Path(path).expanduser().resolve()
    if not target.exists():
        raise FileNotFoundError(f"YARA rules path not found: {target}")

    files = [target] if target.is_file() else sorted(
        p for p in target.rglob("*") if p.is_file() and p.suffix.lower() in (".yar", ".yara")
    )
    loaded = LoadedYaraRules(source_files=[str(f) for f in files])
    if not files:
        return loaded

    for f in files:
        loaded.fallback_rules.extend(_parse_yara_text(read_text_utf8_sig(f)))

    if _native_yara is not None:
        try:
            filepaths = {f"r{idx}": str(f) for idx, f in enumerate(files)}
            loaded.native_compiled = _native_yara.compile(filepaths=filepaths)
        except Exception:
            loaded.native_compiled = None
    return loaded


def _make_yara_finding(
    rule_name: str, meta: dict[str, str], location: str, line: int | None, evidence: str
) -> Finding:
    sev = _SEVERITY_MAP.get(str(meta.get("severity") or "high").lower(), Severity.HIGH)
    desc_en = meta.get("description") or f"Matched YARA security rule '{rule_name}'."
    desc_tr = meta.get("description_tr") or f"'{rule_name}' YARA güvenlik kuralıyla eşleşti."
    owasp = meta.get("owasp_mcp") or "MCP05"
    return Finding(
        rule_id="MCP05-YARA-MATCH",
        owasp_mcp=owasp,
        title=f"YARA Rule Match: {rule_name}",
        title_tr=f"YARA Kural Eşleşmesi: {rule_name}",
        description=desc_en,
        description_tr=desc_tr,
        remediation="Review the matched pattern against the YARA rule before trusting this artifact.",
        remediation_tr="Bu bileşene güvenmeden önce eşleşen YARA kuralını ve içeriğini inceleyin.",
        severity=sev,
        evidence_tier=EvidenceTier.SIGNATURE,
        location=location,
        line=line,
        evidence=evidence[:100],
        metadata={"yara_rule": rule_name},
    )


def scan_text_with_yara(text: str, rules: LoadedYaraRules, *, location: str = "") -> list[Finding]:
    """Scan a text string against loaded YARA rules, emitting MCP05-YARA-MATCH findings."""
    findings: list[Finding] = []
    if rules.native_compiled is not None:
        try:
            matches = rules.native_compiled.match(data=text.encode("utf-8", errors="replace"))
            for m in matches:
                meta = {str(k).lower(): str(v) for k, v in (getattr(m, "meta", {}) or {}).items()}
                ev = m.rule
                line_no: int | None = None
                strings = getattr(m, "strings", ()) or ()
                if strings:
                    first = strings[0]
                    insts = getattr(first, "instances", ()) or ()
                    if insts:
                        off = getattr(insts[0], "offset", 0)
                        line_no = text.encode("utf-8", errors="replace")[:off].count(b"\n") + 1
                        ev = getattr(insts[0], "matched_data", b"").decode("utf-8", errors="replace")
                findings.append(_make_yara_finding(m.rule, meta, location, line_no, ev))
            return findings
        except Exception:
            pass

    for rule in rules.fallback_rules:
        matched: dict[str, re.Match[str]] = {}
        for ident, rx in rule.patterns.items():
            if m := rx.search(text):
                matched[ident] = m
        if not matched:
            continue
        cond_low = rule.condition.strip().lower()
        is_hit = (
            len(matched) == len(rule.patterns)
            if cond_low == "all of them"
            else _eval_condition(rule.condition, matched)
        )
        if is_hit:
            first_match = next(iter(matched.values()))
            line_no = text.count("\n", 0, first_match.start()) + 1
            findings.append(_make_yara_finding(rule.name, rule.meta, location, line_no, first_match.group(0)))
    return findings


def scan_directory_with_yara(
    target_path: Path, rules: LoadedYaraRules, *, excluded_dirs: Sequence[str] = ()
) -> list[Finding]:
    """Scan a file or directory recursively with loaded YARA rules."""
    target = Path(target_path).resolve()
    if not target.exists():
        return []
    excl = set(excluded_dirs)
    files = [target] if target.is_file() else sorted(p for p in target.rglob("*") if p.is_file())
    out: list[Finding] = []
    for item in files:
        if target.is_dir() and any(part in excl for part in item.relative_to(target).parts[:-1]):
            continue
        try:
            raw = item.read_bytes()
        except OSError:
            continue
        if len(raw) > 2 * 1024 * 1024:
            continue
        text = raw.decode("utf-8-sig", errors="replace")
        loc = str(item.relative_to(target)) if target.is_dir() else item.name
        out.extend(scan_text_with_yara(text, rules, location=loc))
    return out
