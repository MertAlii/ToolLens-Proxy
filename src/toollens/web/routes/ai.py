"""AI Security Assistant provider discovery, SSE chat streaming, and approval confirmation."""

from __future__ import annotations

import asyncio
import json
import time
from collections.abc import AsyncIterator, Mapping, Sequence
from dataclasses import asdict
from typing import Any

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from toollens.ai.assistant import AiAssistant, AssistantTurnResult
from toollens.ai.discovery import check_provider, list_provider_models
from toollens.ai.providers import discover_providers
from toollens.core.config import AiPolicy
from toollens.core.i18n import resolve_lang
from toollens.core.store import ToolLensStore
from toollens.web.state import load_web_settings

router = APIRouter(prefix="/api/ai", tags=["ai"])


_SSE_HEARTBEAT_INTERVAL_S = 3.0
_ALLOWED_REF_KINDS = frozenset({"project", "mcp", "skill", "plugin"})


class AiChatRequest(BaseModel):
    """Payload for POST /api/ai/chat."""

    prompt: str = Field(..., min_length=1)
    provider: str | None = None
    model: str | None = None
    effort: str | None = None
    speed_mode: str | None = None
    policy: AiPolicy | None = None
    lang: str | None = None
    target: str | None = None
    page_context: str | None = None
    references: list[dict[str, Any]] = Field(default_factory=list)
    project_id: str | None = None
    session_id: str | None = None
    stream: bool = True


def _clean_ref_field(value: Any, max_len: int) -> str:
    return " ".join(str(value or "").split()).strip()[:max_len]


def format_user_references(references: Sequence[Mapping[str, Any]]) -> str:
    """Format @project / /skill / MCP / plugin references safely into a [USER_REFERENCES] block."""
    if not references:
        return ""
    lines: list[str] = []
    for raw in list(references)[:20]:
        if not isinstance(raw, Mapping):
            continue
        raw_kind = _clean_ref_field(raw.get("kind"), 24).lower()
        kind = raw_kind if raw_kind in _ALLOWED_REF_KINDS else "item"
        name = _clean_ref_field(raw.get("name"), 120)
        if not name:
            continue
        target = _clean_ref_field(raw.get("target"), 240)
        summary = _clean_ref_field(raw.get("summary"), 320)
        head = f"- [{kind}] {name}"
        if target:
            head += f" (target: {target})"
        if summary:
            head += f": {summary}"
        lines.append(head)
    if not lines:
        return ""
    return "[USER_REFERENCES]\n" + "\n".join(lines)


class AiSessionCreateRequest(BaseModel):
    """Payload for POST /api/ai/sessions."""

    project_id: str | None = None
    title: str = Field(default="New chat", max_length=120)


class AiTestRequest(BaseModel):
    """Payload for POST /api/ai/test."""

    provider: str = Field(..., min_length=1)
    model: str | None = None
    base_url: str | None = None
    api_key: str | None = None


class AiConfirmRequest(BaseModel):
    """Payload for POST /api/ai/confirm."""

    approval_id: str = Field(..., min_length=1)
    approved: bool


