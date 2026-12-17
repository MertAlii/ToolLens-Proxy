import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bot, ChevronRight, FileCode2, Puzzle, Webhook, Wrench } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { SkillArtifactItem, Verdict } from "../../lib/types";
import { AnimatedList } from "../reactbits/AnimatedList";
import { GlassSurface } from "../reactbits/GlassSurface";
import {
  ClientIcon,
  MacSquircleIcon,
  StatusPill,
  type SquircleTone,
  type StatusTone,
} from "../ui/Primitives";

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
  const [showFixId, setShowFixId] = useState<string | null>(null);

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
        {items.map((item, idx) => {
          const rowId = `${item.id || item.path}-${idx}`;
          const isOpen = expandedId === rowId;
          const verdict = item.verdict ?? (item.findings.length > 0 ? "caution" : "safe");
          const tone = verdictTone(verdict);
          const km = kindMeta(item.kind, tr);
          const first = item.findings[0];
          const remediation = first
            ? (tr && first.remediation_tr ? first.remediation_tr : first.remediation) || ""
            : "";
          const isFixOpen = showFixId === rowId;

          return (
            <div key={rowId} data-testid="skill-row">
              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : rowId)}
                className="w-full px-4 py-3 grid grid-cols-12 gap-2 items-center text-left border-0 bg-transparent cursor-pointer row-interactive"
              >
                <div className="col-span-6 sm:col-span-5 flex items-center gap-2.5 min-w-0">
                  <ChevronRight
                    className="w-3.5 h-3.5 shrink-0"
                    style={{
                      color: "var(--muted)",
                      transform: isOpen ? "rotate(90deg)" : "rotate(0deg)",
                      transition: "transform 160ms var(--ease-out)",
                    }}
                  />
                  <ClientIcon name={item.client} size={15} />
                  <div className="min-w-0">
                    <div
                      className="truncate"
                      style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}
                      title={item.path}
                    >
                      {item.name}
                    </div>
                    <div
                      className="sm:hidden truncate"
                      style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}
                    >
                      {clientLabel(item.client, tr)} · {km.label}
                    </div>
                  </div>
                </div>

                <div className="col-span-3 hidden sm:flex items-center gap-2 min-w-0">
                  <MacSquircleIcon icon={km.icon} tone={km.tone} size={20} />
                  <span className="truncate" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                    {clientLabel(item.client, tr)} · {km.label}
                  </span>
                </div>

                <div className="col-span-4 sm:col-span-2 flex items-center gap-1.5">
                  <StatusPill tone={tone} label={verdictLabel(verdict)} />
                  {item.findings.length > 1 && (
                    <span
                      className="mono-num"
                      style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}
                    >
                      ×{item.findings.length}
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
                      className="px-4 pb-3.5 pt-2.5 ml-4 sm:ml-6 mr-4 mb-3 space-y-2.5"
                      style={{
                        borderRadius: "var(--r-md)",
                        background: "var(--subtle)",
                        border: "1px solid var(--border)",
                      }}
                    >
                      {item.findings.length === 0 ? (
                        <p className="m-0" style={{ fontSize: "var(--text-body)", color: "var(--fg)" }}>
                          {tr
                            ? "Bu dosyada şüpheli bir kalıp bulunmadı."
                            : "No suspicious patterns found in this file."}
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {item.findings.map((f, fIdx) => {
                            const fText =
                              (tr && f.description_tr ? f.description_tr : f.description) ||
                              (tr && f.title_tr ? f.title_tr : f.title);
                            return (
                              <div key={`${f.rule_id}-${fIdx}`} className="flex flex-wrap items-baseline gap-2">
                                <span
                                  className="leading-snug break-words"
                                  style={{ fontSize: "var(--text-body)", color: "var(--fg)" }}
                                >
                                  {fText}
                                </span>
                                {f.rule_id && (
                                  <span
                                    className="mono-num px-1.5 py-0.5 shrink-0"
                                    style={{
                                      borderRadius: "var(--r-xs)",
                                      background: "var(--surface)",
                                      border: "1px solid var(--border)",
                                      fontSize: "var(--text-caption)",
                                      color: "var(--muted)",
                                    }}
                                  >
                                    {f.rule_id}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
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
                        {remediation && (
                          <button
                            type="button"
                            onClick={() => setShowFixId(isFixOpen ? null : rowId)}
                            className="btn-secondary !h-7 !px-2.5"
                            style={{ fontSize: "var(--text-meta)" }}
                          >
                            {isFixOpen
                              ? tr ? "Öneriyi gizle" : "Hide fix"
                              : tr ? "Nasıl düzeltilir?" : "How to fix"}
                          </button>
                        )}
                      </div>

                      {isFixOpen && remediation && (
                        <div
                          className="p-2.5 leading-snug"
                          style={{
                            borderRadius: "var(--r-sm)",
                            background: "var(--safe-bg)",
                            color: "var(--fg)",
                            fontSize: "var(--text-meta)",
                          }}
                        >
                          {remediation}
                        </div>
                      )}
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
