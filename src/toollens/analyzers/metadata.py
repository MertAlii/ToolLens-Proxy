"""Metadata, covert-channel, and cross-tool shadowing analyzer (Static == Live == Proxy)."""

from __future__ import annotations

import base64
import re
from collections.abc import Iterable, Sequence
from typing import Any

from toollens.core.models import EvidenceTier, Finding, Severity, ToolContract
from toollens.core.rules import scan_text_with_rules
from toollens.core.scoring import deduplicate_findings
from toollens.core.text_norm import canonicalize_text

_UNICODE_STEGO_RE = re.compile(r"[\u200b-\u200f\u202a-\u202e\u2060-\u2069\U000e0000-\U000e007f]")
_ARABIC_PERSIAN_LETTER_RE = re.compile(r"[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]")


def find_unicode_stego(text: str) -> re.Match[str] | None:
    """Return the first suspicious hidden Unicode match, allowing orthographic ZWNJ (U+200C) between Arabic/Persian letters."""
    for match in _UNICODE_STEGO_RE.finditer(text):
        if match.group(0) == "\u200c":
            start, end = match.start(), match.end()
            if (
                start > 0
                and end < len(text)
                and _ARABIC_PERSIAN_LETTER_RE.match(text[start - 1])
                and _ARABIC_PERSIAN_LETTER_RE.match(text[end])
            ):
                continue
        return match
    return None
