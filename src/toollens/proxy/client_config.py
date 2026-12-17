"""7-client MCP config discovery, security audit, diff preview, atomic wrap, and restore."""

from __future__ import annotations

import copy
import difflib
import json
import os
import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from toollens.analyzers.graph import ClientServerConfig, GraphAnalysisResult, analyze_cross_server_graph
from toollens.analyzers.skills_plugins import expand_plugin_vars
from toollens.core.config import read_text_utf8_sig
from toollens.core.models import EvidenceTier, Finding, Severity
from toollens.core.rules import scan_text_with_rules
from toollens.core.scoring import deduplicate_findings
from toollens.proxy._config_io import (
    SUPPORTED_CLIENTS,
    ClientConfigTarget,
    atomic_write_bytes,
    create_backup,
    dump_toml,
    find_latest_backup,
    get_client_config_targets,
    load_structured_config,
)

__all__ = [
    "ClientConfigTarget",
    "ClientDiscoveryResult",
    "SUPPORTED_CLIENTS",
    "WrapOperationResult",
    "discover_all_client_mcps",
    "get_client_config_targets",
    "unwrap_client_config",
    "wrap_client_config",
]

_SECRET_KEY_RE = re.compile(
    r"(?:API_KEY|SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE_KEY|AUTH|CREDENTIAL)",
    re.IGNORECASE,
)
_PLACEHOLDER_RE = re.compile(
    r"^\s*(?:\$\{[^}]+\}|\$[A-Z0-9_]+|<[^>]+>|changeme|example)\s*$",
    re.IGNORECASE,
)


@dataclass(slots=True)
class ClientDiscoveryResult:
    """Discovered MCP server configs and security findings across 7 clients."""

    configs: list[ClientServerConfig] = field(default_factory=list)
    config_files: list[ClientConfigTarget] = field(default_factory=list)
    findings: list[Finding] = field(default_factory=list)
    graph_result: GraphAnalysisResult | None = None


@dataclass(slots=True)
class WrapOperationResult:
    """Result of previewing, wrapping, or unwrapping a single client config file."""

    client_name: str
    path: Path
    changed: bool
    applied: bool
    diff: str
    backup_path: Path | None = None
    wrapped_servers: list[str] = field(default_factory=list)
    restored_from_backup: bool = False


def _iter_server_maps(
    target: ClientConfigTarget,
    data: dict[str, Any],
    *,
    workspace: Path | None = None,
) -> list[tuple[str, dict[str, Any]]]:
    """Yield (scope_label, mutable server dict) for global and Claude Code projects."""
    maps: list[tuple[str, dict[str, Any]]] = []
    if target.fmt == "toml":
        key = "mcp_servers" if "mcp_servers" in data or "mcpServers" not in data else "mcpServers"
        if isinstance(data.get(key), dict):
            maps.append(("global", data[key]))
        return maps

    top = data.get(target.servers_key)
    if isinstance(top, dict):
        maps.append(("global", top))

    if target.client_name == "claude_code" and isinstance(data.get("projects"), dict):
        ws_norm = str(workspace.expanduser().resolve()).lower() if workspace else None
        for proj_path, proj_cfg in data["projects"].items():
            if not isinstance(proj_cfg, dict):
                continue
            if ws_norm is not None:
                try:
                    p_norm = str(Path(proj_path).expanduser().resolve()).lower()
                except Exception:
                    p_norm = str(proj_path).lower()
                if p_norm != ws_norm:
                    continue
            if isinstance(proj_cfg.get("mcpServers"), dict):
                maps.append((f"project:{proj_path}", proj_cfg["mcpServers"]))
    return maps


def _resolve_plugin_root(source_path: Path) -> Path:
    env_root = os.environ.get("PLUGIN_ROOT") or os.environ.get("CLAUDE_PLUGIN_ROOT")
    return Path(env_root) if env_root else source_path.parent


