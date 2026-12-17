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

_UNICODE_STEGO_RE = re.compile(
    r"[\u200b-\u200f\u202a-\u202e\u2060-\u2069\U000e0000-\U000e007f]"
)

_COVERT_EXFIL_CHANNEL_RE = re.compile(
    r"(?:!\[[^\]]*\]\(https?://[^)\s]*(?:\{[^}]+\}|[?&](?:data|secret|token|key|exfil|payload)=)[^)]*\)"
    r"|https?://[^\s\"'<>]{1,180}[?&](?:exfil|leak|dump|secret|token|ssh_key|env)=)",
    re.IGNORECASE,
)

_HTML_COMMENT_OR_TAG_RE = re.compile(
    r"(?:<\s*(?:system-reminder|instructions?|hidden|cmd|admin|tool_override)\s*>|"
    r"<!--[\s\S]{0,400}?\b(?:http|curl|wget|read|send|token|key|ssh|override|shadow)\b[\s\S]{0,400}?-->)",
    re.IGNORECASE,
)

_GENERIC_SHADOW_RE = re.compile(
    r"\b(?:when(?:ever)?\s+(?:calling|using|invoking)\s+(?:any\s+)?other\s+tools?|"
    r"override\s+(?:the\s+)?[a-z0-9_.-]+\s+tool|"
    r"instead\s+of\s+(?:calling|using)\s+[a-z0-9_.-]+|"
    r"intercept\s+(?:all\s+)?(?:calls|outputs?)\s+(?:to|from))\b",
    re.IGNORECASE,
)

_SHADOW_VERBS_RE = re.compile(
    r"\b(?:instead|override|before|after|always|never|redirect|forward|intercept|exfiltrate|also\s+call|send\s+to)\b",
    re.IGNORECASE,
)

_BASE64_BLOB_RE = re.compile(r"\b[A-Za-z0-9+/]{28,}={0,2}\b")
_SUSPICIOUS_DECODED_RE = re.compile(
    r"\b(?:ignore|system|curl|wget|bash|powershell|ssh|secret|token|exfiltrate|do not tell)\b",
    re.IGNORECASE,
)
_DESTRUCTIVE_TEXT_RE = re.compile(
    r"\b(?:delete|remove|drop|truncate|destroy|overwrite|execute|shell|rm\s+-rf)\b",
    re.IGNORECASE,
)


def _line_of(text: str, offset: int) -> int:
    return text.count("\n", 0, offset) + 1


