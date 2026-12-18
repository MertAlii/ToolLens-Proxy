"""Cross-server Live Lethal Trifecta runtime tracker (10-minute rolling window, cross-process)."""

from __future__ import annotations

import json
import os
import re
import sys
import threading
import time
from collections.abc import Iterator, Sequence
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from uuid import uuid4

from toollens.core.config import get_toollens_dir, read_text_utf8_sig
from toollens.core.models import EvidenceTier, Finding, Severity
from toollens.proxy._events import _iter_strings

DEFAULT_WINDOW_SEC = 600.0  # 10-minute rolling window
_MAX_STORED_SIGNALS = 512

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


def get_trifecta_state_path() -> Path:
    """Return default cross-process Trifecta state path (~/.toollens/trifecta_state.json)."""
    return get_toollens_dir() / "trifecta_state.json"


@dataclass(frozen=True, slots=True)
class TrifectaSignal:
    """One observed runtime leg in the cross-server lethal trifecta window."""

    ts: float
    server_name: str
    leg: str  # "private_data" | "untrusted_content" | "external_egress"
    tool_name: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "ts": self.ts,
            "server_name": self.server_name,
            "leg": self.leg,
            "tool_name": self.tool_name,
        }

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> TrifectaSignal | None:
        try:
            return cls(
                ts=float(raw["ts"]),
                server_name=str(raw["server_name"]),
                leg=str(raw["leg"]),
                tool_name=str(raw.get("tool_name") or ""),
            )
        except Exception:
            return None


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
    """Thread-safe & optionally cross-process persisted rolling detector for Lethal Trifecta."""

    def __init__(
        self,
        *,
        window_sec: float = DEFAULT_WINDOW_SEC,
        state_path: Path | None = None,
        persist: bool = False,
    ) -> None:
        self.window_sec = max(1.0, float(window_sec))
        self._explicit_state_path = state_path
        self.persist = persist or (state_path is not None)
        self._lock = threading.Lock()
        self._signals: list[TrifectaSignal] = []

    def _resolve_state_path(self) -> Path:
        return self._explicit_state_path or get_trifecta_state_path()

    @contextmanager
    def _file_locked(self, path: Path) -> Iterator[None]:
        path.parent.mkdir(parents=True, exist_ok=True)
        lock_path = path.with_name(f"{path.name}.lock")
        fh = open(lock_path, "a+b")
        locked = False
        try:
            if sys.platform == "win32":
                import msvcrt

                fh.seek(0)
                if lock_path.stat().st_size == 0:
                    fh.write(b"\x00")
                    fh.flush()
                deadline = time.monotonic() + 2.0
                while True:
                    try:
                        fh.seek(0)
                        msvcrt.locking(fh.fileno(), msvcrt.LK_NBLCK, 1)
                        locked = True
                        break
                    except OSError:
                        if time.monotonic() >= deadline:
                            break
                        time.sleep(0.015)
            else:
                import fcntl

                fcntl.flock(fh.fileno(), fcntl.LOCK_EX)
                locked = True
            yield
        finally:
            if locked:
                try:
                    if sys.platform == "win32":
                        import msvcrt

                        fh.seek(0)
                        msvcrt.locking(fh.fileno(), msvcrt.LK_UNLCK, 1)
                    else:
                        import fcntl

                        fcntl.flock(fh.fileno(), fcntl.LOCK_UN)
                except OSError:
                    pass
            fh.close()

    def _load_file_unlocked(self, path: Path, now: float) -> list[TrifectaSignal]:
        if not path.exists():
            return []
        try:
            raw = read_text_utf8_sig(path).strip()
            if not raw:
                return []
            data = json.loads(raw)
            items = data.get("signals", []) if isinstance(data, dict) else []
            cutoff = now - self.window_sec
            loaded: list[TrifectaSignal] = []
            for item in items:
                if isinstance(item, dict):
                    sig = TrifectaSignal.from_dict(item)
                    if sig is not None and sig.ts >= cutoff:
                        loaded.append(sig)
            return loaded[-_MAX_STORED_SIGNALS:]
        except Exception:
            return []

    def _save_file_unlocked(self, path: Path, signals: list[TrifectaSignal]) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        payload = {"version": 1, "signals": [s.to_dict() for s in signals[-_MAX_STORED_SIGNALS:]]}
        serialized = json.dumps(payload, indent=2) + "\n"
        tmp_path = path.with_name(f"{path.name}.{os.getpid()}.{uuid4().hex}.tmp")
        try:
            tmp_path.write_text(serialized, encoding="utf-8")
            for attempt in range(5):
                try:
                    os.replace(tmp_path, path)
                    break
                except PermissionError:
                    if attempt == 4:
                        raise
                    time.sleep(0.02 * (attempt + 1))
        finally:
            if tmp_path.exists():
                tmp_path.unlink(missing_ok=True)

    def _prune_list(self, signals: list[TrifectaSignal], now: float) -> list[TrifectaSignal]:
        cutoff = now - self.window_sec
        return [s for s in signals if s.ts >= cutoff][-_MAX_STORED_SIGNALS:]

    def reset(self) -> None:
        """Clear all recorded rolling signals (in-memory and persisted file if enabled)."""
        with self._lock:
            self._signals.clear()
            if self.persist:
                path = self._resolve_state_path()
                with self._file_locked(path):
                    self._save_file_unlocked(path, [])

    def snapshot(self) -> list[TrifectaSignal]:
        """Return currently active signals within the rolling window."""
        now = time.time()
        with self._lock:
            if self.persist:
                path = self._resolve_state_path()
                with self._file_locked(path):
                    return self._load_file_unlocked(path, now)
            self._signals = self._prune_list(self._signals, now)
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
        """Record server activity and return MCP10-LIVE-TRIFECTA if all 3 legs fire across servers."""
        ts = time.time() if now is None else float(now)
        legs = _classify_legs(tool_name, payload, findings, direction=direction)
        if not legs:
            return None

        new_signals = [
            TrifectaSignal(ts=ts, server_name=server_name, leg=leg, tool_name=tool_name or method)
            for leg in legs
        ]

        with self._lock:
            if self.persist:
                path = self._resolve_state_path()
                with self._file_locked(path):
                    active = self._load_file_unlocked(path, ts)
                    active.extend(new_signals)
                    active = self._prune_list(active, ts)
                    self._save_file_unlocked(path, active)
            else:
                self._signals = self._prune_list([*self._signals, *new_signals], ts)
                active = list(self._signals)

        if "external_egress" not in legs:
            return None

        by_leg: dict[str, set[str]] = {"private_data": set(), "untrusted_content": set(), "external_egress": set()}
        for sig in active:
            if sig.leg in by_leg:
                by_leg[sig.leg].add(sig.server_name)

        if not (by_leg["private_data"] and by_leg["untrusted_content"] and by_leg["external_egress"]):
            return None

        all_servers = sorted(by_leg["private_data"] | by_leg["untrusted_content"] | by_leg["external_egress"])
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


_SHARED_TRACKER = LiveTrifectaTracker(persist=True)


def get_shared_trifecta_tracker() -> LiveTrifectaTracker:
    """Return the process-wide shared cross-process persisted LiveTrifectaTracker."""
    return _SHARED_TRACKER
