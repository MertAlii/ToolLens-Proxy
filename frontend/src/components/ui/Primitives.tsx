import React from "react";
import {
  Badge,
  Card,
  Heading,
  StatusDot as AstryxStatusDot,
  Switch,
  Text,
  type BadgeVariant,
  type StatusDotVariant,
} from "@astryxdesign/core";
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

const BADGE_VARIANT: Record<StatusTone, BadgeVariant> = {
  neutral: "neutral",
  safe: "success",
  caution: "warning",
  high: "orange",
  critical: "error",
  accent: "info",
};

const DOT_VARIANT: Record<StatusTone, StatusDotVariant> = {
  neutral: "neutral",
  safe: "success",
  caution: "warning",
  high: "warning",
  critical: "error",
  accent: "accent",
};

const SQUIRCLE_STYLE: Record<SquircleTone, { bg: string; color: string; border: string }> = {
  blue: { bg: "var(--accent-soft)", color: "var(--accent)", border: "var(--accent-border)" },
  emerald: { bg: "var(--safe-bg)", color: "var(--safe)", border: "rgba(22, 163, 74, 0.28)" },
  violet: { bg: "var(--violet-soft)", color: "var(--violet)", border: "var(--violet-border)" },
  amber: { bg: "var(--caution-bg)", color: "var(--caution)", border: "rgba(217, 119, 6, 0.30)" },
  crimson: { bg: "var(--critical-bg)", color: "var(--critical)", border: "rgba(220, 38, 38, 0.28)" },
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
    <Badge
      variant={BADGE_VARIANT[tone] ?? "neutral"}
      label={label}
      className={`whitespace-nowrap ${className}`}
    />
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
    <Switch
      label={label}
      isLabelHidden
      value={checked}
      onChange={(next) => onChange(next)}
      isDisabled={disabled}
    />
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
  const color = tone === "neutral" ? "var(--muted)" : STATUS_COLOR[tone];
  return (
    <span className={`status-dot ${className}`} style={{ color }}>
      <AstryxStatusDot variant={DOT_VARIANT[tone] ?? "neutral"} label={label ?? tone} />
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
        <div
          className="flex items-center justify-between gap-2 pb-2"
          style={{ borderBottom: "1px solid var(--border)" }}
        >
          {title && (
            <Heading level={4} accessibilityLevel={2} className="m-0">
              {title}
            </Heading>
          )}
          {action}
        </div>
      )}
      {bordered ? (
        <Card padding={0} className="overflow-hidden">
          {children}
        </Card>
      ) : (
        <div className="divide-y divide-[var(--border)]">{children}</div>
      )}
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
        <Text type="label" display="block" color="primary">
          {title}
        </Text>
        {description && (
          <Text type="supporting" display="block" color="secondary" className="mt-0.5">
            {description}
          </Text>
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
