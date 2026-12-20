import { useState } from "react";
import { motion } from "motion/react";
import {
  Badge,
  Banner,
  Button,
  Card,
  Code,
  CodeBlock,
  Collapsible,
  EmptyState,
  StatusDot,
  Text,
} from "@astryxdesign/core";
import { ChevronRight, Sparkles } from "lucide-react";
import type { ToolCallItem } from "../../lib/types";
import { useApp } from "../../lib/theme";
import { CopilotMarkdown } from "./CopilotMarkdown";
import { formatStatusLabel, type CopilotReference } from "./copilotHelpers";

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
  references?: CopilotReference[];
  statusStage?: string;
  statusElapsed?: number;
  errorText?: string;
  toolCalls?: ToolCallItem[];
  approvals?: PendingApproval[];
}

function ThinkingIndicator({
  stage,
  elapsedSeconds,
  tr,
  reducedMotion,
}: {
  stage?: string;
  elapsedSeconds: number;
  tr: boolean;
  reducedMotion: boolean;
}) {
  const label = formatStatusLabel(stage, tr);
  return (
    <div
      className="inline-flex items-center gap-2.5 py-1.5 px-2.5 rounded-full border"
      style={{
        background: "var(--color-background-card)",
        borderColor: "var(--border)",
      }}
      data-testid="copilot-thinking-indicator"
    >
      <span className="inline-flex items-center gap-1" aria-hidden="true">
        {[0, 1, 2].map((idx) =>
          reducedMotion ? (
            <span
              key={idx}
              className="w-1.5 h-1.5 rounded-full"
              style={{ background: "var(--color-text-secondary)" }}
            />
          ) : (
            <motion.span
              key={idx}
              className="w-1.5 h-1.5 rounded-full"
              style={{ background: "var(--color-text-primary)" }}
              animate={{ opacity: [0.3, 1, 0.3], y: [0, -2.5, 0] }}
              transition={{
                duration: 1.05,
                repeat: Infinity,
                delay: idx * 0.16,
                ease: "easeInOut",
              }}
            />
          ),
        )}
      </span>
      <span
        className={`text-[12px] font-medium ${reducedMotion ? "" : "mac-shiny-text"}`}
        style={reducedMotion ? { color: "var(--color-text-secondary)" } : undefined}
      >
        {label}
      </span>
      {elapsedSeconds > 0 && (
        <span
          className="text-[11px] tabular-num"
          style={{ color: "var(--color-text-disabled)" }}
        >
          {elapsedSeconds}s
        </span>
      )}
    </div>
  );
}

function ToolCallTrace({ item }: { item: ToolCallItem }) {
  const [open, setOpen] = useState(false);
  const hasOutput = item.output !== undefined && item.output !== null;
  const failed = item.status === "error" || item.status === "blocked";
  const outputText = hasOutput
    ? typeof item.output === "string"
      ? item.output
      : JSON.stringify(item.output, null, 2)
    : "";

  return (
    <div
      data-testid="copilot-tool-pill"
      className="border-b border-[var(--border)] last:border-b-0 min-w-0 max-w-full overflow-hidden"
    >
      <button
        type="button"
        onClick={() => hasOutput && setOpen((v) => !v)}
        className="w-full py-1.5 flex items-center justify-between gap-2 text-left border-0 bg-transparent cursor-pointer min-w-0"
      >
        <span className="flex items-center gap-2 min-w-0">
          <StatusDot
            variant={failed ? "error" : "success"}
            label={failed ? "Tool failed" : "Tool executed"}
          />
          <span className="truncate">
            <Code size="inherit" color={failed ? "primary" : "secondary"}>
              <span
                className="font-semibold"
                style={{ color: failed ? "var(--critical)" : "var(--violet)" }}
              >
                {item.tool_name}
              </span>
            </Code>
          </span>
          {item.summary && (
            <Text size="xsm" color="secondary" maxLines={1}>
              {item.summary}
            </Text>
          )}
        </span>
        {hasOutput && (
          <ChevronRight
            className="w-3.5 h-3.5 shrink-0"
            style={{
              color: "var(--color-text-secondary)",
              transform: open ? "rotate(90deg)" : "rotate(0deg)",
              transition: "transform 140ms var(--ease-out)",
            }}
          />
        )}
      </button>
      {open && hasOutput && (
        <div className="mb-2 min-w-0 max-w-full overflow-x-auto mac-scroll rounded-[var(--r-md)]">
          <CodeBlock
            code={outputText}
            language="json"
            size="sm"
            width="100%"
            maxHeight={180}
            isWrapped
            hasCopyButton
          />
        </div>
      )}
    </div>
  );
}

