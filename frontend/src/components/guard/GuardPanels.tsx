import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Lock, ShieldCheck, X } from "lucide-react";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { Finding, LiveTestResponse, LocalClientInfo, PinEntry, ProxyEvent } from "../../lib/types";
import type { WrapAllResult } from "../../lib/typesExtra";
import { SpotlightCard } from "../reactbits/SpotlightCard";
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
  trifecta,
  shadowing,
  onDiff,
  onWrap,
  onWrapAll,
  onRestore,
  onRevokePin,
}: {
  activeTab: GuardTab;
  clients: LocalClientInfo[];
  pins: PinEntry[];
  events: ProxyEvent[];
  testResult?: LiveTestResponse | null;
  onClearSynthetic?: () => void;
  trifecta: Finding[];
  shadowing: Finding[];
  onDiff: (clientId: string) => Promise<string>;
  onWrap: (clientId: string) => Promise<{ applied?: boolean; changed?: boolean } | void>;
  onWrapAll?: () => Promise<WrapAllResult>;
  onRestore: (clientId: string) => Promise<void>;
  onRevokePin: (serverName: string) => Promise<void>;
}) {
  const { resolvedLang, t } = useApp();
  const { guardServers } = useDataCache();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [diffModal, setDiffModal] = useState<{ title: string; diff: string } | null>(null);
  const [wrapNotice, setWrapNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const tr = resolvedLang === "tr";

  useEffect(() => {
    if (!diffModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setDiffModal(null);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [diffModal]);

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

  return (
    <>
      {activeTab === "stream" && (
        <GuardEventFeed events={events} testResult={testResult} onClearSynthetic={onClearSynthetic} />
      )}

      {activeTab === "mcp_server" && <McpServerInstallCard />}

      {activeTab === "clients" && (
        <div className="space-y-3">
          {onWrapAll && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12.5px] text-[var(--muted)]">
                {tr ? "Tüm yerel istemciler ve eklenti MCP'leri" : "All desktop AI clients & plugin MCPs"}
              </span>
              <button
                type="button"
                disabled={busyId === "__all__"}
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
                className="btn-primary !h-8 !px-3 text-[12px]"
                data-testid="guard-wrap-all-btn"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{t("overview.wrapAll")}</span>
              </button>
            </div>
          )}

          {wrapNotice && (
            <div
              className="px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-2 text-[12.5px]"
              style={{
                background: wrapNotice.ok ? "var(--safe-bg)" : "var(--critical-bg)",
                color: wrapNotice.ok ? "var(--safe)" : "var(--critical)",
              }}
              data-testid="guard-wrap-notice"
            >
              <div className="flex items-center gap-2">
                {wrapNotice.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                <span>{wrapNotice.text}</span>
              </div>
              <button type="button" onClick={() => setWrapNotice(null)} className="btn-ghost !h-5 !w-5 !p-0">
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {clients.map((c) => {
            const id = c.id || c.client_id || c.name;
            const busy = busyId === id;
            const serverCount = c.server_count ?? c.servers?.length ?? 0;
            const detected = Boolean(c.exists ?? serverCount > 0);
            return (
              <SpotlightCard key={id} className="p-4 flex flex-col justify-between gap-3" style={{ borderRadius: 12 }}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ClientIcon name={id} size={18} />
                    <div className="min-w-0">
                      <div className="truncate" style={{ fontSize: "var(--text-body)", fontWeight: 600, color: "var(--fg)" }}>
                        {c.label || c.name}
                      </div>
                      <div className="tabular-num" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                        {serverCount} {t("scan.servers")}
                      </div>
                    </div>
                  </div>
                  <StatusPill
                    tone={c.wrapped ? "safe" : detected ? "caution" : "neutral"}
                    label={c.wrapped ? t("scan.wrappedBadge") : detected ? t("scan.unprotected") : (tr ? "Yok" : "None")}
                  />
                </div>

                {c.config_path && (
                  <div className="truncate" style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-caption)", color: "var(--muted)" }} title={c.config_path}>
                    {c.config_path}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  <button type="button" disabled={busy || !detected} onClick={() => void handleDiffClick(c)} className="btn-secondary !h-7 !px-2.5" style={{ fontSize: "var(--text-meta)" }}>
                    {t("guard.diff")}
                  </button>
                  <button
                    type="button"
                    disabled={busy || !detected}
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
                    className="btn-primary !h-7 !px-2.5"
                    style={{ fontSize: "var(--text-meta)" }}
                  >
                    {t("guard.wrap")}
                  </button>
                  <button type="button" disabled={busy || !detected} onClick={() => void runClientAction(id, onRestore)} className="btn-ghost !h-7 !px-2" style={{ fontSize: "var(--text-meta)" }}>
                    {t("guard.restore")}
                  </button>
                </div>
              </SpotlightCard>
            );
          })}
          </div>

          {pluginServers.length > 0 && (
            <SpotlightCard className="p-4 space-y-2" style={{ borderRadius: 12 }}>
              <div className="text-[13px] font-semibold text-[var(--fg)]">
                {tr ? "Eklenti MCP Sunucuları" : "Plugin MCP Servers"} ({pluginServers.length})
              </div>
              <div className="divide-y divide-[var(--border)]">
                {pluginServers.map((s, idx) => (
                  <div key={`${s.plugin_name}:${s.server_name}:${idx}`} className="row !border-b-0 flex-wrap gap-2">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <ClientIcon name={s.client_id} size={15} />
                      <span className="font-medium text-[13px] text-[var(--fg)]">{s.server_name}</span>
                      <span className="pill-neutral font-mono text-[10.5px]">{s.plugin_name}</span>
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
            </SpotlightCard>
          )}
        </div>
      )}

      {activeTab === "pins" && (
        <SpotlightCard className="p-4" style={{ borderRadius: 12 }}>
          {pins.length === 0 ? (
            <p className="m-0 py-8 text-center" style={{ fontSize: "var(--text-body)", color: "var(--muted)" }}>
              {t("guard.pinsEmpty")}
            </p>
          ) : (
            <AnimatedList className="divide-y divide-[var(--border)]">
              {pins.map((pin) => (
                <div key={pin.server_name} className="row !border-b-0">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <MacSquircleIcon icon={Lock} tone="blue" size={24} />
                    <span style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
                      {pin.server_name}
                    </span>
                    <span style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                      sha256:{pin.contract_hash.slice(0, 20)}…
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onRevokePin(pin.server_name)}
                    className="btn-danger !h-7 !px-2.5 shrink-0"
                    style={{ fontSize: "var(--text-meta)" }}
                  >
                    {t("guard.revokePin")}
                  </button>
                </div>
              ))}
            </AnimatedList>
          )}
        </SpotlightCard>
      )}

      {activeTab === "toxic" && (
        <SpotlightCard className="p-4" style={{ borderRadius: 12 }}>
          {crossRisks.length === 0 ? (
            <p className="m-0 py-8 text-center" style={{ fontSize: "var(--text-body)", color: "var(--muted)" }}>
              {t("guard.trifectaClean")}
            </p>
          ) : (
            <AnimatedList className="divide-y divide-[var(--border)]">
              {crossRisks.map((item, idx) => (
                <div key={`${item.rule_id}-${idx}`} className="py-3 space-y-1">
                  <div className="flex items-center gap-2.5">
                    <MacSquircleIcon icon={AlertTriangle} tone="amber" size={22} />
                    <span style={{ fontSize: "var(--text-body)", fontWeight: 600, color: "var(--fg)" }}>
                      {tr && item.title_tr ? item.title_tr : item.title}
                    </span>
                    <StatusPill tone="high" label={item.rule_id} />
                  </div>
                  <p className="m-0 pl-8" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                    {tr && item.description_tr ? item.description_tr : item.description}
                  </p>
                </div>
              ))}
            </AnimatedList>
          )}
        </SpotlightCard>
      )}

      {diffModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "var(--backdrop)" }}
          onClick={(e) => { if (e.target === e.currentTarget) setDiffModal(null); }}
          role="dialog"
          aria-modal="true"
          aria-label={`${diffModal.title} Diff`}
        >
          <div className="tl-modal modal-enter w-full max-w-[680px] max-h-[82vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3 flex items-center justify-between" style={{ borderBottom: "1px solid var(--border)" }}>
              <h3 className="m-0" style={{ fontSize: "var(--text-title)", fontWeight: 600 }}>
                {diffModal.title} — {t("guard.diff")}
              </h3>
              <button type="button" onClick={() => setDiffModal(null)} className="btn-ghost !h-7 !w-7 !p-0">
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre
              className="m-0 p-4 overflow-auto flex-1 mac-scroll"
              style={{ background: "var(--code-bg)", color: "var(--fg)", fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)" }}
            >
              {diffModal.diff}
            </pre>
          </div>
        </div>
      )}
    </>
  );
}
