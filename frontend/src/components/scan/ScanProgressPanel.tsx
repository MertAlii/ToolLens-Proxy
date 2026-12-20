import { CheckCircle2, Circle, Radar } from "lucide-react";
import { motion } from "motion/react";
import { Badge, Card, Code, Divider, ProgressBar, StatusDot, Text } from "@astryxdesign/core";
import { useApp } from "../../lib/theme";
import type { ScanProgressEvent } from "../../lib/typesExtra";

const STAGES: Array<{ id: string; tr: string; en: string }> = [
  { id: "prepare", tr: "Hazırlık", en: "Prepare" },
  { id: "ast", tr: "AST & Kurallar", en: "AST & Rules" },
  { id: "protocol", tr: "Sözleşmeler", en: "Contracts" },
  { id: "research", tr: "Dokümanlar", en: "Docs" },
  { id: "honeypot", tr: "Honeypot", en: "Honeypot" },
  { id: "ai_triage", tr: "AI Doğrulama", en: "AI Triage" },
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
  const pct = Math.max(8, Math.min(100, Math.round(progress?.percent ?? 15)));
  const foundIdx = STAGES.findIndex((s) => s.id === progress?.stage);
  const stageIdx = foundIdx >= 0 ? foundIdx : 0;
  const activeStageLabel = tr ? STAGES[stageIdx].tr : STAGES[stageIdx].en;

  const message =
    (tr ? progress?.message_tr : progress?.message_en) ||
    (tr
      ? "Hedef inceleniyor ve güvenlik kontrolleri hazırlanıyor..."
      : "Inspecting target and preparing security checks...");

  return (
    <Card padding={5} data-testid="scan-progress-panel">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-4 sm:gap-5">
          <div className="relative w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 border border-[var(--border)] bg-[var(--surface)]">
            {!resolvedReducedMotion && (
              <motion.span
                className="absolute inset-1.5 rounded-xl border-2 border-[var(--accent)] opacity-35"
                animate={{ scale: [1, 1.12, 1], opacity: [0.45, 0.12, 0.45] }}
                transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
              />
            )}
            <Radar className="w-6 h-6 text-[var(--accent)]" />
          </div>

          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <StatusDot variant="accent" label={activeStageLabel} />
                <Badge variant="info" label={activeStageLabel} />
                <span className="truncate max-w-[360px]">
                  <Code size="inherit">{target}</Code>
                </span>
              </div>
              <Text type="label" color="accent" hasTabularNumbers>
                {pct}%
              </Text>
            </div>

            <ProgressBar
              label={tr ? "Tarama ilerlemesi" : "Scan progress"}
              isLabelHidden
              value={pct}
              max={100}
              variant="accent"
            />

            <Text type="supporting" color="secondary" as="p" className="m-0">
              {message}
            </Text>
          </div>
        </div>

        <Divider />

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {STAGES.map((st, idx) => {
            const done = idx < stageIdx;
            const active = idx === stageIdx;
            return (
              <div
                key={st.id}
                className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg border min-w-0"
                style={{
                  borderColor: active ? "var(--accent-border)" : "var(--border)",
                  background: active ? "var(--accent-soft)" : done ? "var(--safe-bg)" : "var(--surface)",
                  color: active ? "var(--accent-ink)" : done ? "var(--safe)" : "var(--muted)",
                }}
              >
                {done ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : active ? (
                  <StatusDot variant="accent" label={tr ? st.tr : st.en} />
                ) : (
                  <Circle className="w-3.5 h-3.5 shrink-0 opacity-40" />
                )}
                <Text
                  type="supporting"
                  color="inherit"
                  weight={active || done ? "semibold" : "normal"}
                  className="truncate"
                >
                  {tr ? st.tr : st.en}
                </Text>
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