def _format_sse(event_name: str, payload: dict[str, Any]) -> str:
    return f"event: {event_name}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _summarize_tool_output(tool_name: str, status: str, output: Any) -> str:
    """Build a concise single-line human summary for tool_result SSE/JSON payloads."""
    if not isinstance(output, dict):
        return str(output)[:120] if output else status
    if output.get("error"):
        return str(output["error"])[:120]
    if tool_name == "list_local_mcps":
        servers = output.get("servers") or []
        fcount = output.get("findings_count", 0)
        return f"{len(servers)} servers · {fcount} findings"
    if tool_name in {"get_report", "scan_target"}:
        if "verdict" in output:
            score = output.get("score")
            total = output.get("total_findings", len(output.get("findings", [])))
            score_part = f"score {score}" if score is not None else "no score"
            return f"{output['verdict']} · {score_part} · {total} findings"
        if isinstance(output.get("scans"), list):
            return f"{len(output['scans'])} scans"
    if tool_name == "scan_skills":
        files = output.get("files_scanned", 0)
        total = len(output.get("skill_findings") or []) + len(output.get("script_findings") or [])
        return f"{files} files · {total} findings"
    if tool_name == "search_docs":
        if output.get("blocked"):
            return "blocked"
        return str(output.get("title") or output.get("source_url") or "ok")[:100]
    if tool_name == "wrap_client":
        wrapped = output.get("wrapped") or []
        return f"wrapped {len(wrapped)} client(s)"
    if tool_name == "restore_client":
        restored = output.get("restored") or []
        return f"restored {len(restored)} client(s)"
    if tool_name == "reset_pin":
        srv = output.get("server_name") or ""
        return f"pin removed: {srv}" if output.get("removed") else f"pin not found: {srv}"
    if tool_name == "get_guard_status":
        return f"{output.get('policy', 'enforce')} · {output.get('wrapped_servers_count', 0)}/{output.get('wrappable_servers_count', 0)} wrapped · {output.get('real_blocked_count', 0)} blocked"
    if tool_name == "get_proxy_events":
        return f"{len(output.get('events') or [])} proxy event(s)"
    if tool_name == "list_pins":
        return f"{output.get('count', len(output.get('pins') or []))} pinned contract(s)"
    if tool_name == "get_benchmark_summary":
        m = output.get("metrics") or output
        if isinstance(m, dict) and m.get("f1") is not None:
            return f"F1 {round(float(m['f1']) * 100, 1)}% · {m.get('total_cases', 0)} cases"
        return str(output.get("status") or "benchmark summary")
    if tool_name == "inspect_file_snippet":
        return f"{output.get('path', 'file')}:{output.get('start_line', 1)}-{output.get('end_line', 1)}"
    if tool_name == "run_live_attack_test":
        return "passed (-32099/-32098)" if output.get("passed") else "failed"
    if tool_name == "wrap_all_clients":
        return f"wrapped/repaired {len(output.get('wrapped_servers') or [])} server(s)"
    if tool_name == "set_guard_policy":
        return f"policy -> {output.get('policy', '?')}"
    return status


def _serialize_tool_records(res: AssistantTurnResult) -> list[dict[str, Any]]:
    return [
        {
            "tool_name": r.tool_name,
            "arguments": r.arguments,
            "status": r.status,
            "summary": _summarize_tool_output(r.tool_name, r.status, r.output),
            "output": r.output,
        }
        for r in res.tool_records
    ]


def _serialize_turn(res: AssistantTurnResult, *, session_id: str | None = None) -> dict[str, Any]:
    pending = (
        {
            "approval_id": res.pending_approval.approval_id,
            "tool_name": res.pending_approval.tool_name,
            "arguments": res.pending_approval.arguments,
            "reason": res.pending_approval.reason,
        }
        if res.pending_approval is not None
        else None
    )
    payload: dict[str, Any] = {
        "provider": res.provider_used,
        "thoughts": res.thoughts,
        "reply": res.reply_text,
        "tool_records": _serialize_tool_records(res),
        "pending_approval": pending,
    }
    if session_id is not None:
        payload["session_id"] = session_id
    return payload


def _ensure_session_and_hydrate(
    assistant: AiAssistant,
    *,
    session_id: str | None,
    project_id: str | None,
    prompt: str,
) -> str:
    """Resolve or create a chat session, hydrate prior turns, and store the user message."""
    with ToolLensStore() as store:
        if session_id and store.get_chat_session(session_id) is not None:
            sid = session_id
            for msg in store.get_chat_messages(sid, limit=40):
                role = str(msg.get("role") or "user")
                if role in ("user", "assistant"):
                    assistant.history.append({"role": role, "content": str(msg.get("content") or "")})
        else:
            title = " ".join(prompt.strip().split())[:60] or "New chat"
            created = store.create_chat_session(project_id=project_id, title=title, session_id=session_id)
            sid = str(created["id"])
        store.append_chat_message(session_id=sid, role="user", content=prompt.strip())
    return sid


