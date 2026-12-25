import { useMemo, useState } from "react";
import { Card, Text } from "@astryxdesign/core";
import { useApp } from "../../lib/theme";
import type { GuardActiveServer, GuardCalendarDay, GuardTelemetryBucket } from "../../lib/types";
import { MacSegmented } from "../ui/MacSegmented";
import { formatLongGuardDate, GuardMiniCalendar } from "./GuardMiniCalendar";

export function GuardTelemetryChart({
  windowRange,
  onWindowChange,
  selectedDate = null,
  onSelectDate,
  calendarDays = {},
  availableDates = [],
  buckets,
  realTotal,
  realAllowed = 0,
  realBlocked = 0,
  protectedCount = 0,
  totalServerCount = 0,
  servers = [],
  selectedBucketIdx = null,
  onSelectBucket,
  selectedServer = null,
  onSelectServer,
}: {
  windowRange: "60s" | "24h" | "7d" | "day";
  onWindowChange: (next: "60s" | "24h" | "7d") => void;
  selectedDate?: string | null;
  onSelectDate?: (iso: string | null) => void;
  calendarDays?: Record<string, GuardCalendarDay>;
  availableDates?: string[];
  buckets: GuardTelemetryBucket[];
  realTotal: number;
  realAllowed?: number;
  realBlocked?: number;
  protectedCount?: number;
  totalServerCount?: number;
  servers?: GuardActiveServer[];
  selectedBucketIdx?: number | null;
  onSelectBucket?: (idx: number | null, bucket: GuardTelemetryBucket | null) => void;
  selectedServer?: string | null;
  onSelectServer?: (serverName: string | null) => void;
}) {
  const { resolvedLang } = useApp();
  const tr = resolvedLang === "tr";
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const normalized = useMemo(() => {
    if (buckets.length > 0) return buckets;
    if (windowRange === "7d") {
      const now = new Date();
      return Array.from({ length: 7 }, (_, idx) => {
        const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (6 - idx)));
        const dd = String(dt.getUTCDate()).padStart(2, "0");
        const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
        return { ts: dt.toISOString(), label: `${dd}.${mm}`, allowed: 0, blocked: 0, hitl: 0, synthetic: 0 };
      });
    }
    return Array.from({ length: 24 }, (_, idx) => ({
      ts: "",
      label: windowRange === "60s" ? `-${Math.round((23 - idx) * 2.5)}s` : `${String(idx).padStart(2, "0")}:00`,
      allowed: 0,
      blocked: 0,
      hitl: 0,
      synthetic: 0,
    }));
  }, [buckets, windowRange]);

  const stats = useMemo(() => {
    let allow = 0;
    let block = 0;
    let hitl = 0;
    let peak = 0;
    for (const b of normalized) {
      const a = b.allowed || 0;
      const bl = b.blocked || 0;
      const h = b.hitl || 0;
      const s = a + bl + h;
      allow += a;
      block += bl;
      hitl += h;
      if (s > peak) peak = s;
    }
    const windowTotal = allow + block + hitl;
    if (selectedDate || windowRange === "day") {
      const allowRate = windowTotal > 0 ? Math.round((allow / windowTotal) * 100) : 100;
      return { total: windowTotal, allow, block, hitl, peak, maxScale: Math.max(1, peak), allowRate };
    }
    const effTotal = windowTotal > 0 ? windowTotal : realTotal;
    const effAllow = windowTotal > 0 ? allow : realAllowed;
    const effBlock = windowTotal > 0 ? block : realBlocked;
    const allowRate = effTotal > 0 ? Math.round((effAllow / effTotal) * 100) : 100;
    return { total: effTotal, allow: effAllow, block: effBlock, hitl, peak, maxScale: Math.max(1, peak), allowRate };
  }, [normalized, realTotal, realAllowed, realBlocked, selectedDate, windowRange]);

  const hasData = stats.total > 0 || normalized.some((b) => (b.allowed || 0) + (b.blocked || 0) + (b.hitl || 0) > 0);
  const hasBucketSelection = selectedBucketIdx !== null && selectedBucketIdx !== undefined;
  const selectedBucket = hasBucketSelection ? normalized[selectedBucketIdx] ?? null : null;
  const hovered = hoverIdx !== null ? normalized[hoverIdx] : null;
  const wrappedServersCount = servers.filter((s) => s.wrapped || s.pinned).length;
  const displayProtected = servers.length > 0 ? wrappedServersCount : protectedCount;
  const displayServerTotal = servers.length > 0 ? servers.length : totalServerCount;

  const W = 640;
  const H = 200;
  const padLeft = 36;
  const padRight = 10;
  const padTop = 16;
  const padBottom = 26;
  const plotW = W - padLeft - padRight;
  const plotH = H - padTop - padBottom;
  const count = normalized.length;
  const slotW = plotW / count;
  const barW = Math.max(6, Math.min(18, slotW - 6));

  const trendPoints = useMemo(() => {
    return normalized.map((b, idx) => {
      const sum = (b.allowed || 0) + (b.blocked || 0) + (b.hitl || 0);
      const cx = padLeft + idx * slotW + slotW / 2;
      const cy = padTop + plotH - (sum / stats.maxScale) * plotH;
      return { cx, cy, sum };
    });
  }, [normalized, padLeft, padTop, plotH, slotW, stats.maxScale]);

  const linePath = useMemo(() => {
    if (trendPoints.length === 0) return "";
    return trendPoints.map((p, i) => `${i === 0 ? "M" : "L"} ${p.cx.toFixed(1)} ${p.cy.toFixed(1)}`).join(" ");
  }, [trendPoints]);

  const areaPath = useMemo(() => {
    if (!linePath || trendPoints.length === 0) return "";
    const baseY = (padTop + plotH).toFixed(1);
    const first = trendPoints[0].cx.toFixed(1);
    const last = trendPoints[trendPoints.length - 1].cx.toFixed(1);
    return `${linePath} L ${last} ${baseY} L ${first} ${baseY} Z`;
  }, [linePath, trendPoints, padTop, plotH]);

  const midLabel = stats.maxScale <= 1 ? "" : String(Math.round(stats.maxScale / 2));

  return (
    <Card padding={4} className="min-w-0" data-testid="guard-telemetry-chart">
      <div className="space-y-3.5 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <Text type="label" color="primary" weight="semibold">
              {tr ? "Canlı Trafik Telemetrisi" : "Live Traffic Telemetry"}
            </Text>
            <div className="flex flex-wrap items-center gap-3 text-[12px]" style={{ color: "var(--muted)" }}>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: "var(--safe-dot)" }} />
                {tr ? "İzin" : "Allow"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: "var(--caution)" }} />
                HITL
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: "var(--critical)" }} />
                {tr ? "Engel" : "Block"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <MacSegmented<"60s" | "24h" | "7d">
              value={windowRange === "day" ? "24h" : windowRange}
              onChange={(next) => {
                onSelectDate?.(null);
                onWindowChange(next);
              }}
              ariaLabel={tr ? "Zaman aralığı" : "Time window"}
              options={[
                { value: "60s", label: tr ? "60 sn" : "60s" },
                { value: "24h", label: tr ? "24 sa" : "24h" },
                { value: "7d", label: tr ? "7 gün" : "7d" },
              ]}
            />
            {onSelectDate && (
              <GuardMiniCalendar
                selectedDate={selectedDate}
                onSelectDate={onSelectDate}
                calendarDays={calendarDays}
                availableDates={availableDates}
              />
            )}
          </div>
        </div>

        {(selectedDate || hasBucketSelection) && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--r-md)] border border-[var(--border)] text-[11.5px]" style={{ background: "var(--surface)", color: "var(--color-text-secondary)" }}>
            <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              {selectedDate && (
                <span>
                  {tr ? "Seçili gün:" : "Selected day:"}{" "}
                  <strong style={{ color: "var(--ink-strong)" }}>{formatLongGuardDate(selectedDate, tr)}</strong>
                  {!hasBucketSelection && (
                    <>
                      {" · "}
                      {tr ? "24 saatlik dilim" : "24-hour breakdown"}
                    </>
                  )}
                </span>
              )}
              {selectedBucket && (
                <span>
                  {selectedDate ? "· " : ""}
                  {tr ? "Seçili dilim:" : "Selected slice:"}{" "}
                  <strong className="font-mono" style={{ color: "var(--accent)" }}>{selectedBucket.label}</strong>
                </span>
              )}
            </span>
            <span className="flex items-center gap-3">
              {hasBucketSelection && onSelectBucket && (
                <button
                  type="button"
                  onClick={() => onSelectBucket(null, null)}
                  className="text-[11px] font-medium cursor-pointer hover:underline bg-transparent border-0 p-0"
                  style={{ color: "var(--accent)" }}
                >
                  {tr ? "Dilimi temizle" : "Clear slice"}
                </button>
              )}
              {selectedDate && onSelectDate && (
                <button
                  type="button"
                  onClick={() => onSelectDate(null)}
                  className="text-[11px] font-medium cursor-pointer hover:underline bg-transparent border-0 p-0"
                  style={{ color: "var(--accent)" }}
                >
                  {tr ? "Tümünü göster" : "Show rolling view"}
                </button>
              )}
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 tabular-num">
          {[
            { label: tr ? "Toplam Çağrı" : "Total Calls", value: String(stats.total), color: "var(--ink-strong)" },
            { label: tr ? "İzin Oranı" : "Allow Rate", value: `${stats.allowRate}%`, color: "var(--safe)" },
            { label: tr ? "Engellenen" : "Blocked", value: String(stats.block), color: stats.block > 0 ? "var(--critical)" : "var(--ink-strong)" },
            { label: tr ? "Tepe / Dilim" : "Peak / Bucket", value: String(stats.peak), color: "var(--ink-strong)" },
            { label: tr ? "Aktif Sunucu" : "Active Servers", value: `${displayProtected}/${displayServerTotal}`, color: "var(--ink-strong)" },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="px-2.5 py-2 rounded-lg border border-[var(--border)] min-w-0"
              style={{ background: "var(--surface)" }}
            >
              <Text type="supporting" color="secondary" size="xsm" display="block" className="truncate">
                {kpi.label}
              </Text>
              <div className="text-[15px] font-semibold leading-tight mt-0.5 font-mono" style={{ color: kpi.color }}>
                {kpi.value}
              </div>
            </div>
          ))}
        </div>

        <div className="relative w-full min-w-0" style={{ height: H }}>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="w-full h-full block"
            role="img"
            aria-label={tr ? "Canlı MCP trafik grafiği" : "Live MCP traffic chart"}
            onMouseLeave={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id="tl-traffic-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--ink-strong)" stopOpacity="0.16" />
                <stop offset="100%" stopColor="var(--ink-strong)" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {[
              { y: padTop, label: hasData ? String(stats.maxScale) : "1", dash: "2 4", stroke: "var(--border)" },
              { y: padTop + plotH / 2, label: hasData ? midLabel : "", dash: "2 4", stroke: "var(--border)" },
              { y: padTop + plotH, label: "0", dash: "3 4", stroke: "var(--border-strong)" },
            ].map((g, i) => (
              <g key={i}>
                <line x1={padLeft} y1={g.y} x2={W - padRight} y2={g.y} stroke={g.stroke} strokeDasharray={g.dash} strokeWidth={1} />
                {g.label && (
                  <text
                    x={padLeft - 6}
                    y={g.y + 3}
                    textAnchor="end"
                    fill="var(--muted)"
                    fontSize="10"
                    fontFamily="var(--font-mono)"
                  >
                    {g.label}
                  </text>
                )}
              </g>
            ))}

            {hasData && areaPath && <path d={areaPath} fill="url(#tl-traffic-grad)" />}

            {hasData &&
              normalized.map((b, idx) => {
                const allow = b.allowed || 0;
                const block = b.blocked || 0;
                const hitl = b.hitl || 0;
                const x = padLeft + idx * slotW + (slotW - barW) / 2;
                const isHover = hoverIdx === idx;
                const isSelected = hasBucketSelection && selectedBucketIdx === idx;
                const barOpacity = (base: number) => (hasBucketSelection ? (isSelected ? 1 : 0.45) : base);

                const allowH = allow > 0 ? Math.max(3, (allow / stats.maxScale) * plotH) : 0;
                const hitlH = hitl > 0 ? Math.max(3, (hitl / stats.maxScale) * plotH) : 0;
                const blockH = block > 0 ? Math.max(3, (block / stats.maxScale) * plotH) : 0;
                const rawSumH = allowH + hitlH + blockH;
                const fitScale = rawSumH > plotH ? plotH / rawSumH : 1;
                const aH = allowH * fitScale;
                const hH = hitlH * fitScale;
                const bH = blockH * fitScale;

                let yCursor = padTop + plotH;
                const allowY = yCursor - aH;
                yCursor = allowY;
                const hitlY = yCursor - hH;
                yCursor = hitlY;
                const blockY = yCursor - bH;

                const toggleSelect = () => {
                  onSelectBucket?.(isSelected ? null : idx, isSelected ? null : b);
                };

                return (
                  <g
                    key={idx}
                    className="cursor-pointer focus:outline-none"
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    aria-label={`${b.label}: ${allow} ${tr ? "izin" : "allow"}, ${hitl} HITL, ${block} ${tr ? "engel" : "block"}`}
                    data-testid={`guard-bucket-${idx}`}
                    onMouseEnter={() => setHoverIdx(idx)}
                    onFocus={() => setHoverIdx(idx)}
                    onBlur={() => setHoverIdx(null)}
                    onClick={toggleSelect}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggleSelect();
                      }
                    }}
                  >
                    <rect
                      x={padLeft + idx * slotW}
                      y={padTop}
                      width={slotW}
                      height={plotH}
                      fill={isSelected ? "var(--accent-soft)" : isHover ? "var(--color-overlay-hover)" : "transparent"}
                      rx={3}
                    />
                    {isSelected && (
                      <rect
                        x={padLeft + idx * slotW}
                        y={padTop}
                        width={slotW}
                        height={2.5}
                        rx={1}
                        fill="var(--accent)"
                      />
                    )}
                    {isHover && (
                      <line
                        x1={padLeft + idx * slotW + slotW / 2}
                        y1={padTop}
                        x2={padLeft + idx * slotW + slotW / 2}
                        y2={padTop + plotH}
                        stroke="var(--border-strong)"
                        strokeDasharray="2 2"
                        strokeWidth={1}
                      />
                    )}
                    {aH > 0 && <rect x={x} y={allowY} width={barW} height={aH} rx={3} fill="var(--safe-dot)" opacity={barOpacity(0.9)} />}
                    {hH > 0 && <rect x={x} y={hitlY} width={barW} height={hH} rx={3} fill="var(--caution)" opacity={barOpacity(0.92)} />}
                    {bH > 0 && <rect x={x} y={blockY} width={barW} height={bH} rx={3} fill="var(--critical)" opacity={barOpacity(0.95)} />}
                  </g>
                );
              })}

            {hasData && linePath && (
              <path d={linePath} fill="none" stroke="var(--ink-strong)" strokeOpacity="0.45" strokeWidth={1.5} strokeLinejoin="round" />
            )}

            {[0, Math.floor(count / 2), count - 1].map((idx) => (
              <text
                key={idx}
                x={idx === 0 ? padLeft : idx === count - 1 ? W - padRight : padLeft + idx * slotW + slotW / 2}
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
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none pb-5 pl-8" data-testid="guard-telemetry-empty">
              <span
                className="px-3 py-1 rounded-full text-[12px]"
                style={{ background: "var(--elevated)", border: "1px solid var(--border)", color: "var(--muted)" }}
              >
                {tr ? "Bu aralıkta canlı MCP çağrısı yok" : "No live MCP calls in this window"}
              </span>
            </div>
          )}

          {hasData && hovered && (
            <div
              className="absolute top-1 right-2 px-2.5 py-1.5 rounded-md text-[11.5px] tabular-num pointer-events-none flex flex-wrap items-center gap-2.5 max-w-full"
              style={{ background: "var(--elevated)", border: "1px solid var(--border-strong)", color: "var(--ink-strong)" }}
            >
              <span className="font-mono" style={{ color: "var(--muted)" }}>{hovered.label}</span>
              <span style={{ color: "var(--safe)" }}>{tr ? "İzin" : "Allow"}: {hovered.allowed}</span>
              <span style={{ color: "var(--caution)" }}>HITL: {hovered.hitl}</span>
              <span style={{ color: "var(--critical)" }}>{tr ? "Engel" : "Block"}: {hovered.blocked}</span>
              <span className="font-mono" style={{ color: "var(--ink-strong)" }}>
                ∑ {(hovered.allowed || 0) + (hovered.hitl || 0) + (hovered.blocked || 0)}
              </span>
              {onSelectBucket && (
                <span className="text-[10.5px]" style={{ color: "var(--muted)" }}>
                  · {tr ? "Tıklayarak filtrele" : "Click to filter"}
                </span>
              )}
            </div>
          )}
        </div>

        {servers.length > 0 && (
          <div className="pt-2 border-t border-[var(--border)] flex flex-wrap items-center gap-2" data-testid="guard-telemetry-servers">
            {servers.slice(0, 8).map((srv) => {
              const active = Boolean(srv.wrapped || srv.pinned);
              const isSrvSelected = selectedServer === srv.server_name;
              return (
                <button
                  key={srv.server_name}
                  type="button"
                  aria-pressed={isSrvSelected}
                  onClick={() => onSelectServer?.(isSrvSelected ? null : srv.server_name)}
                  data-testid={`guard-server-chip-${srv.server_name}`}
                  className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md border text-[11.5px] tabular-num cursor-pointer transition-colors"
                  style={{
                    borderColor: isSrvSelected ? "var(--accent)" : "var(--border)",
                    background: isSrvSelected ? "var(--accent-soft)" : "var(--surface)",
                  }}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ background: active ? "var(--safe-dot)" : "var(--muted)" }}
                  />
                  <span className="font-mono truncate max-w-[140px]" style={{ color: "var(--ink-strong)" }}>
                    {srv.server_name}
                  </span>
                  <span style={{ color: "var(--safe)" }}>{srv.allowed}</span>
                  <span style={{ color: "var(--border-strong)" }}>/</span>
                  <span style={{ color: srv.blocked > 0 ? "var(--critical)" : "var(--muted)" }}>{srv.blocked}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Card>
  );
}
