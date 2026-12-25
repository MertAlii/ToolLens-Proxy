import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  Bot,
  ChevronRight,
  FileCode2,
  HelpCircle,
  Puzzle,
  ShieldCheck,
  Sparkles,
  Terminal,
  Webhook,
  Wrench,
} from "lucide-react";
import { Badge, Button, Card, Code, Text } from "@astryxdesign/core";
import { useApp } from "../../lib/theme";
import type { SkillArtifactItem, Verdict } from "../../lib/types";
import {
  groupSkillFindings,
  readActionHint,
  readPlainReason,
  type EnrichedFinding,
} from "./skillFindingsHelpers";
import { SkillCodeViewer } from "./SkillCodeViewer";
import { AnimatedList } from "../reactbits/AnimatedList";
import {
  ClientIcon,
  MacSquircleIcon,
  StatusPill,
  type SquircleTone,
  type StatusTone,
} from "../ui/Primitives";

type EnrichedSkillItem = SkillArtifactItem & {
  artifact_kind?: "skill" | "plugin" | "hook" | "rule" | "script" | string;
};

function verdictTone(verdict: Verdict | string): StatusTone {
  switch (verdict) {
    case "critical_risk":
      return "critical";
    case "high_risk":
      return "high";
    case "caution":
      return "caution";
    case "safe":
      return "safe";
    default:
      return "neutral";
  }
}

function formatScanTime(iso: string | undefined, tr: boolean): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const now = new Date();
  if (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  ) {
    return tr ? "bugün" : "today";
  }
  const diffDays = Math.floor((now.getTime() - d.getTime()) / 86_400_000);
  if (diffDays === 1) return tr ? "dün" : "yesterday";
  return d.toLocaleDateString(tr ? "tr-TR" : "en-US", { month: "short", day: "numeric" });
}

function kindMeta(kind: string, tr: boolean): { label: string; tone: SquircleTone; icon: typeof Puzzle } {
  const k = (kind || "skill").toLowerCase();
  if (k === "plugin") return { label: tr ? "Eklenti" : "Plugin", tone: "violet", icon: Puzzle };
  if (k === "hook") return { label: "Hook", tone: "amber", icon: Webhook };
  if (k === "rule") return { label: tr ? "Kural" : "Rule", tone: "blue", icon: FileCode2 };
  if (k === "script") return { label: tr ? "Betik" : "Script", tone: "slate", icon: Terminal };
  return { label: "Skill", tone: "emerald", icon: Wrench };
}

function clientLabel(client: string, tr: boolean): string {
  const c = (client || "custom").toLowerCase();
  if (c === "antigravity") return "Antigravity";
  if (c === "claude") return "Claude Code";
  if (c === "codex") return "Codex";
  if (c === "cursor") return "Cursor";
  if (c === "windsurf") return "Windsurf";
  if (c === "copilot") return "Copilot";
  return tr ? "Özel" : "Custom";
}

function shortSubPath(fullPath: string): string {
  const parts = fullPath.replace(/\\/g, "/").split("/").filter(Boolean);
  if (parts.length <= 1) return "";
  return parts.slice(-Math.min(4, parts.length)).join("/");
}

