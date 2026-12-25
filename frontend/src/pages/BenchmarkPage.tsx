import { useEffect, useMemo, useRef, useState } from "react";
import { Award, Check, Copy, Download, Gauge, Play, RefreshCw, ShieldCheck, Sparkles, Square } from "lucide-react";
import {
  Badge,
  Banner,
  Button,
  Card,
  EmptyState,
  Heading,
  IconButton,
  ProgressBar,
  Tab,
  TabList,
  Text,
} from "@astryxdesign/core";
import { api } from "../lib/api";
import { useApp } from "../lib/theme";
import { useDataCache } from "../lib/dataCache";
import { saveExportFile } from "../lib/windowBridge";
import type { BenchmarkDatasetMeta, HybridAiBenchmarkSummary } from "../lib/types";
import { PageHeader } from "../components/ui/PageHeader";
import { StatusPill } from "../components/ui/Primitives";
import { BenchmarkBreakdown } from "../components/benchmark/BenchmarkBreakdown";
import { HybridAiBenchmarkCard } from "../components/benchmark/HybridAiBenchmarkCard";
import { SkillBenchmarkView } from "../components/benchmark/SkillBenchmarkView";
import { AblationLatencyPanel } from "../components/benchmark/AblationLatencyPanel";
import type {
  EnrichedCaseRecord,
  EnrichedDatasetMeta,
  OutcomeFilter,
} from "../components/benchmark/BenchmarkCasesTable";

