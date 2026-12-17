import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  FileDiff,
  Lock,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { useApp } from "../../lib/theme";
import type { LocalClientInfo, PinEntry, ProxyEvent } from "../../lib/types";
import { ClientIcon } from "../ui/GlassPrimitives";

export function GuardPanels({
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
  clients: LocalClientInfo[];
  pins: PinEntry[];
  events: ProxyEvent[];
  sseConnected: boolean;
  trifecta: Array<Record<string, unknown>>;
  shadowing: Array<Record<string, unknown>>;
  onDiff: (clientId: string) => Promise<string>;
  onWrap: (clientId: string) => Promise<void>;
  onRestore: (clientId: string) => Promise<void>;
  onRevokePin: (serverName: string) => Promise<void>;
}) {
  const { t } = useApp();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [diffModal, setDiffModal] = useState<{ title: string; diff: string } | null>(null);

  const handleDiffClick = async (client: LocalClientInfo) => {
    const id = client.id || client.client_id || client.name;
    setBusyId(id);
    try {
      const diff = await onDiff(id);
      setDiffModal({
        title: client.label || client.name,
        diff: diff || "# No config changes needed.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleWrapClick = async (clientId: string) => {
    setBusyId(clientId);
    try {
      await onWrap(clientId);
    } finally {
      setBusyId(null);
    }
  };

  const handleRestoreClick = async (clientId: string) => {
    setBusyId(clientId);
    try {
      await onRestore(clientId);
    } finally {
      setBusyId(null);
    }
  };

  const crossRisks = [...trifecta, ...shadowing];

  return (
    <div className="space-y-5">
      {/* 7-Client Configuration Grid */}
      <section className="glass-card p-5 bento-enter" style={{ ["--stagger" as string]: 2 }}>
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
                className="rounded-[16px] p-3.5 flex flex-col justify-between gap-3"
                style={{
                  background: "var(--bg-subtle)",
                  boxShadow: "inset 0 0 0 1px var(--glass-border)",
                }}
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
                  <div
                    className="mono-num text-[10.5px] truncate"
                    style={{ color: "var(--ink-quiet)" }}
                    title={c.config_path}
                  >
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
                    onClick={() => void handleWrapClick(id)}
                    className="btn-primary !h-7 !px-2.5 !text-[11px]"
                  >
                    <ShieldCheck className="w-3 h-3" />
                    {t("guard.wrap")}
                  </button>
                  <button
                    type="button"
                    disabled={busy || !detected}
                    onClick={() => void handleRestoreClick(id)}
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

      {/* Cross-Server Lethal Trifecta & Shadowing Card */}
      <section className="glass-card p-5 bento-enter" style={{ ["--stagger" as string]: 3 }}>
        <div className="flex items-center justify-between gap-2 mb-3">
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
          <p className="text-xs m-0" style={{ color: "var(--ink-muted)" }}>
            {t("guard.trifectaClean")}
          </p>
        ) : (
          <div className="space-y-2">
            {crossRisks.map((item, idx) => (
              <div
                key={idx}
                className="rounded-[14px] p-3 text-xs"
                style={{
                  background: "var(--high-bg)",
                  color: "var(--ink-primary)",
                }}
              >
                <div style={{ fontWeight: 600, color: "var(--high)" }}>
                  {String(item.title || item.kind || item.rule_id || "Cross-Server Risk")}
                </div>
                <div className="mt-1 mono-num text-[11.5px] break-all">
                  {String(item.description || item.reason || JSON.stringify(item))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Live SSE EventStream + PinTable */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section
          className="glass-card p-5 lg:col-span-7 bento-enter"
          style={{ ["--stagger" as string]: 4 }}
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4" style={{ color: "var(--accent)" }} />
              <h2 className="text-[15px] m-0" style={{ fontWeight: 600 }}>
                {t("guard.eventsTitle")}
              </h2>
            </div>
            <span
              className="glass-pill text-[11px]"
              style={{
                background: sseConnected ? "var(--safe-bg)" : "var(--caution-bg)",
                color: sseConnected ? "var(--safe)" : "var(--caution)",
              }}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${sseConnected ? "status-dot-live" : ""}`}
                style={{ background: sseConnected ? "var(--safe)" : "var(--caution)" }}
              />
              {sseConnected ? t("guard.connected") : t("guard.reconnecting")}
            </span>
          </div>

          {events.length === 0 ? (
            <p className="text-xs m-0 py-4" style={{ color: "var(--ink-muted)" }}>
              {t("guard.eventsWaiting")}
            </p>
          ) : (
            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {events.map((ev) => {
                const blocked = ev.action === "block" || ev.action === "blocked" || ev.action === "deny";
                return (
                  <div
                    key={ev.event_id}
                    className="rounded-[14px] p-3 text-xs space-y-1"
                    style={{
                      background: "var(--bg-subtle)",
                      boxShadow: "inset 0 0 0 1px var(--glass-border)",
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
                      <span className="mono-num text-[10.5px]" style={{ color: "var(--ink-quiet)" }}>
                        {new Date(ev.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    {ev.reason && (
                      <div className="text-[11.5px] break-words" style={{ color: "var(--ink-muted)" }}>
                        {ev.reason}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section
          className="glass-card p-5 lg:col-span-5 bento-enter"
          style={{ ["--stagger" as string]: 5 }}
        >
          <div className="flex items-center gap-2 mb-3">
            <Lock className="w-4 h-4" style={{ color: "var(--ink-muted)" }} />
            <h2 className="text-[15px] m-0" style={{ fontWeight: 600 }}>
              {t("guard.pinsTitle")}
            </h2>
          </div>

          {pins.length === 0 ? (
            <p className="text-xs m-0 py-4" style={{ color: "var(--ink-muted)" }}>
              {t("guard.pinsEmpty")}
            </p>
          ) : (
            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {pins.map((pin) => (
                <div
                  key={pin.server_name}
                  className="rounded-[14px] p-3 flex items-center justify-between gap-2"
                  style={{
                    background: "var(--bg-subtle)",
                    boxShadow: "inset 0 0 0 1px var(--glass-border)",
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-xs truncate" style={{ fontWeight: 600 }}>
                      {pin.server_name}
                    </div>
                    <div className="mono-num text-[11px] truncate" style={{ color: "var(--ink-muted)" }}>
                      sha256:{pin.contract_hash.slice(0, 16)}…
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void onRevokePin(pin.server_name)}
                    className="btn-danger !h-7 !px-2.5 !text-[11px] shrink-0"
                    title={t("guard.revokePin")}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Diff Preview Modal */}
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
              className="px-5 py-3.5 flex items-center justify-between"
              style={{ borderBottom: "1px solid var(--glass-border)" }}
            >
              <h3 className="text-sm m-0" style={{ fontWeight: 600 }}>
                {diffModal.title} — {t("guard.diff")}
              </h3>
              <button
                type="button"
                onClick={() => setDiffModal(null)}
                className="btn-secondary !h-8 !w-8 !p-0"
              >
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
    </div>
  );
}