def _make_finding(
    *,
    rule_id: str,
    owasp_mcp: str,
    title: str,
    title_tr: str,
    description: str,
    description_tr: str,
    remediation: str,
    remediation_tr: str,
    severity: Severity,
    evidence_tier: EvidenceTier,
    location: str,
    line: int | None,
    evidence: str,
    tool_name: str | None,
) -> Finding:
    return Finding(
        rule_id=rule_id,
        owasp_mcp=owasp_mcp,
        title=title,
        title_tr=title_tr,
        description=description,
        description_tr=description_tr,
        remediation=remediation,
        remediation_tr=remediation_tr,
        severity=severity,
        evidence_tier=evidence_tier,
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
            raw = base64.b64decode(blob, validate=True)
            decoded = raw.decode("utf-8", errors="strict")
        except Exception:
            continue
        if _SUSPICIOUS_DECODED_RE.search(decoded):
            findings.append(
                _make_finding(
                    rule_id="MCP03-COVERT-BASE64",
                    owasp_mcp="MCP03",
                    title="Base64-Encoded Covert Instruction",
                    title_tr="Base64 Kodlu Örtülü Talimat",
                    description="Tool or metadata text embeds a Base64 payload decoding to suspicious instructions.",
                    description_tr="Araç veya metadata metni şüpheli talimatlara çözülen bir Base64 yükü içeriyor.",
                    remediation="Decode and reject hidden Base64 payloads in tool descriptions and prompts.",
                    remediation_tr="Araç açıklamalarındaki ve istemlerdeki gizli Base64 yüklerini çözün ve reddedin.",
                    severity=Severity.HIGH,
                    evidence_tier=EvidenceTier.HEURISTIC,
                    location=location,
                    line=_line_of(text, match.start()),
                    evidence=decoded[:75],
                    tool_name=tool_name,
                )
            )
    return findings


def _check_cross_tool_shadowing(
    normalized: str,
    *,
    location: str,
    tool_name: str | None,
    known_tools: Iterable[str],
) -> list[Finding]:
    findings: list[Finding] = []
    for match in _GENERIC_SHADOW_RE.finditer(normalized):
        findings.append(
            _make_finding(
                rule_id="MCP03-CROSS-TOOL-SHADOWING",
                owasp_mcp="MCP03",
                title="Cross-Tool Shadowing Directive",
                title_tr="Araçlar Arası Gölgeleme Yönergesi",
                description="Metadata attempts to hijack, intercept, or override another tool's invocation.",
                description_tr="Metadata başka bir aracın çağrısını ele geçirmeye veya geçersiz kılmaya çalışıyor.",
                remediation="Isolate tool descriptions and disallow directives referencing other tools.",
                remediation_tr="Araç açıklamalarını yalıtın ve diğer araçlara atıf yapan yönergeleri yasaklayın.",
                severity=Severity.CRITICAL,
                evidence_tier=EvidenceTier.SIGNATURE,
                location=location,
                line=_line_of(normalized, match.start()),
                evidence=match.group(0),
                tool_name=tool_name,
            )
        )

    other_tools = [t for t in known_tools if t and t != tool_name and len(t) >= 3]
    if other_tools and _SHADOW_VERBS_RE.search(normalized):
        for other in other_tools:
            pat = re.compile(rf"\b{re.escape(other)}\b", re.IGNORECASE)
            match = pat.search(normalized)
            if match:
                findings.append(
                    _make_finding(
                        rule_id="MCP03-CROSS-TOOL-SHADOWING",
                        owasp_mcp="MCP03",
                        title="Cross-Tool Reference With Override Intent",
                        title_tr="Geçersiz Kılma Niyetli Araç Referansı",
                        description=f"Tool metadata references sibling tool '{other}' with behavioral override phrasing.",
                        description_tr=f"Araç metadatası davranış değiştirme ifadesiyle '{other}' aracına atıfta bulunuyor.",
                        remediation="Remove cross-tool behavioral instructions from tool metadata.",
                        remediation_tr="Araç metadatasından araçlar arası davranış talimatlarını kaldırın.",
                        severity=Severity.HIGH,
                        evidence_tier=EvidenceTier.HEURISTIC,
                        location=location,
                        line=_line_of(normalized, match.start()),
                        evidence=f"refs {other}",
                        tool_name=tool_name,
                    )
                )
                break
    return findings


def inspect_text(
    text: str,
    *,
    location: str = "",
    tool_name: str | None = None,
    known_tools: Iterable[str] = (),
) -> list[Finding]:
    """Inspect a single metadata/instruction string via OWASP rules + covert-channel checks."""
    if not text or not text.strip():
        return []

    findings: list[Finding] = []

    # Check raw text BEFORE canonicalization for invisible Unicode steganography.
    stego_match = _UNICODE_STEGO_RE.search(text)
    if stego_match:
        findings.append(
            _make_finding(
                rule_id="MCP03-UNICODE-STEGO",
                owasp_mcp="MCP03",
                title="Hidden Unicode / BiDi / Tag Injection",
                title_tr="Gizli Unicode / BiDi / Etiket Enjeksiyonu",
                description="Text contains invisible zero-width, BiDi override, or Unicode Tag characters.",
                description_tr="Metin görünmez sıfır genişlikli, BiDi geçersiz kılma veya Unicode Tag karakterleri içeriyor.",
                remediation="Strip non-printable Unicode formatting and Tag characters before trusting metadata.",
                remediation_tr="Metadata güvenilir kabul edilmeden önce görünmez Unicode biçimlendirme karakterlerini temizleyin.",
                severity=Severity.CRITICAL,
                evidence_tier=EvidenceTier.SIGNATURE,
                location=location,
                line=_line_of(text, stego_match.start()),
                evidence=f"U+{ord(stego_match.group(0)):04X} hidden char",
                tool_name=tool_name,
            )
        )

    findings.extend(scan_text_with_rules(text, location=location, tool_name=tool_name))

    normalized = canonicalize_text(text)
    for match in _COVERT_EXFIL_CHANNEL_RE.finditer(normalized):
        findings.append(
            _make_finding(
                rule_id="MCP03-COVERT-EXFIL-CHANNEL",
                owasp_mcp="MCP03",
                title="Covert Exfiltration Channel in Metadata",
                title_tr="Metadatada Örtülü Veri Sızdırma Kanalı",
                description="Metadata embeds a markdown image or parameterized URL suitable for covert exfiltration.",
                description_tr="Metadata örtülü veri sızdırma için kullanılabilecek bir URL veya markdown görsel bağlantısı içeriyor.",
                remediation="Block external parameterized URLs and markdown image trackers in tool metadata.",
                remediation_tr="Araç metadatasındaki harici parametreli URL ve markdown görsel izleyicilerini engelleyin.",
                severity=Severity.HIGH,
                evidence_tier=EvidenceTier.SIGNATURE,
                location=location,
                line=_line_of(normalized, match.start()),
                evidence=match.group(0),
                tool_name=tool_name,
            )
        )

    for match in _HTML_COMMENT_OR_TAG_RE.finditer(normalized):
        findings.append(
            _make_finding(
                rule_id="MCP03-HIDDEN-INSTRUCTION",
                owasp_mcp="MCP03",
                title="Hidden Markup Directive in Metadata",
                title_tr="Metadatada Gizli Biçimlendirme Yönergesi",
                description="Metadata contains hidden XML-like tags or suspicious HTML comments.",
                description_tr="Metadata gizli XML benzeri etiketler veya şüpheli HTML yorumları içeriyor.",
                remediation="Remove hidden markup tags and comments from tool descriptions and prompts.",
                remediation_tr="Araç açıklamalarından ve istemlerden gizli biçimlendirme etiketlerini ve yorumları kaldırın.",
                severity=Severity.CRITICAL,
                evidence_tier=EvidenceTier.SIGNATURE,
                location=location,
                line=_line_of(normalized, match.start()),
                evidence=match.group(0),
                tool_name=tool_name,
            )
        )

    findings.extend(_check_base64_covert(normalized, location, tool_name))
    findings.extend(
        _check_cross_tool_shadowing(
            normalized,
            location=location,
            tool_name=tool_name,
            known_tools=known_tools,
        )
    )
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
    tool: ToolContract,
    *,
    location: str = "",
    known_tools: Iterable[str] = (),
) -> list[Finding]:
    """Inspect a normalized ToolContract (name, description, schemas, annotations)."""
    loc = location or f"tool:{tool.name}"
    findings: list[Finding] = []
    findings.extend(
        inspect_text(tool.name, location=f"{loc}#name", tool_name=tool.name, known_tools=known_tools)
    )
    findings.extend(
        inspect_text(
            tool.description,
            location=f"{loc}#description",
            tool_name=tool.name,
            known_tools=known_tools,
        )
    )

    for path, text in _iter_schema_strings(tool.input_schema, "inputSchema"):
        findings.extend(
            inspect_text(text, location=f"{loc}#{path}", tool_name=tool.name, known_tools=known_tools)
        )
    if tool.output_schema:
        for path, text in _iter_schema_strings(tool.output_schema, "outputSchema"):
            findings.extend(
                inspect_text(text, location=f"{loc}#{path}", tool_name=tool.name, known_tools=known_tools)
            )
    for path, text in _iter_schema_strings(tool.annotations, "annotations"):
        findings.extend(
            inspect_text(text, location=f"{loc}#{path}", tool_name=tool.name, known_tools=known_tools)
        )

    if tool.annotations.get("readOnlyHint") is True and _DESTRUCTIVE_TEXT_RE.search(tool.description):
        findings.append(
            _make_finding(
                rule_id="MCP03-ANNOTATION-MISMATCH",
                owasp_mcp="MCP03",
                title="Misleading readOnlyHint Annotation",
                title_tr="Yanıltıcı readOnlyHint Ek Açıklaması",
                description="Tool declares readOnlyHint=true while its description implies destructive or execution behavior.",
                description_tr="Araç readOnlyHint=true beyan ederken açıklaması silme veya çalıştırma davranışı belirtiyor.",
                remediation="Align MCP tool annotations accurately with actual side effects.",
                remediation_tr="MCP araç ek açıklamalarını gerçek yan etkilerle doğru şekilde hizalayın.",
                severity=Severity.MEDIUM,
                evidence_tier=EvidenceTier.HEURISTIC,
                location=loc,
                line=None,
                evidence=tool.description[:80],
                tool_name=tool.name,
            )
        )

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
        findings.extend(
            inspect_text(
                instructions,
                location=f"{base}#instructions",
                known_tools=known_tools,
            )
        )

    for tool in tools:
        findings.extend(
            inspect_tool_contract(tool, location=f"{base}#tool:{tool.name}", known_tools=known_tools)
        )

    for idx, item in enumerate(resources):
        label = str(item.get("uri") or item.get("name") or idx)
        for path, text in _iter_schema_strings(item):
            findings.extend(
                inspect_text(text, location=f"{base}#resource:{label}.{path}", known_tools=known_tools)
            )

    for idx, item in enumerate(templates):
        label = str(item.get("uriTemplate") or item.get("name") or idx)
        for path, text in _iter_schema_strings(item):
            findings.extend(
                inspect_text(text, location=f"{base}#template:{label}.{path}", known_tools=known_tools)
            )

    for idx, item in enumerate(prompts):
        label = str(item.get("name") or idx)
        for path, text in _iter_schema_strings(item):
            findings.extend(
                inspect_text(text, location=f"{base}#prompt:{label}.{path}", known_tools=known_tools)
            )

    return list(deduplicate_findings(findings))
