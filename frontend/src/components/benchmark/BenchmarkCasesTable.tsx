import { useMemo, useState } from "react";
import { ChevronRight, ExternalLink, Search, ShieldAlert, ShieldCheck } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Divider,
  EmptyState,
  Heading,
  Text,
  TextInput,
} from "@astryxdesign/core";
import { useApp } from "../../lib/theme";
import type { BenchmarkCaseRecord, BenchmarkDatasetMeta, Verdict } from "../../lib/types";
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
  const [selectedCase, setSelectedCase] = useState<EnrichedCaseRecord | null>(null);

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
    <Card padding={0} className="overflow-hidden">
      <div className="px-5 py-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <Heading level={3} className="m-0 tabular-num">
              {t("bench.cases")} ({visibleCases.length}
              {visibleCases.length !== cases.length ? ` / ${cases.length}` : ""})
            </Heading>
            <Text type="supporting" color="secondary" display="block" className="mt-0.5">
              {tr
                ? "Açıklama, kurallar ve GitHub kaynak bağlantısı için bir vakaya tıklayın."
                : "Select any case to inspect its explanation, matched rules, and source link."}
            </Text>
          </div>

          <div className="w-full sm:w-[250px]">
            <TextInput
              type="search"
              label={tr ? "Vaka veya kural ara" : "Filter cases or rules"}
              isLabelHidden
              size="sm"
              startIcon={<Search className="w-3.5 h-3.5" />}
              value={query}
              onChange={(val) => setQuery(val)}
              placeholder={tr ? "Vaka veya kural ara…" : "Filter cases or rules…"}
              hasClear
              width="100%"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant={datasetFilter === "all" ? "primary" : "secondary"}
              size="sm"
              label={`${t("skills.all")} (${cases.length})`}
              onClick={() => onFilterDataset("all")}
            />
            {datasets.map((ds) => {
              const dsCount = cases.filter((c) => c.dataset_id === ds.id).length;
              return (
                <Button
                  key={ds.id}
                  variant={datasetFilter === ds.id ? "primary" : "secondary"}
                  size="sm"
                  label={`${datasetShortName(ds)} (${dsCount})`}
                  onClick={() => onFilterDataset(ds.id)}
                />
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(["all", "TP", "TN", "FP", "FN"] as const).map((key) => {
              const active = outcomeFilter === key;
              const label = key === "all" ? (tr ? "Tümü" : "All") : key;
              return (
                <Button
                  key={key}
                  variant={active ? "primary" : "ghost"}
                  size="sm"
                  label={`${label} · ${outcomeCounts[key]}`}
                  onClick={() => onFilterOutcome(key)}
                />
              );
            })}
          </div>
        </div>
      </div>

      <Divider />

      {visibleCases.length === 0 ? (
        <div className="p-6">
          <EmptyState
            isCompact
            title={tr ? "Eşleşen vaka bulunamadı" : "No matching cases"}
            description={
              tr
                ? "Farklı bir veri seti, sonuç filtresi veya arama terimi deneyin."
                : "Try adjusting the dataset filter, outcome filter, or search query."
            }
          />
        </div>
      ) : (
        <div className="overflow-x-auto mac-scroll">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr
                className="text-xs"
                style={{
                  borderBottom: "1px solid var(--border)",
                  background: "var(--subtle)",
                  color: "var(--muted)",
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
            <tbody className="divide-y divide-[var(--border)]">
              {visibleCases.map((c) => {
                const desc = caseDescription(c);
                const title = c.label && c.label !== c.case_id ? c.label : c.case_id;
                return (
                  <tr
                    key={c.case_id}
                    onClick={() => setSelectedCase(c)}
                    className="row-interactive cursor-pointer"
                    data-testid="benchmark-case-row"
                  >
                    <td className="py-3 px-4 align-top">
                      <div className="flex items-start gap-2 min-w-0">
                        <ChevronRight className="w-3.5 h-3.5 shrink-0 mt-1" style={{ color: "var(--muted)" }} />
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Text type="label" color="primary" className="break-words">
                              {title}
                            </Text>
                            <span className="font-mono text-xs" style={{ color: "var(--muted)" }}>
                              {c.case_id}
                            </span>
                          </div>
                          <Text type="supporting" color="secondary" display="block" className="leading-snug">
                            {desc}
                          </Text>
                          {c.rule_ids.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1 pt-0.5">
                              {c.rule_ids.slice(0, 3).map((rid) => (
                                <Badge key={rid} variant="neutral" label={rid} />
                              ))}
                              {c.rule_ids.length > 3 && (
                                <span className="font-mono text-xs" style={{ color: "var(--muted)" }}>
                                  +{c.rule_ids.length - 3}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-2 align-top hidden sm:table-cell">
                      <span className="font-mono text-xs" style={{ color: "var(--muted)" }}>
                        {c.language}
                      </span>
                    </td>

                    <td className="py-3 px-2 align-top hidden md:table-cell">
                      <Badge
                        variant={c.expected_vulnerable ? "warning" : "success"}
                        icon={c.expected_vulnerable ? <ShieldAlert className="w-3 h-3" /> : <ShieldCheck className="w-3 h-3" />}
                        label={c.expected_vulnerable ? (tr ? "Zafiyetli" : "Vulnerable") : (tr ? "Güvenli" : "Safe")}
                      />
                    </td>

                    <td className="py-3 px-2 align-top">
                      <div className="flex flex-col items-start gap-1">
                        <StatusPill tone={verdictTone(c.verdict)} label={verdictLabel(c.verdict)} />
                        <span className="tabular-num font-mono text-xs" style={{ color: "var(--muted)" }}>
                          {c.score === null ? "—" : `${c.score.toFixed(1)} / 100`}
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-2 align-top">
                      <StatusPill tone={outcomeTone(c.outcome)} label={c.outcome} />
                    </td>

                    <td className="py-3 px-4 align-top text-right" onClick={(e) => e.stopPropagation()}>
                      {c.source_url ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<ExternalLink className="w-3 h-3" />}
                          label="GitHub"
                          href={c.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                        />
                      ) : (
                        <span className="tabular-num font-mono text-xs" style={{ color: "var(--muted)" }}>
                          {Math.round(c.duration_ms)} ms
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selectedCase && (
        <BenchmarkCaseDetail
          item={selectedCase}
          description={caseDescription(selectedCase)}
          tr={tr}
          open={Boolean(selectedCase)}
          onClose={() => setSelectedCase(null)}
        />
      )}
    </Card>
  );
}
