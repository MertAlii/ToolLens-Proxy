import React from "react";

export type RiveInputMap = Record<string, boolean | number | string>;

/**
 * Crisp 60fps Apple/Emil live vector animations rendered whenever `/rive/<name>.riv`
 * has not been published yet. Strictly GPU-composited transform/opacity keyframes.
 */
export function renderRiveFallback(
  name: string,
  inputs?: RiveInputMap,
  size = 28,
): React.ReactNode {
  if (name === "toollens-splash-lens") {
    const ready = Boolean(inputs?.ready);
    const pad = Math.max(8, Math.round(size * 0.2));
    return (
      <div
        className="relative flex items-center justify-center rounded-[22px] w-full h-full overflow-hidden"
        style={{
          background: "#ffffff",
          boxShadow: ready
            ? "0 10px 28px -8px rgba(37,99,235,0.28), 0 0 0 1px rgba(0,0,0,0.08)"
            : "0 14px 38px -10px rgba(0,0,0,0.26), 0 0 0 1px rgba(0,0,0,0.08)",
        }}
      >
        {/* Smooth conic specular sweep */}
        <div
          className="absolute inset-[-30%] tl-spin-cw pointer-events-none"
          style={{
            ["--spin-dur" as string]: ready ? "6s" : "3.6s",
            background:
              "conic-gradient(from 0deg, transparent 0deg, transparent 220deg, rgba(37,99,235,0.22) 295deg, rgba(59,130,246,0.34) 330deg, transparent 360deg)",
          }}
        />
        {/* Inner crisp white mask */}
        <div
          className="absolute inset-[2px] rounded-[20px] pointer-events-none"
          style={{ background: "#ffffff" }}
        />
        {/* Dual counter-rotating optical aperture rings */}
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 w-full h-full pointer-events-none z-10"
          aria-hidden="true"
        >
          <g className="tl-spin-cw" style={{ ["--spin-dur" as string]: "8s" }}>
            <circle
              cx="50"
              cy="50"
              r="43"
              fill="none"
              stroke="rgba(37, 99, 235, 0.32)"
              strokeWidth="1.6"
              strokeDasharray="46 28 18 28"
              strokeLinecap="round"
            />
          </g>
          <g className="tl-spin-ccw" style={{ ["--spin-dur" as string]: "11s" }}>
            <circle
              cx="50"
              cy="50"
              r="36"
              fill="none"
              stroke="rgba(17, 17, 19, 0.16)"
              strokeWidth="1.2"
              strokeDasharray="24 22 10 22"
              strokeLinecap="round"
            />
          </g>
        </svg>
        <div
          className="relative z-20 w-full h-full flex items-center justify-center tl-lens-breathe"
          style={{ padding: pad }}
        >
          <img
            src="/toollens-logo.png"
            alt="ToolLens"
            className="w-full h-full object-contain"
          />
        </div>
      </div>
    );
  }

  if (name === "guard-shield") {
    const state = Number(inputs?.state ?? 1);
    const alert = state >= 2;
    const stroke = alert ? "var(--system-red)" : "var(--system-green)";
    const fill = alert ? "var(--critical-bg)" : "var(--safe-bg)";
    const sonarDur = alert ? "1.35s" : "2.4s";
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
        className="shrink-0 overflow-visible"
      >
        {/* Concentric sonar shield pulses */}
        <circle
          cx="18"
          cy="18"
          r="13.5"
          stroke={stroke}
          strokeWidth="1.5"
          className="tl-sonar-ring"
          style={{ ["--sonar-dur" as string]: sonarDur }}
        />
        <circle
          cx="18"
          cy="18"
          r="13.5"
          stroke={stroke}
          strokeWidth="1.2"
          className="tl-sonar-ring tl-sonar-ring-delay"
          style={{ ["--sonar-dur" as string]: sonarDur }}
        />
        {/* Shield body with deflection micro-shake on state >= 2 */}
        <g key={alert ? "alert" : "ok"} className={alert ? "tl-shield-deflect" : ""}>
          <path
            d="M18 6.5L26.5 9.8V17.1C26.5 22.4 22.9 26.8 18 28.8C13.1 26.8 9.5 22.4 9.5 17.1V9.8L18 6.5Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {alert ? (
            <path
              d="M18 13V18.2M18 21.6H18.01"
              stroke={stroke}
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          ) : (
            <path
              d="M14.3 18.1L16.9 20.6L21.9 15.2"
              stroke={stroke}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </g>
      </svg>
    );
  }

  if (name === "scan-radar") {
    const scanning = Boolean(inputs?.scanning);
    const sweepDur = scanning ? "1.0s" : "4.5s";
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="tl-radar-sector" x1="16" y1="16" x2="27" y2="9" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.38" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <circle cx="16" cy="16" r="13" stroke="var(--accent)" strokeOpacity="0.22" strokeWidth="1.3" />
        <circle cx="16" cy="16" r="8.5" stroke="var(--accent)" strokeOpacity="0.32" strokeWidth="1.1" />
        <circle cx="16" cy="16" r="4" stroke="var(--accent)" strokeOpacity="0.24" strokeWidth="1" />
        {/* Continuous smooth sweep arc + fading radar sector */}
        <g className="tl-spin-cw" style={{ ["--spin-dur" as string]: sweepDur }}>
          <path d="M16 16 L16 3 A13 13 0 0 1 27.2 9.5 Z" fill="url(#tl-radar-sector)" />
          <line x1="16" y1="16" x2="16" y2="3.5" stroke="var(--accent)" strokeWidth="1.8" strokeLinecap="round" />
        </g>
        {/* Active pulsing target blip during scan */}
        {scanning && (
          <circle cx="22.5" cy="11.2" r="2.1" fill="var(--accent)" className="tl-blip-pulse" />
        )}
        <circle cx="16" cy="16" r="2.2" fill="var(--accent)" />
      </svg>
    );
  }

  if (name === "copilot-orb") {
    const active = Number(inputs?.mode ?? 0) > 0;
    const outerDur = active ? "1.8s" : "6s";
    const innerDur = active ? "2.4s" : "8.5s";
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Dual tilted orbital rings */}
        <g transform="rotate(-24 14 14)">
          <g className="tl-spin-cw" style={{ ["--spin-dur" as string]: outerDur }}>
            <ellipse
              cx="14"
              cy="14"
              rx="11"
              ry="6.5"
              stroke="var(--accent)"
              strokeOpacity={active ? "0.85" : "0.42"}
              strokeWidth="1.4"
              strokeDasharray={active ? "24 12" : "34 14"}
              strokeLinecap="round"
            />
          </g>
        </g>
        <g transform="rotate(34 14 14)">
          <g className="tl-spin-ccw" style={{ ["--spin-dur" as string]: innerDur }}>
            <ellipse
              cx="14"
              cy="14"
              rx="10.5"
              ry="5.8"
              stroke="var(--ink-secondary)"
              strokeOpacity={active ? "0.7" : "0.35"}
              strokeWidth="1.25"
              strokeDasharray="20 16"
              strokeLinecap="round"
            />
          </g>
        </g>
        {/* Breathing luminous core */}
        <g className="tl-orb-breathe" style={{ ["--orb-dur" as string]: active ? "1.1s" : "2.8s" }}>
          <circle cx="14" cy="14" r="4.6" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.5" />
          <circle cx="14" cy="14" r="2.0" fill="var(--accent)" />
        </g>
      </svg>
    );
  }

  return null;
}
