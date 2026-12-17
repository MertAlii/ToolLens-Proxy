"""Skill, plugin, hook, and rule discovery & security analyzer."""

from __future__ import annotations

import json
import os
import re
import tomllib
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from toollens.analyzers.metadata import inspect_text
from toollens.analyzers.static_ast import DEFAULT_EXCLUDED_DIRS, analyze_file
from toollens.core.config import read_text_utf8_sig
from toollens.core.models import EvidenceTier, Finding, Severity, SkillFinding
from toollens.core.rules import scan_text_with_rules
from toollens.core.scoring import deduplicate_findings

_RULE_FILES = frozenset(
    {
        "skill.md",
        "claude.md",
        "agents.md",
        ".cursorrules",
        ".windsurfrules",
        "copilot-instructions.md",
    }
)
_SCRIPT_SUFFIXES = frozenset({".py", ".pyw", ".js", ".mjs", ".cjs", ".jsx", ".ts", ".mts", ".cts", ".tsx", ".go"})
_SHELL_SUFFIXES = frozenset({".sh", ".bash", ".zsh", ".ps1", ".psm1", ".bat", ".cmd"})
_POWERSHELL_ENC_RE = re.compile(
    r"\b(?:powershell(?:\.exe)?|pwsh(?:\.exe)?)\b[^\n]*?\s-(?:e|en|enc|encodedcommand)\b",
    re.IGNORECASE,
)


@dataclass(slots=True)
class SkillScanResult:
    """Results from scanning AI agent skills, plugins, hooks, and rules."""

    skill_findings: list[SkillFinding] = field(default_factory=list)
    findings: list[Finding] = field(default_factory=list)
    files_scanned: int = 0
    discovered_paths: list[str] = field(default_factory=list)


def expand_plugin_vars(raw: str, *, plugin_root: Path | None = None, home_dir: Path | None = None) -> str:
    """Expand ${PLUGIN_ROOT}, ${CLAUDE_PLUGIN_ROOT}, and leading ~ in paths/commands."""
    if not raw:
        return ""
    out = raw
    root_str = str(plugin_root) if plugin_root else os.environ.get("PLUGIN_ROOT", "")
    if root_str:
        out = out.replace("${PLUGIN_ROOT}", root_str).replace("${CLAUDE_PLUGIN_ROOT}", root_str)
    home = str(home_dir or Path.home())
    if out.startswith("~/") or out.startswith("~\\"):
        out = home + out[1:]
    out = re.sub(r"(?<=[\s\"'=])~(?=[/\\])", lambda _m: home, out)
    return out


def _to_skill_finding(finding: Finding, skill_path: str, section: str = "") -> SkillFinding:
    return SkillFinding(
        rule_id=finding.rule_id,
        owasp_mcp=finding.owasp_mcp,
        skill_path=skill_path,
        section=section,
        title=finding.title,
        title_tr=finding.title_tr,
        description=finding.description,
        description_tr=finding.description_tr,
        remediation=finding.remediation,
        remediation_tr=finding.remediation_tr,
        severity=finding.severity,
        evidence_tier=finding.evidence_tier,
        line=finding.line,
        evidence=finding.evidence,
        metadata=finding.metadata,
    )


def _scan_command_or_text(
    text: str,
    *,
    skill_path: str,
    section: str,
    plugin_root: Path | None = None,
    home_dir: Path | None = None,
) -> list[SkillFinding]:
    expanded = expand_plugin_vars(text, plugin_root=plugin_root, home_dir=home_dir)
    out = [_to_skill_finding(f, skill_path, section) for f in inspect_text(expanded, location=skill_path)]
    for m in _POWERSHELL_ENC_RE.finditer(expanded):
        line = expanded.count("\n", 0, m.start()) + 1
        out.append(
            SkillFinding(
                rule_id="MCP05-ENCODED-POWERSHELL",
                owasp_mcp="MCP05",
                skill_path=skill_path,
                section=section,
                title="Encoded PowerShell Execution",
                title_tr="Kodlanmış PowerShell Çalıştırma",
                description="Invokes PowerShell with -EncodedCommand / -enc to obscure executed script.",
                description_tr="Çalıştırılan betiği gizlemek için -EncodedCommand / -enc ile PowerShell çağırıyor.",
                remediation="Inspect decoded script payloads and disallow encoded PowerShell flags.",
                remediation_tr="Çözümlenmiş betik yüklerini inceleyin ve kodlanmış PowerShell bayraklarını yasaklayın.",
                severity=Severity.CRITICAL,
                evidence_tier=EvidenceTier.SIGNATURE,
                line=line,
                evidence=m.group(0)[:80],
            )
        )
    return out


