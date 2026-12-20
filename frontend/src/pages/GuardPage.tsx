import { useCallback, useEffect, useState } from "react";
import { Loader2, Play, ShieldCheck } from "lucide-react";
import { api } from "../lib/api";
import { useApp } from "../lib/theme";
import { useDataCache } from "../lib/dataCache";
import type { GuardTelemetryResponse, HitlApproval, LiveTestResponse, ProxyPolicy } from "../lib/types";
import { PageHeader } from "../components/ui/PageHeader";
import { InfoTip } from "../components/ui/InfoTip";
import { getTipCopy } from "../lib/tipCopy";
import { MacSegmented } from "../components/ui/MacSegmented";
import { StatusPill, type StatusTone } from "../components/ui/Primitives";
import { SpotlightCard } from "../components/reactbits/SpotlightCard";
import { CountUp } from "../components/reactbits/CountUp";
import { GuardPanels, type GuardTab } from "../components/guard/GuardPanels";
import { GuardTelemetryChart } from "../components/guard/GuardTelemetryChart";
import { HitlApprovalBanner } from "../components/guard/HitlApprovalBanner";

export function GuardPage() {
  const { resolvedLang, updateSettings, t } = useApp();
  const {
    guardStatus, setGuardStatus, guardClients, guardServers, guardPins, setGuardPins,
    guardEvents, setGuardEvents, trifecta, shadowing, sseConnected, refreshGuard,
  } = useDataCache();

  const [activeTab, setActiveTab] = useState<GuardTab>("stream");
  const [windowRange, setWindowRange] = useState<"60s" | "24h">("24h");
  const [telemetry, setTelemetry] = useState<GuardTelemetryResponse | null>(null);
  const [testing, setTesting] = useState(false);
  const [wrappingAll, setWrappingAll] = useState(false);
  const [testResult, setTestResult] = useState<LiveTestResponse | null>(null);
  const [pendingHitl, setPendingHitl] = useState<HitlApproval[]>([]);
  const [error, setError] = useState<string | null>(null);
  const tr = resolvedLang === "tr";

  const loadTelemetry = useCallback(async (win: "60s" | "24h") => {
    try {
      const res = await api.guardTelemetry(win, false);
      setTelemetry(res);
    } catch { /* fallback to empty buckets */ }
  }, []);

  useEffect(() => {
    void loadTelemetry(windowRange);
  }, [windowRange, guardEvents.length, loadTelemetry]);

  useEffect(() => {
    let active = true;
    const poll = () => {
      api.getPendingHitlApprovals().then((rows) => {
        if (active) setPendingHitl(rows);
      }).catch(() => {});
    };
    poll();
    const timer = window.setInterval(poll, 2500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const handleHitlDecision = async (approvalId: string, decision: "allow" | "deny") => {
    setError(null);
    try {
      await api.decideHitlApproval(approvalId, decision);
      setPendingHitl((prev) => prev.filter((item) => item.id !== approvalId));
      void refreshGuard();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handlePolicyChange = async (policy: ProxyPolicy) => {
    setError(null);
    try {
      await api.setGuardPolicy(policy);
      setGuardStatus((prev) => ({ ...(prev ?? { policy }), policy }));
      void updateSettings({ proxy_policy: policy });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleWrapAllQuick = async () => {
    setWrappingAll(true);
    setError(null);
    try {
      await api.wrapAllClients(guardStatus?.policy || "enforce");
      await refreshGuard();
      await loadTelemetry(windowRange);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setWrappingAll(false);
    }
  };

  const handleLiveTest = async () => {
    setTesting(true);
    setError(null);
    try {
      const res = await api.runLiveTest();
      setTestResult(res);
      setActiveTab("stream");
      if (res.events?.length) {
        setGuardEvents((prev) => {
          const seen = new Set(prev.map((e) => e.event_id));
          return [...res.events!.filter((e) => !seen.has(e.event_id)), ...prev].slice(0, 100);
        });
      }
      void refreshGuard();
      void loadTelemetry(windowRange);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setTesting(false);
    }
  };

  const handleClearSynthetic = async () => {
    setError(null);
    try {
      await api.clearSyntheticGuardEvents();
      setTestResult(null);
      setGuardEvents((prev) => prev.filter((e) => !e.metadata?.synthetic && e.server_name !== "live-test-server"));
      void refreshGuard();
      void loadTelemetry(windowRange);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRevokePin = async (serverName: string) => {
    await api.deletePin(serverName);
    setGuardPins((prev) => prev.filter((p) => p.server_name !== serverName));
  };

  const activePolicy = guardStatus?.policy || "enforce";
  const wrappableTotal =
    guardStatus?.wrappable_servers_count ??
    (guardServers.length > 0
      ? guardServers.filter((s) => s.transport !== "remote" && Boolean(s.command || s.wrappable_stdio)).length
      : guardClients.reduce((sum, c) => sum + (c.wrappable_stdio_count ?? c.server_count ?? c.servers?.length ?? 0), 0));
  const totalServers =
    guardStatus?.total_servers_count ??
    (guardServers.length > 0
      ? guardServers.length
      : guardClients.reduce((sum, c) => sum + (c.server_count ?? c.servers?.length ?? 0), 0));
  const protectedServers =
    guardStatus?.wrapped_servers_count ??
    (guardServers.length > 0
      ? guardServers.filter((s) => s.wrapped).length
      : guardClients.reduce((sum, c) => sum + (c.wrapped_count ?? 0), 0));
  const repairNeededCount =
    guardStatus?.repair_needed_count ??
    (guardServers.length > 0 ? guardServers.filter((s) => s.needs_repair).length : 0);
  const remoteServersCount =
    guardStatus?.remote_servers_count ??
    (guardServers.length > 0 ? guardServers.filter((s) => s.transport === "remote").length : 0);

  const realEvents = guardEvents.filter((e) => !e.metadata?.synthetic && e.server_name !== "live-test-server");
  const syntheticEvents = guardEvents.filter((e) => Boolean(e.metadata?.synthetic) || e.server_name === "live-test-server");

  const realBlocked =
    telemetry?.real_blocked ??
    guardStatus?.real_blocked_count ??
    realEvents.filter((e) => e.action === "block" || e.action === "blocked" || e.action === "deny").length;
  const realAllowed =
    telemetry?.real_allowed ??
    guardStatus?.real_allowed_count ??
    Math.max(0, realEvents.length - realBlocked);
  const syntheticTotal = Math.max(
    telemetry?.synthetic_total ?? 0,
    guardStatus?.synthetic_count ?? 0,
    syntheticEvents.length,
  );
  const realTotal = realBlocked + realAllowed;

  let heroTone: StatusTone = "accent";
  let heroTitle = "";
  let heroHint = "";
  if (!sseConnected) {
    heroTone = "caution";
    heroTitle = tr ? "Yeniden bağlanıyor" : "Reconnecting";
    heroHint = tr ? "Canlı proxy olay akışına yeniden bağlanılıyor." : "Reconnecting to the live proxy event stream.";
  } else if (repairNeededCount > 0) {
    heroTone = "caution";
    heroTitle = tr
      ? `Proxy yolu onarımı gerekli (${repairNeededCount})`
      : `Proxy path repair needed (${repairNeededCount})`;
    heroHint = tr
      ? "Bazı sarılı sunucular göreli (.\toollens.EXE) yol kullanıyor. Trafik yakalamak için yolları onarıp AI uygulamasını yeniden başlatın."
      : "Some wrapped servers use relative paths (.\toollens.EXE). Repair them and restart your AI client to capture live traffic.";
  } else if (protectedServers === 0) {
    heroTone = "caution";
    heroTitle = tr
      ? `Korumada sunucu yok (0/${wrappableTotal || totalServers})`
      : `No servers protected (0/${wrappableTotal || totalServers})`;
    heroHint = tr
      ? "Gerçek MCP çağrılarını yakalamak için yerel istemcilerinizi ToolLens proxy ile sarın."
      : "Wrap your local AI clients with the ToolLens proxy to intercept live MCP calls.";
  } else if (realTotal === 0) {
    heroTone = "accent";
    const remoteNote = remoteServersCount > 0
      ? (tr ? ` · ${remoteServersCount} uzak HTTP` : ` · ${remoteServersCount} remote HTTP`)
      : "";
    heroTitle = tr
      ? `Dinleniyor · ${protectedServers}/${wrappableTotal || protectedServers} yerel MCP sarılı${remoteNote}`
      : `Listening · ${protectedServers}/${wrappableTotal || protectedServers} local MCP wrapped${remoteNote}`;
    heroHint = tr
      ? "Canlı yakalama için ilgili AI uygulamasını yeniden başlatın veya simülasyon testi çalıştırın."
      : "Restart the wrapped AI client to start capturing live traffic, or run a simulation test.";
  } else {
    heroTone = realBlocked > 0 ? "critical" : "safe";
    heroTitle = tr
      ? `Canlı Yakalama Aktif · ${protectedServers} sunucu`
      : `Live Capture Active · ${protectedServers} servers`;
    heroHint = tr
      ? `Gerçek trafikte ${realAllowed} izin verildi, ${realBlocked} engellendi.`
      : `${realAllowed} allowed and ${realBlocked} blocked in real traffic.`;
  }

  const activeServers = telemetry?.active_servers ?? [];

  const tabs: Array<{ id: GuardTab; label: string; count?: number }> = [
    { id: "stream", label: t("guard.tab.stream"), count: guardEvents.length },
    { id: "clients", label: t("guard.tab.clients"), count: guardClients.length },
    { id: "pins", label: t("guard.tab.pins"), count: guardPins.length },
    { id: "toxic", label: t("guard.tab.toxic"), count: trifecta.length + shadowing.length },
    { id: "mcp_server", label: "AI MCP" },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("guard.title")}
        subtitle={t("guard.subtitle")}
        action={
          <>
            <div className="flex items-center gap-1.5">
              <MacSegmented
                value={activePolicy}
                onChange={(p) => void handlePolicyChange(p)}
                ariaLabel={t("guard.policy")}
                options={[
                  { value: "enforce", label: t("guard.policy.enforce") },
                  { value: "audit", label: t("guard.policy.audit") },
                  { value: "strict", label: t("guard.policy.strict") },
                  { value: "hitl", label: t("guard.policy.hitl") },
                ]}
              />
              <InfoTip {...getTipCopy("guardMode", resolvedLang)} />
            </div>
            <button type="button" onClick={() => void handleLiveTest()} disabled={testing} className="btn-primary" data-testid="guard-live-test-btn">
              {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              <span>{testing ? t("guard.testing") : t("guard.liveTest")}</span>
            </button>
          </>
        }
      />

      {/* Honest Live Guard Hero */}
      <SpotlightCard className="p-5 space-y-4" style={{ borderRadius: 12 }} data-testid="guard-honest-hero">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-2 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone={heroTone} label={heroTitle} />
              <StatusPill tone="neutral" label={t(`guard.policy.${activePolicy}`)} />
              {(guardStatus?.trifecta_alerts ?? 0) > 0 && (
                <StatusPill
                  tone="critical"
                  label={`${tr ? "Canlı Trifecta" : "Live Trifecta"} · ${guardStatus?.trifecta_alerts}`}
                />
              )}
            </div>
            <p className="m-0 text-[13.5px]" style={{ color: "var(--muted)" }}>
              {heroHint}
            </p>
            {activeServers.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {activeServers.slice(0, 6).map((srv) => (
                  <span
                    key={srv.server_name}
                    className="mono-num px-2 py-0.5 text-[11px] rounded-full border border-[var(--border)]"
                    style={{ background: "var(--subtle)", color: "var(--fg)" }}
                  >
                    {srv.server_name} · {srv.allowed}/{srv.blocked}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {sseConnected && (repairNeededCount > 0 || (protectedServers === 0 && totalServers > 0)) && (
              <button
                type="button"
                disabled={wrappingAll}
                onClick={() => void handleWrapAllQuick()}
                className="btn-primary !h-9 !px-3.5"
                data-testid="guard-hero-wrap-all-btn"
              >
                {wrappingAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                <span>
                  {repairNeededCount > 0
                    ? (tr ? "Proxy Yollarını Onar" : "Repair Proxy Paths")
                    : t("overview.wrapAll")}
                </span>
              </button>
            )}

            <div className="flex items-center gap-2 tabular-num">
              <div className="px-3 py-2 rounded-[10px] border border-[var(--border)]" style={{ background: "var(--elevated)" }}>
                <div className="text-[10.5px]" style={{ color: "var(--muted)" }}>
                  {tr ? "Gerçek Trafik" : "Real Traffic"}
                </div>
                <div className="text-[14px] font-semibold mt-0.5 flex items-center gap-2">
                  <span style={{ color: "var(--safe)" }}><CountUp to={realAllowed} /> {tr ? "izin" : "allow"}</span>
                  <span style={{ color: "var(--border-strong)" }}>·</span>
                  <span style={{ color: realBlocked > 0 ? "var(--critical)" : "var(--muted)" }}>
                    <CountUp to={realBlocked} /> {tr ? "engel" : "block"}
                  </span>
                </div>
              </div>

              <div className="px-3 py-2 rounded-[10px] border border-[var(--border)]" style={{ background: "var(--elevated)" }}>
                <div className="text-[10.5px]" style={{ color: "var(--muted)" }}>
                  {tr ? "Simülasyon" : "Simulation"}
                </div>
                <div className="text-[14px] font-semibold mt-0.5" style={{ color: "var(--caution)" }}>
                  <CountUp to={syntheticTotal} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </SpotlightCard>

      <GuardTelemetryChart
        windowRange={windowRange}
        onWindowChange={setWindowRange}
        buckets={telemetry?.buckets ?? []}
        realTotal={realTotal}
      />

      {error && (
        <div className="px-3.5 py-2.5" style={{ background: "var(--critical-bg)", color: "var(--critical)", borderRadius: "var(--r-md)", fontSize: "var(--text-meta)" }}>
          {error}
        </div>
      )}

      <HitlApprovalBanner approvals={pendingHitl} onDecide={handleHitlDecision} />

      <div className="tabs-underline overflow-x-auto" role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`tab-underline-btn ${activeTab === tab.id ? "is-active" : ""}`}
            data-testid={`guard-tab-${tab.id}`}
          >
            {tab.label}
            {typeof tab.count === "number" && (
              <span className="ml-1.5 tabular-num" style={{ color: "var(--muted)", fontSize: "var(--text-caption)" }}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      <GuardPanels
        activeTab={activeTab}
        clients={guardClients}
        pins={guardPins}
        events={guardEvents}
        testResult={testResult}
        onClearSynthetic={handleClearSynthetic}
        trifecta={trifecta}
        shadowing={shadowing}
        onDiff={async (id) => (await api.guardClientDiff(id)).diff}
        onWrap={async (id) => {
          const res = await api.guardClientWrap(id);
          await refreshGuard();
          return res;
        }}
        onWrapAll={async () => {
          const res = await api.wrapAllClients(activePolicy);
          await refreshGuard();
          return res;
        }}
        onRestore={async (id) => {
          await api.guardClientRestore(id);
          await refreshGuard();
        }}
        onRevokePin={handleRevokePin}
      />
    </div>
  );
}