def _persist_assistant_turn(session_id: str, res: AssistantTurnResult) -> None:
    thought_text = "\n\n".join(t.strip() for t in res.thoughts if t and t.strip())
    with ToolLensStore() as store:
        store.append_chat_message(
            session_id=session_id,
            role="assistant",
            content=res.reply_text,
            thought=thought_text,
            tool_calls=_serialize_tool_records(res),
        )


@router.get("/sessions")
async def list_ai_sessions(project_id: str | None = None, limit: int = 50) -> dict[str, Any]:
    """List persisted Copilot chat sessions, optionally filtered by project_id."""
    safe_limit = max(1, min(limit, 200))
    with ToolLensStore() as store:
        sessions = store.list_chat_sessions(project_id=project_id, limit=safe_limit)
    return {"sessions": sessions, "count": len(sessions)}


@router.post("/sessions")
async def create_ai_session(req: AiSessionCreateRequest) -> dict[str, Any]:
    """Create a new persisted Copilot chat session."""
    with ToolLensStore() as store:
        return store.create_chat_session(project_id=req.project_id, title=req.title)


@router.get("/sessions/{session_id}/messages")
async def get_ai_session_messages(session_id: str, limit: int = 200) -> dict[str, Any]:
    """Return ordered messages for a persisted Copilot chat session."""
    safe_limit = max(1, min(limit, 500))
    with ToolLensStore() as store:
        session = store.get_chat_session(session_id)
        if session is None:
            raise HTTPException(status_code=404, detail="Chat session not found")
        messages = store.get_chat_messages(session_id, limit=safe_limit)
    return {"session": session, "messages": messages, "count": len(messages)}


@router.delete("/sessions/{session_id}")
async def delete_ai_session(session_id: str) -> dict[str, Any]:
    """Delete a persisted Copilot chat session and its messages."""
    with ToolLensStore() as store:
        removed = store.delete_chat_session(session_id)
    if not removed:
        raise HTTPException(status_code=404, detail="Chat session not found")
    return {"deleted": True, "session_id": session_id}


def _build_fast_workspace_snapshot(*, target: str | None = None, project_id: str | None = None) -> str:
    """Build a compact <=1400 char snapshot of latest scan & guard state to avoid extra tool turns."""
    lines: list[str] = []
    try:
        with ToolLensStore() as store:
            rep = None
            if target:
                scans = store.list_scans(limit=10, target=target)
                if scans:
                    first = scans[0]
                    sid = first.get("scan_id") if isinstance(first, Mapping) else getattr(first, "scan_id", None)
                    rep = store.get_scan(str(sid)) if sid else (first if hasattr(first, "findings") else None)
            if rep is None and project_id:
                proj = store.get_project(project_id)
                if proj and proj.get("last_scan_id"):
                    rep = store.get_scan(str(proj["last_scan_id"]))
            if rep is None:
                recent = store.list_scans(limit=1)
                if recent:
                    first = recent[0]
                    sid = first.get("scan_id") if isinstance(first, Mapping) else getattr(first, "scan_id", None)
                    rep = store.get_scan(str(sid)) if sid else (first if hasattr(first, "findings") else None)
            if rep is not None:
                verdict = rep.verdict.value if hasattr(rep.verdict, "value") else str(rep.verdict)
                lines.append(f"Latest scan: target={rep.target} score={rep.score} verdict={verdict} findings={len(rep.findings)}")
                for f in list(rep.findings)[:6]:
                    sev = f.severity.value if hasattr(f.severity, "value") else str(f.severity)
                    lines.append(f"  - [{sev}] {f.rule_id} ({f.location}:{f.line or ''}): {str(f.title)[:90]}")
            if target == "__local_pc__":
                try:
                    from toollens.proxy.client_config import discover_all_client_mcps

                    disc = discover_all_client_mcps()
                    srv_labels = [f"{s.client_name}:{s.server_name}" for s in disc.configs[:12]]
                    if srv_labels:
                        lines.append(f"Local MCPs ({len(disc.configs)}): " + ", ".join(srv_labels))
                except Exception:
                    pass
            events = store.list_proxy_events(limit=30)
            real_blocks = sum(
                1 for e in events
                if (e.get("server_name") if isinstance(e, Mapping) else getattr(e, "server_name", "")) != "live-test-server"
                and (e.get("action") if isinstance(e, Mapping) else getattr(e, "action", "")) in ("block", "blocked")
            )
            lines.append(f"Live proxy: {len(events)} recent events, {real_blocks} real blocks")
    except Exception:
        return ""
    if not lines:
        return ""
    return "[LIVE_WORKSPACE_SNAPSHOT]\n" + "\n".join(lines)[:1350]


