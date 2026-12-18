import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Radar, Shield, ShieldCheck, X } from "lucide-react";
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
  pluginName?: string | null;
  serverName: string;
  target: string;
  displayTarget: string;
  wrapped: boolean;
  wrappable: boolean;
}

const APP_LABEL: Record<string, string> = {
  antigravity: "Antigravity",
  claude_desktop: "Claude Desktop",
  claude_code: "Claude Code",
  codex: "Codex CLI",
  cursor: "Cursor",
  windsurf: "Windsurf",
  vscode: "VS Code",
};

function quoteIfSpaces(token: string): string {
  if (!token) return "";
  if (/\s/.test(token) && !/^".*"$/.test(token) && !/^'.*'$/.test(token)) {
    return `"${token}"`;
  }
  return token;
}

function buildCommandString(command?: string | null, args?: string[]): string {
  if (!command) return "";
  return [quoteIfSpaces(command), ...(args ?? []).map(quoteIfSpaces)].filter(Boolean).join(" ").trim();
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
  const { resolvedLang, settings, t } = useApp();
  const { guardServers, refreshGuard } = useDataCache();
  const navigate = useNavigate();
  const [wrappingId, setWrappingId] = useState<string | null>(null);
  const [wrappingAll, setWrappingAll] = useState(false);
  const [wrapNotice, setWrapNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const tr = resolvedLang === "tr";

  const rows = useMemo<DiscoveredMcpRow[]>(() => {
    if (guardServers.length > 0) {
      return guardServers.map((s, idx) => {
        const cmd = buildCommandString(s.command, s.args);
        const target = cmd || s.url || s.config_path || "";
        return {
          key: `${s.client_id}:${s.plugin_name || ""}:${s.server_name}:${idx}`,
          clientId: s.client_id,
          clientLabel: APP_LABEL[s.client_id] || s.client_id,
          pluginName: s.plugin_name,
          serverName: s.server_name,
          target,
          displayTarget: cmd || s.url || s.config_path || s.server_name,
          wrapped: Boolean(s.wrapped),
          wrappable: s.wrappable ?? Boolean(s.command),
        };
      });
    }

    const out: DiscoveredMcpRow[] = [];
    for (const c of clients) {
      const clientId = c.id || c.client_id || c.name;
      const clientLabel = c.label || c.name;
      for (const s of c.servers ?? []) {
        const sName = s.server_name || s.name || clientLabel;
        const cmd = buildCommandString(s.command, s.args);
        const target = cmd || s.url || c.config_path || c.path || "";
        if (!target) continue;
        out.push({
          key: `${clientId}:${sName}`,
          clientId,
          clientLabel,
          pluginName: s.plugin_name,
          serverName: sName,
          target,
          displayTarget: cmd || s.url || target,
          wrapped: Boolean(s.wrapped ?? c.wrapped),
          wrappable: s.wrappable ?? Boolean(s.command),
        });
      }
    }
    return out;
  }, [guardServers, clients]);

  const hasUnprotected = rows.some((r) => !r.wrapped && r.wrappable);

  const handleWrap = async (clientId: string) => {
    setWrappingId(clientId);
    setWrapNotice(null);
    try {
      const res = await api.guardClientWrap(clientId);
      await refreshGuard();
      if (res.changed || res.applied) {
        setWrapNotice({
          ok: true,
          text: tr
            ? `${APP_LABEL[clientId] || clientId} ToolLens proxy ile korumaya alındı (yedek oluşturuldu). Canlı korumanın başlaması için ilgili AI uygulamasını yeniden başlatın.`
            : `${APP_LABEL[clientId] || clientId} wrapped with ToolLens proxy (backup created). Restart that AI client so live protection takes effect.`,
        });
      } else {
        setWrapNotice({
          ok: false,
          text: tr
            ? `${APP_LABEL[clientId] || clientId} yapılandırmasında değiştirilecek sarılabilir sunucu bulunamadı. Eklenti MCP'leri için "Hepsini Koru" seçeneğini kullanın.`
            : `No wrappable servers changed in ${APP_LABEL[clientId] || clientId}. Use "Protect All" for plugin MCP configs.`,
        });
      }
    } catch (err) {
      setWrapNotice({
        ok: false,
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setWrappingId(null);
    }
  };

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
      setWrapNotice({
        ok: false,
        text: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setWrappingAll(false);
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
        <div className="min-w-0">
          <h2 className="m-0 text-[15px] font-semibold text-[var(--fg)]">{t("overview.localMcps")}</h2>
          <p className="m-0 text-[12px] text-[var(--muted)]">{t("overview.localMcpsSub")}</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {rows.length > 0 && (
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
        </div>
      </div>

      {wrapNotice && (
        <div
          className="px-3 py-2 rounded-xl flex items-start justify-between gap-2 text-[12px]"
          style={{
            background: wrapNotice.ok ? "var(--safe-bg)" : "var(--critical-bg)",
            color: wrapNotice.ok ? "var(--safe)" : "var(--critical)",
          }}
          data-testid="wrap-success-banner"
        >
          <div className="flex items-start gap-2">
            {wrapNotice.ok ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
            <span>{wrapNotice.text}</span>
          </div>
          <button type="button" onClick={() => setWrapNotice(null)} className="btn-ghost !h-5 !w-5 !p-0 shrink-0" aria-label={t("common.close")}>
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {rows.length === 0 ? (
        <p className="m-0 py-5 text-center text-[12.5px] text-[var(--muted)]">
          {tr
            ? "Yerel AI istemcilerinde kayıtlı MCP sunucusu bulunamadı."
            : "No MCP servers found in local desktop AI clients yet."}
        </p>
      ) : (
        <div className="divide-y divide-[var(--border)] max-h-[300px] overflow-y-auto mac-scroll">
          {rows.map((row) => (
            <div key={row.key} className="row flex-wrap sm:flex-nowrap gap-2 !border-b-0">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <ClientIcon name={row.clientId} size={16} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-[13px] font-medium text-[var(--fg)]">{row.serverName}</span>
                    <span className="text-[11px] text-[var(--muted)] shrink-0">{row.clientLabel}</span>
                    {row.pluginName && (
                      <span className="pill-neutral font-mono text-[10px]">plugin:{row.pluginName}</span>
                    )}
                  </div>
                  <div className="truncate font-mono text-[11.5px] text-[var(--muted)]">{row.displayTarget}</div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <StatusPill
                  tone={row.wrapped ? "safe" : "caution"}
                  label={row.wrapped ? t("scan.wrappedBadge") : t("scan.unprotected")}
                />
                {!row.wrapped && row.wrappable && (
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
                {row.target && (
                  <button
                    type="button"
                    onClick={() => onScanTarget(row.target, row.clientLabel)}
                    className="btn-primary !h-6 !px-2.5 text-[11px]"
                  >
                    <Radar className="w-3 h-3" />
                    <span>{t("scan.bento.scanNow")}</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </SpotlightCard>
  );
}
