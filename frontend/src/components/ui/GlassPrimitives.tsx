import { useApp } from "../../lib/theme";
import type { Severity, Verdict } from "../../lib/types";
import { StatusDot, type StatusTone } from "./Primitives";
import { CalibrationScale } from "./Readout";

export {
  ClientIcon,
  ListGroup,
  MacSquircleIcon,
  Segmented,
  SettingRow,
  StatusDot,
  StatusPill,
  ToggleSwitch,
} from "./Primitives";

const SEVERITY_TONE: Record<string, StatusTone> = {
  critical: "critical",
  high: "high",
  medium: "caution",
  low: "accent",
  info: "neutral",
};

export function SeverityBadge({ severity }: { severity: Severity | string }) {
  const s = (severity || "info").toLowerCase();
  const label = s.charAt(0).toUpperCase() + s.slice(1);
  return <StatusDot tone={SEVERITY_TONE[s] ?? "neutral"} label={label} />;
}

export function VerdictBadge({ verdict }: { verdict: Verdict | string }) {
  const { t } = useApp();
  const v = (verdict || "insufficient_evidence").toLowerCase();
  const map: Record<string, { tone: StatusTone; label: string }> = {
    safe: { tone: "safe", label: t("verdict.safe") },
    caution: { tone: "caution", label: t("verdict.caution") },
    high_risk: { tone: "high", label: t("verdict.high_risk") },
    critical_risk: { tone: "critical", label: t("verdict.critical_risk") },
    insufficient_evidence: { tone: "neutral", label: t("verdict.insufficient_evidence") },
  };
  const info = map[v] ?? map.insufficient_evidence;
  return <StatusDot tone={info.tone} label={info.label} />;
}

export function ScoreRing({
  score,
  verdict,
  size = 112,
}: {
  score: number | null;
  verdict: Verdict | string;
  size?: number;
}) {
  const { t } = useApp();
  const isInsufficient = score === null || verdict === "insufficient_evidence";
  const val = isInsufficient ? null : Math.max(0, Math.min(100, Math.round(score)));
  const tone: "neutral" | "safe" | "caution" | "high" | "critical" = isInsufficient
    ? "neutral"
    : verdict === "critical_risk"
      ? "critical"
      : verdict === "high_risk"
        ? "high"
        : verdict === "caution"
          ? "caution"
          : "safe";

  return (
    <div className="flex flex-col items-start gap-1.5 shrink-0" style={{ minWidth: size }}>
      <span className="tl-readout-num" style={{ fontSize: "var(--text-readout)", lineHeight: 1, color: "var(--fg)" }}>
        {val === null ? "—" : val}
      </span>
      <CalibrationScale value={val} min={0} max={100} tone={tone} />
      {val === null && (
        <span style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>
          {t("report.insufficient")}
        </span>
      )}
    </div>
  );
}
