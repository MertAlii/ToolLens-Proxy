import { useMemo, useState } from "react";
import { Check, Copy, Download, Loader2, Play, RefreshCw } from "lucide-react";
import { api } from "../lib/api";
import { useApp } from "../lib/theme";
import { useDataCache } from "../lib/dataCache";
import type { BenchmarkDatasetMeta } from "../lib/types";
import { PageHeader } from "../components/ui/PageHeader";
import { Readout } from "../components/ui/Readout";
import { RiveSlot } from "../components/ui/RiveSlot";
import { BenchmarkBreakdown } from "../components/benchmark/BenchmarkBreakdown";

function pct(v?: number): string {
  if (typeof v !== "number" || Number.isNaN(v)) return "—";
  return `${(v * 100).toFixed(1)}%`;
}

export function BenchmarkPage() {
  const { resolvedLang, t } = useApp();
  const { benchmarkStatus: data, setBenchmarkStatus: setData } = useDataCache();
  const tr = resolvedLang === "tr";

  const [syncing, setSyncing] = useState(false);
  const [running, setRunning] = useState(false);
  const [copiedFmt, setCopiedFmt] = useState<string | null>(null);
  const [datasetFilter, setDatasetFilter] = useState("all");
  const [error, setError] = useState<string | null>(null);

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
  const allCases = latest?.cases ?? [];
  const filteredCases = useMemo(() => {
    if (datasetFilter === "all") return allCases;
    return allCases.filter((c) => c.dataset_id === datasetFilter);
  }, [allCases, datasetFilter]);

  const totalSamples = metrics?.total ?? allCases.length;
  const precisionPct = metrics ? Number((metrics.precision * 100).toFixed(1)) : null;
  const fprPct = metrics ? Number((metrics.fpr * 100).toFixed(1)) : 0;
  const totalSec = useMemo(() => {
    if (allCases.length === 0) return null;
    const ms = allCases.reduce((sum, c) => sum + (c.duration_ms || 0), 0);
    return ms >= 1000 ? `${(ms / 1000).toFixed(1)} ${tr ? "sn" : "s"}` : `${Math.round(ms)} ms`;
  }, [allCases, tr]);

  const verificationFootnote = useMemo(() => {
    if (!latest) return undefined;
    const dateStr = latest.timestamp
      ? new Date(latest.timestamp).toLocaleDateString(tr ? "tr-TR" : "en-US", {
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : "";
    const firstSha = datasets.find((d) => d.commit_sha)?.commit_sha?.slice(0, 7) || "";
    const syncedCount = datasets.filter((d) => d.synced || d.commit_sha).length || datasets.length;
    if (tr) {
      return `Doğrulandı: ${dateStr || "güncel"}, ${syncedCount} dış depo ve ${totalSamples} etiketli örnek${firstSha ? `, referans commit ${firstSha}` : ""}.`;
    }
    return `Verified on ${dateStr || "latest run"} across ${syncedCount} external repositories and ${totalSamples} labeled samples${firstSha ? `, reference commit ${firstSha}` : ""}.`;
  }, [latest, datasets, totalSamples, tr]);

  const subtitle = totalSamples > 0
    ? tr
      ? `ToolLens'in tespit doğruluğu, etiketli ${totalSamples} örnek üzerinde ölçüldü.`
      : `Detection accuracy measured across ${totalSamples} labeled MCP server samples.`
    : t("bench.subtitle");

  const lockSealed = !running && precisionPct !== null && precisionPct >= 95;
  const sealFailed = !running && precisionPct !== null && precisionPct < 95;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("bench.title")}
        subtitle={subtitle}
        action={
          <>
            <button
              type="button"
              onClick={() => void handleSync()}
              disabled={syncing || running}
              className="btn-secondary"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? t("bench.syncing") : t("bench.sync")}
            </button>
            <button
              type="button"
              onClick={() => void handleRun()}
              disabled={running || syncing}
              className="btn-primary"
            >
              {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              {running ? t("bench.running") : t("bench.run")}
            </button>
          </>
        }
      />

      {error && (
        <div
          className="py-2 px-3"
          style={{ borderRadius: "var(--r-md)", background: "var(--critical-bg)", color: "var(--critical)", fontSize: "var(--text-meta)" }}
        >
          {error}
        </div>
      )}

      {/* Single Container Hero: Precision Readout + benchmark-seal (72px) + .tl-scale (target >= 95%) */}
      {metrics ? (
        <>
          <Readout
            value={precisionPct !== null ? precisionPct.toFixed(1) : "—"}
            unit="%"
            numericValue={precisionPct}
            min={0}
            max={100}
            target={95}
            tone={precisionPct !== null && precisionPct >= 95 ? "safe" : "caution"}
            scaleLabel={tr ? "Precision — hedef ≥ %95" : "Precision — target ≥ 95%"}
            footnote={verificationFootnote}
            leftSlot={
              <RiveSlot
                name="benchmark-seal"
                stateMachine="Main"
                width={72}
                height={72}
                inputs={{
                  precision: precisionPct ?? 0,
                  fpr: Math.min(10, fprPct),
                  target: 95,
                  running,
                  lock: lockSealed,
                  failed: sealFailed,
                }}
              />
            }
            rightSlot={
              <div className="space-y-3 min-w-[210px]">
                <div className="grid grid-cols-2 gap-x-6 gap-y-2 tabular-num" style={{ fontSize: "var(--text-body)" }}>
                  <div>
                    <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>{t("bench.recall")}</div>
                    <div style={{ fontWeight: 600, color: "var(--fg)" }}>{pct(metrics.recall)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>FPR</div>
                    <div style={{ fontWeight: 600, color: metrics.fpr === 0 ? "var(--safe)" : "var(--caution)" }}>
                      {pct(metrics.fpr)}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>F1</div>
                    <div style={{ fontWeight: 600, color: "var(--fg)" }}>{pct(metrics.f1)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>{tr ? "Süre" : "Duration"}</div>
                    <div style={{ fontWeight: 600, color: "var(--fg)" }}>{totalSec ?? "—"}</div>
                  </div>
                </div>

                {/* Compact Export Actions */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2" style={{ borderTop: "1px solid var(--border)" }}>
                  {(["latex", "markdown", "csv"] as const).map((fmt) => (
                    <div key={fmt} className="inline-flex items-center">
                      <button
                        type="button"
                        onClick={() => void handleExport(fmt, "copy")}
                        className="btn-ghost !h-7 !px-2 uppercase"
                        style={{ fontSize: "var(--text-caption)" }}
                        title={`${t("bench.copy")} ${fmt.toUpperCase()}`}
                      >
                        {copiedFmt === fmt ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {fmt === "markdown" ? "MD" : fmt}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleExport(fmt, "download")}
                        className="btn-ghost !h-7 !w-6 !px-0"
                        aria-label={`Download ${fmt}`}
                      >
                        <Download className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            }
          />

          <BenchmarkBreakdown
            datasets={datasets}
            byDataset={latest?.by_dataset ?? {}}
            metrics={metrics}
            cases={filteredCases}
            datasetFilter={datasetFilter}
            onFilterDataset={setDatasetFilter}
          />
        </>
      ) : (
        <div
          className="py-10 text-center space-y-2"
          style={{ borderTop: "1px solid var(--border)", color: "var(--muted)", fontSize: "var(--text-body)" }}
        >
          <p className="m-0">{t("bench.empty")}</p>
        </div>
      )}
    </div>
  );
}
