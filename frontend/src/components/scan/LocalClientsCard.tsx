import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Radar, Shield } from "lucide-react";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { LocalClientInfo } from "../../lib/types";
import { SpotlightCard } from "../reactbits/SpotlightCard";
import { ClientIcon, StatusPill } from "../ui/Primitives";

interface DiscoveredMcpRow {
  key: string;
  clientId: string;
  clientLabel: string;
  serverName: string;
  target: string;
  displayTarget: string;
  wrapped: boolean;
}

export function LocalClientsCard({
  clients,
  highlighted = false,
  onScanTarget,
}: {
  clients: LocalClientInfo[];
  highlighted?: boolean;
  onScanTarget: (target: string, clientName?: string) => void;
}) {
  const { resolvedLang, t } = useApp();
  const { refreshGuard } = useDataCache();
  const navigate = useNavigate();
  const [wrappingId, setWrappingId] = useState<string | null>(null);
  const tr = resolvedLang === "tr";

  const rows = useMemo<DiscoveredMcpRow[]>(() => {
    const out: DiscoveredMcpRow[] = [];
    for (const c of clients) {
      const clientId = c.id || c.client_id || c.name;
      const clientLabel = c.label || c.name;
      const servers = c.servers ?? [];
      if (servers.length > 0) {
        for (const s of servers) {
          const sName = s.server_name || s.name || clientLabel;
          const cmd = s.command ? [s.command, ...(s.args ?? [])].join(" ").trim() : "";
          const target = cmd || s.url || c.config_path || c.path || "";
          if (!target) continue;
          out.push({
            key: `${clientId}:${sName}`,
            clientId,
            clientLabel,
            serverName: sName,
            target,
            displayTarget: cmd || s.url || target,
            wrapped: Boolean(s.wrapped ?? c.wrapped),
          });
        }
      } else if (c.exists) {
        const cfg = c.config_path || c.path || "";
        if (cfg) {
          out.push({
            key: `${clientId}:config`,
            clientId,
            clientLabel,
            serverName: clientLabel,
            target: cfg,
            displayTarget: cfg,
            wrapped: Boolean(c.wrapped),
          });
        }
      }
    }
    return out;
  }, [clients]);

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
    <SpotlightCard
      className="p-4 space-y-2.5"
      style={{
        borderRadius: 16,
        boxShadow: highlighted ? "0 0 0 2px var(--accent)" : undefined,
      }}
      data-testid="local-mcps-card"
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
        <div>
          <h2 className="m-0 text-[15px] font-semibold text-[var(--fg)]">{t("overview.localMcps")}</h2>
          <p className="m-0 text-[12px] text-[var(--muted)]">{t("overview.localMcpsSub")}</p>
        </div>
        <button type="button" onClick={() => navigate("/guard")} className="btn-ghost !h-7 !px-2 text-[12px]">
          {t("scan.manage")}
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="m-0 py-5 text-center text-[12.5px] text-[var(--muted)]">
          {tr
            ? "Yerel AI istemcilerinde kayıtlı MCP sunucusu bulunamadı."
            : "No MCP servers found in local desktop AI clients yet."}
        </p>
      ) : (
        <div className="divide-y divide-[var(--border)] max-h-[290px] overflow-y-auto mac-scroll">
          {rows.map((row) => (
            <div key={row.key} className="row flex-wrap sm:flex-nowrap gap-2 !border-b-0">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <ClientIcon name={row.clientId} size={16} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[13px] font-medium text-[var(--fg)]">{row.serverName}</span>
                    <span className="text-[11px] text-[var(--muted)] shrink-0">{row.clientLabel}</span>
                  </div>
                  <div className="truncate font-mono text-[11.5px] text-[var(--muted)]">{row.displayTarget}</div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <StatusPill
                  tone={row.wrapped ? "safe" : "caution"}
                  label={row.wrapped ? t("scan.wrappedBadge") : t("scan.unprotected")}
                />
                {!row.wrapped && (
                  <button
                    type="button"
                    disabled={wrappingId === row.clientId}
                    onClick={() => void handleWrap(row.clientId)}
                    className="btn-secondary !h-6 !px-2 text-[11px]"
                  >
                    <Shield className="w-3 h-3" />
                    <span>{t("overview.protect")}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onScanTarget(row.target, row.clientLabel)}
                  className="btn-primary !h-6 !px-2.5 text-[11px]"
                >
                  <Radar className="w-3 h-3" />
                  <span>{t("scan.bento.scanNow")}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </SpotlightCard>
  );
}
