import { useMemo, useState } from "react";
import { useApp } from "../../lib/theme";
import type { LiveTestResponse, ProxyEvent } from "../../lib/types";
import { Segmented, StatusDot } from "../ui/Primitives";

function isBlockedEvent(ev: ProxyEvent): boolean {
  const a = (ev.action || "").toLowerCase();
  return a === "block" || a === "blocked" || a === "deny";
}

function humanizeReason(reason: string | undefined, tr: boolean): { text: string; code?: string } {
  if (!reason) return { text: tr ? "Normal araç çağrısı" : "Routine tool call" };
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
}: {
  events: ProxyEvent[];
  testResult?: LiveTestResponse | null;
}) {
  const { resolvedLang, openAiWithContext, t } = useApp();
  const [filter, setFilter] = useState<"all" | "blocked" | "allowed">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const tr = resolvedLang === "tr";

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
    <div className="space-y-3" data-testid="guard-event-feed">
      <div className="flex items-center justify-between gap-2">
        <Segmented
          value={filter}
          onChange={setFilter}
          ariaLabel={t("guard.eventsTitle")}
          options={[
            { value: "all", label: t("guard.filter.all") },
            { value: "blocked", label: t("guard.filter.blocked") },
            { value: "allowed", label: t("guard.filter.allowed") },
          ]}
        />
        <span className="tabular-num" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
          {filtered.length} {t("guard.eventsTitle").toLowerCase()}
        </span>
      </div>

      {filtered.length === 0 && !testResult ? (
        <p className="m-0 py-8 text-center" style={{ fontSize: "var(--text-body)", color: "var(--muted)" }}>
          {t("guard.eventsWaiting")}
        </p>
      ) : (
        <div className="overflow-x-auto" style={{ borderBottom: "1px solid var(--border)" }}>
          <table className="w-full border-collapse text-left" style={{ fontSize: "var(--text-body)" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border)", color: "var(--muted)", fontSize: "var(--text-meta)" }}>
                <th className="py-2 pr-3 font-medium whitespace-nowrap">{t("guard.time")}</th>
                <th className="py-2 pr-3 font-medium whitespace-nowrap">{t("guard.verdict")}</th>
                <th className="py-2 pr-3 font-medium whitespace-nowrap">{t("guard.server")}</th>
                <th className="py-2 pr-3 font-medium whitespace-nowrap">{t("guard.method")}</th>
                <th className="py-2 font-medium">{t("guard.reason")}</th>
              </tr>
            </thead>
            <tbody>
              {testResult && (
                <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--subtle)" }}>
                  <td className="py-2 pr-3 tabular-num whitespace-nowrap" style={{ color: "var(--muted)", fontSize: "var(--text-meta)" }}>
                    {new Date().toLocaleTimeString()}
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap">
                    <StatusDot
                      tone={testResult.passed ? "safe" : "critical"}
                      label={testResult.passed ? (tr ? "Test geçti" : "Test passed") : (tr ? "Test başarısız" : "Test failed")}
                    />
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap" style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)" }}>
                    live-test-server
                  </td>
                  <td className="py-2 pr-3 whitespace-nowrap" style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                    suite
                  </td>
                  <td className="py-2" style={{ color: "var(--fg)" }}>
                    {testResult.passed ? t("guard.testPassed") : (testResult.details || t("guard.testFailed"))}
                  </td>
                </tr>
              )}
              {filtered.map((ev) => {
                const blocked = isBlockedEvent(ev);
                const pinned = (ev.action || "").toLowerCase().includes("pin");
                const selected = selectedId === ev.event_id;
                const { text, code } = humanizeReason(ev.reason, tr);
                return (
                  <tr
                    key={ev.event_id}
                    onClick={() => handleSelectRow(ev)}
                    className="row-interactive cursor-pointer"
                    style={{
                      height: 36,
                      borderBottom: "1px solid var(--border)",
                      background: selected ? "var(--subtle)" : undefined,
                    }}
                  >
                    <td className="py-2 pr-3 tabular-num whitespace-nowrap" style={{ color: "var(--muted)", fontSize: "var(--text-meta)" }}>
                      {new Date(ev.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">
                      <StatusDot
                        tone={blocked ? "critical" : pinned ? "accent" : "safe"}
                        label={blocked ? t("guard.filter.blocked") : pinned ? t("guard.pinned") : t("guard.filter.allowed")}
                      />
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap" style={{ fontWeight: 500, color: "var(--fg)" }}>
                      {ev.server_name || "proxy"}
                    </td>
                    <td
                      className="py-2 pr-3 whitespace-nowrap"
                      style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)", color: "var(--muted)" }}
                    >
                      {ev.method}
                      {ev.tool_name ? ` · ${ev.tool_name}` : ""}
                    </td>
                    <td className="py-2 min-w-[200px]">
                      <span style={{ color: "var(--fg)" }}>{text}</span>
                      {code && (
                        <span
                          className="ml-2"
                          style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-caption)", color: "var(--muted)" }}
                        >
                          {code}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
