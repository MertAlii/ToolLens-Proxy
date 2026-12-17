import { useApp } from "../../lib/theme";
import type {
  BenchmarkCaseRecord,
  BenchmarkDatasetMeta,
  BenchmarkMetrics,
  Verdict,
} from "../../lib/types";
import { StatusDot, type StatusTone } from "../ui/Primitives";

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
  const { resolvedLang, t } = useApp();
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
      belowTarget: total > 0 && acc < 95,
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
    <div className="space-y-7">
      {/* Two borderless hairline columns: Monochrome Dataset Bars + Confusion Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
        {/* Left: Dataset / Category Accuracy Bars (monochrome --fg @ 80% ONLY) */}
        <section className="lg:col-span-7 min-w-0 space-y-3">
          <div className="pb-2" style={{ borderBottom: "1px solid var(--border)" }}>
            <h2 className="m-0" style={{ fontSize: "var(--text-title)", fontWeight: 600, color: "var(--fg)" }}>
              {tr ? "Veri seti bazında" : "By dataset"}
            </h2>
          </div>

          <div className="space-y-3">
            {rows.map((r) => (
              <div key={r.id} className="space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => onFilterDataset(datasetFilter === r.id ? "all" : r.id)}
                      className="border-0 bg-transparent p-0 cursor-pointer text-left truncate"
                      style={{
                        fontSize: "var(--text-body)",
                        fontWeight: datasetFilter === r.id ? 600 : 500,
                        color: "var(--fg)",
                      }}
                    >
                      {r.label}
                    </button>
                    {r.sha && (
                      <span className="mono-num shrink-0" style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>
                        {r.sha}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0 tabular-num">
                    {r.belowTarget ? (
                      <StatusDot tone="caution" label={`${r.acc.toFixed(0)}%`} />
                    ) : (
                      <span style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
                        {r.total > 0 ? `${r.acc.toFixed(0)}%` : "—"}
                      </span>
                    )}
                    <span style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                      {r.passed}/{r.total}
                    </span>
                  </div>
                </div>

                {/* Monochrome --fg @ 80% bar — NEVER colored */}
                <div
                  className="w-full h-[6px] overflow-hidden"
                  style={{ borderRadius: "var(--r-full)", background: "var(--subtle)" }}
                >
                  <div
                    style={{
                      width: `${Math.max(0, Math.min(100, r.acc))}%`,
                      height: "100%",
                      background: "var(--fg)",
                      opacity: 0.8,
                      borderRadius: "var(--r-full)",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Right: Confusion Matrix (borderless hairline 2x2) */}
        <section className="lg:col-span-5 min-w-0 space-y-3">
          <div className="pb-2" style={{ borderBottom: "1px solid var(--border)" }}>
            <h2 className="m-0" style={{ fontSize: "var(--text-title)", fontWeight: 600, color: "var(--fg)" }}>
              {tr ? "Karışıklık matrisi" : "Confusion matrix"}
            </h2>
          </div>

          <table className="w-full border-collapse tabular-num" style={{ fontSize: "var(--text-body)" }}>
            <thead>
              <tr style={{ color: "var(--muted)", fontSize: "var(--text-meta)" }}>
                <th className="py-2 pr-3 text-left font-medium" />
                <th className="py-2 px-3 text-right font-medium">{tr ? "Tahmin +" : "Pred +"}</th>
                <th className="py-2 pl-3 text-right font-medium">{tr ? "Tahmin −" : "Pred −"}</th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ borderTop: "1px solid var(--border)" }}>
                <td className="py-2.5 pr-3" style={{ color: "var(--muted)", fontSize: "var(--text-meta)", fontWeight: 500 }}>
                  {tr ? "Gerçek +" : "Actual +"}
                </td>
                <td className="py-2.5 px-3 text-right" style={{ fontWeight: 600, color: "var(--fg)" }}>
                  {metrics.tp}
                </td>
                <td className="py-2.5 pl-3 text-right" style={{ fontWeight: 500, color: metrics.fn > 0 ? "var(--caution)" : "var(--muted)" }}>
                  {metrics.fn}
                </td>
              </tr>
              <tr style={{ borderTop: "1px solid var(--border)" }}>
                <td className="py-2.5 pr-3" style={{ color: "var(--muted)", fontSize: "var(--text-meta)", fontWeight: 500 }}>
                  {tr ? "Gerçek −" : "Actual −"}
                </td>
                <td className="py-2.5 px-3 text-right" style={{ fontWeight: 500, color: metrics.fp > 0 ? "var(--critical)" : "var(--muted)" }}>
                  {metrics.fp}
                </td>
                <td className="py-2.5 pl-3 text-right" style={{ fontWeight: 600, color: "var(--fg)" }}>
                  {metrics.tn}
                </td>
              </tr>
            </tbody>
          </table>

          <div
            className="pt-2.5 space-y-1 tabular-num"
            style={{ borderTop: "1px solid var(--border)", fontSize: "var(--text-meta)", color: "var(--muted)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <span>{t("bench.precision")} 95% CI</span>
              <span>{pct(metrics.precision)} {ciText(metrics.precision_ci)}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>{t("bench.recall")} 95% CI</span>
              <span>{pct(metrics.recall)} {ciText(metrics.recall_ci)}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>{t("bench.fpr")} 95% CI</span>
              <span>{pct(metrics.fpr)} {ciText(metrics.fpr_ci)}</span>
            </div>
          </div>
        </section>
      </div>

      {/* Compact Borderless Case Results Table */}
      <section className="space-y-3">
        <div
          className="flex flex-wrap items-center justify-between gap-2 pb-2"
          style={{ borderBottom: "1px solid var(--border)" }}
        >
          <h2 className="m-0 tabular-num" style={{ fontSize: "var(--text-title)", fontWeight: 600, color: "var(--fg)" }}>
            {t("bench.cases")} ({cases.length})
          </h2>
          <div className="flex flex-wrap items-center gap-3" style={{ fontSize: "var(--text-meta)" }}>
            <button
              type="button"
              onClick={() => onFilterDataset("all")}
              className="border-0 bg-transparent p-0 cursor-pointer"
              style={{
                color: datasetFilter === "all" ? "var(--fg)" : "var(--muted)",
                fontWeight: datasetFilter === "all" ? 600 : 400,
              }}
            >
              {t("skills.all")}
            </button>
            {datasets.map((ds) => (
              <button
                key={ds.id}
                type="button"
                onClick={() => onFilterDataset(ds.id)}
                className="border-0 bg-transparent p-0 cursor-pointer mono-num"
                style={{
                  color: datasetFilter === ds.id ? "var(--fg)" : "var(--muted)",
                  fontWeight: datasetFilter === ds.id ? 600 : 400,
                }}
              >
                {ds.id}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse" style={{ fontSize: "var(--text-body)" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border)", color: "var(--muted)", fontSize: "var(--text-meta)" }}>
                <th className="py-2 pr-3 font-medium">{tr ? "Vaka" : "Case"}</th>
                <th className="py-2 px-2 font-medium">{tr ? "Dil" : "Lang"}</th>
                <th className="py-2 px-2 font-medium">{tr ? "Sonuç" : "Outcome"}</th>
                <th className="py-2 px-2 font-medium">{tr ? "Karar" : "Verdict"}</th>
                <th className="py-2 px-2 font-medium text-right">{tr ? "Puan" : "Score"}</th>
                <th className="py-2 pl-2 font-medium text-right">{tr ? "Süre" : "Time"}</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((c) => {
                const ok = c.outcome === "TP" || c.outcome === "TN";
                return (
                  <tr key={c.case_id} className="row-interactive" style={{ borderBottom: "1px solid var(--border)" }}>
                    <td className="py-2 pr-3">
                      <div className="mono-num" style={{ fontSize: "var(--text-meta)", fontWeight: 500, color: "var(--fg)" }}>
                        {c.case_id}
                      </div>
                      {c.rule_ids.length > 0 && (
                        <div className="mono-num truncate max-w-[340px]" style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>
                          {c.rule_ids.slice(0, 4).join(", ")}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-2" style={{ color: "var(--muted)", fontSize: "var(--text-meta)" }}>
                      {c.language}
                    </td>
                    <td className="py-2 px-2">
                      <StatusDot tone={ok ? "safe" : "critical"} label={c.outcome} />
                    </td>
                    <td className="py-2 px-2">
                      <StatusDot tone={verdictTone(c.verdict)} label={verdictLabel(c.verdict)} />
                    </td>
                    <td className="py-2 px-2 text-right tabular-num" style={{ color: "var(--fg)" }}>
                      {c.score === null ? "—" : c.score.toFixed(1)}
                    </td>
                    <td className="py-2 pl-2 text-right tabular-num" style={{ color: "var(--muted)", fontSize: "var(--text-meta)" }}>
                      {Math.round(c.duration_ms)} ms
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
