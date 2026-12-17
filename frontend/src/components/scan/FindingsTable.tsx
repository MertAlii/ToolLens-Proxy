import { useMemo, useState } from "react";
import { ChevronDown, FileCode2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useApp } from "../../lib/theme";
import type { Finding, ToolContract } from "../../lib/types";
import { StatusPill, type StatusTone } from "../ui/Primitives";
import { SpotlightCard } from "../reactbits/SpotlightCard";

const SEV_TONE: Record<string, StatusTone> = {
  critical: "critical",
  high: "high",
  medium: "caution",
  low: "accent",
  info: "neutral",
};

interface FindingGroup {
  ruleId: string;
  primary: Finding;
  items: Finding[];
}

export function FindingsTable({
  findings,
  tools,
  onAskAi,
}: {
  findings: Finding[];
  tools: ToolContract[];
  onAskAi: (f: Finding) => void;
}) {
  const { resolvedLang, t } = useApp();
  const [tab, setTab] = useState<"findings" | "tools">("findings");
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [openSchemas, setOpenSchemas] = useState<Record<string, boolean>>({});

  const groups = useMemo<FindingGroup[]>(() => {
    const map = new Map<string, Finding[]>();
    for (const f of findings) {
      const key = f.rule_id || f.title;
      const bucket = map.get(key) || [];
      bucket.push(f);
      map.set(key, bucket);
    }
    return Array.from(map.entries()).map(([ruleId, items]) => ({
      ruleId,
      primary: items[0],
      items,
    }));
  }, [findings]);

  return (
    <SpotlightCard className="p-4 sm:p-5 space-y-3" style={{ borderRadius: 16 }} data-testid="findings-table">
      <div className="tabs-underline">
        <button type="button" onClick={() => setTab("findings")} className={`tab-underline-btn ${tab === "findings" ? "is-active" : ""}`}>
          {t("report.findings")} ({findings.length})
        </button>
        <button type="button" onClick={() => setTab("tools")} className={`tab-underline-btn ${tab === "tools" ? "is-active" : ""}`}>
          {t("report.contracts")} ({tools.length})
        </button>
      </div>

      {tab === "findings" ? (
        findings.length === 0 ? (
          <p className="m-0 py-4 text-[13px] text-[var(--safe)]">{t("report.noFindings")}</p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {groups.map((grp) => {
              const f = grp.primary;
              const isOpen = openGroup === grp.ruleId;
              const title = resolvedLang === "tr" && f.title_tr ? f.title_tr : f.title;
              const sev = (f.severity || "info").toLowerCase();

              return (
                <div key={grp.ruleId}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setOpenGroup(isOpen ? null : grp.ruleId)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setOpenGroup(isOpen ? null : grp.ruleId);
                      }
                    }}
                    className="row row-interactive cursor-pointer flex-wrap sm:flex-nowrap !border-b-0"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <StatusPill tone={SEV_TONE[sev] ?? "neutral"} label={sev.charAt(0).toUpperCase() + sev.slice(1)} />
                      {f.owasp_mcp && <StatusPill tone="accent" label={f.owasp_mcp} />}
                      {grp.items.length > 1 && (
                        <span className="pill-neutral font-mono text-[11px]" title={`${grp.items.length} ${t("report.occurrences")}`}>
                          ×{grp.items.length}
                        </span>
                      )}
                      <span className="truncate text-[13px] font-medium text-[var(--fg)]">{title}</span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-mono text-[12px] text-[var(--muted)]">{f.rule_id}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAskAi(f);
                        }}
                        className="btn-secondary !h-6 !px-2.5 text-[11px] text-[var(--accent)]"
                      >
                        {t("report.askAi")}
                      </button>
                      <ChevronDown
                        className="w-3.5 h-3.5 text-[var(--muted)]"
                        style={{
                          transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
                          transition: "transform 160ms var(--ease-out)",
                        }}
                      />
                    </div>
                  </div>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="px-3 pb-3 pt-1 space-y-2.5 text-[12.5px] text-[var(--muted)]">
                          {grp.items.map((occ, occIdx) => {
                            const desc = resolvedLang === "tr" && occ.description_tr ? occ.description_tr : occ.description || "";
                            const rem = resolvedLang === "tr" && occ.remediation_tr ? occ.remediation_tr : occ.remediation || "";
                            return (
                              <div key={occIdx} className="rounded-xl p-3 space-y-2 border border-[var(--border)] bg-[var(--subtle)]">
                                {desc && <p className="m-0 text-[var(--fg)]">{desc}</p>}
                                {(occ.location || occ.tool_name) && (
                                  <div className="flex items-center justify-between gap-2 font-mono text-[12px]">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                                      <span className="break-all">{occ.location || occ.tool_name}{occ.line ? `:${occ.line}` : ""}</span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => onAskAi(occ)}
                                      className="btn-ghost !h-6 !px-2 text-[11px] text-[var(--accent)] shrink-0"
                                    >
                                      {t("report.askAi")}
                                    </button>
                                  </div>
                                )}
                                {occ.evidence && (
                                  <pre className="m-0 p-2.5 overflow-x-auto rounded-lg font-mono text-[12px] bg-[var(--surface)] text-[var(--fg)]">
                                    {occ.evidence}
                                  </pre>
                                )}
                                {rem && (
                                  <div className="p-2.5 rounded-lg bg-[var(--safe-bg)] text-[var(--fg)]">
                                    <span className="font-semibold text-[var(--safe)]">{t("report.remediation")}: </span>
                                    <span>{rem}</span>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        )
      ) : tools.length === 0 ? (
        <p className="m-0 py-4 text-[13px] text-[var(--muted)]">{t("report.noTools")}</p>
      ) : (
        <div className="divide-y divide-[var(--border)]">
          {tools.map((tool, idx) => {
            const key = `${tool.name}-${tool.schema_hash || idx}`;
            const schema = tool.inputSchema || tool.input_schema || {};
            const props = schema && typeof schema.properties === "object" && schema.properties ? Object.keys(schema.properties as Record<string, unknown>) : [];
            const schemaOpen = Boolean(openSchemas[key]);

            return (
              <div key={key} className="py-3 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-medium text-[13px] text-[var(--fg)]">{tool.name}</span>
                      {props.length > 0 && (
                        <span className="font-mono text-[12px] text-[var(--muted)]">
                          ({props.slice(0, 6).join(", ")}{props.length > 6 ? ", …" : ""})
                        </span>
                      )}
                    </div>
                    {tool.description && (
                      <div className="text-[12.5px] leading-relaxed text-[var(--muted)] whitespace-pre-wrap break-words">
                        {tool.description}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {Object.keys(schema).length > 0 && (
                      <button
                        type="button"
                        onClick={() => setOpenSchemas((prev) => ({ ...prev, [key]: !prev[key] }))}
                        className="btn-secondary !h-6 !px-2 text-[11px]"
                      >
                        {schemaOpen ? t("report.hideSchema") : t("report.showSchema")}
                      </button>
                    )}
                    {tool.schema_hash && (
                      <span className="font-mono text-[11px] text-[var(--muted)]">{tool.schema_hash.slice(0, 10)}</span>
                    )}
                  </div>
                </div>

                {schemaOpen && (
                  <pre className="m-0 p-2.5 overflow-x-auto rounded-lg font-mono text-[11.5px] bg-[var(--subtle)] text-[var(--fg)]">
                    {JSON.stringify(schema, null, 2)}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
      )}
    </SpotlightCard>
  );
}