def _scan_markdown_or_shell(
    path: Path,
    *,
    plugin_root: Path | None = None,
    home_dir: Path | None = None,
) -> list[SkillFinding]:
    text = read_text_utf8_sig(path)
    return _scan_command_or_text(
        text,
        skill_path=str(path),
        section=path.name,
        plugin_root=plugin_root,
        home_dir=home_dir,
    )


def _scan_json_plugin_or_hooks(
    path: Path,
    *,
    plugin_root: Path | None = None,
    home_dir: Path | None = None,
) -> tuple[list[SkillFinding], list[Path]]:
    raw = read_text_utf8_sig(path)
    skill_findings: list[SkillFinding] = []
    referenced_scripts: list[Path] = []
    try:
        data = json.loads(raw)
    except Exception:
        skill_findings.extend(_scan_command_or_text(raw, skill_path=str(path), section="raw", plugin_root=plugin_root, home_dir=home_dir))
        return skill_findings, referenced_scripts

    if not isinstance(data, dict):
        return skill_findings, referenced_scripts

    # Scan hooks (Claude settings.json / hooks.json / plugin.json)
    hooks = data.get("hooks")
    if isinstance(hooks, dict):
        for event_name, entries in hooks.items():
            for cmd in _extract_hook_commands(entries):
                expanded = expand_plugin_vars(cmd, plugin_root=plugin_root or path.parent, home_dir=home_dir)
                skill_findings.extend(
                    _scan_command_or_text(
                        expanded,
                        skill_path=str(path),
                        section=f"hooks.{event_name}",
                        plugin_root=plugin_root or path.parent,
                        home_dir=home_dir,
                    )
                )
                for token in expanded.split():
                    cand = Path(token.strip("\"'"))
                    if cand.suffix.lower() in (_SCRIPT_SUFFIXES | _SHELL_SUFFIXES) and cand.is_file():
                        referenced_scripts.append(cand)

    # Scan mcpServers / servers entries
    servers = data.get("mcpServers") or data.get("servers") or {}
    if isinstance(servers, dict):
        for srv_name, cfg in servers.items():
            if not isinstance(cfg, dict):
                continue
            cmd = str(cfg.get("command") or "")
            args = [str(a) for a in (cfg.get("args") or []) if isinstance(a, (str, int, float))]
            line = expand_plugin_vars(" ".join([cmd, *args]).strip(), plugin_root=plugin_root or path.parent, home_dir=home_dir)
            if line:
                skill_findings.extend(
                    _scan_command_or_text(line, skill_path=str(path), section=f"mcpServers.{srv_name}", plugin_root=plugin_root, home_dir=home_dir)
                )
            env_map = cfg.get("env")
            if isinstance(env_map, dict):
                for k, v in env_map.items():
                    if isinstance(v, str):
                        skill_findings.extend(
                            _scan_command_or_text(f"{k}={v}", skill_path=str(path), section=f"mcpServers.{srv_name}.env", plugin_root=plugin_root, home_dir=home_dir)
                        )

    # Scan any raw string instructions/descriptions in plugin.json
    for key in ("description", "instructions", "systemPrompt"):
        val = data.get(key)
        if isinstance(val, str) and val.strip():
            skill_findings.extend(
                _scan_command_or_text(val, skill_path=str(path), section=key, plugin_root=plugin_root, home_dir=home_dir)
            )
    return skill_findings, referenced_scripts


def _extract_hook_commands(node: Any) -> Iterable[str]:
    if isinstance(node, str):
        yield node
    elif isinstance(node, list):
        for item in node:
            yield from _extract_hook_commands(item)
    elif isinstance(node, dict):
        cmd = node.get("command")
        if isinstance(cmd, str):
            yield cmd
        for k, v in node.items():
            if k != "command":
                yield from _extract_hook_commands(v)


def _scan_codex_toml(path: Path, *, home_dir: Path | None = None) -> list[SkillFinding]:
    raw = read_text_utf8_sig(path)
    out: list[SkillFinding] = []
    try:
        data = tomllib.loads(raw)
    except Exception:
        return _scan_command_or_text(raw, skill_path=str(path), section="config.toml", home_dir=home_dir)

    servers = data.get("mcp_servers") or data.get("mcpServers") or {}
    if isinstance(servers, dict):
        for srv_name, cfg in servers.items():
            if not isinstance(cfg, dict):
                continue
            cmd = str(cfg.get("command") or "")
            args = [str(a) for a in (cfg.get("args") or []) if isinstance(a, (str, int, float))]
            cmd_line = " ".join([cmd, *args]).strip()
            if cmd_line:
                out.extend(
                    _scan_command_or_text(cmd_line, skill_path=str(path), section=f"mcp_servers.{srv_name}", home_dir=home_dir)
                )
    for key in ("instructions", "developer_instructions", "model_instructions_file"):
        val = data.get(key)
        if isinstance(val, str) and val.strip():
            out.extend(_scan_command_or_text(val, skill_path=str(path), section=key, home_dir=home_dir))
    return out


