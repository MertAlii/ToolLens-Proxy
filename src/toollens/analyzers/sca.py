"""Software Composition Analysis (SCA) and unpinned MCP runner checker."""

from __future__ import annotations

import json
import re
import tomllib
from collections.abc import Sequence
from dataclasses import dataclass, field
from pathlib import Path

import httpx

from toollens.analyzers.static_ast import DEFAULT_EXCLUDED_DIRS
from toollens.core.config import read_text_utf8_sig
from toollens.core.models import EvidenceTier, Finding, Severity
from toollens.core.rules import scan_text_with_rules
from toollens.core.scoring import deduplicate_findings
from toollens.core.ssrf import ResolverFn, SSRFError, safe_fetch, safe_http_client, validate_url

OSV_BATCH_URL = "https://api.osv.dev/v1/querybatch"
_EXACT_SEMVER_RE = re.compile(r"^v?(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)$")
_REQ_PIN_RE = re.compile(r"^([A-Za-z0-9_.-]+)(?:\[[^\]]+\])?\s*==\s*([^\s;,#]+)")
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


def _unpinned_finding(title: str, title_tr: str, desc: str, desc_tr: str, location: str, evidence: str) -> Finding:
    return _sca_finding(
        rule_id="MCP04-UNPINNED-DEP", owasp_mcp="MCP04", title=title, title_tr=title_tr,
        description=desc, description_tr=desc_tr,
        remediation="Pin dependencies to exact versions or immutable commit SHAs over HTTPS.",
        remediation_tr="Bağımlılıkları HTTPS üzerinden tam sürümlere veya değişmez commit SHA değerlerine sabitleyin.",
        severity=Severity.MEDIUM, location=location, evidence=evidence,
    )


def _collect_workspace_package_names(root_pkg_json: Path) -> frozenset[str]:
    """Collect local npm/yarn monorepo workspace package names declared in package.json."""
    names: set[str] = set()
    try:
        data = json.loads(read_text_utf8_sig(root_pkg_json))
    except Exception:
        return frozenset()
    if not isinstance(data, dict):
        return frozenset()
    ws = data.get("workspaces")
    patterns: list[str] = []
    if isinstance(ws, list):
        patterns = [str(p).strip() for p in ws if isinstance(p, str)]
    elif isinstance(ws, dict) and isinstance(ws.get("packages"), list):
        patterns = [str(p).strip() for p in ws["packages"] if isinstance(p, str)]
    base = root_pkg_json.parent
    for pat in patterns:
        if not pat or pat.startswith("!"):
            continue
        for match_dir in base.glob(pat):
            if not match_dir.is_dir():
                continue
            pkg_file = match_dir / "package.json"
            if not pkg_file.is_file():
                continue
            try:
                pkg_data = json.loads(read_text_utf8_sig(pkg_file))
            except Exception:
                continue
            if isinstance(pkg_data, dict) and isinstance(pkg_data.get("name"), str) and pkg_data["name"].strip():
                names.add(pkg_data["name"].strip())
    return frozenset(names)


def _scan_package_json(
    path: Path, loc: str, workspace_pkgs: frozenset[str] = frozenset()
) -> tuple[list[Finding], int, list[tuple[str, str, str]]]:
    findings: list[Finding] = []
    deps_checked = 0
    pkgs: list[tuple[str, str, str]] = []
    try:
        data = json.loads(read_text_utf8_sig(path))
    except Exception:
        return findings, deps_checked, pkgs
    if not isinstance(data, dict):
        return findings, deps_checked, pkgs

    scripts = data.get("scripts") or {}
    if isinstance(scripts, dict):
        for s_name, cmd in scripts.items():
            if not isinstance(cmd, str):
                continue
            script_hits = scan_text_with_rules(cmd, location=f"{loc}#scripts.{s_name}")
            if s_name not in _LIFECYCLE_KEYS:
                script_hits = [f for f in script_hits if f.rule_id != "MCP04-UNPINNED-RUNNER"]
            findings.extend(script_hits)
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
            if isinstance(spec, str):
                s_clean = spec.strip()
                if m := _EXACT_SEMVER_RE.match(s_clean):
                    pkgs.append(("npm", str(pkg), m.group(1)))
                if section != "devDependencies" and _UNPINNED_SPEC_RE.match(s_clean):
                    if s_clean == "*" and str(pkg) in workspace_pkgs:
                        continue
                    findings.append(_unpinned_finding(
                        "Unpinned or Insecure Package Dependency", "Sabitlenmemiş veya Güvensiz Paket Bağımlılığı",
                        f"Dependency '{pkg}' uses unpinned or insecure specifier '{spec}'.",
                        f"'{pkg}' bağımlılığı sabitlenmemiş veya güvensiz '{spec}' belirteci kullanıyor.",
                        f"{loc}#{section}.{pkg}", f"{pkg}: {spec}",
                    ))
    return findings, deps_checked, pkgs


