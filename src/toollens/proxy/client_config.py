"""7-client MCP config discovery, security audit, diff preview, atomic wrap, and restore."""

from __future__ import annotations

import copy
import difflib
import json
import os
import re
from collections.abc import Mapping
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
    get_plugin_mcp_targets,
    is_already_wrapped as _is_already_wrapped,
    is_toollens_mcp_self as _is_toollens_mcp_self,
    load_structured_config,
    needs_wrapper_repair as _needs_wrapper_repair,
    resolve_toollens_command as _resolve_toollens_command,
    unwrap_command as _unwrap_command,
)

__all__ = [
    "ClientConfigTarget", "ClientDiscoveryResult", "PluginMcpEntry", "SUPPORTED_CLIENTS",
    "WrapOperationResult", "discover_all_client_mcps", "get_client_config_targets",
    "get_plugin_mcp_targets", "unwrap_all_clients", "unwrap_client_config", "wrap_client_config",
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
class PluginMcpEntry:
    """MCP server discovered inside an installed Antigravity or Claude plugin."""

    client_name: str
    plugin_name: str
    server_name: str
    command: str
    args: tuple[str, ...]
    url: str
    config_path: str
    wrapped: bool
    wrappable: bool


@dataclass(slots=True)
class ClientDiscoveryResult:
    """Discovered MCP server configs and security findings across 7 clients + plugins."""

    configs: list[ClientServerConfig] = field(default_factory=list)
    config_files: list[ClientConfigTarget] = field(default_factory=list)
    plugin_entries: list[PluginMcpEntry] = field(default_factory=list)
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
    elif target.servers_key != "servers" and isinstance(data.get("servers"), dict):
        maps.append(("global", data["servers"]))
    elif not maps and data and all(
        isinstance(v, dict) and any(k in v for k in ("command", "url", "serverUrl", "httpUrl"))
        for v in data.values()
    ):
        maps.append(("global", data))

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

        seen_names: set[str] = set()
        for scope, srv_map in _iter_server_maps(target, data, workspace=workspace):
            for srv_name, cfg in srv_map.items():
                if not isinstance(cfg, dict):
                    continue
                display_name = str(srv_name)
                if display_name in seen_names and scope.startswith("project:"):
                    proj_tag = Path(scope[8:]).name or scope[8:]
                    display_name = f"{srv_name}@{proj_tag}"
                seen_names.add(display_name)
                srv_cfg, srv_findings = _audit_server_entry(
                    client_name=target.client_name,
                    server_name=display_name,
                    cfg=cfg,
                    source_path=target.path,
                    home_dir=home_dir,
                )
                result.configs.append(srv_cfg)
                result.findings.extend(srv_findings)

    # Discover installed Antigravity & Claude plugin MCP configs as well.
    for plugin_name, p_target in get_plugin_mcp_targets(home_dir=home_dir):
        try:
            _raw, p_data = load_structured_config(p_target)
        except Exception:
            continue
        p_servers: dict[str, dict[str, Any]] = {}
        for _scope, srv_map in _iter_server_maps(p_target, p_data, workspace=workspace):
            for srv_name, cfg in srv_map.items():
                if isinstance(cfg, dict):
                    p_servers[str(srv_name)] = cfg
        for srv_name, cfg in p_servers.items():
            srv_cfg, srv_findings = _audit_server_entry(
                client_name=p_target.client_name,
                server_name=srv_name,
                cfg=cfg,
                source_path=p_target.path,
                home_dir=home_dir,
            )
            result.configs.append(srv_cfg)
            result.findings.extend(srv_findings)
            wrapped = _is_already_wrapped(srv_cfg.command, srv_cfg.args)
            result.plugin_entries.append(
                PluginMcpEntry(
                    client_name=p_target.client_name,
                    plugin_name=plugin_name,
                    server_name=srv_name,
                    command=srv_cfg.command,
                    args=srv_cfg.args,
                    url=srv_cfg.url,
                    config_path=str(p_target.path),
                    wrapped=wrapped,
                    wrappable=bool(srv_cfg.command or srv_cfg.url),
                )
            )

    if result.configs:
        graph = analyze_cross_server_graph(result.configs)
        result.graph_result = graph
        result.findings.extend(graph.findings)

    result.findings = [f for f in deduplicate_findings(result.findings) if isinstance(f, Finding)]
    return result


def _unwrap_remote_command(cmd: str, args: list[str]) -> str | None:
    if not _is_already_wrapped(cmd, args):
        return None
    for flag in ("--http-bridge", "--http-upstream"):
        if flag in args:
            idx = args.index(flag)
            return args[idx + 1] if idx + 1 < len(args) else None
    return None


def wrap_client_config(
    target: ClientConfigTarget,
    *,
    policy: str = "auto",
    apply: bool = False,
    toollens_bin: str | None = None,
    workspace: Path | None = None,
    include_remote: bool = False,
) -> WrapOperationResult:
    """Preview unified diff or atomically wrap stdio (and optional remote HTTP/SSE) MCP entries."""
    if not target.path.is_file():
        return WrapOperationResult(target.client_name, target.path, False, False, "")

    resolved_bin = toollens_bin if toollens_bin is not None else _resolve_toollens_command()
    raw_before, data = load_structured_config(target)
    updated = copy.deepcopy(data)
    wrapped_names: list[str] = []

    for scope, srv_map in _iter_server_maps(target, updated, workspace=workspace):
        for srv_name, cfg in srv_map.items():
            if not isinstance(cfg, dict):
                continue
            cmd = str(cfg.get("command") or "").strip()
            args = [str(a) for a in (cfg.get("args") or [])]
            namespaced = f"{target.client_name}:{srv_name}"
            if scope.startswith("project:"):
                proj_tag = Path(scope[8:]).name or scope[8:]
                namespaced = f"{target.client_name}:{proj_tag}:{srv_name}"
            if cmd:
                if _is_toollens_mcp_self(cmd, args):
                    if _needs_wrapper_repair(cmd, args) and resolved_bin != cmd:
                        cfg["command"] = resolved_bin
                        wrapped_names.append(str(srv_name))
                    continue
                if _is_already_wrapped(cmd, args):
                    if _needs_wrapper_repair(cmd, args) and resolved_bin != cmd:
                        cfg["command"] = resolved_bin
                        wrapped_names.append(str(srv_name))
                    continue
                cfg["command"] = resolved_bin
                cfg["args"] = ["proxy", "--server-name", namespaced, "--policy", policy, "--", cmd, *args]
                wrapped_names.append(str(srv_name))
            elif include_remote:
                remote_url = str(cfg.get("url") or cfg.get("serverUrl") or cfg.get("httpUrl") or "").strip()
                if not remote_url:
                    continue
                for k in ("url", "serverUrl", "httpUrl"):
                    cfg.pop(k, None)
                cfg["command"] = resolved_bin
                cfg["args"] = [
                    "proxy", "--http-bridge", remote_url,
                    "--server-name", namespaced, "--policy", policy,
                ]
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
        client_name=target.client_name, path=target.path, changed=True,
        applied=apply, diff=diff, backup_path=backup_path, wrapped_servers=wrapped_names,
    )