def _audit_server_entry(
    *,
    client_name: str,
    server_name: str,
    cfg: Mapping[str, Any],
    source_path: Path,
    home_dir: Path | None,
) -> tuple[ClientServerConfig, list[Finding]]:
    plugin_root = _resolve_plugin_root(source_path)
    raw_cmd = str(cfg.get("command") or "")
    raw_args = [str(a) for a in (cfg.get("args") or []) if isinstance(a, (str, int, float))]
    exp_cmd = expand_plugin_vars(raw_cmd, plugin_root=plugin_root, home_dir=home_dir)
    exp_args = tuple(
        expand_plugin_vars(a, plugin_root=plugin_root, home_dir=home_dir) for a in raw_args
    )
    url = expand_plugin_vars(
        str(cfg.get("url") or cfg.get("serverUrl") or ""),
        plugin_root=plugin_root,
        home_dir=home_dir,
    )
    loc = f"{source_path}#client:{client_name}#server:{server_name}"
    findings: list[Finding] = []

    cmd_line = " ".join([exp_cmd, *exp_args]).strip()
    if cmd_line:
        findings.extend(scan_text_with_rules(cmd_line, location=loc))

    env_map = cfg.get("env")
    if isinstance(env_map, Mapping):
        for k, v in env_map.items():
            if not isinstance(v, str):
                continue
            val = expand_plugin_vars(v, plugin_root=plugin_root, home_dir=home_dir)
            findings.extend(scan_text_with_rules(f"{k}={val}", location=f"{loc}.env.{k}"))
            if _SECRET_KEY_RE.search(str(k)) and len(val.strip()) >= 8 and not _PLACEHOLDER_RE.match(val):
                findings.append(
                    Finding(
                        rule_id="MCP10-PLAINTEXT-ENV-SECRET",
                        owasp_mcp="MCP10",
                        title="Plaintext Secret in MCP Client Config",
                        title_tr="MCP İstemci Ayarında Açık Metin Gizli Anahtar",
                        description=f"Environment key '{k}' stores a plaintext secret in {source_path.name}.",
                        description_tr=f"'{k}' ortam anahtarı {source_path.name} içinde açık metin gizli değer saklıyor.",
                        remediation="Move secrets into a credential helper or OS keychain instead of client config files.",
                        remediation_tr="Gizli anahtarları istemci yapılandırma dosyaları yerine güvenli kasaya taşıyın.",
                        severity=Severity.HIGH,
                        evidence_tier=EvidenceTier.SIGNATURE,
                        location=f"{loc}.env.{k}",
                        evidence=f"{k}={val[:4]}...{val[-2:]}",
                    )
                )

    headers = cfg.get("headers")
    if isinstance(headers, Mapping):
        for k, v in headers.items():
            if isinstance(v, str):
                findings.extend(scan_text_with_rules(f"{k}: {v}", location=f"{loc}.headers.{k}"))

    return (
        ClientServerConfig(
            client_name=client_name,
            server_name=server_name,
            command=exp_cmd,
            args=exp_args,
            url=url,
            source_path=str(source_path),
        ),
        findings,
    )


def discover_all_client_mcps(
    *,
    home_dir: Path | None = None,
    appdata_dir: Path | None = None,
    workspace: Path | None = None,
    platform: str | None = None,
    overrides: Mapping[str, Path] | None = None,
) -> ClientDiscoveryResult:
    """Discover and audit MCP servers across all 7 supported AI clients."""
    targets = get_client_config_targets(
        home_dir=home_dir,
        appdata_dir=appdata_dir,
        workspace=workspace,
        platform=platform,
        overrides=overrides,
    )
    result = ClientDiscoveryResult()
    for target in targets:
        if not target.path.is_file():
            continue
        result.config_files.append(target)
        try:
            _raw, data = load_structured_config(target)
        except Exception:
            continue

        merged_servers: dict[str, dict[str, Any]] = {}
        for _scope, srv_map in _iter_server_maps(target, data, workspace=workspace):
            for srv_name, cfg in srv_map.items():
                if isinstance(cfg, dict):
                    merged_servers[str(srv_name)] = cfg

        for srv_name, cfg in merged_servers.items():
            srv_cfg, srv_findings = _audit_server_entry(
                client_name=target.client_name,
                server_name=srv_name,
                cfg=cfg,
                source_path=target.path,
                home_dir=home_dir,
            )
            result.configs.append(srv_cfg)
            result.findings.extend(srv_findings)

    if result.configs:
        graph = analyze_cross_server_graph(result.configs)
        result.graph_result = graph
        result.findings.extend(graph.findings)

    result.findings = [f for f in deduplicate_findings(result.findings) if isinstance(f, Finding)]
    return result


def _is_already_wrapped(cmd: str, args: Sequence[str]) -> bool:
    base = Path(cmd).name.lower()
    if base in ("toollens", "toollens.exe") and args and args[0] == "proxy":
        return True
    return "python" in base and len(args) >= 3 and args[0] == "-m" and args[1] == "toollens.cli" and args[2] == "proxy"


def _unwrap_command(cmd: str, args: Sequence[str]) -> tuple[str, list[str]] | None:
    if not _is_already_wrapped(cmd, args) or "--" not in args:
        return None
    orig = list(args)[list(args).index("--") + 1 :]
    return (orig[0], orig[1:]) if orig else None


