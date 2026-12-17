import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, Play, Shield, ShieldAlert } from "lucide-react";
import { api, getIpcToken } from "../lib/api";
import { useApp } from "../lib/theme";
import type {
  GuardStatus,
  LiveTestResponse,
  LocalClientInfo,
  PinEntry,
  ProxyEvent,
  ProxyPolicy,
} from "../lib/types";
import { GuardPanels } from "../components/guard/GuardPanels";

const POLICIES: ProxyPolicy[] = ["enforce", "audit", "strict"];

export function GuardPage() {
  const { t } = useApp();
  const [status, setStatus] = useState<GuardStatus | null>(null);
  const [clients, setClients] = useState<LocalClientInfo[]>([]);
  const [pins, setPins] = useState<PinEntry[]>([]);
  const [events, setEvents] = useState<ProxyEvent[]>([]);
  const [trifecta, setTrifecta] = useState<Array<Record<string, unknown>>>([]);
  const [shadowing, setShadowing] = useState<Array<Record<string, unknown>>>([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<LiveTestResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [stRes, clRes, pinRes, localRes] = await Promise.allSettled([
      api.guardStatus(),
      api.guardClients(),
      api.guardPins(),
      api.localClients(),
    ]);
    if (stRes.status === "fulfilled") {
      setStatus(stRes.value);
      if (stRes.value.recent_events && stRes.value.recent_events.length > 0) {
        setEvents((prev) => (prev.length > 0 ? prev : stRes.value.recent_events!));
      }
    }
    if (clRes.status === "fulfilled") {
      setClients(clRes.value.clients);
    }
    if (pinRes.status === "fulfilled") {
      setPins(pinRes.value);
    }
    if (localRes.status === "fulfilled") {
      setTrifecta(localRes.value.trifecta as unknown as Array<Record<string, unknown>>);
      setShadowing(localRes.value.shadowing as unknown as Array<Record<string, unknown>>);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Live SSE Event Stream (/api/guard/events/stream — emits named `proxy_event` events!)
  useEffect(() => {
    const token = getIpcToken();
    const url = token
      ? `/api/guard/events/stream?token=${encodeURIComponent(token)}`
      : "/api/guard/events/stream";
    let es: EventSource | null = null;
    const handleEventData = (rawData: string) => {
      try {
        const parsed = JSON.parse(rawData) as ProxyEvent;
        if (parsed && parsed.event_id) {
          setEvents((prev) => {
            if (prev.some((e) => e.event_id === parsed.event_id)) return prev;
            return [parsed, ...prev].slice(0, 60);
          });
        }
      } catch {
        // ignore keepalive
      }
    };
    try {
      es = new EventSource(url);
      es.onopen = () => setSseConnected(true);
      es.onerror = () => setSseConnected(false);
      es.onmessage = (msg) => handleEventData(msg.data);
      es.addEventListener("proxy_event", (ev) => {
        handleEventData((ev as MessageEvent).data);
      });
    } catch {
      setSseConnected(false);
    }
    return () => {
      es?.close();
    };
  }, []);

  const handlePolicyChange = async (policy: ProxyPolicy) => {
    setError(null);
    try {
      const updated = await api.setGuardPolicy(policy);
      setStatus((prev) => ({ ...(prev ?? { policy }), ...updated, policy }));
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
      if (res.events && res.events.length > 0) {
        setEvents((prev) => {
          const seen = new Set(prev.map((e) => e.event_id));
          const fresh = res.events!.filter((e) => !seen.has(e.event_id));
          return [...fresh, ...prev].slice(0, 60);
        });
      }
      void loadAll();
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
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRestore = async (clientId: string) => {
    setError(null);
    try {
      await api.guardClientRestore(clientId);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRevokePin = async (serverName: string) => {
    await api.deletePin(serverName);
    setPins((prev) => prev.filter((p) => p.server_name !== serverName));
  };

  const activePolicy = status?.policy || "enforce";

  return (
    <div className="space-y-5">
      {/* Header + Policy Selector + Live Attack Test */}
      <section className="glass-card p-5 sm:p-6 bento-enter" style={{ ["--stagger" as string]: 0 }}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5" style={{ color: "var(--accent)" }} />
              <h1 className="text-xl sm:text-2xl m-0" style={{ fontWeight: 600 }}>
                {t("guard.title")}
              </h1>
            </div>
            <p className="text-xs sm:text-sm m-0 mt-1" style={{ color: "var(--ink-muted)" }}>
              {t("guard.subtitle")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="tabs-track" role="radiogroup" aria-label={t("guard.policy")}>
              {POLICIES.map((p) => {
                const active = activePolicy === p;
                return (
                  <button
                    key={p}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => void handlePolicyChange(p)}
                    className="px-3.5 py-1.5 rounded-full text-xs border-0 cursor-pointer"
                    style={{
                      background: active ? "var(--tabs-pill)" : "transparent",
                      color: active ? "var(--ink-strong)" : "var(--ink-muted)",
                      boxShadow: active ? "var(--tabs-pill-shadow)" : "none",
                      fontWeight: active ? 600 : 500,
                    }}
                  >
                    {t(`guard.policy.${p}`)}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => void handleLiveTest()}
              disabled={testing}
              className="btn-primary !h-9"
            >
              {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {testing ? t("guard.testing") : t("guard.liveTest")}
            </button>
          </div>
        </div>

        {/* Counters Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
          {[
            {
              label: t("scan.protected"),
              value: clients.reduce((sum, c) => sum + (c.wrapped_count ?? 0), 0),
            },
            { label: "TOFU Pins", value: status?.pins_count ?? pins.length },
            {
              label: "Blocked",
              value:
                status?.blocked_count ??
                events.filter((e) => e.action === "block" || e.action === "blocked").length,
            },
            { label: "SSE Events", value: Math.max(status?.events_count ?? 0, events.length) },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-[14px] px-3.5 py-2.5"
              style={{
                background: "var(--bg-subtle)",
                boxShadow: "inset 0 0 0 1px var(--glass-border)",
              }}
            >
              <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                {stat.label}
              </div>
              <div className="mono-num text-xl mt-0.5" style={{ fontWeight: 600, color: "var(--ink-strong)" }}>
                {stat.value}
              </div>
            </div>
          ))}
        </div>

        {testResult && (
          <div
            className="mt-4 rounded-[14px] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{
              background: testResult.passed ? "var(--safe-bg)" : "var(--critical-bg)",
              color: testResult.passed ? "var(--safe)" : "var(--critical)",
            }}
          >
            <div className="flex items-center gap-2">
              {testResult.passed ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0" />
              )}
              <span style={{ fontWeight: 600 }}>
                {testResult.passed ? "Live Proxy Attack Test Passed" : "Live Proxy Attack Test Failed"}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 mono-num">
              <span>Rug-Pull: {testResult.rug_pull_code ?? "—"}</span>
              <span>Injection: {testResult.injection_code ?? "—"}</span>
              <span>DLP: {testResult.dlp_code ?? "—"}</span>
            </div>
          </div>
        )}

        {error && (
          <div
            className="mt-3 rounded-[14px] p-3 text-xs"
            style={{ background: "var(--critical-bg)", color: "var(--critical)" }}
          >
            {error}
          </div>
        )}
      </section>

      <GuardPanels
        clients={clients}
        pins={pins}
        events={events}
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