def unwrap_client_config(
    target: ClientConfigTarget,
    *,
    apply: bool = True,
    workspace: Path | None = None,
    restore_backup: bool = False,
) -> WrapOperationResult:
    """Surgically unwrap ToolLens proxy wrappers in-place (preserving edits), or restore raw .bak."""
    if not target.path.is_file():
        return WrapOperationResult(target.client_name, target.path, False, False, "")

    raw_before = read_text_utf8_sig(target.path)
    if restore_backup:
        latest_bak = find_latest_backup(target.path)
        if latest_bak is not None:
            bak_bytes = latest_bak.read_bytes()
            diff = "".join(difflib.unified_diff(
                raw_before.splitlines(keepends=True),
                bak_bytes.decode("utf-8-sig", errors="replace").splitlines(keepends=True),
                fromfile=f"a/{target.path.name}", tofile=f"b/{target.path.name} (backup)",
            ))
            if apply:
                atomic_write_bytes(target.path, bak_bytes)
                latest_bak.unlink(missing_ok=True)
            return WrapOperationResult(
                client_name=target.client_name, path=target.path, changed=True,
                applied=apply, diff=diff, backup_path=latest_bak, restored_from_backup=True,
            )

    _, data = load_structured_config(target)
    updated = copy.deepcopy(data)
    restored_names: list[str] = []
    for _scope, srv_map in _iter_server_maps(target, updated, workspace=workspace):
        for srv_name, cfg in srv_map.items():
            if not isinstance(cfg, dict):
                continue
            cmd_str = str(cfg.get("command") or "").strip()
            arg_list = [str(a) for a in (cfg.get("args") or [])]
            unwrapped = _unwrap_command(cmd_str, arg_list)
            if unwrapped is not None:
                cfg["command"], cfg["args"] = unwrapped
                restored_names.append(str(srv_name))
                continue
            remote_url = _unwrap_remote_command(cmd_str, arg_list)
            if remote_url is not None:
                cfg.pop("command", None)
                cfg.pop("args", None)
                cfg["url"] = remote_url
                restored_names.append(str(srv_name))

    if not restored_names:
        return WrapOperationResult(target.client_name, target.path, False, False, "")

    after_text = dump_toml(updated) if target.fmt == "toml" else json.dumps(updated, indent=2, ensure_ascii=False) + "\n"
    diff = "".join(difflib.unified_diff(
        raw_before.splitlines(keepends=True), after_text.splitlines(keepends=True),
        fromfile=f"a/{target.path.name}", tofile=f"b/{target.path.name}",
    ))
    if apply:
        atomic_write_bytes(target.path, after_text.encode("utf-8"))
    return WrapOperationResult(
        client_name=target.client_name, path=target.path, changed=True,
        applied=apply, diff=diff, wrapped_servers=restored_names,
    )


def unwrap_all_clients(
    *,
    home_dir: Path | None = None,
    appdata_dir: Path | None = None,
    workspace: Path | None = None,
    platform: str | None = None,
    overrides: Mapping[str, Path] | None = None,
    apply: bool = True,
    restore_backup: bool = False,
    include_plugins: bool = True,
) -> list[WrapOperationResult]:
    """Unwrap all discovered client configs and (optionally) wrapped plugin MCP configs."""
    targets = list(
        get_client_config_targets(
            home_dir=home_dir, appdata_dir=appdata_dir,
            workspace=workspace, platform=platform, overrides=overrides,
        )
    )
    if include_plugins:
        targets.extend(t for _, t in get_plugin_mcp_targets(home_dir=home_dir))
    return [
        unwrap_client_config(t, apply=apply, workspace=workspace, restore_backup=restore_backup)
        for t in targets
        if t.path.is_file()
    ]
