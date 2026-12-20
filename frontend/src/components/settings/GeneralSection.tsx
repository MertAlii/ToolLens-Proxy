import { useState } from "react";
import { Button, Card, Text } from "@astryxdesign/core";
import { useApp } from "../../lib/theme";
import { getTipCopy } from "../../lib/tipCopy";
import type { LangOption } from "../../lib/types";
import { LegalDocsModal, type LegalTab } from "../legal/LegalDocsModal";
import { FlagIcon, SUPPORTED_LANGUAGES } from "../ui/FlagIcons";
import { InfoTip } from "../ui/InfoTip";
import { MacSelect } from "../ui/MacSelect";
import { SettingRow, ToggleSwitch } from "../ui/Primitives";
import { UpdateRow } from "./UpdateRow";

export function GeneralSection({ onReplayIntro: _unused }: { onReplayIntro?: () => void }) {
  const { settings, resolvedLang, updateSettings, t } = useApp();
  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTab>("privacy");
  const tr = resolvedLang === "tr";

  const openLegal = (tab: LegalTab) => {
    setLegalTab(tab);
    setLegalOpen(true);
  };

  return (
    <div className="space-y-4">
      <Card padding={0} className="overflow-hidden divide-y divide-[var(--border)]">
        <SettingRow
          title={t("splash.langLabel")}
          description={tr ? "Türkçe, English veya sistem dili." : "Turkish, English, or system language."}
          control={
            <MacSelect<LangOption>
              value={settings.lang}
              onChange={(lang) => void updateSettings({ lang })}
              ariaLabel={t("splash.langLabel")}
              options={SUPPORTED_LANGUAGES.map((entry) => ({
                value: entry.code as LangOption,
                label: tr ? entry.labelTr : entry.labelEn,
                icon: <FlagIcon code={entry.code} size={14} />,
              }))}
            />
          }
        />

        <SettingRow
          title={t("settings.autostart")}
          description={t("settings.autostartDesc")}
          control={
            <ToggleSwitch
              checked={Boolean(settings.autostart_enabled)}
              onChange={(autostart_enabled) => void updateSettings({ autostart_enabled })}
              label={t("settings.autostart")}
            />
          }
        />

        <div className="setting-row gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <Text type="label" color="primary">{t("onboard.autoUpdate")}</Text>
              <InfoTip {...getTipCopy("autoUpdate", resolvedLang)} />
            </div>
            <Text type="supporting" color="secondary" display="block" className="mt-0.5">
              {tr ? "Açılışta yeni sürüm kontrolü yapar." : "Checks GitHub Releases at startup."}
            </Text>
          </div>
          <div className="shrink-0">
            <ToggleSwitch
              checked={settings.auto_update_check ?? true}
              onChange={(auto_update_check) => void updateSettings({ auto_update_check })}
              label={t("onboard.autoUpdate")}
            />
          </div>
        </div>

        <div className="px-4 py-3.5 space-y-2.5" data-testid="settings-legal-row">
          <div className="space-y-0.5">
            <Text type="label" color="primary" display="block">
              {t("onboard.termsTitle")}
            </Text>
            <Text type="supporting" color="secondary" display="block" className="leading-relaxed">
              {tr
                ? "Yerel veri saklama, kullanım koşulları ve AI uyarılarını inceleyin."
                : "Review local storage policy, terms of use, and AI disclaimers."}
            </Text>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" label={t("onboard.readPrivacy")} onClick={() => openLegal("privacy")} />
            <Button variant="secondary" size="sm" label={t("onboard.readTerms")} onClick={() => openLegal("terms")} />
            <Button variant="secondary" size="sm" label={tr ? "AI Uyarısı" : "AI Note"} onClick={() => openLegal("ai")} />
          </div>
        </div>

        <UpdateRow />
      </Card>

      <LegalDocsModal open={legalOpen} initialTab={legalTab} onClose={() => setLegalOpen(false)} />
    </div>
  );
}
