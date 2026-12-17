"""Canonical SHA-256 contract hashing over sorted JSON."""

from __future__ import annotations

import dataclasses
import hashlib
import json
from collections.abc import Mapping, Sequence
from datetime import datetime
from typing import Any

from pydantic import BaseModel

_CONTRACT_LIST_KEYS = frozenset(
    {"tools", "resources", "templates", "resourceTemplates", "prompts"}
)


def _normalize_value(value: Any, *, key_hint: str | None = None) -> Any:
    """Recursively convert contracts and Python objects to canonical JSON structures."""
    if isinstance(value, BaseModel):
        value = value.model_dump(mode="json", by_alias=True)
    elif dataclasses.is_dataclass(value) and not isinstance(value, type):
        value = dataclasses.asdict(value)

    if isinstance(value, datetime):
        return value.isoformat()

    if isinstance(value, Mapping):
        normalized_dict: dict[str, Any] = {}
        for k in sorted(value.keys(), key=str):
            k_str = str(k)
            normalized_dict[k_str] = _normalize_value(value[k], key_hint=k_str)
        return normalized_dict

    if isinstance(value, (set, frozenset)):
        items = [_normalize_value(item) for item in value]
        return sorted(items, key=_sort_key_json)

    if isinstance(value, Sequence) and not isinstance(value, (str, bytes, bytearray)):
        items = [_normalize_value(item) for item in value]
        if key_hint in _CONTRACT_LIST_KEYS and all(isinstance(i, dict) for i in items):
            return sorted(items, key=_contract_item_sort_key)
        return items

    if isinstance(value, (bytes, bytearray)):
        return value.decode("utf-8", errors="replace")

    return value


def _sort_key_json(item: Any) -> str:
    return json.dumps(item, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def _contract_item_sort_key(item: dict[str, Any]) -> tuple[str, str]:
    identifier = str(
        item.get("name")
        or item.get("uri")
        or item.get("uriTemplate")
        or ""
    )
    return (identifier, _sort_key_json(item))


def canonical_json(payload: Any) -> str:
    """Serialize any MCP contract or JSON-like object to deterministic sorted JSON.

    Covers tools (including inputSchema / outputSchema), resources, templates,
    prompts, instructions, and arbitrary nested mappings.
    """
    normalized = _normalize_value(payload)
    return json.dumps(
        normalized,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
    )


def canonical_hash(payload: Any) -> str:
    """Compute the canonical SHA-256 hex digest of an MCP contract or JSON payload."""
    serialized = canonical_json(payload).encode("utf-8")
    return hashlib.sha256(serialized).hexdigest()
