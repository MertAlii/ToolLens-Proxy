import { useEffect, useMemo, useState } from "react";
import { Loader2, Play } from "lucide-react";
import { api } from "../lib/api";
import { useApp } from "../lib/theme";
import { useDataCache } from "../lib/dataCache";
import type { HitlApproval, LiveTestResponse, ProxyPolicy } from "../lib/types";
import { PageHeader } from "../components/ui/PageHeader";
import { InfoTip } from "../components/ui/InfoTip";
import { getTipCopy } from "../lib/tipCopy";
import { MacSegmented } from "../components/ui/MacSegmented";
import { StatusPill } from "../components/ui/Primitives";
import { SpotlightCard } from "../components/reactbits/SpotlightCard";
import { Orb } from "../components/reactbits/Orb";
import { CountUp } from "../components/reactbits/CountUp";
import { MacBorderBeam } from "../components/libraries/MacBorderBeam";
import { GuardPanels, type GuardTab } from "../components/guard/GuardPanels";
import { HitlApprovalBanner } from "../components/guard/HitlApprovalBanner";

export function GuardPage() {
  const { resolvedLang, updateSettings, t } = useApp();
  const {
    guardStatus, setGuardStatus, guardClients, guardPins, setGuardPins,
    guardEvents, setGuardEvents, trifecta, shadowing, sseConnected, refreshGuard,
  } = useDataCache();

  const [activeTab, setActiveTab] = useState<GuardTab>("stream");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<LiveTestResponse | null>(null);
  const [pendingHitl, setPendingHitl] = useState<HitlApproval[]>([]);
  const [error, setError] = useState<string | null>(null);
  const tr = resolvedLang === "tr";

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

  const handleClearSynthetic = async () => {
    setError(null);
    try {
      await api.clearSyntheticGuardEvents();
      setTestResult(null);
      setGuardEvents((prev) => prev.filter((e) => !e.metadata?.synthetic && e.server_name !== "live-test-server"));
      void refreshGuard();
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
  const blockedCount = guardStatus?.blocked_count ?? guardEvents.filter((e) => e.action === "block" || e.action === "blocked").length;
  const allowedCount = guardStatus?.allowed_count ?? Math.max(0, guardEvents.length - blockedCount);

  const sparkPts = useMemo(() => {
    const bins = new Array<number>(24).fill(2);
    const now = Date.now();
    for (const ev of guardEvents) {
      const h = Math.floor((now - new Date(ev.timestamp).getTime()) / 3600000);
      if (h >= 0 && h < 24) bins[23 - h] += ev.action === "block" || ev.action === "blocked" ? 6 : 2;
    }
    const max = Math.max(8, ...bins);
    return bins.map((v, i) => ({ x: (i / 23) * 260, y: 50 - Math.round((v / max) * 42) }));
  }, [guardEvents]);

  const linePath = sparkPts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L260,54 L0,54 Z`;

  const latest = guardEvents[0];
  const latestBlocked = Boolean(latest && (latest.action === "block" || latest.action === "blocked"));
  const orbHue = latestBlocked ? 350 : activePolicy === "audit" ? 38 : 152;
  const strokeColor = latestBlocked ? "var(--critical)" : "var(--safe)";

  const tabs: Array<{ id: GuardTab; label: string; count?: number }> = [
    { id: "stream", label: t("guard.tab.stream"), count: guardEvents.length },
    { id: "clients", label: t("guard.tab.clients"), count: guardClients.length },
    { id: "pins", label: t("guard.tab.pins"), count: guardPins.length },
    { id: "toxic", label: t("guard.tab.toxic"), count: trifecta.length + shadowing.length },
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

      <MacBorderBeam active={sseConnected} variant={latestBlocked ? "sunset" : "forest"} size="md" borderRadius={20} strength={0.7}>
        <SpotlightCard
          className="p-5 grid grid-cols-1 md:grid-cols-[auto_1fr_auto] items-center gap-6"
          style={{ borderRadius: 20 }}
        >
          <Orb size={116} hue={orbHue} hoverIntensity={latestBlocked ? 0.45 : 0.25} forceHoverState={latestBlocked || testing} />

          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone={sseConnected ? "safe" : "caution"} label={sseConnected ? t("guard.connected") : t("guard.reconnecting")} />
              <StatusPill tone="accent" label={t(`guard.policy.${activePolicy}`)} />
              {(guardStatus?.trifecta_alerts ?? 0) > 0 && (
                <StatusPill
                  tone="critical"
                  label={`${tr ? "Canlı Trifecta" : "Live Trifecta"} · ${guardStatus?.trifecta_alerts}`}
                />
              )}
            </div>
            <div style={{ fontSize: "var(--text-title)", fontWeight: 600, color: "var(--fg)" }}>
              {tr ? (
                <>Proxy dinliyor. <CountUp to={protectedServers} /> sunucu korunuyor.</>
              ) : (
                <>Proxy listening. <CountUp to={protectedServers} /> servers protected.</>
              )}
            </div>
            <div style={{ fontSize: "var(--text-body)", color: "var(--muted)" }}>
              {tr ? (
                <>Son 24 saatte <CountUp to={blockedCount} /> çağrı engellendi, <CountUp to={allowedCount} /> çağrıya izin verildi.</>
              ) : (
                <><CountUp to={blockedCount} /> calls blocked and <CountUp to={allowedCount} /> allowed in the last 24h.</>
              )}
            </div>
          </div>

          <div
            className="w-full md:w-[290px] p-3.5 space-y-2.5"
            style={{ background: "var(--subtle)", border: "1px solid var(--border)", borderRadius: "var(--r-lg)" }}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>{t("guard.filter.blocked")}</div>
                <div className="tl-readout-num" style={{ fontSize: "var(--text-title)", color: blockedCount > 0 ? "var(--critical)" : "var(--fg)" }}>
                  <CountUp to={blockedCount} />
                </div>
              </div>
              <div className="text-right">
                <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>{t("guard.tab.pins")}</div>
                <div className="tl-readout-num" style={{ fontSize: "var(--text-title)", color: "var(--fg)" }}>
                  <CountUp to={guardPins.length} />
                </div>
              </div>
            </div>

            <svg width="260" height="56" viewBox="0 0 260 56" className="w-full h-14 overflow-visible" aria-hidden="true">
              <defs>
                <linearGradient id="tl-guard-spark" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={strokeColor} stopOpacity="0.34" />
                  <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
                </linearGradient>
              </defs>
              <path d={areaPath} fill="url(#tl-guard-spark)" />
              <path d={linePath} fill="none" stroke={strokeColor} strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>{t("guard.sparkLabel")}</div>
          </div>
        </SpotlightCard>
      </MacBorderBeam>

      <HitlApprovalBanner approvals={pendingHitl} onDecide={handleHitlDecision} />

      {error && (
        <div className="px-3.5 py-2.5" style={{ background: "var(--critical-bg)", color: "var(--critical)", borderRadius: "var(--r-md)", fontSize: "var(--text-body)" }}>
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <MacSegmented
          value={activeTab}
          onChange={setActiveTab}
          ariaLabel="Guard views"
          options={tabs.map((tab) => ({
            value: tab.id,
            label: tab.count !== undefined && tab.count > 0 ? `${tab.label} (${tab.count})` : tab.label,
          }))}
        />
        <StatusPill tone={sseConnected ? "safe" : "caution"} label={sseConnected ? t("guard.connected") : t("guard.reconnecting")} />
      </div>

      <GuardPanels
        activeTab={activeTab}
        clients={guardClients}
        pins={guardPins}
        events={guardEvents}
        testResult={testResult}
        onClearSynthetic={() => void handleClearSynthetic()}
        trifecta={trifecta}
        shadowing={shadowing}
        onDiff={async (id) => (await api.guardClientDiff(id)).diff || ""}
        onWrap={async (id) => {
          const res = await api.guardClientWrap(id);
          await refreshGuard();
          return res;
        }}
        onWrapAll={async () => { const res = await api.wrapAllClients(activePolicy); await refreshGuard(); return res; }}
        onRestore={async (id) => { await api.guardClientRestore(id); await refreshGuard(); }}
        onRevokePin={handleRevokePin}
      />
    </div>
  );
}
