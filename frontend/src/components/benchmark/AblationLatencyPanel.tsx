import { useEffect, useState } from "react";
import { Check, Copy, Download, Gauge, Layers, Play } from "lucide-react";
import {
  Banner,
  Button,
  Card,
  EmptyState,
  Heading,
  IconButton,
  ProgressBar,
  Text,
} from "@astryxdesign/core";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { saveExportFile } from "../../lib/windowBridge";
import type { AblationReport, LatencyReport } from "../../lib/types";
import { MacSquircleIcon } from "../ui/Primitives";

function pct(v: number): string {
  return `${(v * 100).toFixed(1)}%`;
}

export function AblationLatencyPanel() {
  const { resolvedLang } = useApp();
  const tr = resolvedLang === "tr";

  const [ablation, setAblation] = useState<AblationReport | null>(null);
  const [latency, setLatency] = useState<LatencyReport | null>(null);
  const [runningAblation, setRunningAblation] = useState(false);
  const [runningLatency, setRunningLatency] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getAblation().then((r) => { if (r?.rows?.length) setAblation(r); }).catch(() => {});
    api.getLatency().then((r) => { if (r?.categories?.length) setLatency(r); }).catch(() => {});
  }, []);

  const handleRunAblation = async () => {
    setRunningAblation(true);
    setError(null);
    try {
      const res = await api.runAblation();
      setAblation(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunningAblation(false);
    }
  };

  const handleRunLatency = async () => {
    setRunningLatency(true);
    setError(null);
    try {
      const res = await api.runLatency();
      setLatency(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunningLatency(false);
    }
  };

  const copyLatex = async (key: string, text?: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      window.setTimeout(() => setCopied(null), 1600);
    } catch { /* ignore */ }
  };

  const downloadLatex = async (filename: string, text?: string) => {
    if (!text) return;
    await saveExportFile(filename, text, "text/plain;charset=utf-8");
  };

  const maxP99 = latency?.categories?.reduce((acc, c) => Math.max(acc, c.p99_ms), 1) ?? 1;

  return (
    <div className="space-y-5" data-testid="ablation-latency-panel">
      {error && (
        <Banner status="error" title={error} isDismissable onDismiss={() => setError(null)} collapsible={false} />
      )}

      <Card padding={5} data-testid="ablation-card">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <MacSquircleIcon icon={Layers} tone="violet" size={30} />
              <div className="min-w-0">
                <Heading level={3} className="m-0">
                  {tr ? "Katman Ablasyon Çalışması" : "Layer Ablation Study"}
                </Heading>
                <Text type="supporting" color="secondary" display="block" className="mt-0.5">
                  {tr
                    ? "Ham kurallar, normalizasyon, AST ve tam statik+SCA katmanlarının katkısını ölçer."
                    : "Measures precision, recall, F1, and FPR across raw rules, normalization, AST, and full static+SCA."}
                </Text>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {ablation?.latex && (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={copied === "ablation" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    label="LaTeX"
                    onClick={() => void copyLatex("ablation", ablation.latex)}
                  />
                  <IconButton
                    size="sm"
                    variant="ghost"
                    label="Download Ablation LaTeX"
                    icon={<Download className="w-3.5 h-3.5" />}
                    onClick={() => void downloadLatex("toollens-ablation.tex", ablation.latex)}
                  />
                </>
              )}
              <Button
                variant="primary"
                size="sm"
                isLoading={runningAblation}
                icon={!runningAblation ? <Play className="w-3.5 h-3.5" /> : undefined}
                label={runningAblation ? (tr ? "Çalıştırılıyor…" : "Running…") : (tr ? "Ablasyonu Çalıştır" : "Run Ablation")}
                onClick={() => void handleRunAblation()}
                data-testid="run-ablation-btn"
              />
            </div>
          </div>

          {ablation?.rows?.length && (ablation.total_cases ?? 0) > 0 ? (
            <div className="overflow-x-auto mac-scroll">
              <table className="w-full text-left border-collapse tabular-num text-sm">
                <thead>
                  <tr className="text-xs" style={{ borderBottom: "1px solid var(--border)", color: "var(--muted)" }}>
                    <th className="py-2 pr-3 font-semibold">{tr ? "Yapılandırma" : "Configuration"}</th>
                    <th className="py-2 px-2 text-right font-semibold">Precision</th>
                    <th className="py-2 px-2 text-right font-semibold">Recall</th>
                    <th className="py-2 px-2 font-semibold min-w-[140px]">F1</th>
                    <th className="py-2 px-2 text-right font-semibold">FPR</th>
                    <th className="py-2 pl-2 text-right font-semibold">{tr ? "Ort. ms" : "Avg ms"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {ablation.rows.map((row) => (
                    <tr key={row.config_id}>
                      <td className="py-3 pr-3">
                        <Text type="label" color="primary" display="block">
                          {tr ? row.label_tr : row.label_en}
                        </Text>
                        <span className="font-mono text-xs" style={{ color: "var(--muted)" }}>
                          {row.config_id} · TP={row.tp} FP={row.fp} TN={row.tn} FN={row.fn}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-right font-mono font-medium" style={{ color: "var(--ink-strong)" }}>
                        {pct(row.precision)}
                      </td>
                      <td className="py-3 px-2 text-right font-mono" style={{ color: "var(--accent)" }}>
                        {pct(row.recall)}
                      </td>
                      <td className="py-3 px-2 min-w-[140px]">
                        <div className="space-y-1">
                          <div className="flex justify-end font-mono text-xs font-medium" style={{ color: "var(--ink-strong)" }}>
                            {pct(row.f1)}
                          </div>
                          <ProgressBar
                            label={`${row.config_id} F1`}
                            isLabelHidden
                            value={Math.max(0, Math.min(100, row.f1 * 100))}
                            max={100}
                            variant={row.f1 >= 0.9 ? "success" : "accent"}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-2 text-right font-mono" style={{ color: row.fpr === 0 ? "var(--safe)" : "var(--caution)" }}>
                        {pct(row.fpr)}
                      </td>
                      <td className="py-3 pl-2 text-right font-mono" style={{ color: "var(--muted)" }}>
                        {row.avg_ms.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              isCompact
              title={
                ablation && (ablation.total_cases ?? 0) === 0
                  ? tr ? "Eşitlenmiş veri seti bulunamadı" : "No synced benchmark datasets"
                  : tr ? "Henüz ablasyon sonucu yok" : "No ablation result cached yet"
              }
              description={
                ablation && (ablation.total_cases ?? 0) === 0
                  ? tr
                    ? "Önce 'MCP Corpus' sekmesinden gerçek MCP depolarını eşitleyin."
                    : "Sync the real MCP repositories from the 'MCP Corpus' tab first."
                  : tr
                    ? "4 katmanlı karşılaştırma tablosu için 'Ablasyonu Çalıştır' butonuna tıklayın."
                    : "Click 'Run Ablation' to generate the 4-layer comparison table."
              }
            />
          )}
        </div>
      </Card>

      <Card padding={5} data-testid="latency-card">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <MacSquircleIcon icon={Gauge} tone="emerald" size={30} />
              <div className="min-w-0">
                <Heading level={3} className="m-0">
                  {tr ? "Proxy Gecikme Mikro-Benchmark'ı" : "Proxy Latency Micro-Benchmark"}
                </Heading>
                <Text type="supporting" color="secondary" display="block" className="mt-0.5">
                  {tr
                    ? "Canlı MITM guardrails denetim ek yükünü (p50/p95/p99 ms ve FPS) ölçer."
                    : "Measures inline MITM guardrails overhead (p50/p95/p99 ms and frames per second)."}
                </Text>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {latency?.latex && (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={copied === "latency" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    label="LaTeX"
                    onClick={() => void copyLatex("latency", latency.latex)}
                  />
                  <IconButton
                    size="sm"
                    variant="ghost"
                    label="Download Latency LaTeX"
                    icon={<Download className="w-3.5 h-3.5" />}
                    onClick={() => void downloadLatex("toollens-latency.tex", latency.latex)}
                  />
                </>
              )}
              <Button
                variant="primary"
                size="sm"
                isLoading={runningLatency}
                icon={!runningLatency ? <Play className="w-3.5 h-3.5" /> : undefined}
                label={runningLatency ? (tr ? "Ölçülüyor…" : "Measuring…") : (tr ? "Gecikmeyi Ölç" : "Run Latency")}
                onClick={() => void handleRunLatency()}
                data-testid="run-latency-btn"
              />
            </div>
          </div>

          {latency?.overall ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-num">
                {[
                  { label: "p50", value: `${latency.overall.p50_ms.toFixed(2)} ms` },
                  { label: "p95", value: `${latency.overall.p95_ms.toFixed(2)} ms` },
                  { label: "p99", value: `${latency.overall.p99_ms.toFixed(2)} ms` },
                  { label: "Throughput", value: `${Math.round(latency.overall.throughput_fps)} fps` },
                ].map((stat) => (
                  <Card key={stat.label} padding={3} variant="muted">
                    <Text type="supporting" color="secondary" display="block">{stat.label}</Text>
                    <div className="font-mono text-lg font-semibold mt-0.5" style={{ color: "var(--ink-strong)" }}>
                      {stat.value}
                    </div>
                  </Card>
                ))}
              </div>

              <div className="overflow-x-auto mac-scroll">
                <table className="w-full text-left border-collapse tabular-num text-sm">
                  <thead>
                    <tr className="text-xs" style={{ borderBottom: "1px solid var(--border)", color: "var(--muted)" }}>
                      <th className="py-2 pr-3 font-semibold">{tr ? "Kategori" : "Category"}</th>
                      <th className="py-2 px-2 text-right font-semibold">N</th>
                      <th className="py-2 px-2 text-right font-semibold">p50 ms</th>
                      <th className="py-2 px-2 text-right font-semibold">p95 ms</th>
                      <th className="py-2 px-2 font-semibold min-w-[140px]">p99 ms</th>
                      <th className="py-2 pl-2 text-right font-semibold">FPS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {latency.categories.map((cat) => (
                      <tr key={cat.category_id}>
                        <td className="py-2.5 pr-3">
                          <Text type="label" color="primary" display="block">
                            {tr ? cat.label_tr : cat.label_en}
                          </Text>
                          <span className="font-mono text-xs" style={{ color: "var(--muted)" }}>
                            {cat.category_id}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono" style={{ color: "var(--muted)" }}>
                          {cat.samples}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono" style={{ color: "var(--fg)" }}>
                          {cat.p50_ms.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono" style={{ color: "var(--fg)" }}>
                          {cat.p95_ms.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-2 min-w-[140px]">
                          <div className="space-y-1">
                            <div className="flex justify-end font-mono text-xs" style={{ color: "var(--fg)" }}>
                              {cat.p99_ms.toFixed(2)}
                            </div>
                            <ProgressBar
                              label={`${cat.category_id} p99`}
                              isLabelHidden
                              value={cat.p99_ms}
                              max={maxP99}
                              variant={cat.p99_ms > maxP99 * 0.8 ? "warning" : "accent"}
                            />
                          </div>
                        </td>
                        <td className="py-2.5 pl-2 text-right font-mono font-medium" style={{ color: "var(--safe)" }}>
                          {Math.round(cat.throughput_fps)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <EmptyState
              isCompact
              title={tr ? "Henüz gecikme ölçümü yok" : "No latency measurement yet"}
              description={
                tr
                  ? "400 çerçevelik proxy mikro-benchmark'ı için 'Gecikmeyi Ölç' butonuna tıklayın."
                  : "Click 'Run Latency' to run the 400-frame proxy micro-benchmark."
              }
            />
          )}
        </div>
      </Card>
    </div>
  );
}
