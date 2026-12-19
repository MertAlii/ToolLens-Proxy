import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, History, Plus, Radar, ShieldCheck, Trash2, X } from "lucide-react";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { LocalClientInfo, ProjectItem, ScanHistoryItem } from "../../lib/types";
import { AnimatedList } from "../reactbits/AnimatedList";
import { MacSegmented } from "../ui/MacSegmented";
import { StatusPill, type StatusTone } from "../ui/Primitives";
import { LocalClientsCard } from "./LocalClientsCard";
import { ProjectsCard } from "./ProjectsCard";

type OverviewTab = "local" | "scans" | "projects";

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
  const { resolvedLang, settings, t } = useApp();
  const { guardServers, projects, refreshGuard } = useDataCache();
  const navigate = useNavigate();
  const tr = resolvedLang === "tr";

  const [tab, setTab] = useState<OverviewTab>("local");
  const [showAllScans, setShowAllScans] = useState(false);
  const [addingProject, setAddingProject] = useState(false);
  const [wrappingAll, setWrappingAll] = useState(false);
  const [wrapNotice, setWrapNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const localCount = useMemo(() => {
    if (guardServers.length > 0) return guardServers.length;
    return clients.reduce((sum, c) => sum + (c.servers?.length ?? c.server_count ?? 0), 0);
  }, [guardServers, clients]);

  const hasUnprotected = useMemo(() => {
    if (guardServers.length > 0) return guardServers.some((s) => !s.wrapped && (s.wrappable ?? Boolean(s.command)));
    return clients.some((c) => (c.servers ?? []).some((s) => !(s.wrapped ?? c.wrapped)));
  }, [guardServers, clients]);

  const visibleScans = showAllScans ? history.slice(0, 15) : history.slice(0, 6);

  const handleWrapAll = async () => {
    setWrappingAll(true);
    setWrapNotice(null);
    try {
      const res = await api.wrapAllClients(settings.proxy_policy);
      await refreshGuard();
      const cCount = res.wrapped_clients.length;
      const sCount = res.wrapped_servers.length;
      setWrapNotice({
        ok: true,
        text:
          sCount > 0
            ? tr
              ? `${cCount} istemci / ${sCount} MCP sunucusu ToolLens proxy ile korumaya alındı (yedek oluşturuldu). Canlı korumanın başlaması için ilgili AI uygulamalarını yeniden başlatın.`
              : `${cCount} clients / ${sCount} MCP servers wrapped with ToolLens proxy (backup created). Restart affected AI clients for live guard to take effect.`
            : tr
              ? "Korunabilir tüm yerel MCP sunucuları zaten ToolLens proxy ile sarılı."
              : "All wrappable local MCP servers are already protected.",
      });
    } catch (err) {
      setWrapNotice({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setWrappingAll(false);
    }
  };

  return (
    <section
      className="rounded-[12px] border border-[var(--border)] overflow-hidden"
      style={{
        background: "var(--surface)",
        boxShadow: highlightLocalMcps && tab === "local" ? "0 0 0 2px var(--accent)" : undefined,
      }}
      data-testid="overview-workspace-card"
    >
      {/* Header with macOS Segmented Control + Context Action */}
      <div className="px-4 py-3 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2.5">
        <MacSegmented<OverviewTab>
          value={tab}
          onChange={setTab}
          ariaLabel={tr ? "Genel bakış sekmeleri" : "Overview tabs"}
          options={[
            { value: "local", label: `${tr ? "Bilgisayarımdaki MCP'ler" : "Local MCPs"} (${localCount})` },
            { value: "scans", label: `${tr ? "Son Taramalar" : "Recent Scans"} (${history.length})` },
            { value: "projects", label: `${tr ? "Projelerim" : "Projects"} (${projects.length})` },
          ]}
        />

        <div className="flex items-center gap-1.5 shrink-0">
          {tab === "local" && (
            <>
              {localCount > 0 && (
                <button
                  type="button"
                  disabled={wrappingAll || !hasUnprotected}
                  onClick={() => void handleWrapAll()}
                  className="btn-primary !h-7 !px-2.5 text-[11.5px] disabled:opacity-50"
                  data-testid="wrap-all-clients-btn"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{t("overview.wrapAll")}</span>
                </button>
              )}
              <button type="button" onClick={() => navigate("/guard")} className="btn-ghost !h-7 !px-2 text-[12px]">
                {t("scan.manage")}
              </button>
            </>
          )}

          {tab === "scans" && history.length > 6 && (
            <button type="button" onClick={() => setShowAllScans((v) => !v)} className="btn-ghost !h-7 !px-2 text-[12px]">
              {showAllScans ? (tr ? "Daralt" : "Less") : t("scan.all")}
            </button>
          )}

          {tab === "projects" && (
            <button
              type="button"
              onClick={() => setAddingProject((v) => !v)}
              className="btn-secondary !h-7 !px-2.5 text-[12px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t("overview.addProject")}</span>
            </button>
          )}
        </div>
      </div>

      {wrapNotice && tab === "local" && (
        <div
          className="mx-4 mt-3 px-3 py-2 rounded-lg flex items-start justify-between gap-2 text-[12px]"
          style={{
            background: wrapNotice.ok ? "var(--safe-bg)" : "var(--critical-bg)",
            color: wrapNotice.ok ? "var(--safe)" : "var(--critical)",
            border: "1px solid var(--border)",
          }}
        >
          <span className="inline-flex items-start gap-2 leading-snug">
            {wrapNotice.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
            <span>{wrapNotice.text}</span>
          </span>
          <button type="button" onClick={() => setWrapNotice(null)} className="btn-ghost !h-5 !w-5 !p-0 shrink-0" aria-label={t("common.close")}>
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Active Tab Content */}
      <div className="p-2">
        {tab === "local" && (
          <LocalClientsCard
            clients={clients}
            embedded
            highlighted={highlightLocalMcps}
            onScanTarget={onQuickScan}
          />
        )}

        {tab === "scans" && (
          history.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-2.5">
              <div className="inline-flex w-10 h-10 rounded-[10px] items-center justify-center" style={{ background: "var(--subtle)", color: "var(--muted)" }}>
                <History className="w-5 h-5" />
              </div>
              <div className="text-[14px] font-medium" style={{ color: "var(--ink-strong)" }}>
                {tr ? "Henüz tarama yapılmadı" : "No scans yet"}
              </div>
              <p className="m-0 text-[12.5px] max-w-sm mx-auto" style={{ color: "var(--muted)" }}>
                {t("scan.noHistory")}
              </p>
              <button type="button" onClick={() => onQuickScan("__local_pc__")} className="btn-secondary !h-8 !px-3.5 text-[12px]">
                <Radar className="w-3.5 h-3.5" />
                <span>{t("overview.scanMyPc")}</span>
              </button>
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
                    className="row row-interactive cursor-pointer group !border-b-0 rounded-[8px]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <StatusPill tone={VERDICT_TONE[v] ?? "neutral"} label={label} />
                      <span className="truncate text-[13px] font-medium" style={{ color: "var(--ink-strong)" }}>{item.target}</span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0 tabular-num text-[12px]" style={{ color: "var(--muted)" }}>
                      <span className="font-semibold" style={{ color: "var(--ink-strong)" }}>{item.score === null ? "—" : Math.round(item.score)}</span>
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
          )
        )}

        {tab === "projects" && (
          <ProjectsCard
            embedded
            adding={addingProject}
            onToggleAdding={setAddingProject}
            onSelectScan={onSelectScan}
            onScanProject={onScanProject}
          />
        )}
      </div>
    </section>
  );
}
