import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import { getTipCopy } from "../../lib/tipCopy";
import type { ProxyPolicy } from "../../lib/types";
import { InfoTip } from "../ui/InfoTip";
import { MacSegmented } from "../ui/MacSegmented";
import { SettingRow, ToggleSwitch } from "../ui/Primitives";

export function GuardSection() {
  const { settings, updateSettings, resolvedLang, t } = useApp();
  const { setGuardStatus } = useDataCache();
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
    hitl: tr
      ? "Riskli araç çağrılarını bekletip sizden İzin Ver / Reddet onayı ister."
      : "Pauses risky tool calls and prompts you to Allow or Deny in real time.",
  };

  return (
    <div className="list-group overflow-hidden">
      <div className="setting-row flex-wrap gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
              {t("guard.policy")}
            </span>
            <InfoTip {...getTipCopy("guardMode", resolvedLang)} />
          </div>
          <div className="mt-0.5" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
            {policyDesc[settings.proxy_policy]}
          </div>
        </div>
        <div className="shrink-0">
          <MacSegmented<ProxyPolicy>
            value={settings.proxy_policy}
            onChange={(proxy_policy) => {
              setGuardStatus((prev) => ({ ...(prev ?? { policy: proxy_policy }), policy: proxy_policy }));
              void updateSettings({ proxy_policy });
            }}
            ariaLabel={t("guard.policy")}
            options={[
              { value: "enforce", label: t("guard.policy.enforce") },
              { value: "strict", label: t("guard.policy.strict") },
              { value: "audit", label: t("guard.policy.audit") },
              { value: "hitl", label: t("guard.policy.hitl") },
            ]}
          />
        </div>
      </div>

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