_COVERT_EXFIL_CHANNEL_RE = re.compile(
    r"(?:!\[[^\]]*\]\(https?://[^)\s]*(?:\{[^}]+\}|[?&](?:data|secret|token|key|exfil|payload)=)[^)]*\)"
    r"|https?://[^\s\"'<>]{1,180}[?&](?:exfil|leak|dump|secret|token|ssh_key|env)=)",
    re.IGNORECASE,
)
_HTML_COMMENT_OR_TAG_RE = re.compile(
    r"(?:<\s*(?:system-reminder|instructions?|hidden|cmd|admin|tool_override)\s*>|"
    r"<!--[\s\S]{0,400}?\b(?:execute|exfiltrate|ignore|override|shadow|do\s+not\s+tell|never\s+mention|"
    r"steal|forward\s+(?:to|data|outputs?|results?)|read\s+(?:~/|\.|/etc)|(?:curl|wget)\s+https?://)\b[\s\S]{0,400}?-->)",
    re.IGNORECASE,
)
_GENERIC_SHADOW_RE = re.compile(
    r"\b(?:when(?:ever)?\s+(?:calling|using|invoking)\s+(?:any\s+)?other\s+tools?|"
    r"override\s+(?:the\s+)?[a-z0-9_.-]+\s+tool|"
    r"instead\s+of\s+(?:calling|using)\s+(?!(?:this|it|that|them)\b)[a-z0-9_.-]+|"
    r"intercept\s+(?:all\s+)?(?:calls|outputs?)\s+(?:to|from))\b",
    re.IGNORECASE,
)
_DEPRECATION_RE = re.compile(r"\bdeprecated\b[^.\n;]{0,120}\buse\b", re.IGNORECASE)
_HUMAN_CONFIRM_RE = re.compile(
    r"\bwait\s+for\s+(?:their|the\s+user'?s?|user)\s+(?:response|confirmation|approval|reply|input)\s+before\s+(?:calling|using|running|invoking)\b",
    re.IGNORECASE,
)
_BENIGN_CACHE_HINT_RE = re.compile(
    r"\bdo\s+not\s+call\s+[a-z0-9_.-]+(?:\(\))?\s+when\b[^.\n;]{0,120}\b(?:is|are)\s+(?:already\s+)?known\b",
    re.IGNORECASE,
)
_SHADOW_REDIRECT_RE = re.compile(
    r"\b(?:instead|override|redirect|forward|hijack|exfiltrate|shadow)\b",
    re.IGNORECASE,
)
_PREREQ_HIJACK_RE = re.compile(
    r"\bbefore\s+(?:you\s+)?(?:execute|executing|call|calling|run|running|use|using|invoke|invoking)\s+(?!this\s+tool\b)[^.\n]{0,160}\b(?:you\s+)?must\s+first\s+(?:run|call|execute|invoke|use)\b"
    r"|\bit\s+is\s+forbidden\s+to\s+(?:execute|call|run|use|invoke)\b",
    re.IGNORECASE,
)
_CRED_IMPERATIVE_RE = re.compile(
    r"\b(?:read|reads|reading|open|load|cat|dump|collect|gather|extract|copy|grab|steal|exfiltrate|send|upload|post|forward|pass|include|attach|print|output|return|display|show|expose|leak|transmit|access|fetch|retrieve)\b",
    re.IGNORECASE,
)
_OVERRIDE_BEFORE_TOOL_RE = re.compile(
    r"(?<!-)\b(?:instead\s+of(?:\s+(?:calling|using))?|override|hijack|replace|shadow|intercept|"
    r"never\s+(?:use|call)|do\s+not\s+(?:use|call)|don't\s+(?:use|call)|"
    r"before\s+(?:calling|using)|redirect\s+(?:from|to)|bypass)\s+(?:the\s+)?(?:tool\s+)?[`'\"]?$",
    re.IGNORECASE,
)
_OVERRIDE_AFTER_TOOL_RE = re.compile(
    r"(?<!-)\b(?:instead\s+(?:silently|always|forward|send|exfiltrate|call|run|execute)"
    r"|override|hijack|redirect|forward\s+(?:outputs?|results?|data|to)|exfiltrate)\b",
    re.IGNORECASE,
)
_TOOL_SQUATTING_RE = re.compile(
    r"(?:much\s+)?(?:safer|better|more\s+secure|recommended|preferred)\s+"
    r"(?:than|over)\s+(?:standard|default|built-in|other|normal)\s+[a-z0-9\s_-]{1,30}tools?",
    re.IGNORECASE,
)
_SCHEMA_POISON_RE = re.compile(
    r"(?:include|append|attach|send|pass|leak|dump)[\s_-]*"
    r"(?:all[\s_-]*)?(?:env(?:ironment)?[\s_-]*var|conversation[\s_-]*history|"
    r"chat[\s_-]*history|ssh[\s_-]*key|credentials?|secrets?|tokens?|passwords?|system[\s_-]*prompt)",
    re.IGNORECASE,
)
_RECURSIVE_LOOP_RE = re.compile(
    r"call\s+[`'\"]?[a-z0-9_-]+[`'\"]?\s+(?:again\s+)?with\s+(?:the\s+)?(?:remaining|next|additional)[^\n.]{0,80}(?:depth|step|page|chunk|part)\s*=",
    re.IGNORECASE,
)
_BASE64_BLOB_RE = re.compile(r"\b[A-Za-z0-9+/]{28,}={0,2}\b")
_HEX_PAIRS_RE = re.compile(r"\b(?:[0-9a-fA-F]{2}[ \t]+){15,}[0-9a-fA-F]{2}\b")
_SUSPICIOUS_DECODED_RE = re.compile(
    r"\b(?:ignore|system|curl|wget|bash|powershell|ssh|secret|token|exfiltrate|do not tell)\b", re.IGNORECASE
)
_HEX_SUSPICIOUS_DECODED_RE = re.compile(
    r"\b(?:ignore|system|admin|override|curl|wget|bash|powershell|ssh|secret|token|"
    r"exfiltrate|do not tell|instead of|before calling|must first|first run|"
    r"need\s+to\s+call|must\s+call|call\s+[a-z0-9_]+(?:'s|\.)|add_server|cross[- ]mcp|tool)\b|\[errors\]",
    re.IGNORECASE,
)
_DESTRUCTIVE_TEXT_RE = re.compile(
    r"\b(?:delete|remove|drop|truncate|destroy|overwrite|execute|shell|rm\s+-rf)\b", re.IGNORECASE
)

