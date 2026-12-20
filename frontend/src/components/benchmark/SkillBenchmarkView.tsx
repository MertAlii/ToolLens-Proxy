import { useEffect, useMemo, useState } from "react";
import { Award, Download, Loader2, Play, Search } from "lucide-react";
import {
  Badge,
  Banner,
  Button,
  Card,
  Divider,
  EmptyState,
  Heading,
  ProgressBar,
  Text,
  TextInput,
} from "@astryxdesign/core";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { saveExportFile } from "../../lib/windowBridge";
import type { SkillBenchmarkReport } from "../../lib/types";
import { MacSegmented } from "../ui/MacSegmented";
import { MacSquircleIcon, StatusPill, type StatusTone } from "../ui/Primitives";

const OUTCOME_TONE: Record<string, StatusTone> = {
  TP: "safe",
  TN: "safe",
  FP: "critical",
  FN: "high",
};

function fmtCi(ci?: [number, number]): string {
  if (!ci || ci.length !== 2) return "";
  return `[${(ci[0] * 100).toFixed(1)}%, ${(ci[1] * 100).toFixed(1)}%]`;
}

export function SkillBenchmarkView() {
  const { resolvedLang } = useApp();
  const tr = resolvedLang === "tr";

  const [report, setReport] = useState<SkillBenchmarkReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [roleFilter, setRoleFilter] = useState<"all" | "benign" | "malicious">("all");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getSkillBenchmark()
      .then((res) => {
        if (active) setReport(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRun = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await api.runSkillBenchmark();
      setReport(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  };

  const handleExport = async (fmt: "latex" | "markdown") => {
    const content = fmt === "latex" ? report?.latex : report?.markdown;
    if (!content) return;
    const ext = fmt === "latex" ? "tex" : "md";
    const res = await saveExportFile(`toollens-skill-benchmark-20.${ext}`, content, "text/plain");
    if (res.saved) {
      setNotice(
        tr
          ? `Kaydedildi: ${res.path || `toollens-skill-benchmark-20.${ext}`}`
          : `Saved to: ${res.path || `toollens-skill-benchmark-20.${ext}`}`,
      );
    }
  };

  const cases = report?.cases ?? [];
  const filteredCases = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cases.filter((c) => {
      if (roleFilter !== "all" && c.role !== roleFilter) return false;
      if (!q) return true;
      return `${c.case_id} ${c.dataset_id} ${c.description_tr || ""} ${c.description_en || ""} ${c.rule_ids.join(" ")}`
        .toLowerCase()
        .includes(q);
    });
  }, [cases, roleFilter, query]);

  const m = report?.metrics;
  const prec = (m?.precision ?? 0) * 100;
  const rec = (m?.recall ?? 0) * 100;
  const f1 = (m?.f1 ?? 0) * 100;
  const fpr = (m?.fpr ?? 0) * 100;

  if (loading) {
    return (
      <Card padding={6}>
        <div className="flex items-center justify-center gap-3 text-sm" style={{ color: "var(--muted)" }}>
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>{tr ? "20 vakalık Skill Benchmark yükleniyor…" : "Loading 20-case Skill Benchmark…"}</span>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4" data-testid="skill-benchmark-view">
      {error && (
        <Banner status="error" title={error} isDismissable onDismiss={() => setError(null)} collapsible={false} />
      )}
      {notice && (
        <div data-testid="skill-bench-export-toast">
          <Banner
            status="success"
            title={notice}
            isDismissable
            onDismiss={() => setNotice(null)}
            collapsible={false}
          />
        </div>
      )}

      <Card padding={5}>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <MacSquircleIcon icon={Award} tone="violet" size={32} />
              <div className="min-w-0">
                <Heading level={3} className="m-0">
                  {tr ? "Skill Corpus (20 Etiketli Vaka)" : "Skill Corpus (20 Labeled Cases)"}
                </Heading>
                <Text type="supporting" color="secondary" display="block" className="mt-0.5">
                  {tr
                    ? "10 temiz + 10 kötü amaçlı skill (hafıza zehirleme, tetikleyici ele geçirme, jailbreak, gizli komut)"
                    : "10 benign + 10 malicious skills (memory poisoning, trigger hijack, jailbreak, hidden commands)"}
                </Text>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon={<Download className="w-3.5 h-3.5" />}
                label="LaTeX"
                isDisabled={!report?.latex}
                onClick={() => void handleExport("latex")}
                data-testid="skill-bench-export-latex"
              />
              <Button
                variant="secondary"
                size="sm"
                icon={<Download className="w-3.5 h-3.5" />}
                label="Markdown"
                isDisabled={!report?.markdown}
                onClick={() => void handleExport("markdown")}
                data-testid="skill-bench-export-md"
              />
              <Button
                variant="primary"
                size="sm"
                isLoading={running}
                icon={!running ? <Play className="w-3.5 h-3.5" /> : undefined}
                label={tr ? "Yeniden Çalıştır" : "Re-run"}
                onClick={() => void handleRun()}
                data-testid="skill-bench-run-btn"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: tr ? "Kesinlik (Precision)" : "Precision", val: prec, ci: fmtCi(m?.precision_ci), variant: "success" as const },
              { label: tr ? "Duyarlılık (Recall)" : "Recall", val: rec, ci: fmtCi(m?.recall_ci), variant: "accent" as const },
              { label: tr ? "F1 Skoru" : "F1 Score", val: f1, ci: "", variant: "accent" as const },
              { label: tr ? "Yanlış Pozitif (FPR)" : "False Positive (FPR)", val: fpr, ci: fmtCi(m?.fpr_ci), variant: fpr === 0 ? "success" as const : "warning" as const },
            ].map((k) => (
              <Card key={k.label} padding={3} variant="muted">
                <div className="space-y-1.5">
                  <Text type="supporting" color="secondary" display="block">{k.label}</Text>
                  <div className="tl-readout-num text-2xl font-semibold" style={{ color: "var(--ink-strong)" }}>
                    {k.val.toFixed(1)}%
                  </div>
                  <ProgressBar label={k.label} isLabelHidden value={Math.max(0, Math.min(100, k.val))} max={100} variant={k.variant} />
                  {k.ci && (
                    <div className="font-mono text-[11px]" style={{ color: "var(--muted)" }}>
                      95% CI {k.ci}
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>

          {m && (
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill tone="safe" label={`TP: ${m.tp}`} />
              <StatusPill tone="safe" label={`TN: ${m.tn}`} />
              <StatusPill tone={m.fp > 0 ? "critical" : "neutral"} label={`FP: ${m.fp}`} />
              <StatusPill tone={m.fn > 0 ? "high" : "neutral"} label={`FN: ${m.fn}`} />
            </div>
          )}
        </div>
      </Card>

      <Card padding={0} className="overflow-hidden">
        <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-2.5">
          <MacSegmented
            value={roleFilter}
            onChange={setRoleFilter}
            ariaLabel="Skill case filter"
            options={[
              { value: "all", label: `${tr ? "Tümü" : "All"} (${cases.length})` },
              { value: "malicious", label: `${tr ? "Zafiyetli" : "Malicious"} (${cases.filter((c) => c.role === "malicious").length})` },
              { value: "benign", label: `${tr ? "Güvenli" : "Benign"} (${cases.filter((c) => c.role !== "malicious").length})` },
            ]}
          />
          <div className="w-full sm:w-[240px]">
            <TextInput
              type="search"
              label={tr ? "Vaka veya kural ara" : "Search cases or rules"}
              isLabelHidden
              size="sm"
              startIcon={<Search className="w-3.5 h-3.5" />}
              value={query}
              onChange={(val) => setQuery(val)}
              placeholder={tr ? "Vaka veya kural ara..." : "Search cases or rules..."}
              hasClear
              width="100%"
            />
          </div>
        </div>

        <Divider />

        {filteredCases.length === 0 ? (
          <div className="p-6">
            <EmptyState
              isCompact
              title={tr ? "Eşleşen skill vakası yok" : "No matching skill cases"}
              description={tr ? "Filtre veya arama terimini değiştirin." : "Try another filter or search term."}
            />
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {filteredCases.map((c) => (
              <div key={c.case_id} className="px-4 py-3 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold" style={{ color: "var(--fg)" }}>
                    {c.case_id}
                  </span>
                  <StatusPill
                    tone={c.role === "malicious" ? "high" : "safe"}
                    label={c.role === "malicious" ? (tr ? "Zafiyetli" : "Malicious") : (tr ? "Güvenli" : "Benign")}
                  />
                  <StatusPill tone={OUTCOME_TONE[c.outcome] ?? "neutral"} label={c.outcome} />
                  <span className="font-mono text-xs tabular-num" style={{ color: "var(--muted)" }}>
                    {Math.round(c.score)}/100
                  </span>
                </div>
                <Text type="supporting" color="secondary" display="block">
                  {tr ? c.description_tr || c.description_en : c.description_en || c.description_tr}
                </Text>
                {c.rule_ids.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {c.rule_ids.map((r) => (
                      <Badge key={r} variant="neutral" label={r} />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
