import { useState } from "react";
import { ArrowRight, ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import { Badge, Button, Card, Divider, Heading, ProgressBar, Text } from "@astryxdesign/core";
import { useApp } from "../../lib/theme";
import type { HybridAiBenchmarkSummary } from "../../lib/types";
import { StatusPill, type StatusTone } from "../ui/Primitives";

function verdictTone(verdict: string): StatusTone {
  if (verdict === "safe") return "safe";
  if (verdict === "caution") return "caution";
  if (verdict === "high_risk") return "high";
  if (verdict === "critical_risk") return "critical";
  return "neutral";
}

function verdictLabel(verdict: string, tr: boolean): string {
  if (verdict === "safe") return tr ? "Güvenli" : "Safe";
  if (verdict === "caution") return tr ? "Dikkat" : "Caution";
  if (verdict === "high_risk") return tr ? "Yüksek" : "High";
  if (verdict === "critical_risk") return tr ? "Kritik" : "Critical";
  return verdict;
}

function pct(v: number): string {
  return `${(v * 100).toFixed(1)}%`;
}

function ciFmt(ci: [number, number]): string {
  return `[${(ci[0] * 100).toFixed(1)}%, ${(ci[1] * 100).toFixed(1)}%]`;
}

export function HybridAiBenchmarkCard({ data }: { data: HybridAiBenchmarkSummary }) {
  const { resolvedLang } = useApp();
  const tr = resolvedLang === "tr";
  const [expanded, setExpanded] = useState(true);

  const st = data.static_same_run;
  const hy = data.hybrid_ai;
  const posTotal = data.vulnerable_labs + data.malicious_samples;
  const canon = data.canonical_static_reference;

  return (
    <Card padding={5} data-testid="hybrid-ai-benchmark-card">
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="info"
                label={`v${data.version} · ${data.provider} / ${data.model}`}
              />
              <StatusPill tone="neutral" label={`N=${data.total_mcps} MCP`} />
              <StatusPill
                tone="safe"
                label={
                  tr
                    ? `${data.fp_filtered_total} yanlış alarm filtrelendi`
                    : `${data.fp_filtered_total} FPs filtered`
                }
              />
            </div>
            <div className="flex items-center gap-2 pt-1">
              <Sparkles className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />
              <Heading level={2} className="m-0">
                {tr
                  ? "Hibrit AI Triage Değerlendirmesi"
                  : "Hybrid AI Triage Evaluation"}
              </Heading>
            </div>
            <Text type="supporting" color="secondary" display="block">
              {tr
                ? `Aynı koşumda statik ve AI triage karşılaştırması: ${data.benign_repos} zararsız GitHub MCP deposu, ${data.vulnerable_labs} zafiyetli laboratuvar ve ${data.malicious_samples} zararlı yerel örnek.`
                : `Paired same-run static vs AI triage: ${data.benign_repos} benign GitHub MCP repos, ${data.vulnerable_labs} vulnerable labs, and ${data.malicious_samples} local malicious samples.`}
            </Text>
          </div>

          <Button
            variant="ghost"
            size="sm"
            icon={expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            label={
              expanded
                ? tr ? "Örnekleri gizle" : "Hide examples"
                : tr ? "Örnekleri göster" : "Show examples"
            }
            onClick={() => setExpanded((v) => !v)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Card padding={3} variant="muted">
            <div className="space-y-1.5">
              <Text type="supporting" color="secondary" display="block">
                {tr ? "Zararsız Depo FPR" : "Benign Repo-FPR"}
              </Text>
              <div className="flex items-baseline gap-1.5 flex-wrap">
                <span className="tl-readout-num text-lg font-medium line-through" style={{ color: "var(--muted)" }}>
                  {pct(st.fpr)}
                </span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--muted)" }} />
                <span className="tl-readout-num text-3xl font-semibold" style={{ color: "var(--safe)" }}>
                  {pct(hy.fpr)}
                </span>
              </div>
              <ProgressBar
                label={tr ? "Zararsız Depo FPR" : "Benign Repo-FPR"}
                isLabelHidden
                value={Math.max(0, Math.min(100, hy.fpr * 100))}
                max={100}
                variant="success"
              />
              <div className="font-mono text-[11px]" style={{ color: "var(--muted)" }}>
                {st.fp}/{data.benign_repos} → {hy.fp}/{data.benign_repos} · CI {ciFmt(hy.fpr_ci)}
              </div>
              <div className="font-mono text-[10px]" style={{ color: "var(--muted)" }}>
                {tr
                  ? `Kanonik v${canon.version} statik: ${pct(canon.repo_fpr)} (${canon.repo_benign_fp}/${canon.repo_benign_total})`
                  : `Canonical v${canon.version} static: ${pct(canon.repo_fpr)} (${canon.repo_benign_fp}/${canon.repo_benign_total})`}
              </div>
            </div>
          </Card>

          <Card padding={3} variant="muted">
            <div className="space-y-1.5">
              <Text type="supporting" color="secondary" display="block">
                {tr ? "Duyarlılık (Recall)" : "Recall"}
              </Text>
              <div className="tl-readout-num text-3xl font-semibold" style={{ color: "var(--accent)" }}>
                {pct(hy.recall)}
              </div>
              <ProgressBar
                label="Recall"
                isLabelHidden
                value={Math.max(0, Math.min(100, hy.recall * 100))}
                max={100}
                variant="accent"
              />
              <div className="font-mono text-[11px]" style={{ color: "var(--muted)" }}>
                TP={hy.tp}/{posTotal} · FN={hy.fn}
              </div>
              <div className="font-mono text-[10px]" style={{ color: "var(--muted)" }}>
                {data.vulnerable_labs_recall.hybrid_tp}/{data.vulnerable_labs_recall.total} lab +{" "}
                {data.malicious_samples_recall.hybrid_tp}/{data.malicious_samples_recall.total}{" "}
                {tr ? "zararlı" : "malicious"}
              </div>
            </div>
          </Card>

          <Card padding={3} variant="muted">
            <div className="space-y-1.5">
              <Text type="supporting" color="secondary" display="block">
                {tr ? "Kesinlik (Precision)" : "Precision"}
              </Text>
              <div className="tl-readout-num text-3xl font-semibold" style={{ color: "var(--ink-strong)" }}>
                {pct(hy.precision)}
              </div>
              <ProgressBar
                label="Precision"
                isLabelHidden
                value={Math.max(0, Math.min(100, hy.precision * 100))}
                max={100}
                variant="success"
              />
              <div className="font-mono text-[11px]" style={{ color: "var(--muted)" }}>
                TP={hy.tp} · FP={hy.fp}
              </div>
              <div className="font-mono text-[10px]" style={{ color: "var(--muted)" }}>
                95% CI {ciFmt(hy.precision_ci)}
              </div>
            </div>
          </Card>

          <Card padding={3} variant="muted">
            <div className="space-y-1.5">
              <Text type="supporting" color="secondary" display="block">
                {tr ? "Doğruluk (Accuracy)" : "Accuracy"}
              </Text>
              <div className="tl-readout-num text-3xl font-semibold" style={{ color: "var(--ink-strong)" }}>
                {pct(hy.accuracy)}
              </div>
              <ProgressBar
                label="Accuracy"
                isLabelHidden
                value={Math.max(0, Math.min(100, hy.accuracy * 100))}
                max={100}
                variant="accent"
              />
              <div className="font-mono text-[11px]" style={{ color: "var(--muted)" }}>
                TN={hy.tn} · F1={pct(hy.f1)}
              </div>
              <div className="font-mono text-[10px]" style={{ color: "var(--muted)" }}>
                95% CI {ciFmt(hy.accuracy_ci)}
              </div>
            </div>
          </Card>
        </div>

        {expanded && data.notable_calibrations.length > 0 && (
          <>
            <Divider />
            <div className="space-y-2.5">
              <Text type="label" color="primary" weight="semibold">
                {tr
                  ? "Öne çıkan depo kalibrasyonları (Statik → Hibrit AI)"
                  : "Notable repository calibrations (Static → Hybrid AI)"}
              </Text>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {data.notable_calibrations.map((row) => (
                  <div
                    key={row.name}
                    className="flex items-center justify-between gap-2 rounded-lg px-3 py-2 min-w-0"
                    style={{
                      background: "var(--surface-2)",
                      border: "1px solid var(--border-subtle)",
                    }}
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-xs truncate" style={{ color: "var(--ink-strong)" }}>
                        {row.name}
                      </div>
                      <div className="font-mono text-[10px]" style={{ color: "var(--muted)" }}>
                        {tr
                          ? `${row.ai_fp_count} FP filtrelendi`
                          : `${row.ai_fp_count} FPs filtered`}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <StatusPill
                        tone={verdictTone(row.static_verdict)}
                        label={`${row.static_score.toFixed(1)}`}
                      />
                      <ArrowRight className="w-3 h-3 shrink-0" style={{ color: "var(--muted)" }} />
                      <StatusPill
                        tone={verdictTone(row.hybrid_verdict)}
                        label={`${row.hybrid_score.toFixed(1)} · ${verdictLabel(row.hybrid_verdict, tr)}`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        <div
          className="rounded-lg px-3 py-2 text-[11px] leading-relaxed space-y-1"
          style={{
            background: "var(--surface-2)",
            border: "1px solid var(--border-subtle)",
            color: "var(--muted)",
          }}
        >
          <div>
            <strong style={{ color: "var(--ink-strong)" }}>
              {tr ? "Eşik farkı (metodoloji): " : "Threshold note: "}
            </strong>
            {tr
              ? `Bu depo düzeyi değerlendirme, çift kullanımlı (caution) sunucuları gerçek tehditlerden ayırmak için high_risk | critical_risk eşiğini kullanır. Kanonik ${canon.cases} vakalık statik benchmark (v${canon.version}) ise score >= 10.0 (verdict != safe) eşiğini kullanır (vaka FPR ${pct(canon.case_fpr)}).`
              : `This repo-level evaluation uses high_risk | critical_risk to separate dual-use caution servers from severe threats. The canonical ${canon.cases}-case static benchmark (v${canon.version}) uses score >= 10.0 (verdict != safe, case FPR ${pct(canon.case_fpr)}).`}
          </div>
          {data.remaining_benign_fps.length > 0 && (
            <div>
              <strong style={{ color: "var(--ink-strong)" }}>
                {tr
                  ? `Kalan ${data.remaining_benign_fps.length} zararsız FP: `
                  : `Remaining ${data.remaining_benign_fps.length} benign FPs: `}
              </strong>
              <span className="font-mono">
                {data.remaining_benign_fps
                  .map((r) => `${r.name} (${r.hybrid_score.toFixed(1)})`)
                  .join(", ")}
              </span>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