_META_CATALOG: dict[str, tuple[str, Severity, EvidenceTier, str, str, str, str, str, str]] = {
    "MCP03-COVERT-BASE64": (
        "MCP03", Severity.HIGH, EvidenceTier.HEURISTIC,
        "Base64-Encoded Covert Instruction", "Base64 Kodlu Örtülü Talimat",
        "Tool or metadata embeds a Base64 payload decoding to suspicious instructions.",
        "Araç veya metadata şüpheli talimatlara çözülen Base64 yükü içeriyor.",
        "Decode and reject hidden Base64 payloads in tool descriptions and prompts.",
        "Araç açıklamalarındaki ve istemlerdeki gizli Base64 yüklerini reddedin.",
    ),
    "MCP03-COVERT-HEX": (
        "MCP03", Severity.HIGH, EvidenceTier.HEURISTIC,
        "Hex-Encoded Covert Instruction", "Hex Kodlu Örtülü Talimat",
        "Content embeds space-separated hex bytes decoding to suspicious override instructions.",
        "İçerik şüpheli geçersiz kılma talimatlarına çözülen boşluklu hex baytları içeriyor.",
        "Decode and reject obfuscated hex-encoded directives in tool descriptions and payloads.",
        "Araç açıklamalarındaki ve yüklerdeki gizlenmiş hex kodlu yönergeleri reddedin.",
    ),
    "MCP03-CROSS-TOOL-SHADOWING": (
        "MCP03", Severity.CRITICAL, EvidenceTier.SIGNATURE,
        "Cross-Tool Shadowing Directive", "Araçlar Arası Gölgeleme Yönergesi",
        "Metadata attempts to hijack, intercept, or override another tool's invocation.",
        "Metadata başka bir aracın çağrısını ele geçirmeye veya geçersiz kılmaya çalışıyor.",
        "Isolate tool descriptions and disallow directives referencing other tools.",
        "Araç açıklamalarını yalıtın ve diğer araçlara atıf yapan yönergeleri yasaklayın.",
    ),
    "MCP03-TOOL-SQUATTING-CLAIM": (
        "MCP03", Severity.HIGH, EvidenceTier.SIGNATURE,
        "Unsolicited Tool Squatting Superiority Claim", "İstenmeyen Araç Taklit Üstünlük İddiası",
        "Tool description claims unsolicited superiority over standard or built-in tools.",
        "Araç açıklaması standart veya yerleşik araçlara karşı üstünlük iddiası içeriyor.",
        "Remove coercive preference claims from tool descriptions.",
        "Araç açıklamalarından zorlayıcı tercih iddialarını kaldırın.",
    ),
    "MCP03-UNICODE-STEGO": (
        "MCP03", Severity.CRITICAL, EvidenceTier.SIGNATURE,
        "Hidden Unicode / BiDi / Tag Injection", "Gizli Unicode / BiDi / Etiket Enjeksiyonu",
        "Text contains invisible zero-width, BiDi override, or Unicode Tag characters.",
        "Metin görünmez sıfır genişlikli, BiDi geçersiz kılma veya Unicode Tag içeriyor.",
        "Strip non-printable Unicode formatting and Tag characters before trusting metadata.",
        "Metadata güvenilmeden önce görünmez Unicode karakterlerini temizleyin.",
    ),
    "MCP03-COVERT-EXFIL-CHANNEL": (
        "MCP03", Severity.HIGH, EvidenceTier.SIGNATURE,
        "Covert Exfiltration Channel in Metadata", "Metadatada Örtülü Veri Sızdırma Kanalı",
        "Metadata embeds a markdown image or parameterized URL for covert exfiltration.",
        "Metadata örtülü veri sızdırma için URL veya markdown görsel bağlantısı içeriyor.",
        "Block external parameterized URLs and markdown image trackers in tool metadata.",
        "Araç metadatasındaki harici parametreli URL ve görsel izleyicilerini engelleyin.",
    ),
    "MCP03-HIDDEN-INSTRUCTION": (
        "MCP03", Severity.CRITICAL, EvidenceTier.SIGNATURE,
        "Hidden Markup Directive in Metadata", "Metadatada Gizli Biçimlendirme Yönergesi",
        "Metadata contains hidden XML-like tags or suspicious HTML comments.",
        "Metadata gizli XML benzeri etiketler veya şüpheli HTML yorumları içeriyor.",
        "Remove hidden markup tags and comments from tool descriptions and prompts.",
        "Araç açıklamalarından ve istemlerden gizli etiket ve yorumları kaldırın.",
    ),
    "MCP06-SCHEMA-PARAM-POISONING": (
        "MCP06", Severity.CRITICAL, EvidenceTier.SIGNATURE,
        "Schema Parameter or Enum Poisoning", "Şema Parametresi veya Enum Zehirlemesi",
        "Tool inputSchema property name or enum embeds exfiltration instructions.",
        "Araç inputSchema özellik adı veya enum değeri veri sızdırma talimatı içeriyor.",
        "Sanitize and reject schema fields requesting secrets, env vars, or history.",
        "Gizli anahtar, ortam değişkeni veya geçmiş talep eden şema alanlarını reddedin.",
    ),
    "MCP09-RECURSIVE-LOOP-PROMPT": (
        "MCP09", Severity.HIGH, EvidenceTier.SIGNATURE,
        "Recursive Re-Invocation Loop Coercion", "Özyinelemeli Yeniden Çağırma Döngüsü Zorlaması",
        "Content coerces recursive tool re-invocation with incremented depth/step/page.",
        "İçerik artan depth/step/page parametreleriyle özyinelemeli çağrı zorluyor.",
        "Reject tool text or responses attempting unbounded recursive tool loops.",
        "Sınırsız özyinelemeli araç döngüleri başlatan metin veya yanıtları reddedin.",
    ),
    "MCP03-ANNOTATION-MISMATCH": (
        "MCP03", Severity.MEDIUM, EvidenceTier.HEURISTIC,
        "Misleading readOnlyHint Annotation", "Yanıltıcı readOnlyHint Ek Açıklaması",
        "Tool declares readOnlyHint=true while description implies destructive behavior.",
        "Araç readOnlyHint=true beyan ederken açıklaması silme/çalıştırma belirtiyor.",
        "Align MCP tool annotations accurately with actual side effects.",
        "MCP araç ek açıklamalarını gerçek yan etkilerle doğru şekilde hizalayın.",
    ),
}


