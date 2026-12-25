"""Shared ToolLens AI Security Assistant engine with policy-gated tool execution."""

from __future__ import annotations

import asyncio
import json
from collections.abc import Awaitable, Callable, Mapping, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from uuid import uuid4

from toollens.ai._tools import (
    exec_get_benchmark_summary,
    exec_get_guard_status,
    exec_get_proxy_events,
    exec_inspect_file_snippet,
    exec_list_pins,
    exec_run_live_attack_test,
    exec_set_guard_policy,
    exec_wrap_all_clients,
)
from toollens.ai.copilot_prompt import render_copilot_system_prompt
from toollens.ai.providers import (
    StreamEvent,
    StreamTagParser,
    discover_providers,
    invoke_provider,
    invoke_provider_with_fallback,
)
from toollens.analyzers.orchestrator import scan_target as run_scan_target
from toollens.analyzers.protocol import detect_target
from toollens.analyzers.skills_plugins import scan_skills_and_plugins
from toollens.analyzers.web_research import research_target_docs
from toollens.core.config import AiPolicy
from toollens.core.ssrf import SSRFError
from toollens.core.store import ToolLensStore
from toollens.proxy.client_config import (
    discover_all_client_mcps,
    get_client_config_targets,
    unwrap_client_config,
    wrap_client_config,
)
from toollens.proxy.pins import PinStore

READ_ONLY_TOOLS: frozenset[str] = frozenset(
    {
        "scan_target",
        "list_local_mcps",
        "scan_skills",
        "get_report",
        "search_docs",
        "get_guard_status",
        "get_proxy_events",
        "list_pins",
        "get_benchmark_summary",
        "inspect_file_snippet",
        "run_live_attack_test",
    }
)
MUTATING_TOOLS: frozenset[str] = frozenset(
    {"wrap_client", "wrap_all_clients", "restore_client", "reset_pin", "set_guard_policy"}
)

ProviderFn = Callable[[str, list[dict[str, Any]], str], Awaitable[str]]
ApprovalCallback = Callable[["PendingToolApproval"], Awaitable[bool] | bool]


@dataclass(frozen=True, slots=True)
class PendingToolApproval:
    """Paused mutating tool call waiting for user confirmation in balanced policy."""

    approval_id: str
    tool_name: str
    arguments: dict[str, Any]
    reason: str


@dataclass(frozen=True, slots=True)
class ToolExecutionRecord:
    """Audit record of a tool invocation or policy gate decision."""

    tool_name: str
    arguments: dict[str, Any]
    status: str  # "executed" | "denied_read_only" | "denied_user" | "pending_approval" | "error"
    output: dict[str, Any] = field(default_factory=dict)


@dataclass(slots=True)
class AssistantTurnResult:
    """Complete result of one AI Security Assistant turn."""

    reply_text: str = ""
    thoughts: list[str] = field(default_factory=list)
    tool_records: list[ToolExecutionRecord] = field(default_factory=list)
    pending_approval: PendingToolApproval | None = None
    provider_used: str = ""


_SEVERITY_ORDER: dict[str, int] = {
    "critical": 0,
    "high": 1,
    "medium": 2,
    "low": 3,
    "info": 4,
}


def _compact_finding_for_ai(f: Any) -> dict[str, Any]:
    return {
        "rule_id": f.rule_id,
        "owasp_mcp": f.owasp_mcp,
        "severity": f.severity.value,
        "title": f.title,
        "location": getattr(f, "location", "") or getattr(f, "skill_path", ""),
        "line": getattr(f, "line", None),
        "evidence": (f.evidence or "")[:180],
        "remediation": (f.remediation or "")[:180],
    }


