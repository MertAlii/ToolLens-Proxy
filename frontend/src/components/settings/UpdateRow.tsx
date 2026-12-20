import { useState } from "react";
import { Download, ExternalLink, RefreshCw } from "lucide-react";
import { Button, Text } from "@astryxdesign/core";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import type { UpdateStatus } from "../../lib/types";
import { StatusPill, type StatusTone } from "../ui/Primitives";
import { APP_VERSION } from "../../lib/version";

const FALLBACK_VERSION = APP_VERSION;
const DEFAULT_RELEASES_URL = "https://github.com/MertAlii/ToolLens-Proxy/releases/latest";

function isRateLimitError(msg?: string): boolean {
  if (!msg) return false;
  const low = msg.toLowerCase();
  return low.includes("403") || low.includes("rate limit");
}

export function UpdateRow() {
  const { resolvedLang, t } = useApp();
  const tr = resolvedLang === "tr";
  const [checking, setChecking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleCheck = async () => {
    setChecking(true);
    setNotice(null);
    try {
      setStatus(await api.checkUpdate());
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus(
        isRateLimitError(msg)
          ? { status: "no_release", current_version: FALLBACK_VERSION, update_available: false }
          : { status: "error", current_version: FALLBACK_VERSION, update_available: false, error: msg },
      );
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

  const openReleasesPage = () => {
    const url = status?.release_url || DEFAULT_RELEASES_URL;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const currentVersion = status?.current_version || FALLBACK_VERSION;
  const versionText = `v${currentVersion}`;
  const isAhead = status?.status === "ahead_of_release";
  const isSoftError = status?.status === "error" && isRateLimitError(status.error);

  const statusInfo: { text: string; tone: StatusTone } | null = (() => {
    if (!status) return null;
    if (status.update_available && status.latest_version) {
      return { text: `v${status.latest_version} ${t("settings.updateAvailable")}`, tone: "accent" };
    }
    if (isAhead) return { text: `${versionText} · ${t("settings.aheadOfRelease")}`, tone: "neutral" };
    if (status.status === "no_release" || isSoftError) return { text: t("settings.noRelease"), tone: "neutral" };
    if (status.status === "error") return { text: status.error || t("common.error"), tone: "critical" };
    return { text: t("settings.upToDate"), tone: "safe" };
  })();

  const descriptionText = (() => {
    if (notice) return notice;
    if (status?.update_available && status.latest_version) {
      return t("settings.updateAvailableDesc").replace("{latest}", status.latest_version);
    }
    if (isAhead && status?.latest_version) {
      return t("settings.aheadOfReleaseDesc").replace("{latest}", status.latest_version);
    }
    if (isSoftError) {
      return tr
        ? "Sürüm bilgisi şu anda GitHub'dan alınamadı. Dilerseniz Releases sayfasını doğrudan açabilirsiniz."
        : "Could not reach GitHub right now. You can open the Releases page directly.";
    }
    return t("settings.updatesSub");
  })();

  return (
    <div className="setting-row flex-wrap gap-3" data-testid="settings-update-row">
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <Text type="label" color="primary">{t("settings.updates")}</Text>
          <span className="font-mono text-xs" style={{ color: "var(--muted)" }}>
            {versionText}
          </span>
          {statusInfo && (
            <span data-testid="settings-update-pill">
              <StatusPill tone={statusInfo.tone} label={statusInfo.text} />
            </span>
          )}
        </div>
        <Text type="supporting" color="secondary" display="block">
          {descriptionText}
        </Text>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {status?.update_available && (
          <Button
            variant="primary"
            size="sm"
            icon={<ExternalLink className="w-3.5 h-3.5" />}
            label={t("settings.updateNow")}
            onClick={openReleasesPage}
            data-testid="settings-update-github-btn"
          />
        )}
        {status?.update_available && status.download_url && (
          <Button
            variant="secondary"
            size="sm"
            isLoading={applying}
            icon={!applying ? <Download className="w-3.5 h-3.5" /> : undefined}
            label={applying ? t("settings.updating") : t("settings.updateApply")}
            onClick={() => void handleApply()}
            data-testid="settings-update-apply-btn"
          />
        )}
        {isAhead && (
          <Button
            variant="secondary"
            size="sm"
            icon={<ExternalLink className="w-3.5 h-3.5" />}
            label={t("settings.viewRelease")}
            onClick={openReleasesPage}
            data-testid="settings-update-view-release-btn"
          />
        )}
        <Button
          variant="secondary"
          size="sm"
          isLoading={checking}
          icon={!checking ? <RefreshCw className="w-3.5 h-3.5" /> : undefined}
          label={checking ? t("settings.checkingUpdates") : t("settings.checkUpdates")}
          onClick={() => void handleCheck()}
          data-testid="settings-update-check-btn"
        />
      </div>
    </div>
  );
}
