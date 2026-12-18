"""Interactive Human-in-the-Loop (HITL) approval queue for high-risk MCP tool calls."""

from __future__ import annotations

import json
import os
import sys
import threading
import time
from collections.abc import Iterator, Sequence
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal
from uuid import uuid4

from toollens.core.config import get_toollens_dir, read_text_utf8_sig

HitlDecision = Literal["allow", "deny"]
_VALID_DECISIONS = frozenset({"allow", "deny"})
_MAX_HISTORY = 200


def get_hitl_approvals_path() -> Path:
    """Return the default HITL approvals JSON path (~/.toollens/hitl_approvals.json)."""
    return get_toollens_dir() / "hitl_approvals.json"


class HitlApprovalStore:
    """Cross-process locked JSON queue for live HITL proxy approval decisions."""

    def __init__(self, path: Path | None = None) -> None:
        self.path = path or get_hitl_approvals_path()
        self._lock = threading.Lock()

    @contextmanager
    def _locked(self) -> Iterator[None]:
        with self._lock:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            lock_path = self.path.with_name(f"{self.path.name}.lock")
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
                                raise TimeoutError(f"Timed out locking {lock_path}")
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

    def _load_unlocked(self) -> dict[str, dict[str, Any]]:
        if not self.path.exists():
            return {}
        try:
            raw = read_text_utf8_sig(self.path).strip()
            if not raw:
                return {}
            data = json.loads(raw)
            items = data.get("approvals", data) if isinstance(data, dict) else {}
            if not isinstance(items, dict):
                return {}
            return {str(k): dict(v) for k, v in items.items() if isinstance(v, dict)}
        except Exception:
            return {}

    def _save_unlocked(self, approvals: dict[str, dict[str, Any]]) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        # Keep bounded history: all pending + newest decided entries.
        pending = {k: v for k, v in approvals.items() if v.get("status") == "pending"}
        decided = [
            (k, v) for k, v in approvals.items() if v.get("status") != "pending"
        ]
        decided.sort(key=lambda kv: float(kv[1].get("created_ts", 0.0)), reverse=True)
        trimmed = dict(pending)
        for k, v in decided[:_MAX_HISTORY]:
            trimmed[k] = v

        payload = {"version": 1, "approvals": trimmed}
        serialized = json.dumps(payload, indent=2, sort_keys=True) + "\n"
        tmp_path = self.path.with_name(f"{self.path.name}.{os.getpid()}.{uuid4().hex}.tmp")
        try:
            tmp_path.write_text(serialized, encoding="utf-8")
            for attempt in range(5):
                try:
                    os.replace(tmp_path, self.path)
                    break
                except PermissionError:
                    if attempt == 4:
                        raise
                    time.sleep(0.02 * (attempt + 1))
        finally:
            if tmp_path.exists():
                tmp_path.unlink(missing_ok=True)

    def create_pending(
        self,
        server: str,
        tool: str,
        reason: str,
        rule_ids: Sequence[str] = (),
        *,
        timeout_sec: float = 30.0,
    ) -> dict[str, Any]:
        """Enqueue a pending HITL approval record and return it."""
        now = time.time()
        approval_id = uuid4().hex[:16]
        record: dict[str, Any] = {
            "id": approval_id,
            "server_name": str(server),
            "tool_name": str(tool),
            "reason": str(reason),
            "rule_ids": [str(r) for r in rule_ids],
            "status": "pending",
            "decision": None,
            "created_ts": now,
            "expires_ts": now + max(0.05, float(timeout_sec)),
            "created_at": datetime.fromtimestamp(now, tz=timezone.utc).isoformat(),
            "decided_at": None,
        }
        with self._locked():
            approvals = self._load_unlocked()
            approvals[approval_id] = record
            self._save_unlocked(approvals)
        return record

    def list_pending(self) -> list[dict[str, Any]]:
        """Return all active, non-expired pending HITL approval requests."""
        now = time.time()
        with self._locked():
            approvals = self._load_unlocked()
            changed = False
            active: list[dict[str, Any]] = []
            for rec in approvals.values():
                if rec.get("status") != "pending":
                    continue
                if float(rec.get("expires_ts", 0.0)) <= now:
                    rec["status"] = "expired"
                    rec["decision"] = "deny"
                    rec["decided_at"] = datetime.fromtimestamp(now, tz=timezone.utc).isoformat()
                    changed = True
                else:
                    active.append(dict(rec))
            if changed:
                self._save_unlocked(approvals)
        active.sort(key=lambda r: float(r.get("created_ts", 0.0)))
        return active

    def decide(self, approval_id: str, decision: str) -> dict[str, Any] | None:
        """Record an explicit 'allow' or 'deny' decision for approval_id."""
        norm = str(decision).strip().lower()
        if norm not in _VALID_DECISIONS:
            raise ValueError(f"Invalid HITL decision {decision!r}; expected 'allow' or 'deny'")
        now = time.time()
        with self._locked():
            approvals = self._load_unlocked()
            rec = approvals.get(approval_id)
            if rec is None:
                return None
            rec["status"] = "decided"
            rec["decision"] = norm
            rec["decided_at"] = datetime.fromtimestamp(now, tz=timezone.utc).isoformat()
            self._save_unlocked(approvals)
            return dict(rec)

    def request_approval(
        self,
        server: str,
        tool: str,
        reason: str,
        rule_ids: Sequence[str] = (),
        *,
        timeout_sec: float = 30.0,
        poll_interval: float = 0.05,
    ) -> HitlDecision:
        """Enqueue a pending approval and block until decided or timeout (fail-closed 'deny')."""
        rec = self.create_pending(server, tool, reason, rule_ids, timeout_sec=timeout_sec)
        approval_id = rec["id"]
        deadline = time.monotonic() + max(0.05, float(timeout_sec))

        while True:
            with self._locked():
                approvals = self._load_unlocked()
                current = approvals.get(approval_id)
                if current is not None and current.get("decision") in _VALID_DECISIONS:
                    return "allow" if current["decision"] == "allow" else "deny"
            if time.monotonic() >= deadline:
                # Fail-closed on timeout.
                now = time.time()
                with self._locked():
                    approvals = self._load_unlocked()
                    current = approvals.get(approval_id)
                    if current is not None and current.get("status") == "pending":
                        current["status"] = "expired"
                        current["decision"] = "deny"
                        current["decided_at"] = datetime.fromtimestamp(now, tz=timezone.utc).isoformat()
                        self._save_unlocked(approvals)
                    elif current is not None and current.get("decision") == "allow":
                        return "allow"
                return "deny"
            time.sleep(min(poll_interval, max(0.01, deadline - time.monotonic())))