def _scan_pyproject(path: Path, loc: str) -> tuple[list[Finding], int, list[tuple[str, str, str]]]:
    findings, deps_checked, pkgs = [], 0, []
    try:
        data = tomllib.loads(read_text_utf8_sig(path))
    except Exception:
        return findings, deps_checked, pkgs

    project = data.get("project") or {}
    specs: list[str] = list(project.get("dependencies") or [])
    for group in (project.get("optional-dependencies") or {}).values():
        if isinstance(group, list):
            specs.extend(str(x) for x in group)

    for spec in specs:
        deps_checked += 1
        if m := _REQ_PIN_RE.match(spec.strip()):
            pkgs.append(("PyPI", m.group(1), m.group(2)))
        if "git+http://" in spec.lower() or "http://" in spec.lower() or spec.strip().endswith(("@main", "@master")):
            findings.append(_unpinned_finding(
                "Unpinned or Insecure Python Dependency", "Sabitlenmemiş veya Güvensiz Python Bağımlılığı",
                f"Dependency specifier '{spec}' is unpinned or uses plaintext HTTP.",
                f"'{spec}' bağımlılık tanımı sabitlenmemiş veya şifresiz HTTP kullanıyor.", loc, spec,
            ))
    return findings, deps_checked, pkgs


def _scan_go_mod(path: Path, loc: str) -> tuple[list[Finding], int, list[tuple[str, str, str]]]:
    findings, deps_checked, pkgs = [], 0, []
    for idx, line in enumerate(read_text_utf8_sig(path).splitlines(), start=1):
        stripped = line.strip()
        if not stripped or stripped.startswith("//") or stripped.startswith(("module ", "go ", "require (", ")")):
            continue
        if stripped.startswith("require "):
            stripped = stripped[len("require ") :].strip()
        parts = stripped.split()
        if len(parts) >= 2 and ("/" in parts[0] or "." in parts[0]):
            deps_checked += 1
            if parts[1].startswith("v"):
                pkgs.append(("Go", parts[0], parts[1]))
            if parts[1].lower() in ("latest", "main", "master") or "http://" in stripped.lower():
                findings.append(_unpinned_finding(
                    "Unpinned Go Module Dependency", "Sabitlenmemiş Go Modül Bağımlılığı",
                    f"Go dependency '{parts[0]}' is not pinned to a release version.",
                    f"Go bağımlılığı '{parts[0]}' kararlı bir sürüme sabitlenmemiş.", f"{loc}:{idx}", stripped,
                ))
    return findings, deps_checked, pkgs


def _scan_requirements_txt(path: Path, loc: str) -> tuple[list[Finding], int, list[tuple[str, str, str]]]:
    findings, deps_checked, pkgs = [], 0, []
    for idx, raw_line in enumerate(read_text_utf8_sig(path).splitlines(), start=1):
        line = raw_line.split("#", 1)[0].strip()
        if not line or line.startswith(("-", "--")):
            continue
        deps_checked += 1
        if m := _REQ_PIN_RE.match(line):
            pkgs.append(("PyPI", m.group(1), m.group(2)))
        if "git+http://" in line.lower() or "http://" in line.lower() or line.endswith(("@main", "@master")):
            findings.append(_unpinned_finding(
                "Unpinned or Insecure Python Requirement", "Sabitlenmemiş veya Güvensiz Python Gereksinimi",
                f"Requirement '{line}' is unpinned or uses plaintext HTTP.",
                f"'{line}' gereksinimi sabitlenmemiş veya şifresiz HTTP kullanıyor.", f"{loc}:{idx}", line,
            ))
    return findings, deps_checked, pkgs


