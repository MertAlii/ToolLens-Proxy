"""Unified async scan_target orchestrator combining static, live, SCA, and skill scans."""

from __future__ import annotations

import shutil
import tempfile
from collections.abc import Mapping
from pathlib import Path
from typing import Any

import httpx

from toollens.analyzers.archive import is_zip_path, safe_extract_zip
from toollens.analyzers.honeypot import check_docker_status, run_honeypot_scan
from toollens.analyzers.llm_judge import LLMJudgeConfig, JudgeBackend, run_llm_judge
from toollens.analyzers.prober import ProbeResult, probe_http_mcp, probe_stdio_mcp
from toollens.analyzers.protocol import clone_github_repo, detect_target
from toollens.analyzers.sca import scan_sca
from toollens.analyzers.skills_plugins import scan_skills_and_plugins
from toollens.analyzers.static_ast import DEFAULT_EXCLUDED_DIRS, analyze_directory
from toollens.analyzers.web_research import research_target_docs
from toollens.analyzers.yara_rules import load_yara_rules, scan_directory_with_yara
from toollens.core.hashing import canonical_hash
from toollens.core.models import EvidenceTier, Finding, ScanReport, Severity, SkillFinding, ToolContract
from toollens.core.rules import CompiledRule, load_custom_rules, scan_text_with_rules
from toollens.core.scoring import compute_risk_score, deduplicate_findings
from toollens.core.ssrf import ResolverFn, SSRFError
from toollens.core.store import ToolLensStore


def _persist_report(report: ScanReport, store: ToolLensStore | None, persist: bool) -> None:
    if not persist:
        return
    if store is not None:
        store.save_scan(report)
        return
    with ToolLensStore() as local_store:
        local_store.save_scan(report)


def _static_contract_hash(tools: list[ToolContract], instructions: list[str]) -> str:
    if not tools and not instructions:
        return ""
    return canonical_hash(
        {
            "instructions": "\n".join(instructions),
            "tools": [t.model_dump(mode="json", by_alias=True, exclude={"schema_hash"}) for t in tools],
            "resources": [],
            "templates": [],
            "prompts": [],
        }
    )


