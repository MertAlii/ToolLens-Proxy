import { motion } from "motion/react";
import { Database, GitCommitHorizontal, Grid2x2 } from "lucide-react";
import { useApp } from "../../lib/theme";
import type {
  BenchmarkCaseRecord,
  BenchmarkDatasetMeta,
  BenchmarkMetrics,
  Verdict,
} from "../../lib/types";
import { SpotlightCard } from "../reactbits/SpotlightCard";
import { GlassSurface } from "../reactbits/GlassSurface";
import { CountUp } from "../reactbits/CountUp";
import { MacSquircleIcon, StatusPill, type StatusTone } from "../ui/Primitives";

function pct(v?: number): string {
  if (typeof v !== "number" || Number.isNaN(v)) return "—";
  return `${(v * 100).toFixed(1)}%`;
}

function ciText(ci?: [number, number]): string {
  if (!ci || ci.length !== 2) return "";
  return `[${(ci[0] * 100).toFixed(1)}%, ${(ci[1] * 100).toFixed(1)}%]`;
}

function verdictTone(v: Verdict | string): StatusTone {
  if (v === "safe") return "safe";
  if (v === "caution") return "caution";
  if (v === "high_risk") return "high";
  if (v === "critical_risk") return "critical";
  return "neutral";
}

export function BenchmarkBreakdown({
  datasets,
  byDataset,
  metrics,
  cases,
  datasetFilter,
  onFilterDataset,
}: {
  datasets: BenchmarkDatasetMeta[];
  byDataset: Record<string, Record<string, unknown>>;
  metrics: BenchmarkMetrics;
  cases: BenchmarkCaseRecord[];
  datasetFilter: string;
  onFilterDataset: (id: string) => void;
}) {
  const { resolvedLang, resolvedReducedMotion, t } = useApp();
  const tr = resolvedLang === "tr";

  const rows = datasets.map((ds) => {
    const stat = byDataset[ds.id];
    const acc =
      typeof stat?.accuracy === "number"
        ? stat.accuracy * 100
        : ds.case_count
          ? 100
          : 0;
    const total = typeof stat?.total === "number" ? stat.total : ds.case_count ?? 0;
    const passed =
      typeof stat?.tp === "number" && typeof stat?.tn === "number"
        ? (stat.tp as number) + (stat.tn as number)
        : total;
    return {
      id: ds.id,
      label: ds.label,
      role: ds.role,
      sha: ds.commit_sha ? ds.commit_sha.slice(0, 7) : "",
      total,
      passed,
      acc,
    };
  });

  const verdictLabel = (v: Verdict | string) => {
    if (v === "safe") return t("verdict.safe");
    if (v === "caution") return t("verdict.caution");
    if (v === "high_risk") return t("verdict.high_risk");
    if (v === "critical_risk") return t("verdict.critical_risk");
    return t("verdict.insufficient_evidence");
  };

  return (
    <div className="space-y-5">
      {/* 2-Column SpotlightCards: Dataset Gradient Progress Bars + 2x2 Confusion Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <SpotlightCard className="lg:col-span-7 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <MacSquircleIcon icon={Database} tone="blue" size={24} />
              <h2 className="m-0" style={{ fontSize: "var(--text-title)", fontWeight: 600, color: "var(--fg)" }}>
                {tr ? "Dış Veri Setleri" : "External Datasets"}
              </h2>
            </div>
            <span className="tabular-num" style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>
              {datasets.length} {tr ? "depo" : "repos"}
            </span>
          </div>

          <div className="space-y-3.5">
            {rows.map((r) => {
              const selected = datasetFilter === r.id;
              const barGrad =
                r.role === "benign"
                  ? "linear-gradient(90deg, #34d399, #10b981)"
                  : r.acc >= 95
                    ? "linear-gradient(90deg, #38a2ff, #007aff)"
                    : "linear-gradient(90deg, #fbbf24, #f59e0b)";
              return (
                <div
                  key={r.id}
                  className="p-2.5 space-y-2 cursor-pointer row-interactive"
                  style={{
                    borderRadius: "var(--r-md)",
                    background: selected ? "var(--accent-soft)" : "var(--subtle)",
                    border: selected ? "1px solid var(--accent)" : "1px solid var(--border)",
                  }}
                  onClick={() => onFilterDataset(selected ? "all" : r.id)}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="truncate"
                        style={{ fontSize: "var(--text-body)", fontWeight: 600, color: "var(--fg)" }}
                      >
                        {r.label}
                      </span>
                      {r.sha && (
                        <span
                          className="inline-flex items-center gap-1 mono-num px-1.5 py-0.5 shrink-0"
                          style={{
                            borderRadius: "var(--r-xs)",
                            background: "var(--surface)",
                            border: "1px solid var(--border)",
                            fontSize: "var(--text-caption)",
                            color: "var(--muted)",
                          }}
                        >
                          <GitCommitHorizontal className="w-3 h-3" />
                          {r.sha}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0 tabular-num">
                      <StatusPill
                        tone={r.acc >= 95 ? "safe" : "caution"}
                        label={`${r.acc.toFixed(0)}%`}
                      />
                      <span style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>
                        {r.passed}/{r.total}
                      </span>
                    </div>
                  </div>

                  <div
                    className="w-full h-2 overflow-hidden"
                    style={{ borderRadius: "var(--r-full)", background: "var(--surface)" }}
                  >
                    <motion.div
                      initial={resolvedReducedMotion ? false : { width: 0 }}
                      animate={{ width: `${Math.max(4, Math.min(100, r.acc))}%` }}
                      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                      style={{
                        height: "100%",
                        background: barGrad,
                        borderRadius: "var(--r-full)",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </SpotlightCard>

        {/* Sleek macOS 2x2 Confusion Matrix SpotlightCard */}
        <SpotlightCard className="lg:col-span-5 p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <MacSquircleIcon icon={Grid2x2} tone="violet" size={24} />
              <h2 className="m-0" style={{ fontSize: "var(--text-title)", fontWeight: 600, color: "var(--fg)" }}>
                {tr ? "Karışıklık Matrisi" : "Confusion Matrix"}
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                { key: "TP", label: tr ? "Doğru Pozitif" : "True Positive", val: metrics.tp, tone: "var(--safe)", bg: "var(--safe-bg)" },
                { key: "FN", label: tr ? "Yanlış Negatif" : "False Negative", val: metrics.fn, tone: metrics.fn > 0 ? "var(--caution)" : "var(--muted)", bg: "var(--subtle)" },
                { key: "FP", label: tr ? "Yanlış Pozitif" : "False Positive", val: metrics.fp, tone: metrics.fp > 0 ? "var(--critical)" : "var(--safe)", bg: metrics.fp > 0 ? "var(--critical-bg)" : "var(--subtle)" },
                { key: "TN", label: tr ? "Doğru Negatif" : "True Negative", val: metrics.tn, tone: "var(--accent)", bg: "var(--info-bg)" },
              ].map((cell) => (
                <div
                  key={cell.key}
                  className="p-3.5 space-y-1"
                  style={{
                    borderRadius: "var(--r-md)",
                    background: cell.bg,
                    border: "1px solid var(--border)",
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="mono-num" style={{ fontSize: "var(--text-caption)", color: "var(--muted)", fontWeight: 600 }}>
                      {cell.key}
                    </span>
                  </div>
                  <div style={{ fontSize: "1.55rem", fontWeight: 600, color: cell.tone, lineHeight: 1.1 }}>
                    <CountUp to={cell.val} />
                  </div>
                  <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>
                    {cell.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div
            className="pt-3 space-y-1.5 tabular-num"
            style={{ borderTop: "1px solid var(--border)", fontSize: "var(--text-meta)", color: "var(--muted)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <span>{t("bench.precision")} 95% CI</span>
              <span style={{ color: "var(--fg)", fontWeight: 500 }}>
                {pct(metrics.precision)} {ciText(metrics.precision_ci)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>{t("bench.recall")} 95% CI</span>
              <span style={{ color: "var(--fg)", fontWeight: 500 }}>
                {pct(metrics.recall)} {ciText(metrics.recall_ci)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>{t("bench.fpr")} 95% CI</span>
              <span style={{ color: "var(--fg)", fontWeight: 500 }}>
                {pct(metrics.fpr)} {ciText(metrics.fpr_ci)}
              </span>
            </div>
          </div>
        </SpotlightCard>
      </div>

      {/* Filterable Case Results GlassSurface Table */}
      <GlassSurface radius={18} className="overflow-hidden">
        <div
          className="px-4 py-3 flex flex-wrap items-center justify-between gap-2"
          style={{ borderBottom: "1px solid var(--border)" }}
        >
          <h2 className="m-0 tabular-num" style={{ fontSize: "var(--text-title)", fontWeight: 600, color: "var(--fg)" }}>
            {t("bench.cases")} ({cases.length})
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onFilterDataset("all")}
              className={datasetFilter === "all" ? "btn-primary !h-7 !px-2.5" : "btn-secondary !h-7 !px-2.5"}
              style={{ fontSize: "var(--text-caption)" }}
            >
              {t("skills.all")}
            </button>
            {datasets.map((ds) => (
              <button
                key={ds.id}
                type="button"
                onClick={() => onFilterDataset(ds.id)}
                className={datasetFilter === ds.id ? "btn-primary !h-7 !px-2.5 mono-num" : "btn-secondary !h-7 !px-2.5 mono-num"}
                style={{ fontSize: "var(--text-caption)" }}
              >
                {ds.id}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse" style={{ fontSize: "var(--text-body)" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border)", color: "var(--muted)", fontSize: "var(--text-caption)" }}>
                <th className="py-2.5 px-4 font-semibold">{tr ? "Vaka" : "Case"}</th>
                <th className="py-2.5 px-2 font-semibold">{tr ? "Dil" : "Lang"}</th>
                <th className="py-2.5 px-2 font-semibold">{tr ? "Sonuç" : "Outcome"}</th>
                <th className="py-2.5 px-2 font-semibold">{tr ? "Karar" : "Verdict"}</th>
                <th className="py-2.5 px-2 font-semibold text-right">{tr ? "Puan" : "Score"}</th>
                <th className="py-2.5 px-4 font-semibold text-right">{tr ? "Süre" : "Time"}</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((c) => {
                const ok = c.outcome === "TP" || c.outcome === "TN";
                return (
                  <tr key={c.case_id} className="row-interactive" style={{ borderBottom: "1px solid var(--border)" }}>
                    <td className="py-2.5 px-4">
                      <div className="mono-num" style={{ fontSize: "var(--text-meta)", fontWeight: 500, color: "var(--fg)" }}>
                        {c.case_id}
                      </div>
                      {c.rule_ids.length > 0 && (
                        <div className="mono-num truncate max-w-[320px]" style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>
                          {c.rule_ids.slice(0, 4).join(", ")}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-2 mono-num" style={{ color: "var(--muted)", fontSize: "var(--text-caption)" }}>
                      {c.language}
                    </td>
                    <td className="py-2.5 px-2">
                      <StatusPill tone={ok ? "safe" : "critical"} label={c.outcome} />
                    </td>
                    <td className="py-2.5 px-2">
                      <StatusPill tone={verdictTone(c.verdict)} label={verdictLabel(c.verdict)} />
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-num" style={{ color: "var(--fg)", fontWeight: 500 }}>
                      {c.score === null ? "—" : c.score.toFixed(1)}
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-num" style={{ color: "var(--muted)", fontSize: "var(--text-meta)" }}>
                      {Math.round(c.duration_ms)} ms
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </GlassSurface>
    </div>
  );
}
