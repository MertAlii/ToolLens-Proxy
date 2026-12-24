import React from "react";

export type RiveInputMap = Record<string, boolean | number | string>;

function SplashLensFallback({ inputs, size }: { inputs?: RiveInputMap; size: number }) {
  const ready = Boolean(inputs?.ready);
  const progress = Math.max(0, Math.min(100, Number(inputs?.progress ?? (ready ? 100 : 68))));
  const rm = Boolean(inputs?.reducedMotion);
  const openRatio = ready ? 1 : progress / 100;
  const blades = 7;

  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" aria-hidden="true">
      <circle cx="50" cy="50" r="45" fill="var(--surface)" stroke="var(--border-strong)" strokeWidth="1.5" />
      {Array.from({ length: 24 }).map((_, i) => {
        const ang = (i * 15 - 90) * (Math.PI / 180);
        const lit = i / 24 <= openRatio;
        const r1 = i % 3 === 0 ? 39 : 41;
        return (
          <line
            key={i}
            x1={50 + Math.cos(ang) * r1}
            y1={50 + Math.sin(ang) * r1}
            x2={50 + Math.cos(ang) * 44}
            y2={50 + Math.sin(ang) * 44}
            stroke={lit ? "var(--accent)" : "var(--muted)"}
            strokeOpacity={lit ? 0.95 : 0.4}
            strokeWidth={i % 3 === 0 ? 1.4 : 1}
          />
        );
      })}
      <polygon points="50,7 47.5,11 52.5,11" fill="var(--accent)" />
      <circle cx="50" cy="50" r={15 + openRatio * 14} fill="var(--accent-soft)" stroke="var(--accent)" strokeOpacity="0.45" strokeWidth="1.2" />
      {Array.from({ length: blades }).map((_, i) => {
        const deg = (i * 360) / blades + openRatio * 34;
        return (
          <g key={i} transform={`rotate(${deg} 50 50)`}>
            <path d="M50 16 A34 34 0 0 1 78 36 L61 43 A16 16 0 0 0 50 32 Z" fill="var(--fg)" fillOpacity="0.16" stroke="var(--border-strong)" strokeWidth="0.9" />
          </g>
        );
      })}
      <circle cx="50" cy="50" r={7 + openRatio * 3} fill="var(--fg)" fillOpacity="0.88" />
      {ready && !rm && (
        <>
          <circle cx="50" cy="50" r="22" stroke="var(--accent)" strokeWidth="1.4" className="tl-lens-refract" />
          <path d="M34 34 A22 22 0 0 1 60 29" stroke="var(--accent-fg)" strokeOpacity="0.75" strokeWidth="2" strokeLinecap="round" className="tl-lens-glint" />
        </>
      )}
    </svg>
  );
}

