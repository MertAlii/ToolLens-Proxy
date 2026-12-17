import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { ArrowUp, Maximize2, Minimize2, X } from "lucide-react";
import { api, streamAiChat } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import { RiveSlot } from "../ui/RiveSlot";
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
  const { aiProviders, refreshAiProviders } = useDataCache();
  const location = useLocation();

  const [expanded, setExpanded] = useState(false);
  const [followUpsOpen, setFollowUpsOpen] = useState(true);
  const [selectedProvider, setSelectedProvider] = useState(settings.ai_provider || "");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [openThoughts, setOpenThoughts] = useState<Record<string, boolean>>({});
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (aiOpen && aiProviders.length === 0) void refreshAiProviders();
  }, [aiOpen, aiProviders.length, refreshAiProviders]);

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
        { prompt, provider: selectedProvider || undefined, page_context: pageCtxStr, target: aiContext?.target, lang: resolvedLang },
        (ev) => {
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
                  approvals: (m.approvals || []).map((a) =>
                    a.approval_id === approvalId ? { ...a, status: approved ? "approved" : "rejected", result: res.reply } : a,
                  ),
                },
          ),
        );
      } catch { /* ignore */ }
  };

  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const inkMode = hasError ? 3 : streaming ? (lastAssistant?.text ? 2 : 1) : 0;

  const panelBody = (
    <div
      className="h-full flex flex-col"
      style={{ background: "var(--surface)", borderLeft: "1px solid var(--border)" }}
      data-testid="copilot-pane"
    >
      <div className="px-4 py-2.5 shrink-0 space-y-1" style={{ borderBottom: "1px solid var(--border)" }}>
        <div className="h-7 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <RiveSlot name="copilot-ink" stateMachine="Main" inputs={{ mode: inkMode }} width={20} height={20} />
            <span style={{ fontSize: "var(--text-body)", fontWeight: 600, color: "var(--fg)" }}>
              {t("ai.title")}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <select
              value={selectedProvider}
              onChange={(e) => setSelectedProvider(e.target.value)}
              className="border-0 bg-transparent cursor-pointer max-w-[116px] truncate"
              style={{ fontSize: "var(--text-meta)", color: "var(--muted)", fontWeight: 500 }}
              aria-label="AI Provider"
            >
              {aiProviders.length === 0 ? (
                <option value="">Auto</option>
              ) : (
                aiProviders.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.label || p.name}{p.model ? ` (${p.model})` : ""}
                  </option>
                ))
              )}
            </select>
            <button type="button" onClick={() => setExpanded((v) => !v)} className="btn-ghost !h-7 !w-7 !p-0 hidden min-[1180px]:inline-flex" aria-label={expanded ? "Compact Copilot" : "Expand Copilot"}>
              {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
            <button type="button" onClick={() => setAiOpen(false)} className="btn-ghost !h-7 !w-7 !p-0" aria-label={t("common.close")}>
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="truncate" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
          {routeLabel}
          {aiContext?.title ? ` › ${aiContext.title}` : ""}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4">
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
          <div className="p-2.5 space-y-1" style={{ border: "1px solid var(--border)", borderRadius: "var(--r-lg)" }}>
            <div className="flex items-center justify-between px-1">
              <span style={{ fontSize: "var(--text-caption)", color: "var(--muted)", fontWeight: 500 }}>
                {t("ai.followUps")}
              </span>
              <button
                type="button"
                onClick={() => setFollowUpsOpen(false)}
                className="btn-ghost !h-5 !w-5 !p-0"
                aria-label={t("common.close")}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            {followUps.map((q) => (
              <button
                key={q}
                type="button"
                disabled={streaming}
                onClick={() => void sendPrompt(q)}
                className="w-full px-1.5 py-1 text-left border-0 bg-transparent cursor-pointer row-interactive rounded-[6px]"
                style={{ fontSize: "var(--text-meta)", color: "var(--fg)" }}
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
          className="flex items-center gap-2 pl-3.5 pr-1.5 py-1.5"
          style={{
            background: "var(--input-bg)",
            border: "1px solid var(--border)",
            borderRadius: "var(--r-xl)",
          }}
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t("ai.placeholder")}
            className="flex-1 min-w-0 border-0 bg-transparent focus:outline-none"
            style={{ fontSize: "var(--text-body)", color: "var(--fg)" }}
          />
          <button
            type="submit"
            disabled={streaming || !input.trim()}
            className="w-7 h-7 rounded-full border-0 flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
            style={{ background: "var(--accent)", color: "#ffffff" }}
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
