import React from "react";
import { motion } from "motion/react";
import { Database, Folder, Globe } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { Verdict } from "../../lib/types";
import { SpotlightCard } from "../reactbits/SpotlightCard";
import { CountUp } from "../reactbits/CountUp";
import { ShinyText } from "../reactbits/ShinyText";
import { MacSquircleIcon, StatusPill, type SquircleTone, type StatusTone } from "../ui/Primitives";

const STARTER_TARGETS: Array<{
  label: string;
  descTr: string;
  descEn: string;
  target: string;
  icon: typeof Database;
  tone: SquircleTone;
}> = [
  { label: "server-memory", descTr: "Bilgi grafiği MCP sunucusu", descEn: "Knowledge graph MCP server", target: "npx -y @modelcontextprotocol/server-memory", icon: Database, tone: "blue" },
  { label: "server-filesystem", descTr: "Yerel dosya erişim sunucusu", descEn: "Local filesystem MCP server", target: "npx -y @modelcontextprotocol/server-filesystem", icon: Folder, tone: "amber" },
  { label: "server-fetch", descTr: "Web getirme MCP sunucusu", descEn: "Web fetch MCP server", target: "npx -y @modelcontextprotocol/server-fetch", icon: Globe, tone: "violet" },
];

const VERDICT_TONE: Record<string, StatusTone> = {
  safe: "safe",
  caution: "caution",
  high_risk: "high",
  critical_risk: "critical",
  insufficient_evidence: "neutral",
};

const TONE_STROKE: Record<StatusTone, string> = {
  safe: "var(--safe)",
  caution: "var(--caution)",
  high: "var(--high)",
  critical: "var(--critical)",
  neutral: "var(--muted)",
  accent: "var(--accent)",
};

export function CircularRiskGauge({
  score,
  tone,
  scanning,
}: {
  score: number | null;
  tone: StatusTone;
  scanning?: boolean;
}) {
  const { resolvedReducedMotion } = useApp();
  const size = 132;
  const strokeWidth = 10;
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const clamped = score === null ? 0 : Math.max(0, Math.min(100, score));
  const dashOffset = circumference * (1 - clamped / 100);
  const stroke = TONE_STROKE[tone] || "var(--muted)";

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      data-testid="risk-gauge-ring"
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--border-strong)"
          strokeWidth={strokeWidth}
          strokeDasharray={score === null && !scanning ? "4 5" : undefined}
          opacity={score === null && !scanning ? 0.65 : 0.35}
        />

        {scanning ? (
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={`${circumference * 0.28} ${circumference}`}
            animate={resolvedReducedMotion ? undefined : { rotate: 360 }}
            transition={{ repeat: Infinity, duration: 1.2, ease: "linear" }}
            style={{ transformOrigin: "50% 50%" }}
          />
        ) : score !== null ? (
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={stroke}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={resolvedReducedMotion ? false : { strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: dashOffset }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          />
        ) : null}
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="tl-readout-num text-[28px] font-semibold leading-none tracking-tight text-[var(--fg)]">
          {scanning ? "…" : score === null ? "—" : <CountUp to={Math.round(clamped)} />}
        </span>
        {score !== null && !scanning && (
          <span className="mt-1 font-mono text-[11px] text-[var(--muted)]">/ 100</span>
        )}
      </div>
    </div>
  );
}

export function EmptyLensHero({ onQuickScan }: { onQuickScan: (target: string) => void }) {
  const { resolvedLang } = useApp();
  const tr = resolvedLang === "tr";

  return (
    <SpotlightCard className="p-5 space-y-4" style={{ borderRadius: 16 }}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-mono text-[var(--muted)]">{tr ? "Hızlı referans hedefleri" : "Reference targets"}</span>
          <p className="mt-0.5 text-[13px] text-[var(--muted)]">
            {tr ? "Yukarıya hedef girin veya resmi bir sunucuyla hemen taramayı deneyin." : "Enter any target above or test an official MCP server directly."}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {STARTER_TARGETS.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => onQuickScan(s.target)}
            className="text-left border-0 bg-transparent p-0 cursor-pointer"
          >
            <SpotlightCard className="p-3.5 flex items-center gap-3 h-full" style={{ borderRadius: 14 }}>
              <MacSquircleIcon icon={s.icon} tone={s.tone} size={30} />
              <div className="min-w-0">
                <div className="truncate font-mono text-[13px] font-semibold text-[var(--fg)]">{s.label}</div>
                <div className="truncate text-[12px] text-[var(--muted)]">{tr ? s.descTr : s.descEn}</div>
              </div>
            </SpotlightCard>
          </button>
        ))}
      </div>
    </SpotlightCard>
  );
}

export function VerdictReadout({
  target,
  score,
  verdict,
  scanning = false,
  summary,
  timestamp,
  onOpenReport,
  rightSlot,
}: {
  target: string;
  score: number | null;
  verdict: Verdict | string;
  scanning?: boolean;
  summary?: string;
  timestamp?: string;
  onOpenReport?: () => void;
  rightSlot?: React.ReactNode;
}) {
  const { t, resolvedLang } = useApp();
  const vKey = (verdict || "insufficient_evidence").toLowerCase();
  const tone = scanning ? "neutral" : (VERDICT_TONE[vKey] ?? "neutral");
  const isInsufficient = score === null || vKey === "insufficient_evidence";
  const numericScore = scanning || isInsufficient ? null : Math.round(score);
  const verdictLabel = t(`verdict.${vKey}` as Parameters<typeof t>[0]);

  const timeText = timestamp
    ? new Date(timestamp).toLocaleString(resolvedLang === "tr" ? "tr-TR" : "en-US", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  return (
    <SpotlightCard className="p-5 sm:p-6 space-y-4" style={{ borderRadius: 20 }}>
      <div className="flex flex-wrap items-center gap-6">
        <CircularRiskGauge score={numericScore} tone={tone} scanning={scanning} />

        <div className="flex-1 min-w-[220px] space-y-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[12px] font-medium uppercase tracking-wider text-[var(--muted)]">
              {t("scan.riskScaleLabel")}
            </span>
            {!scanning && <StatusPill tone={tone} label={verdictLabel} />}
          </div>

          <div className="text-[13.5px] text-[var(--muted)]">
            {scanning ? <ShinyText>{t("scan.readingTools")}</ShinyText> : summary}
          </div>
        </div>
      </div>

      <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)]">
        <div className="flex flex-wrap items-center gap-3 min-w-0 text-[12.5px] text-[var(--muted)]">
          <span className="truncate font-medium text-[var(--fg)]">{target}</span>
          {timeText && <span className="tabular-num">{timeText}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {rightSlot}
          {!rightSlot && onOpenReport && (
            <button type="button" onClick={onOpenReport} className="btn-secondary !h-7 !px-3 text-[12px]">
              {t("scan.openReport")}
            </button>
          )}
        </div>
      </div>
    </SpotlightCard>
  );
}
