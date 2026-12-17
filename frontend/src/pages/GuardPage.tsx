import { useMemo, useState } from "react";
import { Loader2, Play } from "lucide-react";
import { api } from "../lib/api";
import { useApp } from "../lib/theme";
import { useDataCache } from "../lib/dataCache";
import type { LiveTestResponse, ProxyPolicy } from "../lib/types";
import { PageHeader } from "../components/ui/PageHeader";
import { Segmented, StatusDot } from "../components/ui/Primitives";
import { RiveSlot } from "../components/ui/RiveSlot";
import { GuardPanels, type GuardTab } from "../components/guard/GuardPanels";

const POLICY_NUM: Record<ProxyPolicy, number> = { audit: 0, enforce: 1, strict: 2 };

export function GuardPage() {
  const { resolvedLang, t } = useApp();
  const {
    guardStatus, setGuardStatus, guardClients, guardPins, setGuardPins,
    guardEvents, setGuardEvents, trifecta, shadowing, sseConnected, refreshGuard,
  } = useDataCache();

  const [activeTab, setActiveTab] = useState<GuardTab>("stream");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<LiveTestResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tr = resolvedLang === "tr";

  const handlePolicyChange = async (policy: ProxyPolicy) => {
    setError(null);
    try {
      await api.setGuardPolicy(policy);
      setGuardStatus((prev) => ({ ...(prev ?? { policy }), policy }));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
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
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setTesting(false);
    }
  };

  const handleRevokePin = async (serverName: string) => {
    await api.deletePin(serverName);
    setGuardPins((prev) => prev.filter((p) => p.server_name !== serverName));
  };

  const activePolicy = guardStatus?.policy || "enforce";
  const protectedServers = guardClients.reduce((sum, c) => sum + (c.wrapped_count ?? 0), 0);
  const blockedCount = guardEvents.filter((e) => e.action === "block" || e.action === "blocked").length;
  const allowedCount = Math.max(0, guardEvents.length - blockedCount);

  const sparkBins = useMemo(() => {
    const bins = new Array<number>(24).fill(1);
    const now = Date.now();
    for (const ev of guardEvents) {
      const h = Math.floor((now - new Date(ev.timestamp).getTime()) / 3600000);
      if (h >= 0 && h < 24) bins[23 - h] += ev.action === "block" || ev.action === "blocked" ? 4 : 1;
    }
    const max = Math.max(4, ...bins);
    return bins.map((v) => Math.max(12, Math.round((v / max) * 100)));
  }, [guardEvents]);

  const latest = guardEvents[0];
  const latestBlocked = latest && (latest.action === "block" || latest.action === "blocked");
  const isInjection = latestBlocked && /injection|dlp|-32098/i.test(latest.reason || "");

  const statusHeadline = tr
    ? `Proxy dinliyor. ${protectedServers > 0 ? `${protectedServers} sunucu korunuyor.` : "Henüz sarılmış sunucu yok."}`
    : `Proxy listening. ${protectedServers > 0 ? `${protectedServers} servers protected.` : "No wrapped servers yet."}`;

  const statusDetail = tr
    ? `Son 24 saatte ${blockedCount} çağrı engellendi, ${allowedCount} çağrıya izin verildi.`
    : `${blockedCount} calls blocked and ${allowedCount} allowed in the last 24 hours.`;

  const tabs: Array<{ id: GuardTab; label: string; count?: number }> = [
    { id: "stream", label: t("guard.tab.stream"), count: guardEvents.length },
    { id: "clients", label: t("guard.tab.clients"), count: guardClients.length },
    { id: "pins", label: t("guard.tab.pins"), count: guardPins.length },
    { id: "toxic", label: t("guard.tab.toxic"), count: trifecta.length + shadowing.length },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("guard.title")}
        subtitle={t("guard.subtitle")}
        action={
          <>
            <Segmented
              value={activePolicy}
              onChange={(p) => void handlePolicyChange(p)}
              ariaLabel={t("guard.policy")}
              options={[
                { value: "enforce", label: t("guard.policy.enforce") },
                { value: "audit", label: t("guard.policy.audit") },
                { value: "strict", label: t("guard.policy.strict") },
              ]}
            />
            <button type="button" onClick={() => void handleLiveTest()} disabled={testing} className="btn-primary" data-testid="guard-live-test-btn">
              {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              <span>{testing ? t("guard.testing") : t("guard.liveTest")}</span>
            </button>
          </>
        }
      />

      <section className="tl-panel p-4 sm:p-5 flex flex-wrap items-center gap-5">
        <RiveSlot
          name="guard-prism"
          stateMachine="Main"
          inputs={{
            policy: POLICY_NUM[activePolicy] ?? 1,
            allowPulse: Boolean(latest && !latestBlocked),
            blockRugPull: Boolean(latestBlocked && !isInjection),
            blockInjection: Boolean(latestBlocked && isInjection),
          }}
          width={96}
          height={96}
        />
        <div className="flex-1 min-w-[220px] space-y-2.5">
          <div className="space-y-0.5 tabular-num">
            <div style={{ fontSize: "var(--text-title)", fontWeight: 500, color: "var(--fg)" }}>{statusHeadline}</div>
            <div style={{ fontSize: "var(--text-body)", color: "var(--muted)" }}>{statusDetail}</div>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex items-end gap-1 h-5" aria-hidden="true">
              {sparkBins.map((pct, i) => (
                <span key={i} className="w-1 rounded-[1px]" style={{ height: `${pct}%`, background: "var(--fg)", opacity: pct > 35 ? 0.8 : 0.25 }} />
              ))}
            </div>
            <span style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>{t("guard.sparkLabel")}</span>
          </div>
        </div>
      </section>

      {error && (
        <div className="px-3.5 py-2.5" style={{ background: "var(--critical-bg)", color: "var(--critical)", borderRadius: "var(--r-md)", fontSize: "var(--text-body)" }}>
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b" style={{ borderColor: "var(--border)" }}>
        <div className="tabs-underline border-b-0" role="tablist" aria-label="Guard views">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`tab-underline-btn ${activeTab === tab.id ? "is-active" : ""}`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && tab.count > 0 && (
                <span className="ml-1.5 tabular-num" style={{ color: "var(--muted)", fontSize: "var(--text-meta)" }}>{tab.count}</span>
              )}
            </button>
          ))}
        </div>
        <StatusDot tone={sseConnected ? "safe" : "caution"} label={sseConnected ? t("guard.connected") : t("guard.reconnecting")} />
      </div>

      <GuardPanels
        activeTab={activeTab}
        clients={guardClients}
        pins={guardPins}
        events={guardEvents}
        testResult={testResult}
        trifecta={trifecta}
        shadowing={shadowing}
        onDiff={async (id) => (await api.guardClientDiff(id)).diff || ""}
        onWrap={async (id) => { await api.guardClientWrap(id); await refreshGuard(); }}
        onRestore={async (id) => { await api.guardClientRestore(id); await refreshGuard(); }}
        onRevokePin={handleRevokePin}
      />
    </div>
  );
}
