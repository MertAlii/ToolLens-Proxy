import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { LocalClientInfo, ProjectItem, ScanHistoryItem } from "../../lib/types";
import { SpotlightCard } from "../reactbits/SpotlightCard";
import { AnimatedList } from "../reactbits/AnimatedList";
import { StatusPill, type StatusTone } from "../ui/Primitives";
import { LocalClientsCard } from "./LocalClientsCard";
import { ProjectsCard } from "./ProjectsCard";

const VERDICT_TONE: Record<string, StatusTone> = {
  safe: "safe",
  caution: "caution",
  high_risk: "high",
  critical_risk: "critical",
  insufficient_evidence: "neutral",
};

function formatRelTime(ts: string, tr: boolean): string {
  const diffMin = Math.max(0, Math.round((Date.now() - new Date(ts).getTime()) / 60000));
  if (diffMin < 1) return tr ? "az önce" : "just now";
  if (diffMin < 60) return tr ? `${diffMin} dk önce` : `${diffMin}m ago`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return tr ? `${hrs} sa önce` : `${hrs}h ago`;
  return tr ? `${Math.round(hrs / 24)} gün önce` : `${Math.round(hrs / 24)}d ago`;
}

export function OverviewLists({
  history,
  clients,
  highlightLocalMcps = false,
  onQuickScan,
  onScanProject,
  onSelectScan,
  onDeleteScan,
}: {
  history: ScanHistoryItem[];
  clients: LocalClientInfo[];
  highlightLocalMcps?: boolean;
  onQuickScan: (target: string, clientName?: string) => void;
  onScanProject: (project: ProjectItem) => void;
  onSelectScan: (scanId: string, projectId?: string) => void;
  onDeleteScan: (scanId: string) => void;
}) {
  const { resolvedLang, t } = useApp();
  const [showAllScans, setShowAllScans] = useState(false);
  const tr = resolvedLang === "tr";
  const visibleScans = showAllScans ? history.slice(0, 12) : history.slice(0, 5);

  return (
    <div className="space-y-4">
      <div className="tl-overview-cols">
        <LocalClientsCard clients={clients} highlighted={highlightLocalMcps} onScanTarget={onQuickScan} />
        <ProjectsCard onSelectScan={onSelectScan} onScanProject={onScanProject} />
      </div>

      <SpotlightCard className="p-4 space-y-2" style={{ borderRadius: 16 }}>
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
          <h2 className="m-0 text-[15px] font-semibold text-[var(--fg)]">{t("scan.history")}</h2>
          {history.length > 5 && (
            <button type="button" onClick={() => setShowAllScans((v) => !v)} className="btn-ghost !h-6 !px-1 text-[12px]">
              {showAllScans ? (tr ? "Daralt" : "Less") : t("scan.all")}
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <p className="m-0 py-5 text-center text-[13px] text-[var(--muted)]">{t("scan.noHistory")}</p>
        ) : (
          <AnimatedList className="divide-y divide-[var(--border)]">
            {visibleScans.map((item) => {
              const v = (item.verdict || "insufficient_evidence").toLowerCase();
              const label = t(`verdict.${v}` as Parameters<typeof t>[0]);
              return (
                <div
                  key={item.scan_id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectScan(item.scan_id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectScan(item.scan_id);
                    }
                  }}
                  className="row row-interactive cursor-pointer group !border-b-0"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <StatusPill tone={VERDICT_TONE[v] ?? "neutral"} label={label} />
                    <span className="truncate text-[13px] font-medium text-[var(--fg)]">{item.target}</span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0 tabular-num text-[12px] text-[var(--muted)]">
                    <span className="font-semibold text-[var(--fg)]">{item.score === null ? "—" : Math.round(item.score)}</span>
                    <span>{formatRelTime(item.timestamp, tr)}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteScan(item.scan_id);
                      }}
                      className="btn-ghost !h-6 !w-6 !p-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                      aria-label="Delete scan"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </AnimatedList>
        )}
      </SpotlightCard>
    </div>
  );
}
