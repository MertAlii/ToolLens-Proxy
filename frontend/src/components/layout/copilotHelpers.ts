import type {
  AiChatReference,
  AiContextPayload,
  AiStreamEvent,
  LocalMcpEntry,
  ProjectItem,
  ResolvedLang,
  SkillDiscoverResponse,
} from "../../lib/types";
import type { ChatMessage } from "./CopilotMessages";

export type CopilotReference = AiChatReference;

export function formatStatusLabel(stage: string | undefined, tr: boolean): string {
  const s = (stage || "").toLowerCase();
  if (s.includes("tool") || s.includes("exec") || s.includes("run") || s.includes("scan")) {
    return tr ? "Araç çalıştırıyor…" : "Running tool…";
  }
  if (s.includes("writ") || s.includes("synth") || s.includes("prepar") || s.includes("stream")) {
    return tr ? "Yanıt hazırlanıyor…" : "Preparing response…";
  }
  return tr ? "Düşünüyor…" : "Thinking…";
}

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

function formatRefKind(kind: string, tr: boolean): string {
  const k = (kind || "").toLowerCase();
  if (k === "directory" || k === "folder" || k === "dir") return tr ? "Klasör" : "Folder";
  if (k === "git_url" || k === "github" || k === "git") return "Git";
  if (k === "http" || k === "url" || k === "remote") return tr ? "Uzak" : "Remote";
  if (k === "stdio") return "stdio";
  if (k === "client") return tr ? "İstemci" : "Client";
  return kind;
}

function formatRefVerdict(verdict: string, tr: boolean): string {
  const v = (verdict || "").toLowerCase();
  if (v === "safe") return tr ? "Güvenli" : "Safe";
  if (v === "suspicious") return tr ? "Şüpheli" : "Suspicious";
  if (v === "caution") return tr ? "Dikkat" : "Caution";
  if (v === "high_risk") return tr ? "Yüksek risk" : "High risk";
  if (v === "critical_risk") return tr ? "Kritik risk" : "Critical risk";
  if (v === "insufficient_evidence") return tr ? "Yetersiz kanıt" : "Insufficient evidence";
  return verdict;
}

export function buildAtReferences(
  projects: ProjectItem[],
  servers: LocalMcpEntry[],
  query: string,
  lang: ResolvedLang = "tr",
): CopilotReference[] {
  const tr = lang === "tr";
  const q = query.trim().toLowerCase();
  const out: CopilotReference[] = [];
  const seen = new Set<string>();

  for (const p of projects) {
    const key = `project:${p.name}:${p.target}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const kindLabel = formatRefKind(p.kind, tr);
    out.push({
      kind: "project",
      name: p.name,
      target: p.target,
      summary: p.last_scan?.verdict ? `${kindLabel} · ${formatRefVerdict(p.last_scan.verdict, tr)}` : kindLabel,
    });
  }

  for (const s of servers) {
    const name = s.server_name;
    const key = `mcp:${s.client_id}:${name}`;
    if (!name || seen.has(key)) continue;
    seen.add(key);
    const target = s.url || [s.command, ...(s.args ?? [])].filter(Boolean).join(" ") || s.config_path || "";
    out.push({
      kind: "mcp",
      name,
      target,
      summary: `${s.client_id}${s.wrapped ? (tr ? " · sarılı" : " · wrapped") : ""}`,
    });
  }

  if (!q) return out.slice(0, 16);
  return out
    .filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.summary || "").toLowerCase().includes(q) ||
        (r.target || "").toLowerCase().includes(q),
    )
    .slice(0, 16);
}

export function buildSlashReferences(
  skillsData: SkillDiscoverResponse | null,
  query: string,
  lang: ResolvedLang = "tr",
): CopilotReference[] {
  const tr = lang === "tr";
  const q = query.trim().toLowerCase();
  const items = skillsData?.items ?? [];
  const out: CopilotReference[] = items.map((it) => {
    const rawKind = (it.artifact_kind || it.kind || "skill").toLowerCase();
    const kind: "skill" | "plugin" = rawKind === "plugin" ? "plugin" : "skill";
    const verdict = it.ai_verdict || it.verdict || "insufficient_evidence";
    const findingsCount = it.findings?.length ?? 0;
    return {
      kind,
      name: it.name,
      target: it.path,
      summary: `${it.client} · ${formatRefVerdict(verdict, tr)}${findingsCount > 0 ? ` (${findingsCount})` : ""}`,
    };
  });

  if (!q) return out.slice(0, 18);
  return out
    .filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.summary || "").toLowerCase().includes(q) ||
        (r.target || "").toLowerCase().includes(q),
    )
    .slice(0, 18);
}

export function applyAiStreamEvent(m: ChatMessage, ev: AiStreamEvent, errorLabel: string): ChatMessage {
  if (ev.type === "status") {
    return {
      ...m,
      statusStage: ev.stage || m.statusStage || "thinking",
      statusElapsed: typeof ev.elapsed_s === "number" ? ev.elapsed_s : m.statusElapsed,
    };
  }
  if (ev.type === "thought") {
    return {
      ...m,
      thought: (m.thought || "") + (ev.text || ""),
      statusStage: "thinking",
    };
  }
  if (ev.type === "text") {
    return {
      ...m,
      text: m.text + (ev.text || ""),
      statusStage: ev.text ? "writing" : m.statusStage,
    };
  }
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
      statusStage: "tool",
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
    const errMsg = ev.reason || ev.text || errorLabel;
    return {
      ...m,
      errorText: m.errorText ? `${m.errorText}\n${errMsg}` : errMsg,
      statusStage: undefined,
    };
  }
  if (ev.type === "done") {
    return { ...m, statusStage: undefined };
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
