import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { SkillArtifactItem, Verdict } from "../../lib/types";
import { StatusDot, type StatusTone } from "../ui/Primitives";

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
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return tr ? "bugün" : "today";
  const diffDays = Math.floor((now.getTime() - d.getTime()) / 86_400_000);
  if (diffDays === 1) return tr ? "dün" : "yesterday";
  return d.toLocaleDateString(tr ? "tr-TR" : "en-US", { month: "short", day: "numeric" });
}

function kindLabel(kind: string, tr: boolean): string {
  const k = (kind || "skill").toLowerCase();
  if (k === "plugin") return tr ? "Eklenti" : "Plugin";
  if (k === "hook") return "Hook";
  if (k === "rule") return tr ? "Kural" : "Rule";
  if (k === "script") return tr ? "Betik" : "Script";
  return "Skill";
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
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse" style={{ fontSize: "var(--text-body)" }}>
        <thead>
          <tr style={{ borderBottom: "1px solid var(--border)", color: "var(--muted)", fontSize: "var(--text-meta)" }}>
            <th className="py-2 pr-3 font-medium">{tr ? "Ad" : "Name"}</th>
            <th className="py-2 px-3 font-medium">{tr ? "Kaynak" : "Source"}</th>
            <th className="py-2 px-3 font-medium">{tr ? "Tür" : "Kind"}</th>
            <th className="py-2 px-3 font-medium">{tr ? "Karar" : "Verdict"}</th>
            <th className="py-2 pl-3 font-medium text-right">{tr ? "Son tarama" : "Last scan"}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, idx) => {
            const rowId = `${item.id || item.path}-${idx}`;
            const isOpen = expandedId === rowId;
            const verdict = item.verdict ?? (item.findings.length > 0 ? "caution" : "safe");
            const tone = verdictTone(verdict);
            const first = item.findings[0];
            const explanation = first
              ? (tr && first.description_tr ? first.description_tr : first.description) ||
                (tr && first.title_tr ? first.title_tr : first.title)
              : tr
                ? "Bu dosyada güvenlik bulgusu tespit edilmedi."
                : "No security findings detected in this artifact.";
            const remediation = first
              ? (tr && first.remediation_tr ? first.remediation_tr : first.remediation) || ""
              : "";
            const isFixOpen = showFixId === rowId;

            return (
              <tr
                key={rowId}
                className="row-interactive cursor-pointer align-top"
                style={{ borderBottom: "1px solid var(--border)" }}
                onClick={() => setExpandedId(isOpen ? null : rowId)}
                data-testid="skill-row"
              >
                <td className="py-2.5 pr-3 min-w-[200px]">
                  <div className="flex items-center gap-2">
                    <ChevronRight
                      className="w-3.5 h-3.5 shrink-0"
                      style={{
                        color: "var(--muted)",
                        transform: isOpen ? "rotate(90deg)" : "rotate(0deg)",
                        transition: "transform 140ms var(--ease-out)",
                      }}
                    />
                    <span
                      className="status-dot-circle shrink-0"
                      style={{
                        background:
                          tone === "safe"
                            ? "var(--safe)"
                            : tone === "critical"
                              ? "var(--critical)"
                              : tone === "high"
                                ? "var(--high)"
                                : "var(--caution)",
                      }}
                      aria-hidden="true"
                    />
                    <span className="truncate max-w-[280px]" style={{ fontWeight: 500, color: "var(--fg)" }} title={item.path}>
                      {item.name}
                    </span>
                  </div>

                  {isOpen && (
                    <div
                      className="mt-2 pl-7 space-y-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                        <span style={{ color: "var(--fg)" }}>{explanation}</span>
                        {first?.rule_id && (
                          <span className="mono-num" style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>
                            {first.rule_id}
                          </span>
                        )}
                      </div>

                      <div className="mono-num truncate max-w-[520px]" style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }} title={item.path}>
                        {item.path}
                      </div>

                      <div className="flex flex-wrap items-center gap-4 pt-0.5" style={{ fontSize: "var(--text-meta)" }}>
                        <button
                          type="button"
                          onClick={() => onAskAi(item)}
                          className="border-0 bg-transparent p-0 cursor-pointer"
                          style={{ color: "var(--accent)", fontWeight: 500 }}
                        >
                          {t("report.askAi")}
                        </button>
                        {remediation && (
                          <button
                            type="button"
                            onClick={() => setShowFixId(isFixOpen ? null : rowId)}
                            className="border-0 bg-transparent p-0 cursor-pointer"
                            style={{ color: "var(--muted)", fontWeight: 500 }}
                          >
                            {isFixOpen
                              ? tr ? "Düzeltmeyi gizle" : "Hide fix"
                              : tr ? "Düzeltmeyi göster" : "Show fix"}
                          </button>
                        )}
                      </div>

                      {isFixOpen && remediation && (
                        <div
                          className="pt-1.5"
                          style={{
                            borderTop: "1px solid var(--border)",
                            fontSize: "var(--text-meta)",
                            color: "var(--fg)",
                          }}
                        >
                          {remediation}
                        </div>
                      )}
                    </div>
                  )}
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap" style={{ color: "var(--muted)" }}>
                  {clientLabel(item.client, tr)}
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap" style={{ color: "var(--muted)" }}>
                  {kindLabel(item.kind, tr)}
                </td>
                <td className="py-2.5 px-3 whitespace-nowrap">
                  <StatusDot tone={tone} label={verdictLabel(verdict)} />
                </td>
                <td className="py-2.5 pl-3 text-right whitespace-nowrap tabular-num" style={{ color: "var(--muted)", fontSize: "var(--text-meta)" }}>
                  {formatScanTime(item.scanned_at, tr)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
