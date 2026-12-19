import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { ArrowUp, Maximize2, Minimize2, Plus, Sparkles, Trash2, X } from "lucide-react";
import { api, streamAiChat } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { ChatSession } from "../../lib/types";
import { MacSelect } from "../ui/MacSelect";
import { ProviderLogo } from "../ui/ProviderLogos";
import { CopilotMessages, type ChatMessage } from "./CopilotMessages";
import {
  applyAiStreamEvent,
  applyConfirmResponse,
  buildPageContextString,
  getFollowUpPrompts,
} from "./copilotHelpers";

export function AiAssistantDrawer() {
  const { aiOpen, setAiOpen, aiContext, aiInitialPrompt, clearAiInitialPrompt, resolvedLang, settings, t } = useApp();
  const {
    aiProviders,
    refreshAiProviders,
    activeProjectId,
    projects,
    refreshProjects,
    copilotMessages: messages,
    setCopilotMessages: setMessages,
    copilotStreaming: streaming,
    setCopilotStreaming: setStreaming,
    copilotSessionId: activeSessionId,
    setCopilotSessionId: setActiveSessionId,
  } = useDataCache();
  const location = useLocation();

  const [expanded, setExpanded] = useState(false);
  const [followUpsOpen, setFollowUpsOpen] = useState(true);
  const [selectedProvider, setSelectedProvider] = useState(
    settings.ai_provider && settings.ai_provider !== "auto" ? settings.ai_provider : "",
  );
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [input, setInput] = useState("");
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
    if (!aiOpen || streaming) return;
    let cancelled = false;
    void loadSessions(effectiveProjectId).then((list) => {
      if (cancelled) return;
      if (list.length > 0) {
        const keepCurrent = activeSessionId && list.some((s) => s.id === activeSessionId);
        const targetId = keepCurrent ? activeSessionId : list[0].id;
        if (!keepCurrent || messages.length === 0) {
          setActiveSessionId(targetId);
          void loadSessionMessages(targetId);
        }
      } else if (messages.length === 0) {
        setActiveSessionId("");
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

  const followUps = useMemo(
    () => getFollowUpPrompts(location.pathname, resolvedLang),
    [location.pathname, resolvedLang],
  );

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
      const pageCtxStr = buildPageContextString(aiContext, location.pathname);
      await streamAiChat(
        {
          prompt,
          provider: selectedProvider && selectedProvider !== "auto" ? selectedProvider : undefined,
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
          if (ev.type === "error") setHasError(true);
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? applyAiStreamEvent(m, ev, t("common.error")) : m)),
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
        prev.map((m) => (m.id === msgId ? applyConfirmResponse(m, approvalId, approved, res) : m)),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setHasError(true);
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, text: `${m.text}\n[${t("common.error")}] ${msg}` } : m)),
      );
    }
  };

  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  void lastAssistant;
  void hasError;
  const providerOptions = aiProviders.length === 0
    ? [{ value: "", label: "Auto", icon: <ProviderLogo name="antigravity" size={14} /> }]
    : aiProviders.map((p) => ({
        value: p.name,
        label: `${p.label || p.name}${p.model ? ` (${p.model})` : ""}`,
        icon: <ProviderLogo name={p.name} size={14} />,
      }));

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
      style={{ background: "var(--surface)" }}
      data-testid="copilot-pane"
    >
      <div className="px-4 h-11 shrink-0 flex items-center justify-between gap-2 border-b border-[var(--border)]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-6 h-6 inline-flex items-center justify-center rounded-[7px] shrink-0"
            style={{
              background: "var(--violet-soft)",
              border: "1px solid var(--violet-border)",
              color: "var(--violet)",
            }}
          >
            <Sparkles className="w-3.5 h-3.5" />
          </span>
          <span className="truncate font-semibold text-[13px]" style={{ color: "var(--ink-strong)" }}>
            {t("ai.title")}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button type="button" onClick={() => setExpanded((v) => !v)} className="btn-ghost !h-7 !w-7 !p-0 hidden min-[1180px]:inline-flex" aria-label={expanded ? "Compact Copilot" : "Expand Copilot"}>
            {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button type="button" onClick={() => setAiOpen(false)} className="btn-ghost !h-7 !w-7 !p-0" aria-label={t("common.close")}>
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="px-4 py-2.5 shrink-0 space-y-2 border-b border-[var(--border)]" style={{ background: "var(--bg-sidebar)" }}>
            <div className="flex items-center gap-1.5">
              <MacSelect
                value={selectedProvider}
                onChange={setSelectedProvider}
                ariaLabel="AI Provider"
                options={providerOptions}
                className="flex-1 min-w-0"
              />
              <button
                type="button"
                onClick={() => void handleNewChat()}
                disabled={streaming}
                className="btn-secondary !h-7 !px-2.5 text-[11px] shrink-0"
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

            <div className="flex items-center gap-2">
              <MacSelect
                value={activeSessionId}
                onChange={handleSelectSession}
                ariaLabel={t("ai.chatHistory")}
                options={sessionOptions}
                className="flex-1 min-w-0"
              />
            </div>

            <div className="truncate text-[11.5px] text-[var(--muted)]">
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

          <div className="px-4 pb-3.5 pt-2 space-y-2 shrink-0 border-t border-[var(--border)]">
            {followUpsOpen && (
              <div className="p-2 space-y-0.5 border border-[var(--border)] rounded-[var(--r-lg)]" style={{ background: "var(--bg-sidebar)" }}>
                <div className="flex items-center justify-between px-1.5">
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

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendPrompt(input);
              }}
              className="flex items-center gap-2 pl-3.5 pr-1.5 py-1.5 bg-[var(--input-bg)] border border-[var(--border)] rounded-[var(--r-lg)] focus-within:border-[var(--border-strong)]"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t("ai.placeholder")}
                className="flex-1 min-w-0 border-0 bg-transparent focus:outline-none text-[13px] text-[var(--ink-strong)]"
              />
              <button
                type="submit"
                disabled={streaming || !input.trim()}
                className="w-7 h-7 rounded-full border-0 flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
                style={{ background: "linear-gradient(135deg, var(--accent), var(--violet))", color: "#ffffff" }}
                aria-label={t("ai.send")}
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
            </form>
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
        className="fixed inset-0 z-50 flex justify-end min-[1180px]:hidden"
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
