import { useApp } from "../../lib/theme";
import type { ProxyPolicy } from "../../lib/types";
import { MacSegmented } from "../ui/MacSegmented";
import { SettingRow, ToggleSwitch } from "../ui/Primitives";

export function GuardSection() {
  const { settings, updateSettings, resolvedLang, t } = useApp();
  const tr = resolvedLang === "tr";

  const policyDesc: Record<ProxyPolicy, string> = {
    enforce: tr
      ? "-32099 rug-pull ve -32098 enjeksiyonlarını otomatik engeller."
      : "Blocks -32099 rug-pull and -32098 injection payloads automatically.",
    strict: tr
      ? "Sıfır güven: sabitlenmemiş araçları ve orta riskleri de engeller."
      : "Zero-trust: blocks unpinned tools and medium-risk anomalies.",
    audit: tr
      ? "Trafiği kesmeden tüm tehditleri olay akışına kaydeder."
      : "Logs threats to the live stream without blocking traffic.",
  };

  return (
    <div className="list-group overflow-hidden">
      <SettingRow
        title={t("guard.policy")}
        description={policyDesc[settings.proxy_policy]}
        control={
          <MacSegmented<ProxyPolicy>
            value={settings.proxy_policy}
            onChange={(proxy_policy) => void updateSettings({ proxy_policy })}
            ariaLabel={t("guard.policy")}
            options={[
              { value: "enforce", label: t("guard.policy.enforce") },
              { value: "strict", label: t("guard.policy.strict") },
              { value: "audit", label: t("guard.policy.audit") },
            ]}
          />
        }
      />

      <SettingRow
        title={t("settings.trayMode")}
        description={t("settings.trayModeDesc")}
        control={
          <ToggleSwitch
            checked={Boolean(settings.tray_background)}
            onChange={(tray_background) => void updateSettings({ tray_background })}
            label={t("settings.trayMode")}
          />
        }
      />
    </div>
  );
}
