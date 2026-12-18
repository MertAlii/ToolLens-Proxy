import { useState } from "react";
import { useApp } from "../../lib/theme";
import { getTipCopy } from "../../lib/tipCopy";
import type { LangOption } from "../../lib/types";
import { LegalDocsModal, type LegalTab } from "../legal/LegalDocsModal";
import { FlagIcon, SUPPORTED_LANGUAGES } from "../ui/FlagIcons";
import { InfoTip } from "../ui/InfoTip";
import { MacSelect } from "../ui/MacSelect";
import { SettingRow, ToggleSwitch } from "../ui/Primitives";
import { UpdateRow } from "./UpdateRow";

export function GeneralSection({ onReplayIntro }: { onReplayIntro: () => void }) {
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
      <div className="list-group overflow-hidden">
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

        <div className="setting-row">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
                {t("onboard.autoUpdate")}
              </span>
              <InfoTip {...getTipCopy("autoUpdate", resolvedLang)} />
            </div>
            <div className="mt-0.5" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
              {tr ? "Açılışta yeni sürüm kontrolü yapar." : "Checks GitHub Releases at startup."}
            </div>
          </div>
          <div className="shrink-0">
            <ToggleSwitch
              checked={settings.auto_update_check ?? true}
              onChange={(auto_update_check) => void updateSettings({ auto_update_check })}
              label={t("onboard.autoUpdate")}
            />
          </div>
        </div>

        <SettingRow
          title={t("onboard.termsTitle")}
          description={tr ? "Yerel veri saklama ve sorumluluk kapsamını inceleyin." : "Review local storage policy and liability terms."}
          control={
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" onClick={() => openLegal("privacy")} className="btn-secondary !h-8 !px-2.5 text-[12px]">
                {t("onboard.readPrivacy")}
              </button>
              <button type="button" onClick={() => openLegal("terms")} className="btn-secondary !h-8 !px-2.5 text-[12px]">
                {t("onboard.readTerms")}
              </button>
            </div>
          }
        />

        <SettingRow
          title={t("settings.replayIntro")}
          description={tr ? "İlk açılış karşılama ekranını tekrar açar." : "Re-open the welcome setup experience."}
          control={
            <button type="button" onClick={onReplayIntro} className="btn-secondary !h-8 !px-3 text-[12px]">
              {tr ? "Tekrar izle" : "Replay"}
            </button>
          }
        />

        <UpdateRow />
      </div>

      <LegalDocsModal open={legalOpen} initialTab={legalTab} onClose={() => setLegalOpen(false)} />
    </div>
  );
}
