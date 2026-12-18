import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import { getTipCopy } from "../../lib/tipCopy";
import type { DlpMode, ProxyPolicy } from "../../lib/types";
import { InfoTip } from "../ui/InfoTip";
import { MacSegmented } from "../ui/MacSegmented";
import { SettingRow, ToggleSwitch } from "../ui/Primitives";

export function GuardSection() {
  const { settings, updateSettings, resolvedLang, t } = useApp();
  const { setGuardStatus } = useDataCache();
  const tr = resolvedLang === "tr";
  const currentDlpMode: DlpMode = settings.dlp_mode === "redact" ? "redact" : "block";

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

  const dlpDesc: Record<DlpMode, string> = {
    block: tr
      ? "Sızan API anahtarı veya PII içeren yanıtları tamamen engeller (-32098)."
      : "Blocks tool responses containing leaked API keys or PII (-32098).",
    redact: tr
      ? "Yanıtı kesmeden hassas sırları [REDACTED:DLP] ile maskeler."
      : "Masks leaked secrets in-place with [REDACTED:DLP] without dropping the response.",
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

      <div className="setting-row flex-wrap gap-3">
        <div className="min-w-0 flex-1">
          <span style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
            {tr ? "DLP / Sır Koruması" : "DLP / Secret Handling"}
          </span>
          <div className="mt-0.5" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
            {dlpDesc[currentDlpMode]}
          </div>
        </div>
        <div className="shrink-0">
          <MacSegmented<DlpMode>
            value={currentDlpMode}
            onChange={(dlp_mode) => {
              setGuardStatus((prev) => ({
                ...(prev ?? { policy: settings.proxy_policy }),
                dlp_mode,
              }));
              void updateSettings({ dlp_mode });
            }}
            ariaLabel={tr ? "DLP / Sır Koruması" : "DLP / Secret Handling"}
            options={[
              { value: "block", label: tr ? "Engelle" : "Block" },
              { value: "redact", label: tr ? "PII Maskele" : "Redact PII" },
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