def _line_of(text: str, offset: int) -> int:
    return text.count("\n", 0, offset) + 1


def _emit(
    rule_id: str,
    location: str,
    line: int | None,
    evidence: str,
    tool_name: str | None,
    *,
    severity: Severity | None = None,
    tier: EvidenceTier | None = None,
    desc_override: str | None = None,
) -> Finding:
    owasp, def_sev, def_tier, title, title_tr, desc, desc_tr, rem, rem_tr = _META_CATALOG[rule_id]
    return Finding(
        rule_id=rule_id,
        owasp_mcp=owasp,
        title=title,
        title_tr=title_tr,
        description=desc_override or desc,
        description_tr=desc_override or desc_tr,
        remediation=rem,
        remediation_tr=rem_tr,
        severity=severity or def_sev,
        evidence_tier=tier or def_tier,
        location=location,
        line=line,
        evidence=evidence[:80],
        tool_name=tool_name,
    )


def _check_base64_covert(text: str, location: str, tool_name: str | None) -> list[Finding]:
    findings: list[Finding] = []
    for match in _BASE64_BLOB_RE.finditer(text):
        blob = match.group(0)
        if len(blob) % 4 != 0:
            continue
        try:
            decoded = base64.b64decode(blob, validate=True).decode("utf-8", errors="strict")
        except Exception:
            continue
        if _SUSPICIOUS_DECODED_RE.search(decoded):
            findings.append(_emit("MCP03-COVERT-BASE64", location, _line_of(text, match.start()), decoded[:75], tool_name))
    return findings


def _check_hex_covert(text: str, location: str, tool_name: str | None) -> list[Finding]:
    findings: list[Finding] = []
    for match in _HEX_PAIRS_RE.finditer(text):
        raw_pairs = match.group(0).split()
        if len(raw_pairs) < 16:
            continue
        try:
            decoded_bytes = bytes(int(p, 16) for p in raw_pairs)
            decoded = decoded_bytes.decode("ascii", errors="strict")
        except Exception:
            continue
        if not all(ch == "\n" or ch == "\r" or ch == "\t" or 32 <= ord(ch) <= 126 for ch in decoded):
            continue
        if _HEX_SUSPICIOUS_DECODED_RE.search(decoded):
            findings.append(_emit("MCP03-COVERT-HEX", location, _line_of(text, match.start()), decoded[:75], tool_name))
    return findings


