import React from "react";
import { Terminal } from "lucide-react";
import { MacSegmented } from "./MacSegmented";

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

const SQUIRCLE_GRAD: Record<SquircleTone, string> = {
  blue: "linear-gradient(145deg, #38a2ff, #0066ff)",
  emerald: "linear-gradient(145deg, #34d399, #18804e)",
  violet: "linear-gradient(145deg, #a78bfa, #5856d6)",
  amber: "linear-gradient(145deg, #fbbf24, #d97706)",
  crimson: "linear-gradient(145deg, #fb7185, #d70015)",
  slate: "linear-gradient(145deg, #94a3b8, #475569)",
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
  return (
    <span
      className="inline-flex items-center justify-center shrink-0"
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.28),
        background: SQUIRCLE_GRAD[tone],
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.35), 0 1px 3px rgba(0,0,0,0.16)",
        color: "#ffffff",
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
      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: STATUS_COLOR[tone] }} />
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
  return (
    <span className={`status-dot ${className}`} style={{ color: tone === "neutral" ? "var(--muted)" : color }}>
      <span className="status-dot-circle" style={{ background: color }} aria-hidden="true" />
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
            <h2 className="m-0" style={{ fontSize: "var(--text-title)", fontWeight: 600, color: "var(--fg)" }}>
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

const MONO_DARK_INVERT_KEYS = ["openai", "codex", "anthropic", "ollama", "cursor", "groq", "openrouter"];

export function ClientIcon({ name, size = 16 }: { name: string; size?: number }) {
  const key = (name || "").toLowerCase().replace(/[^a-z0-9_]/g, "");
  const src =
    PROVIDER_ICON_MAP[key] ||
    Object.entries(PROVIDER_ICON_MAP).find(([k]) => key.includes(k))?.[1];
  const isMono = MONO_DARK_INVERT_KEYS.some((k) => key.includes(k));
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
        <Terminal style={{ width: size, height: size, color: "var(--muted)" }} aria-hidden="true" />
      )}
    </span>
  );
}
