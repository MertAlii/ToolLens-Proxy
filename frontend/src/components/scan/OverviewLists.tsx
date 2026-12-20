import { useState } from "react";
import { History, Radar, Trash2 } from "lucide-react";
import { Badge, Button, Card, EmptyState, Heading, IconButton, Text } from "@astryxdesign/core";
import { useApp } from "../../lib/theme";
import type { LocalClientInfo, ProjectItem, ScanHistoryItem } from "../../lib/types";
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
  onOpenProject,
  onSelectScan,
  onDeleteScan,
}: {
  history: ScanHistoryItem[];
  clients: LocalClientInfo[];
  highlightLocalMcps?: boolean;
  onQuickScan: (target: string, clientName?: string) => void;
  onScanProject: (project: ProjectItem) => void;
  onOpenProject?: (project: ProjectItem) => void;
  onSelectScan: (scanId: string, projectId?: string) => void;
  onDeleteScan: (scanId: string) => void;
}) {
  const { resolvedLang, t } = useApp();
  const tr = resolvedLang === "tr";
  const [showAllScans, setShowAllScans] = useState(false);

  const visibleScans = showAllScans ? history.slice(0, 15) : history.slice(0, 6);

  return (
    <div className="space-y-5 min-w-0" data-testid="overview-workspace-card">
      {/* Dedicated Full-Width Side-by-Side Projects Block Grid */}
      <ProjectsCard
        onSelectScan={onSelectScan}
        onScanProject={onScanProject}
        onOpenProject={onOpenProject}
      />

      {/* Balanced 2-Column Grid: Local MCP Clients & Recent Scans */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
        <div className="min-w-0">
          <LocalClientsCard
            clients={clients}
            highlighted={highlightLocalMcps}
            onScanTarget={onQuickScan}
          />
        </div>

        <div className="min-w-0">
          <Card padding={0} className="overflow-hidden">
            <div className="px-4 py-3.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Heading level={4} accessibilityLevel={2} className="m-0">
                  {tr ? "Son Taramalar" : "Recent Scans"}
                </Heading>
                <Badge variant="neutral" label={String(history.length)} />
              </div>

              {history.length > 6 && (
                <Button
                  variant="ghost"
                  size="sm"
                  label={showAllScans ? (tr ? "Daralt" : "Less") : t("scan.all")}
                  onClick={() => setShowAllScans((v) => !v)}
                />
              )}
            </div>

            <div className="max-h-[380px] overflow-y-auto mac-scroll">
              {history.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    isCompact
                    icon={<History className="w-7 h-7 text-[var(--muted)]" />}
                    title={tr ? "Henüz tarama yapılmadı" : "No scans yet"}
                    description={t("scan.noHistory")}
                    actions={
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<Radar className="w-3.5 h-3.5" />}
                        label={t("overview.scanMyPc")}
                        onClick={() => onQuickScan("__local_pc__")}
                      />
                    }
                  />
                </div>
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
                        className="px-4 py-3 flex items-center justify-between gap-2.5 cursor-pointer group hover:bg-[var(--surface)] transition-colors duration-150"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <span className="shrink-0">
                            <StatusPill tone={VERDICT_TONE[v] ?? "neutral"} label={label} />
                          </span>
                          <Text type="label" color="primary" className="truncate min-w-0">
                            {item.target}
                          </Text>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Text type="label" color="primary" hasTabularNumbers>
                            {item.score === null ? "—" : Math.round(item.score)}
                          </Text>
                          <Text type="supporting" color="secondary" hasTabularNumbers>
                            {formatRelTime(item.timestamp, tr)}
                          </Text>
                          <span
                            onClick={(e) => e.stopPropagation()}
                            className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150"
                          >
                            <IconButton
                              variant="ghost"
                              size="sm"
                              label={tr ? "Taramayı sil" : "Delete scan"}
                              icon={<Trash2 className="w-3.5 h-3.5" />}
                              onClick={() => onDeleteScan(item.scan_id)}
                            />
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </AnimatedList>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
