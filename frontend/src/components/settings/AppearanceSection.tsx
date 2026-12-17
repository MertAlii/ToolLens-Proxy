import { UI_SCALE_OPTIONS, FONT_SCALE_OPTIONS, useApp, type ReducedMotionOption, type UiScale } from "../../lib/theme";
import type { LangOption, ThemeOption } from "../../lib/types";
import { Segmented, SettingRow } from "../ui/Primitives";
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
    return {
      value: scale,
      label: t(`settings.textSize.${fs}`),
      testId: `font-scale-${fs}`,
    };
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
            <Segmented<UiScale>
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
            <select
              value={settings.lang}
              onChange={(e) => void updateSettings({ lang: e.target.value as LangOption })}
              className="field !h-8 !w-auto min-w-[124px]"
              aria-label={t("splash.langLabel")}
            >
              <option value="system">{t("lang.system")}</option>
              <option value="tr">{t("lang.tr")}</option>
              <option value="en">{t("lang.en")}</option>
            </select>
          }
        />

        <SettingRow
          title={t("settings.reducedMotion")}
          description={t("settings.reducedMotionHint")}
          control={
            <Segmented<ReducedMotionOption>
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