export function BenchmarkPage() {
  const { resolvedLang, t } = useApp();
  const {
    benchmarkStatus: data,
    setBenchmarkStatus: setData,
    benchmarkRunning: running,
    benchmarkProgress,
    benchmarkError,
    setBenchmarkError,
    runBenchmark,
    cancelBenchmark,
  } = useDataCache();
  const tr = resolvedLang === "tr";

  const [suiteTab, setSuiteTab] = useState<"mcp" | "skills" | "ablation">("mcp");
  const [includeAiTriage, setIncludeAiTriage] = useState(false);
  const [hybridAi, setHybridAi] = useState<HybridAiBenchmarkSummary | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [copiedFmt, setCopiedFmt] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [datasetFilter, setDatasetFilter] = useState("all");
  const [outcomeFilter, setOutcomeFilter] = useState<OutcomeFilter>("all");
  const [error, setError] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const shownError = error || benchmarkError;

  useEffect(() => {
    let active = true;
    api
      .getHybridAiBenchmark()
      .then((res) => {
        if (active && res && typeof res.total_mcps === "number") {
          setHybridAi(res);
        }
      })
      .catch(() => {
        // Optional committed baseline; ignore if unavailable
      });
    return () => {
      active = false;
    };
  }, []);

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
      setData((prev) => ({ ...(prev ?? { datasets: {} }), datasets: synced.datasets }));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSyncing(false);
    }
  };

  const handleRun = async () => {
    if (allDatasetsMissing || running) return;
    setError(null);
    setBenchmarkError(null);
    try {
      if (hasMissingDatasets) {
        const synced = await api.benchmarkSync();
        setData((prev) => ({ ...(prev ?? { datasets: {} }), datasets: synced.datasets }));
      }
      await runBenchmark(includeAiTriage);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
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
            ? tr ? `Kaydedildi: ${target}` : `Saved to ${target}`
            : tr ? `İndirildi: ${target}` : `Downloaded ${target}`,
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
      (data as { missing_datasets?: string[] } | null)?.missing_datasets ?? [],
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
    <div className="space-y-5 min-w-0">
      <PageHeader
        title={t("bench.title")}
        subtitle={
          totalSamples > 0
            ? tr
              ? `Etiketli ${totalSamples} gerçek MCP sunucusu üzerinde tekrarlanabilir akademik değerlendirme.`
              : `Reproducible evaluation across ${totalSamples} real labeled MCP servers and 4 public repositories.`
            : t("bench.subtitle")
        }
        action={
          suiteTab === "mcp" && !(!hasValidResult && allDatasetsMissing) ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                isLoading={syncing}
                isDisabled={running}
                icon={!syncing ? <RefreshCw className="w-3.5 h-3.5" /> : undefined}
                label={syncing ? t("bench.syncing") : t("bench.sync")}
                onClick={() => void handleSync()}
              />
              <Button
                variant={includeAiTriage ? "primary" : "secondary"}
                size="sm"
                aria-pressed={includeAiTriage}
                isDisabled={running}
                tooltip={
                  tr
                    ? "Açıkken işaretlenen vakalarda aktif AI sağlayıcısı ile anlamsal triage çalıştırılır (daha uzun sürer)."
                    : "When enabled, flagged cases run semantic triage with the active AI provider (slower)."
                }
                icon={<Sparkles className="w-3.5 h-3.5" />}
                label={tr ? "AI Triage Dahil" : "Include AI Triage"}
                onClick={() => setIncludeAiTriage((v) => !v)}
                data-testid="benchmark-ai-triage-toggle"
              />
              <Button
                variant="primary"
                size="sm"
                isLoading={running}
                isDisabled={syncing || allDatasetsMissing}
                tooltip={allDatasetsMissing ? (tr ? "Önce veri setlerini eşitleyin" : "Sync datasets first") : undefined}
                icon={!running ? <Play className="w-3.5 h-3.5" /> : undefined}
                label={running ? t("bench.running") : t("bench.run")}
                onClick={() => void handleRun()}
              />
            </div>
          ) : undefined
        }
      />

      <TabList
        value={suiteTab}
        onChange={(next) => setSuiteTab(next as "mcp" | "skills" | "ablation")}
        hasDivider
        edge="bleed"
      >
        <Tab
          value="mcp"
          label={tr ? "MCP Corpus" : "MCP Corpus"}
          icon={<ShieldCheck className="w-3.5 h-3.5" />}
        />
        <Tab
          value="skills"
          label={tr ? "Skill Corpus" : "Skill Corpus"}
          icon={<Award className="w-3.5 h-3.5" />}
        />
        <Tab
          value="ablation"
          label={tr ? "Ablasyon & Gecikme" : "Ablation & Latency"}
          icon={<Gauge className="w-3.5 h-3.5" />}
        />
      </TabList>

      {suiteTab === "skills" ? (
        <SkillBenchmarkView />
      ) : suiteTab === "ablation" ? (
        <AblationLatencyPanel />
      ) : (
        <div className="space-y-5">
          {hasMissingDatasets && (
            <div data-testid="benchmark-missing-banner">
              <Banner
                status="warning"
                title={tr ? "Harici veri setleri eşitlenmedi" : "External datasets not synced"}
                description={
                  tr
                    ? "Gerçek doğruluk değerlendirmesi için önce 'Veri setlerini eşitle' butonuna tıklayın."
                    : "Click 'Sync datasets' first to download benchmark repositories and run a real evaluation."
                }
                collapsible={false}
              />
            </div>
          )}

          {exportNotice && (
            <div data-testid="benchmark-export-toast">
              <Banner
                status="success"
                title={exportNotice}
                isDismissable
                onDismiss={() => setExportNotice(null)}
                collapsible={false}
              />
            </div>
          )}

          {shownError && (
            <Banner
              status="error"
              title={shownError}
              isDismissable
              onDismiss={() => {
                setError(null);
                setBenchmarkError(null);
              }}
              collapsible={false}
            />
          )}

          {running && (
            <Card padding={4} data-testid="benchmark-progress-card">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge variant="info" label={`${benchmarkProgress?.percent ?? 2}%`} />
                      <Text type="label" color="primary" weight="semibold">
                        {benchmarkProgress?.total
                          ? tr
                            ? `Benchmark çalışıyor (${benchmarkProgress.current}/${benchmarkProgress.total})`
                            : `Running benchmark (${benchmarkProgress.current}/${benchmarkProgress.total})`
                          : tr
                            ? "Veri setleri hazırlanıyor…"
                            : "Discovering benchmark cases…"}
                      </Text>
                    </div>
                    <Text type="code" color="secondary" size="xsm" display="block" maxLines={1}>
                      {benchmarkProgress?.dataset_id
                        ? `${benchmarkProgress.dataset_id} · ${benchmarkProgress.case_id}${benchmarkProgress.elapsed_s ? ` · ${benchmarkProgress.elapsed_s.toFixed(1)}s` : ""}`
                        : tr
                          ? "Gerçek MCP depoları taranıyor…"
                          : "Scanning real MCP repositories…"}
                    </Text>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Square className="w-3 h-3" />}
                    label={tr ? "Durdur" : "Stop"}
                    onClick={cancelBenchmark}
                    data-testid="benchmark-stop-btn"
                  />
                </div>
                <ProgressBar
                  label={tr ? "Benchmark ilerlemesi" : "Benchmark progress"}
                  isLabelHidden
                  value={Math.max(2, Math.min(100, benchmarkProgress?.percent ?? 2))}
                  max={100}
                  variant="accent"
                />
                {benchmarkProgress && benchmarkProgress.total > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill tone="safe" label={`TP: ${benchmarkProgress.tp}`} />
                    <StatusPill tone="safe" label={`TN: ${benchmarkProgress.tn}`} />
                    <StatusPill tone={benchmarkProgress.fp > 0 ? "critical" : "neutral"} label={`FP: ${benchmarkProgress.fp}`} />
                    <StatusPill tone={benchmarkProgress.fn > 0 ? "high" : "neutral"} label={`FN: ${benchmarkProgress.fn}`} />
                  </div>
                )}
              </div>
            </Card>
          )}

          {hasValidResult && metrics ? (
            <>
              <Card padding={5}>
                <div className="space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="info" label="Clopper-Pearson 95% CI" />
                        {latest?.ai_triage_enabled && (
                          <StatusPill
                            tone="accent"
                            label={tr ? "AI Triage Aktif" : "AI Triage Enabled"}
                          />
                        )}
                        <StatusPill
                          tone={fprPct === 0 ? "safe" : "caution"}
                          label={
                            tr
                              ? `${totalSamples} vaka · FPR ${fprPct.toFixed(1)}%`
                              : `${totalSamples} cases · FPR ${fprPct.toFixed(1)}%`
                          }
                        />
                      </div>
                      <Heading level={2} className="m-0 pt-1">
                        {tr ? "Değerlendirme Özeti" : "Evaluation Summary"}
                      </Heading>
                      <Text type="supporting" color="secondary" display="block">
                        {tr
                          ? "Sivas Cumhuriyet Üniversitesi bünyesinde geliştirilen ToolLens için tekrarlanabilir ölçüm sonuçları."
                          : "Reproducible evaluation metrics generated by ToolLens (Sivas Cumhuriyet Üniversitesi)."}
                      </Text>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {(["latex", "markdown", "csv"] as const).map((fmt) => (
                        <div key={fmt} className="inline-flex items-center gap-0.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={copiedFmt === fmt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            label={fmt === "latex" ? "LaTeX" : fmt === "markdown" ? "Markdown" : "CSV"}
                            onClick={() => void handleExport(fmt, "copy")}
                          />
                          <IconButton
                            size="sm"
                            variant="ghost"
                            label={tr ? `${fmt} dosyasını indir` : `Download ${fmt}`}
                            tooltip={tr ? "Dosya olarak kaydet" : "Save as file"}
                            icon={<Download className="w-3.5 h-3.5" />}
                            onClick={() => void handleExport(fmt, "download")}
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {[
                      {
                        label: t("bench.precision"),
                        value: precisionPct,
                        color: "var(--ink-strong)",
                        bar: "success" as const,
                        sub: `95% CI [${ciLow.toFixed(1)}%, ${ciHigh.toFixed(1)}%]`,
                      },
                      {
                        label: t("bench.recall"),
                        value: recallPct,
                        color: "var(--accent)",
                        bar: "accent" as const,
                        sub: `TP=${metrics.tp} · FN=${metrics.fn}`,
                      },
                      {
                        label: t("bench.f1"),
                        value: f1Pct,
                        color: "var(--ink-strong)",
                        bar: "accent" as const,
                        sub: `N=${totalSamples} · 0 skipped`,
                      },
                      {
                        label: t("bench.fpr"),
                        value: fprPct,
                        color: fprPct === 0 ? "var(--safe)" : "var(--caution)",
                        bar: fprPct === 0 ? ("success" as const) : ("warning" as const),
                        sub: `FP=${metrics.fp} · TN=${metrics.tn}`,
                      },
                    ].map((stat) => (
                      <Card key={stat.label} padding={3} variant="muted">
                        <div className="space-y-1.5">
                          <Text type="supporting" color="secondary" display="block">{stat.label}</Text>
                          <div className="tl-readout-num text-3xl font-semibold" style={{ color: stat.color }}>
                            {stat.value.toFixed(1)}%
                          </div>
                          <ProgressBar
                            label={stat.label}
                            isLabelHidden
                            value={Math.max(0, Math.min(100, stat.value))}
                            max={100}
                            variant={stat.bar}
                          />
                          <div className="font-mono text-[11px]" style={{ color: "var(--muted)" }}>
                            {stat.sub}
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>
                </div>
              </Card>

              {hybridAi && <HybridAiBenchmarkCard data={hybridAi} />}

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
            <div className="space-y-5">
            {hybridAi && <HybridAiBenchmarkCard data={hybridAi} />}
            <Card padding={6} data-testid="benchmark-empty-state">
              <div className="space-y-4">
                <EmptyState
                  title={
                    allDatasetsMissing
                      ? tr ? "Henüz eşitlenmiş veri seti yok" : "No synced benchmark datasets"
                      : tr ? "Henüz benchmark sonucu yok" : "No benchmark results yet"
                  }
                  description={
                    allDatasetsMissing
                      ? tr
                        ? "Testi başlatmadan önce harici benchmark depolarını eşitleyin."
                        : "Sync the external benchmark repositories before running the evaluation."
                      : t("bench.empty")
                  }
                  actions={
                    allDatasetsMissing ? (
                      <Button
                        variant="primary"
                        size="sm"
                        isLoading={syncing}
                        icon={!syncing ? <RefreshCw className="w-3.5 h-3.5" /> : undefined}
                        label={syncing ? t("bench.syncing") : t("bench.sync")}
                        onClick={() => void handleSync()}
                      />
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        isLoading={running}
                        icon={!running ? <Play className="w-3.5 h-3.5" /> : undefined}
                        label={running ? t("bench.running") : t("bench.run")}
                        onClick={() => void handleRun()}
                      />
                    )
                  }
                />

                {datasets.length > 0 && (
                  <div className="flex flex-wrap justify-center gap-2">
                    {datasets.map((ds) => {
                      const missing =
                        ds.synced === false ||
                        ds.status === "missing" ||
                        (ds as { present?: boolean }).present === false;
                      return (
                        <StatusPill
                          key={ds.id}
                          tone={missing ? "caution" : "safe"}
                          label={`${ds.label}: ${missing ? (tr ? "Eşitlenmedi" : "Not synced") : ds.case_count ?? 0}`}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </Card>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
