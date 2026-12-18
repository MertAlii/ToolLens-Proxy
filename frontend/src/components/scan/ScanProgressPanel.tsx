import { CheckCircle2, Radar } from "lucide-react";
import { motion } from "motion/react";
import { useApp } from "../../lib/theme";
import type { ScanProgressEvent } from "../../lib/typesExtra";
import { SpotlightCard } from "../reactbits/SpotlightCard";

const STAGES: Array<{ id: string; tr: string; en: string }> = [
  { id: "prepare", tr: "Hazırlık", en: "Prepare" },
  { id: "ast", tr: "AST & Kurallar", en: "AST & Rules" },
  { id: "protocol", tr: "Sözleşmeler", en: "Contracts" },
  { id: "research", tr: "Dokümanlar", en: "Docs" },
  { id: "honeypot", tr: "Honeypot", en: "Honeypot" },
  { id: "scoring", tr: "Skorlama", en: "Scoring" },
];

export function ScanProgressPanel({
  target,
  progress,
}: {
  target: string;
  progress: ScanProgressEvent | null;
}) {
  const { resolvedLang, resolvedReducedMotion } = useApp();
  const tr = resolvedLang === "tr";
  const pct = Math.max(10, Math.min(100, progress?.percent ?? 15));
  const stageIdx = Math.max(
    0,
    STAGES.findIndex((s) => s.id === progress?.stage),
  );
  const message =
    (tr ? progress?.message_tr : progress?.message_en) ||
    (tr ? "Hedef inceleniyor ve güvenlik kontrolleri hazırlanıyor..." : "Inspecting target and preparing security checks...");

  return (
    <SpotlightCard className="p-5 sm:p-6 space-y-5" style={{ borderRadius: 20 }} data-testid="scan-progress-panel">
      <div className="flex flex-wrap items-center gap-5">
        <div className="relative w-16 h-16 rounded-2xl flex items-center justify-center shrink-0 border border-[var(--border)] bg-[var(--subtle)]">
          {!resolvedReducedMotion && (
            <motion.span
              className="absolute inset-1.5 rounded-xl border-2 border-[var(--accent)] opacity-35"
              animate={{ scale: [1, 1.12, 1], opacity: [0.45, 0.12, 0.45] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
            />
          )}
          <Radar className="w-7 h-7 text-[var(--accent)]" />
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <span className="truncate font-mono text-[12.5px] font-medium text-[var(--fg)]">{target}</span>
            <span className="tabular-num font-mono text-[12px] font-semibold text-[var(--accent)]">{pct}%</span>
          </div>

          <div className="w-full h-2 rounded-full overflow-hidden bg-[var(--subtle)] border border-[var(--border)]">
            <motion.div
              className="h-full rounded-full"
              style={{ background: "var(--accent)" }}
              initial={{ width: "12%" }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: resolvedReducedMotion ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>

          <p className="m-0 text-[13px] text-[var(--muted)]">{message}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-2 border-t border-[var(--border)]">
        {STAGES.map((st, idx) => {
          const done = idx < stageIdx;
          const active = idx === stageIdx;
          return (
            <div
              key={st.id}
              className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11.5px] border"
              style={{
                borderColor: active ? "var(--accent-border)" : "var(--border)",
                background: active ? "var(--accent-soft)" : "var(--subtle)",
                color: active ? "var(--accent)" : done ? "var(--safe)" : "var(--muted)",
                fontWeight: active ? 600 : 500,
              }}
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ opacity: done || active ? 1 : 0.35 }} />
              <span className="truncate">{tr ? st.tr : st.en}</span>
            </div>
          );
        })}
      </div>
    </SpotlightCard>
  );
}
