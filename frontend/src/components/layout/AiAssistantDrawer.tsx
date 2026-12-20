import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Divider, IconButton, Popover, Text } from "@astryxdesign/core";
import { ArrowUp, AtSign, ChevronDown, FolderGit2, Maximize2, Minimize2, Plus, Puzzle, Server, Slash, Square, Trash2, X } from "lucide-react";
import { api, streamAiChat } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { AiChatReference, ChatSession } from "../../lib/types";
import { ProviderLogo } from "../ui/ProviderLogos";
import { CopilotMessages, type ChatMessage } from "./CopilotMessages";
import { CopilotModelPopover } from "./CopilotModelPopover";
import {
  applyAiStreamEvent,
  applyConfirmResponse,
  buildAtReferences,
  buildPageContextString,
  buildSlashReferences,
  getFollowUpPrompts,
} from "./copilotHelpers";

function shortProviderLabel(name: string, label?: string): string {
  const base = label || name || "Auto";
  return base.length > 16 ? `${base.slice(0, 15)}…` : base;
}

export function AiAssistantDrawer() {
  const { aiOpen, setAiOpen, aiContext, aiInitialPrompt, clearAiInitialPrompt, resolvedLang, settings, t } = useApp();
  const {
    aiProviders, refreshAiProviders, activeProjectId, projects, refreshProjects,
    guardServers, skillsData,
    copilotMessages: messages, setCopilotMessages: setMessages,
    copilotStreaming: streaming, setCopilotStreaming: setStreaming,
    copilotSessionId: activeSessionId, setCopilotSessionId: setActiveSessionId,
  } = useDataCache();
  const location = useLocation();
  const tr = resolvedLang === "tr";

  const [drawerWidth, setDrawerWidth] = useState(390);
  const [expanded, setExpanded] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState(
    settings.ai_provider && settings.ai_provider !== "auto" ? settings.ai_provider : "",
  );
  const [selectedModel, setSelectedModel] = useState(settings.ai_model || "");
  const [speedMode, setSpeedMode] = useState<"fast" | "deep">(settings.ai_speed_mode === "deep" ? "deep" : "fast");
  const [effort, setEffort] = useState<"low" | "medium" | "high">(
    settings.ai_effort === "high" || settings.ai_effort === "medium" ? settings.ai_effort : "low",
  );
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [providerOpen, setProviderOpen] = useState(false);
  const [input, setInput] = useState("");
  const [references, setReferences] = useState<AiChatReference[]>([]);
  const [pickerMode, setPickerMode] = useState<null | "at" | "slash">(null);
  const [pickerQuery, setPickerQuery] = useState("");
  const [pickerIdx, setPickerIdx] = useState(0);
  const [openThoughts, setOpenThoughts] = useState<Record<string, boolean>>({});
  const [streamingElapsed, setStreamingElapsed] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const resizeRef = useRef<{ startX: number; startW: number } | null>(null);

  const effectiveProjectId = aiContext?.project_id ?? activeProjectId ?? undefined;
  const activeProject = useMemo(() => projects.find((p) => p.id === effectiveProjectId) ?? null, [projects, effectiveProjectId]);

  const loadSessions = useCallback(async (projectId?: string) => {
    try { const list = await api.listAiSessions(projectId); setSessions(list); return list; } catch { return []; }
  }, []);

  const loadSessionMessages = useCallback(async (sessionId: string) => {
    if (!sessionId) { setMessages([]); return; }
    try {
      const rows = await api.getAiSessionMessages(sessionId);
      setMessages(rows.map((r) => ({ id: r.id, role: r.role === "user" ? "user" : "assistant", text: r.content, thought: r.thought || undefined, toolCalls: r.tool_calls })));
    } catch { setMessages([]); }
  }, [setMessages]);

  useEffect(() => { if (aiOpen && aiProviders.length === 0) void refreshAiProviders(); }, [aiOpen, aiProviders.length, refreshAiProviders]);

  useEffect(() => {
    if (!aiOpen || streaming) return;
    let cancelled = false;
    void loadSessions(effectiveProjectId).then((list) => {
      if (cancelled) return;
      if (list.length > 0) {
        const keep = activeSessionId && list.some((s) => s.id === activeSessionId);
        const targetId = keep ? activeSessionId : list[0].id;
        if (!keep || messages.length === 0) { setActiveSessionId(targetId); void loadSessionMessages(targetId); }
      } else if (messages.length === 0) setActiveSessionId("");
    });
    return () => { cancelled = true; };
  }, [aiOpen, effectiveProjectId, loadSessions, loadSessionMessages]);

  useEffect(() => {
    if (!selectedProvider && aiProviders.length > 0) setSelectedProvider((aiProviders.find((p) => p.available) ?? aiProviders[0]).name);
  }, [aiProviders, selectedProvider]);

  useEffect(() => { if (aiOpen && aiInitialPrompt) { setInput(aiInitialPrompt); clearAiInitialPrompt(); } }, [aiOpen, aiInitialPrompt, clearAiInitialPrompt]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(136, Math.max(24, el.scrollHeight))}px`;
  }, [input, aiOpen]);

  useEffect(() => {
    if (!streaming) { setStreamingElapsed(0); return; }
    const start = Date.now();
    const timer = window.setInterval(() => setStreamingElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [streaming]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, streaming]);

  const pickerItems = useMemo(() => {
    if (pickerMode === "at") return buildAtReferences(projects, guardServers, pickerQuery, resolvedLang);
    if (pickerMode === "slash") return buildSlashReferences(skillsData, pickerQuery, resolvedLang);
    return [];
  }, [pickerMode, pickerQuery, projects, guardServers, skillsData, resolvedLang]);

  useEffect(() => { setPickerIdx(0); }, [pickerMode, pickerQuery]);

  const activeProviderMeta = useMemo(() => aiProviders.find((p) => p.name === selectedProvider) ?? null, [aiProviders, selectedProvider]);
  const currentSessionTitle = useMemo(() => sessions.find((s) => s.id === activeSessionId)?.title || t("ai.newChat"), [sessions, activeSessionId, t]);
  const followUps = useMemo(() => getFollowUpPrompts(location.pathname, resolvedLang), [location.pathname, resolvedLang]);

  const startResize = (e: React.PointerEvent) => {
    resizeRef.current = { startX: e.clientX, startW: expanded ? 480 : drawerWidth };
    const onMove = (ev: PointerEvent) => {
      if (!resizeRef.current) return;
      setExpanded(false);
      setDrawerWidth(Math.max(320, Math.min(640, resizeRef.current.startW + (resizeRef.current.startX - ev.clientX))));
    };
    const onUp = () => { resizeRef.current = null; window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  if (!aiOpen) return null;

  const handleNewChat = async () => {
    if (streaming) return;
    setReferences([]);
    try {
      const created = await api.createAiSession({ project_id: effectiveProjectId, title: activeProject?.name || aiContext?.title || undefined });
      await loadSessions(effectiveProjectId);
      setActiveSessionId(created.id);
      setMessages([]);
    } catch { setActiveSessionId(""); setMessages([]); }
  };

  const handleSelectSession = (sessionId: string) => {
    setHistoryOpen(false);
    setActiveSessionId(sessionId);
    void loadSessionMessages(sessionId);
  };

  const handleDeleteSession = async () => {
    if (!activeSessionId || streaming) return;
    await api.deleteAiSession(activeSessionId);
    const remaining = await loadSessions(effectiveProjectId);
    if (remaining.length > 0) { setActiveSessionId(remaining[0].id); void loadSessionMessages(remaining[0].id); }
    else { setActiveSessionId(""); setMessages([]); }
    void refreshProjects();
  };

  const syncPickerFromValue = (val: string) => {
    const match = val.match(/(?:^|\s)([@/])([^\s]*)$/);
    if (match) { setPickerMode(match[1] === "@" ? "at" : "slash"); setPickerQuery(match[2] || ""); }
    else { setPickerMode(null); setPickerQuery(""); }
  };

  const attachReference = (ref: AiChatReference) => {
    setReferences((prev) => prev.some((x) => x.kind === ref.kind && x.name === ref.name && x.target === ref.target) ? prev : [...prev, ref]);
    setInput((prev) => prev.replace(/(?:^|\s)[@/][^\s]*$/, (m) => (m.startsWith(" ") ? " " : "")));
    setPickerMode(null);
    setPickerQuery("");
    textareaRef.current?.focus();
  };

  const sendPrompt = async (rawPrompt: string) => {
    const prompt = rawPrompt.trim();
    if (!prompt || streaming) return;
    const attached = [...references];
    setInput("");
    setReferences([]);
    setPickerMode(null);
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: "user", text: prompt, contextChip: aiContext?.title || undefined, references: attached.length > 0 ? attached : undefined };
    const assistantId = `a-${Date.now() + 1}`;
    setMessages((prev) => [...prev, userMsg, { id: assistantId, role: "assistant", text: "", thought: "", toolCalls: [], approvals: [], statusStage: "thinking" }]);
    setStreaming(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      await streamAiChat(
        {
          prompt,
          provider: selectedProvider && selectedProvider !== "auto" ? selectedProvider : undefined,
          model: selectedModel || undefined,
          effort,
          speed_mode: speedMode,
          page_context: buildPageContextString(aiContext, location.pathname),
          target: aiContext?.target,
          lang: resolvedLang,
          project_id: effectiveProjectId,
          session_id: activeSessionId || undefined,
          ...(attached.length > 0 ? { references: attached } : {}),
        },
        (ev) => {
          if (ev.type === "done" && ev.session_id) {
            setActiveSessionId(ev.session_id);
            void loadSessions(effectiveProjectId);
            void refreshProjects();
          }
          setMessages((prev) => prev.map((m) => (m.id === assistantId ? applyAiStreamEvent(m, ev, t("common.error")) : m)));
        },
        ctrl.signal,
      );
    } catch (err) {
      if ((err as { name?: string })?.name !== "AbortError") {
        const msg = err instanceof Error ? err.message : String(err);
        setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, errorText: msg, statusStage: undefined } : m)));
      } else {
        setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, statusStage: undefined } : m)));
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const handleConfirm = async (msgId: string, approvalId: string, approved: boolean) => {
    try {
      const res = await api.aiConfirm(approvalId, approved);
      setMessages((prev) => prev.map((m) => (m.id === msgId ? applyConfirmResponse(m, approvalId, approved, res) : m)));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, errorText: msg } : m)));
    }
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (pickerMode && pickerItems.length > 0) {
      if (e.key === "ArrowDown") { e.preventDefault(); setPickerIdx((i) => (i + 1) % pickerItems.length); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setPickerIdx((i) => (i - 1 + pickerItems.length) % pickerItems.length); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); attachReference(pickerItems[pickerIdx] ?? pickerItems[0]); return; }
      if (e.key === "Escape") { e.preventDefault(); setPickerMode(null); return; }
    } else if (pickerMode && e.key === "Escape") { e.preventDefault(); setPickerMode(null); return; }
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void sendPrompt(input); }
  };

  const historyMenu = (
    <div className="max-h-[300px] overflow-y-auto mac-scroll py-1" data-testid="copilot-history-menu">
      {sessions.length === 0 ? (
        <div className="px-3 py-4 text-center"><Text size="xsm" color="secondary">{tr ? "Henüz sohbet yok" : "No chats yet"}</Text></div>
      ) : sessions.map((s) => {
        const active = s.id === activeSessionId;
        return (
          <button key={s.id} type="button" onClick={() => handleSelectSession(s.id)} className="w-full px-3 py-2 text-left border-0 bg-transparent cursor-pointer row-interactive flex items-center justify-between gap-2 min-w-0" style={{ background: active ? "var(--color-neutral)" : "transparent" }}>
            <Text size="xsm" weight={active ? "semibold" : undefined} color="primary" maxLines={1}>{s.title}</Text>
            {typeof s.message_count === "number" && <Text size="2xs" color="secondary" hasTabularNumbers className="shrink-0">{s.message_count}</Text>}
          </button>
        );
      })}
    </div>
  );

  const providerMenu = (
    <CopilotModelPopover
      aiProviders={aiProviders}
      selectedProvider={selectedProvider}
      selectedModel={selectedModel}
      speedMode={speedMode}
      effort={effort}
      onSelectProvider={setSelectedProvider}
      onSelectModel={setSelectedModel}
      onChangeSpeedMode={setSpeedMode}
      onChangeEffort={setEffort}
      onClose={() => setProviderOpen(false)}
    />
  );

  const panelBody = (
    <div className="h-full flex flex-col relative min-w-0 max-w-full overflow-hidden" style={{ background: "var(--color-background-body)" }} data-testid="copilot-pane">
      <div onPointerDown={startResize} className="hidden min-[1180px]:block absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize z-20 hover:bg-[var(--color-neutral)] transition-colors duration-150" aria-hidden="true" />

      <div className="px-3 h-12 shrink-0 flex items-center justify-between gap-1.5 min-w-0" style={{ background: "var(--color-background-surface)" }}>
        <Popover isOpen={historyOpen} onOpenChange={setHistoryOpen} placement="below" alignment="start" width={260} padding={0} label={t("ai.chatHistory")} content={historyMenu}>
          <button type="button" className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full border cursor-pointer max-w-[190px] min-w-0" style={{ background: "var(--color-background-card)", borderColor: "var(--border)", color: "var(--color-text-primary)", fontSize: "12.5px", fontWeight: 500 }} data-testid="copilot-history-btn">
            <span className="truncate">{currentSessionTitle}</span>
            <ChevronDown size={13} className="shrink-0" style={{ color: "var(--color-text-secondary)" }} />
          </button>
        </Popover>
        <div className="flex items-center gap-0.5 shrink-0">
          <IconButton variant="ghost" size="sm" icon={<Plus size={15} />} isDisabled={streaming} label={t("ai.newChat")} tooltip={t("ai.newChat")} data-testid="copilot-new-chat-btn" onClick={() => void handleNewChat()} />
          {activeSessionId && <IconButton variant="ghost" size="sm" icon={<Trash2 size={14} />} isDisabled={streaming} label={t("ai.deleteChat")} tooltip={t("ai.deleteChat")} onClick={() => void handleDeleteSession()} />}
          <div className="hidden min-[1180px]:inline-flex">
            <IconButton variant="ghost" size="sm" icon={expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />} label={expanded ? "Compact Copilot" : "Expand Copilot"} onClick={() => setExpanded((v) => !v)} />
          </div>
          <IconButton variant="ghost" size="sm" icon={<X size={15} />} label={t("common.close")} onClick={() => setAiOpen(false)} />
        </div>
      </div>

      <Divider />

      <div className="flex-1 overflow-y-auto overflow-x-hidden mac-scroll px-3.5 py-4 min-h-0 min-w-0">
        <CopilotMessages messages={messages} streaming={streaming} streamingElapsed={streamingElapsed} openThoughts={openThoughts} onToggleThought={(id) => setOpenThoughts((prev) => ({ ...prev, [id]: !prev[id] }))} onConfirm={(mId, aId, ok) => void handleConfirm(mId, aId, ok)} />
        <div ref={bottomRef} />
      </div>

      <div className="px-3 pb-3 pt-1.5 space-y-2 shrink-0 relative min-w-0" style={{ background: "var(--color-background-body)" }}>
        {messages.length === 0 && (
          <div className="flex flex-wrap gap-1.5 min-w-0">
            {followUps.map((q) => (
              <button key={q} type="button" disabled={streaming} onClick={() => void sendPrompt(q)} className="px-2.5 py-1.5 rounded-full border text-[11.5px] cursor-pointer text-left truncate max-w-full disabled:opacity-50" style={{ background: "var(--color-background-surface)", borderColor: "var(--border)", color: "var(--color-text-secondary)" }}>
                {q}
              </button>
            ))}
          </div>
        )}

        {pickerMode && (
          <div className="absolute left-3 right-3 bottom-full mb-1.5 z-30 rounded-xl overflow-hidden max-h-[220px] flex flex-col" style={{ background: "var(--color-background-popover)", border: "1px solid var(--border-strong)", boxShadow: "var(--popover-shadow)" }} data-testid="copilot-ref-picker">
            <div className="px-3 py-1.5 flex items-center justify-between border-b border-[var(--border)] shrink-0" style={{ background: "var(--color-background-surface)" }}>
              <Text size="xsm" weight="semibold" color="primary">{pickerMode === "at" ? (tr ? "Projeler & Yerel MCP'ler" : "Projects & Local MCPs") : tr ? "Skill & Plugin'ler" : "Skills & Plugins"}</Text>
              <IconButton variant="ghost" size="sm" icon={<X size={12} />} label={t("common.close")} onClick={() => setPickerMode(null)} />
            </div>
            <div className="overflow-y-auto mac-scroll py-1">
              {pickerItems.length === 0 ? (
                <div className="px-3 py-3 text-center"><Text size="xsm" color="secondary">{tr ? "Eşleşen öğe yok" : "No matches found"}</Text></div>
              ) : pickerItems.map((item, i) => {
                const RefIcon = item.kind === "project" ? FolderGit2 : item.kind === "mcp" ? Server : Puzzle;
                return (
                  <button key={`${item.kind}-${item.name}-${i}`} type="button" onClick={() => attachReference(item)} className="w-full px-3 py-2 text-left border-0 bg-transparent cursor-pointer flex items-center gap-2.5 min-w-0" style={{ background: i === pickerIdx ? "var(--color-neutral)" : "transparent" }}>
                    <RefIcon size={14} className="shrink-0" style={{ color: "var(--color-text-secondary)" }} />
                    <div className="min-w-0 flex-1">
                      <Text size="xsm" weight="medium" color="primary" maxLines={1} display="block">{item.name}</Text>
                      {item.summary && <Text size="2xs" color="secondary" maxLines={1} display="block">{item.summary}</Text>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <form onSubmit={(e) => { e.preventDefault(); void sendPrompt(input); }} className="rounded-2xl border px-3 pt-2.5 pb-2 space-y-1.5 min-w-0" style={{ background: "var(--color-background-card)", borderColor: "var(--border-strong)" }} data-testid="copilot-composer">
          {references.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pb-0.5">
              {references.map((r, ri) => (
                <span key={`${r.kind}-${r.name}-${ri}`} className="inline-flex items-center gap-1 h-6 pl-2 pr-1 rounded-full border text-[11.5px] max-w-full" style={{ background: "var(--color-background-surface)", borderColor: "var(--border)", color: "var(--color-text-primary)" }} data-testid="copilot-ref-chip">
                  <span className="truncate max-w-[160px]">{r.kind === "project" || r.kind === "mcp" ? "@" : "/"}{r.name}</span>
                  <button type="button" onClick={() => setReferences((prev) => prev.filter((_, idx) => idx !== ri))} className="inline-flex items-center justify-center w-4 h-4 rounded-full border-0 bg-transparent cursor-pointer" style={{ color: "var(--color-text-secondary)" }} aria-label={`Remove ${r.name}`}>
                    <X size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => { setInput(e.target.value); syncPickerFromValue(e.target.value); }}
            onKeyDown={handleTextareaKeyDown}
            placeholder={tr ? "Bir şey sor… (@ proje/MCP, / skill)" : "Ask anything… (@ project/MCP, / skill)"}
            className="w-full border-0 bg-transparent resize-none outline-none p-0 text-[13.5px] leading-relaxed mac-scroll"
            style={{ color: "var(--color-text-primary)", maxHeight: 136, minHeight: 24, boxShadow: "none" }}
            data-testid="copilot-input"
          />
          <div className="flex items-center justify-between gap-2 pt-0.5 min-w-0">
            <div className="flex items-center gap-1 min-w-0">
              <Popover isOpen={providerOpen} onOpenChange={setProviderOpen} placement="above" alignment="start" width={268} padding={0} label="AI Provider" content={providerMenu}>
                <button type="button" className="inline-flex items-center gap-1.5 h-7 px-2 rounded-full border-0 bg-transparent cursor-pointer row-interactive max-w-[185px] min-w-0" style={{ color: "var(--color-text-secondary)", fontSize: "12px", fontWeight: 500 }} data-testid="copilot-provider-btn">
                  <ProviderLogo name={activeProviderMeta?.name || "antigravity"} size={14} />
                  <span className="truncate">
                    {shortProviderLabel(activeProviderMeta?.name || "Auto", activeProviderMeta?.label)} · {speedMode === "fast" ? (tr ? "Hızlı" : "Fast") : (tr ? "Derin" : "Deep")}
                  </span>
                  <ChevronDown size={11} className="shrink-0" />
                </button>
              </Popover>
              <IconButton variant={pickerMode === "at" ? "secondary" : "ghost"} size="sm" icon={<AtSign size={14} />} label={tr ? "Proje veya MCP ekle" : "Attach project or MCP"} tooltip={tr ? "Proje / MCP (@)" : "Project / MCP (@)"} data-testid="copilot-at-btn" onClick={() => { setPickerQuery(""); setPickerMode((m) => (m === "at" ? null : "at")); }} />
              <IconButton variant={pickerMode === "slash" ? "secondary" : "ghost"} size="sm" icon={<Slash size={14} />} label={tr ? "Skill veya Plugin ekle" : "Attach skill or plugin"} tooltip={tr ? "Skill / Plugin (/)" : "Skill / Plugin (/)"} data-testid="copilot-slash-btn" onClick={() => { setPickerQuery(""); setPickerMode((m) => (m === "slash" ? null : "slash")); }} />
            </div>
            {streaming ? (
              <button type="button" onClick={() => abortRef.current?.abort()} className="w-8 h-8 rounded-full inline-flex items-center justify-center border-0 cursor-pointer shrink-0" style={{ background: "var(--color-background-inverted)", color: "var(--color-on-accent)" }} aria-label={tr ? "Durdur" : "Stop"} data-testid="copilot-stop-btn">
                <Square size={12} fill="currentColor" />
              </button>
            ) : (
              <button type="submit" disabled={!input.trim()} className="w-8 h-8 rounded-full inline-flex items-center justify-center border-0 cursor-pointer shrink-0 disabled:opacity-35 disabled:cursor-not-allowed" style={{ background: "var(--color-background-inverted)", color: "var(--color-on-accent)" }} aria-label={t("ai.send")} data-testid="copilot-send-btn">
                <ArrowUp size={15} strokeWidth={2.25} />
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden min-[1180px]:block shrink-0 sticky top-0 h-screen" style={{ width: expanded ? 480 : drawerWidth, transition: resizeRef.current ? "none" : "width 160ms var(--ease-out)" }} aria-label="Copilot">{panelBody}</aside>
      <div className="fixed inset-0 z-50 flex justify-end min-[1180px]:hidden" style={{ background: "var(--color-overlay)" }} onClick={(e) => { if (e.target === e.currentTarget) setAiOpen(false); }}>
        <aside className="w-[min(400px,96vw)] h-full modal-enter" aria-label="Copilot">{panelBody}</aside>
      </div>
    </>
  );
}