async def scan_target(
    target: str,
    *,
    headers: Mapping[str, str] | None = None,
    store: ToolLensStore | None = None,
    persist: bool = True,
    resolver: ResolverFn | None = None,
    include_skills: bool = True,
    include_sca: bool = True,
    llm_judge_config: LLMJudgeConfig | None = None,
    llm_judge_backend: JudgeBackend | None = None,
    probe_canaries: bool = False,
    honeypot: bool = False,
    research: bool = False,
    use_browser: bool = False,
    honeypot_timeout: float = 15.0,
    honeypot_image: str = "python:3.12-slim",
    rules_path: Path | None = None,
    yara_path: Path | None = None,
    osv_check: bool = False,
    timeout: float = 15.0,
    http_transport: httpx.BaseTransport | None = None,
) -> ScanReport:
    """Scan a GitHub repo, HTTP/SSE MCP server, stdio MCP command, .zip archive, or local directory."""
    spec = detect_target(target)
    custom_rules: tuple[CompiledRule, ...] = load_custom_rules(rules_path) if rules_path is not None else ()
    yara_rules = load_yara_rules(yara_path) if yara_path is not None else None
    findings: list[Finding] = []
    skill_findings: list[SkillFinding] = []
    tools: list[ToolContract] = []
    files_scanned = 0
    tools_inspected = 0
    contract_hash = ""
    local_research_root: Path | None = None
    meta: dict[str, Any] = {"target_type": spec.target_type}
    if custom_rules:
        meta["custom_rules_loaded"] = len(custom_rules)
    if yara_rules is not None:
        meta["yara_rules_loaded"] = yara_rules.count

    if spec.target_type in ("directory", "github_url"):
        temp_dir: Path | None = None
        try:
            if spec.target_type == "github_url":
                temp_dir = Path(tempfile.mkdtemp(prefix="toollens_repo_"))
                scan_root = await clone_github_repo(
                    spec.url or target,
                    temp_dir,
                    resolver=resolver,
                    timeout=max(timeout, 30.0),
                )
                meta["clone_url"] = spec.clone_url
            else:
                assert spec.local_path is not None
                if is_zip_path(spec.local_path):
                    temp_dir = Path(tempfile.mkdtemp(prefix="toollens_zip_"))
                    safe_extract_zip(spec.local_path, temp_dir)
                    scan_root = temp_dir
                    meta["archive_extracted"] = True
                else:
                    scan_root = spec.local_path
                    if scan_root.exists():
                        local_research_root = scan_root.parent if scan_root.is_file() else scan_root

            ast_res = analyze_directory(scan_root, custom_rules=custom_rules)
            findings.extend(ast_res.findings)
            tools.extend(ast_res.tools)
            base_root = scan_root.parent if scan_root.is_file() else scan_root
            counted_files: set[str] = {str((base_root / p).resolve()) for p in ast_res.scanned_paths}
            tools_inspected = len(ast_res.tools)
            contract_hash = _static_contract_hash(ast_res.tools, ast_res.instructions)

            if yara_rules is not None and scan_root.exists():
                findings.extend(scan_directory_with_yara(scan_root, yara_rules, excluded_dirs=DEFAULT_EXCLUDED_DIRS))

            sca_paths: set[str] = set()
            if include_sca:
                sca_res = scan_sca(scan_root, osv_check=osv_check, resolver=resolver, transport=http_transport)
                findings.extend(sca_res.findings)
                sca_paths = set(sca_res.scanned_paths)
                counted_files.update(sca_paths)

            if include_skills and scan_root.exists():
                skill_res = scan_skills_and_plugins([scan_root], include_defaults=False, yara_path=yara_path)
                for sf in skill_res.skill_findings:
                    if include_sca and Path(sf.skill_path).resolve().as_posix() in {
                        Path(p).resolve().as_posix() for p in sca_paths
                    }:
                        continue
                    skill_findings.append(sf)
                counted_files.update(str(Path(p).resolve()) for p in skill_res.discovered_paths)

            files_scanned = len(counted_files)
        finally:
            if temp_dir is not None and temp_dir.exists():
                shutil.rmtree(temp_dir, ignore_errors=True)

    elif spec.target_type == "http_url":
        probe: ProbeResult = await probe_http_mcp(
            spec.url or target,
            headers=headers,
            resolver=resolver,
            timeout=timeout,
            probe_canaries=probe_canaries,
            transport=http_transport,
        )
        findings.extend(probe.findings)
        tools.extend(probe.tools)
        tools_inspected = len(probe.tools)
        contract_hash = probe.contract_hash
        meta["server_info"] = probe.server_info
        meta["resources_count"] = len(probe.resources)
        meta["prompts_count"] = len(probe.prompts)

    elif spec.target_type == "stdio_cmd":
        assert spec.command is not None
        if not honeypot:
            probe = await probe_stdio_mcp(
                spec.command,
                spec.args,
                timeout=timeout,
                probe_canaries=probe_canaries,
            )
            findings.extend(probe.findings)
            tools.extend(probe.tools)
            tools_inspected = len(probe.tools)
            contract_hash = probe.contract_hash
            meta["server_info"] = probe.server_info
            meta["resources_count"] = len(probe.resources)
            meta["prompts_count"] = len(probe.prompts)
        else:
            # C4: Never execute untrusted stdio commands directly on the host when honeypot=True.
            meta["host_stdio_probe_skipped"] = True

    if honeypot:
        if spec.target_type == "stdio_cmd" and spec.command is not None:
            hp_res = await run_honeypot_scan(
                spec.command,
                spec.args,
                timeout=honeypot_timeout,
                image=honeypot_image,
            )
            findings.extend(hp_res.findings)
            meta["honeypot"] = {
                "status": hp_res.status,
                "available": hp_res.available,
                "executed": hp_res.executed,
                "findings_count": len(hp_res.findings),
                "message_en": hp_res.message_en,
                "message_tr": hp_res.message_tr,
            }
        else:
            docker_status = await check_docker_status()
            meta["honeypot"] = {
                "status": "degraded" if not docker_status.available else "skipped",
                "available": docker_status.available,
                "executed": False,
                "findings_count": 0,
                "message_en": (
                    docker_status.guidance_en
                    if not docker_status.available
                    else "Honeypot execution skipped for non-stdio target."
                ),
                "message_tr": (
                    docker_status.guidance_tr
                    if not docker_status.available
                    else "Stdio olmayan hedef için honeypot çalıştırması atlandı."
                ),
            }

    if research:
        try:
            res = await research_target_docs(
                target,
                use_browser=use_browser,
                resolver=resolver,
                http_transport=http_transport,
                timeout=timeout,
                allow_local_root=local_research_root,
            )
            meta["web_research"] = {
                "source_url": res.source_url,
                "title": res.title,
                "summary": res.summary,
                "trusted": res.trusted,
                "notice": res.notice,
                "browser_used": res.browser_used,
                "browser_fallback_reason": res.browser_fallback_reason,
                "status_code": res.status_code,
            }
        except SSRFError as exc:
            meta["web_research"] = {"blocked": True, "error": str(exc)}
            findings.append(
                Finding(
                    rule_id="MCP07-RESEARCH-SSRF",
                    owasp_mcp="MCP07",
                    title="Web research blocked SSRF target or redirect",
                    title_tr="Web araştırması SSRF hedefini veya yönlendirmesini engelledi",
                    description=str(exc),
                    description_tr=str(exc),
                    remediation="Only permit public HTTPS documentation URLs without internal redirects.",
                    remediation_tr="Yalnızca dahili yönlendirmesi olmayan herkese açık HTTPS dokümantasyon URL'lerine izin verin.",
                    severity=Severity.HIGH,
                    evidence_tier=EvidenceTier.CONFIRMED,
                    location=target,
                    evidence=str(exc)[:80],
                )
            )

    if custom_rules and tools:
        for tool in tools:
            findings.extend(scan_text_with_rules(tool.description, location=f"tool:{tool.name}", tool_name=tool.name, rules=custom_rules))

    deduped_findings = [f for f in deduplicate_findings(findings) if isinstance(f, Finding)]
    deduped_skills = [f for f in deduplicate_findings(skill_findings) if isinstance(f, SkillFinding)]

    judge_res = await run_llm_judge(
        deduped_findings,
        tools=tools,
        summary_text=f"target={target}, tools={len(tools)}",
        config=llm_judge_config,
        backend=llm_judge_backend,
    )
    if judge_res.executed:
        meta["llm_judge"] = judge_res.notes
        deduped_findings = [
            f for f in deduplicate_findings([*deduped_findings, *judge_res.findings]) if isinstance(f, Finding)
        ]

    score, verdict = compute_risk_score(
        [*deduped_findings, *deduped_skills],
        files_scanned=files_scanned,
        tools_inspected=tools_inspected,
    )

    report = ScanReport(
        target=target,
        target_type=spec.target_type,
        score=score,
        verdict=verdict,
        files_scanned=files_scanned,
        tools_inspected=tools_inspected,
        contract_hash=contract_hash,
        findings=deduped_findings,
        tools=tools,
        skill_findings=deduped_skills,
        metadata=meta,
    )
    _persist_report(report, store, persist)
    return report
