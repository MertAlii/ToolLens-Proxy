import { useState } from "react";
import { AlertTriangle, Lock, ShieldCheck, X } from "lucide-react";
import { Banner, Button, Card, Code, CodeBlock, Dialog, Divider, EmptyState, Heading, IconButton, Text } from "@astryxdesign/core";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { Finding, LiveTestResponse, LocalClientInfo, PinEntry, ProxyEvent } from "../../lib/types";
import type { WrapAllResult } from "../../lib/typesExtra";
import { AnimatedList } from "../reactbits/AnimatedList";
import { ClientIcon, MacSquircleIcon, StatusPill } from "../ui/Primitives";
import { GuardEventFeed } from "./GuardEventFeed";
import { McpServerInstallCard } from "./McpServerInstallCard";

export type GuardTab = "stream" | "clients" | "pins" | "toxic" | "mcp_server";

export function GuardPanels({
  activeTab,
  clients,
  pins,
  events,
  testResult,
  onClearSynthetic,
  onClearHistory,
  trifecta,
  shadowing,
  onDiff,
  onWrap,
  onWrapAll,
  onRestore,
  onRevokePin,
  onApprovePinHash,
}: {
  activeTab: GuardTab;
  clients: LocalClientInfo[];
  pins: PinEntry[];
  events: ProxyEvent[];
  testResult?: LiveTestResponse | null;
  onClearSynthetic?: () => void;
  onClearHistory?: () => void;
  trifecta: Finding[];
  shadowing: Finding[];
  onDiff: (clientId: string) => Promise<string>;
  onWrap: (clientId: string) => Promise<{ applied?: boolean; changed?: boolean } | void>;
  onWrapAll?: () => Promise<WrapAllResult>;
  onRestore: (clientId: string) => Promise<void>;
  onRevokePin: (serverName: string) => Promise<void>;
  onApprovePinHash?: (serverName: string, contractHash: string) => Promise<void>;
}) {
  const { resolvedLang, t } = useApp();
  const { guardServers } = useDataCache();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [diffModal, setDiffModal] = useState<{ title: string; diff: string } | null>(null);
  const [wrapNotice, setWrapNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const tr = resolvedLang === "tr";

  const pluginServers = guardServers.filter((s) => Boolean(s.plugin_name));

  const handleDiffClick = async (client: LocalClientInfo) => {
    const id = client.id || client.client_id || client.name;
    setBusyId(id);
    try {
      const diff = await onDiff(id);
      setDiffModal({ title: client.label || client.name, diff: diff || "# No config changes needed." });
    } finally {
      setBusyId(null);
    }
  };

  const runClientAction = async (clientId: string, fn: (id: string) => Promise<void>) => {
    setBusyId(clientId);
    try {
      await fn(clientId);
    } finally {
      setBusyId(null);
    }
  };

  const crossRisks = [...trifecta, ...shadowing];

  const totalWrappable = clients.reduce((sum, c) => {
    if (typeof c.wrappable_stdio_count === "number") return sum + c.wrappable_stdio_count;
    return sum + (c.servers ?? []).filter((s) => s.wrappable_stdio ?? (Boolean(s.command) && !s.is_self_mcp)).length;
  }, 0);
  const totalWrapped = clients.reduce((sum, c) => {
    if (typeof c.wrapped_count === "number") return sum + c.wrapped_count;
    return sum + (c.servers ?? []).filter((s) => s.wrapped).length;
  }, 0);
  const totalNeedsRepair = clients.reduce((sum, c) => {
    if (typeof c.needs_repair_count === "number") return sum + c.needs_repair_count;
    return sum + (c.servers ?? []).filter((s) => s.needs_repair).length;
  }, 0);
  const allLocalProtected = totalWrappable > 0 && totalWrapped >= totalWrappable && totalNeedsRepair === 0;
  const hasUnprotectedWrappable = totalWrappable > totalWrapped || totalNeedsRepair > 0;

  return (
    <>
      {activeTab === "stream" && (
        <GuardEventFeed
          events={events}
          testResult={testResult}
          onClearSynthetic={onClearSynthetic}
          onClearHistory={onClearHistory}
          onApprovePinHash={onApprovePinHash}
        />
      )}

      {activeTab === "mcp_server" && <McpServerInstallCard />}

      {activeTab === "clients" && (
        <div className="space-y-3 min-w-0">
          {onWrapAll && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Text type="supporting" color="secondary">
                {tr ? "Tüm yerel istemciler ve eklenti MCP'leri" : "All desktop AI clients & plugin MCPs"}
              </Text>
              {allLocalProtected ? (
                <StatusPill
                  tone="safe"
                  label={
                    tr
                      ? `Tüm Yerel MCP'ler Korunuyor (${totalWrapped}/${totalWrappable})`
                      : `All Local MCPs Protected (${totalWrapped}/${totalWrappable})`
                  }
                />
              ) : hasUnprotectedWrappable ? (
                <Button
                  size="sm"
                  variant="primary"
                  isLoading={busyId === "__all__"}
                  icon={<ShieldCheck className="w-3.5 h-3.5" />}
                  label={
                    totalNeedsRepair > 0
                      ? tr
                        ? "Proxy Yollarını Onar"
                        : "Repair Proxy Paths"
                      : t("overview.wrapAll")
                  }
                  data-testid="guard-wrap-all-btn"
                  onClick={async () => {
                    setBusyId("__all__");
                    try {
                      const res = await onWrapAll();
                      setWrapNotice({
                        ok: true,
                        text:
                          res.wrapped_servers.length > 0
                            ? tr
                              ? `${res.wrapped_clients.length} istemci / ${res.wrapped_servers.length} sunucu korumaya alındı (yedek oluşturuldu). AI uygulamasını yeniden başlatın.`
                              : `${res.wrapped_clients.length} clients / ${res.wrapped_servers.length} servers wrapped (backup created). Restart affected AI clients.`
                            : tr
                              ? "Korunabilir tüm MCP sunucuları zaten korumalı."
                              : "All wrappable MCP servers are already protected.",
                      });
                    } catch (err) {
                      setWrapNotice({ ok: false, text: err instanceof Error ? err.message : String(err) });
                    } finally {
                      setBusyId(null);
                    }
                  }}
                />
              ) : null}
            </div>
          )}

          {wrapNotice && (
            <div data-testid="guard-wrap-notice">
              <Banner
                status={wrapNotice.ok ? "success" : "error"}
                collapsible={false}
                isDismissable
                onDismiss={() => setWrapNotice(null)}
                dismissLabel={tr ? "Kapat" : "Dismiss"}
                title={wrapNotice.text}
              />
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {clients.map((c) => {
              const id = c.id || c.client_id || c.name;
              const busy = busyId === id;
              const servers = c.servers ?? [];
              const serverCount = c.server_count ?? servers.length;
              const detected = Boolean(c.exists ?? serverCount > 0);
              const wrappable =
                typeof c.wrappable_stdio_count === "number"
                  ? c.wrappable_stdio_count
                  : servers.filter((s) => s.wrappable_stdio ?? (Boolean(s.command) && !s.is_self_mcp)).length;
              const wrappedCount =
                typeof c.wrapped_count === "number"
                  ? c.wrapped_count
                  : servers.filter((s) => s.wrapped).length;
              const needsRepair =
                typeof c.needs_repair_count === "number"
                  ? c.needs_repair_count
                  : servers.filter((s) => s.needs_repair).length;
              const isProtected = wrappable > 0 && wrappedCount >= wrappable && needsRepair === 0;

              let statusTone: "safe" | "caution" | "neutral" = "neutral";
              let statusLabel = tr ? "Yok" : "None";
              if (needsRepair > 0) {
                statusTone = "caution";
                statusLabel = tr ? "Onarım Gerekli" : "Repair Needed";
              } else if (isProtected) {
                statusTone = "safe";
                statusLabel = tr ? `Korunuyor (${wrappedCount}/${wrappable})` : `Protected (${wrappedCount}/${wrappable})`;
              } else if (wrappable > 0 && wrappedCount > 0) {
                statusTone = "caution";
                statusLabel = tr ? `Kısmi (${wrappedCount}/${wrappable})` : `Partial (${wrappedCount}/${wrappable})`;
              } else if (wrappable > 0) {
                statusTone = "caution";
                statusLabel = t("scan.unprotected");
              } else if (serverCount > 0) {
                statusTone = "neutral";
                statusLabel = tr ? "Uzak HTTP" : "Remote HTTP";
              }

              return (
                <Card key={id} padding={4} className="min-w-0">
                  <div className="flex flex-col justify-between gap-3 h-full min-w-0">
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ClientIcon name={id} size={18} />
                        <div className="min-w-0">
                          <Text type="label" color="primary" weight="semibold" display="block" maxLines={1}>
                            {c.label || c.name}
                          </Text>
                          <Text type="supporting" color="secondary" hasTabularNumbers display="block">
                            {serverCount} {t("scan.servers")}
                          </Text>
                        </div>
                      </div>
                      <StatusPill tone={statusTone} label={statusLabel} />
                    </div>

                    {c.config_path && (
                      <Text type="code" color="secondary" size="xsm" maxLines={1} display="block">
                        {c.config_path}
                      </Text>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="secondary"
                        isDisabled={busy || !detected}
                        label={t("guard.diff")}
                        onClick={() => void handleDiffClick(c)}
                      />
                      <Button
                        size="sm"
                        variant={isProtected || wrappable === 0 ? "secondary" : "primary"}
                        isLoading={busy}
                        isDisabled={!detected || wrappable === 0 || isProtected}
                        label={needsRepair > 0 ? (tr ? "Onar" : "Repair") : t("guard.wrap")}
                        onClick={async () => {
                          setBusyId(id);
                          setWrapNotice(null);
                          try {
                            const res = await onWrap(id);
                            if (!res || res.changed || res.applied) {
                              setWrapNotice({
                                ok: true,
                                text: tr
                                  ? `${c.label || c.name} ToolLens proxy ile korumaya alındı (yedek oluşturuldu). AI uygulamasını yeniden başlatın.`
                                  : `${c.label || c.name} wrapped with ToolLens proxy (backup created). Restart AI client.`,
                              });
                            } else {
                              setWrapNotice({
                                ok: false,
                                text: tr
                                  ? `${c.label || c.name} yapılandırmasında sarılacak yeni sunucu bulunamadı.`
                                  : `No new wrappable servers changed in ${c.label || c.name}.`,
                              });
                            }
                          } catch (err) {
                            setWrapNotice({ ok: false, text: err instanceof Error ? err.message : String(err) });
                          } finally {
                            setBusyId(null);
                          }
                        }}
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        isDisabled={busy || !detected}
                        label={t("guard.restore")}
                        onClick={() => void runClientAction(id, onRestore)}
                      />
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {pluginServers.length > 0 && (
            <Card padding={4} className="min-w-0">
              <div className="space-y-2.5">
                <Heading level={4} accessibilityLevel={3} className="m-0">
                  {tr ? "Eklenti MCP Sunucuları" : "Plugin MCP Servers"} ({pluginServers.length})
                </Heading>
                <Divider variant="subtle" />
                <div className="divide-y divide-[var(--border)]">
                  {pluginServers.map((s, idx) => (
                    <div key={`${s.plugin_name}:${s.server_name}:${idx}`} className="row !border-b-0 flex-wrap gap-2 !px-1">
                      <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                        <ClientIcon name={s.client_id} size={15} />
                        <Text type="label" color="primary" weight="medium">
                          {s.server_name}
                        </Text>
                        <Code color="secondary" className="text-[11px]">{s.plugin_name}</Code>
                      </div>
                      <StatusPill
                        tone={s.needs_repair ? "caution" : s.wrapped ? "safe" : s.transport === "remote" ? "neutral" : "caution"}
                        label={
                          s.needs_repair
                            ? (tr ? "Yol Onarımı Gerekli" : "Repair Needed")
                            : s.wrapped
                              ? t("scan.wrappedBadge")
                              : s.transport === "remote"
                                ? (tr ? "Uzak HTTP" : "Remote HTTP")
                                : t("scan.unprotected")
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      {activeTab === "pins" && (
        <Card padding={4} className="min-w-0">
          {pins.length === 0 ? (
            <EmptyState
              isCompact
              icon={<Lock className="w-5 h-5" />}
              title={t("guard.pinsEmpty")}
            />
          ) : (
            <AnimatedList className="divide-y divide-[var(--border)]">
              {pins.map((pin) => (
                <div key={pin.server_name} className="row !border-b-0 flex-wrap gap-2 !px-1">
                  <div className="flex flex-wrap items-center gap-2.5 min-w-0 flex-1">
                    <MacSquircleIcon icon={Lock} tone="blue" size={24} />
                    <Text type="label" color="primary" weight="medium">
                      {pin.server_name}
                    </Text>
                    <Code color="secondary" className="text-[11.5px]">
                      sha256:{pin.contract_hash.slice(0, 20)}…
                    </Code>
                  </div>
                  <Button
                    size="sm"
                    variant="destructive"
                    label={t("guard.revokePin")}
                    onClick={() => void onRevokePin(pin.server_name)}
                  />
                </div>
              ))}
            </AnimatedList>
          )}
        </Card>
      )}

      {activeTab === "toxic" && (
        <Card padding={4} className="min-w-0">
          {crossRisks.length === 0 ? (
            <EmptyState
              isCompact
              icon={<ShieldCheck className="w-5 h-5" />}
              title={t("guard.trifectaClean")}
            />
          ) : (
            <AnimatedList className="divide-y divide-[var(--border)]">
              {crossRisks.map((item, idx) => (
                <div key={`${item.rule_id}-${idx}`} className="py-3 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <MacSquircleIcon icon={AlertTriangle} tone="amber" size={22} />
                    <Text type="label" color="primary" weight="semibold">
                      {tr && item.title_tr ? item.title_tr : item.title}
                    </Text>
                    <StatusPill tone="high" label={item.rule_id} />
                  </div>
                  <Text type="supporting" color="secondary" as="p" className="m-0 pl-8">
                    {tr && item.description_tr ? item.description_tr : item.description}
                  </Text>
                </div>
              ))}
            </AnimatedList>
          )}
        </Card>
      )}

      <Dialog
        isOpen={Boolean(diffModal)}
        onOpenChange={(open) => {
          if (!open) setDiffModal(null);
        }}
        width={720}
        maxHeight="84dvh"
        purpose="info"
        padding={4}
      >
        {diffModal && (
          <div className="space-y-3 min-w-0">
            <div className="flex items-center justify-between gap-3">
              <Heading level={3} className="m-0 truncate">
                {diffModal.title} — {t("guard.diff")}
              </Heading>
              <IconButton
                size="sm"
                variant="ghost"
                label={tr ? "Kapat" : "Close"}
                icon={<X className="w-4 h-4" />}
                onClick={() => setDiffModal(null)}
              />
            </div>
            <CodeBlock
              code={diffModal.diff}
              language="json"
              isDiff
              width="100%"
              maxHeight="60dvh"
              size="sm"
              hasCopyButton
              container="card"
            />
          </div>
        )}
      </Dialog>
    </>
  );
}