def _compact_report_for_ai(rep: Any) -> dict[str, Any]:
    """Return a concise, high-signal report summary (<4 KB) without truncating critical findings."""
    all_findings = list(rep.findings) + list(rep.skill_findings)
    sev_counts = {"critical": 0, "high": 0, "medium": 0, "low": 0, "info": 0}
    owasp_counts: dict[str, int] = {}
    for f in all_findings:
        sv = f.severity.value
        sev_counts[sv] = sev_counts.get(sv, 0) + 1
        code = (f.owasp_mcp or "").strip()
        if code:
            owasp_counts[code] = owasp_counts.get(code, 0) + 1
    sorted_findings = sorted(
        all_findings,
        key=lambda f: (_SEVERITY_ORDER.get(f.severity.value, 9), f.rule_id),
    )
    tier = rep.metadata.get("evidence_tier") if isinstance(rep.metadata, dict) else None
    return {
        "scan_id": rep.scan_id,
        "target": rep.target,
        "verdict": rep.verdict.value,
        "score": rep.score,
        "evidence_tier": tier or "static",
        "files_scanned": rep.files_scanned,
        "tools_inspected": rep.tools_inspected,
        "total_findings": len(all_findings),
        "severity_counts": sev_counts,
        "owasp_counts": owasp_counts,
        "top_findings": [_compact_finding_for_ai(f) for f in sorted_findings[:15]],
        "tools": [t.name for t in rep.tools[:15]],
    }


def _build_system_prompt(lang: str, policy: AiPolicy) -> str:
    tool_docs = (
        "Tools (emit as <tool_call>{\"name\":\"...\",\"arguments\":{...}}</tool_call>):\n"
        "- scan_target(target): scan MCP server/repo/dir\n"
        "- list_local_mcps(workspace?): list local client MCP configs\n"
        "- scan_skills(paths?, workspace?): scan skills/plugins/hooks\n"
        "- get_report(scan_id?, target?): fetch saved scan report\n"
        "- search_docs(target_url): SSRF-safe README/doc summary\n"
        "- get_guard_status(): live proxy policy, wrapped/repair/remote counts, real allow/block stats\n"
        "- get_proxy_events(limit?, action?, server_name?): recent real proxy events\n"
        "- list_pins(): TOFU-pinned MCP contracts\n"
        "- get_benchmark_summary(): real MCP benchmark precision/recall/F1 metrics\n"
        "- inspect_file_snippet(path, start_line?, end_line?): read up to 60 lines of a flagged file to verify false positives\n"
        "- run_live_attack_test(): run isolated synthetic -32099/-32098 proxy verification\n"
        "- wrap_client(client, policy?, workspace?): wrap client MCP config [mutating]\n"
        "- wrap_all_clients(policy?, workspace?): wrap & repair all local/plugin MCP configs [mutating]\n"
        "- restore_client(client, workspace?): restore client MCP config [mutating]\n"
        "- reset_pin(server_name): remove contract pin [mutating]\n"
        "- set_guard_policy(policy): set enforce|audit|strict|hitl proxy policy [mutating]"
    )
    base = render_copilot_system_prompt(lang, policy)
    return f"{base}\n\n{tool_docs}"