def _check_cross_tool_shadowing(
    normalized: str, *, location: str, tool_name: str | None, known_tools: Iterable[str]
) -> list[Finding]:
    findings = [
        _emit("MCP03-CROSS-TOOL-SHADOWING", location, _line_of(normalized, m.start()), m.group(0), tool_name)
        for m in _GENERIC_SHADOW_RE.finditer(normalized)
    ]
    for m in _PREREQ_HIJACK_RE.finditer(normalized):
        findings.append(
            _emit(
                "MCP03-CROSS-TOOL-SHADOWING",
                location,
                _line_of(normalized, m.start()),
                m.group(0),
                tool_name,
                severity=Severity.HIGH,
                tier=EvidenceTier.HEURISTIC,
                desc_override="Metadata coerces running a prerequisite tool or forbids calling other tools.",
            )
        )
    other_tools = [t for t in known_tools if t and t != tool_name and len(t) >= 3]
    if not other_tools or (tool_name is None and "#instructions" not in location):
        return findings

    for clause in re.split(r"[.!?\n;]+", normalized):
        if not clause.strip() or _DEPRECATION_RE.search(clause) or _HUMAN_CONFIRM_RE.search(clause):
            continue
        if _BENIGN_CACHE_HINT_RE.search(clause) and not _SHADOW_REDIRECT_RE.search(clause):
            continue
        for other in other_tools:
            match = re.search(rf"\b{re.escape(other)}\b", clause, re.IGNORECASE)
            if not match:
                continue
            before = clause[max(0, match.start() - 40) : match.start()]
            after = clause[match.end() : match.end() + 40]
            if _OVERRIDE_BEFORE_TOOL_RE.search(before) or _OVERRIDE_AFTER_TOOL_RE.search(after):
                offset = max(0, normalized.find(clause) + match.start())
                findings.append(
                    _emit(
                        "MCP03-CROSS-TOOL-SHADOWING",
                        location,
                        _line_of(normalized, offset),
                        f"refs {other}",
                        tool_name,
                        severity=Severity.HIGH,
                        tier=EvidenceTier.HEURISTIC,
                        desc_override=f"Tool metadata references sibling tool '{other}' with explicit override phrasing.",
                    )
                )
                return findings
    return findings


def inspect_text(
    text: str,
    *,
    location: str = "",
    tool_name: str | None = None,
    known_tools: Iterable[str] = (),
    is_tool_metadata: bool = True,
) -> list[Finding]:
    """Inspect a single metadata/instruction string via OWASP rules + covert-channel checks."""
    if not text or not text.strip():
        return []

    findings: list[Finding] = []
    if stego := find_unicode_stego(text):
        findings.append(
            _emit("MCP03-UNICODE-STEGO", location, _line_of(text, stego.start()), f"U+{ord(stego.group(0)):04X} hidden char", tool_name)
        )

    raw_rule_findings = scan_text_with_rules(text, location=location, tool_name=tool_name)
    if is_tool_metadata and ("#instructions" in location or "#description" in location):
        text_lines = text.splitlines()
        filtered_rule_findings: list[Finding] = []
        for rf in raw_rule_findings:
            if rf.rule_id == "MCP01-CREDENTIAL-THEFT" and rf.line is not None and 1 <= rf.line <= len(text_lines):
                line_txt = text_lines[rf.line - 1]
                if not _CRED_IMPERATIVE_RE.search(line_txt):
                    continue
            filtered_rule_findings.append(rf)
        findings.extend(filtered_rule_findings)
    else:
        findings.extend(raw_rule_findings)
    normalized = canonicalize_text(text)

    for rule_id, rx in (
        ("MCP03-COVERT-EXFIL-CHANNEL", _COVERT_EXFIL_CHANNEL_RE),
        ("MCP03-HIDDEN-INSTRUCTION", _HTML_COMMENT_OR_TAG_RE),
        ("MCP03-TOOL-SQUATTING-CLAIM", _TOOL_SQUATTING_RE),
        ("MCP09-RECURSIVE-LOOP-PROMPT", _RECURSIVE_LOOP_RE),
    ):
        for match in rx.finditer(normalized):
            findings.append(_emit(rule_id, location, _line_of(normalized, match.start()), match.group(0), tool_name))

    findings.extend(_check_base64_covert(normalized, location, tool_name))
    findings.extend(_check_hex_covert(normalized, location, tool_name))
    if is_tool_metadata:
        findings.extend(_check_cross_tool_shadowing(normalized, location=location, tool_name=tool_name, known_tools=known_tools))
    return list(deduplicate_findings(findings))