function GuardPrismFallback({ inputs, size }: { inputs?: RiveInputMap; size: number }) {
  const rugPull = Boolean(inputs?.blockRugPull) || Number(inputs?.state ?? 1) >= 2;
  const injection = Boolean(inputs?.blockInjection);
  const allow = Boolean(inputs?.allowPulse);
  const policy = Number(inputs?.policy ?? 1);
  const alert = rugPull || injection;

  return (
    <svg width={size} height={size} viewBox="0 0 96 96" fill="none" aria-hidden="true">
      <line x1="6" y1="48" x2="90" y2="48" stroke="var(--muted)" strokeOpacity="0.35" strokeWidth="1.2" />
      {policy === 2 && (
        <rect x="27" y="22" width="4" height="52" rx="2" fill="var(--accent-soft)" stroke="var(--border-strong)" strokeWidth="1" />
      )}
      <g className={alert ? "tl-prism-nudge" : ""}>
        <polygon
          points="48,16 70,68 26,68"
          fill="var(--accent-soft)"
          fillOpacity={policy === 0 ? 0.45 : 0.85}
          stroke={policy === 0 ? "var(--muted)" : "var(--fg)"}
          strokeOpacity={policy === 0 ? 0.5 : 0.65}
          strokeDasharray={policy === 0 ? "3 3" : undefined}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <line x1="48" y1="16" x2="48" y2="68" stroke="var(--border-strong)" strokeWidth="1" />
        {allow && <path d="M36 48 L48 49 L60 51" stroke="var(--accent)" strokeWidth="1.6" strokeLinecap="round" />}
        {alert && (
          <polygon points="48,16 70,68 26,68" fill="none" stroke="var(--critical)" strokeWidth="1.6" strokeLinejoin="round" className="tl-prism-edge-flash" />
        )}
      </g>
      {allow && !alert && (
        <rect x="43" y="45" width="10" height="6" rx="3" fill="var(--fg)" fillOpacity="0.85" className="tl-prism-packet" />
      )}
      {alert && (
        <g>
          <path d="M31 44 L37 48 L33 53" stroke="var(--critical)" strokeWidth="1.3" strokeLinecap="round" />
          <polygon points="30,45 34,42 35,47" fill="var(--critical)" className="tl-prism-shard-a" />
          <polygon points="29,50 33,53 28,55" fill="var(--critical)" className="tl-prism-shard-b" />
        </g>
      )}
    </svg>
  );
}

