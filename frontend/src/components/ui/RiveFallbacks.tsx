import React from "react";

export type RiveInputMap = Record<string, boolean | number | string>;

/**
 * Crisp 60fps Apple/Emil vector fallbacks rendered whenever `/rive/<name>.riv`
 * has not been published yet. Uses GPU-composited SVG/CSS transforms only.
 */
export function renderRiveFallback(
  name: string,
  inputs?: RiveInputMap,
  size = 24,
): React.ReactNode {
  if (name === "toollens-splash-lens") {
    const ready = Boolean(inputs?.ready);
    return (
      <div
        className="relative flex items-center justify-center rounded-[20px] w-full h-full"
        style={{
          background: "#ffffff",
          boxShadow: ready
            ? "0 8px 24px -8px rgba(37,99,235,0.28), 0 0 0 1px rgba(0,0,0,0.08)"
            : "0 12px 36px -10px rgba(0,0,0,0.26), 0 0 0 1px rgba(0,0,0,0.08)",
          padding: Math.max(6, Math.round(size * 0.16)),
        }}
      >
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <circle
            cx="50"
            cy="50"
            r="46"
            fill="none"
            stroke="rgba(37, 99, 235, 0.22)"
            strokeWidth="1.6"
            strokeDasharray="68 220"
          />
        </svg>
        <img
          src="/toollens-logo.png"
          alt="ToolLens"
          className="w-full h-full object-contain relative z-10"
        />
      </div>
    );
  }

  if (name === "guard-shield") {
    const state = Number(inputs?.state ?? 1);
    const alert = state >= 2;
    const stroke = alert ? "var(--system-red)" : "var(--system-green)";
    const fill = alert ? "var(--critical-bg)" : "var(--safe-bg)";
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <circle
          cx="14"
          cy="14"
          r="12"
          stroke={stroke}
          strokeOpacity="0.28"
          strokeWidth="1.5"
          className="status-dot-live"
        />
        <path
          d="M14 5.2L20.5 7.8V13.4C20.5 17.5 17.8 20.9 14 22.4C10.2 20.9 7.5 17.5 7.5 13.4V7.8L14 5.2Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {alert ? (
          <path d="M14 10.2V14.4M14 17.2H14.01" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
        ) : (
          <path d="M11.2 14.1L13.1 16L17 11.8" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        )}
      </svg>
    );
  }

  if (name === "scan-radar") {
    const scanning = Boolean(inputs?.scanning);
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <circle cx="14" cy="14" r="11" stroke="var(--accent)" strokeOpacity="0.24" strokeWidth="1.4" />
        <circle cx="14" cy="14" r="6.8" stroke="var(--accent)" strokeOpacity="0.4" strokeWidth="1.3" />
        <g className={scanning ? "animate-spin" : ""} style={{ transformOrigin: "14px 14px" }}>
          <path d="M14 14L22.5 9.2" stroke="var(--accent)" strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="14" cy="14" r="2.2" fill="var(--accent)" />
        </g>
      </svg>
    );
  }

  if (name === "copilot-orb") {
    const active = Number(inputs?.mode ?? 0) > 0;
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <circle
          cx="12"
          cy="12"
          r="9"
          stroke="var(--accent)"
          strokeOpacity={active ? "0.85" : "0.35"}
          strokeWidth="1.5"
          strokeDasharray={active ? "18 10" : "none"}
          className={active ? "animate-spin" : ""}
          style={{ transformOrigin: "12px 12px" }}
        />
        <circle cx="12" cy="12" r="4.2" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.5" />
        <circle cx="12" cy="12" r="1.6" fill="var(--accent)" />
      </svg>
    );
  }

  return null;
}
