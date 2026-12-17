"""Software Composition Analysis (SCA) and unpinned MCP runner checker."""

from __future__ import annotations

import json
import re
import tomllib
from dataclasses import dataclass, field
from pathlib import Path

from toollens.analyzers.static_ast import DEFAULT_EXCLUDED_DIRS
from toollens.core.config import read_text_utf8_sig
from toollens.core.models import EvidenceTier, Finding, Severity
from toollens.core.rules import scan_text_with_rules
from toollens.core.scoring import deduplicate_findings

_UNPINNED_SPEC_RE = re.compile(r"^(?:\*|latest|>=?\s*0(?:\.0)*|git\+http://|http://)", re.IGNORECASE)
_SUSPICIOUS_SCRIPT_RE = re.compile(
    r"(?:curl\s+[^\n|]+\|\s*(?:sh|bash)|wget\s+[^\n|]+\|\s*(?:sh|bash)|"
    r"(?:irm|iwr)\s+[^\n|]+\|\s*(?:iex|Invoke-Expression)|"
    r"powershell(?:\.exe)?\s+[^\n]*-enc(?:odedcommand)?\b|"
    r"\bnode\s+-e\b|\beval\s*\()",
    re.IGNORECASE,
)
_LIFECYCLE_KEYS = frozenset({"preinstall", "install", "postinstall", "prepare", "preuninstall"})
_MCP_CONFIG_NAMES = frozenset({"mcp.json", ".mcp.json", "claude_desktop_config.json"})


@dataclass(slots=True)
class SCAResult:
    """Findings and counts from dependency manifest and runner inspection."""

    findings: list[Finding] = field(default_factory=list)
    files_scanned: int = 0
    dependencies_checked: int = 0
    scanned_paths: list[str] = field(default_factory=list)


def _sca_finding(
    *,
    rule_id: str,
    owasp_mcp: str,
    title: str,
    title_tr: str,
    description: str,
    description_tr: str,
    remediation: str,
    remediation_tr: str,
    severity: Severity,
    location: str,
    evidence: str,
    tier: EvidenceTier = EvidenceTier.SIGNATURE,
) -> Finding:
    return Finding(
        rule_id=rule_id,
        owasp_mcp=owasp_mcp,
        title=title,
        title_tr=title_tr,
        description=description,
        description_tr=description_tr,
        remediation=remediation,
        remediation_tr=remediation_tr,
        severity=severity,
        evidence_tier=tier,
        location=location,
        evidence=evidence[:80],
    )


def _scan_package_json(path: Path, loc: str) -> tuple[list[Finding], int]:
    findings: list[Finding] = []
    deps_checked = 0
    try:
        data = json.loads(read_text_utf8_sig(path))
    except Exception:
        return findings, deps_checked
    if not isinstance(data, dict):
        return findings, deps_checked

    scripts = data.get("scripts") or {}
    if isinstance(scripts, dict):
        for s_name, cmd in scripts.items():
            if not isinstance(cmd, str):
                continue
            findings.extend(scan_text_with_rules(cmd, location=f"{loc}#scripts.{s_name}"))
            if s_name in _LIFECYCLE_KEYS and _SUSPICIOUS_SCRIPT_RE.search(cmd):
                findings.append(
                    _sca_finding(
                        rule_id="MCP05-LIFECYCLE-SCRIPT",
                        owasp_mcp="MCP05",
                        title="Suspicious Package Install Lifecycle Script",
                        title_tr="Şüpheli Paket Kurulum Yaşam Döngüsü Betiği",
                        description=f"npm lifecycle hook '{s_name}' runs remote or dynamic shell code.",
                        description_tr=f"npm '{s_name}' kancası uzak veya dinamik kabuk kodu çalıştırıyor.",
                        remediation="Remove remote pipe/eval execution from npm lifecycle scripts.",
                        remediation_tr="npm yaşam döngüsü betiklerinden uzak kabuk çalıştırmayı kaldırın.",
                        severity=Severity.CRITICAL,
                        location=f"{loc}#scripts.{s_name}",
                        evidence=cmd,
                    )
                )

    for section in ("dependencies", "devDependencies", "optionalDependencies"):
        block = data.get(section) or {}
        if not isinstance(block, dict):
            continue
        for pkg, spec in block.items():
            deps_checked += 1
            if isinstance(spec, str) and _UNPINNED_SPEC_RE.match(spec.strip()):
                findings.append(
                    _sca_finding(
                        rule_id="MCP04-UNPINNED-DEP",
                        owasp_mcp="MCP04",
                        title="Unpinned or Insecure Package Dependency",
                        title_tr="Sabitlenmemiş veya Güvensiz Paket Bağımlılığı",
                        description=f"Dependency '{pkg}' uses unpinned or insecure specifier '{spec}'.",
                        description_tr=f"'{pkg}' bağımlılığı sabitlenmemiş veya güvensiz '{spec}' belirteci kullanıyor.",
                        remediation="Pin dependencies to exact versions or verified integrity hashes.",
                        remediation_tr="Bağımlılıkları tam sürümlere veya doğrulanmış bütünlük özetlerine sabitleyin.",
                        severity=Severity.MEDIUM,
                        location=f"{loc}#{section}.{pkg}",
                        evidence=f"{pkg}: {spec}",
                    )
                )
    return findings, deps_checked


