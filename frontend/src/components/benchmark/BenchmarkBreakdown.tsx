import { Database, ExternalLink, GitCommitHorizontal, Grid2x2 } from "lucide-react";
import { Badge, Button, Card, Divider, Heading, ProgressBar, Text } from "@astryxdesign/core";
import { useApp } from "../../lib/theme";
import type { BenchmarkMetrics } from "../../lib/types";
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
  const { resolvedLang, t } = useApp();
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card padding={4} className="lg:col-span-7">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <MacSquircleIcon icon={Database} tone="blue" size={26} />
                <Heading level={3} className="m-0">
                  {tr ? "Dış Veri Setleri" : "External Datasets"}
                </Heading>
              </div>
              <Text type="supporting" color="secondary" hasTabularNumbers>
                {datasets.length} {tr ? "depo" : "repos"}
              </Text>
            </div>

            <div className="space-y-2.5">
              {rows.map((r) => {
                const selected = datasetFilter === r.id;
                const barVariant =
                  r.role === "benign" ? "success" : r.acc >= 95 ? "accent" : "warning";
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
                    className="p-3.5 space-y-2.5 cursor-pointer row-interactive rounded-[var(--r-md)]"
                    style={{
                      background: selected ? "var(--accent-soft)" : "var(--subtle)",
                      border: selected ? "1px solid var(--accent)" : "1px solid var(--border)",
                    }}
                    onClick={() => onFilterDataset(selected ? "all" : r.id)}
                    data-testid={`benchmark-dataset-${r.id}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <Text type="label" color="primary">{r.label}</Text>
                        <StatusPill
                          tone={r.role === "benign" ? "safe" : "caution"}
                          label={
                            r.role === "benign"
                              ? tr ? "Güvenli" : "Benign"
                              : tr ? "Zafiyetli" : "Vulnerable"
                          }
                        />
                        {r.sha && (
                          <Badge
                            variant="neutral"
                            icon={<GitCommitHorizontal className="w-3 h-3" />}
                            label={r.sha}
                          />
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                        {r.url && (
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<ExternalLink className="w-3 h-3" />}
                            label="GitHub"
                            href={r.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          />
                        )}
                        {r.isSynced ? (
                          <Text type="supporting" color="secondary" hasTabularNumbers>
                            {r.acc.toFixed(0)}% · {r.passed}/{r.total}
                          </Text>
                        ) : (
                          <StatusPill tone="neutral" label={tr ? "Eşitlenmedi" : "Not synced"} />
                        )}
                      </div>
                    </div>

                    {r.description && (
                      <Text type="supporting" color="secondary" display="block" className="leading-snug">
                        {r.description}
                      </Text>
                    )}

                    <ProgressBar
                      label={r.label}
                      isLabelHidden
                      value={r.isSynced ? Math.max(0, Math.min(100, r.acc)) : 0}
                      max={100}
                      variant={r.isSynced ? barVariant : "neutral"}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </Card>

        <Card padding={4} className="lg:col-span-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <MacSquircleIcon icon={Grid2x2} tone="violet" size={26} />
                <Heading level={3} className="m-0">
                  {tr ? "Karışıklık Matrisi" : "Confusion Matrix"}
                </Heading>
              </div>
              {outcomeFilter !== "all" && (
                <Button
                  variant="ghost"
                  size="sm"
                  label={tr ? "Temizle" : "Clear"}
                  onClick={() => onFilterOutcome("all")}
                />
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
                    className="p-3.5 space-y-1 text-left cursor-pointer row-interactive rounded-[var(--r-md)]"
                    style={{
                      background: cell.bg,
                      border: active ? "1.5px solid var(--accent)" : "1px solid var(--border)",
                    }}
                  >
                    <div className="font-mono text-xs font-semibold" style={{ color: "var(--muted)" }}>
                      {cell.key}
                    </div>
                    <div
                      className="tl-readout-num text-2xl font-semibold leading-tight"
                      style={{ color: cell.tone }}
                    >
                      {cell.val}
                    </div>
                    <div className="text-xs" style={{ color: "var(--muted)" }}>
                      {cell.label}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 mt-4 space-y-2">
            <Divider />
            <div className="pt-2 space-y-1.5 text-xs tabular-num" style={{ color: "var(--muted)" }}>
              <div className="flex items-center justify-between gap-2">
                <span>{t("bench.precision")} · 95% CI</span>
                <span className="font-mono font-medium" style={{ color: "var(--fg)" }}>
                  {pct(metrics.precision)} {ciText(metrics.precision_ci)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>{t("bench.recall")} · 95% CI</span>
                <span className="font-mono font-medium" style={{ color: "var(--fg)" }}>
                  {pct(metrics.recall)} {ciText(metrics.recall_ci)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>{t("bench.fpr")} · 95% CI</span>
                <span className="font-mono font-medium" style={{ color: "var(--fg)" }}>
                  {pct(metrics.fpr)} {ciText(metrics.fpr_ci)}
                </span>
              </div>
            </div>
          </div>
        </Card>
      </div>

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
