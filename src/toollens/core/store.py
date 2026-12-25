"""SQLite WAL persistence for scan history, delta lookup, and proxy events."""

from __future__ import annotations

import json
import sqlite3
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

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

CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    target TEXT NOT NULL,
    client_name TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    last_scan_id TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_projects_target_kind
    ON projects(target, kind);

CREATE INDEX IF NOT EXISTS idx_projects_updated
    ON projects(updated_at DESC);

CREATE TABLE IF NOT EXISTS chat_sessions (
    id TEXT PRIMARY KEY,
    project_id TEXT,
    title TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_chat_sessions_project_updated
    ON chat_sessions(project_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    thought TEXT NOT NULL DEFAULT '',
    tool_calls_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    FOREIGN KEY(session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_session_created
    ON chat_messages(session_id, created_at ASC);
"""

_SYNTHETIC_SERVER = "live-test-server"
_SYNTHETIC_WHERE = (
    "server_name = 'live-test-server' "
    "OR event_json LIKE '%\"synthetic\":true%' "
    "OR event_json LIKE '%\"synthetic\": true%'"
)
_REAL_ONLY_WHERE = (
    "server_name != 'live-test-server' "
    "AND event_json NOT LIKE '%\"synthetic\":true%' "
    "AND event_json NOT LIKE '%\"synthetic\": true%'"
)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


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
            "INSERT OR REPLACE INTO scans (scan_id, target, target_type, timestamp, score, verdict, "
            "files_scanned, tools_inspected, contract_hash, report_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                report.scan_id, report.target, report.target_type, report.timestamp.isoformat(),
                report.score, report.verdict.value, report.files_scanned, report.tools_inspected,
                report.contract_hash, report.model_dump_json(),
            ),
        )
        self._conn.commit()

    def get_scan(self, scan_id: str) -> ScanReport | None:
        """Fetch a single ScanReport by scan_id."""
        row = self._conn.execute("SELECT report_json FROM scans WHERE scan_id = ?", (scan_id,)).fetchone()
        return ScanReport.model_validate_json(row["report_json"]) if row is not None else None

    def list_scans(self, *, target: str | None = None, limit: int = 50) -> list[ScanReport]:
        """List scans ordered newest-first, optionally filtered by target."""
        if target is not None:
            rows = self._conn.execute(
                "SELECT report_json FROM scans WHERE target = ? ORDER BY timestamp DESC, rowid DESC LIMIT ?",
                (target, limit),
            ).fetchall()
        else:
            rows = self._conn.execute(
                "SELECT report_json FROM scans ORDER BY timestamp DESC, rowid DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [ScanReport.model_validate_json(r["report_json"]) for r in rows]

    def get_scan_delta(self, target: str, current_report: ScanReport | None = None) -> ScanDelta | None:
        """Compute finding and score delta against the immediately preceding scan for a target."""
        if current_report is None:
            history = self.list_scans(target=target, limit=2)
            if len(history) < 2:
                return None
            current, previous = history[0], history[1]
        else:
            current = current_report
            current_ts = current.timestamp.isoformat()
            row = self._conn.execute(
                "SELECT report_json FROM scans WHERE target = ? AND scan_id != ? "
                "AND (timestamp < ? OR (timestamp = ? AND rowid < COALESCE("
                "(SELECT rowid FROM scans WHERE scan_id = ?), 9223372036854775807))) "
                "ORDER BY timestamp DESC, rowid DESC LIMIT 1",
                (target, current.scan_id, current_ts, current_ts, current.scan_id),
            ).fetchone()
            if row is None:
                return None
            previous = ScanReport.model_validate_json(row["report_json"])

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
            target=target, previous_scan_id=previous.scan_id, current_scan_id=current.scan_id,
            previous_score=previous.score, current_score=current.score, score_delta=score_delta,
            contract_changed=contract_changed, new_findings=new_findings,
            resolved_findings=resolved_findings, unchanged_count=unchanged_count,
        )

    def record_proxy_event(self, event: ProxyEvent) -> None:
        """Persist a ProxyEvent record."""
        self._conn.execute(
            "INSERT OR REPLACE INTO proxy_events (event_id, timestamp, server_name, method, tool_name, "
            "action, policy, reason, risk_score, contract_hash, event_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                event.event_id, event.timestamp.isoformat(), event.server_name, event.method,
                event.tool_name, event.action, event.policy, event.reason,
                event.risk_score, event.contract_hash, event.model_dump_json(),
            ),
        )
        self._conn.commit()

    def delete_synthetic_proxy_events(self) -> int:
        """Delete synthetic live-test proxy events and return the number of rows removed."""
        cur = self._conn.execute(f"DELETE FROM proxy_events WHERE {_SYNTHETIC_WHERE}")
        self._conn.commit()
        return int(cur.rowcount)

    def delete_all_proxy_events(self) -> int:
        """Delete all proxy events and return the number of rows removed."""
        cur = self._conn.execute("DELETE FROM proxy_events")
        self._conn.commit()
        return int(cur.rowcount if cur.rowcount is not None and cur.rowcount >= 0 else 0)

    def get_max_proxy_event_rowid(self) -> int:
        """Return the highest SQLite rowid currently present in proxy_events (0 if empty)."""
        row = self._conn.execute("SELECT COALESCE(MAX(rowid), 0) FROM proxy_events").fetchone()
        return int(row[0]) if row else 0

    def list_proxy_events_after_rowid(self, after_rowid: int, *, limit: int = 100) -> list[tuple[int, ProxyEvent]]:
        """Return real (non-synthetic) proxy events with rowid > after_rowid in ascending order."""
        rows = self._conn.execute(
            f"SELECT rowid, event_json FROM proxy_events WHERE rowid > ? AND ({_REAL_ONLY_WHERE}) ORDER BY rowid ASC LIMIT ?",
            (after_rowid, limit),
        ).fetchall()
        return [(int(r["rowid"]), ProxyEvent.model_validate_json(r["event_json"])) for r in rows]

    def list_recent_proxy_events_with_rowid(self, *, limit: int = 50) -> list[tuple[int, ProxyEvent]]:
        """Return recent real proxy events with rowids (oldest first) to guard against rowid reuse."""
        rows = self._conn.execute(
            f"SELECT rowid, event_json FROM proxy_events WHERE {_REAL_ONLY_WHERE} ORDER BY rowid DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return [(int(r["rowid"]), ProxyEvent.model_validate_json(r["event_json"])) for r in reversed(rows)]

    def list_proxy_events(
        self,
        *,
        server_name: str | None = None,
        limit: int = 100,
        include_synthetic: bool = False,
    ) -> list[ProxyEvent]:
        """List proxy events newest-first, excluding synthetic rows by default."""
        if server_name is not None:
            if include_synthetic or server_name == _SYNTHETIC_SERVER:
                rows = self._conn.execute(
                    "SELECT event_json FROM proxy_events WHERE server_name = ? ORDER BY timestamp DESC, rowid DESC LIMIT ?",
                    (server_name, limit),
                ).fetchall()
            else:
                rows = self._conn.execute(
                    f"SELECT event_json FROM proxy_events WHERE server_name = ? AND ({_REAL_ONLY_WHERE}) ORDER BY timestamp DESC, rowid DESC LIMIT ?",
                    (server_name, limit),
                ).fetchall()
        elif include_synthetic:
            rows = self._conn.execute(
                "SELECT event_json FROM proxy_events ORDER BY timestamp DESC, rowid DESC LIMIT ?",
                (limit,),
            ).fetchall()
        else:
            rows = self._conn.execute(
                f"SELECT event_json FROM proxy_events WHERE {_REAL_ONLY_WHERE} ORDER BY timestamp DESC, rowid DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [ProxyEvent.model_validate_json(r["event_json"]) for r in rows]

    # --- Projects CRUD ---

    def list_projects(self, *, limit: int = 100) -> list[dict[str, Any]]:
        """List tracked projects ordered by most recently updated."""
        rows = self._conn.execute(
            "SELECT * FROM projects ORDER BY updated_at DESC, rowid DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]

    def get_project(self, project_id: str) -> dict[str, Any] | None:
        """Fetch a single project row by id."""
        row = self._conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        return dict(row) if row is not None else None

    def upsert_project(
        self, *, name: str, kind: str, target: str, client_name: str = "",
        last_scan_id: str | None = None, project_id: str | None = None,
    ) -> dict[str, Any]:
        """Insert or update a project keyed by id or (target, kind)."""
        now = _now_iso()
        existing = (
            self._conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
            if project_id
            else None
        )
        if existing is None:
            existing = self._conn.execute(
                "SELECT * FROM projects WHERE target = ? AND kind = ?",
                (target, kind),
            ).fetchone()
        if existing is not None:
            pid = str(existing["id"])
            next_name = name.strip() or str(existing["name"])
            next_client = client_name if client_name != "" else str(existing["client_name"])
            next_scan = last_scan_id if last_scan_id is not None else existing["last_scan_id"]
            self._conn.execute(
                "UPDATE projects SET name = ?, kind = ?, target = ?, client_name = ?, updated_at = ?, last_scan_id = ? WHERE id = ?",
                (next_name, kind, target, next_client, now, next_scan, pid),
            )
        else:
            pid = project_id or uuid4().hex[:16]
            self._conn.execute(
                "INSERT INTO projects (id, name, kind, target, client_name, created_at, updated_at, last_scan_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (pid, name.strip() or target, kind, target, client_name, now, now, last_scan_id),
            )
        self._conn.commit()
        row = self._conn.execute("SELECT * FROM projects WHERE id = ?", (pid,)).fetchone()
        return dict(row)

    def delete_project(self, project_id: str) -> bool:
        """Delete a project by id and detach any referencing chat sessions."""
        self._conn.execute("UPDATE chat_sessions SET project_id = NULL WHERE project_id = ?", (project_id,))
        cur = self._conn.execute("DELETE FROM projects WHERE id = ?", (project_id,))
        self._conn.commit()
        return cur.rowcount > 0

    # --- Chat Sessions & Messages CRUD ---

    def list_chat_sessions(
        self,
        *,
        project_id: str | None = None,
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        """List Copilot chat sessions newest-first with message counts."""
        base = (
            "SELECT s.*, (SELECT COUNT(*) FROM chat_messages m WHERE m.session_id = s.id) AS message_count "
            "FROM chat_sessions s"
        )
        if project_id is not None:
            rows = self._conn.execute(
                f"{base} WHERE s.project_id = ? ORDER BY s.updated_at DESC, s.rowid DESC LIMIT ?",
                (project_id, limit),
            ).fetchall()
        else:
            rows = self._conn.execute(
                f"{base} ORDER BY s.updated_at DESC, s.rowid DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [dict(r) for r in rows]

    def get_chat_session(self, session_id: str) -> dict[str, Any] | None:
        """Fetch a single chat session by id."""
        row = self._conn.execute(
            "SELECT s.*, (SELECT COUNT(*) FROM chat_messages m WHERE m.session_id = s.id) AS message_count "
            "FROM chat_sessions s WHERE s.id = ?",
            (session_id,),
        ).fetchone()
        return dict(row) if row is not None else None

    def create_chat_session(
        self, *, project_id: str | None = None, title: str = "New chat", session_id: str | None = None,
    ) -> dict[str, Any]:
        """Create and persist a new Copilot chat session."""
        sid, now = session_id or uuid4().hex[:16], _now_iso()
        clean_title = (title or "New chat").strip()[:120] or "New chat"
        self._conn.execute(
            "INSERT INTO chat_sessions (id, project_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
            (sid, project_id, clean_title, now, now),
        )
        self._conn.commit()
        return {"id": sid, "project_id": project_id, "title": clean_title, "created_at": now, "updated_at": now, "message_count": 0}

    def get_chat_messages(self, session_id: str, *, limit: int = 200) -> list[dict[str, Any]]:
        """Return ordered messages for a chat session."""
        rows = self._conn.execute(
            "SELECT * FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC, rowid ASC LIMIT ?",
            (session_id, limit),
        ).fetchall()
        out: list[dict[str, Any]] = []
        for r in rows:
            item = dict(r)
            try:
                item["tool_calls"] = json.loads(item["tool_calls_json"] or "[]")
            except json.JSONDecodeError:
                item["tool_calls"] = []
            out.append(item)
        return out

    def append_chat_message(
        self, *, session_id: str, role: str, content: str, thought: str = "",
        tool_calls: list[dict[str, Any]] | None = None, tool_calls_json: str | None = None, message_id: str | None = None,
    ) -> dict[str, Any]:
        """Append a message to a chat session and bump its updated_at timestamp."""
        mid, now = message_id or uuid4().hex[:16], _now_iso()
        tc_json = tool_calls_json if tool_calls_json is not None else json.dumps(tool_calls or [], ensure_ascii=False)
        self._conn.execute(
            "INSERT INTO chat_messages (id, session_id, role, content, thought, tool_calls_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (mid, session_id, role, content, thought or "", tc_json, now),
        )
        self._conn.execute("UPDATE chat_sessions SET updated_at = ? WHERE id = ?", (now, session_id))
        self._conn.commit()
        return {
            "id": mid, "session_id": session_id, "role": role, "content": content,
            "thought": thought or "", "tool_calls_json": tc_json, "tool_calls": json.loads(tc_json), "created_at": now,
        }

    def delete_chat_session(self, session_id: str) -> bool:
        """Delete a chat session and its cascaded messages."""
        cur = self._conn.execute("DELETE FROM chat_sessions WHERE id = ?", (session_id,))
        self._conn.commit()
        return cur.rowcount > 0

    def reset_all(self) -> dict[str, int]:
        """Delete all persisted rows across all ToolLens tables and VACUUM the database."""
        tables = ("chat_messages", "chat_sessions", "projects", "scans", "proxy_events")
        deleted: dict[str, int] = {}
        for tbl in tables:
            cur = self._conn.execute(f"DELETE FROM {tbl}")
            deleted[tbl] = int(cur.rowcount if cur.rowcount is not None and cur.rowcount >= 0 else 0)
        self._conn.commit()
        try:
            self._conn.execute("VACUUM;")
        except sqlite3.OperationalError:
            pass
        return deleted
