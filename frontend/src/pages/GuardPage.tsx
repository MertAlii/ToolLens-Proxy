import { useCallback, useEffect, useState } from "react";
import { Play, ShieldCheck } from "lucide-react";
import { Badge, Banner, Button, Card, Code, Tab, TabList, Text } from "@astryxdesign/core";
import { api } from "../lib/api";
import { useApp } from "../lib/theme";
import { useDataCache } from "../lib/dataCache";
import type {
  GuardTelemetryBucket,
  GuardTelemetryResponse,
  HitlApproval,
  LiveTestResponse,
  ProxyEvent,
  ProxyPolicy,
} from "../lib/types";
import { PageHeader } from "../components/ui/PageHeader";
import { InfoTip } from "../components/ui/InfoTip";
import { getTipCopy } from "../lib/tipCopy";
import { MacSegmented } from "../components/ui/MacSegmented";
import { StatusDot, StatusPill, type StatusTone } from "../components/ui/Primitives";
import { CountUp } from "../components/reactbits/CountUp";
import { GuardPanels, type GuardTab } from "../components/guard/GuardPanels";
import { GuardTelemetryChart } from "../components/guard/GuardTelemetryChart";
import { formatLongGuardDate } from "../components/guard/GuardMiniCalendar";
import { HitlApprovalBanner } from "../components/guard/HitlApprovalBanner";