@router.get("/providers")
async def list_ai_providers() -> dict[str, Any]:
    """Discover local CLI and BYOK HTTP AI providers."""
    settings = load_web_settings()
    found = await asyncio.to_thread(discover_providers, settings=settings)
    providers = [{"id": p.name, **asdict(p)} for p in found]
    return {
        "providers": providers,
        "active_provider": settings.ai_provider,
        "active_model": settings.ai_model,
        "ai_policy": settings.ai_policy,
        "ai_speed_mode": getattr(settings, "ai_speed_mode", "fast"),
        "ai_effort": getattr(settings, "ai_effort", "low"),
        "ai_fallback_providers": list(getattr(settings, "ai_fallback_providers", None) or []),
        "has_api_key": bool(settings.ai_api_key.strip()),
    }


@router.post("/test")
async def test_ai_provider(req: AiTestRequest) -> dict[str, Any]:
    """Test connectivity to a CLI, Ollama daemon, or API provider."""
    return await check_provider(
        req.provider.strip(),
        model=req.model,
        base_url=req.base_url,
        api_key=req.api_key,
        settings=load_web_settings(),
    )


@router.post("/models")
async def fetch_ai_provider_models(req: AiTestRequest) -> dict[str, Any]:
    """Fetch live model IDs for the given AI provider (with curated fallback)."""
    return await list_provider_models(
        req.provider.strip(),
        base_url=req.base_url,
        api_key=req.api_key,
        settings=load_web_settings(),
    )


