import { useState } from "react";
import { Check, ChevronDown, ShieldAlert, Terminal, X } from "lucide-react";
import type { ToolCallItem } from "../../lib/types";
import { useApp } from "../../lib/theme";
import { CopilotMarkdown } from "./CopilotMarkdown";

export interface PendingApproval {
  approval_id: string;
  tool_name: string;
  arguments: Record<string, unknown>;
  status: "pending" | "approved" | "rejected";
  result?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  thought?: string;
  contextChip?: string;
  toolCalls?: ToolCallItem[];
  approvals?: PendingApproval[];
}

function ToolCallPill({ item }: { item: ToolCallItem }) {
  const [open, setOpen] = useState(false);
  const hasOutput = item.output !== undefined && item.output !== null;
  return (
    <div
      className="rounded-[9px] overflow-hidden"
      style={{ background: "var(--bg-subtle)", border: "1px solid var(--border)" }}
      data-testid="copilot-tool-pill"
    >
      <button
        type="button"
        onClick={() => hasOutput && setOpen((v) => !v)}
        className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left border-0 bg-transparent cursor-pointer"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <Terminal className="w-3 h-3 shrink-0" style={{ color: "var(--safe)" }} />
          <span className="mono-num text-[11px] shrink-0" style={{ color: "var(--ink-strong)", fontWeight: 600 }}>
            {item.tool_name}
          </span>
          {item.summary && (
            <span className="text-[11px] truncate" style={{ color: "var(--ink-secondary)" }}>
              · {item.summary}
            </span>
          )}
        </div>
        {hasOutput && (
          <ChevronDown
            className="w-3 h-3 shrink-0"
            style={{
              color: "var(--ink-muted)",
              transform: open ? "rotate(180deg)" : "rotate(0deg)",
              transition: "transform 150ms var(--ease-enter)",
            }}
          />
        )}
      </button>
      {open && hasOutput && (
        <pre
          className="m-0 px-2.5 py-2 text-[10.5px] overflow-x-auto max-h-40 mono-num"
          style={{ borderTop: "1px solid var(--border)", color: "var(--ink-secondary)" }}
        >
          {typeof item.output === "string" ? item.output : JSON.stringify(item.output, null, 2)}
        </pre>
      )}
    </div>
  );
}

export function CopilotMessages({
  messages,
  streaming,
  openThoughts,
  onToggleThought,
  onConfirm,
}: {
  messages: ChatMessage[];
  streaming?: boolean;
  openThoughts: Record<string, boolean>;
  onToggleThought: (id: string) => void;
  onConfirm: (msgId: string, approvalId: string, approved: boolean) => void;
}) {
  const { aiContext, resolvedLang, t } = useApp();

  if (messages.length === 0) {
    return (
      <div className="py-6 space-y-2">
        <div className="text-[13.5px]" style={{ fontWeight: 600, color: "var(--ink-strong)" }}>
          {resolvedLang === "tr" ? "ToolLens Güvenlik Copilot" : "ToolLens Security Copilot"}
        </div>
        <p className="text-xs m-0 leading-relaxed" style={{ color: "var(--ink-secondary)" }}>
          {resolvedLang === "tr"
            ? "Taramaları, OWASP MCP bulgularını, canlı proxy engellemelerini ve eklenti risklerini anında inceleyebilirim."
            : "Ask about scans, OWASP MCP findings, live proxy blocks, or skill/plugin risks on this screen."}
        </p>
        {aiContext?.title && (
          <span
            className="glass-pill text-[11px]"
            style={{ background: "var(--accent-soft)", color: "var(--accent-ink)" }}
          >
            {aiContext.title}
          </span>
        )}
      </div>
    );
  }

  return (
    <>
      {messages.map((m) => (
        <div key={m.id} className="space-y-1.5">
          {m.role === "user" ? (
            <div className="flex flex-col items-end gap-1">
              {m.contextChip && (
                <span
                  className="glass-pill text-[10.5px]"
                  style={{ background: "var(--accent-soft)", color: "var(--accent-ink)" }}
                >
                  {m.contextChip}
                </span>
              )}
              <div
                className="rounded-[12px] px-3 py-2 text-[13px] whitespace-pre-wrap break-words max-w-[90%]"
                style={{ background: "var(--bg-subtle)", color: "var(--ink-strong)" }}
              >
                {m.text}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {m.thought && (
                <div>
                  <button
                    type="button"
                    onClick={() => onToggleThought(m.id)}
                    className="inline-flex items-center gap-1 text-[11.5px] bg-transparent border-0 p-0 cursor-pointer"
                    style={{ color: "var(--ink-muted)", fontWeight: 500 }}
                  >
                    <span>{t("ai.thought")}</span>
                    <ChevronDown
                      className="w-3 h-3"
                      style={{
                        transform: openThoughts[m.id] ? "rotate(180deg)" : "rotate(0deg)",
                        transition: "transform 150ms var(--ease-enter)",
                      }}
                    />
                  </button>
                  <div className={`t-acc-panel ${openThoughts[m.id] ? "is-open" : ""}`}>
                    <div className="t-acc-panel-inner">
                      <pre
                        className="mt-1.5 mb-0 p-2 rounded-[8px] text-[11px] whitespace-pre-wrap break-words mono-num"
                        style={{ background: "var(--bg-subtle)", color: "var(--ink-secondary)" }}
                      >
                        {m.thought}
                      </pre>
                    </div>
                  </div>
                </div>
              )}

              {m.toolCalls && m.toolCalls.length > 0 && (
                <div className="space-y-1">
                  {m.toolCalls.map((tc, idx) => (
                    <ToolCallPill key={`${m.id}-tc-${idx}`} item={tc} />
                  ))}
                </div>
              )}

              <CopilotMarkdown
                msgId={m.id}
                content={m.text}
                streaming={Boolean(streaming && m.id === messages[messages.length - 1]?.id)}
              />

              {m.approvals?.map((app) => (
                <div
                  key={app.approval_id}
                  className="rounded-[10px] p-3 space-y-2"
                  style={{ background: "var(--caution-bg)", border: "1px solid rgba(217,119,6,0.28)" }}
                >
                  <div className="flex items-center gap-1.5 text-xs" style={{ color: "var(--caution)", fontWeight: 600 }}>
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    <span>{t("ai.approvalTitle")}</span>
                  </div>
                  <div className="mono-num text-[11.5px] break-all" style={{ color: "var(--ink-strong)" }}>
                    {app.tool_name}({JSON.stringify(app.arguments)})
                  </div>
                  {app.status === "pending" ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onConfirm(m.id, app.approval_id, true)}
                        className="btn-primary !h-7 !px-2.5 !text-xs"
                      >
                        <Check className="w-3 h-3" />
                        {t("ai.approve")}
                      </button>
                      <button
                        type="button"
                        onClick={() => onConfirm(m.id, app.approval_id, false)}
                        className="btn-danger !h-7 !px-2.5 !text-xs"
                      >
                        <X className="w-3 h-3" />
                        {t("ai.reject")}
                      </button>
                    </div>
                  ) : (
                    <span className="glass-pill text-[10.5px] uppercase" style={{ background: "var(--bg-subtle)" }}>
                      {app.status}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </>
  );
}
