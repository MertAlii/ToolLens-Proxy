import { motion } from "motion/react";
import { Database, ExternalLink, GitCommitHorizontal, Grid2x2 } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { BenchmarkMetrics } from "../../lib/types";
import { SpotlightCard } from "../reactbits/SpotlightCard";
import { CountUp } from "../reactbits/CountUp";
import { MacSquircleIcon, StatusPill } from "../ui/Primitives";
import {
  BenchmarkCasesTable,
  type EnrichedCaseRecord,
  type EnrichedDatasetMeta,
  type OutcomeFilter,
} from "./BenchmarkCasesTable";

function pct(v?: number): string {
  if (typeof v !== "number" || Number.isNaN(v)) return "—";
  return `${(v * 100).toFixed(1)}%`;
}

function ciText(ci?: [number, number]): string {
  if (!ci || ci.length !== 2) return "";
  return `[${(ci[0] * 100).toFixed(1)}%, ${(ci[1] * 100).toFixed(1)}%]`;
}

function datasetUrl(ds: EnrichedDatasetMeta): string {
  if (ds.source_url && ds.source_url.trim()) return ds.source_url.trim();
  if (ds.repo_url && ds.repo_url.trim()) return ds.repo_url.replace(/\.git$/, "");
  return "";
}

export function BenchmarkBreakdown({
  datasets,
  byDataset,
  metrics,
  cases,
  datasetFilter,
  onFilterDataset,
  outcomeFilter,
  onFilterOutcome,
}: {
  datasets: EnrichedDatasetMeta[];
  byDataset: Record<string, Record<string, unknown>>;
  metrics: BenchmarkMetrics;
  cases: EnrichedCaseRecord[];
  datasetFilter: string;
  onFilterDataset: (id: string) => void;
  outcomeFilter: OutcomeFilter;
  onFilterOutcome: (outcome: OutcomeFilter) => void;
}) {
  const { resolvedLang, resolvedReducedMotion, t } = useApp();
  const tr = resolvedLang === "tr";

  const rows = datasets.map((ds) => {
    const stat = byDataset[ds.id];
    const isSynced = !(
      ds.synced === false ||
      ds.status === "missing" ||
      (ds as { present?: boolean }).present === false
    );
    const total = typeof stat?.total === "number" ? stat.total : ds.case_count ?? 0;
    const acc = !isSynced
      ? 0
      : typeof stat?.accuracy === "number"
        ? stat.accuracy * 100
        : total > 0
          ? 100
          : 0;
    const passed =
      typeof stat?.tp === "number" && typeof stat?.tn === "number"
        ? (stat.tp as number) + (stat.tn as number)
        : total;
    const desc = tr
      ? ds.description_tr || ds.description_en || ""
      : ds.description_en || ds.description_tr || "";
    return {
      id: ds.id,
      label: ds.label,
      role: ds.role,
      isSynced,
      sha: ds.commit_sha ? ds.commit_sha.slice(0, 7) : "",
      url: datasetUrl(ds),
      description: desc,
      total,
      passed,
      acc,
    };
  });

  const matrixCells: Array<{
    key: "TP" | "FN" | "FP" | "TN";
    label: string;
    val: number;
    tone: string;
    bg: string;
  }> = [
    {
      key: "TP",
      label: tr ? "Doğru Pozitif" : "True Positive",
      val: metrics.tp,
      tone: "var(--safe)",
      bg: "var(--safe-bg)",
    },
    {
      key: "FN",
      label: tr ? "Yanlış Negatif" : "False Negative",
      val: metrics.fn,
      tone: metrics.fn > 0 ? "var(--caution)" : "var(--muted)",
      bg: metrics.fn > 0 ? "var(--caution-bg)" : "var(--subtle)",
    },
    {
      key: "FP",
      label: tr ? "Yanlış Pozitif" : "False Positive",
      val: metrics.fp,
      tone: metrics.fp > 0 ? "var(--critical)" : "var(--safe)",
      bg: metrics.fp > 0 ? "var(--critical-bg)" : "var(--subtle)",
    },
    {
      key: "TN",
      label: tr ? "Doğru Negatif" : "True Negative",
      val: metrics.tn,
      tone: "var(--accent)",
      bg: "var(--info-bg)",
    },
  ];

  return (
    <div className="space-y-5">
      {/* 2-Column SpotlightCards: External Datasets + 2x2 Confusion Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <SpotlightCard className="lg:col-span-7 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <MacSquircleIcon icon={Database} tone="blue" size={24} />
              <h2
                className="m-0"
                style={{ fontSize: "var(--text-title)", fontWeight: 600, color: "var(--fg)" }}
              >
                {tr ? "Dış Veri Setleri" : "External Datasets"}
              </h2>
            </div>
            <span className="tabular-num" style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>
              {datasets.length} {tr ? "depo" : "repos"}
            </span>
          </div>

          <div className="space-y-3">
            {rows.map((r) => {
              const selected = datasetFilter === r.id;
              const barColor =
                r.role === "benign"
                  ? "var(--safe)"
                  : r.acc >= 95
                    ? "var(--accent)"
                    : "var(--caution)";
              return (
                <div
                  key={r.id}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onFilterDataset(selected ? "all" : r.id);
                    }
                  }}
                  className="p-3 space-y-2 cursor-pointer row-interactive"
                  style={{
                    borderRadius: "var(--r-md)",
                    background: selected ? "var(--accent-soft)" : "var(--subtle)",
                    border: selected ? "1px solid var(--accent)" : "1px solid var(--border)",
                  }}
                  onClick={() => onFilterDataset(selected ? "all" : r.id)}
                  data-testid={`benchmark-dataset-${r.id}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className="break-words"
                        style={{ fontSize: "var(--text-body)", fontWeight: 600, color: "var(--fg)" }}
                      >
                        {r.label}
                      </span>
                      <StatusPill
                        tone={r.role === "benign" ? "safe" : "caution"}
                        label={
                          r.role === "benign"
                            ? tr ? "Güvenli" : "Benign"
                            : tr ? "Zafiyetli" : "Vulnerable"
                        }
                      />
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
                      {r.url && (
                        <a
                          href={r.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="btn-ghost !h-6 !px-2 inline-flex items-center gap-1"
                          style={{
                            fontSize: "var(--text-caption)",
                            color: "var(--accent)",
                            borderRadius: "var(--r-full)",
                          }}
                        >
                          GitHub
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {r.isSynced ? (
                        <>
                          <StatusPill
                            tone={r.acc >= 95 ? "safe" : "caution"}
                            label={`${r.acc.toFixed(0)}%`}
                          />
                          <span style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>
                            {r.passed}/{r.total}
                          </span>
                        </>
                      ) : (
                        <StatusPill
                          tone="neutral"
                          label={tr ? "Eşitlenmedi" : "Not synced"}
                        />
                      )}
                    </div>
                  </div>

                  {r.description && (
                    <p
                      className="m-0 leading-snug"
                      style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}
                    >
                      {r.description}
                    </p>
                  )}

                  <div
                    className="w-full h-1.5 overflow-hidden"
                    style={{ borderRadius: "var(--r-full)", background: "var(--surface)" }}
                  >
                    <motion.div
                      initial={resolvedReducedMotion ? false : { width: 0 }}
                      animate={{ width: r.isSynced ? `${Math.max(4, Math.min(100, r.acc))}%` : "0%" }}
                      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                      style={{
                        height: "100%",
                        background: barColor,
                        borderRadius: "var(--r-full)",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </SpotlightCard>

        {/* Interactive 2x2 Confusion Matrix SpotlightCard */}
        <SpotlightCard className="lg:col-span-5 p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <MacSquircleIcon icon={Grid2x2} tone="violet" size={24} />
                <h2
                  className="m-0"
                  style={{ fontSize: "var(--text-title)", fontWeight: 600, color: "var(--fg)" }}
                >
                  {tr ? "Karışıklık Matrisi" : "Confusion Matrix"}
                </h2>
              </div>
              {outcomeFilter !== "all" && (
                <button
                  type="button"
                  onClick={() => onFilterOutcome("all")}
                  className="btn-ghost !h-6 !px-2"
                  style={{ fontSize: "var(--text-caption)" }}
                >
                  {tr ? "Filtreyi temizle" : "Clear filter"}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {matrixCells.map((cell) => {
                const active = outcomeFilter === cell.key;
                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() => onFilterOutcome(active ? "all" : cell.key)}
                    className="p-3.5 space-y-1 text-left cursor-pointer row-interactive"
                    style={{
                      borderRadius: "var(--r-md)",
                      background: cell.bg,
                      border: active ? "1px solid var(--accent)" : "1px solid var(--border)",
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="mono-num"
                        style={{ fontSize: "var(--text-caption)", color: "var(--muted)", fontWeight: 600 }}
                      >
                        {cell.key}
                      </span>
                    </div>
                    <div style={{ fontSize: "1.55rem", fontWeight: 600, color: cell.tone, lineHeight: 1.1 }}>
                      <CountUp to={cell.val} />
                    </div>
                    <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>
                      {cell.label}
                    </div>
                  </button>
                );
              })}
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

      {/* Filterable Professor-Readable Case Results Table */}
      <BenchmarkCasesTable
        datasets={datasets}
        cases={cases}
        datasetFilter={datasetFilter}
        onFilterDataset={onFilterDataset}
        outcomeFilter={outcomeFilter}
        onFilterOutcome={onFilterOutcome}
      />
    </div>
  );
}