@router.post("/chat")
async def ai_chat(req: AiChatRequest, request: Request) -> Any:
    """Run AI Security Assistant turn with SSE streaming or JSON response."""
    request.app.state.web.prune_stale_approvals(ttl_seconds=600.0)
    settings = load_web_settings()
    try:
        eff_lang = resolve_lang(lang_override=req.lang, config_lang=settings.lang)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    eff_policy = req.policy or settings.ai_policy
    raw_prov = (req.provider or settings.ai_provider or "").strip()
    eff_provider = None if (not raw_prov or raw_prov.lower() == "auto") else raw_prov
    eff_speed = (req.speed_mode or getattr(settings, "ai_speed_mode", "fast") or "fast").strip().lower()
    eff_effort = (req.effort or getattr(settings, "ai_effort", "low") or "low").strip().lower()
    eff_model = (req.model or "").strip() or None
    assistant = AiAssistant(
        provider=eff_provider,
        model=eff_model,
        effort=eff_effort,
        speed_mode=eff_speed,
        policy=eff_policy,
        lang=eff_lang,
        settings=settings,
    )

    raw_prompt = req.prompt.strip()
    session_id = _ensure_session_and_hydrate(
        assistant,
        session_id=req.session_id,
        project_id=req.project_id,
        prompt=raw_prompt,
    )
    refs_block = format_user_references(req.references)
    snapshot_block = _build_fast_workspace_snapshot(target=req.target, project_id=req.project_id)
    context_parts = [
        p
        for p in (
            req.page_context.strip() if req.page_context else "",
            refs_block,
            snapshot_block,
        )
        if p
    ]
    combined_context = "\n\n".join(context_parts)
    prompt_text = f"[Context: {combined_context}]\n{raw_prompt}" if combined_context else raw_prompt

    if not req.stream:
        res = await assistant.ask(prompt_text, target=req.target)
        _persist_assistant_turn(session_id, res)
        if res.pending_approval is not None:
            request.app.state.web.pending_approvals[res.pending_approval.approval_id] = (
                assistant,
                res.pending_approval,
                session_id,
                time.monotonic(),
            )
        return _serialize_turn(res, session_id=session_id)

    async def _sse_gen() -> AsyncIterator[str]:
        started = time.monotonic()
        turn_task = asyncio.create_task(assistant.ask(prompt_text, target=req.target))
        yield _format_sse(
            "status",
            {
                "stage": "thinking",
                "elapsed_s": 0,
                "provider": assistant.provider or "",
                "speed_mode": eff_speed,
                "effort": eff_effort,
            },
        )
        try:
            while not turn_task.done():
                done, _ = await asyncio.wait({turn_task}, timeout=_SSE_HEARTBEAT_INTERVAL_S)
                if done:
                    break
                if await request.is_disconnected():
                    turn_task.cancel()
                    await asyncio.gather(turn_task, return_exceptions=True)
                    return
                yield _format_sse(
                    "status",
                    {
                        "stage": "thinking",
                        "elapsed_s": int(time.monotonic() - started),
                        "provider": assistant.provider or "",
                        "speed_mode": eff_speed,
                        "effort": eff_effort,
                    },
                )
            res = await turn_task
        except asyncio.CancelledError:
            turn_task.cancel()
            await asyncio.gather(turn_task, return_exceptions=True)
            raise
        except Exception as exc:
            yield _format_sse("error", {"reason": str(exc), "session_id": session_id})
            yield _format_sse("done", {"provider": eff_provider or "", "reply": "", "session_id": session_id})
            return
        _persist_assistant_turn(session_id, res)
        for th in res.thoughts:
            if th.strip():
                yield _format_sse("thought", {"text": th})
        for rec in res.tool_records:
            yield _format_sse(
                "tool_result",
                {
                    "tool_name": rec.tool_name,
                    "status": rec.status,
                    "summary": _summarize_tool_output(rec.tool_name, rec.status, rec.output),
                    "output": rec.output,
                },
            )
        if res.reply_text:
            yield _format_sse("text", {"text": res.reply_text})
        if res.pending_approval is not None:
            request.app.state.web.pending_approvals[res.pending_approval.approval_id] = (
                assistant,
                res.pending_approval,
                session_id,
                time.monotonic(),
            )
            yield _format_sse(
                "approval_required",
                {
                    "approval_id": res.pending_approval.approval_id,
                    "tool_name": res.pending_approval.tool_name,
                    "arguments": res.pending_approval.arguments,
                    "reason": res.pending_approval.reason,
                },
            )
        yield _format_sse(
            "done",
            {"provider": res.provider_used, "reply": res.reply_text, "session_id": session_id},
        )

    return StreamingResponse(_sse_gen(), media_type="text/event-stream")


@router.post("/confirm")
async def confirm_ai_tool(req: AiConfirmRequest, request: Request) -> dict[str, Any]:
    """Approve or deny a paused mutating tool call in balanced policy mode."""
    request.app.state.web.prune_stale_approvals(ttl_seconds=600.0)
    approvals = request.app.state.web.pending_approvals
    entry = approvals.pop(req.approval_id, None)
    if entry is None:
        raise HTTPException(status_code=404, detail=f"Unknown or expired approval_id: {req.approval_id}")

    assistant, pending = entry[0], entry[1]
    session_id: str | None = entry[2] if len(entry) >= 3 else None
    res = await assistant.resolve_approval(pending, approved=req.approved)
    if session_id:
        _persist_assistant_turn(session_id, res)
    if res.pending_approval is not None:
        approvals[res.pending_approval.approval_id] = (
            assistant,
            res.pending_approval,
            session_id,
            time.monotonic(),
        )
    return _serialize_turn(res, session_id=session_id)
