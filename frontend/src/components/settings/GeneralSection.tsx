import { useApp } from "../../lib/theme";
import type { LangOption } from "../../lib/types";
import { FlagIcon, SUPPORTED_LANGUAGES } from "../ui/FlagIcons";
import { SettingRow } from "../ui/Primitives";
import { UpdateRow } from "./UpdateRow";

export function GeneralSection({
  onReplayIntro,
}: {
  onReplayIntro: () => void;
}) {
  const { settings, resolvedLang, updateSettings, t } = useApp();
  const tr = resolvedLang === "tr";

  return (
    <div className="space-y-4">
      <div>
        <div className="mb-2" style={{ fontSize: "var(--text-meta)", color: "var(--muted)", fontWeight: 500 }}>
          {t("splash.langLabel")}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {SUPPORTED_LANGUAGES.map((entry) => {
            const active = settings.lang === entry.code;
            return (
              <button
                key={entry.code}
                type="button"
                onClick={() => void updateSettings({ lang: entry.code as LangOption })}
                className={`option-card ${active ? "is-selected" : ""}`}
                data-testid={`settings-lang-${entry.code}`}
              >
                <div className="flex items-center gap-2">
                  <FlagIcon code={entry.code} size={15} />
                  <span style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
                    {tr ? entry.labelTr : entry.labelEn}
                  </span>
                </div>
                <span style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>
                  {entry.code === "system" ? (tr ? "İşletim sistemini izle" : "Match OS language") : entry.short}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="list-group overflow-hidden">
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