def _scan_package_lock(path: Path, loc: str) -> tuple[list[Finding], int, list[tuple[str, str, str]]]:
    findings, deps_checked, pkgs = [], 0, []
    try:
        data = json.loads(read_text_utf8_sig(path))
    except Exception:
        return findings, deps_checked, pkgs
    packages = data.get("packages") if isinstance(data, dict) else None
    if isinstance(packages, dict):
        for pkg_key, info in packages.items():
            if not pkg_key or not isinstance(info, dict):
                continue
            pkg_name = pkg_key.split("node_modules/")[-1]
            ver, resolved = str(info.get("version") or "").strip(), str(info.get("resolved") or "").strip()
            deps_checked += 1
            if pkg_name and ver:
                pkgs.append(("npm", pkg_name, ver))
            if resolved.lower().startswith("http://"):
                findings.append(_unpinned_finding(
                    "Insecure HTTP Registry URL in package-lock.json", "package-lock.json İçinde Güvensiz HTTP Kayıt URL'si",
                    f"Locked package '{pkg_name}' resolves over plaintext HTTP.",
                    f"Kilitli '{pkg_name}' paketi şifresiz HTTP üzerinden indiriliyor.", f"{loc}#{pkg_name}", resolved,
                ))
    return findings, deps_checked, pkgs


def _scan_cargo_toml(path: Path, loc: str) -> tuple[list[Finding], int, list[tuple[str, str, str]]]:
    findings, deps_checked, pkgs = [], 0, []
    try:
        data = tomllib.loads(read_text_utf8_sig(path))
    except Exception:
        return findings, deps_checked, pkgs

    for section in ("dependencies", "dev-dependencies", "build-dependencies"):
        block = data.get(section) or {}
        if not isinstance(block, dict):
            continue
        for crate, spec in block.items():
            deps_checked += 1
            ver, insecure = "", False
            if isinstance(spec, str):
                s = spec.strip()
                insecure = s == "*"
                if not insecure and (m := _EXACT_SEMVER_RE.match(s.lstrip("="))):
                    ver = m.group(1)
            elif isinstance(spec, dict):
                raw_v, git_url, branch = str(spec.get("version") or "").strip(), str(spec.get("git") or "").strip(), str(spec.get("branch") or "").strip().lower()
                insecure = raw_v == "*" or git_url.lower().startswith("http://") or branch in ("main", "master")
                if not insecure and (m := _EXACT_SEMVER_RE.match(raw_v.lstrip("="))):
                    ver = m.group(1)
            if ver:
                pkgs.append(("crates.io", str(crate), ver))
            if insecure:
                findings.append(_unpinned_finding(
                    "Unpinned or Insecure Rust Crate Dependency", "Sabitlenmemiş veya Güvensiz Rust Crate Bağımlılığı",
                    f"Crate '{crate}' uses wildcard, floating branch, or plaintext HTTP.",
                    f"'{crate}' paketi joker karakter, değişken dal veya şifresiz HTTP kullanıyor.",
                    f"{loc}#{section}.{crate}", f"{crate} = {spec}",
                ))
    return findings, deps_checked, pkgs


