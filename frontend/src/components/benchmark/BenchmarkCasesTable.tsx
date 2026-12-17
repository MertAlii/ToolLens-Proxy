import { Fragment, useMemo, useState } from "react";
import { ChevronRight, ExternalLink, Search, ShieldCheck, ShieldAlert } from "lucide-react";
import { useApp } from "../../lib/theme";
import type {
  BenchmarkCaseRecord,
  BenchmarkDatasetMeta,
  Verdict,
} from "../../lib/types";
import { GlassSurface } from "../reactbits/GlassSurface";
import { StatusPill, type StatusTone } from "../ui/Primitives";
import { BenchmarkCaseDetail } from "./BenchmarkCaseDetail";

export type OutcomeFilter = "all" | "TP" | "TN" | "FP" | "FN";

export type EnrichedDatasetMeta = BenchmarkDatasetMeta & {
  description_en?: string;
  description_tr?: string;
  source_url?: string;
};

export type EnrichedCaseRecord = BenchmarkCaseRecord & {
  description_en?: string;
  description_tr?: string;
  source_url?: string;
};

const DATASET_SHORT_NAMES: Record<string, string> = {
  official_servers: "Official Servers",
  dvmcp: "DVMCP",
  vulnerable_mcp: "VulnerableMCP",
  bad_mcp: "Bad-MCP",
};

function verdictTone(v: Verdict | string): StatusTone {
  if (v === "safe") return "safe";
  if (v === "caution") return "caution";
  if (v === "high_risk") return "high";
  if (v === "critical_risk") return "critical";
  return "neutral";
}

function outcomeTone(outcome: string): StatusTone {
  if (outcome === "TP" || outcome === "TN") return "safe";
  if (outcome === "FN") return "caution";
  return "critical";
}

export function datasetShortName(ds: EnrichedDatasetMeta): string {
  return DATASET_SHORT_NAMES[ds.id] ?? ds.label ?? ds.id;
}

