import { useEffect, useState } from "react";
import { ShieldAlert, ShieldCheck, ShieldQuestion, Terminal } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { Severity, Verdict } from "../../lib/types";

export function ToggleSwitch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="t-toggle"
    >
      <span className="t-toggle-thumb" />
    </button>
  );
}

export function SeverityBadge({ severity }: { severity: Severity | string }) {
  const s = (severity || "info").toLowerCase();
  const styles: Record<string, { bg: string; color: string }> = {
    critical: { bg: "var(--critical-bg)", color: "var(--critical)" },
    high: { bg: "var(--high-bg)", color: "var(--high)" },
    medium: { bg: "var(--caution-bg)", color: "var(--caution)" },
    low: { bg: "var(--info-bg)", color: "var(--info)" },
    info: { bg: "var(--chip-bg)", color: "var(--ink-muted)" },
  };
  const st = styles[s] ?? styles.info;
  return (
    <span
      className="glass-pill mono-num uppercase tracking-wide"
      style={{ background: st.bg, color: st.color, fontSize: 11 }}
    >
      {s}
    </span>
  );
}

export function VerdictBadge({ verdict }: { verdict: Verdict | string }) {
  const { t } = useApp();
  const v = (verdict || "insufficient_evidence").toLowerCase();
  const map: Record<string, { bg: string; color: string; label: string }> = {
    safe: { bg: "var(--safe-bg)", color: "var(--safe)", label: t("verdict.safe") },
    caution: { bg: "var(--caution-bg)", color: "var(--caution)", label: t("verdict.caution") },
    high_risk: { bg: "var(--high-bg)", color: "var(--high)", label: t("verdict.high_risk") },
    critical_risk: {
      bg: "var(--critical-bg)",
      color: "var(--critical)",
      label: t("verdict.critical_risk"),
    },
    insufficient_evidence: {
      bg: "var(--chip-bg)",
      color: "var(--ink-muted)",
      label: t("verdict.insufficient_evidence"),
    },
  };
  const info = map[v] ?? map.insufficient_evidence;
  return (
    <span className="glass-pill" style={{ background: info.bg, color: info.color }}>
      {v === "safe" ? (
        <ShieldCheck className="w-3.5 h-3.5" />
      ) : v === "insufficient_evidence" ? (
        <ShieldQuestion className="w-3.5 h-3.5" />
      ) : (
        <ShieldAlert className="w-3.5 h-3.5" />
      )}
      {info.label}
    </span>
  );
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
  const target = isInsufficient ? 0 : Math.max(0, Math.min(100, Math.round(score)));
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (isInsufficient) {
      setDisplay(0);
      return;
    }
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reduced) {
      setDisplay(target);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const duration = 560;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(target * eased));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, isInsufficient]);

  const stroke = 8;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dashOffset = isInsufficient ? circ : circ * (1 - display / 100);

  const ringColor = isInsufficient
    ? "var(--ink-quiet)"
    : verdict === "critical_risk"
      ? "var(--critical)"
      : verdict === "high_risk"
        ? "var(--high)"
        : verdict === "caution"
          ? "var(--caution)"
          : "var(--safe)";

  return (
    <div
      className="relative inline-flex flex-col items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--glass-border-strong)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={ringColor}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
          style={{ transition: "stroke-dashoffset 220ms var(--ease-enter)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
        {isInsufficient ? (
          <>
            <span className="mono-num text-lg" style={{ color: "var(--ink-muted)", fontWeight: 600 }}>
              —
            </span>
            <span className="text-[10px] leading-tight" style={{ color: "var(--ink-muted)" }}>
              {t("report.insufficient")}
            </span>
          </>
        ) : (
          <>
            <span
              className="mono-num text-2xl leading-none"
              style={{ color: "var(--ink-strong)", fontWeight: 600 }}
            >
              {display}
            </span>
            <span className="text-[10.5px] mt-0.5" style={{ color: "var(--ink-muted)" }}>
              / 100
            </span>
          </>
        )}
      </div>
    </div>
  );
}

const PROVIDER_ICON_MAP: Record<string, string> = {
  antigravity: "/providers/antigravity.svg",
  agy: "/providers/antigravity.svg",
  claude: "/providers/claude.svg",
  claude_desktop: "/providers/claude.svg",
  claude_code: "/providers/claude.svg",
  anthropic: "/providers/anthropic.svg",
  codex: "/providers/codex.svg",
  cursor: "/providers/cursor.svg",
  docker: "/providers/docker.svg",
  gemini: "/providers/gemini-color.svg",
  gemini_api: "/providers/gemini-color.svg",
  groq: "/providers/groq.svg",
  ollama: "/providers/ollama.svg",
  openai: "/providers/openai.svg",
  custom_openai: "/providers/openai.svg",
  openrouter: "/providers/openrouter.svg",
};

const MONO_DARK_INVERT_KEYS = [
  "openai",
  "codex",
  "anthropic",
  "ollama",
  "cursor",
  "groq",
  "openrouter",
];

export function ClientIcon({ name, size = 18 }: { name: string; size?: number }) {
  const key = (name || "").toLowerCase().replace(/[^a-z0-9_]/g, "");
  const src =
    PROVIDER_ICON_MAP[key] ||
    Object.entries(PROVIDER_ICON_MAP).find(([k]) => key.includes(k))?.[1];
  const isMono = MONO_DARK_INVERT_KEYS.some((k) => key.includes(k));
  const box = size + 8;

  return (
    <span
      className="inline-flex items-center justify-center rounded-[7px] shrink-0"
      style={{
        width: box,
        height: box,
        background: "var(--bg-surface)",
        border: "1px solid var(--border)",
      }}
    >
      {src ? (
        <img
          src={src}
          alt={name}
          width={size}
          height={size}
          className="object-contain"
          style={{
            width: size,
            height: size,
            filter: isMono ? "var(--mono-icon-filter, none)" : undefined,
          }}
        />
      ) : (
        <Terminal
          style={{ width: size, height: size, color: "var(--ink-secondary)" }}
          aria-hidden="true"
        />
      )}
    </span>
  );
}