def _scan_pyproject(path: Path, loc: str) -> tuple[list[Finding], int]:
    findings: list[Finding] = []
    deps_checked = 0
    try:
        data = tomllib.loads(read_text_utf8_sig(path))
    except Exception:
        return findings, deps_checked

    project = data.get("project") or {}
    specs: list[str] = list(project.get("dependencies") or [])
    for group in (project.get("optional-dependencies") or {}).values():
        if isinstance(group, list):
            specs.extend(str(x) for x in group)

    for spec in specs:
        deps_checked += 1
        if "git+http://" in spec.lower() or "http://" in spec.lower() or spec.strip().endswith(("@main", "@master")):
            findings.append(
                _sca_finding(
                    rule_id="MCP04-UNPINNED-DEP",
                    owasp_mcp="MCP04",
                    title="Unpinned or Insecure Python Dependency",
                    title_tr="Sabitlenmemiş veya Güvensiz Python Bağımlılığı",
                    description=f"Dependency specifier '{spec}' is unpinned or uses plaintext HTTP.",
                    description_tr=f"'{spec}' bağımlılık tanımı sabitlenmemiş veya şifresiz HTTP kullanıyor.",
                    remediation="Pin git dependencies to immutable commit SHAs over HTTPS.",
                    remediation_tr="Git bağımlılıklarını HTTPS üzerinden değişmez commit SHA değerlerine sabitleyin.",
                    severity=Severity.MEDIUM,
                    location=loc,
                    evidence=spec,
                )
            )
    return findings, deps_checked


def _scan_go_mod(path: Path, loc: str) -> tuple[list[Finding], int]:
    findings: list[Finding] = []
    deps_checked = 0
    text = read_text_utf8_sig(path)
    for idx, line in enumerate(text.splitlines(), start=1):
        stripped = line.strip()
        if not stripped or stripped.startswith("//") or stripped.startswith(("module ", "go ", "require (", ")")):
            continue
        if stripped.startswith("require "):
            stripped = stripped[len("require ") :].strip()
        parts = stripped.split()
        if len(parts) >= 2 and ("/" in parts[0] or "." in parts[0]):
            deps_checked += 1
            if parts[1].lower() in ("latest", "main", "master") or "http://" in stripped.lower():
                findings.append(
                    _sca_finding(
                        rule_id="MCP04-UNPINNED-DEP",
                        owasp_mcp="MCP04",
                        title="Unpinned Go Module Dependency",
                        title_tr="Sabitlenmemiş Go Modül Bağımlılığı",
                        description=f"Go dependency '{parts[0]}' is not pinned to a release version.",
                        description_tr=f"Go bağımlılığı '{parts[0]}' kararlı bir sürüme sabitlenmemiş.",
                        remediation="Use exact semver tags verified via go.sum.",
                        remediation_tr="go.sum ile doğrulanan tam semver etiketleri kullanın.",
                        severity=Severity.MEDIUM,
                        location=f"{loc}:{idx}",
                        evidence=stripped,
                    )
                )
    return findings, deps_checked


def _scan_mcp_json(path: Path, loc: str) -> list[Finding]:
    findings: list[Finding] = []
    raw_text = read_text_utf8_sig(path)
    try:
        data = json.loads(raw_text)
    except Exception:
        return scan_text_with_rules(raw_text, location=loc)

    servers = data.get("mcpServers") or data.get("servers") or {}
    if not isinstance(servers, dict):
        return findings
    for srv_name, cfg in servers.items():
        if not isinstance(cfg, dict):
            continue
        cmd = str(cfg.get("command") or "")
        args = [str(a) for a in (cfg.get("args") or []) if isinstance(a, (str, int, float))]
        cmd_line = " ".join([cmd, *args]).strip()
        if cmd_line:
            findings.extend(scan_text_with_rules(cmd_line, location=f"{loc}#mcpServers.{srv_name}"))
        env_map = cfg.get("env")
        if isinstance(env_map, dict):
            for k, v in env_map.items():
                if isinstance(v, str):
                    findings.extend(scan_text_with_rules(f"{k}={v}", location=f"{loc}#mcpServers.{srv_name}.env.{k}"))
    return findings


def scan_sca(target_path: Path) -> SCAResult:
    """Scan manifests and MCP server configs for unpinned runners, deps, and lifecycle risks."""
    target = target_path.resolve()
    result = SCAResult()
    if not target.exists():
        return result

    candidates = [target] if target.is_file() else sorted(target.rglob("*"))
    for item in candidates:
        if not item.is_file():
            continue
        if target.is_dir():
            rel = item.relative_to(target)
            if any(part in DEFAULT_EXCLUDED_DIRS for part in rel.parts[:-1]):
                continue
            loc = str(rel)
        else:
            loc = item.name

        name = item.name.lower()
        if name == "package.json":
            result.files_scanned += 1
            result.scanned_paths.append(str(item.resolve()))
            f, c = _scan_package_json(item, loc)
            result.findings.extend(f)
            result.dependencies_checked += c
        elif name == "pyproject.toml":
            result.files_scanned += 1
            result.scanned_paths.append(str(item.resolve()))
            f, c = _scan_pyproject(item, loc)
            result.findings.extend(f)
            result.dependencies_checked += c
        elif name == "go.mod":
            result.files_scanned += 1
            result.scanned_paths.append(str(item.resolve()))
            f, c = _scan_go_mod(item, loc)
            result.findings.extend(f)
            result.dependencies_checked += c
        elif name in _MCP_CONFIG_NAMES:
            result.files_scanned += 1
            result.scanned_paths.append(str(item.resolve()))
            result.findings.extend(_scan_mcp_json(item, loc))

    result.findings = list(deduplicate_findings(result.findings))
    return result