export function CopilotMessages({
  messages,
  streaming,
  streamingElapsed = 0,
  openThoughts,
  onToggleThought,
  onConfirm,
}: {
  messages: ChatMessage[];
  streaming?: boolean;
  streamingElapsed?: number;
  openThoughts: Record<string, boolean>;
  onToggleThought: (id: string) => void;
  onConfirm: (msgId: string, approvalId: string, approved: boolean) => void;
}) {
  const { aiContext, resolvedLang, resolvedReducedMotion, t } = useApp();
  const tr = resolvedLang === "tr";

  if (messages.length === 0) {
    return (
      <div className="py-6 space-y-3 min-w-0">
        <EmptyState
          isCompact
          icon={
            <span
              className="w-9 h-9 rounded-[var(--r-md)] inline-flex items-center justify-center"
              style={{
                background: "var(--color-background-card)",
                border: "1px solid var(--border-strong)",
                color: "var(--color-text-primary)",
              }}
            >
              <Sparkles size={18} strokeWidth={1.75} />
            </span>
          }
          title="ToolLens Copilot"
          description={
            tr
              ? "Proje veya MCP eklemek için @, Skill veya Plugin seçmek için / yazabilirsiniz."
              : "Type @ to attach a project or MCP, or / to reference an installed skill or plugin."
          }
        />
        {aiContext?.title && (
          <div className="flex justify-center">
            <Badge variant="neutral" label={aiContext.title} />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5 min-w-0 max-w-full">
      {messages.map((m, idx) => {
        const isLast = idx === messages.length - 1;
        const isLastStreaming = Boolean(streaming && isLast && m.role === "assistant");
        const showThinking =
          isLastStreaming && (!m.text.trim() || m.statusStage === "tool");
        const elapsed =
          typeof m.statusElapsed === "number" && m.statusElapsed > 0
            ? m.statusElapsed
            : streamingElapsed;

        if (m.role === "user") {
          return (
            <div key={m.id} className="flex flex-col items-end gap-1 min-w-0 max-w-full">
              {m.references && m.references.length > 0 && (
                <div className="flex flex-wrap justify-end gap-1 max-w-[90%]">
                  {m.references.map((r, ri) => (
                    <Badge
                      key={`${m.id}-ref-${ri}`}
                      variant="neutral"
                      label={`${r.kind === "project" || r.kind === "mcp" ? "@" : "/"}${r.name}`}
                    />
                  ))}
                </div>
              )}
              <div
                className="px-3.5 py-2 whitespace-pre-wrap break-words min-w-0 max-w-[88%] overflow-hidden rounded-2xl"
                style={{
                  background: "var(--color-background-inverted)",
                  color: "var(--color-on-accent)",
                  fontSize: "var(--text-body)",
                  lineHeight: "1.45",
                }}
              >
                {m.text}
              </div>
            </div>
          );
        }

        return (
          <div
            key={m.id}
            className="space-y-2.5 min-w-0 w-full max-w-full overflow-hidden"
          >
            {m.thought && (
              <Collapsible
                isOpen={Boolean(openThoughts[m.id])}
                onOpenChange={() => onToggleThought(m.id)}
                chevronPosition="end"
                trigger={
                  <Text size="xsm" weight="medium" color="secondary">
                    {t("ai.thought")}
                  </Text>
                }
              >
                <pre
                  className="mt-1.5 mb-0 p-2.5 whitespace-pre-wrap break-words overflow-x-auto max-w-full mac-scroll rounded-[var(--r-sm)] border border-[var(--border)]"
                  style={{
                    background: "var(--color-background-surface)",
                    fontFamily: "var(--font-family-code)",
                    fontSize: "11.5px",
                    color: "var(--color-text-secondary)",
                  }}
                >
                  {m.thought}
                </pre>
              </Collapsible>
            )}

            {m.toolCalls && m.toolCalls.length > 0 && (
              <div className="border-t border-b border-[var(--border)] min-w-0 max-w-full overflow-hidden">
                {m.toolCalls.map((tc, tIdx) => (
                  <ToolCallTrace key={`${m.id}-tc-${tIdx}`} item={tc} />
                ))}
              </div>
            )}

            {m.text.trim().length > 0 && (
              <div
                className="min-w-0 max-w-full overflow-hidden"
                style={{
                  fontSize: "var(--text-body)",
                  lineHeight: "1.5",
                  color: "var(--color-text-primary)",
                }}
              >
                <CopilotMarkdown
                  msgId={m.id}
                  content={m.text}
                  streaming={isLastStreaming}
                />
              </div>
            )}

            {showThinking && (
              <ThinkingIndicator
                stage={m.statusStage}
                elapsedSeconds={elapsed}
                tr={tr}
                reducedMotion={resolvedReducedMotion}
              />
            )}

            {m.errorText && (
              <div className="min-w-0 max-w-full overflow-hidden">
                <Banner
                  status="error"
                  title={t("common.error")}
                  description={m.errorText}
                />
              </div>
            )}

            {m.approvals?.map((app) => (
              <Card key={app.approval_id} variant="muted" padding={3}>
                <div className="space-y-2 min-w-0 max-w-full">
                  <Badge variant="warning" label={t("ai.approvalTitle")} />
                  <div className="break-all overflow-x-auto mac-scroll">
                    <Code size="inherit">
                      {app.tool_name}({JSON.stringify(app.arguments)})
                    </Code>
                  </div>
                  {app.status === "pending" ? (
                    <div className="flex items-center gap-2">
                      <Button
                        variant="primary"
                        size="sm"
                        label={t("ai.approve")}
                        onClick={() => onConfirm(m.id, app.approval_id, true)}
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        label={t("ai.reject")}
                        onClick={() => onConfirm(m.id, app.approval_id, false)}
                      />
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1.5">
                      <StatusDot
                        variant={app.status === "approved" ? "success" : "neutral"}
                        label={app.status}
                      />
                      <Text size="xsm" color="secondary">
                        {app.status}
                      </Text>
                    </span>
                  )}
                </div>
              </Card>
            ))}
          </div>
        );
      })}
    </div>
  );
}
