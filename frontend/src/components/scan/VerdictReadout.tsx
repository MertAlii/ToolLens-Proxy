import React from "react";
import { Database, Folder, Globe } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { Verdict } from "../../lib/types";
import { SpotlightCard } from "../reactbits/SpotlightCard";
import { Orb } from "../reactbits/Orb";
import { CountUp } from "../reactbits/CountUp";
import { ShinyText } from "../reactbits/ShinyText";
import { BlurText } from "../reactbits/BlurText";
import { MacSquircleIcon, StatusPill, type SquircleTone, type StatusTone } from "../ui/Primitives";
import { CalibrationScale, type ReadoutTone } from "../ui/Readout";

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

const VERDICT_HUE: Record<string, number> = {
  safe: 215,
  caution: 38,
  high_risk: 18,
  critical_risk: 350,
  insufficient_evidence: 215,
};

const VERDICT_TONE: Record<string, ReadoutTone> = {
  safe: "safe",
  caution: "caution",
  high_risk: "high",
  critical_risk: "critical",
  insufficient_evidence: "neutral",
};

export function EmptyLensHero({ onQuickScan }: { onQuickScan: (target: string) => void }) {
  const { resolvedLang } = useApp();
  const tr = resolvedLang === "tr";

  return (
    <SpotlightCard className="p-5 sm:p-6 space-y-5" style={{ borderRadius: 20 }}>
      <div className="flex flex-wrap items-center gap-6">
        <Orb size={136} hue={215} hoverIntensity={0.28} />
        <div className="flex-1 min-w-[220px] space-y-2">
          <StatusPill tone="accent" label="ToolLens Optical Engine v2.0" />
          <h2 className="m-0" style={{ fontSize: "var(--text-page)", fontWeight: 600 }}>
            <BlurText text={tr ? "ToolLens Optik Mercek Hazır" : "ToolLens Optical Lens Ready"} />
          </h2>
          <p className="m-0 max-w-xl" style={{ fontSize: "var(--text-body)", color: "var(--muted)" }}>
            {tr
              ? "AST analizi, canlı araç sözleşmesi doğrulaması ve OWASP MCP01–10 denetimi için yukarıdan bir hedef girin veya aşağıdan hızlı başlayın."
              : "Enter any MCP server above or start with an official reference target for AST analysis and OWASP MCP01–10 auditing."}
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
            <SpotlightCard className="p-3.5 flex items-center gap-3 h-full" style={{ borderRadius: 16 }}>
              <MacSquircleIcon icon={s.icon} tone={s.tone} size={32} />
              <div className="min-w-0">
                <div className="truncate" style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-body)", fontWeight: 600, color: "var(--fg)" }}>
                  {s.label}
                </div>
                <div className="truncate" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                  {tr ? s.descTr : s.descEn}
                </div>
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
  const hue = scanning ? 215 : (VERDICT_HUE[vKey] ?? 215);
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
        <Orb size={136} hue={hue} hoverIntensity={scanning ? 0.45 : 0.25} forceHoverState={scanning} />

        <div className="flex-1 min-w-[220px] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2">
              <span className="tl-readout-num" style={{ fontSize: "var(--text-verdict)", lineHeight: 1, color: "var(--fg)" }}>
                {numericScore === null ? "—" : <CountUp to={numericScore} />}
              </span>
              {numericScore !== null && (
                <span style={{ fontSize: "var(--text-title)", color: "var(--muted)" }}>/ 100</span>
              )}
            </div>

            {!scanning && (
              <StatusPill
                tone={tone as StatusTone}
                label={verdictLabel}
              />
            )}
          </div>

          <CalibrationScale
            value={numericScore}
            min={0}
            max={100}
            tone={tone}
            leftLabel="0"
            centerLabel={t("scan.riskScaleLabel")}
            rightLabel="100"
          />

          <div style={{ fontSize: "var(--text-body)", color: "var(--muted)" }}>
            {scanning ? <ShinyText>{t("scan.readingTools")}</ShinyText> : summary}
          </div>
        </div>
      </div>

      <div className="pt-3 flex flex-wrap items-center justify-between gap-3" style={{ borderTop: "1px solid var(--border)" }}>
        <div className="flex flex-wrap items-center gap-3 min-w-0" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
          <span className="truncate" style={{ fontWeight: 500, color: "var(--fg)" }}>{target}</span>
          {timeText && <span className="tabular-num">{timeText}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {rightSlot}
          {!rightSlot && onOpenReport && (
            <button type="button" onClick={onOpenReport} className="btn-secondary !h-7 !px-3" style={{ fontSize: "var(--text-meta)" }}>
              {t("scan.openReport")}
            </button>
          )}
        </div>
      </div>
    </SpotlightCard>
  );
}