function ScanSpectrumFallback({ inputs, size }: { inputs?: RiveInputMap; size: number }) {
  const scanning = Boolean(inputs?.scanning);
  const verdict = Number(inputs?.verdict ?? 0);
  const progress = Math.max(0, Math.min(1, Number(inputs?.progress ?? 0.5)));

  if (!scanning && verdict > 0) {
    const color = verdict === 3 ? "var(--critical)" : verdict === 2 ? "var(--caution)" : "var(--safe)";
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <g className="tl-verdict-pop">
          <circle cx="32" cy="32" r="22" stroke={color} strokeWidth="2" />
          {verdict === 1 && (
            <path d="M23 32.5L29 38.5L41.5 25.5" stroke="var(--fg)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          )}
          {verdict === 2 && (
            <path d="M32 22V34M32 40.5H32.02" stroke="var(--fg)" strokeWidth="2.4" strokeLinecap="round" />
          )}
          {verdict >= 3 && (
            <path d="M25 25L39 39M39 25L25 39" stroke="var(--fg)" strokeWidth="2.4" strokeLinecap="round" />
          )}
        </g>
      </svg>
    );
  }

  const heights = [10, 14, 18, 22, 26, 30, 34, 38, 42, 38, 34, 30, 26, 22, 18, 14, 10];
  const focusCenter = progress * 16;

  return (
    <svg width={size} height={size} viewBox="0 0 68 64" fill="none" aria-hidden="true">
      {scanning && (
        <rect
          x={4 + progress * 40}
          y="10"
          width="20"
          height="44"
          rx="5"
          fill="var(--accent-soft)"
          stroke="var(--accent)"
          strokeOpacity="0.35"
          strokeWidth="1"
        />
      )}
      {heights.map((h, i) => {
        const inFocus = scanning && Math.abs(i - focusCenter) <= 2.5;
        const barH = inFocus ? Math.min(48, h * 1.25) : h * 0.72;
        return (
          <rect
            key={i}
            x={4 + i * 3.6}
            y={32 - barH / 2}
            width="1.8"
            height={barH}
            rx="0.9"
            fill={inFocus ? "var(--accent)" : "var(--muted)"}
            fillOpacity={inFocus ? 1 : 0.45}
            className={inFocus ? "tl-bar-scan" : undefined}
            style={inFocus ? { animationDelay: `${(i % 4) * 90}ms` } : undefined}
          />
        );
      })}
    </svg>
  );
}

function CopilotInkFallback({ inputs, size }: { inputs?: RiveInputMap; size: number }) {
  const mode = Number(inputs?.mode ?? 0);
  if (mode === 2) {
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
        {[6, 10, 14, 18, 22].map((x, idx) => (
          <line
            key={x}
            x1={x}
            y1={idx === 2 ? 7 : 10}
            x2={x}
            y2={idx === 2 ? 21 : 18}
            stroke="var(--fg)"
            strokeWidth="2"
            strokeLinecap="round"
            className="tl-wave-crest"
            style={{ animationDelay: `${idx * 90}ms` }}
          />
        ))}
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <path
        d="M14 4.5C19.5 4.5 23.5 8.6 23.5 14C23.5 19.6 19.1 23.5 13.8 23.5C8.3 23.5 4.5 19.3 4.5 13.9C4.5 8.4 8.6 4.5 14 4.5Z"
        fill="var(--fg)"
        fillOpacity={mode === 3 ? 0.6 : 0.92}
        stroke={mode === 3 ? "var(--critical)" : "none"}
        strokeWidth={mode === 3 ? 1.5 : 0}
      />
      {mode === 1 && (
        <path
          d="M10.5 14C10.5 11.8 12.2 10.5 14 10.5C15.8 10.5 17.5 12 17.5 14C17.5 16 15.8 17.5 14 17.5"
          stroke="var(--accent)"
          strokeWidth="1.6"
          strokeLinecap="round"
          className="tl-ink-swirl"
        />
      )}
    </svg>
  );
}

function BenchmarkSealFallback({ inputs, size }: { inputs?: RiveInputMap; size: number }) {
  const precision = Math.max(0, Math.min(100, Number(inputs?.precision ?? 0)));
  const target = Math.max(0, Math.min(100, Number(inputs?.target ?? 95)));
  const locked = Boolean(inputs?.lock);
  const failed = Boolean(inputs?.failed);
  const angle = -135 + (precision / 100) * 270;
  const targetAngle = -135 + (target / 100) * 270;

  return (
    <svg width={size} height={size} viewBox="0 0 72 72" fill="none" aria-hidden="true">
      <path d="M15 53 A28 28 0 1 1 57 53" stroke="var(--border-strong)" strokeWidth="2" strokeLinecap="round" />
      <path
        d="M15 53 A28 28 0 1 1 57 53"
        stroke="var(--fg)"
        strokeWidth="2"
        strokeLinecap="round"
        pathLength="100"
        strokeDasharray={`${precision} 100`}
      />
      <g transform={`rotate(${targetAngle} 36 36)`}>
        <line x1="36" y1="6" x2="36" y2="12" stroke={failed ? "var(--caution)" : "var(--accent)"} strokeWidth="2" strokeLinecap="round" />
      </g>
      <g transform={`rotate(${angle} 36 36)`}>
        <polygon points="36,12 37.6,36 34.4,36" fill="var(--fg)" />
      </g>
      <circle cx="36" cy="36" r="4" fill="var(--surface)" stroke="var(--fg)" strokeWidth="1.5" />
      {locked && (
        <g className="tl-seal-stamp">
          <circle cx="36" cy="36" r="22" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="3 2" />
          <path d="M30.5 36.5L34.2 40.2L41.8 32.5" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}

export function renderRiveFallback(name: string, inputs?: RiveInputMap, size = 28): React.ReactNode {
  if (name === "toollens-splash-lens") return <SplashLensFallback inputs={inputs} size={size} />;
  if (name === "guard-prism" || name === "guard-shield") return <GuardPrismFallback inputs={inputs} size={size} />;
  if (name === "scan-spectrum" || name === "scan-radar") return <ScanSpectrumFallback inputs={inputs} size={size} />;
  if (name === "copilot-ink" || name === "copilot-orb") return <CopilotInkFallback inputs={inputs} size={size} />;
  if (name === "benchmark-seal") return <BenchmarkSealFallback inputs={inputs} size={size} />;
  return null;
}
