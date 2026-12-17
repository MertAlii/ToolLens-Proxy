import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Check,
  Copy,
  Download,
  GitCommitHorizontal,
  Loader2,
  Play,
  RefreshCw,
} from "lucide-react";
import { api } from "../lib/api";
import { useApp } from "../lib/theme";
import type {
  BenchmarkDatasetMeta,
  BenchmarkStatusResponse,
} from "../lib/types";
import { VerdictBadge } from "../components/ui/GlassPrimitives";

function pct(v?: number): string {
  if (typeof v !== "number" || Number.isNaN(v)) return "—";
  return `${(v * 100).toFixed(1)}%`;
}

function ciText(ci?: [number, number]): string {
  if (!ci || ci.length !== 2) return "";
  return `95% CI [${(ci[0] * 100).toFixed(1)}%, ${(ci[1] * 100).toFixed(1)}%]`;
}

export function BenchmarkPage() {
  const { t } = useApp();
  const [data, setData] = useState<BenchmarkStatusResponse | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [running, setRunning] = useState(false);
  const [copiedFmt, setCopiedFmt] = useState<string | null>(null);
  const [datasetFilter, setDatasetFilter] = useState("all");
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await api.benchmarkStatus();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleSync = async () => {
    setSyncing(true);
    setError(null);
    try {
      const synced = await api.benchmarkSync();
      setData((prev) => ({
        ...(prev ?? { datasets: {} }),
        datasets: synced.datasets,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSyncing(false);
    }
  };

  const handleRun = async () => {
    setRunning(true);
    setError(null);
    try {
      const report = await api.benchmarkRun();
      setData((prev) => ({
        ...(prev ?? { datasets: {} }),
        datasets: report.datasets ?? prev?.datasets ?? {},
        latest_result: report,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  };

  const handleExport = async (format: "latex" | "markdown" | "csv", mode: "copy" | "download") => {
    try {
      const text = await api.benchmarkExport(format);
      if (mode === "copy") {
        await navigator.clipboard.writeText(text);
        setCopiedFmt(format);
        window.setTimeout(() => setCopiedFmt(null), 1600);
      } else {
        const ext = format === "latex" ? "tex" : format === "markdown" ? "md" : "csv";
        const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `toollens-benchmark.${ext}`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const datasets = useMemo<BenchmarkDatasetMeta[]>(() => {
    if (!data?.datasets) return [];
    return Array.isArray(data.datasets) ? data.datasets : Object.values(data.datasets);
  }, [data]);

  const latest = data?.latest_result;
  const metrics = latest?.metrics;
  const cases = useMemo(() => {
    const list = latest?.cases ?? [];
    if (datasetFilter === "all") return list;
    return list.filter((c) => c.dataset_id === datasetFilter);
  }, [latest, datasetFilter]);

  return (
    <div className="space-y-5">
      {/* Header + Sync/Run Controls */}
      <section className="glass-card p-5 sm:p-6 bento-enter" style={{ ["--stagger" as string]: 0 }}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5" style={{ color: "var(--accent)" }} />
              <h1 className="text-xl sm:text-2xl m-0" style={{ fontWeight: 600 }}>
                {t("bench.title")}
              </h1>
            </div>
            <p className="text-xs sm:text-sm m-0 mt-1" style={{ color: "var(--ink-muted)" }}>
              {t("bench.subtitle")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleSync()}
              disabled={syncing || running}
              className="btn-secondary !h-9"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? t("bench.syncing") : t("bench.sync")}
            </button>
            <button
              type="button"
              onClick={() => void handleRun()}
              disabled={running || syncing}
              className="btn-primary !h-9"
            >
              {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {running ? t("bench.running") : t("bench.run")}
            </button>
          </div>
        </div>

        {error && (
          <div
            className="mt-3 rounded-[14px] p-3 text-xs"
            style={{ background: "var(--critical-bg)", color: "var(--critical)" }}
          >
            {error}
          </div>
        )}
      </section>

      {/* 4 External Dataset Cards with Commit SHAs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {datasets.map((ds, idx) => (
          <article
            key={ds.id}
            className="glass-card p-4 bento-enter flex flex-col justify-between gap-2.5"
            style={{ ["--stagger" as string]: idx + 1 }}
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="glass-pill text-[10.5px] uppercase mono-num"
                  style={{
                    background: ds.role === "benign" ? "var(--safe-bg)" : "var(--high-bg)",
                    color: ds.role === "benign" ? "var(--safe)" : "var(--high)",
                  }}
                >
                  {ds.role}
                </span>
                <span className="mono-num text-xs" style={{ color: "var(--ink-muted)" }}>
                  {ds.case_count ?? 0} cases
                </span>
              </div>
              <h2 className="text-sm m-0" style={{ fontWeight: 600 }}>
                {ds.label}
              </h2>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] mono-num" style={{ color: "var(--ink-muted)" }}>
              <span className="inline-flex items-center gap-1 truncate">
                <GitCommitHorizontal className="w-3.5 h-3.5 shrink-0" />
                {ds.commit_sha ? ds.commit_sha.slice(0, 10) : "not synced"}
              </span>
              <span>{ds.synced ? "synced" : "pending"}</span>
            </div>
          </article>
        ))}
      </div>

      {/* MetricsBar (Precision, Recall, F1, FPR + 95% Clopper-Pearson CI) */}
      {metrics ? (
        <>
          <section className="glass-card p-5 bento-enter space-y-4" style={{ ["--stagger" as string]: 5 }}>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: t("bench.precision"), value: pct(metrics.precision), ci: ciText(metrics.precision_ci), color: "var(--safe)" },
                { label: t("bench.recall"), value: pct(metrics.recall), ci: ciText(metrics.recall_ci), color: "var(--accent)" },
                { label: t("bench.f1"), value: pct(metrics.f1), ci: `TP=${metrics.tp} FP=${metrics.fp} TN=${metrics.tn} FN=${metrics.fn}`, color: "var(--ink-strong)" },
                { label: t("bench.fpr"), value: pct(metrics.fpr), ci: ciText(metrics.fpr_ci), color: metrics.fpr === 0 ? "var(--safe)" : "var(--high)" },
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-[16px] p-4"
                  style={{
                    background: "var(--bg-subtle)",
                    boxShadow: "inset 0 0 0 1px var(--glass-border)",
                  }}
                >
                  <div className="text-xs" style={{ color: "var(--ink-muted)" }}>
                    {m.label}
                  </div>
                  <div className="mono-num text-2xl mt-1" style={{ fontWeight: 600, color: m.color }}>
                    {m.value}
                  </div>
                  <div className="mono-num text-[11px] mt-1" style={{ color: "var(--ink-quiet)" }}>
                    {m.ci}
                  </div>
                </div>
              ))}
            </div>

            {/* ExportBar (1-click LaTeX / Markdown / CSV copy & download) */}
            <div
              className="pt-3.5 flex flex-wrap items-center justify-between gap-2"
              style={{ borderTop: "1px solid var(--glass-border)" }}
            >
              <span className="text-xs mono-num" style={{ color: "var(--ink-muted)" }}>
                {latest?.threshold_rule || "verdict != safe (score >= 10.0)"}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {(["latex", "markdown", "csv"] as const).map((fmt) => (
                  <div key={fmt} className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleExport(fmt, "copy")}
                      className="btn-secondary !h-8 !px-2.5 !text-xs uppercase"
                    >
                      {copiedFmt === fmt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {fmt}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExport(fmt, "download")}
                      className="btn-secondary !h-8 !w-8 !p-0"
                      aria-label={`Download ${fmt}`}
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* CaseTable */}
          <section className="glass-card p-5 bento-enter" style={{ ["--stagger" as string]: 6 }}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
              <h2 className="text-[15px] m-0" style={{ fontWeight: 600 }}>
                {t("bench.cases")} ({cases.length})
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDatasetFilter("all")}
                  className="glass-pill border-0 cursor-pointer text-xs"
                  style={{
                    background: datasetFilter === "all" ? "var(--accent-soft)" : "var(--chip-bg)",
                    color: datasetFilter === "all" ? "var(--accent-ink)" : "var(--ink-muted)",
                  }}
                >
                  All
                </button>
                {datasets.map((ds) => (
                  <button
                    key={ds.id}
                    type="button"
                    onClick={() => setDatasetFilter(ds.id)}
                    className="glass-pill border-0 cursor-pointer text-xs mono-num"
                    style={{
                      background: datasetFilter === ds.id ? "var(--accent-soft)" : "var(--chip-bg)",
                      color: datasetFilter === ds.id ? "var(--accent-ink)" : "var(--ink-muted)",
                    }}
                  >
                    {ds.id}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--glass-border)", color: "var(--ink-muted)" }}>
                    <th className="py-2 pr-3 font-medium">Case</th>
                    <th className="py-2 px-2 font-medium">Lang</th>
                    <th className="py-2 px-2 font-medium">Outcome</th>
                    <th className="py-2 px-2 font-medium">Verdict</th>
                    <th className="py-2 px-2 font-medium">Score</th>
                    <th className="py-2 pl-2 font-medium text-right">Time</th>
                  </tr>
                </thead>
                <tbody>
                  {cases.map((c) => {
                    const ok = c.outcome === "TP" || c.outcome === "TN";
                    return (
                      <tr
                        key={c.case_id}
                        style={{ borderBottom: "1px solid var(--glass-border)" }}
                      >
                        <td className="py-2.5 pr-3">
                          <div className="mono-num" style={{ fontWeight: 550 }}>
                            {c.case_id}
                          </div>
                          {c.rule_ids.length > 0 && (
                            <div className="mono-num text-[10.5px] truncate max-w-[320px]" style={{ color: "var(--ink-quiet)" }}>
                              {c.rule_ids.slice(0, 4).join(", ")}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-2 mono-num">{c.language}</td>
                        <td className="py-2.5 px-2">
                          <span
                            className="glass-pill mono-num text-[11px]"
                            style={{
                              background: ok ? "var(--safe-bg)" : "var(--critical-bg)",
                              color: ok ? "var(--safe)" : "var(--critical)",
                            }}
                          >
                            {c.outcome}
                          </span>
                        </td>
                        <td className="py-2.5 px-2">
                          <VerdictBadge verdict={c.verdict} />
                        </td>
                        <td className="py-2.5 px-2 mono-num">
                          {c.score === null ? "—" : c.score.toFixed(1)}
                        </td>
                        <td className="py-2.5 pl-2 mono-num text-right" style={{ color: "var(--ink-muted)" }}>
                          {Math.round(c.duration_ms)} ms
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <section className="glass-card p-8 text-center text-xs" style={{ color: "var(--ink-muted)" }}>
          {t("bench.empty")}
        </section>
      )}
    </div>
  );
}
