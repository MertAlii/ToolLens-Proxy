"""Thread-safe TOFU cryptographic contract pinning and Rug-Pull detection."""

from __future__ import annotations

import json
import os
import threading
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from uuid import uuid4

from toollens.core.config import get_pins_path, read_text_utf8_sig
from toollens.core.hashing import canonical_hash
from toollens.core.models import PinEntry, ScanReport


def _normalize_tool_dict(tool: Mapping[str, Any]) -> dict[str, Any]:
    """Normalize a raw or serialized MCP tool dict for canonical hashing."""
    normalized: dict[str, Any] = {
        "name": str(tool.get("name") or ""),
        "description": str(tool.get("description") or ""),
        "inputSchema": dict(tool.get("inputSchema") or tool.get("input_schema") or {}),
    }
    output_schema = tool.get("outputSchema") if "outputSchema" in tool else tool.get("output_schema")
    if output_schema is not None:
        normalized["outputSchema"] = dict(output_schema)
    annotations = tool.get("annotations")
    if annotations:
        normalized["annotations"] = dict(annotations)
    return normalized


def build_contract_payload(
    *,
    tools: Sequence[Mapping[str, Any]] = (),
    instructions: str = "",
    resources: Sequence[Mapping[str, Any]] = (),
    templates: Sequence[Mapping[str, Any]] = (),
    prompts: Sequence[Mapping[str, Any]] = (),
) -> dict[str, Any]:
    """Build a canonical contract dict matching analyzers/prober.py surface hashing."""
    return {
        "instructions": instructions or "",
        "tools": [_normalize_tool_dict(t) for t in tools],
        "resources": [dict(r) for r in resources],
        "templates": [dict(t) for t in templates],
        "prompts": [dict(p) for p in prompts],
    }


def compute_tool_hashes(tools: Sequence[Mapping[str, Any]]) -> dict[str, str]:
    """Compute per-tool canonical SHA-256 hashes keyed by tool name."""
    hashes: dict[str, str] = {}
    for tool in tools:
        norm = _normalize_tool_dict(tool)
        name = norm["name"]
        if name:
            hashes[name] = canonical_hash(norm)
    return hashes


@dataclass(frozen=True, slots=True)
class PinCheckResult:
    """Outcome of verifying a live MCP server contract against PinStore."""

    status: str  # "matched" | "pinned_tofu" | "drift" | "unpinned"
    matched: bool
    server_name: str
    expected_hash: str = ""
    actual_hash: str = ""
    changed_tools: tuple[str, ...] = field(default_factory=tuple)
    entry: PinEntry | None = None


