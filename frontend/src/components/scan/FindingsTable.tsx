import { useState } from "react";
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
  const [openIdx, setOpenIdx] = useState<number | null>(null);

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
          <p className="m-0 py-4" style={{ fontSize: "var(--text-body)", color: "var(--safe)" }}>{t("report.noFindings")}</p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {findings.map((f, idx) => {
              const isOpen = openIdx === idx;
              const title = resolvedLang === "tr" && f.title_tr ? f.title_tr : f.title;
              const desc = resolvedLang === "tr" && f.description_tr ? f.description_tr : f.description || "";
              const rem = resolvedLang === "tr" && f.remediation_tr ? f.remediation_tr : f.remediation || "";
              const sev = (f.severity || "info").toLowerCase();

              return (
                <div key={`${f.rule_id}-${idx}`}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setOpenIdx(isOpen ? null : idx)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setOpenIdx(isOpen ? null : idx);
                      }
                    }}
                    className="row row-interactive cursor-pointer flex-wrap sm:flex-nowrap !border-b-0"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <StatusPill tone={SEV_TONE[sev] ?? "neutral"} label={sev.charAt(0).toUpperCase() + sev.slice(1)} />
                      {f.owasp_mcp && <StatusPill tone="accent" label={f.owasp_mcp} />}
                      <span className="truncate" style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
                        {title}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                        {f.rule_id}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onAskAi(f); }}
                        className="btn-secondary !h-6 !px-2.5"
                        style={{ fontSize: "var(--text-caption)", color: "var(--accent)" }}
                      >
                        {t("report.askAi")}
                      </button>
                      <ChevronDown
                        className="w-3.5 h-3.5"
                        style={{
                          color: "var(--muted)",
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
                        <div className="px-3 pb-3 pt-1 space-y-2" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                          {desc && <p className="m-0" style={{ color: "var(--fg)" }}>{desc}</p>}
                          {(f.location || f.tool_name) && (
                            <div className="flex items-center gap-1.5" style={{ fontFamily: "var(--font-mono)" }}>
                              <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                              <span className="break-all">{f.location || f.tool_name}{f.line ? `:${f.line}` : ""}</span>
                            </div>
                          )}
                          {f.evidence && (
                            <pre
                              className="m-0 p-2.5 overflow-x-auto"
                              style={{ background: "var(--subtle)", borderRadius: "var(--r-md)", fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)", color: "var(--fg)" }}
                            >
                              {f.evidence}
                            </pre>
                          )}
                          {rem && (
                            <div className="p-2.5" style={{ background: "var(--safe-bg)", borderRadius: "var(--r-md)", color: "var(--fg)" }}>
                              <span style={{ fontWeight: 600, color: "var(--safe)" }}>{t("report.remediation")}: </span>
                              <span>{rem}</span>
                            </div>
                          )}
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
        <p className="m-0 py-4" style={{ fontSize: "var(--text-body)", color: "var(--muted)" }}>{t("report.noTools")}</p>
      ) : (
        <div className="divide-y divide-[var(--border)]">
          {tools.map((tool) => {
            const schema = tool.inputSchema || tool.input_schema || {};
            const props = schema && typeof schema.properties === "object" && schema.properties ? Object.keys(schema.properties as Record<string, unknown>) : [];
            return (
              <div key={`${tool.name}-${tool.schema_hash || ""}`} className="row flex-wrap !border-b-0">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span style={{ fontFamily: "var(--font-mono)", fontWeight: 500, color: "var(--fg)" }}>{tool.name}</span>
                    {props.length > 0 && (
                      <span style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                        ({props.slice(0, 5).join(", ")}{props.length > 5 ? ", …" : ""})
                      </span>
                    )}
                  </div>
                  {tool.description && <div className="truncate mt-0.5" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>{tool.description}</div>}
                </div>
                {tool.schema_hash && (
                  <span style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-caption)", color: "var(--muted)" }}>
                    {tool.schema_hash.slice(0, 10)}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </SpotlightCard>
  );
}
