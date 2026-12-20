import type { AiChatEvent, AiContextPayload, ResolvedLang } from "../../lib/types";
import type { ChatMessage } from "./CopilotMessages";

export function summarizeToolFallback(output: unknown, status?: string): string {
  if (typeof output === "string") return output.slice(0, 120);
  if (output && typeof output === "object") {
    const r = output as Record<string, unknown>;
    if (typeof r.error === "string") return r.error.slice(0, 120);
    if (typeof r.verdict === "string") {
      return typeof r.total_findings === "number" ? `${r.verdict} · ${r.total_findings} findings` : r.verdict;
    }
    if (Array.isArray(r.servers)) return `${r.servers.length} servers`;
    if (Array.isArray(r.scans)) return `${r.scans.length} scans`;
  }
  return status || "executed";
}

export function buildPageContextString(aiContext: AiContextPayload | null, pathname: string): string {
  if (!aiContext) return pathname;
  return [
    aiContext.page,
    aiContext.title ? `Title: ${aiContext.title}` : "",
    aiContext.summary ? `Summary: ${aiContext.summary}` : "",
    aiContext.data ? `Data: ${JSON.stringify(aiContext.data).slice(0, 1200)}` : "",
  ]
    .filter(Boolean)
    .join(" | ");
}

export function getFollowUpPrompts(pathname: string, lang: ResolvedLang): string[] {
  const tr = lang === "tr";
  if (pathname.startsWith("/guard")) {
    return tr
      ? ["Canlı koruma durumunu ve risk özetini kart olarak göster", "Son engellenen -32099 / -32098 olayını özetle"]
      : ["Show live guard status and risk summary as a widget", "Summarize the latest blocked -32099 / -32098 event"];
  }
  if (pathname.startsWith("/skills")) {
    return tr
      ? ["Yüksek riskli eklenti ve hook bulgularını açıkla", "Temiz bir SKILL.md için güvenlik kontrol listesi ver"]
      : ["Explain the highest-risk plugin and hook findings", "Give a security checklist for safe SKILL.md files"];
  }
  if (pathname.startsWith("/benchmark")) {
    return tr
      ? ["Benchmark sonuçlarını özetle", "Yanlış negatif vakaları nasıl azaltabiliriz?"]
      : ["Summarize the benchmark results", "How can we reduce remaining false negatives?"];
  }
  return tr
    ? ["Bu ekrandaki en kritik MCP risklerini özetle", "Yerel MCP istemcilerimi nasıl güvenli sarabilirim?"]
    : ["Summarize the top MCP security risks on this screen", "How do I safely wrap my local MCP clients?"];
}

export function applyAiStreamEvent(m: ChatMessage, ev: AiChatEvent, errorLabel: string): ChatMessage {
  if (ev.type === "thought") return { ...m, thought: (m.thought || "") + (ev.text || "") };
  if (ev.type === "text") return { ...m, text: m.text + (ev.text || "") };
  if (ev.type === "approval_required" && ev.approval_id) {
    if ((m.approvals || []).some((a) => a.approval_id === ev.approval_id)) return m;
    return {
      ...m,
      approvals: [
        ...(m.approvals || []),
        {
          approval_id: ev.approval_id,
          tool_name: ev.tool_name || "tool_call",
          arguments: ev.arguments || {},
          status: "pending",
        },
      ],
    };
  }
  if (ev.type === "tool_result") {
    return {
      ...m,
      toolCalls: [
        ...(m.toolCalls || []),
        {
          tool_name: ev.tool_name || "tool",
          status: ev.status || "executed",
          summary: ev.summary || summarizeToolFallback(ev.output, ev.status),
          output: ev.output,
        },
      ],
    };
  }
  if (ev.type === "error") {
    return { ...m, text: m.text + `\n[${errorLabel}] ${ev.reason || ev.text || "Error"}` };
  }
  return m;
}

export function applyConfirmResponse(
  m: ChatMessage,
  approvalId: string,
  approved: boolean,
  res: {
    reply?: string;
    tool_records?: Array<{ tool_name?: string; status?: string; summary?: string; output?: unknown }>;
    pending_approval?: { approval_id: string; tool_name?: string; arguments?: Record<string, unknown> } | null;
  },
): ChatMessage {
  const nextApprovals = (m.approvals || []).map((a) =>
    a.approval_id === approvalId
      ? { ...a, status: approved ? ("approved" as const) : ("rejected" as const), result: res.reply }
      : a,
  );
  if (res.pending_approval?.approval_id && !nextApprovals.some((a) => a.approval_id === res.pending_approval!.approval_id)) {
    nextApprovals.push({
      approval_id: res.pending_approval.approval_id,
      tool_name: res.pending_approval.tool_name || "tool_call",
      arguments: res.pending_approval.arguments || {},
      status: "pending",
    });
  }
  const extraTools = (res.tool_records || []).map((tr) => ({
    tool_name: tr.tool_name || "tool",
    status: tr.status || "executed",
    summary: tr.summary || summarizeToolFallback(tr.output, tr.status),
    output: tr.output,
  }));
  return {
    ...m,
    text: res.reply ? (m.text ? `${m.text}\n\n${res.reply}` : res.reply) : m.text,
    toolCalls: [...(m.toolCalls || []), ...extraTools],
    approvals: nextApprovals,
  };
}