class PinStore:
    """Thread-safe atomic JSON store for MCP contract pins (~/.toollens/pins.json)."""

    def __init__(self, pins_path: Path | None = None) -> None:
        self.pins_path = pins_path or get_pins_path()
        self._lock = threading.Lock()

    def _quarantine_corrupt_file(self) -> Path | None:
        if not self.pins_path.exists():
            return None
        corrupt_path = self.pins_path.with_name(f"{self.pins_path.name}.corrupt")
        os.replace(self.pins_path, corrupt_path)
        return corrupt_path

    def _load_unlocked(self) -> dict[str, PinEntry]:
        if not self.pins_path.exists():
            return {}
        try:
            raw = read_text_utf8_sig(self.pins_path).strip()
            if not raw:
                return {}
            data = json.loads(raw)
            if not isinstance(data, dict):
                raise ValueError("pins.json root must be a JSON object")
            raw_pins = data.get("pins", data)
            if not isinstance(raw_pins, dict):
                raise ValueError("pins payload must be a JSON object")
            loaded: dict[str, PinEntry] = {}
            for key, item in raw_pins.items():
                entry = PinEntry.model_validate(item)
                loaded[str(key)] = entry
            return loaded
        except Exception:
            self._quarantine_corrupt_file()
            return {}

    def _save_unlocked(self, pins: dict[str, PinEntry]) -> None:
        self.pins_path.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "version": 1,
            "pins": {k: pins[k].model_dump(mode="json") for k in sorted(pins)},
        }
        serialized = json.dumps(payload, indent=2, sort_keys=True) + "\n"
        tmp_path = self.pins_path.with_name(
            f"{self.pins_path.name}.{os.getpid()}.{uuid4().hex}.tmp"
        )
        try:
            tmp_path.write_text(serialized, encoding="utf-8")
            os.replace(tmp_path, self.pins_path)
        finally:
            if tmp_path.exists():
                tmp_path.unlink(missing_ok=True)

    def list_pins(self) -> list[PinEntry]:
        """Return all pinned server entries sorted by server_name."""
        with self._lock:
            pins = self._load_unlocked()
            return [pins[k] for k in sorted(pins)]

    def get_pin(self, server_name: str) -> PinEntry | None:
        """Look up a PinEntry by server_name."""
        with self._lock:
            return self._load_unlocked().get(server_name)

    def pin_contract(
        self,
        server_name: str,
        contract: Mapping[str, Any],
        *,
        approved_by: str = "user",
        notes: str = "",
    ) -> PinEntry:
        """Compute canonical hash and save/update pin for server_name."""
        tools = contract.get("tools") if isinstance(contract.get("tools"), Sequence) else ()
        tool_hashes = compute_tool_hashes(tools)
        contract_hash = canonical_hash(contract)
        entry = PinEntry(
            server_name=server_name,
            contract_hash=contract_hash,
            tool_hashes=tool_hashes,
            approved_by=approved_by,
            notes=notes,
        )
        with self._lock:
            pins = self._load_unlocked()
            pins[server_name] = entry
            self._save_unlocked(pins)
        return entry

    def pin_report(
        self,
        server_name: str,
        report: ScanReport,
        *,
        approved_by: str = "user",
        notes: str = "",
    ) -> PinEntry:
        """Create/update a pin directly from a ScanReport."""
        tools_dicts = [
            t.model_dump(mode="json", by_alias=True, exclude={"schema_hash"})
            for t in report.tools
        ]
        contract_hash = report.contract_hash or canonical_hash(
            build_contract_payload(tools=tools_dicts)
        )
        entry = PinEntry(
            server_name=server_name,
            contract_hash=contract_hash,
            tool_hashes=compute_tool_hashes(tools_dicts),
            approved_by=approved_by,
            notes=notes,
        )
        with self._lock:
            pins = self._load_unlocked()
            pins[server_name] = entry
            self._save_unlocked(pins)
        return entry

    def remove_pin(self, server_name: str) -> bool:
        """Remove a pin by server_name; return True if it existed."""
        with self._lock:
            pins = self._load_unlocked()
            if server_name not in pins:
                return False
            del pins[server_name]
            self._save_unlocked(pins)
            return True

    def clear_pins(self) -> int:
        """Remove all pins and return count removed."""
        with self._lock:
            pins = self._load_unlocked()
            count = len(pins)
            if count:
                self._save_unlocked({})
            return count

    def verify_or_pin(
        self,
        server_name: str,
        contract: Mapping[str, Any],
        *,
        policy: str = "enforce",
        approved_by: str = "tofu",
    ) -> PinCheckResult:
        """Verify contract against existing pin, or TOFU-pin if unpinned (except strict)."""
        tools = contract.get("tools") if isinstance(contract.get("tools"), Sequence) else ()
        actual_tool_hashes = compute_tool_hashes(tools)
        actual_hash = canonical_hash(contract)

        with self._lock:
            pins = self._load_unlocked()
            existing = pins.get(server_name)
            if existing is None:
                if policy == "strict":
                    return PinCheckResult(
                        status="unpinned",
                        matched=False,
                        server_name=server_name,
                        actual_hash=actual_hash,
                    )
                entry = PinEntry(
                    server_name=server_name,
                    contract_hash=actual_hash,
                    tool_hashes=actual_tool_hashes,
                    approved_by=approved_by,
                )
                pins[server_name] = entry
                self._save_unlocked(pins)
                return PinCheckResult(
                    status="pinned_tofu",
                    matched=True,
                    server_name=server_name,
                    expected_hash=actual_hash,
                    actual_hash=actual_hash,
                    entry=entry,
                )

            if existing.contract_hash == actual_hash:
                return PinCheckResult(
                    status="matched",
                    matched=True,
                    server_name=server_name,
                    expected_hash=existing.contract_hash,
                    actual_hash=actual_hash,
                    entry=existing,
                )

            changed: list[str] = []
            all_names = sorted(set(existing.tool_hashes) | set(actual_tool_hashes))
            for name in all_names:
                if existing.tool_hashes.get(name) != actual_tool_hashes.get(name):
                    changed.append(name)

            return PinCheckResult(
                status="drift",
                matched=False,
                server_name=server_name,
                expected_hash=existing.contract_hash,
                actual_hash=actual_hash,
                changed_tools=tuple(changed),
                entry=existing,
            )
