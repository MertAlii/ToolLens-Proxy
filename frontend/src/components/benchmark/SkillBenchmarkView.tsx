import { useEffect, useMemo, useState } from "react";
import { Award, Check, Download, Loader2, Play, Search } from "lucide-react";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { saveExportFile } from "../../lib/windowBridge";
import type { SkillBenchmarkReport } from "../../lib/types";
import { SpotlightCard } from "../reactbits/SpotlightCard";
import { CountUp } from "../reactbits/CountUp";
import { MacSegmented } from "../ui/MacSegmented";
import { StatusPill, type StatusTone } from "../ui/Primitives";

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
      setNotice(tr ? `Kaydedildi: ${res.path || `toollens-skill-benchmark-20.${ext}`}` : `Saved to: ${res.path || `toollens-skill-benchmark-20.${ext}`}`);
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
      <SpotlightCard className="p-8 flex items-center justify-center gap-3 text-[13px] text-[var(--muted)]">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>{tr ? "20 vakalık Skill Benchmark yükleniyor…" : "Loading 20-case Skill Benchmark…"}</span>
      </SpotlightCard>
    );
  }

  return (
    <div className="space-y-4" data-testid="skill-benchmark-view">
      {error && (
        <div className="px-3.5 py-2.5 rounded-xl text-[12.5px]" style={{ background: "var(--critical-bg)", color: "var(--critical)" }}>
          {error}
        </div>
      )}
      {notice && (
        <div className="px-3.5 py-2.5 rounded-xl flex items-center gap-2 text-[12.5px]" style={{ background: "var(--safe-bg)", color: "var(--safe)" }} data-testid="skill-bench-export-toast">
          <Check className="w-4 h-4 shrink-0" />
          <span className="break-all">{notice}</span>
        </div>
      )}

      <SpotlightCard className="p-5 space-y-4" style={{ borderRadius: 12 }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-[8px] flex items-center justify-center bg-[var(--subtle-soft)] border border-[var(--border)] text-[var(--ink-strong)]">
              <Award className="w-4.5 h-4.5" />
            </span>
            <div>
              <div className="text-[14px] font-medium text-[var(--ink-strong)]">
                {tr ? "Skill Benchmark (20 Etiketli Vaka)" : "Skill Benchmark (20 Labeled Cases)"}
              </div>
              <div className="text-[12px] text-[var(--muted)]">
                {tr ? "10 temiz + 10 kötü amaçlı skill (hafıza zehirleme, tetikleyici ele geçirme, jailbreak, gizli komut)" : "10 benign + 10 malicious skills (memory poisoning, trigger hijack, jailbreak, hidden commands)"}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void handleExport("latex")} disabled={!report?.latex} className="btn-secondary !h-8 !px-3 text-[12px]" data-testid="skill-bench-export-latex">
              <Download className="w-3.5 h-3.5" />
              <span>LaTeX</span>
            </button>
            <button type="button" onClick={() => void handleExport("markdown")} disabled={!report?.markdown} className="btn-secondary !h-8 !px-3 text-[12px]" data-testid="skill-bench-export-md">
              <Download className="w-3.5 h-3.5" />
              <span>Markdown</span>
            </button>
            <button type="button" onClick={() => void handleRun()} disabled={running} className="btn-primary !h-8 !px-3 text-[12px]" data-testid="skill-bench-run-btn">
              {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              <span>{tr ? "Yeniden Çalıştır" : "Re-run"}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: tr ? "Kesinlik (Precision)" : "Precision", val: prec, ci: fmtCi(m?.precision_ci) },
            { label: tr ? "Duyarlılık (Recall)" : "Recall", val: rec, ci: fmtCi(m?.recall_ci) },
            { label: tr ? "F1 Skoru" : "F1 Score", val: f1, ci: "" },
            { label: tr ? "Yanlış Pozitif (FPR)" : "False Positive (FPR)", val: fpr, ci: fmtCi(m?.fpr_ci) },
          ].map((k) => (
            <div key={k.label} className="p-3.5 rounded-[10px] border border-[var(--border)] bg-[var(--subtle-soft)] space-y-0.5">
              <div className="text-[11.5px] text-[var(--muted)]">{k.label}</div>
              <div className="tl-readout-num text-[24px] font-medium text-[var(--ink-strong)]">
                <CountUp to={k.val} decimals={1} suffix="%" />
              </div>
              {k.ci && <div className="font-mono text-[10.5px] text-[var(--muted)]">95% CI {k.ci}</div>}
            </div>
          ))}
        </div>

        {m && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <StatusPill tone="safe" label={`TP: ${m.tp}`} />
            <StatusPill tone="safe" label={`TN: ${m.tn}`} />
            <StatusPill tone={m.fp > 0 ? "critical" : "neutral"} label={`FP: ${m.fp}`} />
            <StatusPill tone={m.fn > 0 ? "high" : "neutral"} label={`FN: ${m.fn}`} />
          </div>
        )}
      </SpotlightCard>

      <SpotlightCard className="p-4 space-y-3" style={{ borderRadius: 16 }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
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
          <div className="relative w-full sm:w-[240px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr ? "Vaka veya kural ara..." : "Search cases or rules..."}
              className="field !h-8 !pl-8 w-full"
            />
          </div>
        </div>

        <div className="divide-y divide-[var(--border)]">
          {filteredCases.map((c) => (
            <div key={c.case_id} className="py-2.5 flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[12.5px] font-semibold text-[var(--fg)]">{c.case_id}</span>
                  <StatusPill tone={c.role === "malicious" ? "high" : "safe"} label={c.role === "malicious" ? (tr ? "Zafiyetli" : "Malicious") : (tr ? "Güvenli" : "Benign")} />
                  <StatusPill tone={OUTCOME_TONE[c.outcome] ?? "neutral"} label={c.outcome} />
                  <span className="font-mono text-[11px] text-[var(--muted)]">{Math.round(c.score)}/100</span>
                </div>
                <div className="text-[12px] text-[var(--muted)]">
                  {tr ? c.description_tr || c.description_en : c.description_en || c.description_tr}
                </div>
                {c.rule_ids.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {c.rule_ids.map((r) => (
                      <span key={r} className="pill-neutral font-mono text-[10.5px]">{r}</span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </SpotlightCard>
    </div>
  );
}
