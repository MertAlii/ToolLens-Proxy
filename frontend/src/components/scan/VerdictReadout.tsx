import React from "react";
import { useApp } from "../../lib/theme";
import type { Verdict } from "../../lib/types";
import { Readout, type ReadoutTone } from "../ui/Readout";
import { StatusDot, type StatusTone } from "../ui/Primitives";
import { RiveSlot } from "../ui/RiveSlot";

const VERDICT_TONE: Record<string, ReadoutTone> = {
  safe: "safe",
  caution: "caution",
  high_risk: "high",
  critical_risk: "critical",
  insufficient_evidence: "neutral",
};

const VERDICT_RIVE_NUM: Record<string, number> = {
  safe: 1,
  caution: 2,
  high_risk: 3,
  critical_risk: 3,
  insufficient_evidence: 0,
};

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
  const displayVal = scanning || isInsufficient ? "—" : Math.round(score);
  const verdictLabel = t(`verdict.${vKey}` as Parameters<typeof t>[0]);

  const timeText = timestamp
    ? new Date(timestamp).toLocaleString(resolvedLang === "tr" ? "tr-TR" : "en-US", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  const footnote = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-3 min-w-0">
        <span className="truncate" style={{ fontWeight: 500, color: "var(--fg)" }}>
          {target}
        </span>
        {timeText && <span className="tabular-num">{timeText}</span>}
      </div>
      {onOpenReport && (
        <button
          type="button"
          onClick={onOpenReport}
          className="btn-ghost !h-6 !px-1"
          style={{ color: "var(--accent)", fontSize: "var(--text-meta)" }}
        >
          {t("scan.openReport")}
        </button>
      )}
    </div>
  );

  return (
    <Readout
      title={t("scan.lastVerdict")}
      value={displayVal}
      numericValue={scanning || isInsufficient ? null : Math.round(score)}
      tone={tone}
      scaleLabel={t("scan.riskScaleLabel")}
      summary={scanning ? t("scan.readingTools") : summary}
      footnote={footnote}
      leftSlot={
        <RiveSlot
          name="scan-spectrum"
          stateMachine="Main"
          inputs={{
            scanning,
            progress: scanning ? 0.55 : 1,
            verdict: scanning ? 0 : (VERDICT_RIVE_NUM[vKey] ?? 0),
          }}
          width={64}
          height={64}
        />
      }
      rightSlot={
        <div className="flex flex-col items-end gap-2">
          {!scanning && <StatusDot tone={tone as StatusTone} label={verdictLabel} />}
          {rightSlot}
        </div>
      }
    />
  );
}
