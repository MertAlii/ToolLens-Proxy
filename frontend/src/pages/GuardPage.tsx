import { useState } from "react";
import { CheckCircle2, Loader2, Play, Shield, ShieldAlert } from "lucide-react";
import { api } from "../lib/api";
import { useApp } from "../lib/theme";
import { useDataCache } from "../lib/dataCache";
import type { LiveTestResponse, ProxyPolicy } from "../lib/types";
import { GuardPanels, type GuardTab } from "../components/guard/GuardPanels";
import { RiveSlot } from "../components/ui/RiveSlot";

const POLICIES: ProxyPolicy[] = ["enforce", "audit", "strict"];
const SUB_TABS: Array<{ id: GuardTab; key: "guard.tab.stream" | "guard.tab.clients" | "guard.tab.pins" | "guard.tab.toxic" }> = [
  { id: "stream", key: "guard.tab.stream" },
  { id: "clients", key: "guard.tab.clients" },
  { id: "pins", key: "guard.tab.pins" },
  { id: "toxic", key: "guard.tab.toxic" },
];

export function GuardPage() {
  const { t } = useApp();
  const {
    guardStatus,
    setGuardStatus,
    guardClients,
    guardPins,
    setGuardPins,
    guardEvents,
    setGuardEvents,
    trifecta,
    shadowing,
    sseConnected,
    refreshGuard,
  } = useDataCache();

  const [activeTab, setActiveTab] = useState<GuardTab>("stream");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<LiveTestResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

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
          const fresh = res.events!.filter((e) => !seen.has(e.event_id));
          return [...fresh, ...prev].slice(0, 100);
        });
      }
      void refreshGuard();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setTesting(false);
    }
  };

  const handleDiff = async (clientId: string) => {
    const res = await api.guardClientDiff(clientId);
    return res.diff || "";
  };

  const handleWrap = async (clientId: string) => {
    setError(null);
    try {
      await api.guardClientWrap(clientId);
      await refreshGuard();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRestore = async (clientId: string) => {
    setError(null);
    try {
      await api.guardClientRestore(clientId);
      await refreshGuard();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRevokePin = async (serverName: string) => {
    await api.deletePin(serverName);
    setGuardPins((prev) => prev.filter((p) => p.server_name !== serverName));
  };

  const activePolicy = guardStatus?.policy || "enforce";
  const protectedServers = guardClients.reduce((sum, c) => sum + (c.wrapped_count ?? 0), 0);
  const blockedCount =
    guardStatus?.blocked_count ??
    guardEvents.filter((e) => e.action === "block" || e.action === "blocked").length;

  return (
    <div className="space-y-4">
      {/* Hero Live Monitor Strip */}
      <section className="glass-card p-5 bento-enter" style={{ ["--stagger" as string]: 0 }}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <RiveSlot
                name="guard-shield"
                stateMachine="GuardShield"
                inputs={{ active: sseConnected, blockedCount, policy: activePolicy }}
                width={22}
                height={22}
                fallback={<Shield className="w-5 h-5" style={{ color: "var(--system-blue)" }} />}
              />
              <h2 className="text-lg m-0" style={{ fontWeight: 600 }}>
                {t("guard.title")}
              </h2>
              <span
                className="glass-pill mono-num uppercase text-[11px]"
                style={{ background: "var(--safe-bg)", color: "var(--safe)", fontWeight: 600 }}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${sseConnected ? "status-dot-live" : ""}`}
                  style={{ background: "var(--system-green)" }}
                />
                {t("guard.liveBadge")} · {activePolicy}
              </span>
            </div>
            <p className="text-xs m-0" style={{ color: "var(--ink-muted)" }}>
              {t("guard.subtitle")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="tabs-track" role="radiogroup" aria-label={t("guard.policy")}>
              {POLICIES.map((p) => (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={activePolicy === p}
                  onClick={() => void handlePolicyChange(p)}
                  className={`seg-btn !py-1 !px-3 ${activePolicy === p ? "is-active" : ""}`}
                >
                  {t(`guard.policy.${p}`)}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void handleLiveTest()}
              disabled={testing}
              className="btn-primary !h-9"
              data-testid="guard-live-test-btn"
            >
              {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {testing ? t("guard.testing") : t("guard.liveTest")}
            </button>
          </div>
        </div>

        {/* 4 Crisp KPI Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
          {[
            { label: t("scan.protected"), value: protectedServers, tone: "var(--ink-strong)" },
            { label: "TOFU Pins", value: guardStatus?.pins_count ?? guardPins.length, tone: "var(--system-blue)" },
            { label: "Blocked", value: blockedCount, tone: blockedCount > 0 ? "var(--system-red)" : "var(--ink-strong)" },
            { label: "SSE Events", value: Math.max(guardStatus?.events_count ?? 0, guardEvents.length), tone: "var(--system-green)" },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-[12px] px-3.5 py-2.5"
              style={{ background: "var(--bg-subtle)", boxShadow: "inset 0 0 0 1px var(--hairline)" }}
            >
              <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                {kpi.label}
              </div>
              <div className="mono-num text-xl mt-0.5" style={{ fontWeight: 600, color: kpi.tone }}>
                {kpi.value}
              </div>
            </div>
          ))}
        </div>

        {testResult && (
          <div
            className="mt-3.5 rounded-[12px] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{
              background: testResult.passed ? "var(--safe-bg)" : "var(--critical-bg)",
              color: testResult.passed ? "var(--safe)" : "var(--critical)",
            }}
          >
            <div className="flex items-center gap-2">
              {testResult.passed ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <ShieldAlert className="w-4 h-4 shrink-0" />}
              <span style={{ fontWeight: 600 }}>
                {testResult.passed ? "Live Proxy Attack Test Passed" : "Live Proxy Attack Test Failed"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 mono-num">
              <span>Rug-Pull: {testResult.rug_pull_code ?? "—"}</span>
              <span>Injection: {testResult.injection_code ?? "—"}</span>
              <span>DLP: {testResult.dlp_code ?? "—"}</span>
            </div>
          </div>
        )}

        {error && (
          <div
            className="mt-3 rounded-[12px] p-3 text-xs"
            style={{ background: "var(--critical-bg)", color: "var(--critical)" }}
          >
            {error}
          </div>
        )}
      </section>

      {/* Segmented Sub-tabs */}
      <div className="overflow-x-auto pb-0.5">
        <div className="tabs-track" role="tablist" aria-label="Guard Views">
          {SUB_TABS.map((tab) => {
            const badge =
              tab.id === "stream"
                ? guardEvents.length
                : tab.id === "pins"
                  ? guardPins.length
                  : tab.id === "toxic"
                    ? trifecta.length + shadowing.length
                    : null;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`seg-btn ${activeTab === tab.id ? "is-active" : ""}`}
              >
                <span>{t(tab.key)}</span>
                {badge !== null && badge > 0 && (
                  <span
                    className="mono-num text-[10.5px] px-1.5 py-0.2 rounded-full"
                    style={{ background: "var(--fill-primary)", color: "var(--ink-secondary)" }}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <GuardPanels
        activeTab={activeTab}
        clients={guardClients}
        pins={guardPins}
        events={guardEvents}
        sseConnected={sseConnected}
        trifecta={trifecta}
        shadowing={shadowing}
        onDiff={handleDiff}
        onWrap={handleWrap}
        onRestore={handleRestore}
        onRevokePin={handleRevokePin}
      />
    </div>
  );
}
