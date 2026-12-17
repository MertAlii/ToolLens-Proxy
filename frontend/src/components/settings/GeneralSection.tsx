import { useApp } from "../../lib/theme";
import type { LangOption } from "../../lib/types";
import { FlagIcon, SUPPORTED_LANGUAGES } from "../ui/FlagIcons";
import { MacSelect } from "../ui/MacSelect";
import { SettingRow } from "../ui/Primitives";
import { UpdateRow } from "./UpdateRow";

export function GeneralSection({ onReplayIntro }: { onReplayIntro: () => void }) {
  const { settings, resolvedLang, updateSettings, t } = useApp();
  const tr = resolvedLang === "tr";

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

        <SettingRow
          title={t("settings.replayIntro")}
          description={tr ? "İlk açılış karşılama ekranını tekrar açar." : "Re-open the welcome setup experience."}
          control={
            <button type="button" onClick={onReplayIntro} className="btn-secondary !h-8 !px-3" style={{ fontSize: "var(--text-meta)" }}>
              {tr ? "Tekrar izle" : "Replay"}
            </button>
          }
        />

        <UpdateRow />
      </div>
    </div>
  );
}
