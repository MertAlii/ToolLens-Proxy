import { useMemo, useState } from "react";
import { Pin, ShieldAlert, ShieldCheck, Trash2 } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { LiveTestResponse, ProxyEvent } from "../../lib/types";
import { SpotlightCard } from "../reactbits/SpotlightCard";
import { AnimatedList } from "../reactbits/AnimatedList";
import { MacSegmented } from "../ui/MacSegmented";
import { MacSquircleIcon, StatusPill } from "../ui/Primitives";

function isBlockedEvent(ev: ProxyEvent): boolean {
  const a = (ev.action || "").toLowerCase();
  return a === "block" || a === "blocked" || a === "deny";
}

function isSyntheticEvent(ev: ProxyEvent): boolean {
  return Boolean(ev.metadata?.synthetic) || ev.server_name === "live-test-server";
}

function humanizeReason(reason: string | undefined, tr: boolean): { text: string; code?: string } {
  if (!reason) return { text: tr ? "Normal araç çağrısı" : "Routine tool call" };
  if (/MCP06-SAMPLING-ABUSE/i.test(reason)) {
    return { text: tr ? "Sunucu kaynaklı gizli sampling istemi engellendi" : "Server-initiated sampling abuse blocked", code: "MCP06-SAMPLING-ABUSE" };
  }
  if (/MCP01-ELICITATION-PHISHING/i.test(reason)) {
    return { text: tr ? "Elicitation üzerinden parola/anahtar oltalama engellendi" : "Credential phishing via elicitation blocked", code: "MCP01-ELICITATION-PHISHING" };
  }
  if (/MCP02-POLICY-DENY/i.test(reason)) {
    return { text: tr ? "Bildirimsel politika kuralı tarafından engellendi" : "Blocked by declarative policy rule", code: "MCP02-POLICY-DENY" };
  }
  if (/MCP10-LIVE-TRIFECTA/i.test(reason)) {
    return { text: tr ? "Çapraz sunucu canlı Lethal Trifecta zinciri engellendi" : "Cross-server live Lethal Trifecta chain blocked", code: "MCP10-LIVE-TRIFECTA" };
  }
  if (/MCP03-UNICODE-STEGO/i.test(reason)) {
    return { text: tr ? "Görünmez Unicode talimatı engellendi" : "Invisible Unicode instruction blocked", code: "MCP03-UNICODE-STEGO" };
  }
  if (/MCP03-HIDDEN-INSTRUCTION/i.test(reason)) {
    return { text: tr ? "Gizli talimat enjeksiyonu engellendi" : "Hidden instruction injection blocked", code: "MCP03-HIDDEN-INSTRUCTION" };
  }
  if (/rug-?pull|contract drift/i.test(reason)) {
    return { text: tr ? "Araç sözleşmesi izinsiz değişti" : "Tool contract changed unexpectedly", code: "MCP03-RUG-PULL" };
  }
  if (/TOFU-pinned/i.test(reason)) {
    return { text: tr ? "İlk sözleşme kaydedildi" : "Initial contract pinned", code: reason.match(/[a-f0-9]{8,}/i)?.[0] };
  }
  if (/DLP/i.test(reason)) {
    return { text: tr ? "Hassas veri sızıntısı engellendi" : "Sensitive data leakage blocked", code: "MCP10-DLP" };
  }
  return { text: reason };
}

