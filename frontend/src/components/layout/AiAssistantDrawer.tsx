import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { ArrowUp, Maximize2, Minimize2, Plus, Trash2, X } from "lucide-react";
import { api, streamAiChat } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { ChatSession } from "../../lib/types";
import { MacSelect } from "../ui/MacSelect";
import { AgentThinkingOrb } from "../libraries/AgentThinkingOrb";
import { CopilotVoiceGlow } from "../libraries/CopilotVoiceGlow";
import { CopilotMessages, type ChatMessage } from "./CopilotMessages";

function summarizeToolFallback(output: unknown, status?: string): string {
  if (typeof output === "string") return output.slice(0, 120);
  if (output && typeof output === "object") {
    const rec = output as Record<string, unknown>;
    if (typeof rec.error === "string") return rec.error.slice(0, 120);
    if (typeof rec.verdict === "string") {
      const total = typeof rec.total_findings === "number" ? rec.total_findings : undefined;
      return total !== undefined ? `${rec.verdict} · ${total} findings` : rec.verdict;
    }
    if (Array.isArray(rec.servers)) return `${rec.servers.length} servers`;
    if (Array.isArray(rec.scans)) return `${rec.scans.length} scans`;
  }
  return status || "executed";
}

export function AiAssistantDrawer() {
  const { aiOpen, setAiOpen, aiContext, aiInitialPrompt, clearAiInitialPrompt, resolvedLang, settings, t } = useApp();
  const { aiProviders, refreshAiProviders, activeProjectId, projects, refreshProjects } = useDataCache();
  const location = useLocation();

  const [expanded, setExpanded] = useState(false);
  const [followUpsOpen, setFollowUpsOpen] = useState(true);
  const [selectedProvider, setSelectedProvider] = useState(settings.ai_provider || "");
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [openThoughts, setOpenThoughts] = useState<Record<string, boolean>>({});
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const effectiveProjectId = aiContext?.project_id ?? activeProjectId ?? undefined;
  const activeProject = useMemo(
    () => projects.find((p) => p.id === effectiveProjectId) ?? null,
    [projects, effectiveProjectId],
  );

  const loadSessions = useCallback(async (projectId?: string) => {
    try {
      const list = await api.listAiSessions(projectId);
      setSessions(list);
      return list;
    } catch {
      return [];
    }
  }, []);

  const loadSessionMessages = useCallback(async (sessionId: string) => {
    if (!sessionId) {
      setMessages([]);
      return;
    }
    try {
      const rows = await api.getAiSessionMessages(sessionId);
      setMessages(
        rows.map((r) => ({
          id: r.id,
          role: r.role === "user" ? "user" : "assistant",
          text: r.content,
          thought: r.thought || undefined,
          toolCalls: r.tool_calls,
        })),
      );
    } catch {
      setMessages([]);
    }
  }, []);

  useEffect(() => {
    if (aiOpen && aiProviders.length === 0) void refreshAiProviders();
  }, [aiOpen, aiProviders.length, refreshAiProviders]);

  useEffect(() => {
    if (!aiOpen) return;
    let cancelled = false;
    void loadSessions(effectiveProjectId).then((list) => {
      if (cancelled) return;
      if (list.length > 0) {
        const firstId = list[0].id;
        setActiveSessionId(firstId);
        void loadSessionMessages(firstId);
      } else {
        setActiveSessionId("");
        setMessages([]);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [aiOpen, effectiveProjectId, loadSessions, loadSessionMessages]);

  useEffect(() => {
    if (!selectedProvider && aiProviders.length > 0) {
      const firstAvail = aiProviders.find((p) => p.available) ?? aiProviders[0];
      setSelectedProvider(firstAvail.name);
    }
  }, [aiProviders, selectedProvider]);

  useEffect(() => {
    if (aiOpen && aiInitialPrompt) {
      setInput(aiInitialPrompt);
      clearAiInitialPrompt();
    }
  }, [aiOpen, aiInitialPrompt, clearAiInitialPrompt]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  const routeLabel = useMemo(() => {
    if (location.pathname.startsWith("/guard")) return t("nav.guard");
    if (location.pathname.startsWith("/skills")) return t("nav.skills");
    if (location.pathname.startsWith("/benchmark")) return t("nav.benchmark");
    return t("nav.scanShort");
  }, [location.pathname, t]);

  const followUps = useMemo(() => {
    const tr = resolvedLang === "tr";
    if (location.pathname.startsWith("/guard")) {
      return tr
        ? ["Son engellenen -32099 / -32098 olayını özetle", "Hangi yerel istemciler henüz korumalı değil?"]
        : ["Summarize the latest blocked -32099 / -32098 event", "Which local clients are still unprotected?"];
    }
    if (location.pathname.startsWith("/skills")) {
      return tr
        ? ["Yüksek riskli eklenti ve hook bulgularını açıkla", "Temiz bir SKILL.md için güvenlik kontrol listesi ver"]
        : ["Explain the highest-risk plugin and hook findings", "Give a security checklist for safe SKILL.md files"];
    }
    if (location.pathname.startsWith("/benchmark")) {
      return tr
        ? ["Benchmark sonuçlarını özetle", "Yanlış negatif vakaları nasıl azaltabiliriz?"]
        : ["Summarize the benchmark results", "How can we reduce remaining false negatives?"];
    }
    return tr
      ? ["Bu ekrandaki en kritik MCP risklerini özetle", "Yerel MCP istemcilerimi nasıl güvenli sarabilirim?"]
      : ["Summarize the top MCP security risks on this screen", "How do I safely wrap my local MCP clients?"];
  }, [location.pathname, resolvedLang]);

  if (!aiOpen) return null;

  const handleNewChat = async () => {
    if (streaming) return;
    try {
      const created = await api.createAiSession({
        project_id: effectiveProjectId,
        title: activeProject?.name || aiContext?.title || undefined,
      });
      await loadSessions(effectiveProjectId);
      setActiveSessionId(created.id);
      setMessages([]);
    } catch {
      setActiveSessionId("");
      setMessages([]);
    }
  };

  const handleSelectSession = (sessionId: string) => {
    setActiveSessionId(sessionId);
    void loadSessionMessages(sessionId);
  };

  const handleDeleteSession = async () => {
    if (!activeSessionId || streaming) return;
    const targetId = activeSessionId;
    await api.deleteAiSession(targetId);
    const remaining = await loadSessions(effectiveProjectId);
    if (remaining.length > 0) {
      setActiveSessionId(remaining[0].id);
      void loadSessionMessages(remaining[0].id);
    } else {
      setActiveSessionId("");
      setMessages([]);
    }
    void refreshProjects();
  };

  const sendPrompt = async (rawPrompt: string) => {
    const prompt = rawPrompt.trim();
    if (!prompt || streaming) return;
    setInput("");
    setHasError(false);

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: "user", text: prompt, contextChip: aiContext?.title || undefined };
    const assistantId = `a-${Date.now() + 1}`;
    setMessages((prev) => [...prev, userMsg, { id: assistantId, role: "assistant", text: "", thought: "", toolCalls: [], approvals: [] }]);
    setStreaming(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const pageCtxStr = aiContext
        ? `${aiContext.page}${aiContext.title ? ` | ${aiContext.title}` : ""}${aiContext.summary ? ` | ${aiContext.summary}` : ""}`
        : location.pathname;
      await streamAiChat(
        {
          prompt,
          provider: selectedProvider || undefined,
          page_context: pageCtxStr,
          target: aiContext?.target,
          lang: resolvedLang,
          project_id: effectiveProjectId,
          session_id: activeSessionId || undefined,
        },
        (ev) => {
          if (ev.type === "done" && ev.session_id) {
            setActiveSessionId(ev.session_id);
            void loadSessions(effectiveProjectId);
            void refreshProjects();
          }
          setMessages((prev) =>
            prev.map((m) => {
              if (m.id !== assistantId) return m;
              if (ev.type === "thought") return { ...m, thought: (m.thought || "") + (ev.text || "") };
              if (ev.type === "text") return { ...m, text: m.text + (ev.text || "") };
              if (ev.type === "approval_required" && ev.approval_id) {
                if ((m.approvals || []).some((a) => a.approval_id === ev.approval_id)) return m;
                return {
                  ...m,
                  approvals: [...(m.approvals || []), { approval_id: ev.approval_id, tool_name: ev.tool_name || "tool_call", arguments: ev.arguments || {}, status: "pending" }],
                };
              }
              if (ev.type === "tool_result") {
                return {
                  ...m,
                  toolCalls: [...(m.toolCalls || []), { tool_name: ev.tool_name || "tool", status: ev.status || "executed", summary: ev.summary || summarizeToolFallback(ev.output, ev.status), output: ev.output }],
                };
              }
              if (ev.type === "error") {
                setHasError(true);
                return { ...m, text: m.text + `\n[${t("common.error")}] ${ev.reason || ev.text || "Error"}` };
              }
              return m;
            }),
          );
        },
        ctrl.signal,
      );
    } catch (err) {
      setHasError(true);
      const msg = err instanceof Error ? err.message : String(err);
      setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, text: m.text || msg } : m)));
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const handleConfirm = async (msgId: string, approvalId: string, approved: boolean) => {
    try {
      const res = await api.aiConfirm(approvalId, approved);
      setMessages((prev) =>
        prev.map((m) =>
          m.id !== msgId
            ? m
            : {
                ...m,
                text: res.reply ? (m.text ? `${m.text}\n\n${res.reply}` : res.reply) : m.text,
                approvals: (m.approvals || []).map((a) => (a.approval_id === approvalId ? { ...a, status: approved ? "approved" : "rejected", result: res.reply } : a)),
              },
        ),
      );
    } catch {
      // ignore
    }
  };

  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const orbMode = hasError ? "error" : streaming ? (lastAssistant?.text ? "streaming" : "thinking") : "idle";
  const providerOptions = aiProviders.length === 0
    ? [{ value: "", label: "Auto" }]
    : aiProviders.map((p) => ({ value: p.name, label: `${p.label || p.name}${p.model ? ` (${p.model})` : ""}` }));

  const sessionOptions = [
    ...(activeSessionId ? [] : [{ value: "", label: t("ai.newChat") }]),
    ...sessions.map((s) => ({
      value: s.id,
      label: `${s.title}${typeof s.message_count === "number" ? ` (${s.message_count})` : ""}`,
    })),
  ];

  const panelBody = (
    <div
      className="h-full flex flex-col"
      style={{ background: "var(--surface)", borderLeft: "1px solid var(--border)" }}
      data-testid="copilot-pane"
    >
      <div className="px-4 py-2.5 shrink-0 space-y-2 border-b border-[var(--border)]">
        <div className="h-7 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AgentThinkingOrb mode={orbMode} size={20} />
            <span className="text-[13px] font-semibold text-[var(--fg)]">{t("ai.title")}</span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <MacSelect
              value={selectedProvider}
              onChange={setSelectedProvider}
              ariaLabel="AI Provider"
              options={providerOptions}
              className="max-w-[140px]"
            />
            <button type="button" onClick={() => setExpanded((v) => !v)} className="btn-ghost !h-7 !w-7 !p-0 hidden min-[1180px]:inline-flex" aria-label={expanded ? "Compact Copilot" : "Expand Copilot"}>
              {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
            <button type="button" onClick={() => setAiOpen(false)} className="btn-ghost !h-7 !w-7 !p-0" aria-label={t("common.close")}>
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <MacSelect
            value={activeSessionId}
            onChange={handleSelectSession}
            ariaLabel={t("ai.chatHistory")}
            options={sessionOptions}
            className="flex-1 min-w-0"
          />
          <button
            type="button"
            onClick={() => void handleNewChat()}
            disabled={streaming}
            className="btn-secondary !h-7 !px-2 text-[11px] shrink-0"
            data-testid="copilot-new-chat-btn"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t("ai.newChat")}</span>
          </button>
          {activeSessionId && (
            <button
              type="button"
              onClick={() => void handleDeleteSession()}
              disabled={streaming}
              className="btn-ghost !h-7 !w-7 !p-0 text-[var(--muted)] shrink-0"
              aria-label={t("ai.deleteChat")}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="truncate text-[12px] text-[var(--muted)]">
          {activeProject ? activeProject.name : routeLabel}
          {aiContext?.title && aiContext.title !== activeProject?.name ? ` › ${aiContext.title}` : ""}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto mac-scroll px-4 py-4">
        <CopilotMessages
          messages={messages}
          streaming={streaming}
          openThoughts={openThoughts}
          onToggleThought={(id) => setOpenThoughts((prev) => ({ ...prev, [id]: !prev[id] }))}
          onConfirm={(mId, aId, ok) => void handleConfirm(mId, aId, ok)}
        />
        <div ref={bottomRef} />
      </div>

      <div className="px-4 pb-3.5 pt-2 space-y-2.5 shrink-0">
        {followUpsOpen && (
          <div className="p-2.5 space-y-1 border border-[var(--border)] rounded-[var(--r-lg)]">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-medium text-[var(--muted)]">{t("ai.followUps")}</span>
              <button type="button" onClick={() => setFollowUpsOpen(false)} className="btn-ghost !h-5 !w-5 !p-0" aria-label={t("common.close")}>
                <X className="w-3 h-3" />
              </button>
            </div>
            {followUps.map((q) => (
              <button
                key={q}
                type="button"
                disabled={streaming}
                onClick={() => void sendPrompt(q)}
                className="w-full px-1.5 py-1 text-left border-0 bg-transparent cursor-pointer row-interactive rounded-[6px] text-[12px] text-[var(--fg)]"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        <CopilotVoiceGlow active={streaming} level={streaming ? 0.65 : 0} borderRadius={20}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendPrompt(input);
            }}
            className="flex items-center gap-2 pl-3.5 pr-1.5 py-1.5 bg-[var(--input-bg)] border border-[var(--border)] rounded-[var(--r-xl)]"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t("ai.placeholder")}
              className="flex-1 min-w-0 border-0 bg-transparent focus:outline-none text-[13px] text-[var(--fg)]"
            />
            <button
              type="submit"
              disabled={streaming || !input.trim()}
              className="w-7 h-7 rounded-full border-0 flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 bg-[var(--accent)] text-white"
              aria-label={t("ai.send")}
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          </form>
        </CopilotVoiceGlow>
      </div>
    </div>
  );

  return (
    <>
      <aside
        className="hidden min-[1180px]:block shrink-0 sticky top-0 h-screen"
        style={{ width: expanded ? 440 : 368, transition: "width 180ms var(--ease-out)" }}
        aria-label="Copilot"
      >
        {panelBody}
      </aside>
      <div
        className="fixed inset-0 z-40 flex justify-end min-[1180px]:hidden"
        style={{ background: "var(--backdrop)" }}
        onClick={(e) => {
          if (e.target === e.currentTarget) setAiOpen(false);
        }}
      >
        <aside className="w-[min(380px,94vw)] h-full modal-enter" aria-label="Copilot">
          {panelBody}
        </aside>
      </div>
    </>
  );
}
