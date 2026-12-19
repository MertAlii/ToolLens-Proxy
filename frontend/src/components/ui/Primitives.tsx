import React from "react";
import { MacSegmented } from "./MacSegmented";
import { ProviderLogo } from "./ProviderLogos";

export type StatusTone = "neutral" | "safe" | "caution" | "high" | "critical" | "accent";
export type SquircleTone = "blue" | "emerald" | "violet" | "amber" | "crimson" | "slate";

const STATUS_COLOR: Record<StatusTone, string> = {
  neutral: "var(--muted)",
  safe: "var(--safe)",
  caution: "var(--caution)",
  high: "var(--high)",
  critical: "var(--critical)",
  accent: "var(--accent)",
};

const STATUS_BG: Record<StatusTone, string> = {
  neutral: "var(--subtle)",
  safe: "var(--safe-bg)",
  caution: "var(--caution-bg)",
  high: "var(--high-bg)",
  critical: "var(--critical-bg)",
  accent: "var(--info-bg)",
};

const STATUS_DOT: Record<StatusTone, string> = {
  neutral: "var(--muted)",
  safe: "var(--safe-dot)",
  caution: "var(--caution)",
  high: "var(--high)",
  critical: "var(--critical)",
  accent: "var(--accent)",
};

const SQUIRCLE_STYLE: Record<SquircleTone, { bg: string; color: string; border: string }> = {
  blue: { bg: "var(--accent-soft)", color: "var(--accent)", border: "var(--accent-border)" },
  emerald: { bg: "var(--safe-bg)", color: "var(--safe)", border: "rgba(16, 185, 129, 0.28)" },
  violet: { bg: "var(--violet-soft)", color: "var(--violet)", border: "var(--violet-border)" },
  amber: { bg: "var(--caution-bg)", color: "var(--caution)", border: "rgba(245, 158, 11, 0.30)" },
  crimson: { bg: "var(--critical-bg)", color: "var(--critical)", border: "rgba(239, 68, 68, 0.28)" },
  slate: { bg: "var(--subtle)", color: "var(--muted)", border: "var(--border)" },
};

export function MacSquircleIcon({
  icon: Icon,
  tone = "blue",
  size = 22,
}: {
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  tone?: SquircleTone;
  size?: number;
}) {
  const iconPx = Math.max(11, Math.round(size * 0.56));
  const palette = SQUIRCLE_STYLE[tone] ?? SQUIRCLE_STYLE.blue;
  return (
    <span
      className="inline-flex items-center justify-center shrink-0"
      style={{
        width: size,
        height: size,
        borderRadius: "var(--r-sm)",
        background: palette.bg,
        border: `1px solid ${palette.border}`,
        color: palette.color,
      }}
      aria-hidden="true"
    >
      <Icon style={{ width: iconPx, height: iconPx }} />
    </span>
  );
}

export function StatusPill({
  tone = "neutral",
  label,
  className = "",
}: {
  tone?: StatusTone;
  label: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 whitespace-nowrap ${className}`}
      style={{
        borderRadius: "var(--r-full)",
        background: STATUS_BG[tone],
        color: tone === "neutral" ? "var(--muted)" : STATUS_COLOR[tone],
        fontSize: "var(--text-caption)",
        fontWeight: 600,
      }}
    >
      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: STATUS_DOT[tone] }} />
      <span>{label}</span>
    </span>
  );
}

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

export function Segmented<T extends string | number>(props: {
  value: T;
  options: Array<{ value: T; label: string; testId?: string }>;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  return <MacSegmented {...props} />;
}

export function StatusDot({
  tone = "neutral",
  label,
  className = "",
}: {
  tone?: StatusTone;
  label?: string;
  className?: string;
}) {
  const color = STATUS_COLOR[tone];
  const dot = STATUS_DOT[tone];
  return (
    <span className={`status-dot ${className}`} style={{ color: tone === "neutral" ? "var(--muted)" : color }}>
      <span className="status-dot-circle" style={{ background: dot }} aria-hidden="true" />
      {label && <span>{label}</span>}
    </span>
  );
}

export function ListGroup({
  title,
  action,
  children,
  bordered = false,
}: {
  title?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  bordered?: boolean;
}) {
  return (
    <section className="min-w-0">
      {(title || action) && (
        <div className="flex items-center justify-between gap-2 pb-2" style={{ borderBottom: "1px solid var(--border)" }}>
          {title && (
            <h2 className="m-0" style={{ fontSize: "var(--text-title)", fontWeight: 500, color: "var(--ink-strong)" }}>
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      <div className={bordered ? "list-group overflow-hidden" : "divide-y divide-[var(--border)]"}>
        {children}
      </div>
    </section>
  );
}

export function SettingRow({
  title,
  description,
  control,
  highlighted = false,
}: {
  title: string;
  description?: string;
  control: React.ReactNode;
  highlighted?: boolean;
}) {
  return (
    <div
      className="setting-row"
      style={highlighted ? { background: "var(--accent-soft)" } : undefined}
    >
      <div className="min-w-0 flex-1">
        <div style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>{title}</div>
        {description && (
          <div className="mt-0.5" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
            {description}
          </div>
        )}
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

export function ClientIcon({ name, size = 16 }: { name: string; size?: number }) {
  const box = size + 8;

  return (
    <span
      className="inline-flex items-center justify-center shrink-0"
      style={{
        width: box,
        height: box,
        borderRadius: "var(--r-sm)",
        background: "var(--subtle)",
        border: "1px solid var(--border)",
        color: "var(--fg)",
      }}
    >
      <ProviderLogo name={name} size={size} />
    </span>
  );
}
