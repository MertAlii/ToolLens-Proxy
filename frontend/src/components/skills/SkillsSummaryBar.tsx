import { AlertTriangle, ShieldAlert, ShieldCheck } from "lucide-react";
import { useApp } from "../../lib/theme";
import { SpotlightCard } from "../reactbits/SpotlightCard";
import { CountUp } from "../reactbits/CountUp";
import { MacSquircleIcon, StatusPill } from "../ui/Primitives";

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

  const safePct = (safe / denom) * 100;
  const cautionPct = (caution / denom) * 100;
  const criticalPct = (critical / denom) * 100;

  const headline =
    total === 0
      ? tr
        ? "Henüz yerel eklenti veya skill bulunmadı"
        : "No local skills or plugins found yet"
      : risky === 0
        ? tr
          ? `Tüm öğeler temiz · ${safe} güvenli`
          : `Everything looks clean · ${safe} safe`
        : tr
          ? `${risky} öğe kontrol gerektiriyor · ${safe} güvenli`
          : `${risky} items to review · ${safe} safe`;

  return (
    <SpotlightCard className="p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p
            className="m-0 tabular-num"
            style={{ fontSize: "var(--text-title)", color: "var(--fg)", fontWeight: 600 }}
          >
            {headline}
          </p>
          <p className="m-0 mt-0.5" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
            {tr
              ? `Bu bilgisayardaki ${total} yerel skill, hook, eklenti ve kural tarandı.`
              : `Checked ${total} local skills, hooks, plugins, and rules on this machine.`}
          </p>
        </div>

        {typeof cachedCount === "number" && (
          <div data-testid="skills-cache-pill">
            <StatusPill
              tone="safe"
              label={`${t("skills.cacheLabel")}: ${cachedCount} ${t("skills.unchanged")}`}
            />
          </div>
        )}
      </div>

      {/* 3 CountUp Metric Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div
          className="px-3.5 py-3 flex items-center gap-3"
          style={{
            borderRadius: "var(--r-md)",
            background: "var(--subtle)",
            border: "1px solid var(--border)",
          }}
        >
          <MacSquircleIcon icon={ShieldCheck} tone="emerald" size={28} />
          <div className="min-w-0">
            <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)", fontWeight: 500 }}>
              {t("verdict.safe")}
            </div>
            <div style={{ fontSize: "1.35rem", fontWeight: 600, color: "var(--fg)", lineHeight: 1.15 }}>
              <CountUp to={safe} />
            </div>
          </div>
        </div>

        <div
          className="px-3.5 py-3 flex items-center gap-3"
          style={{
            borderRadius: "var(--r-md)",
            background: "var(--subtle)",
            border: "1px solid var(--border)",
          }}
        >
          <MacSquircleIcon icon={AlertTriangle} tone="amber" size={28} />
          <div className="min-w-0">
            <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)", fontWeight: 500 }}>
              {t("verdict.caution")}
            </div>
            <div style={{ fontSize: "1.35rem", fontWeight: 600, color: "var(--fg)", lineHeight: 1.15 }}>
              <CountUp to={caution} />
            </div>
          </div>
        </div>

        <div
          className="px-3.5 py-3 flex items-center gap-3"
          style={{
            borderRadius: "var(--r-md)",
            background: "var(--subtle)",
            border: "1px solid var(--border)",
          }}
        >
          <MacSquircleIcon icon={ShieldAlert} tone="crimson" size={28} />
          <div className="min-w-0">
            <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)", fontWeight: 500 }}>
              {tr ? "Kritik" : "Critical"}
            </div>
            <div style={{ fontSize: "1.35rem", fontWeight: 600, color: "var(--fg)", lineHeight: 1.15 }}>
              <CountUp to={critical} />
            </div>
          </div>
        </div>
      </div>

      {/* Multi-segment rounded distribution bar using pure semantic theme tokens */}
      <div className="space-y-2">
        <div
          className="w-full h-2 flex overflow-hidden p-[1px] gap-[2px]"
          style={{
            borderRadius: "var(--r-full)",
            background: "var(--subtle)",
            border: "1px solid var(--border)",
          }}
          aria-hidden="true"
        >
          {safe > 0 && (
            <div
              style={{
                width: `${safePct}%`,
                borderRadius: "var(--r-full)",
                background: "var(--safe)",
              }}
            />
          )}
          {caution > 0 && (
            <div
              style={{
                width: `${cautionPct}%`,
                borderRadius: "var(--r-full)",
                background: "var(--caution)",
              }}
            />
          )}
          {critical > 0 && (
            <div
              style={{
                width: `${criticalPct}%`,
                borderRadius: "var(--r-full)",
                background: "var(--critical)",
              }}
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusPill tone="safe" label={`${t("verdict.safe")} · ${safe}`} />
          <StatusPill tone="caution" label={`${t("verdict.caution")} · ${caution}`} />
          <StatusPill tone="critical" label={`${tr ? "Kritik" : "Critical"} · ${critical}`} />
        </div>
      </div>
    </SpotlightCard>
  );
}
