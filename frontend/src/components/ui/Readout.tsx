import React from "react";
import { Card, Text } from "@astryxdesign/core";

export type ReadoutTone = "neutral" | "safe" | "caution" | "high" | "critical";

const TONE_COLOR: Record<ReadoutTone, string> = {
  neutral: "var(--fg)",
  safe: "var(--safe)",
  caution: "var(--caution)",
  high: "var(--high)",
  critical: "var(--critical)",
};

export function CalibrationScale({
  value,
  min = 0,
  max = 100,
  target,
  tone = "neutral",
  leftLabel,
  centerLabel,
  rightLabel,
}: {
  value: number | null;
  min?: number;
  max?: number;
  target?: number;
  tone?: ReadoutTone;
  leftLabel?: string;
  centerLabel?: string;
  rightLabel?: string;
}) {
  const tickCount = 29;
  const span = Math.max(1, max - min);
  const clamped = value === null ? null : Math.max(min, Math.min(max, value));
  const pct = clamped === null ? null : ((clamped - min) / span) * 100;
  const targetPct =
    target !== undefined ? Math.max(0, Math.min(100, ((target - min) / span) * 100)) : null;

  return (
    <div className="w-full min-w-0 space-y-1">
      <div className="tl-scale" aria-hidden="true">
        <div className="tl-scale-ticks">
          {Array.from({ length: tickCount }).map((_, idx) => {
            const active = pct !== null && (idx / (tickCount - 1)) * 100 <= pct;
            return (
              <span
                key={idx}
                className={`tl-scale-tick ${idx % 7 === 0 ? "is-major" : ""} ${active ? "is-active" : ""}`}
              />
            );
          })}
        </div>
        {targetPct !== null && (
          <span
            className="tl-scale-needle"
            style={{ left: `${targetPct}%`, background: "var(--accent)", height: 14, opacity: 0.7 }}
          />
        )}
        {pct !== null && (
          <span className="tl-scale-needle" style={{ left: `${pct}%`, background: TONE_COLOR[tone] }} />
        )}
      </div>
      {(leftLabel || centerLabel || rightLabel) && (
        <div
          className="flex items-center justify-between gap-2 tabular-num"
          style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}
        >
          <span>{leftLabel ?? ""}</span>
          <span>{centerLabel ?? ""}</span>
          <span>{rightLabel ?? ""}</span>
        </div>
      )}
    </div>
  );
}

export function Readout({
  title,
  value,
  unit = "",
  verdictText,
  tone = "neutral",
  summary,
  footnote,
  min = 0,
  max = 100,
  numericValue,
  target,
  showScale = true,
  scaleLabel,
  leftSlot,
  rightSlot,
}: {
  title?: string;
  value: string | number;
  unit?: string;
  verdictText?: string;
  tone?: ReadoutTone;
  summary?: string;
  footnote?: React.ReactNode;
  min?: number;
  max?: number;
  numericValue?: number | null;
  target?: number;
  showScale?: boolean;
  scaleLabel?: string;
  leftSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
}) {
  return (
    <Card padding={4}>
      <div className="space-y-3">
        {title && (
          <Text type="label" color="secondary" display="block">
            {title}
          </Text>
        )}
        <div className="flex flex-wrap items-center gap-4 sm:gap-5">
          {leftSlot && <div className="shrink-0">{leftSlot}</div>}
          <div className="flex-1 min-w-[200px] space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-1">
                <span
                  className="tl-readout-num"
                  style={{ fontSize: "var(--text-verdict)", lineHeight: 1, color: "var(--ink-strong)" }}
                >
                  {value}
                </span>
                {unit && (
                  <span style={{ fontSize: "var(--text-title)", color: "var(--muted)", fontWeight: 500 }}>
                    {unit}
                  </span>
                )}
              </div>
              {verdictText && (
                <span style={{ fontSize: "var(--text-title)", fontWeight: 600, color: TONE_COLOR[tone] }}>
                  {verdictText}
                </span>
              )}
            </div>
            {showScale && (
              <CalibrationScale
                value={numericValue ?? (typeof value === "number" ? value : null)}
                min={min}
                max={max}
                target={target}
                tone={tone}
                leftLabel={String(min)}
                centerLabel={scaleLabel}
                rightLabel={String(max)}
              />
            )}
            {summary && (
              <Text type="body" color="secondary" display="block">
                {summary}
              </Text>
            )}
          </div>
          {rightSlot && <div className="shrink-0">{rightSlot}</div>}
        </div>
        {footnote && (
          <div
            className="pt-2.5"
            style={{ borderTop: "1px solid var(--border)", fontSize: "var(--text-meta)", color: "var(--muted)" }}
          >
            {footnote}
          </div>
        )}
      </div>
    </Card>
  );
}