def query_osv_batch(
    packages: Sequence[tuple[str, str, str]],
    *,
    resolver: ResolverFn | None = None,
    transport: httpx.BaseTransport | None = None,
    timeout: float = 8.0,
) -> list[Finding]:
    """Query OSV.dev batch API for known CVEs (offline-safe: returns [] on network/SSRF error)."""
    unique = list(dict.fromkeys((eco, name, ver) for eco, name, ver in packages if eco and name and ver))[:200]
    if not unique:
        return []
    payload = {
        "queries": [{"package": {"ecosystem": eco, "name": name}, "version": ver} for eco, name, ver in unique]
    }
    try:
        validated = validate_url(OSV_BATCH_URL, resolver=resolver)
        with safe_http_client(follow_redirects=False, timeout=timeout, transport=transport) as client:
            resp = safe_fetch(
                validated,
                method="POST",
                client=client,
                resolver=resolver,
                headers={"Content-Type": "application/json", "Accept": "application/json"},
                json=payload,
            )
            resp.raise_for_status()
            body = resp.json()
    except (httpx.HTTPError, OSError, SSRFError, ValueError):
        return []

    results = body.get("results") if isinstance(body, dict) else None
    if not isinstance(results, list):
        return []
    findings: list[Finding] = []
    for (eco, name, ver), entry in zip(unique, results):
        vulns = entry.get("vulns") if isinstance(entry, dict) else None
        if not isinstance(vulns, list) or not vulns:
            continue
        vuln_ids = [str(v.get("id") or "OSV-UNKNOWN") for v in vulns if isinstance(v, dict)]
        if not vuln_ids:
            continue
        is_crit = any("CRITICAL" in str(v.get("database_specific", {})).upper() for v in vulns if isinstance(v, dict))
        findings.append(
            _sca_finding(
                rule_id="MCP04-OSV-VULN",
                owasp_mcp="MCP04",
                title=f"Known Vulnerable Dependency ({name}@{ver})",
                title_tr=f"Bilinen Güvenlik Açıklı Bağımlılık ({name}@{ver})",
                description=f"OSV.dev reported {len(vuln_ids)} advisory(s) for {eco} package {name}@{ver}: {', '.join(vuln_ids[:5])}.",
                description_tr=f"OSV.dev, {eco} paketi {name}@{ver} için {len(vuln_ids)} güvenlik bildirimi raporladı: {', '.join(vuln_ids[:5])}.",
                remediation=f"Upgrade {name} to a patched release without known OSV advisories.",
                remediation_tr=f"{name} paketini bilinen OSV açığı bulunmayan yamalı bir sürüme yükseltin.",
                severity=Severity.CRITICAL if is_crit else Severity.HIGH,
                location=f"osv:{eco}/{name}@{ver}",
                evidence=", ".join(vuln_ids[:4]),
            )
        )
    return findings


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
                    if v.strip() == f"${{{k}}}":
                        continue
                    findings.extend(scan_text_with_rules(f"{k}={v}", location=f"{loc}#mcpServers.{srv_name}.env.{k}"))
    return findings


def scan_sca(
    target_path: Path,
    *,
    osv_check: bool = False,
    resolver: ResolverFn | None = None,
    transport: httpx.BaseTransport | None = None,
) -> SCAResult:
    """Scan manifests and MCP server configs for unpinned runners, deps, lifecycle risks, and optional OSV CVEs."""
    target = target_path.resolve()
    result = SCAResult()
    if not target.exists():
        return result

    pkgs: list[tuple[str, str, str]] = []
    candidates = [target] if target.is_file() else sorted(target.rglob("*"))
    workspace_pkgs: set[str] = set()
    if target.is_dir():
        for item in candidates:
            if not item.is_file() or item.name.lower() != "package.json":
                continue
            rel = item.relative_to(target)
            if any(part in DEFAULT_EXCLUDED_DIRS for part in rel.parts[:-1]):
                continue
            workspace_pkgs.update(_collect_workspace_package_names(item))
    elif target.name.lower() == "package.json":
        workspace_pkgs.update(_collect_workspace_package_names(target))
    ws_frozen = frozenset(workspace_pkgs)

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
        parser = None
        if name == "package.json":
            result.files_scanned += 1
            result.scanned_paths.append(str(item.resolve()))
            f, c, p = _scan_package_json(item, loc, workspace_pkgs=ws_frozen)
            result.findings.extend(f)
            result.dependencies_checked += c
            pkgs.extend(p)
            continue
        elif name == "package-lock.json":
            parser = _scan_package_lock
        elif name == "pyproject.toml":
            parser = _scan_pyproject
        elif name == "go.mod":
            parser = _scan_go_mod
        elif name == "cargo.toml":
            parser = _scan_cargo_toml
        elif name == "requirements.txt" or (name.startswith(("requirements-", "requirements_")) and name.endswith(".txt")):
            parser = _scan_requirements_txt

        if parser is not None:
            result.files_scanned += 1
            result.scanned_paths.append(str(item.resolve()))
            f, c, p = parser(item, loc)
            result.findings.extend(f)
            result.dependencies_checked += c
            pkgs.extend(p)
        elif name in _MCP_CONFIG_NAMES:
            result.files_scanned += 1
            result.scanned_paths.append(str(item.resolve()))
            result.findings.extend(_scan_mcp_json(item, loc))

    if osv_check and pkgs:
        result.findings.extend(query_osv_batch(pkgs, resolver=resolver, transport=transport))

    result.findings = list(deduplicate_findings(result.findings))
    return result