export function SkillsTable({
  items,
  onAskAi,
}: {
  items: SkillArtifactItem[];
  onAskAi: (item: SkillArtifactItem) => void;
}) {
  const { resolvedLang, t } = useApp();
  const tr = resolvedLang === "tr";
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [codeOpenFor, setCodeOpenFor] = useState<Record<string, { open: boolean; line: number | null }>>({});

  const openCodeAt = (rowId: string, line: number | null = null) => {
    setCodeOpenFor((prev) => ({
      ...prev,
      [rowId]: { open: true, line },
    }));
  };

  const toggleCode = (rowId: string) => {
    setCodeOpenFor((prev) => {
      const cur = prev[rowId];
      return {
        ...prev,
        [rowId]: { open: !(cur?.open), line: cur?.line ?? null },
      };
    });
  };

  const verdictLabel = (v: Verdict | string) => {
    if (v === "safe") return t("verdict.safe");
    if (v === "caution") return t("verdict.caution");
    if (v === "high_risk") return t("verdict.high_risk");
    if (v === "critical_risk") return t("verdict.critical_risk");
    return t("verdict.insufficient_evidence");
  };

  return (
    <Card padding={0} className="overflow-hidden min-w-0">
      <div
        className="px-4 py-2.5 grid grid-cols-12 gap-2"
        style={{
          borderBottom: "1px solid var(--border)",
          background: "var(--surface)",
          fontSize: "var(--text-caption)",
          color: "var(--muted)",
          fontWeight: 600,
        }}
      >
        <span className="col-span-6 sm:col-span-5">{tr ? "Öğe" : "Item"}</span>
        <span className="col-span-3 hidden sm:block">{tr ? "Uygulama ve Tür" : "App & Kind"}</span>
        <span className="col-span-4 sm:col-span-2">{tr ? "Durum" : "Status"}</span>
        <span className="col-span-2 text-right">{tr ? "Tarama" : "Checked"}</span>
      </div>

      <AnimatedList className="divide-y divide-[var(--border)]">
        {items.map((rawItem, idx) => {
          const item = rawItem as EnrichedSkillItem;
          const rowId = `${item.id || item.path}-${idx}`;
          const isOpen = expandedId === rowId;
          const verdict = item.verdict ?? (item.findings.length > 0 ? "caution" : "safe");
          const aiReviewed = Boolean(item.ai_reviewed);
          const aiFpCleared = Boolean(item.ai_false_positive && verdict === "safe");
          const isFlagged = verdict !== "safe";
          const isSevere = verdict === "critical_risk" || verdict === "high_risk";
          const tone = verdictTone(verdict);
          const effectiveKind = item.artifact_kind || item.kind || "skill";
          const km = kindMeta(effectiveKind, tr);
          const findings = item.findings as EnrichedFinding[];
          const aiSub = (tr ? item.ai_subtitle_tr : item.ai_subtitle_en) || "";
          const aiWhy = (tr ? item.ai_why_tr : item.ai_why_en) || "";
          const aiAct = (tr ? item.ai_action_tr : item.ai_action_en) || "";
          const primaryReason = isFlagged
            ? (aiSub || (findings[0] ? readPlainReason(findings[0], tr) : ""))
            : aiSub;
          const actionHint = aiAct || (isFlagged ? readActionHint(findings, verdict, tr) : "");
          const subPath = shortSubPath(item.path);
          const canOpenIde = Boolean(item.path) && !item.path.startsWith("zip://");
          const codeState = codeOpenFor[rowId];

          return (
            <div key={rowId} data-testid="skill-row" className="min-w-0">
              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : rowId)}
                className="w-full px-4 py-3 grid grid-cols-12 gap-2 items-center text-left border-0 bg-transparent cursor-pointer row-interactive min-w-0"
              >
                <div className="col-span-6 sm:col-span-5 flex items-start gap-2.5 min-w-0">
                  <ChevronRight
                    className="w-3.5 h-3.5 shrink-0 mt-1"
                    style={{
                      color: "var(--muted)",
                      transform: isOpen ? "rotate(90deg)" : "rotate(0deg)",
                      transition: "transform 160ms var(--ease-out)",
                    }}
                  />
                  <div className="mt-0.5 shrink-0">
                    <ClientIcon name={item.client} size={15} />
                  </div>
                  <div className="min-w-0 space-y-0.5 flex-1">
                    <Text type="label" color="primary" weight="medium" display="block" maxLines={1}>
                      {item.name}
                    </Text>
                    {subPath && subPath !== item.name && (
                      <Text type="code" color="secondary" size="xsm" display="block" maxLines={1}>
                        {subPath}
                      </Text>
                    )}
                    {primaryReason ? (
                      <div
                        className="truncate text-[12px]"
                        style={{ color: isFlagged ? (isSevere ? "var(--critical)" : "var(--caution)") : "var(--muted)" }}
                      >
                        {primaryReason}
                      </div>
                    ) : (
                      <div className="sm:hidden truncate text-[12px]" style={{ color: "var(--muted)" }}>
                        {clientLabel(item.client, tr)} · {km.label}
                      </div>
                    )}
                  </div>
                </div>

                <div className="col-span-3 hidden sm:flex items-center gap-2 min-w-0">
                  <MacSquircleIcon icon={km.icon} tone={km.tone} size={20} />
                  <Text type="supporting" color="secondary" maxLines={1}>
                    {clientLabel(item.client, tr)} · {km.label}
                  </Text>
                </div>

                <div className="col-span-4 sm:col-span-2 flex flex-wrap items-center gap-1 min-w-0">
                  <StatusPill tone={tone} label={verdictLabel(verdict)} />
                  {aiReviewed && (
                    <Badge
                      variant="purple"
                      icon={<Sparkles className="w-2.5 h-2.5" />}
                      label={aiFpCleared ? "FP" : "AI"}
                    />
                  )}
                  {isFlagged && findings.length > 1 && (
                    <Text type="code" color="secondary" size="xsm" hasTabularNumbers>
                      ×{findings.length}
                    </Text>
                  )}
                </div>

                <div className="col-span-2 text-right">
                  <Text type="supporting" color="secondary" hasTabularNumbers>
                    {formatScanTime(item.scanned_at, tr)}
                  </Text>
                </div>
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="overflow-hidden"
                  >
                    <div
                      className="px-4 pb-3.5 pt-3 ml-3 sm:ml-6 mr-3 sm:mr-4 mb-3 space-y-3 rounded-[var(--r-md)] border border-[var(--border)] min-w-0"
                      style={{ background: "var(--surface)" }}
                    >
                      {!isFlagged ? (
                        <div className="space-y-2">
                          <div className="flex items-start gap-2">
                            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "var(--safe)" }} />
                            <Text type="body" color="primary" as="p" className="m-0 leading-snug">
                              {aiWhy || (tr
                                ? "Bu dosyada şüpheli bir komut veya gizli yönlendirme bulunmadı."
                                : "No suspicious commands or hidden instructions were found in this file.")}
                            </Text>
                          </div>
                          {aiAct && (
                            <Text type="supporting" color="secondary" as="p" className="m-0 pl-6">
                              {aiAct}
                            </Text>
                          )}
                          {aiFpCleared && findings.length > 0 && (
                            <div className="pl-6">
                              <Code color="secondary" className="text-[11.5px] break-all">
                                {tr ? "Statik kural (AI yanlış pozitif dedi): " : "Dismissed static rule(s): "}
                                {Array.from(new Set(findings.map((f) => f.rule_id).filter(Boolean))).join(", ")}
                              </Code>
                            </div>
                          )}
                          {!aiFpCleared && findings.length > 0 && (
                            <div
                              className="p-2.5 ml-6 space-y-1.5 rounded-[var(--r-sm)] border border-[var(--border)]"
                              style={{ background: "var(--card)" }}
                              data-testid="skill-safe-info-note"
                            >
                              <div className="text-[11.5px] font-medium" style={{ color: "var(--muted)" }}>
                                {tr ? "Bilgi notu (düşük etki)" : "Low-impact informational note"}
                              </div>
                              {groupSkillFindings(findings, tr).map((g, gIdx) => (
                                <div key={`${g.ruleId}-${gIdx}`} className="space-y-1 min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {g.ruleId && (
                                      <Code color="secondary" className="text-[11px] px-1.5 py-0.5 rounded-[var(--r-xs)] border border-[var(--border)]">
                                        {g.ruleId}
                                      </Code>
                                    )}
                                    {g.lines.slice(0, 5).map((ln) => (
                                      <button
                                        key={ln}
                                        type="button"
                                        disabled={!canOpenIde}
                                        onClick={() => openCodeAt(rowId, ln)}
                                        className="font-mono text-[11px] px-1.5 py-0.5 rounded-[var(--r-xs)] border border-[var(--border)] cursor-pointer hover:border-[var(--border-strong)] disabled:cursor-default tabular-num"
                                        style={{ background: "var(--surface)", color: "var(--muted)" }}
                                      >
                                        {tr ? "Satır" : "Line"} {ln}
                                      </button>
                                    ))}
                                  </div>
                                  {g.evidence && (
                                    <code
                                      className="block truncate px-2 py-1 mono-num text-[11px] rounded-[var(--r-xs)] border border-[var(--border)]"
                                      style={{ background: "var(--surface)", color: "var(--muted)" }}
                                      title={g.evidence}
                                    >
                                      {g.evidence}
                                    </code>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : (
                        <>
                          <div
                            className="p-3 space-y-2 rounded-[var(--r-sm)] border border-[var(--border)] min-w-0"
                            style={{ background: isSevere ? "var(--critical-bg)" : "var(--caution-bg)" }}
                            data-testid="skill-why-flagged"
                          >
                            <div
                              className="flex items-center gap-1.5 text-[12px] font-semibold"
                              style={{ color: isSevere ? "var(--critical)" : "var(--caution)" }}
                            >
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              {tr ? "Neden riskli?" : "Why flagged?"}
                            </div>

                            {aiWhy && (
                              <Text type="body" color="primary" weight="medium" as="p" className="m-0 leading-snug break-words">
                                {aiWhy}
                              </Text>
                            )}

                            <div className="space-y-2 min-w-0">
                              {groupSkillFindings(findings, tr).map((g, gIdx) => (
                                <div key={`${g.ruleId}-${gIdx}`} className="space-y-1 min-w-0">
                                  <Text type="body" color="primary" as="p" className="m-0 leading-snug break-words">
                                    {g.reason}
                                  </Text>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {g.ruleId && (
                                      <Code color="secondary" className="text-[11px] px-1.5 py-0.5 rounded-[var(--r-xs)] border border-[var(--border)]">
                                        {g.ruleId}
                                      </Code>
                                    )}
                                    {g.count > 1 && (
                                      <Text type="code" size="xsm" weight="semibold" hasTabularNumbers>
                                        ×{g.count}
                                      </Text>
                                    )}
                                    {g.lines.slice(0, 5).map((ln) => (
                                      <button
                                        key={ln}
                                        type="button"
                                        disabled={!canOpenIde}
                                        onClick={() => openCodeAt(rowId, ln)}
                                        className="font-mono text-[11px] px-1.5 py-0.5 rounded-[var(--r-xs)] border border-[var(--border)] cursor-pointer hover:border-[var(--border-strong)] disabled:cursor-default tabular-num"
                                        style={{ background: "var(--card)", color: "var(--color-text-secondary)" }}
                                      >
                                        {tr ? "Satır" : "Line"} {ln}
                                      </button>
                                    ))}
                                  </div>
                                  {g.evidence && (
                                    <code
                                      className="block truncate px-2 py-1 mono-num text-[11px] rounded-[var(--r-xs)] border border-[var(--border)]"
                                      style={{ background: "var(--card)", color: "var(--muted)" }}
                                      title={g.evidence}
                                    >
                                      {g.evidence}
                                    </code>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>

                          <div
                            className="p-3 space-y-1 rounded-[var(--r-sm)] border border-[var(--border)]"
                            style={{ background: "var(--card)" }}
                            data-testid="skill-action-hint"
                          >
                            <div className="flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: "var(--ink-strong)" }}>
                              <HelpCircle className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                              {tr ? "Ne yapmalıyım?" : "What should I do?"}
                            </div>
                            <Text type="supporting" color="secondary" as="p" className="m-0 leading-snug break-words">
                              {actionHint}
                            </Text>
                          </div>
                        </>
                      )}

                      <Text type="code" color="secondary" size="xsm" wordBreak="break-all" display="block">
                        {item.path}
                      </Text>

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <Button
                          size="sm"
                          variant="primary"
                          icon={<Bot className="w-3.5 h-3.5" />}
                          label={t("report.askAi")}
                          onClick={() => onAskAi(item)}
                        />
                        {canOpenIde && (
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={<FileCode2 className="w-3.5 h-3.5" />}
                            label={
                              codeState?.open
                                ? tr ? "Kodu Gizle" : "Hide Code"
                                : tr ? "Kodu Görüntüle (IDE)" : "Inspect Code (IDE)"
                            }
                            onClick={() => toggleCode(rowId)}
                            data-testid="skill-open-ide-btn"
                          />
                        )}
                      </div>

                      {canOpenIde && codeState?.open && (
                        <SkillCodeViewer
                          filePath={item.path}
                          itemName={item.name}
                          initialLine={codeState.line}
                          onAskAi={() => onAskAi(item)}
                          onClose={() =>
                            setCodeOpenFor((prev) => ({
                              ...prev,
                              [rowId]: { open: false, line: prev[rowId]?.line ?? null },
                            }))
                          }
                        />
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </AnimatedList>
    </Card>
  );
}
