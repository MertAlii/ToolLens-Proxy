import { UI_SCALE_OPTIONS, FONT_SCALE_OPTIONS, useApp, type ReducedMotionOption, type UiScale } from "../../lib/theme";
import type { LangOption, ThemeOption } from "../../lib/types";
import { FlagIcon, SUPPORTED_LANGUAGES } from "../ui/FlagIcons";
import { MacSegmented } from "../ui/MacSegmented";
import { MacSelect } from "../ui/MacSelect";
import { SettingRow } from "../ui/Primitives";
import { ThemePickerCards } from "../ui/ThemePickerCards";

export function AppearanceSection({
  theme,
  onThemeChange,
}: {
  theme: ThemeOption;
  onThemeChange: (next: ThemeOption) => void;
}) {
  const { settings, uiScale, setUiScale, reducedMotion, setReducedMotion, updateSettings, t, resolvedLang } = useApp();
  const tr = resolvedLang === "tr";

  const scaleOptions = UI_SCALE_OPTIONS.map((scale, idx) => {
    const fs = FONT_SCALE_OPTIONS[idx];
    return { value: scale, label: t(`settings.textSize.${fs}`), testId: `font-scale-${fs}` };
  });

  const motionOptions: Array<{ value: ReducedMotionOption; label: string }> = [
    { value: "system", label: t("settings.reducedMotion.system") },
    { value: "on", label: t("settings.reducedMotion.on") },
    { value: "off", label: t("settings.reducedMotion.off") },
  ];

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
          {t("splash.themeLabel")}
        </div>
        <ThemePickerCards value={theme} onChange={onThemeChange} />
      </div>

      <div className="list-group overflow-hidden">
        <SettingRow
          title={t("settings.textSize")}
          description={t("settings.textSizeHint")}
          control={
            <MacSegmented<UiScale>
              value={uiScale}
              onChange={setUiScale}
              ariaLabel={t("settings.textSize")}
              options={scaleOptions}
            />
          }
        />

        <SettingRow
          title={tr ? "Dil" : "Language"}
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
          title={t("settings.reducedMotion")}
          description={t("settings.reducedMotionHint")}
          control={
            <MacSegmented<ReducedMotionOption>
              value={reducedMotion}
              onChange={setReducedMotion}
              ariaLabel={t("settings.reducedMotion")}
              options={motionOptions}
            />
          }
        />
      </div>
    </div>
  );
}
