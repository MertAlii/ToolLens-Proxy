import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Trash2 } from "lucide-react";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { LocalClientInfo, ScanHistoryItem } from "../../lib/types";
import { SpotlightCard } from "../reactbits/SpotlightCard";
import { AnimatedList } from "../reactbits/AnimatedList";
import { ClientIcon, StatusPill, type StatusTone } from "../ui/Primitives";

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
  onQuickScan,
  onSelectScan,
  onDeleteScan,
}: {
  history: ScanHistoryItem[];
  clients: LocalClientInfo[];
  onQuickScan: (target: string) => void;
  onSelectScan: (scanId: string) => void;
  onDeleteScan: (scanId: string) => void;
}) {
  const { resolvedLang, t } = useApp();
  const { refreshGuard } = useDataCache();
  const navigate = useNavigate();
  const [showAllScans, setShowAllScans] = useState(false);
  const [wrappingId, setWrappingId] = useState<string | null>(null);
  const tr = resolvedLang === "tr";

  const visibleScans = showAllScans ? history.slice(0, 12) : history.slice(0, 5);
  const detected = clients.filter((c) => c.exists || (c.server_count ?? 0) > 0);
  const visibleClients = (detected.length > 0 ? detected : clients).slice(0, 6);

  const handleWrap = async (clientId: string) => {
    setWrappingId(clientId);
    try {
      await api.guardClientWrap(clientId);
      await refreshGuard();
    } finally {
      setWrappingId(null);
    }
  };

  return (
    <div className="tl-overview-cols">
      <SpotlightCard className="p-4 space-y-2" style={{ borderRadius: 16 }}>
        <div className="flex items-center justify-between gap-2 pb-2" style={{ borderBottom: "1px solid var(--border)" }}>
          <h2 className="m-0" style={{ fontSize: "var(--text-title)", fontWeight: 600 }}>{t("scan.history")}</h2>
          {history.length > 5 && (
            <button type="button" onClick={() => setShowAllScans((v) => !v)} className="btn-ghost !h-6 !px-1" style={{ fontSize: "var(--text-meta)" }}>
              {showAllScans ? (tr ? "Daralt" : "Less") : t("scan.all")}
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <p className="m-0 py-6 text-center" style={{ fontSize: "var(--text-body)", color: "var(--muted)" }}>
            {t("scan.noHistory")}
          </p>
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
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelectScan(item.scan_id); } }}
                  className="row row-interactive cursor-pointer group !border-b-0"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <StatusPill tone={VERDICT_TONE[v] ?? "neutral"} label={label} />
                    <span className="truncate" style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
                      {item.target}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0 tabular-num" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                    <span style={{ color: "var(--fg)", fontWeight: 600 }}>{item.score === null ? "—" : Math.round(item.score)}</span>
                    <span>{formatRelTime(item.timestamp, tr)}</span>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); onDeleteScan(item.scan_id); }}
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

      <SpotlightCard className="p-4 space-y-2" style={{ borderRadius: 16 }}>
        <div className="flex items-center justify-between gap-2 pb-2" style={{ borderBottom: "1px solid var(--border)" }}>
          <h2 className="m-0" style={{ fontSize: "var(--text-title)", fontWeight: 600 }}>{t("scan.bento.projects")}</h2>
          <button type="button" onClick={() => navigate("/guard")} className="btn-ghost !h-6 !px-1" style={{ fontSize: "var(--text-meta)" }}>
            {t("scan.manage")}
          </button>
        </div>

        <AnimatedList className="divide-y divide-[var(--border)]">
          {visibleClients.map((c) => {
            const id = c.id || c.client_id || c.name;
            const count = c.server_count ?? c.servers?.length ?? 0;
            const targetPath = c.config_path || c.path || "";
            const exists = Boolean(c.exists || count > 0);
            return (
              <div key={id} className="row !border-b-0">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <ClientIcon name={id} size={15} />
                  <span className="truncate" style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
                    {c.label || c.name}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0 tabular-num" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                  <span>{count} {t("scan.servers")}</span>
                  {exists && (
                    <StatusPill
                      tone={c.wrapped ? "safe" : "caution"}
                      label={c.wrapped ? t("scan.wrappedBadge") : t("scan.unprotected")}
                    />
                  )}
                  {exists && !c.wrapped && (
                    <button
                      type="button"
                      disabled={wrappingId === id}
                      onClick={() => void handleWrap(id)}
                      className="btn-secondary !h-6 !px-2"
                      style={{ fontSize: "var(--text-caption)" }}
                    >
                      {t("scan.bento.guardNow")}
                    </button>
                  )}
                  {exists && targetPath && (
                    <button
                      type="button"
                      onClick={() => onQuickScan(targetPath)}
                      className="btn-ghost !h-6 !px-1.5"
                      style={{ color: "var(--accent)", fontSize: "var(--text-caption)" }}
                    >
                      {t("scan.bento.scanNow")}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </AnimatedList>
      </SpotlightCard>
    </div>
  );
}
