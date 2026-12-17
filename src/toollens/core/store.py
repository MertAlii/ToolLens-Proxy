"""SQLite WAL persistence for scan history, delta lookup, and proxy events."""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass
from pathlib import Path

from toollens.core.config import get_db_path
from toollens.core.models import Finding, ProxyEvent, ScanReport
from toollens.core.scoring import finding_dedup_key

_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS scans (
    scan_id TEXT PRIMARY KEY,
    target TEXT NOT NULL,
    target_type TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    score REAL,
    verdict TEXT NOT NULL,
    files_scanned INTEGER NOT NULL,
    tools_inspected INTEGER NOT NULL,
    contract_hash TEXT NOT NULL,
    report_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_scans_target_ts
    ON scans(target, timestamp DESC);

CREATE TABLE IF NOT EXISTS proxy_events (
    event_id TEXT PRIMARY KEY,
    timestamp TEXT NOT NULL,
    server_name TEXT NOT NULL,
    method TEXT NOT NULL,
    tool_name TEXT,
    action TEXT NOT NULL,
    policy TEXT NOT NULL,
    reason TEXT NOT NULL,
    risk_score REAL,
    contract_hash TEXT NOT NULL,
    event_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_proxy_events_ts
    ON proxy_events(timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_proxy_events_server_ts
    ON proxy_events(server_name, timestamp DESC);
"""


@dataclass(frozen=True, slots=True)
class ScanDelta:
    """Comparison between the current scan and the previous scan of a target."""

    target: str
    previous_scan_id: str
    current_scan_id: str
    previous_score: float | None
    current_score: float | None
    score_delta: float | None
    contract_changed: bool
    new_findings: list[Finding]
    resolved_findings: list[Finding]
    unchanged_count: int


class ToolLensStore:
    """SQLite WAL-backed local store for scans and runtime proxy events."""

    def __init__(self, db_path: Path | None = None) -> None:
        self.db_path = db_path or get_db_path()
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(str(self.db_path), timeout=10.0)
        self._conn.row_factory = sqlite3.Row
        self._configure_pragmas()
        self._conn.executescript(_SCHEMA_SQL)
        self._conn.commit()

    def _configure_pragmas(self) -> None:
        self._conn.execute("PRAGMA journal_mode=WAL;")
        self._conn.execute("PRAGMA synchronous=NORMAL;")
        self._conn.execute("PRAGMA foreign_keys=ON;")

    def journal_mode(self) -> str:
        """Return active SQLite journal_mode (expected: 'wal')."""
        row = self._conn.execute("PRAGMA journal_mode;").fetchone()
        return str(row[0]).lower() if row else ""

    def close(self) -> None:
        """Close the underlying SQLite connection."""
        self._conn.close()

    def __enter__(self) -> ToolLensStore:
        return self

    def __exit__(self, exc_type: object, exc: object, tb: object) -> None:
        self.close()

    def save_scan(self, report: ScanReport) -> None:
        """Insert or replace a ScanReport in scan history."""
        self._conn.execute(
            """
            INSERT OR REPLACE INTO scans (
                scan_id, target, target_type, timestamp, score, verdict,
                files_scanned, tools_inspected, contract_hash, report_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                report.scan_id,
                report.target,
                report.target_type,
                report.timestamp.isoformat(),
                report.score,
                report.verdict.value,
                report.files_scanned,
                report.tools_inspected,
                report.contract_hash,
                report.model_dump_json(),
            ),
        )
        self._conn.commit()

    def get_scan(self, scan_id: str) -> ScanReport | None:
        """Fetch a single ScanReport by scan_id."""
        row = self._conn.execute(
            "SELECT report_json FROM scans WHERE scan_id = ?",
            (scan_id,),
        ).fetchone()
        if row is None:
            return None
        return ScanReport.model_validate_json(row["report_json"])

    def list_scans(
        self,
        *,
        target: str | None = None,
        limit: int = 50,
    ) -> list[ScanReport]:
        """List scans ordered newest-first, optionally filtered by target."""
        if target is not None:
            rows = self._conn.execute(
                """
                SELECT report_json FROM scans
                WHERE target = ?
                ORDER BY timestamp DESC, rowid DESC
                LIMIT ?
                """,
                (target, limit),
            ).fetchall()
        else:
            rows = self._conn.execute(
                """
                SELECT report_json FROM scans
                ORDER BY timestamp DESC, rowid DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
        return [ScanReport.model_validate_json(r["report_json"]) for r in rows]

    def get_scan_delta(
        self,
        target: str,
        current_report: ScanReport | None = None,
    ) -> ScanDelta | None:
        """Compute finding and score delta against the prior scan for a target."""
        history = self.list_scans(target=target, limit=2 if current_report is None else 5)
        if current_report is None:
            if len(history) < 2:
                return None
            current = history[0]
            previous = history[1]
        else:
            current = current_report
            previous = next(
                (item for item in history if item.scan_id != current.scan_id),
                None,
            )
            if previous is None:
                return None

        prev_map = {finding_dedup_key(f): f for f in previous.findings}
        curr_map = {finding_dedup_key(f): f for f in current.findings}

        new_findings = [f for k, f in curr_map.items() if k not in prev_map]
        resolved_findings = [f for k, f in prev_map.items() if k not in curr_map]
        unchanged_count = len(set(curr_map) & set(prev_map))

        score_delta: float | None = None
        if current.score is not None and previous.score is not None:
            score_delta = current.score - previous.score

        contract_changed = bool(
            (current.contract_hash or previous.contract_hash)
            and current.contract_hash != previous.contract_hash
        )

        return ScanDelta(
            target=target,
            previous_scan_id=previous.scan_id,
            current_scan_id=current.scan_id,
            previous_score=previous.score,
            current_score=current.score,
            score_delta=score_delta,
            contract_changed=contract_changed,
            new_findings=new_findings,
            resolved_findings=resolved_findings,
            unchanged_count=unchanged_count,
        )

    def record_proxy_event(self, event: ProxyEvent) -> None:
        """Persist a ProxyEvent record."""
        self._conn.execute(
            """
            INSERT OR REPLACE INTO proxy_events (
                event_id, timestamp, server_name, method, tool_name,
                action, policy, reason, risk_score, contract_hash, event_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                event.event_id,
                event.timestamp.isoformat(),
                event.server_name,
                event.method,
                event.tool_name,
                event.action,
                event.policy,
                event.reason,
                event.risk_score,
                event.contract_hash,
                event.model_dump_json(),
            ),
        )
        self._conn.commit()

    def list_proxy_events(
        self,
        *,
        server_name: str | None = None,
        limit: int = 100,
    ) -> list[ProxyEvent]:
        """List proxy events newest-first, optionally filtered by server_name."""
        if server_name is not None:
            rows = self._conn.execute(
                """
                SELECT event_json FROM proxy_events
                WHERE server_name = ?
                ORDER BY timestamp DESC, rowid DESC
                LIMIT ?
                """,
                (server_name, limit),
            ).fetchall()
        else:
            rows = self._conn.execute(
                """
                SELECT event_json FROM proxy_events
                ORDER BY timestamp DESC, rowid DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
        return [ProxyEvent.model_validate_json(r["event_json"]) for r in rows]
