import { useState } from "react";
import { AlertTriangle, FileDiff, Lock, RotateCcw, ShieldCheck, Trash2, X } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { Finding, LocalClientInfo, PinEntry, ProxyEvent } from "../../lib/types";
import { ClientIcon } from "../ui/GlassPrimitives";
import { GuardEventFeed } from "./GuardEventFeed";

export type GuardTab = "stream" | "clients" | "pins" | "toxic";

export function GuardPanels({
  activeTab,
  clients,
  pins,
  events,
  sseConnected,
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
  sseConnected: boolean;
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
      {activeTab === "stream" && <GuardEventFeed events={events} sseConnected={sseConnected} />}

      {activeTab === "clients" && (
        <section className="glass-card p-5 bento-enter" style={{ ["--stagger" as string]: 1 }}>
          <h2 className="text-[15px] m-0 mb-3.5" style={{ fontWeight: 600 }}>
            {t("guard.clientsTitle")}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {clients.map((c) => {
              const id = c.id || c.client_id || c.name;
              const busy = busyId === id;
              const serverCount = c.server_count ?? c.servers?.length ?? 0;
              const detected = Boolean(c.exists ?? serverCount > 0);
              return (
                <div
                  key={id}
                  className="rounded-[14px] p-3.5 flex flex-col justify-between gap-3"
                  style={{ background: "var(--bg-subtle)", boxShadow: "inset 0 0 0 1px var(--hairline)" }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ClientIcon name={id} size={20} />
                      <div className="min-w-0">
                        <div className="text-xs truncate" style={{ fontWeight: 600 }}>
                          {c.label || c.name}
                        </div>
                        <div className="mono-num text-[11px] truncate" style={{ color: "var(--ink-muted)" }}>
                          {serverCount} {t("scan.servers")}
                        </div>
                      </div>
                    </div>
                    <span
                      className="glass-pill text-[10.5px]"
                      style={
                        c.wrapped
                          ? { background: "var(--safe-bg)", color: "var(--safe)" }
                          : detected
                            ? { background: "var(--chip-bg)", color: "var(--ink-secondary)" }
                            : { background: "var(--chip-bg)", color: "var(--ink-quiet)" }
                      }
                    >
                      {c.wrapped ? t("scan.wrappedBadge") : detected ? "Detected" : "Not Found"}
                    </span>
                  </div>

                  {c.config_path && (
                    <div className="mono-num text-[10.5px] truncate" style={{ color: "var(--ink-quiet)" }} title={c.config_path}>
                      {c.config_path}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy || !detected}
                      onClick={() => void handleDiffClick(c)}
                      className="btn-secondary !h-7 !px-2.5 !text-[11px]"
                    >
                      <FileDiff className="w-3 h-3" />
                      {t("guard.diff")}
                    </button>
                    <button
                      type="button"
                      disabled={busy || !detected}
                      onClick={() => void runClientAction(id, onWrap)}
                      className="btn-primary !h-7 !px-2.5 !text-[11px]"
                    >
                      <ShieldCheck className="w-3 h-3" />
                      {t("guard.wrap")}
                    </button>
                    <button
                      type="button"
                      disabled={busy || !detected}
                      onClick={() => void runClientAction(id, onRestore)}
                      className="btn-secondary !h-7 !px-2.5 !text-[11px]"
                    >
                      <RotateCcw className="w-3 h-3" />
                      {t("guard.restore")}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {activeTab === "pins" && (
        <section className="glass-card p-5 bento-enter" style={{ ["--stagger" as string]: 1 }}>
          <div className="flex items-center gap-2 mb-3.5">
            <Lock className="w-4 h-4" style={{ color: "var(--ink-muted)" }} />
            <h2 className="text-[15px] m-0" style={{ fontWeight: 600 }}>
              {t("guard.pinsTitle")} ({pins.length})
            </h2>
          </div>

          {pins.length === 0 ? (
            <p className="text-xs m-0 py-6 text-center" style={{ color: "var(--ink-muted)" }}>
              {t("guard.pinsEmpty")}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {pins.map((pin) => (
                <div
                  key={pin.server_name}
                  className="rounded-[12px] p-3 flex items-center justify-between gap-2"
                  style={{ background: "var(--bg-subtle)", boxShadow: "inset 0 0 0 1px var(--hairline)" }}
                >
                  <div className="min-w-0">
                    <div className="text-xs truncate" style={{ fontWeight: 600 }}>
                      {pin.server_name}
                    </div>
                    <div className="mono-num text-[11px] truncate" style={{ color: "var(--ink-muted)" }}>
                      sha256:{pin.contract_hash.slice(0, 20)}…
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onRevokePin(pin.server_name)}
                    className="btn-danger !h-7 !px-2.5 !text-[11px] shrink-0"
                    title={t("guard.revokePin")}
                  >
                    <Trash2 className="w-3 h-3" />
                    {t("guard.revokePin")}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === "toxic" && (
        <section className="glass-card p-5 bento-enter" style={{ ["--stagger" as string]: 1 }}>
          <div className="flex items-center justify-between gap-2 mb-3.5">
            <div className="flex items-center gap-2">
              <AlertTriangle
                className="w-4 h-4"
                style={{ color: crossRisks.length > 0 ? "var(--high)" : "var(--safe)" }}
              />
              <h2 className="text-[15px] m-0" style={{ fontWeight: 600 }}>
                {t("guard.trifectaTitle")}
              </h2>
            </div>
            <span
              className="glass-pill mono-num text-xs"
              style={{
                background: crossRisks.length > 0 ? "var(--high-bg)" : "var(--safe-bg)",
                color: crossRisks.length > 0 ? "var(--high)" : "var(--safe)",
              }}
            >
              {crossRisks.length}
            </span>
          </div>

          {crossRisks.length === 0 ? (
            <p className="text-xs m-0 py-6 text-center" style={{ color: "var(--ink-muted)" }}>
              {t("guard.trifectaClean")}
            </p>
          ) : (
            <div className="space-y-2.5">
              {crossRisks.map((item, idx) => (
                <div
                  key={`${item.rule_id}-${idx}`}
                  className="rounded-[12px] p-3.5 text-xs space-y-1"
                  style={{ background: "var(--high-bg)", color: "var(--ink-primary)" }}
                >
                  <div style={{ fontWeight: 600, color: "var(--high)" }}>
                    {resolvedLang === "tr" && item.title_tr ? item.title_tr : item.title}
                  </div>
                  <div className="text-[11.5px]" style={{ color: "var(--ink-secondary)" }}>
                    {resolvedLang === "tr" && item.description_tr ? item.description_tr : item.description}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {diffModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "var(--backdrop)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDiffModal(null);
          }}
        >
          <div className="glass-modal modal-enter w-full max-w-[680px] max-h-[82vh] flex flex-col overflow-hidden">
            <div
              className="px-5 py-3 flex items-center justify-between"
              style={{ borderBottom: "1px solid var(--hairline)" }}
            >
              <h3 className="text-sm m-0" style={{ fontWeight: 600 }}>
                {diffModal.title} — {t("guard.diff")}
              </h3>
              <button type="button" onClick={() => setDiffModal(null)} className="btn-secondary !h-7 !w-7 !p-0">
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre
              className="m-0 p-4 overflow-auto text-xs mono-num flex-1"
              style={{ background: "var(--code-bg)", color: "var(--ink-primary)" }}
            >
              {diffModal.diff}
            </pre>
          </div>
        </div>
      )}
    </>
  );
}