export function BenchmarkCasesTable({
  datasets,
  cases,
  datasetFilter,
  onFilterDataset,
  outcomeFilter,
  onFilterOutcome,
}: {
  datasets: EnrichedDatasetMeta[];
  cases: EnrichedCaseRecord[];
  datasetFilter: string;
  onFilterDataset: (id: string) => void;
  outcomeFilter: OutcomeFilter;
  onFilterOutcome: (outcome: OutcomeFilter) => void;
}) {
  const { resolvedLang, t } = useApp();
  const tr = resolvedLang === "tr";
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const datasetScoped = useMemo(() => {
    if (datasetFilter === "all") return cases;
    return cases.filter((c) => c.dataset_id === datasetFilter);
  }, [cases, datasetFilter]);

  const outcomeCounts = useMemo(() => {
    const counts = { all: datasetScoped.length, TP: 0, TN: 0, FP: 0, FN: 0 };
    for (const c of datasetScoped) {
      if (c.outcome === "TP") counts.TP += 1;
      else if (c.outcome === "TN") counts.TN += 1;
      else if (c.outcome === "FP") counts.FP += 1;
      else if (c.outcome === "FN") counts.FN += 1;
    }
    return counts;
  }, [datasetScoped]);

  const visibleCases = useMemo(() => {
    const q = query.trim().toLowerCase();
    return datasetScoped.filter((c) => {
      if (outcomeFilter !== "all" && c.outcome !== outcomeFilter) return false;
      if (!q) return true;
      const haystack = [
        c.case_id,
        c.label,
        c.dataset_id,
        c.language,
        c.description_tr ?? "",
        c.description_en ?? "",
        ...c.rule_ids,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [datasetScoped, outcomeFilter, query]);

  const verdictLabel = (v: Verdict | string) => {
    if (v === "safe") return t("verdict.safe");
    if (v === "caution") return t("verdict.caution");
    if (v === "high_risk") return t("verdict.high_risk");
    if (v === "critical_risk") return t("verdict.critical_risk");
    return t("verdict.insufficient_evidence");
  };

  const caseDescription = (c: EnrichedCaseRecord) => {
    const text = tr ? c.description_tr || c.description_en : c.description_en || c.description_tr;
    if (text && text.trim()) return text.trim();
    return c.expected_vulnerable
      ? tr
        ? "Kasıtlı güvenlik açığı barındıran test MCP sunucusu."
        : "Test MCP server with an intentional security vulnerability."
      : tr
        ? "Resmi referans MCP sunucusu; güvenli kabul edilir."
        : "Official reference MCP server expected to be safe.";
  };

  return (
    <GlassSurface radius={18} className="overflow-hidden">
      {/* Header & Filters */}
      <div className="px-4 py-3.5 space-y-3" style={{ borderBottom: "1px solid var(--border)" }}>
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <h2
              className="m-0 tabular-num"
              style={{ fontSize: "var(--text-title)", fontWeight: 600, color: "var(--fg)" }}
            >
              {t("bench.cases")} ({visibleCases.length}
              {visibleCases.length !== cases.length ? ` / ${cases.length}` : ""})
            </h2>
            <p className="m-0 mt-0.5" style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>
              {tr
                ? "Açıklama, kurallar ve GitHub kaynak bağlantısı için herhangi bir vakaya tıklayın."
                : "Click any case row for its plain explanation, matched rules, and GitHub source link."}
            </p>
          </div>

          <div className="relative w-full sm:w-[240px]">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--muted)" }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr ? "Vaka veya kural ara…" : "Filter cases or rules…"}
              className="field !h-8 !pl-8 w-full"
            />
          </div>
        </div>

        {/* Dataset Pills + Outcome Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onFilterDataset("all")}
              className={datasetFilter === "all" ? "btn-primary !h-7 !px-2.5" : "btn-secondary !h-7 !px-2.5"}
              style={{ fontSize: "var(--text-caption)" }}
            >
              {t("skills.all")} ({cases.length})
            </button>
            {datasets.map((ds) => {
              const dsCount = cases.filter((c) => c.dataset_id === ds.id).length;
              return (
                <button
                  key={ds.id}
                  type="button"
                  onClick={() => onFilterDataset(ds.id)}
                  className={datasetFilter === ds.id ? "btn-primary !h-7 !px-2.5" : "btn-secondary !h-7 !px-2.5"}
                  style={{ fontSize: "var(--text-caption)" }}
                >
                  {datasetShortName(ds)} ({dsCount})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(["all", "TP", "TN", "FP", "FN"] as const).map((key) => {
              const active = outcomeFilter === key;
              const label = key === "all" ? (tr ? "Tümü" : "All") : key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onFilterOutcome(key)}
                  className={active ? "btn-primary !h-7 !px-2 tabular-num" : "btn-ghost !h-7 !px-2 tabular-num"}
                  style={{
                    fontSize: "var(--text-caption)",
                    borderRadius: "var(--r-full)",
                    border: active ? "1px solid transparent" : "1px solid var(--border)",
                  }}
                >
                  {label} · {outcomeCounts[key]}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Cases Table */}
      {visibleCases.length === 0 ? (
        <div className="p-8 text-center" style={{ color: "var(--muted)", fontSize: "var(--text-meta)" }}>
          {tr ? "Bu filtreyle eşleşen vaka bulunamadı." : "No cases match the current filter."}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse" style={{ fontSize: "var(--text-body)" }}>
            <thead>
              <tr
                style={{
                  borderBottom: "1px solid var(--border)",
                  color: "var(--muted)",
                  fontSize: "var(--text-caption)",
                }}
              >
                <th className="py-2.5 px-4 font-semibold">{tr ? "Vaka ve Açıklama" : "Case & Description"}</th>
                <th className="py-2.5 px-2 font-semibold hidden sm:table-cell">{tr ? "Dil" : "Lang"}</th>
                <th className="py-2.5 px-2 font-semibold hidden md:table-cell">{tr ? "Beklenen" : "Expected"}</th>
                <th className="py-2.5 px-2 font-semibold">{tr ? "Karar" : "Verdict"}</th>
                <th className="py-2.5 px-2 font-semibold">{tr ? "Sonuç" : "Outcome"}</th>
                <th className="py-2.5 px-4 font-semibold text-right">{tr ? "Kaynak" : "Source"}</th>
              </tr>
            </thead>
            <tbody>
              {visibleCases.map((c) => {
                const isOpen = expandedId === c.case_id;
                const desc = caseDescription(c);
                const title = c.label && c.label !== c.case_id ? c.label : c.case_id;
                return (
                  <Fragment key={c.case_id}>
                    <tr
                      onClick={() => setExpandedId(isOpen ? null : c.case_id)}
                      className="row-interactive cursor-pointer"
                      style={{ borderBottom: isOpen ? "none" : "1px solid var(--border)" }}
                      data-testid="benchmark-case-row"
                    >
                      <td className="py-3 px-4 align-top">
                        <div className="flex items-start gap-2 min-w-0">
                          <ChevronRight
                            className="w-3.5 h-3.5 shrink-0 mt-1"
                            style={{
                              color: "var(--muted)",
                              transform: isOpen ? "rotate(90deg)" : "rotate(0deg)",
                              transition: "transform 160ms var(--ease-out)",
                            }}
                          />
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="break-words"
                                style={{ fontSize: "var(--text-meta)", fontWeight: 600, color: "var(--fg)" }}
                              >
                                {title}
                              </span>
                              <span
                                className="mono-num"
                                style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}
                              >
                                {c.case_id}
                              </span>
                            </div>

                            <p
                              className="m-0 leading-snug"
                              style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}
                            >
                              {desc}
                            </p>

                            {c.rule_ids.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                {c.rule_ids.slice(0, 3).map((rid) => (
                                  <span
                                    key={rid}
                                    className="mono-num px-1.5 py-0.5"
                                    style={{
                                      borderRadius: "var(--r-xs)",
                                      background: "var(--subtle)",
                                      border: "1px solid var(--border)",
                                      fontSize: "0.75rem",
                                      color: "var(--fg)",
                                    }}
                                  >
                                    {rid}
                                  </span>
                                ))}
                                {c.rule_ids.length > 3 && (
                                  <span
                                    className="mono-num"
                                    style={{ fontSize: "0.75rem", color: "var(--muted)" }}
                                  >
                                    +{c.rule_ids.length - 3}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-2 align-top hidden sm:table-cell">
                        <span
                          className="mono-num inline-block px-1.5 py-0.5"
                          style={{
                            borderRadius: "var(--r-xs)",
                            background: "var(--subtle)",
                            border: "1px solid var(--border)",
                            color: "var(--muted)",
                            fontSize: "var(--text-caption)",
                          }}
                        >
                          {c.language}
                        </span>
                      </td>

                      <td className="py-3 px-2 align-top hidden md:table-cell">
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 whitespace-nowrap"
                          style={{
                            borderRadius: "var(--r-full)",
                            background: c.expected_vulnerable ? "var(--caution-bg)" : "var(--safe-bg)",
                            color: c.expected_vulnerable ? "var(--caution)" : "var(--safe)",
                            fontSize: "var(--text-caption)",
                            fontWeight: 500,
                          }}
                        >
                          {c.expected_vulnerable ? (
                            <ShieldAlert className="w-3 h-3" />
                          ) : (
                            <ShieldCheck className="w-3 h-3" />
                          )}
                          {c.expected_vulnerable
                            ? tr ? "Zafiyetli" : "Vulnerable"
                            : tr ? "Güvenli" : "Safe"}
                        </span>
                      </td>

                      <td className="py-3 px-2 align-top">
                        <div className="flex flex-col items-start gap-1">
                          <StatusPill tone={verdictTone(c.verdict)} label={verdictLabel(c.verdict)} />
                          <span
                            className="tabular-num mono-num"
                            style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}
                          >
                            {c.score === null ? "—" : `${c.score.toFixed(1)} / 100`}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-2 align-top">
                        <StatusPill tone={outcomeTone(c.outcome)} label={c.outcome} />
                      </td>

                      <td className="py-3 px-4 align-top text-right">
                        {c.source_url ? (
                          <a
                            href={c.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="btn-ghost !h-7 !px-2 inline-flex items-center gap-1 whitespace-nowrap"
                            style={{ fontSize: "var(--text-caption)", color: "var(--accent)" }}
                            title={tr ? "GitHub kaynak kodunu aç" : "Open source on GitHub"}
                          >
                            GitHub
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          <span
                            className="tabular-num"
                            style={{ color: "var(--muted)", fontSize: "var(--text-caption)" }}
                          >
                            {Math.round(c.duration_ms)} ms
                          </span>
                        )}
                      </td>
                    </tr>

                    {isOpen && (
                      <BenchmarkCaseDetail item={c} description={desc} tr={tr} />
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </GlassSurface>
  );
}
