import { useApp } from "../../lib/theme";
import { StatusDot } from "../ui/Primitives";

export function SkillsSummaryBar({
  total,
  safe,
  caution,
  critical,
  cachedCount,
}: {
  total: number;
  safe: number;
  caution: number;
  critical: number;
  cachedCount?: number;
}) {
  const { resolvedLang, t } = useApp();
  const tr = resolvedLang === "tr";
  const risky = caution + critical;
  const denom = Math.max(1, total);

  return (
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="m-0 tabular-num" style={{ fontSize: "var(--text-title)", color: "var(--fg)", fontWeight: 500 }}>
          {tr
            ? `${risky} öğe dikkat istiyor. ${safe} öğe güvenli.`
            : `${risky} items need attention. ${safe} items are safe.`}
        </p>
        {typeof cachedCount === "number" && (
          <span
            className="tabular-num"
            style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}
            data-testid="skills-cache-pill"
          >
            {t("skills.cacheLabel")}: {cachedCount} {t("skills.unchanged")}
          </span>
        )}
      </div>

      {/* Single 6px proportional distribution bar */}
      <div
        className="w-full h-[6px] flex overflow-hidden"
        style={{ borderRadius: "var(--r-full)", background: "var(--subtle)" }}
        aria-hidden="true"
      >
        {safe > 0 && <div style={{ width: `${(safe / denom) * 100}%`, background: "var(--safe)" }} />}
        {caution > 0 && <div style={{ width: `${(caution / denom) * 100}%`, background: "var(--caution)" }} />}
        {critical > 0 && <div style={{ width: `${(critical / denom) * 100}%`, background: "var(--critical)" }} />}
      </div>

      <div className="flex flex-wrap items-center gap-5 tabular-num">
        <StatusDot tone="safe" label={`${t("verdict.safe")} ${safe}`} />
        <StatusDot tone="caution" label={`${t("verdict.caution")} ${caution}`} />
        <StatusDot tone="critical" label={`${tr ? "Kritik" : "Critical"} ${critical}`} />
      </div>
    </section>
  );
}
