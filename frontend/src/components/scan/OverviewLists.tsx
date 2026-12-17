import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Trash2 } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { LocalClientInfo, ScanHistoryItem } from "../../lib/types";
import { ClientIcon, ListGroup, StatusDot, type StatusTone } from "../ui/Primitives";

const SAMPLE_TARGETS = [
  { label: "server-memory", target: "npx -y @modelcontextprotocol/server-memory" },
  { label: "server-filesystem", target: "npx -y @modelcontextprotocol/server-filesystem" },
];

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
  const days = Math.round(hrs / 24);
  return tr ? `${days} gün önce` : `${days}d ago`;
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
  const navigate = useNavigate();
  const [showAllScans, setShowAllScans] = useState(false);
  const tr = resolvedLang === "tr";

  const visibleScans = showAllScans ? history.slice(0, 15) : history.slice(0, 5);
  const detected = clients.filter((c) => c.exists || (c.server_count ?? 0) > 0);
  const visibleClients = (detected.length > 0 ? detected : clients).slice(0, 6);

  return (
    <div className="tl-overview-cols">
      <ListGroup
        title={t("scan.history")}
        action={
          history.length > 5 ? (
            <button
              type="button"
              onClick={() => setShowAllScans((v) => !v)}
              className="btn-ghost !h-6 !px-1"
              style={{ fontSize: "var(--text-meta)" }}
            >
              {showAllScans ? (tr ? "Daralt" : "Less") : t("scan.all")}
            </button>
          ) : undefined
        }
      >
        {history.length === 0 ? (
          <div className="py-4 space-y-2" style={{ fontSize: "var(--text-body)", color: "var(--muted)" }}>
            <div>{t("scan.emptyInvite")}</div>
            <div className="flex flex-wrap items-center gap-3">
              {SAMPLE_TARGETS.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => onQuickScan(sample.target)}
                  className="btn-ghost !h-7 !px-0 underline underline-offset-4"
                  style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)", color: "var(--accent)" }}
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          visibleScans.map((item) => {
            const v = (item.verdict || "insufficient_evidence").toLowerCase();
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
                className="row row-interactive cursor-pointer group"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <StatusDot tone={VERDICT_TONE[v] ?? "neutral"} />
                  <span className="truncate" style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
                    {item.target}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0 tabular-num" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                  <span style={{ color: "var(--fg)", fontWeight: 500 }}>
                    {item.score === null ? "—" : Math.round(item.score)}
                  </span>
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
          })
        )}
      </ListGroup>

      <ListGroup
        title={t("scan.bento.projects")}
        action={
          <button
            type="button"
            onClick={() => navigate("/guard")}
            className="btn-ghost !h-6 !px-1"
            style={{ fontSize: "var(--text-meta)" }}
          >
            {t("scan.manage")}
          </button>
        }
      >
        {visibleClients.map((c) => {
          const id = c.id || c.client_id || c.name;
          const count = c.server_count ?? c.servers?.length ?? 0;
          const targetPath = c.config_path || c.path || "";
          const exists = Boolean(c.exists || count > 0);
          return (
            <div key={id} className="row">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <ClientIcon name={id} size={15} />
                <span className="truncate" style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
                  {c.label || c.name}
                </span>
              </div>
              <div className="flex items-center gap-3 shrink-0 tabular-num" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                <span>{count} {t("scan.servers")}</span>
                {exists ? (
                  <StatusDot
                    tone={c.wrapped ? "safe" : "caution"}
                    label={c.wrapped ? t("scan.wrappedBadge") : t("scan.unprotected")}
                  />
                ) : (
                  <span>—</span>
                )}
                {exists && targetPath && (
                  <button
                    type="button"
                    onClick={() => onQuickScan(targetPath)}
                    className="btn-ghost !h-6 !px-1"
                    style={{ color: "var(--accent)", fontSize: "var(--text-meta)" }}
                  >
                    {t("scan.bento.scanNow")}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </ListGroup>
    </div>
  );
}
