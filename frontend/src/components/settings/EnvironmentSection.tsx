import { RefreshCw } from "lucide-react";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import { getTipCopy } from "../../lib/tipCopy";
import { InfoTip } from "../ui/InfoTip";
import { SettingRow, StatusDot, ToggleSwitch } from "../ui/Primitives";

export function EnvironmentSection() {
  const { settings, resolvedLang, updateSettings, docker, dockerChecking, refreshDocker, t } = useApp();
  const { refreshSkills, skillsBusy } = useDataCache();

  return (
    <div className="list-group overflow-hidden">
      <div className="setting-row flex-wrap gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
              Docker Honeypot
            </span>
            <InfoTip {...getTipCopy("honeypot", resolvedLang)} />
          </div>
          <div className="mt-0.5" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
            {docker?.available
              ? `${t("topbar.dockerReady")}${docker.version ? ` (v${docker.version})` : ""}`
              : t("settings.dockerDesc")}
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <StatusDot
            tone={docker?.available ? "safe" : "neutral"}
            label={docker?.available ? t("topbar.dockerReady") : t("topbar.dockerOff")}
          />
          <button
            type="button"
            onClick={() => void refreshDocker(true)}
            disabled={dockerChecking}
            className="btn-secondary !h-8 !px-3 text-[12px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${dockerChecking ? "animate-spin" : ""}`} />
            <span>{t("splash.checkDocker")}</span>
          </button>
        </div>
      </div>

      <div className="setting-row">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
              {t("onboard.defaultHoneypot")}
            </span>
            <InfoTip {...getTipCopy("honeypot", resolvedLang)} />
          </div>
        </div>
        <ToggleSwitch
          checked={settings.default_honeypot ?? true}
          onChange={(default_honeypot) => void updateSettings({ default_honeypot })}
          label={t("onboard.defaultHoneypot")}
        />
      </div>

      <div className="setting-row">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
              {t("onboard.defaultResearch")}
            </span>
            <InfoTip {...getTipCopy("research", resolvedLang)} />
          </div>
        </div>
        <ToggleSwitch
          checked={settings.default_research ?? true}
          onChange={(default_research) => void updateSettings({ default_research })}
          label={t("onboard.defaultResearch")}
        />
      </div>

      <div className="setting-row">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
              {t("settings.playwright")}
            </span>
            <InfoTip {...getTipCopy("playwright", resolvedLang)} />
          </div>
          <div className="mt-0.5" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
            {t("settings.playwrightDesc")}
          </div>
        </div>
        <ToggleSwitch
          checked={Boolean(settings.playwright_enabled)}
          onChange={(playwright_enabled) => void updateSettings({ playwright_enabled })}
          label={t("settings.playwright")}
        />
      </div>

      <div className="setting-row">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
              {t("onboard.autoScanSkills")}
            </span>
            <InfoTip {...getTipCopy("autoSkills", resolvedLang)} />
          </div>
        </div>
        <ToggleSwitch
          checked={Boolean(settings.auto_scan_skills)}
          onChange={(auto_scan_skills) => void updateSettings({ auto_scan_skills })}
          label={t("onboard.autoScanSkills")}
        />
      </div>

      <SettingRow
        title={t("settings.cacheRefresh")}
        description={t("settings.cacheRefreshDesc")}
        control={
          <button
            type="button"
            onClick={() => void refreshSkills(true)}
            disabled={skillsBusy}
            className="btn-secondary !h-8 !px-3 text-[12px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${skillsBusy ? "animate-spin" : ""}`} />
            <span>{t("skills.rescan")}</span>
          </button>
        }
      />
    </div>
  );
}