export function GuardEventFeed({
  events,
  testResult,
  onClearSynthetic,
}: {
  events: ProxyEvent[];
  testResult?: LiveTestResponse | null;
  onClearSynthetic?: () => void;
}) {
  const { resolvedLang, openAiWithContext, t } = useApp();
  const [filter, setFilter] = useState<"all" | "blocked" | "allowed">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const tr = resolvedLang === "tr";
  const hasSynthetic = useMemo(() => events.some(isSyntheticEvent) || Boolean(testResult), [events, testResult]);

  const filtered = useMemo(() => {
    if (filter === "all") return events;
    if (filter === "blocked") return events.filter(isBlockedEvent);
    return events.filter((e) => !isBlockedEvent(e));
  }, [events, filter]);

  const handleSelectRow = (ev: ProxyEvent) => {
    setSelectedId(ev.event_id);
    openAiWithContext(
      {
        page: "guard-event",
        title: `${ev.server_name || "proxy"} · ${ev.method}`,
        summary: `${ev.action} — ${ev.reason || ""}`,
        data: ev,
      },
      tr
        ? `Bu canlı proxy olayını (${ev.method}, ${ev.action}, ${ev.reason || ""}) analiz et ve nedenini açıkla.`
        : `Analyze this live proxy event (${ev.method}, ${ev.action}, ${ev.reason || ""}) and explain what happened.`,
    );
  };

  return (
    <SpotlightCard className="p-4 space-y-3" style={{ borderRadius: 16 }} data-testid="guard-event-feed">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <MacSegmented
          value={filter}
          onChange={setFilter}
          ariaLabel={t("guard.eventsTitle")}
          options={[
            { value: "all", label: t("guard.filter.all") },
            { value: "blocked", label: t("guard.filter.blocked") },
            { value: "allowed", label: t("guard.filter.allowed") },
          ]}
        />
        <div className="flex items-center gap-2.5">
          {hasSynthetic && onClearSynthetic && (
            <button
              type="button"
              onClick={onClearSynthetic}
              className="btn-secondary !h-7 !px-2.5 text-[11.5px]"
              data-testid="guard-clear-synthetic-btn"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t("guard.clearSynthetic")}</span>
            </button>
          )}
          <span className="tabular-num" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
            {filtered.length} {t("guard.eventsTitle").toLowerCase()}
          </span>
        </div>
      </div>

      {testResult && (
        <div
          className="px-3.5 py-2.5 flex items-center justify-between gap-3"
          style={{
            background: testResult.passed ? "var(--safe-bg)" : "var(--critical-bg)",
            borderRadius: "var(--r-md)",
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <StatusPill
              tone={testResult.passed ? "safe" : "critical"}
              label={testResult.passed ? (tr ? "Test geçti" : "Test passed") : (tr ? "Test başarısız" : "Test failed")}
            />
            <span className="truncate" style={{ fontSize: "var(--text-body)", color: "var(--fg)", fontWeight: 500 }}>
              {testResult.passed ? t("guard.testPassed") : (testResult.details || t("guard.testFailed"))}
            </span>
          </div>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-caption)", color: "var(--muted)" }}>
            -32099 / -32098
          </span>
        </div>
      )}

      {filtered.length === 0 && !testResult ? (
        <p className="m-0 py-8 text-center" style={{ fontSize: "var(--text-body)", color: "var(--muted)" }}>
          {t("guard.eventsWaiting")}
        </p>
      ) : (
        <AnimatedList className="divide-y divide-[var(--border)]">
          {filtered.map((ev) => {
            const blocked = isBlockedEvent(ev);
            const pinned = (ev.action || "").toLowerCase().includes("pin");
            const selected = selectedId === ev.event_id;
            const { text, code } = humanizeReason(ev.reason, tr);
            return (
              <div
                key={ev.event_id}
                role="button"
                tabIndex={0}
                onClick={() => handleSelectRow(ev)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleSelectRow(ev);
                  }
                }}
                className="row row-interactive cursor-pointer flex-wrap sm:flex-nowrap !border-b-0"
                style={{
                  borderRadius: "var(--r-md)",
                  background: selected ? "var(--subtle)" : undefined,
                }}
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <MacSquircleIcon
                    icon={blocked ? ShieldAlert : pinned ? Pin : ShieldCheck}
                    tone={blocked ? "crimson" : pinned ? "blue" : "emerald"}
                    size={26}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
                        {ev.server_name || "proxy"}
                      </span>
                      {isSyntheticEvent(ev) ? (
                        <StatusPill tone="caution" label={tr ? "Simülasyon Testi" : "Simulation Test"} />
                      ) : (
                        <StatusPill tone="accent" label={tr ? "Gerçek Trafik" : "Real Traffic"} />
                      )}
                      <span style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                        {ev.method}{ev.tool_name ? ` · ${ev.tool_name}` : ""}
                      </span>
                    </div>
                    <div className="truncate" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                      {text}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {code && <StatusPill tone={blocked ? "critical" : "neutral"} label={code} />}
                  <span className="tabular-num" style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-caption)", color: "var(--muted)" }}>
                    {new Date(ev.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              </div>
            );
          })}
        </AnimatedList>
      )}
    </SpotlightCard>
  );
}
