"""Declarative per-server YAML policy engine (~/.toollens/toollens-policy.yaml)."""

from __future__ import annotations

from dataclasses import dataclass
from fnmatch import fnmatchcase
from pathlib import Path
from typing import Any, Literal

import yaml

from toollens.core.config import get_toollens_dir, read_text_utf8_sig

ToolDecision = Literal["deny", "allow", "hitl", "default"]
_VALID_POLICIES = frozenset({"enforce", "audit", "strict", "hitl"})


@dataclass(frozen=True, slots=True)
class ServerPolicyRule:
    """Resolved declarative policy for a single MCP server or glob pattern."""

    policy: str | None = None
    deny_tools: tuple[str, ...] = ()
    allow_tools: tuple[str, ...] = ()
    hitl_tools: tuple[str, ...] = ()
    block_sampling: bool = False
    block_elicitation: bool = False


def _as_str_tuple(raw: Any) -> tuple[str, ...]:
    if not isinstance(raw, list):
        return ()
    return tuple(str(x).strip() for x in raw if isinstance(x, (str, int, float)) and str(x).strip())


def _parse_server_rule(raw: Any) -> ServerPolicyRule:
    if not isinstance(raw, dict):
        return ServerPolicyRule()
    pol = str(raw.get("policy") or "").strip().lower()
    return ServerPolicyRule(
        policy=pol if pol in _VALID_POLICIES else None,
        deny_tools=_as_str_tuple(raw.get("deny_tools")),
        allow_tools=_as_str_tuple(raw.get("allow_tools")),
        hitl_tools=_as_str_tuple(raw.get("hitl_tools")),
        block_sampling=bool(raw.get("block_sampling", False)),
        block_elicitation=bool(raw.get("block_elicitation", False)),
    )


class PolicyRulesEngine:
    """Mtime-cached loader and evaluator for declarative toollens-policy.yaml rules."""

    def __init__(self, policy_path: Path | None = None) -> None:
        self._explicit_path = policy_path
        self._cached_path: Path | None = None
        self._cached_mtime: float = -1.0
        self._default_policy: str | None = None
        self._servers: dict[str, ServerPolicyRule] = {}

    @property
    def policy_path(self) -> Path:
        return self._explicit_path if self._explicit_path is not None else (get_toollens_dir() / "toollens-policy.yaml")

    def _reload_if_needed(self) -> None:
        path = self.policy_path
        if not path.is_file():
            self._cached_path = path
            self._cached_mtime = -1.0
            self._default_policy = None
            self._servers = {}
            return
        try:
            mtime = path.stat().st_mtime
        except OSError:
            return
        if path == self._cached_path and mtime == self._cached_mtime:
            return
        try:
            data = yaml.safe_load(read_text_utf8_sig(path))
        except Exception:
            self._cached_path = path
            self._cached_mtime = mtime
            self._default_policy = None
            self._servers = {}
            return
        if not isinstance(data, dict):
            data = {}
        defaults = data.get("defaults") if isinstance(data.get("defaults"), dict) else {}
        def_pol = str(defaults.get("policy") or "").strip().lower()
        self._default_policy = def_pol if def_pol in _VALID_POLICIES else None
        raw_servers = data.get("servers") if isinstance(data.get("servers"), dict) else {}
        self._servers = {str(k).strip(): _parse_server_rule(v) for k, v in raw_servers.items() if str(k).strip()}
        self._cached_path = path
        self._cached_mtime = mtime

    def resolve_server(self, server_name: str) -> ServerPolicyRule:
        """Resolve exact or fnmatch glob policy for `server_name` (exact wins over glob)."""
        self._reload_if_needed()
        if not self._servers:
            return ServerPolicyRule(policy=self._default_policy)
        if server_name in self._servers:
            rule = self._servers[server_name]
            return ServerPolicyRule(
                policy=rule.policy or self._default_policy,
                deny_tools=rule.deny_tools,
                allow_tools=rule.allow_tools,
                hitl_tools=rule.hitl_tools,
                block_sampling=rule.block_sampling,
                block_elicitation=rule.block_elicitation,
            )
        # Try suffix match after client prefix (e.g. "claude:fs" matches "fs") or fnmatch glob
        short_name = server_name.rsplit(":", 1)[-1]
        for pattern, rule in self._servers.items():
            if pattern == short_name or fnmatchcase(server_name, pattern) or fnmatchcase(short_name, pattern):
                return ServerPolicyRule(
                    policy=rule.policy or self._default_policy,
                    deny_tools=rule.deny_tools,
                    allow_tools=rule.allow_tools,
                    hitl_tools=rule.hitl_tools,
                    block_sampling=rule.block_sampling,
                    block_elicitation=rule.block_elicitation,
                )
        return ServerPolicyRule(policy=self._default_policy)

    def evaluate_tool(self, server_name: str, tool_name: str | None) -> ToolDecision:
        """Evaluate declarative deny/hitl/allow precedence for a tool call."""
        if not tool_name:
            return "default"
        rule = self.resolve_server(server_name)
        if any(fnmatchcase(tool_name, pat) for pat in rule.deny_tools):
            return "deny"
        if any(fnmatchcase(tool_name, pat) for pat in rule.hitl_tools):
            return "hitl"
        if any(fnmatchcase(tool_name, pat) for pat in rule.allow_tools):
            return "allow"
        return "default"
