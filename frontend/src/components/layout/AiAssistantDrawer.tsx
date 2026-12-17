import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Check,
  ChevronDown,
  Maximize2,
  Minimize2,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { api, streamAiChat } from "../../lib/api";
import { useApp } from "../../lib/theme";
import type { AiProviderInfo } from "../../lib/types";
import { ClientIcon } from "../ui/GlassPrimitives";

interface PendingApproval {
  approval_id: string;
  tool_name: string;
  arguments: Record<string, unknown>;
  status: "pending" | "approved" | "rejected";
  result?: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  thought?: string;
  approvals?: PendingApproval[];
}

export function AiAssistantDrawer() {
  const {
    aiOpen,
    setAiOpen,
    aiContext,
    aiInitialPrompt,
    clearAiInitialPrompt,
    resolvedLang,
    settings,
    t,
  } = useApp();

  const [expanded, setExpanded] = useState(false);
  const [providers, setProviders] = useState<AiProviderInfo[]>([]);
  const [selectedProvider, setSelectedProvider] = useState(settings.ai_provider || "");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [openThoughts, setOpenThoughts] = useState<Record<string, boolean>>({});
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!aiOpen) return;
    api
      .aiProviders()
      .then((list) => {
        setProviders(list);
        if (!selectedProvider && list.length > 0) {
          const firstAvail = list.find((p) => p.available) ?? list[0];
          setSelectedProvider(firstAvail.name);
        }
      })
      .catch(() => {
        // ignore if offline
      });
  }, [aiOpen, selectedProvider]);

  useEffect(() => {
    if (aiOpen && aiInitialPrompt) {
      setInput(aiInitialPrompt);
      clearAiInitialPrompt();
    }
  }, [aiOpen, aiInitialPrompt, clearAiInitialPrompt]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  if (!aiOpen) return null;

  const handleSend = async () => {
    const prompt = input.trim();
    if (!prompt || streaming) return;
    setInput("");

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: "user", text: prompt };
    const assistantId = `a-${Date.now() + 1}`;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: "assistant",
      text: "",
      thought: "",
      approvals: [],
    };
    const nextHistory = [...messages, userMsg];
    setMessages([...nextHistory, assistantMsg]);
    setStreaming(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const pageCtxStr = aiContext
        ? `${aiContext.page}${aiContext.title ? ` | ${aiContext.title}` : ""}${aiContext.summary ? ` | ${aiContext.summary}` : ""}`
        : undefined;
      await streamAiChat(
        {
          prompt,
          provider: selectedProvider || undefined,
          page_context: pageCtxStr,
          target: aiContext?.target,
          lang: resolvedLang,
        },
        (ev) => {
          setMessages((prev) =>
            prev.map((m) => {
              if (m.id !== assistantId) return m;
              if (ev.type === "thought") {
                return { ...m, thought: (m.thought || "") + (ev.text || "") };
              }
              if (ev.type === "text") {
                return { ...m, text: m.text + (ev.text || "") };
              }
              if (ev.type === "approval_required" && ev.approval_id) {
                const exists = (m.approvals || []).some((a) => a.approval_id === ev.approval_id);
                if (exists) return m;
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
                const summary = ev.output || ev.status || "";
                return {
                  ...m,
                  text: m.text + (m.text ? "\n\n" : "") + `> ${ev.tool_name || "tool"}: ${summary}`,
                };
              }
              if (ev.type === "error") {
                return {
                  ...m,
                  text: m.text + `\n[${t("common.error")}] ${ev.reason || ev.text || "Error"}`,
                };
              }
              return m;
            }),
          );
        },
        ctrl.signal,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, text: m.text || msg } : m)),
      );
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const handleConfirm = async (msgId: string, approvalId: string, approved: boolean) => {
    try {
      const res = await api.aiConfirm(approvalId, approved);
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== msgId) return m;
          return {
            ...m,
            text: res.reply ? (m.text ? `${m.text}\n\n${res.reply}` : res.reply) : m.text,
            approvals: (m.approvals || []).map((a) =>
              a.approval_id === approvalId
                ? {
                    ...a,
                    status: approved ? "approved" : "rejected",
                    result: res.reply,
                  }
                : a,
            ),
          };
        }),
      );
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end"
      style={{ background: "var(--backdrop)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) setAiOpen(false);
      }}
    >
      <aside
        className="glass-modal h-full flex flex-col max-w-full rounded-none sm:rounded-l-[20px]"
        style={{
          width: expanded ? "min(760px, 100vw)" : "min(440px, 100vw)",
          transition: "width 240ms var(--ease-enter)",
        }}
        aria-label={t("ai.title")}
      >
        {/* Header */}
        <div
          className="px-4 py-3.5 flex items-center justify-between gap-2 shrink-0"
          style={{ borderBottom: "1px solid var(--glass-border)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Bot className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />
            <h2 className="text-sm truncate m-0" style={{ fontWeight: 600 }}>
              {t("ai.title")}
            </h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="btn-secondary !h-8 !w-8 !p-0 hidden sm:inline-flex"
              aria-label={expanded ? "Shrink drawer" : "Expand drawer"}
            >
              {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setAiOpen(false)}
              className="btn-secondary !h-8 !w-8 !p-0"
              aria-label={t("common.close")}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Provider Switcher + Page Context Pill */}
        <div
          className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0"
          style={{ borderBottom: "1px solid var(--glass-border)", background: "var(--bg-subtle)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <ClientIcon name={selectedProvider || "ollama"} size={15} />
            <select
              value={selectedProvider}
              onChange={(e) => setSelectedProvider(e.target.value)}
              className="glass-input !h-7 !py-0 !px-2 !text-xs !w-auto max-w-[180px]"
              aria-label="AI Provider"
            >
              {providers.length === 0 ? (
                <option value="">Auto</option>
              ) : (
                providers.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name} {p.available ? "" : "(off)"}
                  </option>
                ))
              )}
            </select>
          </div>

          {aiContext && (
            <span
              className="glass-pill text-[11px] truncate max-w-[200px]"
              style={{ background: "var(--accent-soft)", color: "var(--accent-ink)" }}
            >
              <Sparkles className="w-3 h-3 shrink-0" />
              <span className="truncate">{aiContext.title || aiContext.page}</span>
            </span>
          )}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.length === 0 && (
            <div className="text-center py-10 px-4">
              <Bot className="w-8 h-8 mx-auto mb-2.5" style={{ color: "var(--ink-quiet)" }} />
              <p className="text-xs m-0" style={{ color: "var(--ink-muted)" }}>
                {t("ai.placeholder")}
              </p>
            </div>
          )}

          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col gap-2 ${m.role === "user" ? "items-end" : "items-start"}`}
            >
              {/* Collapsible <thought> accordion */}
              {m.thought && (
                <div
                  className="w-full rounded-[14px] px-3 py-2"
                  style={{
                    background: "var(--bg-subtle)",
                    boxShadow: "inset 0 0 0 1px var(--glass-border)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setOpenThoughts((prev) => ({ ...prev, [m.id]: !prev[m.id] }))
                    }
                    className="w-full flex items-center justify-between text-xs bg-transparent border-0 p-0 cursor-pointer"
                    style={{ color: "var(--ink-muted)", fontWeight: 550 }}
                  >
                    <span>{t("ai.thought")}</span>
                    <ChevronDown
                      className="w-3.5 h-3.5"
                      style={{
                        transform: openThoughts[m.id] ? "rotate(180deg)" : "rotate(0deg)",
                        transition: "transform 180ms var(--ease-enter)",
                      }}
                    />
                  </button>
                  <div className={`t-acc-panel ${openThoughts[m.id] ? "is-open" : ""}`}>
                    <div className="t-acc-panel-inner">
                      <pre
                        className="mt-2 mb-0 text-[11.5px] whitespace-pre-wrap break-words mono-num"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        {m.thought}
                      </pre>
                    </div>
                  </div>
                </div>
              )}

              {/* Message bubble */}
              {(m.text || m.role === "user") && (
                <div
                  className="rounded-[16px] px-3.5 py-2.5 text-[13px] whitespace-pre-wrap break-words max-w-[92%]"
                  style={
                    m.role === "user"
                      ? { background: "var(--accent)", color: "#ffffff" }
                      : {
                          background: "var(--chip-bg)",
                          color: "var(--ink-primary)",
                          boxShadow: "inset 0 0 0 1px var(--glass-border)",
                        }
                  }
                >
                  {m.text || "..."}
                </div>
              )}

              {/* Balanced Approve/Reject Tool Cards */}
              {m.approvals?.map((app) => (
                <div
                  key={app.approval_id}
                  className="w-full rounded-[16px] p-3 space-y-2"
                  style={{
                    background: "var(--caution-bg)",
                    boxShadow: "inset 0 0 0 1px rgba(251, 191, 36, 0.28)",
                  }}
                >
                  <div className="flex items-center gap-2 text-xs" style={{ color: "var(--caution)", fontWeight: 600 }}>
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{t("ai.approvalTitle")}</span>
                  </div>
                  <div className="mono-num text-xs break-all" style={{ color: "var(--ink-strong)" }}>
                    {app.tool_name}({JSON.stringify(app.arguments)})
                  </div>
                  {app.status === "pending" ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleConfirm(m.id, app.approval_id, true)}
                        className="btn-primary !h-8 !px-3 !text-xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {t("ai.approve")}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleConfirm(m.id, app.approval_id, false)}
                        className="btn-danger !h-8 !px-3 !text-xs"
                      >
                        <X className="w-3.5 h-3.5" />
                        {t("ai.reject")}
                      </button>
                    </div>
                  ) : (
                    <span className="glass-pill text-[11px] uppercase" style={{ background: "var(--chip-bg)" }}>
                      {app.status}
                    </span>
                  )}
                </div>
              ))}
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="p-3 flex items-center gap-2 shrink-0"
          style={{ borderTop: "1px solid var(--glass-border)" }}
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t("ai.placeholder")}
            className="glass-input !h-10"
          />
          <button
            type="submit"
            disabled={streaming || !input.trim()}
            className="btn-primary !h-10 !px-3.5 shrink-0"
            aria-label={t("ai.send")}
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </aside>
    </div>
  );
}