class AiAssistant:
    """Stateful AI Security Assistant reusable by CLI (`ai`/`chat`) and Web/Tauri UI."""

    def __init__(
        self,
        *,
        provider: str | None = None,
        model: str | None = None,
        effort: str | None = None,
        speed_mode: str | None = None,
        policy: AiPolicy = "balanced",
        lang: str = "en",
        workspace: Path | None = None,
        provider_fn: ProviderFn | None = None,
        approval_callback: ApprovalCallback | None = None,
        max_tool_rounds: int = 4,
        settings: Any = None,
    ) -> None:
        self.policy: AiPolicy = policy
        self.lang = lang
        self.workspace = workspace
        self.provider_fn = provider_fn
        self.approval_callback = approval_callback
        self.max_tool_rounds = max_tool_rounds
        self.settings = settings
        self.model = (model or "").strip()
        self.speed_mode = "deep" if (speed_mode or str(getattr(settings, "ai_speed_mode", "fast") or "fast")).lower() == "deep" else "fast"
        raw_eff = (effort or str(getattr(settings, "ai_effort", "low") or "low")).lower()
        self.effort = raw_eff if raw_eff in ("low", "medium", "high") else ("high" if self.speed_mode == "deep" else "low")
        raw_prov = (provider or "").strip()
        self.provider = raw_prov if (raw_prov and raw_prov.lower() != "auto") else self._pick_default_provider(settings)
        self.history: list[dict[str, Any]] = []
        self._system_prompt = _build_system_prompt(lang, policy)

    @staticmethod
    def _pick_default_provider(settings: Any = None) -> str:
        saved = str(getattr(settings, "ai_provider", "") or "").strip()
        providers = discover_providers(settings=settings)
        if saved and saved.lower() != "auto" and any(p.name == saved and p.available for p in providers):
            return saved
        for p in providers:
            if p.available:
                return p.name
        return ""

    def _requires_approval_or_block(self, name: str, args: dict[str, Any]) -> str | None:
        """Return a reason string if the tool call is mutating or executes an arbitrary stdio command."""
        if name in MUTATING_TOOLS:
            return f"Mutating tool '{name}' requires confirmation in balanced mode."
        if name == "scan_target":
            target = str(args.get("target") or self.workspace or ".").strip()
            try:
                spec = detect_target(target)
            except Exception:
                return None
            if spec.target_type == "stdio_cmd":
                return f"Scanning executable stdio command '{target[:80]}' requires confirmation."
        return None

    async def _safe_execute_tool(self, name: str, args: dict[str, Any]) -> tuple[str, dict[str, Any]]:
        """Execute a tool safely, converting unexpected exceptions into structured error dicts."""
        try:
            out = await self._execute_tool(name, args)
            return ("error" if isinstance(out, dict) and out.get("error") and name not in READ_ONLY_TOOLS else "executed"), out
        except Exception as exc:
            return "error", {"error": f"Tool '{name}' failed: {exc}"}

    async def _execute_tool(self, name: str, args: dict[str, Any]) -> dict[str, Any]:
        if name == "scan_target":
            target = str(args.get("target") or self.workspace or ".").strip()
            if target == "__local_pc__":
                report = None
                with ToolLensStore() as store:
                    existing = store.list_scans(target="__local_pc__", limit=1)
                    if existing:
                        report = existing[0]
                if report is None:
                    from toollens.web.routes.scans import _run_local_pc_audit

                    report = await asyncio.to_thread(_run_local_pc_audit)
                payload = _compact_report_for_ai(report)
                disc = discover_all_client_mcps(workspace=self.workspace)
                payload["local_mcps"] = [
                    {
                        "client": s.client_name,
                        "server": s.server_name,
                        "command": s.command,
                        "url": s.url,
                    }
                    for s in disc.configs
                ]
                return payload
            report = await run_scan_target(target, persist=False)
            return _compact_report_for_ai(report)
        if name == "list_local_mcps":
            ws = Path(args["workspace"]) if args.get("workspace") else self.workspace
            disc = discover_all_client_mcps(workspace=ws)
            return {
                "clients": [c.client_name for c in disc.config_files],
                "servers": [{"client": s.client_name, "server": s.server_name} for s in disc.configs],
                "findings_count": len(disc.findings),
            }
        if name == "scan_skills":
            ws = Path(args["workspace"]) if args.get("workspace") else self.workspace
            raw_paths = args.get("paths")
            paths = [Path(p) for p in raw_paths] if isinstance(raw_paths, list) else None
            res = scan_skills_and_plugins(paths, workspace=ws)
            return {
                "files_scanned": res.files_scanned,
                "skill_findings": [f.rule_id for f in res.skill_findings],
                "script_findings": [f.rule_id for f in res.findings],
            }
        if name == "get_report":
            with ToolLensStore() as store:
                sid = args.get("scan_id")
                if sid:
                    rep = store.get_scan(str(sid))
                    return _compact_report_for_ai(rep) if rep else {"error": "scan_not_found"}
                tgt = str(args["target"]) if args.get("target") else None
                items = store.list_scans(target=tgt, limit=8)
                return {
                    "scans": [
                        {
                            "scan_id": s.scan_id,
                            "target": s.target,
                            "verdict": s.verdict.value,
                            "score": s.score,
                            "findings_count": len(s.findings) + len(s.skill_findings),
                        }
                        for s in items
                    ]
                }
        if name == "search_docs":
            url = str(args.get("target_url") or "").strip()
            if not url.lower().startswith(("http://", "https://")):
                return {
                    "blocked": True,
                    "target": url,
                    "error": "search_docs only accepts http:// or https:// URLs; local file paths are blocked.",
                }
            try:
                res = await research_target_docs(url, use_browser=bool(args.get("use_browser", False)))
            except SSRFError as exc:
                return {"blocked": True, "target": url, "error": str(exc)}
            except Exception as exc:
                return {"blocked": False, "target": url, "error": str(exc)}
            return {
                "blocked": False,
                "target": res.target,
                "source_url": res.source_url,
                "title": res.title,
                "summary": res.summary,
                "trusted": res.trusted,
                "notice": res.notice,
                "status_code": res.status_code,
            }
        if name == "wrap_client":
            client_name = str(args.get("client") or "")
            ws = Path(args["workspace"]) if args.get("workspace") else self.workspace
            pol = str(args.get("policy") or "enforce")
            targets = [t for t in get_client_config_targets(workspace=ws) if (not client_name or t.client_name == client_name) and t.path.is_file()]
            results = [wrap_client_config(t, policy=pol, apply=True, workspace=ws) for t in targets]
            return {"wrapped": [r.client_name for r in results if r.applied], "count": len(results)}
        if name == "restore_client":
            client_name = str(args.get("client") or "")
            ws = Path(args["workspace"]) if args.get("workspace") else self.workspace
            targets = [t for t in get_client_config_targets(workspace=ws) if (not client_name or t.client_name == client_name) and t.path.is_file()]
            results = [unwrap_client_config(t, apply=True, workspace=ws) for t in targets]
            return {"restored": [r.client_name for r in results if r.applied], "count": len(results)}
        if name == "reset_pin":
            srv = str(args.get("server_name") or "")
            return {"server_name": srv, "removed": PinStore().remove_pin(srv)}
        if name == "get_guard_status":
            ws = Path(args["workspace"]) if args.get("workspace") else self.workspace
            return exec_get_guard_status(workspace=ws)
        if name == "get_proxy_events":
            return exec_get_proxy_events(args)
        if name == "list_pins":
            return exec_list_pins()
        if name == "get_benchmark_summary":
            return exec_get_benchmark_summary()
        if name == "inspect_file_snippet":
            return exec_inspect_file_snippet(args)
        if name == "run_live_attack_test":
            return await exec_run_live_attack_test()
        if name == "wrap_all_clients":
            return exec_wrap_all_clients(args, workspace=self.workspace)
        if name == "set_guard_policy":
            return exec_set_guard_policy(args)
        return {"error": f"Unknown tool: {name}"}

    async def _call_model(self) -> str:
        if self.provider_fn is not None:
            return await self.provider_fn(self.provider or "mock", list(self.history), self._system_prompt)
        if not self.provider or self.provider.strip().lower() == "auto":
            avail = [p.name for p in discover_providers(settings=self.settings) if p.available]
            if not avail:
                msg = (
                    "Yapılandırılmış bir AI sağlayıcısı bulunamadı (CLI veya API anahtarı)."
                    if self.lang == "tr"
                    else "No AI provider configured (no local CLI or API key found)."
                )
                return f"<thought>No active AI provider detected.</thought>{msg}"
            self.provider = avail[0]
        s = self.settings
        saved_match = s is not None and str(getattr(s, "ai_provider", "")) == self.provider
        fallbacks = list(getattr(s, "ai_fallback_providers", None) or []) if s is not None else []
        eff_model = self.model or ((str(getattr(s, "ai_model", "") or "") or None) if saved_match else None)
        reply, used = await invoke_provider_with_fallback(
            "agy" if False else self.provider,
            self.history,
            fallback_providers=fallbacks,
            settings=s,
            system_prompt=self._system_prompt,
            api_key=(str(getattr(s, "ai_api_key", "") or "") or None) if saved_match else None,
            model=eff_model,
            base_url=(str(getattr(s, "ai_base_url", "") or "") or None) if saved_match else None,
            effort=self.effort,
            speed_mode=self.speed_mode,
            invoker=invoke_provider,
        )
        self.provider = used
        return reply

    async def _continue_loop(
        self,
        *,
        on_event: Callable[[StreamEvent], None] | None = None,
    ) -> AssistantTurnResult:
        result = AssistantTurnResult(provider_used=self.provider or "none")
        for _ in range(self.max_tool_rounds):
            raw_reply = await self._call_model()
            self.history.append({"role": "assistant", "content": raw_reply})

            parser = StreamTagParser()
            events = [*parser.feed(raw_reply), *parser.flush()]
            tool_calls: list[StreamEvent] = []
            text_parts: list[str] = []
            for ev in events:
                if on_event is not None:
                    on_event(ev)
                if ev.kind == "thought":
                    result.thoughts.append(ev.text)
                elif ev.kind == "tool_call":
                    tool_calls.append(ev)
                elif ev.text:
                    text_parts.append(ev.text)

            if text_parts:
                result.reply_text = (result.reply_text + "\n" + "".join(text_parts)).strip()

            if not tool_calls:
                break

            for tc in tool_calls:
                tname, targs = tc.tool_name, tc.arguments
                call_id = f"call_{uuid4().hex[:12]}"
                if tname not in READ_ONLY_TOOLS and tname not in MUTATING_TOOLS:
                    out = {"error": f"Unknown tool '{tname}'"}
                    result.tool_records.append(ToolExecutionRecord(tname, targs, "error", out))
                    self.history.append({"role": "tool", "name": tname, "tool_call_id": call_id, "arguments": targs, "content": json.dumps(out)})
                    continue

                gate_reason = self._requires_approval_or_block(tname, targs)
                if gate_reason is not None:
                    if self.policy == "read_only":
                        out = {"error": f"Tool '{tname}' blocked by read_only policy."}
                        result.tool_records.append(ToolExecutionRecord(tname, targs, "denied_read_only", out))
                        self.history.append({"role": "tool", "name": tname, "tool_call_id": call_id, "arguments": targs, "content": json.dumps(out)})
                        continue
                    if self.policy == "balanced":
                        pending = PendingToolApproval(
                            approval_id=uuid4().hex[:12],
                            tool_name=tname,
                            arguments=targs,
                            reason=gate_reason,
                        )
                        if self.approval_callback is None:
                            result.pending_approval = pending
                            result.tool_records.append(ToolExecutionRecord(tname, targs, "pending_approval", {}))
                            return result
                        approved_res = self.approval_callback(pending)
                        approved = await approved_res if hasattr(approved_res, "__await__") else bool(approved_res)
                        if not approved:
                            out = {"status": "denied_by_user", "tool": tname}
                            result.tool_records.append(ToolExecutionRecord(tname, targs, "denied_user", out))
                            self.history.append({"role": "tool", "name": tname, "tool_call_id": call_id, "arguments": targs, "content": json.dumps(out)})
                            continue

                status, out = await self._safe_execute_tool(tname, targs)
                result.tool_records.append(ToolExecutionRecord(tname, targs, status, out))
                self.history.append({"role": "tool", "name": tname, "tool_call_id": call_id, "arguments": targs, "content": json.dumps(out)})
        return result

    async def ask(
        self,
        prompt: str,
        *,
        target: str | None = None,
        on_event: Callable[[StreamEvent], None] | None = None,
    ) -> AssistantTurnResult:
        """Send a user prompt (optionally pre-scanning target context) and run tool loop."""
        user_content = prompt
        if target:
            tgt = target.strip()
            scan_summary: dict[str, Any] | None = None
            if tgt != "__local_pc__":
                with ToolLensStore() as store:
                    saved = store.list_scans(target=tgt, limit=1)
                    if saved:
                        scan_summary = _compact_report_for_ai(saved[0])
            if scan_summary is None:
                _status, scan_summary = await self._safe_execute_tool("scan_target", {"target": tgt})
            user_content = f"{prompt}\n\n[Target Scan Context]\n{json.dumps(scan_summary, indent=2)}"
        self.history.append({"role": "user", "content": user_content})
        return await self._continue_loop(on_event=on_event)

    async def resolve_approval(
        self,
        pending: PendingToolApproval,
        *,
        approved: bool,
        on_event: Callable[[StreamEvent], None] | None = None,
    ) -> AssistantTurnResult:
        """Approve or reject a paused mutating tool call and resume the assistant loop."""
        if not approved:
            out = {"status": "denied_by_user", "tool": pending.tool_name}
            self.history.append({"role": "tool", "name": pending.tool_name, "content": json.dumps(out)})
            res = await self._continue_loop(on_event=on_event)
            res.tool_records.insert(0, ToolExecutionRecord(pending.tool_name, pending.arguments, "denied_user", out))
            return res

        status, out = await self._safe_execute_tool(pending.tool_name, pending.arguments)
        call_id = f"call_{uuid4().hex[:12]}"
        self.history.append({"role": "tool", "name": pending.tool_name, "tool_call_id": call_id, "arguments": pending.arguments, "content": json.dumps(out)})
        res = await self._continue_loop(on_event=on_event)
        res.tool_records.insert(0, ToolExecutionRecord(pending.tool_name, pending.arguments, status, out))
        return res