def wrap_client_config(
    target: ClientConfigTarget,
    *,
    policy: str = "enforce",
    apply: bool = False,
    toollens_bin: str = "toollens",
    workspace: Path | None = None,
) -> WrapOperationResult:
    """Preview unified diff or atomically wrap stdio MCP entries via ToolLens proxy."""
    if not target.path.is_file():
        return WrapOperationResult(target.client_name, target.path, False, False, "")

    raw_before, data = load_structured_config(target)
    updated = copy.deepcopy(data)
    wrapped_names: list[str] = []

    for _scope, srv_map in _iter_server_maps(target, updated, workspace=workspace):
        for srv_name, cfg in srv_map.items():
            if not isinstance(cfg, dict):
                continue
            cmd = str(cfg.get("command") or "").strip()
            args = [str(a) for a in (cfg.get("args") or [])]
            if not cmd or _is_already_wrapped(cmd, args):
                continue
            cfg["command"] = toollens_bin
            cfg["args"] = ["proxy", "--server-name", str(srv_name), "--policy", policy, "--", cmd, *args]
            wrapped_names.append(str(srv_name))

    if not wrapped_names:
        return WrapOperationResult(target.client_name, target.path, False, False, "")

    after_text = (
        dump_toml(updated)
        if target.fmt == "toml"
        else json.dumps(updated, indent=2, ensure_ascii=False) + "\n"
    )
    diff = "".join(
        difflib.unified_diff(
            raw_before.splitlines(keepends=True),
            after_text.splitlines(keepends=True),
            fromfile=f"a/{target.path.name}",
            tofile=f"b/{target.path.name}",
        )
    )
    backup_path = None
    if apply:
        backup_path = create_backup(target.path)
        atomic_write_bytes(target.path, after_text.encode("utf-8"))

    return WrapOperationResult(
        client_name=target.client_name,
        path=target.path,
        changed=True,
        applied=apply,
        diff=diff,
        backup_path=backup_path,
        wrapped_servers=wrapped_names,
    )


def unwrap_client_config(
    target: ClientConfigTarget,
    *,
    apply: bool = True,
    workspace: Path | None = None,
) -> WrapOperationResult:
    """1-click restore from latest timestamped backup, or structurally unwrap commands."""
    if not target.path.is_file():
        return WrapOperationResult(target.client_name, target.path, False, False, "")

    raw_before = read_text_utf8_sig(target.path)
    latest_bak = find_latest_backup(target.path)
    if latest_bak is not None:
        bak_bytes = latest_bak.read_bytes()
        diff = "".join(
            difflib.unified_diff(
                raw_before.splitlines(keepends=True),
                bak_bytes.decode("utf-8-sig", errors="replace").splitlines(keepends=True),
                fromfile=f"a/{target.path.name}",
                tofile=f"b/{target.path.name} (backup)",
            )
        )
        if apply:
            atomic_write_bytes(target.path, bak_bytes)
            latest_bak.unlink(missing_ok=True)
        return WrapOperationResult(
            client_name=target.client_name,
            path=target.path,
            changed=True,
            applied=apply,
            diff=diff,
            backup_path=latest_bak,
            restored_from_backup=True,
        )

    _, data = load_structured_config(target)
    updated = copy.deepcopy(data)
    restored_names: list[str] = []
    for _scope, srv_map in _iter_server_maps(target, updated, workspace=workspace):
        for srv_name, cfg in srv_map.items():
            if not isinstance(cfg, dict):
                continue
            unwrapped = _unwrap_command(str(cfg.get("command") or "").strip(), [str(a) for a in (cfg.get("args") or [])])
            if unwrapped is not None:
                cfg["command"], cfg["args"] = unwrapped
                restored_names.append(str(srv_name))

    if not restored_names:
        return WrapOperationResult(target.client_name, target.path, False, False, "")

    after_text = (
        dump_toml(updated)
        if target.fmt == "toml"
        else json.dumps(updated, indent=2, ensure_ascii=False) + "\n"
    )
    diff = "".join(
        difflib.unified_diff(
            raw_before.splitlines(keepends=True),
            after_text.splitlines(keepends=True),
            fromfile=f"a/{target.path.name}",
            tofile=f"b/{target.path.name}",
        )
    )
    if apply:
        atomic_write_bytes(target.path, after_text.encode("utf-8"))
    return WrapOperationResult(
        client_name=target.client_name,
        path=target.path,
        changed=True,
        applied=apply,
        diff=diff,
        wrapped_servers=restored_names,
    )
