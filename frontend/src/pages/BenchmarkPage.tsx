import { useMemo, useRef, useState } from "react";
import { Award, BarChart3, Check, Copy, Download, Loader2, Play, RefreshCw, X } from "lucide-react";
import { api } from "../lib/api";
import { useApp } from "../lib/theme";
import { useDataCache } from "../lib/dataCache";
import { saveExportFile } from "../lib/windowBridge";
import type { BenchmarkDatasetMeta } from "../lib/types";
import { MacBorderBeam } from "../components/libraries/MacBorderBeam";
import { MetalSeal } from "../components/libraries/MetalSeal";
import { SpotlightCard } from "../components/reactbits/SpotlightCard";
import { GlassSurface } from "../components/reactbits/GlassSurface";
import { CountUp } from "../components/reactbits/CountUp";
import { ShinyText } from "../components/reactbits/ShinyText";
import { MacSquircleIcon } from "../components/ui/Primitives";
import { MacSegmented } from "../components/ui/MacSegmented";
import { BenchmarkBreakdown } from "../components/benchmark/BenchmarkBreakdown";
import { SkillBenchmarkView } from "../components/benchmark/SkillBenchmarkView";
import { AblationLatencyPanel } from "../components/benchmark/AblationLatencyPanel";
import type {
  EnrichedCaseRecord,
  EnrichedDatasetMeta,
  OutcomeFilter,
} from "../components/benchmark/BenchmarkCasesTable";

