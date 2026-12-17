import { useState } from "react";
import { AlertTriangle, Lock, X } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { Finding, LiveTestResponse, LocalClientInfo, PinEntry, ProxyEvent } from "../../lib/types";
import { SpotlightCard } from "../reactbits/SpotlightCard";
import { AnimatedList } from "../reactbits/AnimatedList";
import { ClientIcon, MacSquircleIcon, StatusPill } from "../ui/Primitives";
import { GuardEventFeed } from "./GuardEventFeed";

export type GuardTab = "stream" | "clients" | "pins" | "toxic";

export function GuardPanels({
  activeTab,
  clients,
  pins,
  events,
  testResult,
  onClearSynthetic,
  trifecta,
  shadowing,
  onDiff,
  onWrap,
  onRestore,
  onRevokePin,
}: {
  activeTab: GuardTab;
  clients: LocalClientInfo[];
  pins: PinEntry[];
  events: ProxyEvent[];
  testResult?: LiveTestResponse | null;
  onClearSynthetic?: () => void;
  trifecta: Finding[];
  shadowing: Finding[];
  onDiff: (clientId: string) => Promise<string>;
  onWrap: (clientId: string) => Promise<void>;
  onRestore: (clientId: string) => Promise<void>;
  onRevokePin: (serverName: string) => Promise<void>;
}) {
  const { resolvedLang, t } = useApp();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [diffModal, setDiffModal] = useState<{ title: string; diff: string } | null>(null);
  const tr = resolvedLang === "tr";

  const handleDiffClick = async (client: LocalClientInfo) => {
    const id = client.id || client.client_id || client.name;
    setBusyId(id);
    try {
      const diff = await onDiff(id);
      setDiffModal({ title: client.label || client.name, diff: diff || "# No config changes needed." });
    } finally {
      setBusyId(null);
    }
  };

  const runClientAction = async (clientId: string, fn: (id: string) => Promise<void>) => {
    setBusyId(clientId);
    try {
      await fn(clientId);
    } finally {
      setBusyId(null);
    }
  };

  const crossRisks = [...trifecta, ...shadowing];

  return (
    <>
      {activeTab === "stream" && (
        <GuardEventFeed events={events} testResult={testResult} onClearSynthetic={onClearSynthetic} />
      )}

      {activeTab === "clients" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {clients.map((c) => {
            const id = c.id || c.client_id || c.name;
            const busy = busyId === id;
            const serverCount = c.server_count ?? c.servers?.length ?? 0;
            const detected = Boolean(c.exists ?? serverCount > 0);
            return (
              <SpotlightCard key={id} className="p-4 flex flex-col justify-between gap-3" style={{ borderRadius: 16 }}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ClientIcon name={id} size={18} />
                    <div className="min-w-0">
                      <div className="truncate" style={{ fontSize: "var(--text-body)", fontWeight: 600, color: "var(--fg)" }}>
                        {c.label || c.name}
                      </div>
                      <div className="tabular-num" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                        {serverCount} {t("scan.servers")}
                      </div>
                    </div>
                  </div>
                  <StatusPill
                    tone={c.wrapped ? "safe" : detected ? "caution" : "neutral"}
                    label={c.wrapped ? t("scan.wrappedBadge") : detected ? t("scan.unprotected") : (tr ? "Yok" : "None")}
                  />
                </div>

                {c.config_path && (
                  <div className="truncate" style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-caption)", color: "var(--muted)" }} title={c.config_path}>
                    {c.config_path}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  <button type="button" disabled={busy || !detected} onClick={() => void handleDiffClick(c)} className="btn-secondary !h-7 !px-2.5" style={{ fontSize: "var(--text-meta)" }}>
                    {t("guard.diff")}
                  </button>
                  <button type="button" disabled={busy || !detected} onClick={() => void runClientAction(id, onWrap)} className="btn-primary !h-7 !px-2.5" style={{ fontSize: "var(--text-meta)" }}>
                    {t("guard.wrap")}
                  </button>
                  <button type="button" disabled={busy || !detected} onClick={() => void runClientAction(id, onRestore)} className="btn-ghost !h-7 !px-2" style={{ fontSize: "var(--text-meta)" }}>
                    {t("guard.restore")}
                  </button>
                </div>
              </SpotlightCard>
            );
          })}
        </div>
      )}

      {activeTab === "pins" && (
        <SpotlightCard className="p-4" style={{ borderRadius: 16 }}>
          {pins.length === 0 ? (
            <p className="m-0 py-8 text-center" style={{ fontSize: "var(--text-body)", color: "var(--muted)" }}>
              {t("guard.pinsEmpty")}
            </p>
          ) : (
            <AnimatedList className="divide-y divide-[var(--border)]">
              {pins.map((pin) => (
                <div key={pin.server_name} className="row !border-b-0">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <MacSquircleIcon icon={Lock} tone="blue" size={24} />
                    <span style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
                      {pin.server_name}
                    </span>
                    <span style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                      sha256:{pin.contract_hash.slice(0, 20)}…
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onRevokePin(pin.server_name)}
                    className="btn-danger !h-7 !px-2.5 shrink-0"
                    style={{ fontSize: "var(--text-meta)" }}
                  >
                    {t("guard.revokePin")}
                  </button>
                </div>
              ))}
            </AnimatedList>
          )}
        </SpotlightCard>
      )}

      {activeTab === "toxic" && (
        <SpotlightCard className="p-4" style={{ borderRadius: 16 }}>
          {crossRisks.length === 0 ? (
            <p className="m-0 py-8 text-center" style={{ fontSize: "var(--text-body)", color: "var(--muted)" }}>
              {t("guard.trifectaClean")}
            </p>
          ) : (
            <AnimatedList className="divide-y divide-[var(--border)]">
              {crossRisks.map((item, idx) => (
                <div key={`${item.rule_id}-${idx}`} className="py-3 space-y-1">
                  <div className="flex items-center gap-2.5">
                    <MacSquircleIcon icon={AlertTriangle} tone="amber" size={22} />
                    <span style={{ fontSize: "var(--text-body)", fontWeight: 600, color: "var(--fg)" }}>
                      {tr && item.title_tr ? item.title_tr : item.title}
                    </span>
                    <StatusPill tone="high" label={item.rule_id} />
                  </div>
                  <p className="m-0 pl-8" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                    {tr && item.description_tr ? item.description_tr : item.description}
                  </p>
                </div>
              ))}
            </AnimatedList>
          )}
        </SpotlightCard>
      )}

      {diffModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "var(--backdrop)" }}
          onClick={(e) => { if (e.target === e.currentTarget) setDiffModal(null); }}
        >
          <div className="tl-modal modal-enter w-full max-w-[680px] max-h-[82vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3 flex items-center justify-between" style={{ borderBottom: "1px solid var(--border)" }}>
              <h3 className="m-0" style={{ fontSize: "var(--text-title)", fontWeight: 600 }}>
                {diffModal.title} — {t("guard.diff")}
              </h3>
              <button type="button" onClick={() => setDiffModal(null)} className="btn-ghost !h-7 !w-7 !p-0">
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre
              className="m-0 p-4 overflow-auto flex-1 mac-scroll"
              style={{ background: "var(--code-bg)", color: "var(--fg)", fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)" }}
            >
              {diffModal.diff}
            </pre>
          </div>
        </div>
      )}
    </>
  );
}
