import { useMemo, useState } from "react";
import { Activity, Pin, ShieldAlert, ShieldCheck, Trash2 } from "lucide-react";
import { Banner, Button, Card, Code, EmptyState, Text } from "@astryxdesign/core";
import { useApp } from "../../lib/theme";
import type { LiveTestResponse, ProxyEvent } from "../../lib/types";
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
  onClearHistory,
  onApprovePinHash,
}: {
  events: ProxyEvent[];
  testResult?: LiveTestResponse | null;
  onClearSynthetic?: () => void;
  onClearHistory?: () => void;
  onApprovePinHash?: (serverName: string, contractHash: string) => Promise<void>;
}) {
  const { resolvedLang, openAiWithContext, t } = useApp();
  const [filter, setFilter] = useState<"all" | "blocked" | "allowed">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [approvedIds, setApprovedIds] = useState<Set<string>>(() => new Set());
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
    <Card padding={4} className="min-w-0" data-testid="guard-event-feed">
      <div className="space-y-3 min-w-0">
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
          <div className="flex flex-wrap items-center gap-2.5">
            {hasSynthetic && onClearSynthetic && (
              <Button
                size="sm"
                variant="secondary"
                icon={<Trash2 className="w-3.5 h-3.5" />}
                label={t("guard.clearSynthetic")}
                onClick={onClearSynthetic}
                data-testid="guard-clear-synthetic-btn"
              />
            )}
            {events.length > 0 && onClearHistory && (
              <Button
                size="sm"
                variant="secondary"
                icon={<Trash2 className="w-3.5 h-3.5" />}
                label={t("guard.clearHistory")}
                onClick={onClearHistory}
                data-testid="guard-clear-history-btn"
              />
            )}
            <Text type="supporting" color="secondary" hasTabularNumbers>
              {filtered.length} {t("guard.eventsTitle").toLowerCase()}
            </Text>
          </div>
        </div>

        {testResult && (
          <Banner
            status={testResult.passed ? "success" : "error"}
            collapsible={false}
            title={testResult.passed ? (tr ? "Simülasyon testi geçti" : "Simulation test passed") : (tr ? "Simülasyon testi başarısız" : "Simulation test failed")}
            description={testResult.passed ? t("guard.testPassed") : (testResult.details || t("guard.testFailed"))}
            endContent={<Code color="secondary">-32099 / -32098</Code>}
          />
        )}

        {filtered.length === 0 && !testResult ? (
          <EmptyState
            isCompact
            icon={<Activity className="w-5 h-5" />}
            title={t("guard.eventsWaiting")}
            description={
              tr
                ? "Sarılı bir AI istemcisinden gelen canlı JSON-RPC çağrıları veya simülasyon testi olayları burada görünür."
                : "Live JSON-RPC calls from wrapped AI clients or simulation test events appear here."
            }
          />
        ) : (
          <AnimatedList className="divide-y divide-[var(--border)]">
            {filtered.map((ev) => {
              const blocked = isBlockedEvent(ev);
              const pinned = (ev.action || "").toLowerCase().includes("pin");
              const synthetic = isSyntheticEvent(ev);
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
                  className="row row-interactive cursor-pointer flex-wrap sm:flex-nowrap !border-b-0 min-w-0"
                  style={{
                    borderRadius: "var(--r-md)",
                    background: selected ? "var(--color-accent-muted)" : undefined,
                  }}
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                    <MacSquircleIcon
                      icon={blocked ? ShieldAlert : pinned ? Pin : ShieldCheck}
                      tone={blocked ? "crimson" : pinned ? "blue" : "emerald"}
                      size={26}
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <Text type="label" color="primary" weight="medium" className="truncate">
                          {ev.server_name || "proxy"}
                        </Text>
                        {synthetic ? (
                          <StatusPill tone="caution" label={tr ? "Simülasyon" : "Simulation"} />
                        ) : (
                          <StatusPill tone={blocked ? "critical" : pinned ? "accent" : "safe"} label={blocked ? (tr ? "Engellendi" : "Blocked") : pinned ? "TOFU Pin" : (tr ? "İzin Verildi" : "Allowed")} />
                        )}
                        <Code color="secondary" className="text-[11.5px] truncate max-w-full">
                          {ev.method}{ev.tool_name ? ` · ${ev.tool_name}` : ""}
                        </Code>
                      </div>
                      <Text type="supporting" color="secondary" as="p" maxLines={1} className="m-0">
                        {text}
                      </Text>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 pl-9 sm:pl-0">
                    {blocked && !synthetic && code === "MCP03-RUG-PULL" && ev.server_name && ev.contract_hash && onApprovePinHash && (
                      <Button
                        size="sm"
                        variant="secondary"
                        isLoading={approvingId === ev.event_id}
                        isDisabled={approvedIds.has(ev.event_id)}
                        label={
                          approvedIds.has(ev.event_id)
                            ? (tr ? "Onaylandı" : "Approved")
                            : (tr ? "Onayla & Sabitle" : "Approve & Pin")
                        }
                        data-testid={`guard-approve-pin-${ev.event_id}`}
                        onClick={async (e) => {
                          e.stopPropagation();
                          const srv = ev.server_name;
                          const chash = ev.contract_hash;
                          if (!srv || !chash) return;
                          setApprovingId(ev.event_id);
                          try {
                            await onApprovePinHash(srv, chash);
                            setApprovedIds((prev) => {
                              const next = new Set(prev);
                              next.add(ev.event_id);
                              return next;
                            });
                          } finally {
                            setApprovingId(null);
                          }
                        }}
                      />
                    )}
                    {code && <StatusPill tone={blocked ? "critical" : "neutral"} label={code} />}
                    <Text type="code" color="secondary" size="xsm" hasTabularNumbers>
                      {new Date(ev.timestamp).toLocaleTimeString()}
                    </Text>
                  </div>
                </div>
              );
            })}
          </AnimatedList>
        )}
      </div>
    </Card>
  );
}