export function BenchmarkPage() {
  const { resolvedLang, t } = useApp();
  const { benchmarkStatus: data, setBenchmarkStatus: setData } = useDataCache();
  const tr = resolvedLang === "tr";

  const [suiteTab, setSuiteTab] = useState<"mcp" | "skills" | "ablation">("mcp");
  const [syncing, setSyncing] = useState(false);
  const [running, setRunning] = useState(false);
  const [copiedFmt, setCopiedFmt] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [datasetFilter, setDatasetFilter] = useState("all");
  const [outcomeFilter, setOutcomeFilter] = useState<OutcomeFilter>("all");
  const [error, setError] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const flashNotice = (msg: string) => {
    setExportNotice(msg);
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setExportNotice(null), 5000);
  };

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
    if (allDatasetsMissing) return;
    setRunning(true);
    setError(null);
    try {
      if (hasMissingDatasets) {
        const synced = await api.benchmarkSync();
        setData((prev) => ({ ...(prev ?? { datasets: {} }), datasets: synced.datasets }));
      }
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
    setError(null);
    try {
      const text = await api.benchmarkExport(format);
      const label = format === "latex" ? "LaTeX" : format === "markdown" ? "Markdown" : "CSV";
      if (mode === "copy") {
        await navigator.clipboard.writeText(text);
        setCopiedFmt(format);
        window.setTimeout(() => setCopiedFmt(null), 1600);
        flashNotice(tr ? `${label} tablosu panoya kopyalandı.` : `${label} table copied to clipboard.`);
      } else {
        const ext = format === "latex" ? "tex" : format === "markdown" ? "md" : "csv";
        const mime = format === "csv" ? "text/csv;charset=utf-8" : "text/plain;charset=utf-8";
        const filename = `toollens-benchmark.${ext}`;
        const res = await saveExportFile(filename, text, mime);
        const target = res.path || filename;
        flashNotice(
          res.method === "tauri"
            ? tr
              ? `Kaydedildi: ${target}`
              : `Saved to ${target}`
            : tr
              ? `İndirildi: ${target}`
              : `Downloaded ${target}`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const datasets = useMemo<EnrichedDatasetMeta[]>(() => {
    if (!data?.datasets) return [];
    const list: BenchmarkDatasetMeta[] = Array.isArray(data.datasets)
      ? data.datasets
      : Object.values(data.datasets);
    return list as EnrichedDatasetMeta[];
  }, [data]);

  const latest = data?.latest_result;
  const metrics = latest?.metrics;
  const allCases = (latest?.cases ?? []) as EnrichedCaseRecord[];

  const unsyncedDatasets = useMemo(() => {
    const explicitMissing = new Set<string>(
      ((data as { missing_datasets?: string[] } | null)?.missing_datasets ?? []),
    );
    return datasets.filter((ds) => {
      const present = (ds as { present?: boolean }).present;
      return ds.synced === false || ds.status === "missing" || present === false || explicitMissing.has(ds.id);
    });
  }, [data, datasets]);

  const hasMissingDatasets = unsyncedDatasets.length > 0;
  const allDatasetsMissing = datasets.length > 0 && unsyncedDatasets.length === datasets.length;

  const totalSamples = metrics?.total ?? allCases.length;
  const hasValidResult = Boolean(metrics && totalSamples > 0);
  const precisionPct = metrics ? metrics.precision * 100 : 0;
  const recallPct = metrics ? metrics.recall * 100 : 0;
  const f1Pct = metrics ? metrics.f1 * 100 : 0;
  const fprPct = metrics ? metrics.fpr * 100 : 0;
  const ciLow = metrics?.precision_ci ? metrics.precision_ci[0] * 100 : 0;
  const ciHigh = metrics?.precision_ci ? metrics.precision_ci[1] * 100 : 100;

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <MacSquircleIcon icon={BarChart3} tone="emerald" size={34} />
          <div className="min-w-0">
            <h1 className="m-0" style={{ color: "var(--ink-strong)", fontWeight: 500 }}>
              {t("bench.title")}
            </h1>
            <p className="m-0 mt-0.5" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
              {totalSamples > 0
                ? tr
                  ? `ToolLens, etiketli ${totalSamples} gerçek MCP sunucusu üzerinde test edildi.`
                  : `Tested on ${totalSamples} real labeled MCP servers across 4 public repositories.`
                : t("bench.subtitle")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
          <MacSegmented<"mcp" | "skills" | "ablation">
            value={suiteTab}
            onChange={setSuiteTab}
            ariaLabel="Benchmark suite"
            options={[
              { value: "mcp", label: "MCP" },
              { value: "skills", label: "Skills" },
              { value: "ablation", label: tr ? "Ablasyon & Gecikme" : "Ablation & Latency" },
            ]}
          />
          {suiteTab === "mcp" && (
            <>
              <button type="button" onClick={() => void handleSync()} disabled={syncing || running} className="btn-secondary">
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
                {syncing ? t("bench.syncing") : t("bench.sync")}
              </button>
              <button
                type="button"
                onClick={() => void handleRun()}
                disabled={running || syncing || allDatasetsMissing}
                title={allDatasetsMissing ? (tr ? "Önce veri setlerini eşitleyin" : "Sync datasets first") : undefined}
                className="btn-primary"
              >
                {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                {running ? t("bench.running") : t("bench.run")}
              </button>
            </>
          )}
        </div>
      </header>

      {suiteTab === "skills" ? (
        <SkillBenchmarkView />
      ) : suiteTab === "ablation" ? (
        <AblationLatencyPanel />
      ) : (
        <>
      {hasMissingDatasets && (
        <div
          className="py-3 px-4 flex flex-wrap items-center justify-between gap-3 rounded-[var(--r-md)] border border-[var(--border)] text-[12.5px]"
          style={{ background: "var(--caution-bg)", color: "var(--fg)" }}
          role="status"
          data-testid="benchmark-missing-banner"
        >
          <span className="leading-snug">
            {tr
              ? "Harici benchmark veri setleri henüz indirilmedi. Gerçek doğruluk testi için önce 'Veri setlerini eşitle' butonuna tıklayın."
              : "External benchmark datasets are not downloaded yet. Click 'Sync datasets' first to run a real accuracy benchmark."}
          </span>
          <button type="button" onClick={() => void handleSync()} disabled={syncing || running} className="btn-secondary !h-8 shrink-0">
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? t("bench.syncing") : t("bench.sync")}
          </button>
        </div>
      )}

      {exportNotice && (
        <div
          className="py-2.5 px-3.5 flex items-center justify-between gap-3 rounded-[var(--r-md)] border border-[var(--border)] text-[12.5px]"
          style={{ background: "var(--safe-bg)", color: "var(--safe)" }}
          role="status"
          data-testid="benchmark-export-toast"
        >
          <span className="inline-flex items-center gap-2 min-w-0 break-all">
            <Check className="w-4 h-4 shrink-0" />
            {exportNotice}
          </span>
          <button type="button" onClick={() => setExportNotice(null)} className="btn-ghost !h-6 !w-6 !px-0 shrink-0" aria-label={tr ? "Bildirimi kapat" : "Dismiss notice"}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div
          className="py-2.5 px-3.5"
          style={{
            borderRadius: "var(--r-md)",
            background: "var(--critical-bg)",
            color: "var(--critical)",
            fontSize: "var(--text-meta)",
          }}
        >
          {error}
        </div>
      )}

      {hasValidResult && metrics ? (
        <>
          {/* Hero SpotlightCard wrapped in MacBorderBeam + MetalSeal + CountUp + ShinyText */}
          <MacBorderBeam
            variant={fprPct === 0 ? "ocean" : "colorful"}
            borderRadius={20}
            active={true}
          >
            <SpotlightCard className="p-5 sm:p-6 space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                <div className="flex items-center gap-4 min-w-0">
                  <MetalSeal preset="silver" borderRadius={18} className="w-[74px] h-[74px] shrink-0">
                    <div className="flex flex-col items-center justify-center gap-0.5 px-2 py-2">
                      <Award className="w-6 h-6" style={{ color: "var(--accent)" }} />
                      <span className="mono-num text-[10px]" style={{ fontWeight: 600, color: "var(--fg)" }}>
                        v3.1
                      </span>
                    </div>
                  </MetalSeal>

                  <div className="min-w-0 space-y-1">
                    <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)", fontWeight: 600 }}>
                      {t("bench.precision")}
                    </div>
                    <div
                      className="tl-readout-num"
                      style={{ fontSize: "2.65rem", lineHeight: 1, color: "var(--fg)", fontWeight: 600 }}
                    >
                      <CountUp to={precisionPct} decimals={1} suffix="%" />
                    </div>
                    <div className="pt-0.5">
                      <ShinyText style={{ fontSize: "var(--text-meta)", fontWeight: 600 }}>
                        {tr
                          ? `${totalSamples} vaka · 0 atlandı · FPR ${fprPct.toFixed(1)}%`
                          : `${totalSamples} cases · 0 skipped · FPR ${fprPct.toFixed(1)}%`}
                      </ShinyText>
                    </div>
                  </div>
                </div>

                {/* Thesis Export Pills (LaTeX / Markdown / CSV) */}
                <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
                  {(["latex", "markdown", "csv"] as const).map((fmt) => (
                    <div
                      key={fmt}
                      className="inline-flex items-center p-0.5"
                      style={{
                        borderRadius: "var(--r-full)",
                        background: "var(--subtle)",
                        border: "1px solid var(--border)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => void handleExport(fmt, "copy")}
                        className="btn-ghost !h-7 !px-2.5"
                        style={{ fontSize: "var(--text-caption)", borderRadius: "var(--r-full)" }}
                      >
                        {copiedFmt === fmt ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {fmt === "latex" ? "LaTeX" : fmt === "markdown" ? "Markdown" : "CSV"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleExport(fmt, "download")}
                        className="btn-ghost !h-7 !w-7 !px-0"
                        style={{ borderRadius: "var(--r-full)" }}
                        aria-label={tr ? `${fmt} dosyasını indir` : `Download ${fmt}`}
                        title={tr ? "Dosya olarak kaydet" : "Save as file"}
                      >
                        <Download className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* 4 Crisp CountUp Stat Tiles */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div
                  className="p-3.5"
                  style={{ borderRadius: "var(--r-md)", background: "var(--subtle)", border: "1px solid var(--border)" }}
                >
                  <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>{t("bench.recall")}</div>
                  <div style={{ fontSize: "1.4rem", fontWeight: 600, color: "var(--accent)", lineHeight: 1.2 }} className="mt-1">
                    <CountUp to={recallPct} decimals={1} suffix="%" />
                  </div>
                </div>

                <div
                  className="p-3.5"
                  style={{ borderRadius: "var(--r-md)", background: "var(--subtle)", border: "1px solid var(--border)" }}
                >
                  <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>{t("bench.f1")}</div>
                  <div style={{ fontSize: "1.4rem", fontWeight: 600, color: "var(--fg)", lineHeight: 1.2 }} className="mt-1">
                    <CountUp to={f1Pct} decimals={1} suffix="%" />
                  </div>
                </div>

                <div
                  className="p-3.5"
                  style={{ borderRadius: "var(--r-md)", background: "var(--subtle)", border: "1px solid var(--border)" }}
                >
                  <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>{t("bench.fpr")}</div>
                  <div
                    style={{
                      fontSize: "1.4rem",
                      fontWeight: 600,
                      color: fprPct === 0 ? "var(--safe)" : "var(--caution)",
                      lineHeight: 1.2,
                    }}
                    className="mt-1"
                  >
                    <CountUp to={fprPct} decimals={1} suffix="%" />
                  </div>
                </div>

                <div
                  className="p-3.5"
                  style={{ borderRadius: "var(--r-md)", background: "var(--subtle)", border: "1px solid var(--border)" }}
                >
                  <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>95% CI</div>
                  <div
                    className="mt-1 tabular-num"
                    style={{ fontSize: "1.05rem", fontWeight: 600, color: "var(--fg)", lineHeight: 1.45 }}
                  >
                    [<CountUp to={ciLow} decimals={1} suffix="%" />, <CountUp to={ciHigh} decimals={1} suffix="%" />]
                  </div>
                </div>
              </div>
            </SpotlightCard>
          </MacBorderBeam>

          <BenchmarkBreakdown
            datasets={datasets}
            byDataset={latest?.by_dataset ?? {}}
            metrics={metrics}
            cases={allCases}
            datasetFilter={datasetFilter}
            onFilterDataset={setDatasetFilter}
            outcomeFilter={outcomeFilter}
            onFilterOutcome={setOutcomeFilter}
          />
        </>
      ) : (
        <GlassSurface radius={18} className="p-8 sm:p-10 text-center space-y-3" data-testid="benchmark-empty-state">
          <p className="m-0" style={{ color: "var(--muted)", fontSize: "var(--text-body)" }}>
            {allDatasetsMissing
              ? tr
                ? "Henüz eşitlenmiş benchmark veri seti yok. Veri setlerini indirdikten sonra testi başlatabilirsiniz."
                : "No synced benchmark datasets yet. Sync the repositories above before running the evaluation."
              : t("bench.empty")}
          </p>
          {datasets.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              {datasets.map((ds) => {
                const missing = ds.synced === false || ds.status === "missing" || (ds as { present?: boolean }).present === false;
                return (
                  <span
                    key={ds.id}
                    className="px-2.5 py-1 mono-num"
                    style={{
                      borderRadius: "var(--r-full)",
                      background: "var(--subtle)",
                      border: "1px solid var(--border)",
                      fontSize: "var(--text-caption)",
                      color: missing ? "var(--caution)" : "var(--safe)",
                    }}
                  >
                    {ds.label}: {missing ? (tr ? "Eşitlenmedi" : "Not synced") : `${ds.case_count ?? 0}`}
                  </span>
                );
              })}
            </div>
          )}
        </GlassSurface>
      )}
        </>
      )}
    </div>
  );
}
