import { useEffect, useState } from "react";
import { Check, Copy, Download, Gauge, Layers, Loader2, Play } from "lucide-react";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { saveExportFile } from "../../lib/windowBridge";
import type { AblationReport, LatencyReport } from "../../lib/types";
import { SpotlightCard } from "../reactbits/SpotlightCard";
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

  return (
    <div className="space-y-5" data-testid="ablation-latency-panel">
      {error && (
        <div
          className="px-3.5 py-2.5 rounded-[10px] text-[12.5px]"
          style={{ background: "var(--critical-bg)", color: "var(--critical)" }}
        >
          {error}
        </div>
      )}

      {/* Ablation Study Card */}
      <SpotlightCard className="p-5 space-y-4" style={{ borderRadius: 12 }} data-testid="ablation-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <MacSquircleIcon icon={Layers} tone="violet" size={28} />
            <div className="min-w-0">
              <h2 className="m-0 text-[15px] font-semibold" style={{ color: "var(--ink-strong)" }}>
                {tr ? "Katman Ablasyon Çalışması" : "Layer Ablation Study"}
              </h2>
              <p className="m-0 text-[12px]" style={{ color: "var(--muted)" }}>
                {tr
                  ? "Ham kurallar, normalizasyon, AST ve tam statik+SCA katmanlarının tek tek katkısını ölçer."
                  : "Measures precision, recall, F1, and FPR across raw rules, normalization, AST, and full static+SCA."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {ablation?.latex && (
              <>
                <button
                  type="button"
                  onClick={() => void copyLatex("ablation", ablation.latex)}
                  className="btn-secondary !h-8 !px-2.5 text-[12px]"
                >
                  {copied === "ablation" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>LaTeX</span>
                </button>
                <button
                  type="button"
                  onClick={() => void downloadLatex("toollens-ablation.tex", ablation.latex)}
                  className="btn-ghost !h-8 !w-8 !p-0"
                  aria-label="Download Ablation LaTeX"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            <button
              type="button"
              disabled={runningAblation}
              onClick={() => void handleRunAblation()}
              className="btn-primary !h-8 !px-3 text-[12px]"
              data-testid="run-ablation-btn"
            >
              {runningAblation ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              <span>{runningAblation ? (tr ? "Çalıştırılıyor…" : "Running…") : (tr ? "Ablasyonu Çalıştır" : "Run Ablation")}</span>
            </button>
          </div>
        </div>

        {ablation?.rows?.length && (ablation.total_cases ?? 0) > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse tabular-num text-[12.5px]">
              <thead>
                <tr className="border-b border-[var(--border)] text-[11.5px]" style={{ color: "var(--muted)" }}>
                  <th className="py-2 pr-3 font-medium">{tr ? "Yapılandırma" : "Configuration"}</th>
                  <th className="py-2 px-2 text-right font-medium">Precision</th>
                  <th className="py-2 px-2 text-right font-medium">Recall</th>
                  <th className="py-2 px-2 text-right font-medium">F1</th>
                  <th className="py-2 px-2 text-right font-medium">FPR</th>
                  <th className="py-2 pl-2 text-right font-medium">{tr ? "Ort. ms" : "Avg ms"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {ablation.rows.map((row) => (
                  <tr key={row.config_id}>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium" style={{ color: "var(--ink-strong)" }}>
                        {tr ? row.label_tr : row.label_en}
                      </div>
                      <div className="mono-num text-[11px]" style={{ color: "var(--muted)" }}>
                        {row.config_id} · TP={row.tp} FP={row.fp} TN={row.tn} FN={row.fn}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right font-medium" style={{ color: "var(--ink-strong)" }}>{pct(row.precision)}</td>
                    <td className="py-2.5 px-2 text-right" style={{ color: "var(--accent)" }}>{pct(row.recall)}</td>
                    <td className="py-2.5 px-2 text-right font-medium" style={{ color: "var(--ink-strong)" }}>{pct(row.f1)}</td>
                    <td className="py-2.5 px-2 text-right" style={{ color: row.fpr === 0 ? "var(--safe)" : "var(--caution)" }}>{pct(row.fpr)}</td>
                    <td className="py-2.5 pl-2 text-right mono-num" style={{ color: "var(--muted)" }}>{row.avg_ms.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-6 text-center text-[12.5px]" style={{ color: "var(--muted)" }}>
            {ablation && (ablation.total_cases ?? 0) === 0
              ? tr
                ? "Eşitlenmiş benchmark deposu bulunamadı (0 vaka). Önce 'MCP' sekmesinden gerçek MCP depolarını eşitleyin."
                : "No synced benchmark repositories found (0 cases). Sync the real MCP datasets from the 'MCP' tab first."
              : tr
                ? "Henüz ablasyon sonucu yok. 4 katmanlı karşılaştırma tablosu için 'Ablasyonu Çalıştır' butonuna tıklayın."
                : "No ablation result cached yet. Click 'Run Ablation' to generate the 4-layer comparison table."}
          </div>
        )}
      </SpotlightCard>

      {/* Proxy Latency Micro-Benchmark Card */}
      <SpotlightCard className="p-5 space-y-4" style={{ borderRadius: 12 }} data-testid="latency-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <MacSquircleIcon icon={Gauge} tone="emerald" size={28} />
            <div className="min-w-0">
              <h2 className="m-0 text-[15px] font-semibold" style={{ color: "var(--ink-strong)" }}>
                {tr ? "Proxy Gecikme Mikro-Benchmark'ı" : "Proxy Latency Micro-Benchmark"}
              </h2>
              <p className="m-0 text-[12px]" style={{ color: "var(--muted)" }}>
                {tr
                  ? "Canlı MITM guardrails denetim ek yükünü (p50/p95/p99 ms ve saniyedeki çerçeve) ölçer."
                  : "Measures inline MITM guardrails overhead (p50/p95/p99 ms and frames per second)."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {latency?.latex && (
              <>
                <button
                  type="button"
                  onClick={() => void copyLatex("latency", latency.latex)}
                  className="btn-secondary !h-8 !px-2.5 text-[12px]"
                >
                  {copied === "latency" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>LaTeX</span>
                </button>
                <button
                  type="button"
                  onClick={() => void downloadLatex("toollens-latency.tex", latency.latex)}
                  className="btn-ghost !h-8 !w-8 !p-0"
                  aria-label="Download Latency LaTeX"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            <button
              type="button"
              disabled={runningLatency}
              onClick={() => void handleRunLatency()}
              className="btn-primary !h-8 !px-3 text-[12px]"
              data-testid="run-latency-btn"
            >
              {runningLatency ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              <span>{runningLatency ? (tr ? "Ölçülüyor…" : "Measuring…") : (tr ? "Gecikmeyi Ölç" : "Run Latency")}</span>
            </button>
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
                <div
                  key={stat.label}
                  className="p-3 rounded-[10px] border border-[var(--border)]"
                  style={{ background: "var(--elevated)" }}
                >
                  <div className="text-[11px]" style={{ color: "var(--muted)" }}>{stat.label}</div>
                  <div className="mono-num text-[16px] font-semibold mt-0.5" style={{ color: "var(--ink-strong)" }}>
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse tabular-num text-[12.5px]">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[11.5px]" style={{ color: "var(--muted)" }}>
                    <th className="py-2 pr-3 font-medium">{tr ? "Kategori" : "Category"}</th>
                    <th className="py-2 px-2 text-right font-medium">N</th>
                    <th className="py-2 px-2 text-right font-medium">p50 ms</th>
                    <th className="py-2 px-2 text-right font-medium">p95 ms</th>
                    <th className="py-2 px-2 text-right font-medium">p99 ms</th>
                    <th className="py-2 pl-2 text-right font-medium">FPS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {latency.categories.map((cat) => (
                    <tr key={cat.category_id}>
                      <td className="py-2 pr-3">
                        <div className="font-medium" style={{ color: "var(--ink-strong)" }}>
                          {tr ? cat.label_tr : cat.label_en}
                        </div>
                        <div className="mono-num text-[11px]" style={{ color: "var(--muted)" }}>
                          {cat.category_id}
                        </div>
                      </td>
                      <td className="py-2 px-2 text-right" style={{ color: "var(--muted)" }}>{cat.samples}</td>
                      <td className="py-2 px-2 text-right mono-num" style={{ color: "var(--fg)" }}>{cat.p50_ms.toFixed(2)}</td>
                      <td className="py-2 px-2 text-right mono-num" style={{ color: "var(--fg)" }}>{cat.p95_ms.toFixed(2)}</td>
                      <td className="py-2 px-2 text-right mono-num" style={{ color: "var(--fg)" }}>{cat.p99_ms.toFixed(2)}</td>
                      <td className="py-2 pl-2 text-right mono-num" style={{ color: "var(--safe)" }}>{Math.round(cat.throughput_fps)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="py-6 text-center text-[12.5px]" style={{ color: "var(--muted)" }}>
            {tr
              ? "Henüz gecikme ölçümü yok. 400 çerçevelik proxy mikro-benchmark'ı için 'Gecikmeyi Ölç' butonuna tıklayın."
              : "No latency measurement yet. Click 'Run Latency' to run the 400-frame proxy micro-benchmark."}
          </div>
        )}
      </SpotlightCard>
    </div>
  );
}
