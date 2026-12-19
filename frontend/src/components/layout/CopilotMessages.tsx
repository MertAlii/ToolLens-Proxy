import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { ToolCallItem } from "../../lib/types";
import { useApp } from "../../lib/theme";
import { StatusDot } from "../ui/Primitives";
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

function ToolCallTrace({ item }: { item: ToolCallItem }) {
  const [open, setOpen] = useState(false);
  const hasOutput = item.output !== undefined && item.output !== null;
  const failed = item.status === "error" || item.status === "blocked";

  return (
    <div data-testid="copilot-tool-pill" style={{ borderBottom: "1px solid var(--border)" }}>
      <button
        type="button"
        onClick={() => hasOutput && setOpen((v) => !v)}
        className="w-full py-1.5 flex items-center justify-between gap-2 text-left border-0 bg-transparent cursor-pointer"
      >
        <span className="flex items-center gap-2 min-w-0">
          <StatusDot tone={failed ? "critical" : "safe"} />
          <span
            className="shrink-0"
            style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)", color: failed ? "var(--critical)" : "var(--violet)", fontWeight: 600 }}
          >
            {item.tool_name}
          </span>
          {item.summary && (
            <span className="truncate" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
              {item.summary}
            </span>
          )}
        </span>
        {hasOutput && (
          <ChevronRight
            className="w-3.5 h-3.5 shrink-0"
            style={{
              color: "var(--muted)",
              transform: open ? "rotate(90deg)" : "rotate(0deg)",
              transition: "transform 140ms var(--ease-out)",
            }}
          />
        )}
      </button>
      {open && hasOutput && (
        <pre
          className="m-0 mb-2 p-2 overflow-x-auto max-h-36 mac-scroll"
          style={{
            background: "var(--subtle)",
            borderRadius: "var(--r-sm)",
            fontFamily: "var(--font-mono)",
            fontSize: "var(--text-caption)",
            color: "var(--muted)",
          }}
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
  const tr = resolvedLang === "tr";

  if (messages.length === 0) {
    return (
      <div className="py-6 flex flex-col items-start gap-2.5">
        <div
          className="w-8 h-8 rounded-[9px] flex items-center justify-center text-[12px] font-semibold"
          style={{ background: "linear-gradient(135deg, var(--accent), var(--violet))", color: "#ffffff" }}
        >
          TL
        </div>
        <div className="space-y-1">
          <div style={{ fontSize: "var(--text-title)", fontWeight: 500, color: "var(--ink-strong)" }}>
            ToolLens Copilot
          </div>
          <p className="m-0" style={{ fontSize: "var(--text-meta)", lineHeight: "19px", color: "var(--muted)" }}>
            {tr
              ? "Taramaları, OWASP MCP bulgularını, canlı proxy engellemelerini ve eklenti risklerini inceleyebilirim."
              : "Ask about scans, OWASP MCP findings, live proxy blocks, or plugin risks on this screen."}
          </p>
        </div>
        {aiContext?.title && (
          <span
            className="px-2.5 py-0.5 text-[11px] font-medium"
            style={{ background: "var(--subtle)", color: "var(--ink-strong)", borderRadius: "var(--r-full)" }}
          >
            {aiContext.title}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {messages.map((m) =>
        m.role === "user" ? (
          <div key={m.id} className="flex flex-col items-end gap-1">
            {m.contextChip && (
              <span style={{ fontSize: "var(--text-caption)", color: "var(--accent)" }}>
                {m.contextChip}
              </span>
            )}
            <div
              className="px-3.5 py-2 whitespace-pre-wrap break-words max-w-[88%]"
              style={{
                background: "var(--accent)",
                color: "var(--accent-fg)",
                borderRadius: "var(--r-lg)",
                fontSize: "var(--text-body)",
                lineHeight: "20px",
              }}
            >
              {m.text}
            </div>
          </div>
        ) : (
          <div key={m.id} className="space-y-2.5 max-w-[72ch]">
            {m.thought && (
              <div>
                <button
                  type="button"
                  onClick={() => onToggleThought(m.id)}
                  className="inline-flex items-center gap-1 bg-transparent border-0 p-0 cursor-pointer"
                  style={{ fontSize: "var(--text-meta)", color: "var(--violet)", fontWeight: 500 }}
                >
                  <span>{t("ai.thought")}</span>
                  <ChevronDown
                    className="w-3 h-3"
                    style={{
                      transform: openThoughts[m.id] ? "rotate(180deg)" : "rotate(0deg)",
                      transition: "transform 140ms var(--ease-out)",
                    }}
                  />
                </button>
                {openThoughts[m.id] && (
                  <pre
                    className="mt-1.5 mb-0 p-2.5 whitespace-pre-wrap break-words"
                    style={{
                      background: "var(--subtle)",
                      borderRadius: "var(--r-sm)",
                      fontFamily: "var(--font-mono)",
                      fontSize: "var(--text-caption)",
                      color: "var(--muted)",
                    }}
                  >
                    {m.thought}
                  </pre>
                )}
              </div>
            )}

            {m.toolCalls && m.toolCalls.length > 0 && (
              <div style={{ borderTop: "1px solid var(--border)" }}>
                {m.toolCalls.map((tc, idx) => (
                  <ToolCallTrace key={`${m.id}-tc-${idx}`} item={tc} />
                ))}
              </div>
            )}

            <div style={{ fontSize: "var(--text-body)", lineHeight: "20px", color: "var(--fg)" }}>
              <CopilotMarkdown
                msgId={m.id}
                content={m.text}
                streaming={Boolean(streaming && m.id === messages[messages.length - 1]?.id)}
              />
            </div>

            {m.approvals?.map((app) => (
              <div
                key={app.approval_id}
                className="p-3 space-y-2"
                style={{
                  background: "var(--subtle)",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--r-lg)",
                }}
              >
                <div style={{ fontSize: "var(--text-meta)", fontWeight: 600, color: "var(--caution)" }}>
                  {t("ai.approvalTitle")}
                </div>
                <div
                  className="break-all"
                  style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)", color: "var(--fg)" }}
                >
                  {app.tool_name}({JSON.stringify(app.arguments)})
                </div>
                {app.status === "pending" ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onConfirm(m.id, app.approval_id, true)}
                      className="btn-primary !h-7 !px-3"
                      style={{ fontSize: "var(--text-meta)" }}
                    >
                      {t("ai.approve")}
                    </button>
                    <button
                      type="button"
                      onClick={() => onConfirm(m.id, app.approval_id, false)}
                      className="btn-ghost !h-7 !px-2.5"
                      style={{ fontSize: "var(--text-meta)" }}
                    >
                      {t("ai.reject")}
                    </button>
                  </div>
                ) : (
                  <StatusDot tone={app.status === "approved" ? "safe" : "neutral"} label={app.status} />
                )}
              </div>
            ))}
          </div>
        ),
      )}
    </div>
  );
}
