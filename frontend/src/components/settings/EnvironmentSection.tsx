import { RefreshCw } from "lucide-react";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import { SettingRow, StatusDot, ToggleSwitch } from "../ui/Primitives";

export function EnvironmentSection() {
  const { settings, updateSettings, docker, dockerChecking, refreshDocker, t } = useApp();
  const { refreshSkills, skillsBusy } = useDataCache();

  return (
    <div className="list-group overflow-hidden">
      <SettingRow
        title="Docker Honeypot"
        description={
          docker?.available
            ? `${t("topbar.dockerReady")}${docker.version ? ` (v${docker.version})` : ""}`
            : t("settings.dockerDesc")
        }
        control={
          <div className="flex items-center gap-3">
            <StatusDot
              tone={docker?.available ? "safe" : "neutral"}
              label={docker?.available ? t("topbar.dockerReady") : t("topbar.dockerOff")}
            />
            <button
              type="button"
              onClick={() => void refreshDocker(true)}
              disabled={dockerChecking}
              className="btn-secondary !h-8 !px-3"
              style={{ fontSize: "var(--text-meta)" }}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${dockerChecking ? "animate-spin" : ""}`} />
              <span>{t("splash.checkDocker")}</span>
            </button>
          </div>
        }
      />

      <SettingRow
        title={t("settings.playwright")}
        description={t("settings.playwrightDesc")}
        control={
          <ToggleSwitch
            checked={Boolean(settings.playwright_enabled)}
            onChange={(playwright_enabled) => void updateSettings({ playwright_enabled })}
            label={t("settings.playwright")}
          />
        }
      />

      <SettingRow
        title={t("settings.cacheRefresh")}
        description={t("settings.cacheRefreshDesc")}
        control={
          <button
            type="button"
            onClick={() => void refreshSkills(true)}
            disabled={skillsBusy}
            className="btn-secondary !h-8 !px-3"
            style={{ fontSize: "var(--text-meta)" }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${skillsBusy ? "animate-spin" : ""}`} />
            <span>{t("skills.rescan")}</span>
          </button>
        }
      />
    </div>
  );
}
