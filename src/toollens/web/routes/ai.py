"""AI Security Assistant provider discovery, SSE chat streaming, and approval confirmation."""

from __future__ import annotations

import json
from collections.abc import AsyncIterator
from dataclasses import asdict
from typing import Any

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from toollens.ai.assistant import AiAssistant, AssistantTurnResult
from toollens.ai.discovery import check_provider
from toollens.ai.providers import discover_providers
from toollens.core.config import AiPolicy
from toollens.core.i18n import resolve_lang
from toollens.web.state import load_web_settings

router = APIRouter(prefix="/api/ai", tags=["ai"])


class AiChatRequest(BaseModel):
    """Payload for POST /api/ai/chat."""

    prompt: str = Field(..., min_length=1)
    provider: str | None = None
    policy: AiPolicy | None = None
    lang: str | None = None
    target: str | None = None
    page_context: str | None = None
    stream: bool = True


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
    return status


def _serialize_turn(res: AssistantTurnResult) -> dict[str, Any]:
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
    return {
        "provider": res.provider_used,
        "thoughts": res.thoughts,
        "reply": res.reply_text,
        "tool_records": [
            {
                "tool_name": r.tool_name,
                "arguments": r.arguments,
                "status": r.status,
                "summary": _summarize_tool_output(r.tool_name, r.status, r.output),
                "output": r.output,
            }
            for r in res.tool_records
        ],
        "pending_approval": pending,
    }


@router.get("/providers")
async def list_ai_providers() -> dict[str, Any]:
    """Discover local CLI and BYOK HTTP AI providers."""
    settings = load_web_settings()
    providers = [asdict(p) for p in discover_providers(settings=settings)]
    return {
        "providers": providers,
        "active_provider": settings.ai_provider,
        "active_model": settings.ai_model,
        "ai_policy": settings.ai_policy,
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


@router.post("/chat")
async def ai_chat(req: AiChatRequest, request: Request) -> Any:
    """Run AI Security Assistant turn with SSE streaming or JSON response."""
    settings = load_web_settings()
    eff_lang = resolve_lang(lang_override=req.lang, config_lang=settings.lang)
    eff_policy = req.policy or settings.ai_policy
    eff_provider = req.provider or settings.ai_provider or None
    assistant = AiAssistant(provider=eff_provider, policy=eff_policy, lang=eff_lang, settings=settings)

    prompt_text = req.prompt.strip()
    if req.page_context:
        prompt_text = f"[Context: {req.page_context}]\n{prompt_text}"

    if not req.stream:
        res = await assistant.ask(prompt_text, target=req.target)
        if res.pending_approval is not None:
            request.app.state.web.pending_approvals[res.pending_approval.approval_id] = (
                assistant,
                res.pending_approval,
            )
        return _serialize_turn(res)

    async def _sse_gen() -> AsyncIterator[str]:
        try:
            res = await assistant.ask(prompt_text, target=req.target)
        except Exception as exc:
            yield _format_sse("error", {"reason": str(exc)})
            yield _format_sse("done", {"provider": eff_provider or "", "reply": ""})
            return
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
        yield _format_sse("done", {"provider": res.provider_used, "reply": res.reply_text})

    return StreamingResponse(_sse_gen(), media_type="text/event-stream")


@router.post("/confirm")
async def confirm_ai_tool(req: AiConfirmRequest, request: Request) -> dict[str, Any]:
    """Approve or deny a paused mutating tool call in balanced policy mode."""
    approvals = request.app.state.web.pending_approvals
    entry = approvals.pop(req.approval_id, None)
    if entry is None:
        raise HTTPException(status_code=404, detail=f"Unknown or expired approval_id: {req.approval_id}")

    assistant, pending = entry
    res = await assistant.resolve_approval(pending, approved=req.approved)
    if res.pending_approval is not None:
        approvals[res.pending_approval.approval_id] = (assistant, res.pending_approval)
    return _serialize_turn(res)
