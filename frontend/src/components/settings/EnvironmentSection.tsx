import { RefreshCw } from "lucide-react";
import { Button, Card, Text } from "@astryxdesign/core";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import { getTipCopy } from "../../lib/tipCopy";
import { InfoTip } from "../ui/InfoTip";
import { SettingRow, StatusDot, ToggleSwitch } from "../ui/Primitives";

export function EnvironmentSection() {
  const { settings, resolvedLang, updateSettings, docker, dockerChecking, refreshDocker, t } = useApp();
  const { refreshSkills, skillsBusy } = useDataCache();

  return (
    <Card padding={0} className="overflow-hidden divide-y divide-[var(--border)]">
      <div className="setting-row flex-wrap gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <Text type="label" color="primary">Docker Honeypot</Text>
            <InfoTip {...getTipCopy("honeypot", resolvedLang)} />
          </div>
          <Text type="supporting" color="secondary" display="block" className="mt-0.5">
            {docker?.available
              ? `${t("topbar.dockerReady")}${docker.version ? ` (v${docker.version})` : ""}`
              : t("settings.dockerDesc")}
          </Text>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <StatusDot
            tone={docker?.available ? "safe" : "neutral"}
            label={docker?.available ? t("topbar.dockerReady") : t("topbar.dockerOff")}
          />
          <Button
            variant="secondary"
            size="sm"
            isLoading={dockerChecking}
            icon={!dockerChecking ? <RefreshCw className="w-3.5 h-3.5" /> : undefined}
            label={t("splash.checkDocker")}
            onClick={() => void refreshDocker(true)}
          />
        </div>
      </div>

      <div className="setting-row gap-3">
        <div className="min-w-0 flex-1 flex items-center gap-1.5">
          <Text type="label" color="primary">{t("onboard.defaultHoneypot")}</Text>
          <InfoTip {...getTipCopy("honeypot", resolvedLang)} />
        </div>
        <ToggleSwitch
          checked={settings.default_honeypot ?? true}
          onChange={(default_honeypot) => void updateSettings({ default_honeypot })}
          label={t("onboard.defaultHoneypot")}
        />
      </div>

      <div className="setting-row gap-3">
        <div className="min-w-0 flex-1 flex items-center gap-1.5">
          <Text type="label" color="primary">{t("onboard.defaultResearch")}</Text>
          <InfoTip {...getTipCopy("research", resolvedLang)} />
        </div>
        <ToggleSwitch
          checked={settings.default_research ?? true}
          onChange={(default_research) => void updateSettings({ default_research })}
          label={t("onboard.defaultResearch")}
        />
      </div>

      <div className="setting-row gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <Text type="label" color="primary">{t("settings.playwright")}</Text>
            <InfoTip {...getTipCopy("playwright", resolvedLang)} />
          </div>
          <Text type="supporting" color="secondary" display="block" className="mt-0.5">
            {t("settings.playwrightDesc")}
          </Text>
        </div>
        <ToggleSwitch
          checked={Boolean(settings.playwright_enabled)}
          onChange={(playwright_enabled) => void updateSettings({ playwright_enabled })}
          label={t("settings.playwright")}
        />
      </div>

      <div className="setting-row gap-3">
        <div className="min-w-0 flex-1 flex items-center gap-1.5">
          <Text type="label" color="primary">{t("onboard.autoScanSkills")}</Text>
          <InfoTip {...getTipCopy("autoSkills", resolvedLang)} />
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
          <Button
            variant="secondary"
            size="sm"
            isLoading={skillsBusy}
            icon={!skillsBusy ? <RefreshCw className="w-3.5 h-3.5" /> : undefined}
            label={t("skills.rescan")}
            onClick={() => void refreshSkills(true)}
          />
        }
      />
    </Card>
  );
}
