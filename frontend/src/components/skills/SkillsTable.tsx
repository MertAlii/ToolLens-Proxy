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
import { useApp } from "../../lib/theme";
import type { SkillArtifactItem, Verdict } from "../../lib/types";
import {
  groupSkillFindings,
  readActionHint,
  readPlainReason,
  type EnrichedFinding,
} from "./skillFindingsHelpers";
import { AnimatedList } from "../reactbits/AnimatedList";
import { GlassSurface } from "../reactbits/GlassSurface";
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

  const verdictLabel = (v: Verdict | string) => {
    if (v === "safe") return t("verdict.safe");
    if (v === "caution") return t("verdict.caution");
    if (v === "high_risk") return t("verdict.high_risk");
    if (v === "critical_risk") return t("verdict.critical_risk");
    return t("verdict.insufficient_evidence");
  };

  return (
    <GlassSurface radius={18} className="overflow-hidden">
      <div
        className="px-4 py-2.5 grid grid-cols-12 gap-2"
        style={{
          borderBottom: "1px solid var(--border)",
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
          const isFlagged = verdict !== "safe" || (!aiReviewed && item.findings.length > 0);
          const isSevere = verdict === "critical_risk" || verdict === "high_risk";
          const tone = verdictTone(verdict);
          const effectiveKind = item.artifact_kind || item.kind || "skill";
          const km = kindMeta(effectiveKind, tr);
          const findings = item.findings as EnrichedFinding[];
          const aiSub = (tr ? item.ai_subtitle_tr : item.ai_subtitle_en) || "";
          const aiWhy = (tr ? item.ai_why_tr : item.ai_why_en) || "";
          const aiAct = (tr ? item.ai_action_tr : item.ai_action_en) || "";
          const primaryReason = aiSub || (findings[0] ? readPlainReason(findings[0], tr) : "");
          const actionHint = aiAct || (isFlagged ? readActionHint(findings, verdict, tr) : "");
          const subPath = shortSubPath(item.path);

          return (
            <div key={rowId} data-testid="skill-row">
              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : rowId)}
                className="w-full px-4 py-3 grid grid-cols-12 gap-2 items-center text-left border-0 bg-transparent cursor-pointer row-interactive"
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
                  <div className="min-w-0 space-y-0.5">
                    <div
                      className="truncate"
                      style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}
                      title={item.path}
                    >
                      {item.name}
                    </div>
                    {subPath && subPath !== item.name && (
                      <div
                        className="mono-num truncate"
                        style={{ fontSize: "0.75rem", color: "var(--muted)" }}
                        title={item.path}
                      >
                        {subPath}
                      </div>
                    )}
                    {primaryReason ? (
                      <div
                        className="truncate"
                        style={{
                          fontSize: "var(--text-caption)",
                          color: isFlagged ? (isSevere ? "var(--critical)" : "var(--caution)") : "var(--muted)",
                        }}
                      >
                        {primaryReason}
                      </div>
                    ) : (
                      <div
                        className="sm:hidden truncate"
                        style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}
                      >
                        {clientLabel(item.client, tr)} · {km.label}
                      </div>
                    )}
                  </div>
                </div>

                <div className="col-span-3 hidden sm:flex items-center gap-2 min-w-0">
                  <MacSquircleIcon icon={km.icon} tone={km.tone} size={20} />
                  <span className="truncate" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                    {clientLabel(item.client, tr)} · {km.label}
                  </span>
                </div>

                <div className="col-span-4 sm:col-span-2 flex flex-wrap items-center gap-1">
                  <StatusPill tone={tone} label={verdictLabel(verdict)} />
                  {aiReviewed && (
                    <span
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-medium"
                      style={{ borderRadius: "var(--r-full)", background: "var(--violet-soft)", color: "var(--violet)" }}
                      title={item.ai_provider ? `AI: ${item.ai_provider}` : "AI reviewed"}
                    >
                      <Sparkles className="w-2.5 h-2.5" />
                      {aiFpCleared ? (tr ? "FP" : "FP") : "AI"}
                    </span>
                  )}
                  {isFlagged && findings.length > 1 && (
                    <span
                      className="mono-num"
                      style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}
                    >
                      ×{findings.length}
                    </span>
                  )}
                </div>

                <div
                  className="col-span-2 text-right tabular-num"
                  style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}
                >
                  {formatScanTime(item.scanned_at, tr)}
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
                      className="px-4 pb-3.5 pt-3 ml-4 sm:ml-6 mr-4 mb-3 space-y-3"
                      style={{
                        borderRadius: "var(--r-md)",
                        background: "var(--subtle)",
                        border: "1px solid var(--border)",
                      }}
                    >
                      {!isFlagged ? (
                        <div className="space-y-2">
                          <div className="flex items-start gap-2">
                            <ShieldCheck
                              className="w-4 h-4 shrink-0 mt-0.5"
                              style={{ color: "var(--safe)" }}
                            />
                            <p className="m-0 leading-snug" style={{ fontSize: "var(--text-body)", color: "var(--fg)" }}>
                              {aiWhy || (tr
                                ? "Bu dosyada şüpheli bir komut veya gizli yönlendirme bulunmadı."
                                : "No suspicious commands or hidden instructions were found in this file.")}
                            </p>
                          </div>
                          {aiAct && (
                            <p className="m-0 pl-6 text-[12px]" style={{ color: "var(--muted)" }}>
                              {aiAct}
                            </p>
                          )}
                          {aiFpCleared && findings.length > 0 && (
                            <div className="pl-6 mono-num text-[11px]" style={{ color: "var(--muted)" }}>
                              {tr ? "Statik kural (AI yanlış pozitif dedi): " : "Dismissed static rule(s): "}
                              {Array.from(new Set(findings.map((f) => f.rule_id).filter(Boolean))).join(", ")}
                            </div>
                          )}
                        </div>
                      ) : (
                        <>
                          {/* Plain-language "Why flagged?" card */}
                          <div
                            className="p-3 space-y-2"
                            style={{
                              borderRadius: "var(--r-sm)",
                              background: isSevere ? "var(--critical-bg)" : "var(--caution-bg)",
                              border: "1px solid var(--border)",
                            }}
                            data-testid="skill-why-flagged"
                          >
                            <div
                              className="flex items-center gap-1.5"
                              style={{
                                fontSize: "var(--text-caption)",
                                fontWeight: 600,
                                color: isSevere ? "var(--critical)" : "var(--caution)",
                              }}
                            >
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              {tr ? "Neden riskli?" : "Why flagged?"}
                            </div>

                            {aiWhy && (
                              <p className="m-0 leading-snug break-words" style={{ fontSize: "var(--text-body)", color: "var(--fg)", fontWeight: 500 }}>
                                {aiWhy}
                              </p>
                            )}

                            <div className="space-y-2">
                              {groupSkillFindings(findings, tr).map((g, gIdx) => (
                                <div key={`${g.ruleId}-${gIdx}`} className="space-y-1">
                                  <p
                                    className="m-0 leading-snug break-words"
                                    style={{ fontSize: "var(--text-body)", color: "var(--fg)" }}
                                  >
                                    {g.reason}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {g.ruleId && (
                                      <span
                                        className="mono-num inline-block px-1.5 py-0.5"
                                        style={{
                                          borderRadius: "var(--r-xs)",
                                          background: "var(--surface)",
                                          border: "1px solid var(--border)",
                                          fontSize: "var(--text-caption)",
                                          color: "var(--muted)",
                                        }}
                                      >
                                        {g.ruleId}
                                      </span>
                                    )}
                                    {g.count > 1 && (
                                      <span className="mono-num text-[11px] font-semibold" style={{ color: isSevere ? "var(--critical)" : "var(--caution)" }}>
                                        ×{g.count}
                                      </span>
                                    )}
                                    {g.lines.length > 0 && (
                                      <span className="mono-num text-[11px]" style={{ color: "var(--muted)" }}>
                                        {tr ? "Satır" : "Line"} {g.lines.slice(0, 5).join(", ")}
                                      </span>
                                    )}
                                  </div>
                                  {g.evidence && (
                                    <code
                                      className="block truncate px-2 py-1 mono-num text-[11px]"
                                      style={{ background: "var(--surface)", border: "1px solid var(--border)", borderRadius: "var(--r-xs)", color: "var(--muted)" }}
                                      title={g.evidence}
                                    >
                                      {g.evidence}
                                    </code>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Plain-language "What should I do?" card */}
                          <div
                            className="p-3 space-y-1"
                            style={{
                              borderRadius: "var(--r-sm)",
                              background: "var(--surface)",
                              border: "1px solid var(--border)",
                            }}
                            data-testid="skill-action-hint"
                          >
                            <div
                              className="flex items-center gap-1.5"
                              style={{
                                fontSize: "var(--text-caption)",
                                fontWeight: 600,
                                color: "var(--fg)",
                              }}
                            >
                              <HelpCircle className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                              {tr ? "Ne yapmalıyım?" : "What should I do?"}
                            </div>
                            <p
                              className="m-0 leading-snug break-words"
                              style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}
                            >
                              {actionHint}
                            </p>
                          </div>
                        </>
                      )}

                      <div
                        className="mono-num break-all"
                        style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}
                      >
                        {item.path}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => onAskAi(item)}
                          className="btn-primary !h-7 !px-2.5"
                          style={{ fontSize: "var(--text-meta)" }}
                        >
                          <Bot className="w-3.5 h-3.5" />
                          {t("report.askAi")}
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </AnimatedList>
    </GlassSurface>
  );
}
