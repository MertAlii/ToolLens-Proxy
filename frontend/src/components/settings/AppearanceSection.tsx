import { FONT_SCALE_OPTIONS, useApp } from "../../lib/theme";
import type { ThemeOption } from "../../lib/types";
import { ThemePickerCards } from "../ui/ThemePickerCards";

export function AppearanceSection({
  theme,
  onThemeChange,
}: {
  theme: ThemeOption;
  onThemeChange: (next: ThemeOption) => void;
}) {
  const { fontScale, setFontScale, t } = useApp();

  return (
    <div className="space-y-5">
      <ThemePickerCards value={theme} onChange={onThemeChange} />

      <div
        className="rounded-[11px] p-4 space-y-3"
        style={{ background: "var(--bg-subtle)", border: "1px solid var(--border)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[13px]" style={{ fontWeight: 600, color: "var(--ink-strong)" }}>
              {t("settings.textSize")}
            </div>
            <div className="text-xs" style={{ color: "var(--ink-secondary)" }}>
              {t("settings.textSizeHint")}
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              disabled={fontScale <= FONT_SCALE_OPTIONS[0]}
              onClick={() => {
                const idx = FONT_SCALE_OPTIONS.indexOf(fontScale);
                if (idx > 0) setFontScale(FONT_SCALE_OPTIONS[idx - 1]);
              }}
              className="btn-secondary !h-7 !px-2.5 !text-xs mono-num"
              aria-label="Decrease text size"
              data-testid="font-scale-dec"
            >
              A-
            </button>
            <span className="mono-num text-xs px-1.5" style={{ color: "var(--ink-strong)", fontWeight: 600 }}>
              {fontScale}%
            </span>
            <button
              type="button"
              disabled={fontScale >= FONT_SCALE_OPTIONS[FONT_SCALE_OPTIONS.length - 1]}
              onClick={() => {
                const idx = FONT_SCALE_OPTIONS.indexOf(fontScale);
                if (idx < FONT_SCALE_OPTIONS.length - 1) setFontScale(FONT_SCALE_OPTIONS[idx + 1]);
              }}
              className="btn-secondary !h-7 !px-2.5 !text-xs mono-num"
              aria-label="Increase text size"
              data-testid="font-scale-inc"
            >
              A+
            </button>
          </div>
        </div>

        <div className="tabs-track w-full grid grid-cols-4" role="radiogroup" aria-label={t("settings.textSize")}>
          {FONT_SCALE_OPTIONS.map((scale) => (
            <button
              key={scale}
              type="button"
              role="radio"
              aria-checked={fontScale === scale}
              onClick={() => setFontScale(scale)}
              className={`seg-btn ${fontScale === scale ? "is-active" : ""}`}
              data-testid={`font-scale-${scale}`}
            >
              {t(`settings.textSize.${scale}`)}
            </button>
          ))}
        </div>

        <div
          className="rounded-[9px] px-3 py-2 text-[0.875rem]"
          style={{ background: "var(--bg-panel)", border: "1px solid var(--border)", color: "var(--ink-secondary)" }}
        >
          {t("settings.textPreview")}
        </div>
      </div>
    </div>
  );
}
