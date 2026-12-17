import { useMemo, useState } from "react";
import { Activity, Bot, ChevronDown } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { ProxyEvent } from "../../lib/types";

function isBlockedEvent(ev: ProxyEvent): boolean {
  const a = (ev.action || "").toLowerCase();
  return a === "block" || a === "blocked" || a === "deny";
}

export function GuardEventFeed({
  events,
  sseConnected,
}: {
  events: ProxyEvent[];
  sseConnected: boolean;
}) {
  const { resolvedLang, openAiWithContext, t } = useApp();
  const [streamFilter, setStreamFilter] = useState<"all" | "blocked" | "allowed">("all");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const filteredEvents = useMemo(() => {
    if (streamFilter === "all") return events;
    if (streamFilter === "blocked") return events.filter(isBlockedEvent);
    return events.filter((e) => !isBlockedEvent(e));
  }, [events, streamFilter]);

  const askAiAboutEvent = (ev: ProxyEvent) => {
    openAiWithContext(
      {
        page: "guard-event",
        title: `${ev.server_name || "proxy"} · ${ev.method}`,
        summary: `${ev.action} — ${ev.reason || ""}`,
        data: ev,
      },
      resolvedLang === "tr"
        ? `Bu canlı proxy olayını (${ev.method}, ${ev.action}, ${ev.reason || ""}) analiz et ve neden engellendiğini açıkla.`
        : `Analyze this live proxy event (${ev.method}, ${ev.action}, ${ev.reason || ""}) and explain the threat.`,
    );
  };

  return (
    <section className="glass-card p-5 bento-enter" style={{ ["--stagger" as string]: 1 }}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4" style={{ color: "var(--system-blue)" }} />
          <h2 className="text-[15px] m-0" style={{ fontWeight: 600 }}>
            {t("guard.eventsTitle")}
          </h2>
          <span
            className="glass-pill text-[11px]"
            style={{
              background: sseConnected ? "var(--safe-bg)" : "var(--caution-bg)",
              color: sseConnected ? "var(--safe)" : "var(--caution)",
            }}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${sseConnected ? "status-dot-live" : ""}`}
              style={{ background: sseConnected ? "var(--system-green)" : "var(--system-orange)" }}
            />
            {sseConnected ? t("guard.connected") : t("guard.reconnecting")}
          </span>
        </div>

        <div className="tabs-track" role="tablist">
          {(["all", "blocked", "allowed"] as const).map((f) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={streamFilter === f}
              onClick={() => setStreamFilter(f)}
              className={`seg-btn !py-1 !px-2.5 !text-xs ${streamFilter === f ? "is-active" : ""}`}
            >
              {t(`guard.filter.${f}`)}
            </button>
          ))}
        </div>
      </div>

      {filteredEvents.length === 0 ? (
        <p className="text-xs m-0 py-8 text-center" style={{ color: "var(--ink-muted)" }}>
          {t("guard.eventsWaiting")}
        </p>
      ) : (
        <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
          {filteredEvents.map((ev) => {
            const blocked = isBlockedEvent(ev);
            const isOpen = Boolean(expanded[ev.event_id]);
            return (
              <div
                key={ev.event_id}
                className="rounded-[12px] p-3 text-xs space-y-1.5"
                style={{
                  background: "var(--bg-subtle)",
                  boxShadow: blocked
                    ? "inset 0 0 0 1px rgba(255, 66, 69, 0.25)"
                    : "inset 0 0 0 1px var(--hairline)",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="glass-pill mono-num uppercase text-[10.5px]"
                      style={{
                        background: blocked ? "var(--critical-bg)" : "var(--safe-bg)",
                        color: blocked ? "var(--critical)" : "var(--safe)",
                      }}
                    >
                      {ev.action}
                    </span>
                    <span className="mono-num truncate" style={{ fontWeight: 600 }}>
                      {ev.server_name || "proxy"} · {ev.method}
                      {ev.tool_name ? ` (${ev.tool_name})` : ""}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="mono-num text-[10.5px]" style={{ color: "var(--ink-quiet)" }}>
                      {new Date(ev.timestamp).toLocaleTimeString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => askAiAboutEvent(ev)}
                      className="btn-secondary !h-6 !px-2 !text-[11px]"
                    >
                      <Bot className="w-3 h-3" />
                      {t("report.askAi")}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setExpanded((prev) => ({ ...prev, [ev.event_id]: !prev[ev.event_id] }))
                      }
                      className="btn-secondary !h-6 !w-6 !p-0"
                      aria-label="Expand JSON-RPC evidence"
                    >
                      <ChevronDown
                        className="w-3.5 h-3.5"
                        style={{
                          transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
                          transition: "transform 160ms var(--ease-enter)",
                        }}
                      />
                    </button>
                  </div>
                </div>

                {ev.reason && (
                  <div className="text-[11.5px] break-words" style={{ color: "var(--ink-secondary)" }}>
                    {ev.reason}
                  </div>
                )}

                <div className={`t-acc-panel ${isOpen ? "is-open" : ""}`}>
                  <div className="t-acc-panel-inner">
                    <pre
                      className="mt-2 mb-0 p-2.5 rounded-[10px] mono-num text-[11px] overflow-x-auto"
                      style={{ background: "var(--code-bg)", color: "var(--ink-primary)" }}
                    >
                      {JSON.stringify(
                        {
                          event_id: ev.event_id,
                          policy: ev.policy,
                          risk_score: ev.risk_score,
                          contract_hash: ev.contract_hash,
                          findings: ev.findings ?? [],
                          metadata: ev.metadata ?? {},
                        },
                        null,
                        2,
                      )}
                    </pre>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
