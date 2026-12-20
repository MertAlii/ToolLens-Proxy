import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Radar, Shield, ShieldCheck } from "lucide-react";
import { Badge, Banner, Button, Card, Code, EmptyState, Heading, Text } from "@astryxdesign/core";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { LocalClientInfo } from "../../lib/types";
import { ClientIcon, StatusPill } from "../ui/Primitives";

interface DiscoveredMcpRow {
  key: string;
  clientId: string;
  clientLabel: string;
  pluginName?: string | null;
  serverName: string;
  target: string;
  displayTarget: string;
  transport: "stdio" | "remote";
  isSelfMcp: boolean;
  wrapped: boolean;
  needsRepair: boolean;
  wrappableStdio: boolean;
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
  embedded = false,
  onScanTarget,
}: {
  clients: LocalClientInfo[];
  highlighted?: boolean;
  embedded?: boolean;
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
          transport: s.transport ?? (s.command ? "stdio" : "remote"),
          isSelfMcp: Boolean(s.is_self_mcp),
          wrapped: Boolean(s.wrapped),
          needsRepair: Boolean(s.needs_repair),
          wrappableStdio: s.wrappable_stdio ?? (Boolean(s.command) && !s.is_self_mcp),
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
          transport: s.transport ?? (s.command ? "stdio" : "remote"),
          isSelfMcp: Boolean(s.is_self_mcp),
          wrapped: Boolean(s.wrapped ?? c.wrapped),
          needsRepair: Boolean(s.needs_repair),
          wrappableStdio: s.wrappable_stdio ?? (Boolean(s.command) && !s.is_self_mcp),
        });
      }
    }
    return out;
  }, [guardServers, clients]);

  const hasNeedsRepair = rows.some((r) => r.needsRepair);
  const wrappableRows = rows.filter((r) => r.wrappableStdio);
  const protectedWrappable = wrappableRows.filter((r) => r.wrapped && !r.needsRepair);
  const allLocalProtected = wrappableRows.length > 0 && protectedWrappable.length >= wrappableRows.length && !hasNeedsRepair;
  const hasUnprotected = rows.some((r) => r.wrappableStdio && (!r.wrapped || r.needsRepair));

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
      const wrappedList = res.wrapped_servers ?? [];
      const alreadyList = res.already_wrapped_servers ?? [];
      const skippedRemote = res.skipped_remote_servers ?? [];
      const errs = res.errors ?? [];
      const sCount = wrappedList.length;
      const cCount = res.wrapped_clients?.length ?? 0;
      const remoteNote = skippedRemote.length > 0
        ? tr ? ` (${skippedRemote.length} uzak HTTP atlandı)` : ` (${skippedRemote.length} remote HTTP skipped)`
        : "";
      const errNote = errs.length > 0
        ? tr ? ` · Uyarı: ${errs.join("; ")}` : ` · Warnings: ${errs.join("; ")}`
        : "";
      const namesPreview = wrappedList.length > 0 ? `: ${wrappedList.slice(0, 6).join(", ")}${wrappedList.length > 6 ? "…" : ""}` : "";
      setWrapNotice({
        ok: errs.length === 0,
        text:
          sCount > 0
            ? tr
              ? `${cCount} istemci / ${sCount} MCP sunucusu korumaya alındı${namesPreview}${remoteNote}. Canlı koruma için ilgili AI uygulamasını yeniden başlatın.${errNote}`
              : `${cCount} clients / ${sCount} MCP servers wrapped${namesPreview}${remoteNote}. Restart affected AI clients for live guard to take effect.${errNote}`
            : tr
              ? `Korunabilir tüm yerel MCP sunucuları zaten ToolLens proxy ile korunuyor${alreadyList.length > 0 ? ` (${alreadyList.length})` : ""}${remoteNote}.${errNote}`
              : `All wrappable local MCP servers are already protected${alreadyList.length > 0 ? ` (${alreadyList.length})` : ""}${remoteNote}.${errNote}`,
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

  const body = (
    <div className="min-w-0" data-testid="local-mcps-card">
      {!embedded && (
        <div className="px-4 py-3.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Heading level={4} accessibilityLevel={2} className="m-0">
                {t("overview.localMcps")}
              </Heading>
              <Badge variant="neutral" label={String(rows.length)} />
            </div>
            <Text type="supporting" color="secondary" display="block" className="mt-0.5">
              {t("overview.localMcpsSub")}
            </Text>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {rows.length > 0 && (
              allLocalProtected ? (
                <StatusPill
                  tone="safe"
                  label={tr ? "Tüm Yerel MCP'ler Korunuyor" : "All Local MCPs Protected"}
                />
              ) : (
                <span data-testid="wrap-all-clients-btn">
                  <Button
                    variant={hasUnprotected ? "primary" : "secondary"}
                    size="sm"
                    isLoading={wrappingAll}
                    isDisabled={wrappingAll || !hasUnprotected}
                    icon={<ShieldCheck className="w-3.5 h-3.5" />}
                    label={
                      hasNeedsRepair
                        ? tr
                          ? "Yolları Onar & Koru"
                          : "Repair & Protect"
                        : t("overview.wrapAll")
                    }
                    onClick={() => void handleWrapAll()}
                  />
                </span>
              )
            )}
            <Button
              variant="ghost"
              size="sm"
              label={t("scan.manage")}
              onClick={() => navigate("/guard")}
            />
          </div>
        </div>
      )}

      {wrapNotice && (
        <div className="p-3 pb-0" data-testid="wrap-success-banner">
          <Banner
            status={wrapNotice.ok ? "success" : "error"}
            title={wrapNotice.text}
            isDismissable
            dismissLabel={t("common.close")}
            onDismiss={() => setWrapNotice(null)}
          />
        </div>
      )}

      {rows.length === 0 ? (
        <div className="p-4">
          <EmptyState
            isCompact
            icon={<Shield className="w-7 h-7 text-[var(--muted)]" />}
            title={tr ? "Kayıtlı yerel MCP bulunamadı" : "No local MCP servers detected"}
            description={
              tr
                ? "Yerel AI istemcilerinde kayıtlı MCP sunucusu bulunamadı."
                : "No MCP servers found in local desktop AI clients yet."
            }
          />
        </div>
      ) : (
        <div className={`divide-y divide-[var(--border)] ${embedded ? "" : "max-h-[380px] overflow-y-auto mac-scroll"}`}>
          {rows.map((row) => {
            const badgeTone = row.needsRepair
              ? "caution"
              : row.isSelfMcp
                ? "neutral"
                : row.wrapped
                  ? "safe"
                  : row.transport === "remote"
                    ? "neutral"
                    : "caution";
            const badgeLabel = row.needsRepair
              ? tr
                ? "Yol Onarımı Gerekli"
                : "Repair Needed"
              : row.isSelfMcp
                ? "ToolLens MCP"
                : row.wrapped
                  ? t("scan.wrappedBadge")
                  : row.transport === "remote"
                    ? tr
                      ? "Uzak HTTP"
                      : "Remote HTTP"
                    : t("scan.unprotected");

            return (
              <div
                key={row.key}
                className="px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 hover:bg-[var(--surface)] transition-colors duration-150"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1 basis-full sm:basis-auto">
                  <ClientIcon name={row.clientId} size={18} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Text type="label" color="primary" className="truncate">
                        {row.serverName}
                      </Text>
                      <Text type="supporting" color="secondary" className="shrink-0">
                        {row.clientLabel}
                      </Text>
                      {row.pluginName && (
                        <Badge variant="neutral" label={`plugin:${row.pluginName}`} />
                      )}
                    </div>
                    <div className="truncate mt-0.5">
                      <Code color="secondary" size="inherit">
                        {row.displayTarget}
                      </Code>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <StatusPill tone={badgeTone} label={badgeLabel} />
                  {row.wrappableStdio && (!row.wrapped || row.needsRepair) && (
                    <Button
                      variant="secondary"
                      size="sm"
                      isLoading={wrappingId === row.clientId}
                      isDisabled={wrappingId === row.clientId}
                      icon={<Shield className="w-3.5 h-3.5" />}
                      label={row.needsRepair ? (tr ? "Onar" : "Repair") : t("overview.protect")}
                      onClick={() => void handleWrap(row.clientId)}
                    />
                  )}
                  {row.target && (
                    <Button
                      variant="primary"
                      size="sm"
                      icon={<Radar className="w-3.5 h-3.5" />}
                      label={t("scan.bento.scanNow")}
                      onClick={() => onScanTarget(row.target, row.clientLabel)}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  if (embedded) return body;

  return (
    <Card
      padding={0}
      className="overflow-hidden"
      style={highlighted ? { boxShadow: "0 0 0 2px var(--accent)" } : undefined}
    >
      {body}
    </Card>
  );
}
