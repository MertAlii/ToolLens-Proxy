import { Clock, Trash2 } from "lucide-react";
import { useApp } from "../../lib/theme";
import { extractScoreDelta, type ScanHistoryItem } from "../../lib/types";
import { VerdictBadge } from "../ui/GlassPrimitives";

export function ScanHistoryList({
  history,
  onSelectScan,
  onDeleteScan,
}: {
  history: ScanHistoryItem[];
  onSelectScan: (scanId: string) => void;
  onDeleteScan: (scanId: string) => void;
}) {
  const { t } = useApp();

  return (
    <section className="glass-card p-5 bento-enter" style={{ ["--stagger" as string]: 7 }}>
      <div className="flex items-center gap-2 mb-3">
        <Clock className="w-4 h-4" style={{ color: "var(--ink-muted)" }} />
        <h2 className="text-[15px] m-0" style={{ fontWeight: 600 }}>
          {t("scan.history")}
        </h2>
      </div>

      {history.length === 0 ? (
        <p className="text-xs m-0 py-2" style={{ color: "var(--ink-muted)" }}>
          {t("scan.noHistory")}
        </p>
      ) : (
        <div className="space-y-2">
          {history.slice(0, 12).map((item) => {
            const deltaVal = extractScoreDelta(item.delta);
            return (
              <div
                key={item.scan_id}
                className="rounded-[14px] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 cursor-pointer"
                style={{
                  background: "var(--bg-subtle)",
                  boxShadow: "inset 0 0 0 1px var(--glass-border)",
                }}
                onClick={() => onSelectScan(item.scan_id)}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <VerdictBadge verdict={item.verdict} />
                  <span className="text-xs truncate" style={{ fontWeight: 550 }}>
                    {item.target}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  {deltaVal !== null && deltaVal !== 0 && (
                    <span
                      className="glass-pill mono-num text-[11px]"
                      style={{
                        background: deltaVal > 0 ? "var(--critical-bg)" : "var(--safe-bg)",
                        color: deltaVal > 0 ? "var(--critical)" : "var(--safe)",
                      }}
                    >
                      Δ {deltaVal > 0 ? `+${deltaVal.toFixed(0)}` : deltaVal.toFixed(0)}
                    </span>
                  )}
                  <span
                    className="mono-num text-xs"
                    style={{ color: "var(--ink-strong)", fontWeight: 600 }}
                  >
                    {item.score === null ? "—" : Math.round(item.score)}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteScan(item.scan_id);
                    }}
                    className="btn-secondary !h-7 !w-7 !p-0"
                    aria-label="Delete scan"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
