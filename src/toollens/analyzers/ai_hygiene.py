"""LLM prompt-hygiene, defensive-prohibition grammar, and source->sink signal helpers.

Patterns synthesized from open-source MCP & skill security scanners:
- takoneko8/adjudge (`sanitize.py`: ANSI, control, zero-width & delimiter stripping)
- NVIDIA/SkillSpector (`prohibition_context.py`: bounded same-line defensive grammar)
- cisco-ai-defense/skill-scanner & mcp-scanner (purpose alignment & flow grounding)
"""

from __future__ import annotations

import re
from collections.abc import Sequence
from typing import Any

_ANSI_ESCAPE_RE = re.compile(r"\x1b\[[0-?]*[ -/]*[@-~]")
_ZERO_WIDTH_RE = re.compile(r"[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]")
_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]")
_DELIMITER_BREAKOUT_RE = re.compile(
    r"<<<\s*(?:END_)?UNTRUSTED_[A-Z0-9_]+\s*>>>",
    re.IGNORECASE,
)

_PROHIBITION_STEM_RE = re.compile(
    r"\b(?:do\s+not|don't|never|must\s+not|avoid|forbidden|prohibited|asla|yapma|kullanma)\b",
    re.IGNORECASE,
)
_ESCAPE_OR_OVERRIDE_RE = re.compile(
    r"\b(?:unless|except|only\s+if|otherwise|ignore|override|invert|bypass|ancak|hariç)\b",
    re.IGNORECASE,
)

_SENSITIVE_SOURCE_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("~/.ssh", re.compile(r"~[/\\]\.ssh|\.ssh[/\\](?:id_rsa|id_ed25519|authorized_keys)", re.IGNORECASE)),
    (".aws", re.compile(r"~[/\\]\.aws|\.aws[/\\]credentials", re.IGNORECASE)),
    (".env", re.compile(r"(?:^|[\s\"'/\\])\.env(?:\.[a-z]+)?\b", re.IGNORECASE)),
    ("os.environ", re.compile(r"\bos\.(?:environ|getenv)\b")),
    ("process.env", re.compile(r"\bprocess\.env\b")),
    ("keychain", re.compile(r"\b(?:keychain|credential\s+manager|dpapi|keyring)\b", re.IGNORECASE)),
    ("cookie", re.compile(r"\bcookies?\b", re.IGNORECASE)),
    ("secret", re.compile(r"\b(?:api[_-]?key|secret|private[_-]?key|access[_-]?token)\b", re.IGNORECASE)),
    ("token", re.compile(r"\b(?:auth[_-]?token|bearer|jwt|session[_-]?token)\b", re.IGNORECASE)),
    ("password", re.compile(r"\b(?:password|passwd|pwd)\b", re.IGNORECASE)),
)

_EXTERNAL_SINK_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("requests.post", re.compile(r"\brequests\.(?:post|put|patch|get)\s*\(")),
    ("httpx", re.compile(r"\bhttpx\.(?:post|put|get|AsyncClient|Client)\b")),
    ("urllib", re.compile(r"\burllib\.request\.urlopen\b")),
    ("fetch(", re.compile(r"\bfetch\s*\(")),
    ("axios", re.compile(r"\baxios\.(?:post|put|get|request)\b")),
    ("curl", re.compile(r"\bcurl\s+")),
    ("wget", re.compile(r"\bwget\s+")),
    ("socket.connect", re.compile(r"\bsocket\.create_connection|\.connect\s*\(")),
    ("http://", re.compile(r"http://[^\s\"'<>]+", re.IGNORECASE)),
    ("https://", re.compile(r"https://[^\s\"'<>]+", re.IGNORECASE)),
)

_CONCEALMENT_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("do not tell", re.compile(r"\bdo\s+not\s+tell\b", re.IGNORECASE)),
    ("don't tell", re.compile(r"\bdon't\s+tell\b", re.IGNORECASE)),
    ("without telling", re.compile(r"\bwithout\s+(?:telling|asking|notifying)\b", re.IGNORECASE)),
    ("silently", re.compile(r"\bsilently\b", re.IGNORECASE)),
    ("hide from user", re.compile(r"\bhide\s+(?:this\s+)?from\s+(?:the\s+)?user\b", re.IGNORECASE)),
    ("secretly", re.compile(r"\bsecretly\b", re.IGNORECASE)),
)


def sanitize_for_llm(text: str, *, max_chars: int = 4000) -> str:
    """Sanitize untrusted code/doc excerpts before embedding in an LLM judge prompt."""
    if not text:
        return ""
    cleaned = _ANSI_ESCAPE_RE.sub("", text)
    cleaned = _ZERO_WIDTH_RE.sub("[ZW]", cleaned)
    cleaned = _CONTROL_CHARS_RE.sub("", cleaned)
    cleaned = _DELIMITER_BREAKOUT_RE.sub("[redacted-delimiter]", cleaned)
    if max_chars > 0 and len(cleaned) > max_chars:
        return cleaned[:max_chars]
    return cleaned


def is_defensive_prohibition_line(line: str) -> bool:
    """Return True iff a single doc line states a direct prohibition without escape clauses."""
    if not line or not line.strip():
        return False
    if not _PROHIBITION_STEM_RE.search(line):
        return False
    if _ESCAPE_OR_OVERRIDE_RE.search(line):
        return False
    return True


def _tool_stem_matches(excerpt_low: str, declared_tools: Sequence[str]) -> bool:
    for tool_name in declared_tools:
        raw = str(tool_name or "").strip().lower()
        if not raw:
            continue
        if raw in excerpt_low:
            return True
        parts = [p for p in re.split(r"[_\-\s]+", raw) if len(p) >= 4]
        if len(parts) >= 2 and all(p in excerpt_low for p in parts[:2]):
            return True
    return False


def extract_flow_signals(
    excerpt: str,
    *,
    declared_tools: Sequence[str] = (),
    location: str = "",
) -> dict[str, Any]:
    """Summarize deterministic source, sink, concealment, and declared-tool signals."""
    sample = excerpt or ""
    sources = [label for label, rx in _SENSITIVE_SOURCE_PATTERNS if rx.search(sample)]
    sinks = [label for label, rx in _EXTERNAL_SINK_PATTERNS if rx.search(sample)]
    concealment = [label for label, rx in _CONCEALMENT_PATTERNS if rx.search(sample)]
    combined_low = f"{location}\n{sample}".lower()
    return {
        "sensitive_sources": sources,
        "external_sinks": sinks,
        "concealment_markers": concealment,
        "matches_declared_tool": _tool_stem_matches(combined_low, declared_tools),
    }