export function GuardPage() {
  const { resolvedLang, updateSettings, t } = useApp();
  const {
    guardStatus, setGuardStatus, guardLoaded, guardClients, guardServers, guardPins, setGuardPins,
    guardEvents, setGuardEvents, trifecta, shadowing, sseConnected, refreshGuard,
  } = useDataCache();

  const [activeTab, setActiveTab] = useState<GuardTab>("stream");
  const [windowRange, setWindowRange] = useState<"60s" | "24h" | "7d">("24h");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedBucket, setSelectedBucket] = useState<{
    idx: number;
    label: string;
    start: string;
    end: string;
  } | null>(null);
  const [selectedServer, setSelectedServer] = useState<string | null>(null);
  const [queriedEvents, setQueriedEvents] = useState<ProxyEvent[] | null>(null);
  const [queriedTotal, setQueriedTotal] = useState(0);
  const [loadingSlice, setLoadingSlice] = useState(false);
  const [telemetry, setTelemetry] = useState<GuardTelemetryResponse | null>(null);
  const [testing, setTesting] = useState(false);
  const [wrappingAll, setWrappingAll] = useState(false);
  const [wrapNotice, setWrapNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [testResult, setTestResult] = useState<LiveTestResponse | null>(null);
  const [pendingHitl, setPendingHitl] = useState<HitlApproval[]>([]);
  const [error, setError] = useState<string | null>(null);
  const tr = resolvedLang === "tr";

  const loadTelemetry = useCallback(async (win: "60s" | "24h" | "7d", dateIso: string | null = null) => {
    try {
      const res = await api.guardTelemetry(win, false, dateIso);
      setTelemetry(res);
    } catch { /* fallback to empty buckets */ }
  }, []);

  useEffect(() => {
    void loadTelemetry(windowRange, selectedDate);
  }, [windowRange, selectedDate, guardEvents.length, loadTelemetry]);

  useEffect(() => {
    setSelectedBucket(null);
  }, [windowRange, selectedDate]);

  const hasActiveFilter = Boolean(selectedDate || selectedBucket || selectedServer);
  const liveEventCountForFilter = selectedDate || selectedBucket ? 0 : guardEvents.length;

  useEffect(() => {
    if (!hasActiveFilter) {
      setQueriedEvents(null);
      setQueriedTotal(0);
      setLoadingSlice(false);
      return;
    }
    let cancelled = false;
    setLoadingSlice(true);
    api
      .guardEventsQuery({
        start: selectedBucket?.start ?? null,
        end: selectedBucket?.end ?? null,
        date: selectedBucket ? null : selectedDate,
        serverName: selectedServer,
        limit: 300,
      })
      .then((res) => {
        if (cancelled) return;
        setQueriedEvents(res.events ?? []);
        setQueriedTotal(res.total_matched ?? res.count ?? (res.events?.length ?? 0));
      })
      .catch((err) => {
        if (cancelled) return;
        setQueriedEvents([]);
        setQueriedTotal(0);
        setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoadingSlice(false);
      });
    return () => {
      cancelled = true;
    };
  }, [hasActiveFilter, selectedDate, selectedBucket, selectedServer, liveEventCountForFilter]);

  const handleSelectBucket = useCallback(
    (idx: number | null, bucket: GuardTelemetryBucket | null) => {
      if (idx === null || !bucket || !bucket.ts) {
        setSelectedBucket(null);
        return;
      }
      const startMs = Date.parse(bucket.ts);
      if (Number.isNaN(startMs)) {
        setSelectedBucket(null);
        return;
      }
      let endIso = bucket.end_ts;
      if (!endIso) {
        const stepMs =
          selectedDate || windowRange === "24h"
            ? 3600 * 1000
            : windowRange === "7d"
              ? 86400 * 1000
              : 2500;
        endIso = new Date(startMs + stepMs).toISOString();
      }
      setSelectedBucket({
        idx,
        label: bucket.label,
        start: bucket.ts,
        end: endIso,
      });
      setActiveTab("stream");
    },
    [selectedDate, windowRange],
  );

  const handleSelectServer = useCallback((serverName: string | null) => {
    setSelectedServer(serverName);
    if (serverName) setActiveTab("stream");
  }, []);

  const handleClearFilters = useCallback(() => {
    setSelectedBucket(null);
    setSelectedServer(null);
    setSelectedDate(null);
  }, []);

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
    setWrapNotice(null);
    try {
      const res = await api.wrapAllClients(guardStatus?.policy || "enforce");
      await refreshGuard();
      await loadTelemetry(windowRange, selectedDate);
      const wrappedList = res.wrapped_servers ?? [];
      const alreadyList = res.already_wrapped_servers ?? [];
      const skippedRemote = res.skipped_remote_servers ?? [];
      const errs = res.errors ?? [];
      const remoteNote = skippedRemote.length > 0 ? (tr ? ` (${skippedRemote.length} uzak HTTP atlandı)` : ` (${skippedRemote.length} remote HTTP skipped)`) : "";
      const errNote = errs.length > 0 ? ` · ${errs.join("; ")}` : "";
      setWrapNotice({
        ok: errs.length === 0,
        text: wrappedList.length > 0
          ? tr
            ? `${wrappedList.length} sunucu korumaya alındı: ${wrappedList.slice(0, 6).join(", ")}${remoteNote}. Canlı koruma için AI istemcisini yeniden başlatın.${errNote}`
            : `Wrapped ${wrappedList.length} server(s): ${wrappedList.slice(0, 6).join(", ")}${remoteNote}. Restart your AI client to activate live guard.${errNote}`
          : tr
            ? `Korunabilir tüm yerel MCP sunucuları zaten korunuyor${alreadyList.length ? ` (${alreadyList.length})` : ""}${remoteNote}.${errNote}`
            : `All wrappable local MCP servers are already protected${alreadyList.length ? ` (${alreadyList.length})` : ""}${remoteNote}.${errNote}`,
      });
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
      void loadTelemetry(windowRange, selectedDate);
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
      void loadTelemetry(windowRange, selectedDate);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleClearHistory = async () => {
    setError(null);
    try {
      await api.clearGuardEvents(false);
      setGuardEvents([]);
      setTestResult(null);
      setSelectedBucket(null);
      setSelectedServer(null);
      setSelectedDate(null);
      setQueriedEvents(null);
      setQueriedTotal(0);
      void refreshGuard();
      void loadTelemetry(windowRange, null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRevokePin = async (serverName: string) => {
    await api.deletePin(serverName);
    setGuardPins((prev) => prev.filter((p) => p.server_name !== serverName));
  };

  const handleApprovePinHash = async (serverName: string, contractHash: string) => {
    setError(null);
    try {
      await api.approvePinHash(serverName, contractHash);
      await refreshGuard();
      setWrapNotice({
        ok: true,
        text: tr
          ? `'${serverName}' için yeni sözleşme özeti (${contractHash.slice(0, 12)}) onaylandı ve sabitlendi.`
          : `Approved and pinned contract hash (${contractHash.slice(0, 12)}) for '${serverName}'.`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      throw err;
    }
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
      ? "Bazı sarılı sunucular göreli (.\\toollens.EXE) yol kullanıyor. Trafik yakalamak için yolları onarıp AI uygulamasını yeniden başlatın."
      : "Some wrapped servers use relative paths (.\\toollens.EXE). Repair them and restart your AI client to capture live traffic.";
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

  const activeServers = telemetry?.servers ?? telemetry?.active_servers ?? [];
  const allLocalProtected = wrappableTotal > 0 && protectedServers >= wrappableTotal && repairNeededCount === 0;

  const filteredStreamEvents = hasActiveFilter ? (queriedEvents ?? []) : guardEvents;
  const matchedDisplayCount = queriedTotal || filteredStreamEvents.length;

  const filterBannerParts: string[] = [];
  if (selectedDate) {
    filterBannerParts.push(
      tr
        ? `Tarih: ${formatLongGuardDate(selectedDate, true)}`
        : `Date: ${formatLongGuardDate(selectedDate, false)}`,
    );
  }
  if (selectedBucket) {
    filterBannerParts.push(
      tr ? `Dilim: ${selectedBucket.label}` : `Slice: ${selectedBucket.label}`,
    );
  }
  if (selectedServer) {
    filterBannerParts.push(
      tr ? `Sunucu: ${selectedServer}` : `Server: ${selectedServer}`,
    );
  }
  const filterBannerTitle = `${filterBannerParts.join(" · ")} · ${
    loadingSlice ? "…" : String(matchedDisplayCount)
  } ${tr ? "olay" : "events"}`;

  const tabs: Array<{ id: GuardTab; label: string; count?: number }> = [
    {
      id: "stream",
      label: t("guard.tab.stream"),
      count: hasActiveFilter ? matchedDisplayCount : filteredStreamEvents.length,
    },
    { id: "clients", label: t("guard.tab.clients"), count: guardClients.length },
    { id: "pins", label: t("guard.tab.pins"), count: guardPins.length },
    { id: "toxic", label: t("guard.tab.toxic"), count: trifecta.length + shadowing.length },
    { id: "mcp_server", label: "AI MCP" },
  ];

  if (!guardLoaded && !guardStatus) {
    return (
      <div className="space-y-5 min-w-0 max-w-full" aria-busy="true" data-testid="guard-loading-skeleton">
        <PageHeader title={t("guard.title")} subtitle={t("guard.subtitle")} />
        <Card padding={4} className="animate-pulse space-y-3">
          <div className="h-5 w-48 rounded-md" style={{ background: "var(--border)" }} />
          <div className="h-4 w-3/4 rounded-md" style={{ background: "var(--border)" }} />
          <div className="flex gap-2 pt-1">
            <div className="h-6 w-24 rounded-full" style={{ background: "var(--border)" }} />
            <div className="h-6 w-28 rounded-full" style={{ background: "var(--border)" }} />
          </div>
        </Card>
        <Card padding={4} className="animate-pulse space-y-3">
          <div className="h-4 w-40 rounded-md" style={{ background: "var(--border)" }} />
          <div className="h-40 w-full rounded-xl" style={{ background: "var(--border)" }} />
        </Card>
        <Card padding={4} className="animate-pulse space-y-3">
          <div className="h-10 w-full rounded-lg" style={{ background: "var(--border)" }} />
          <div className="h-10 w-full rounded-lg" style={{ background: "var(--border)" }} />
          <div className="h-10 w-full rounded-lg" style={{ background: "var(--border)" }} />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 min-w-0 max-w-full">
      <PageHeader
        title={t("guard.title")}
        subtitle={t("guard.subtitle")}
        action={
          <div className="flex flex-wrap items-center gap-2 max-w-full">
            <div className="flex items-center gap-1.5 max-w-full">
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
            <Button
              variant="primary"
              size="sm"
              isLoading={testing}
              icon={<Play className="w-3.5 h-3.5" />}
              label={testing ? t("guard.testing") : t("guard.liveTest")}
              onClick={() => void handleLiveTest()}
              data-testid="guard-live-test-btn"
            />
          </div>
        }
      />

      <Card padding={4} className="min-w-0" data-testid="guard-honest-hero">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 min-w-0">
          <div className="min-w-0 space-y-2 md:flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusDot tone={heroTone} />
              <StatusPill tone={heroTone} label={heroTitle} />
              <StatusPill tone="neutral" label={t(`guard.policy.${activePolicy}`)} />
              {(guardStatus?.trifecta_alerts ?? 0) > 0 && (
                <StatusPill
                  tone="critical"
                  label={`${tr ? "Canlı Trifecta" : "Live Trifecta"} · ${guardStatus?.trifecta_alerts}`}
                />
              )}
            </div>
            <Text type="supporting" color="secondary" as="p" className="m-0">
              {heroHint}
            </Text>
            {activeServers.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {activeServers.slice(0, 8).map((srv) => (
                  <Code key={srv.server_name} color="secondary" className="text-[11px] px-1.5 py-0.5 rounded-[var(--r-sm)] border border-[var(--border)]">
                    {srv.server_name} · {srv.allowed}/{srv.blocked}
                  </Code>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 md:shrink-0 max-w-full">
            {allLocalProtected ? (
              <StatusPill
                tone="safe"
                label={
                  tr
                    ? `Tüm Yerel MCP'ler Korunuyor (${protectedServers}/${wrappableTotal})`
                    : `All Local MCPs Protected (${protectedServers}/${wrappableTotal})`
                }
              />
            ) : (
              sseConnected && (repairNeededCount > 0 || (protectedServers < wrappableTotal && totalServers > 0) || (protectedServers === 0 && totalServers > 0)) && (
                <Button
                  variant="primary"
                  size="sm"
                  isLoading={wrappingAll}
                  icon={<ShieldCheck className="w-3.5 h-3.5" />}
                  label={repairNeededCount > 0 ? (tr ? "Proxy Yollarını Onar" : "Repair Proxy Paths") : t("overview.wrapAll")}
                  onClick={() => void handleWrapAllQuick()}
                  data-testid="guard-hero-wrap-all-btn"
                />
              )
            )}

            <div className="flex flex-wrap items-center gap-2 tabular-num">
              <div
                className="px-3 py-2 rounded-[var(--r-md)] border border-[var(--border)]"
                style={{ background: "var(--surface)" }}
              >
                <Text type="supporting" color="secondary" size="xsm" display="block">
                  {tr ? "Gerçek Trafik" : "Real Traffic"}
                </Text>
                <div className="text-[14px] font-semibold mt-0.5 flex items-center gap-2">
                  <span style={{ color: "var(--safe)" }}><CountUp to={realAllowed} /> {tr ? "izin" : "allow"}</span>
                  <span style={{ color: "var(--border-strong)" }}>·</span>
                  <span style={{ color: realBlocked > 0 ? "var(--critical)" : "var(--muted)" }}>
                    <CountUp to={realBlocked} /> {tr ? "engel" : "block"}
                  </span>
                </div>
              </div>

              <div
                className="px-3 py-2 rounded-[var(--r-md)] border border-[var(--border)]"
                style={{ background: "var(--surface)" }}
              >
                <Text type="supporting" color="secondary" size="xsm" display="block">
                  {tr ? "Simülasyon" : "Simulation"}
                </Text>
                <div className="text-[14px] font-semibold mt-0.5" style={{ color: "var(--caution)" }}>
                  <CountUp to={syntheticTotal} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </Card>

      <GuardTelemetryChart
        windowRange={selectedDate ? "day" : windowRange}
        onWindowChange={setWindowRange}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        calendarDays={telemetry?.calendar_days ?? {}}
        availableDates={telemetry?.available_dates ?? []}
        buckets={telemetry?.buckets ?? []}
        realTotal={realTotal}
        realAllowed={realAllowed}
        realBlocked={realBlocked}
        protectedCount={protectedServers}
        totalServerCount={wrappableTotal || totalServers}
        servers={activeServers}
        selectedBucketIdx={selectedBucket?.idx ?? null}
        onSelectBucket={handleSelectBucket}
        selectedServer={selectedServer}
        onSelectServer={handleSelectServer}
      />

      {wrapNotice && (
        <Banner
          status={wrapNotice.ok ? "success" : "warning"}
          collapsible={false}
          isDismissable
          onDismiss={() => setWrapNotice(null)}
          dismissLabel={tr ? "Kapat" : "Dismiss"}
          title={wrapNotice.text}
        />
      )}

      {error && (
        <Banner
          status="error"
          collapsible={false}
          isDismissable
          onDismiss={() => setError(null)}
          dismissLabel={tr ? "Kapat" : "Dismiss"}
          title={error}
        />
      )}

      <HitlApprovalBanner approvals={pendingHitl} onDecide={handleHitlDecision} />

      <div className="min-w-0 max-w-full">
        <TabList
          value={activeTab}
          onChange={(val) => setActiveTab(val as GuardTab)}
          hasDivider
          edge="bleed"
          size="sm"
        >
          {tabs.map((tab) => (
            <Tab
              key={tab.id}
              value={tab.id}
              label={tab.label}
              endContent={typeof tab.count === "number" ? <Badge variant="neutral" label={String(tab.count)} /> : undefined}
              data-testid={`guard-tab-${tab.id}`}
            />
          ))}
        </TabList>
      </div>

      {hasActiveFilter && (
        <Banner
          status="info"
          collapsible={false}
          isDismissable
          onDismiss={handleClearFilters}
          dismissLabel={tr ? "Filtreyi temizle" : "Clear filter"}
          title={filterBannerTitle}
        />
      )}

      <GuardPanels
        activeTab={activeTab}
        clients={guardClients}
        pins={guardPins}
        events={filteredStreamEvents}
        testResult={testResult}
        onClearSynthetic={handleClearSynthetic}
        onClearHistory={handleClearHistory}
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
        onApprovePinHash={handleApprovePinHash}
      />
    </div>
  );
}
