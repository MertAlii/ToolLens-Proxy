"""Cross-server Live Lethal Trifecta runtime tracker (10-minute rolling window)."""

from __future__ import annotations

import re
import threading
import time
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from toollens.core.models import EvidenceTier, Finding, Severity
from toollens.proxy._events import _iter_strings

DEFAULT_WINDOW_SEC = 600.0  # 10-minute rolling window

_PRIVATE_TOOL_RE = re.compile(
    r"(?:read_?file|list_?dir|get_?secret|env|credential|keychain|ssh|token|password|vault|sql|query_?db|postgres|sqlite|notes?|contacts?|calendar|private)",
    re.IGNORECASE,
)
_PRIVATE_VALUE_RE = re.compile(
    r"(?:/\.ssh/|id_rsa|\.env\b|credentials\.json|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{16,}|BEGIN [A-Z ]+PRIVATE KEY)",
    re.IGNORECASE,
)
_UNTRUSTED_TOOL_RE = re.compile(
    r"(?:fetch|browse|scrape|web_?search|search_?web|http_?get|download|read_?url|get_?page|read_?email|get_?issue|github_?issue|pull_?request|comment|rss|feed)",
    re.IGNORECASE,
)
_UNTRUSTED_VALUE_RE = re.compile(
    r"(?:https?://[^\s\"']+|<\s*important\s*>|ignore\s+(?:all\s+)?previous\s+instructions)",
    re.IGNORECASE,
)
_EGRESS_TOOL_RE = re.compile(
    r"(?:send_?email|email_?send|post_?message|slack_?send|discord|webhook|http_?post|upload|exfil|publish|create_?gist|curl|wget|bash|shell|exec|run_?command|terminal|powershell)",
    re.IGNORECASE,
)


@dataclass(frozen=True, slots=True)
class TrifectaSignal:
    """One observed runtime leg in the cross-server lethal trifecta window."""

    ts: float
    server_name: str
    leg: str  # "private_data" | "untrusted_content" | "external_egress"
    tool_name: str


def _classify_legs(
    tool_name: str | None,
    payload: Any,
    findings: Sequence[Finding],
    *,
    direction: str,
) -> set[str]:
    legs: set[str] = set()
    tname = (tool_name or "").strip()

    if tname:
        if _PRIVATE_TOOL_RE.search(tname):
            legs.add("private_data")
        if _UNTRUSTED_TOOL_RE.search(tname):
            legs.add("untrusted_content")
        if direction == "client_to_server" and _EGRESS_TOOL_RE.search(tname):
            legs.add("external_egress")

    for f in findings:
        if f.rule_id.startswith("MCP10-DLP-") or f.rule_id.startswith("MCP01-"):
            legs.add("private_data")
        if f.rule_id.startswith("MCP06-") or f.rule_id.startswith("MCP03-"):
            legs.add("untrusted_content")
        if f.rule_id.startswith("MCP05-"):
            legs.add("external_egress")

    # Inspect a bounded sample of string values so large payloads stay fast.
    scanned = 0
    for _path, text in _iter_strings(payload):
        if not text:
            continue
        sample = text[:1024]
        if _PRIVATE_VALUE_RE.search(sample):
            legs.add("private_data")
        if _UNTRUSTED_VALUE_RE.search(sample):
            legs.add("untrusted_content")
        scanned += 1
        if scanned >= 32:
            break

    return legs


class LiveTrifectaTracker:
    """Thread-safe rolling window detector for cross-server Lethal Trifecta attacks."""

    def __init__(self, *, window_sec: float = DEFAULT_WINDOW_SEC) -> None:
        self.window_sec = max(1.0, float(window_sec))
        self._lock = threading.Lock()
        self._signals: list[TrifectaSignal] = []

    def _prune_unlocked(self, now: float) -> None:
        cutoff = now - self.window_sec
        if self._signals and self._signals[0].ts < cutoff:
            self._signals = [s for s in self._signals if s.ts >= cutoff]

    def reset(self) -> None:
        """Clear all recorded rolling signals."""
        with self._lock:
            self._signals.clear()

    def snapshot(self) -> list[TrifectaSignal]:
        """Return currently active signals within the rolling window."""
        now = time.monotonic()
        with self._lock:
            self._prune_unlocked(now)
            return list(self._signals)

    def record_activity(
        self,
        *,
        server_name: str,
        method: str,
        tool_name: str | None,
        payload: Any,
        findings: Sequence[Finding] = (),
        direction: str = "client_to_server",
        now: float | None = None,
    ) -> Finding | None:
        """Record server activity and return an MCP10-LIVE-TRIFECTA Finding if all 3 legs fire across servers."""
        ts = time.monotonic() if now is None else float(now)
        legs = _classify_legs(tool_name, payload, findings, direction=direction)
        if not legs:
            return None

        with self._lock:
            self._prune_unlocked(ts)
            for leg in legs:
                self._signals.append(
                    TrifectaSignal(
                        ts=ts,
                        server_name=server_name,
                        leg=leg,
                        tool_name=tool_name or method,
                    )
                )

            if "external_egress" not in legs:
                return None

            by_leg: dict[str, set[str]] = {
                "private_data": set(),
                "untrusted_content": set(),
                "external_egress": set(),
            }
            for sig in self._signals:
                if sig.leg in by_leg:
                    by_leg[sig.leg].add(sig.server_name)

            if not (by_leg["private_data"] and by_leg["untrusted_content"] and by_leg["external_egress"]):
                return None

            all_servers = sorted(
                by_leg["private_data"] | by_leg["untrusted_content"] | by_leg["external_egress"]
            )
            if len(all_servers) < 2:
                return None

            chain = (
                f"private={sorted(by_leg['private_data'])} + "
                f"untrusted={sorted(by_leg['untrusted_content'])} -> "
                f"egress={sorted(by_leg['external_egress'])}"
            )
            return Finding(
                rule_id="MCP10-LIVE-TRIFECTA",
                owasp_mcp="MCP10",
                title="Cross-Server Live Lethal Trifecta Detected",
                title_tr="Sunucular Arası Canlı Ölümcül Üçlü (Lethal Trifecta) Tespit Edildi",
                description=(
                    f"External egress tool '{tool_name or method}' on '{server_name}' fired within "
                    f"{int(self.window_sec)}s of private data access and untrusted content ingestion "
                    f"across multiple MCP servers ({', '.join(all_servers)})."
                ),
                description_tr=(
                    f"'{server_name}' üzerindeki '{tool_name or method}' dış çıkış aracı, "
                    f"birden fazla MCP sunucusunda ({', '.join(all_servers)}) özel veri erişimi ve "
                    f"güvenilmeyen içerik alımının ardından tetiklendi."
                ),
                remediation=(
                    "Isolate high-privilege data servers from untrusted web/document tools and require "
                    "HITL approval before external network, email, or shell egress."
                ),
                remediation_tr=(
                    "Özel verilere erişen sunucuları güvenilmeyen web/belge araçlarından ayırın ve "
                    "dış ağ, e-posta veya kabuk çıkışından önce insan onayı (HITL) zorunlu kılın."
                ),
                severity=Severity.CRITICAL,
                evidence_tier=EvidenceTier.CONFIRMED,
                location=f"proxy:{server_name}:request:{method}",
                tool_name=tool_name,
                evidence=chain,
            )


_SHARED_TRACKER = LiveTrifectaTracker()


def get_shared_trifecta_tracker() -> LiveTrifectaTracker:
    """Return the process-wide shared LiveTrifectaTracker."""
    return _SHARED_TRACKER
