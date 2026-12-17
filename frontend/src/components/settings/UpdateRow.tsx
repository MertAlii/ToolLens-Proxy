import { useState } from "react";
import { Download, Loader2, RefreshCw } from "lucide-react";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import type { UpdateStatus } from "../../lib/types";

const FALLBACK_VERSION = "1.2.2";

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

  const pill = (() => {
    if (!status) return null;
    if (status.update_available && status.latest_version) {
      return {
        text: `v${status.latest_version} ${t("settings.updateAvailable")}`,
        bg: "var(--accent-soft)",
        color: "var(--accent-ink)",
      };
    }
    if (status.status === "no_release") {
      return { text: t("settings.noRelease"), bg: "var(--chip-bg)", color: "var(--ink-secondary)" };
    }
    if (status.status === "error") {
      return { text: status.error || t("common.error"), bg: "var(--critical-bg)", color: "var(--critical)" };
    }
    return { text: t("settings.upToDate"), bg: "var(--safe-bg)", color: "var(--safe)" };
  })();

  return (
    <div
      className="setting-row flex-wrap"
      style={{ borderTop: "1px solid var(--border)" }}
      data-testid="settings-update-row"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px]" style={{ fontWeight: 500, color: "var(--ink-strong)" }}>
            {t("settings.updates")}
          </span>
          <span
            className="glass-pill mono-num text-[11px]"
            style={{ background: "var(--bg-subtle)", color: "var(--ink-secondary)" }}
          >
            {versionText}
          </span>
          {pill && (
            <span
              className="glass-pill text-[11px] max-w-[220px] truncate"
              style={{ background: pill.bg, color: pill.color }}
              data-testid="settings-update-pill"
            >
              {pill.text}
            </span>
          )}
        </div>
        <div className="text-xs" style={{ color: "var(--ink-secondary)" }}>
          {notice || t("settings.updatesSub")}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {status?.update_available && status.download_url && (
          <button
            type="button"
            disabled={applying}
            onClick={() => void handleApply()}
            className="btn-primary !h-8 !px-3 !text-xs"
            data-testid="settings-update-apply-btn"
          >
            {applying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            {applying ? t("settings.updating") : t("settings.updateApply")}
          </button>
        )}
        <button
          type="button"
          disabled={checking}
          onClick={() => void handleCheck()}
          className="btn-secondary !h-8 !px-3 !text-xs"
          data-testid="settings-update-check-btn"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checking ? "animate-spin" : ""}`} />
          {checking ? t("settings.checkingUpdates") : t("settings.checkUpdates")}
        </button>
      </div>
    </div>
  );
}