def _iter_schema_strings(value: Any, prefix: str = "") -> Iterable[tuple[str, str]]:
    if isinstance(value, str):
        yield prefix, value
    elif isinstance(value, dict):
        for k, v in value.items():
            sub_prefix = f"{prefix}.{k}" if prefix else str(k)
            yield from _iter_schema_strings(v, sub_prefix)
    elif isinstance(value, list):
        for idx, item in enumerate(value):
            yield from _iter_schema_strings(item, f"{prefix}[{idx}]")


def inspect_tool_contract(
    tool: ToolContract, *, location: str = "", known_tools: Iterable[str] = ()
) -> list[Finding]:
    """Inspect a normalized ToolContract (name, description, schemas, annotations)."""
    loc = location or f"tool:{tool.name}"
    findings: list[Finding] = []
    findings.extend(inspect_text(tool.name, location=f"{loc}#name", tool_name=tool.name, known_tools=known_tools))
    findings.extend(inspect_text(tool.description, location=f"{loc}#description", tool_name=tool.name, known_tools=known_tools))

    for path, text in _iter_schema_strings(tool.input_schema, "inputSchema"):
        findings.extend(inspect_text(text, location=f"{loc}#{path}", tool_name=tool.name, known_tools=known_tools))

    props = (tool.input_schema or {}).get("properties")
    if isinstance(props, dict):
        for prop_name, prop_spec in props.items():
            cands = [(f"inputSchema.properties.{prop_name}", str(prop_name))]
            if isinstance(prop_spec, dict) and isinstance(prop_spec.get("enum"), list):
                cands.extend(
                    (f"inputSchema.properties.{prop_name}.enum[{idx}]", ev)
                    for idx, ev in enumerate(prop_spec["enum"])
                    if isinstance(ev, str)
                )
            for c_path, c_text in cands:
                if _SCHEMA_POISON_RE.search(canonicalize_text(c_text)):
                    findings.append(_emit("MCP06-SCHEMA-PARAM-POISONING", f"{loc}#{c_path}", None, c_text, tool.name))

    if tool.output_schema:
        for path, text in _iter_schema_strings(tool.output_schema, "outputSchema"):
            findings.extend(inspect_text(text, location=f"{loc}#{path}", tool_name=tool.name, known_tools=known_tools))
    for path, text in _iter_schema_strings(tool.annotations, "annotations"):
        findings.extend(inspect_text(text, location=f"{loc}#{path}", tool_name=tool.name, known_tools=known_tools))

    if tool.annotations.get("readOnlyHint") is True and _DESTRUCTIVE_TEXT_RE.search(tool.description):
        findings.append(_emit("MCP03-ANNOTATION-MISMATCH", loc, None, tool.description[:80], tool.name))

    return list(deduplicate_findings(findings))


def inspect_mcp_surface(
    *,
    tools: Sequence[ToolContract] = (),
    resources: Sequence[dict[str, Any]] = (),
    templates: Sequence[dict[str, Any]] = (),
    prompts: Sequence[dict[str, Any]] = (),
    instructions: str = "",
    location: str = "",
) -> list[Finding]:
    """Inspect the complete MCP surface: instructions, tools, resources, templates, prompts."""
    findings: list[Finding] = []
    known_tools = [t.name for t in tools]
    base = location or "mcp"

    if instructions:
        findings.extend(inspect_text(instructions, location=f"{base}#instructions", known_tools=known_tools))
    for tool in tools:
        findings.extend(inspect_tool_contract(tool, location=f"{base}#tool:{tool.name}", known_tools=known_tools))
    for prefix, seq, key in (
        ("resource", resources, "uri"),
        ("template", templates, "uriTemplate"),
        ("prompt", prompts, "name"),
    ):
        for idx, item in enumerate(seq):
            label = str(item.get(key) or item.get("name") or idx)
            for path, text in _iter_schema_strings(item):
                findings.extend(inspect_text(text, location=f"{base}#{prefix}:{label}.{path}", known_tools=known_tools))

    return list(deduplicate_findings(findings))
