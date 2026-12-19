import { useMemo, useState } from "react";
import { useApp } from "../../lib/theme";
import type { GuardTelemetryBucket } from "../../lib/types";
import { MacSegmented } from "../ui/MacSegmented";

export function GuardTelemetryChart({
  windowRange,
  onWindowChange,
  buckets,
  realTotal,
}: {
  windowRange: "60s" | "24h";
  onWindowChange: (next: "60s" | "24h") => void;
  buckets: GuardTelemetryBucket[];
  realTotal: number;
}) {
  const { resolvedLang } = useApp();
  const tr = resolvedLang === "tr";
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const normalized = useMemo(() => {
    if (buckets.length > 0) return buckets;
    return Array.from({ length: 24 }, (_, idx) => ({
      ts: "",
      label: windowRange === "60s" ? `-${Math.round((23 - idx) * 2.5)}s` : `${idx}:00`,
      allowed: 0,
      blocked: 0,
      hitl: 0,
      synthetic: 0,
    }));
  }, [buckets, windowRange]);

  const maxTotal = useMemo(() => {
    let m = 0;
    for (const b of normalized) {
      const sum = (b.allowed || 0) + (b.blocked || 0) + (b.hitl || 0);
      if (sum > m) m = sum;
    }
    return Math.max(1, m);
  }, [normalized]);

  const hasData = realTotal > 0 || normalized.some((b) => (b.allowed || 0) + (b.blocked || 0) + (b.hitl || 0) > 0);
  const hovered = hoverIdx !== null ? normalized[hoverIdx] : null;

  const W = 520;
  const H = 156;
  const padTop = 14;
  const padBottom = 24;
  const plotH = H - padTop - padBottom;
  const count = normalized.length;
  const slotW = W / count;
  const barW = Math.max(6, Math.min(14, slotW - 6));

  return (
    <div
      className="p-4 rounded-[12px] border border-[var(--border)] space-y-3"
      style={{ background: "var(--surface)" }}
      data-testid="guard-telemetry-chart"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 text-[11.5px]" style={{ color: "var(--muted)" }}>
          <span className="font-semibold text-[12.5px]" style={{ color: "var(--ink-strong)" }}>
            {tr ? "Canlı Trafik Telemetrisi" : "Live Traffic Telemetry"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full" style={{ background: "var(--safe-dot)" }} />
            {tr ? "İzin" : "Allow"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full" style={{ background: "var(--critical)" }} />
            {tr ? "Engel" : "Block"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full" style={{ background: "var(--caution)" }} />
            HITL
          </span>
        </div>

        <MacSegmented<"60s" | "24h">
          value={windowRange}
          onChange={onWindowChange}
          ariaLabel={tr ? "Zaman aralığı" : "Time window"}
          options={[
            { value: "60s", label: tr ? "60 sn" : "60s" },
            { value: "24h", label: tr ? "24 sa" : "24h" },
          ]}
        />
      </div>

      <div className="relative w-full" style={{ height: H }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="w-full h-full block overflow-visible"
          role="img"
          aria-label={tr ? "Canlı MCP trafik grafiği" : "Live MCP traffic chart"}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Subtle dotted 0-baseline */}
          <line
            x1={0}
            y1={padTop + plotH}
            x2={W}
            y2={padTop + plotH}
            stroke="var(--border-strong)"
            strokeDasharray="3 4"
            strokeWidth={1}
          />
          {hasData && (
            <line
              x1={0}
              y1={padTop + plotH / 2}
              x2={W}
              y2={padTop + plotH / 2}
              stroke="var(--border)"
              strokeDasharray="2 4"
              strokeWidth={1}
            />
          )}

          {hasData &&
            normalized.map((b, idx) => {
              const allow = b.allowed || 0;
              const block = b.blocked || 0;
              const hitl = b.hitl || 0;
              const total = allow + block + hitl;
              const x = idx * slotW + (slotW - barW) / 2;
              const isHover = hoverIdx === idx;

              const allowH = total > 0 ? (allow / maxTotal) * plotH : 0;
              const hitlH = total > 0 ? (hitl / maxTotal) * plotH : 0;
              const blockH = total > 0 ? (block / maxTotal) * plotH : 0;

              let yCursor = padTop + plotH;
              const allowY = yCursor - allowH;
              yCursor = allowY;
              const hitlY = yCursor - hitlH;
              yCursor = hitlY;
              const blockY = yCursor - blockH;

              return (
                <g key={idx} onMouseEnter={() => setHoverIdx(idx)}>
                  <rect
                    x={idx * slotW}
                    y={padTop}
                    width={slotW}
                    height={plotH}
                    fill={isHover ? "var(--subtle)" : "transparent"}
                    rx={4}
                  />
                  {allowH > 0 && (
                    <rect
                      x={x}
                      y={allowY}
                      width={barW}
                      height={Math.max(2, allowH)}
                      rx={3}
                      fill="var(--safe-dot)"
                    />
                  )}
                  {hitlH > 0 && (
                    <rect
                      x={x}
                      y={hitlY}
                      width={barW}
                      height={Math.max(2, hitlH)}
                      rx={3}
                      fill="var(--caution)"
                    />
                  )}
                  {blockH > 0 && (
                    <rect
                      x={x}
                      y={blockY}
                      width={barW}
                      height={Math.max(2, blockH)}
                      rx={3}
                      fill="var(--critical)"
                    />
                  )}
                </g>
              );
            })}

          {/* Axis ticks */}
          {[0, Math.floor(count / 2), count - 1].map((idx) => (
            <text
              key={idx}
              x={idx === 0 ? 2 : idx === count - 1 ? W - 2 : idx * slotW + slotW / 2}
              y={H - 6}
              textAnchor={idx === 0 ? "start" : idx === count - 1 ? "end" : "middle"}
              fill="var(--muted)"
              fontSize="10"
              fontFamily="var(--font-mono)"
            >
              {normalized[idx]?.label || ""}
            </text>
          ))}
        </svg>

        {!hasData && (
          <div
            className="absolute inset-0 flex items-center justify-center pointer-events-none pb-4"
            data-testid="guard-telemetry-empty"
          >
            <span
              className="px-3 py-1 rounded-full text-[12px]"
              style={{
                background: "var(--elevated)",
                border: "1px solid var(--border)",
                color: "var(--muted)",
              }}
            >
              {tr ? "Bu aralıkta canlı MCP çağrısı yok" : "No live MCP calls in this window"}
            </span>
          </div>
        )}

        {hasData && hovered && (
          <div
            className="absolute top-1 right-1 px-2.5 py-1.5 rounded-[8px] text-[11px] tabular-num pointer-events-none flex items-center gap-2.5"
            style={{
              background: "var(--elevated)",
              border: "1px solid var(--border-strong)",
              color: "var(--ink-strong)",
            }}
          >
            <span className="mono-num" style={{ color: "var(--muted)" }}>{hovered.label}</span>
            <span style={{ color: "var(--safe)" }}>{tr ? "İzin" : "Allow"}: {hovered.allowed}</span>
            <span style={{ color: "var(--critical)" }}>{tr ? "Engel" : "Block"}: {hovered.blocked}</span>
            {hovered.hitl > 0 && <span style={{ color: "var(--caution)" }}>HITL: {hovered.hitl}</span>}
          </div>
        )}
      </div>
    </div>
  );
}
