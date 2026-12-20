import { Card, Text } from "@astryxdesign/core";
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
      <div className="space-y-2.5">
        <Text type="label" color="primary" display="block" className="text-center">
          {t("splash.themeLabel")}
        </Text>
        <div className="w-full flex justify-center max-w-full overflow-x-auto mac-scroll pb-1">
          <ThemePickerCards value={theme} onChange={onThemeChange} />
        </div>
      </div>

      <Card padding={0} className="overflow-hidden divide-y divide-[var(--border)]">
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
      </Card>
    </div>
  );
}
