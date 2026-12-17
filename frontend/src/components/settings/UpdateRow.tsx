import { useState } from "react";
import { Download, Loader2, RefreshCw } from "lucide-react";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import type { UpdateStatus } from "../../lib/types";
import { StatusPill, type StatusTone } from "../ui/Primitives";

const FALLBACK_VERSION = "2.1.0";

export function UpdateRow() {
  const { t } = useApp();
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleCheck = async () => {
    setChecking(true);
    setNotice(null);
    try {
      const res = await api.checkUpdate();
      setStatus(res);
    } catch (err) {
      setStatus({
        status: "error",
        current_version: FALLBACK_VERSION,
        update_available: false,
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setChecking(false);
    }
  };

  const handleApply = async () => {
    if (!status?.download_url || applying) return;
    setApplying(true);
    setNotice(null);
    try {
      const res = await api.applyUpdate(status.download_url);
      setNotice(res.ok ? t("settings.updateLaunched") : res.message || "Update failed");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : String(err));
    } finally {
      setApplying(false);
    }
  };

  const versionText = `v${status?.current_version || FALLBACK_VERSION}`;

  const statusInfo: { text: string; tone: StatusTone } | null = (() => {
    if (!status) return null;
    if (status.update_available && status.latest_version) {
      return { text: `v${status.latest_version} ${t("settings.updateAvailable")}`, tone: "accent" };
    }
    if (status.status === "no_release") return { text: t("settings.noRelease"), tone: "neutral" };
    if (status.status === "error") return { text: status.error || t("common.error"), tone: "critical" };
    return { text: t("settings.upToDate"), tone: "safe" };
  })();

  return (
    <div className="setting-row flex-wrap" data-testid="settings-update-row">
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
            {t("settings.updates")}
          </span>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)", color: "var(--muted)" }}>
            {versionText}
          </span>
          {statusInfo && (
            <span data-testid="settings-update-pill">
              <StatusPill tone={statusInfo.tone} label={statusInfo.text} />
            </span>
          )}
        </div>
        <div style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
          {notice || t("settings.updatesSub")}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {status?.update_available && status.download_url && (
          <button
            type="button"
            disabled={applying}
            onClick={() => void handleApply()}
            className="btn-primary !h-8 !px-3"
            style={{ fontSize: "var(--text-meta)" }}
            data-testid="settings-update-apply-btn"
          >
            {applying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>{applying ? t("settings.updating") : t("settings.updateApply")}</span>
          </button>
        )}
        <button
          type="button"
          disabled={checking}
          onClick={() => void handleCheck()}
          className="btn-secondary !h-8 !px-3"
          style={{ fontSize: "var(--text-meta)" }}
          data-testid="settings-update-check-btn"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checking ? "animate-spin" : ""}`} />
          <span>{checking ? t("settings.checkingUpdates") : t("settings.checkUpdates")}</span>
        </button>
      </div>
    </div>
  );
}