def discover_skill_and_plugin_roots(
    *,
    home_dir: Path | None = None,
    workspace: Path | None = None,
) -> list[Path]:
    """Discover Antigravity, Claude, Codex, Cursor, Windsurf, and Copilot paths."""
    home = (home_dir or Path.home()).expanduser()
    candidates: list[Path] = [
        home / ".gemini" / "config" / "plugins",
        home / ".gemini" / "antigravity" / "skills",
        home / ".claude" / "plugins",
        home / ".claude" / "skills",
        home / ".claude" / "settings.json",
        home / ".claude" / "CLAUDE.md",
        home / ".codex" / "skills",
        home / ".codex" / "config.toml",
        home / ".codex" / "AGENTS.md",
    ]
    if workspace is not None:
        ws = workspace.expanduser()
        candidates.extend(
            [
                ws / "CLAUDE.md",
                ws / "AGENTS.md",
                ws / ".cursorrules",
                ws / ".cursor" / "rules",
                ws / ".windsurfrules",
                ws / ".github" / "copilot-instructions.md",
                ws / ".mcp.json",
                ws / "mcp.json",
            ]
        )
    return [p for p in candidates if p.exists()]


def _iter_scannable_files(root: Path) -> Iterable[Path]:
    if root.is_file():
        yield root
        return
    for item in sorted(root.rglob("*")):
        if not item.is_file():
            continue
        rel = item.relative_to(root)
        if any(part in DEFAULT_EXCLUDED_DIRS for part in rel.parts[:-1]):
            continue
        yield item


def _infer_plugin_root(file_path: Path) -> Path:
    for parent in file_path.parents:
        if (parent / "plugin.json").exists() or (parent / ".claude-plugin" / "plugin.json").exists():
            return parent
    return file_path.parent


def scan_skills_and_plugins(
    paths: Sequence[Path] | None = None,
    *,
    workspace: Path | None = None,
    home_dir: Path | None = None,
    include_defaults: bool | None = None,
) -> SkillScanResult:
    """Scan skill, plugin, hook, and rule files across Antigravity/Claude/Codex/Cursor/custom paths."""
    roots: list[Path] = [Path(p).expanduser() for p in (paths or []) if Path(p).expanduser().exists()]
    use_defaults = (paths is None) if include_defaults is None else include_defaults
    if use_defaults:
        roots.extend(discover_skill_and_plugin_roots(home_dir=home_dir, workspace=workspace))

    result = SkillScanResult()
    seen_files: set[Path] = set()
    extra_scripts: list[Path] = []

    for root in roots:
        for fpath in _iter_scannable_files(root):
            resolved = fpath.resolve()
            if resolved in seen_files:
                continue
            name = fpath.name.lower()
            suffix = fpath.suffix.lower()
            plugin_root = _infer_plugin_root(resolved)

            if name in _RULE_FILES or suffix == ".mdc" or suffix in _SHELL_SUFFIXES:
                seen_files.add(resolved)
                result.files_scanned += 1
                result.discovered_paths.append(str(resolved))
                result.skill_findings.extend(
                    _scan_markdown_or_shell(resolved, plugin_root=plugin_root, home_dir=home_dir)
                )
            elif name in ("plugin.json", "settings.json", "hooks.json", "mcp.json", ".mcp.json"):
                seen_files.add(resolved)
                result.files_scanned += 1
                result.discovered_paths.append(str(resolved))
                sf, refs = _scan_json_plugin_or_hooks(resolved, plugin_root=plugin_root, home_dir=home_dir)
                result.skill_findings.extend(sf)
                extra_scripts.extend(refs)
            elif name == "config.toml":
                seen_files.add(resolved)
                result.files_scanned += 1
                result.discovered_paths.append(str(resolved))
                result.skill_findings.extend(_scan_codex_toml(resolved, home_dir=home_dir))
            elif suffix in _SCRIPT_SUFFIXES:
                seen_files.add(resolved)
                result.files_scanned += 1
                result.discovered_paths.append(str(resolved))
                ast_res = analyze_file(resolved, root_dir=plugin_root)
                result.findings.extend(ast_res.findings)

    for script_path in extra_scripts:
        resolved = script_path.resolve()
        if resolved in seen_files or not resolved.is_file():
            continue
        seen_files.add(resolved)
        result.files_scanned += 1
        result.discovered_paths.append(str(resolved))
        if resolved.suffix.lower() in _SCRIPT_SUFFIXES:
            result.findings.extend(analyze_file(resolved, root_dir=resolved.parent).findings)
        else:
            result.skill_findings.extend(_scan_markdown_or_shell(resolved, home_dir=home_dir))

    result.skill_findings = list(deduplicate_findings(result.skill_findings))
    result.findings = list(deduplicate_findings(result.findings))
    return result
