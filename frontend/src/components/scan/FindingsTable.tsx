import { useState } from "react";
import { ChevronDown, FileCode2 } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { Finding, ToolContract } from "../../lib/types";
import { StatusDot, type StatusTone } from "../ui/Primitives";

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
    <section className="space-y-3" data-testid="findings-table">
      <div className="tabs-underline">
        <button
          type="button"
          onClick={() => setTab("findings")}
          className={`tab-underline-btn ${tab === "findings" ? "is-active" : ""}`}
        >
          {t("report.findings")} ({findings.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("tools")}
          className={`tab-underline-btn ${tab === "tools" ? "is-active" : ""}`}
        >
          {t("report.contracts")} ({tools.length})
        </button>
      </div>

      {tab === "findings" ? (
        findings.length === 0 ? (
          <p className="m-0 py-4" style={{ fontSize: "var(--text-body)", color: "var(--safe)" }}>
            {t("report.noFindings")}
          </p>
        ) : (
          <div style={{ borderBottom: "1px solid var(--border)" }}>
            {findings.map((f, idx) => {
              const isOpen = openIdx === idx;
              const title = resolvedLang === "tr" && f.title_tr ? f.title_tr : f.title;
              const desc = resolvedLang === "tr" && f.description_tr ? f.description_tr : f.description || "";
              const rem = resolvedLang === "tr" && f.remediation_tr ? f.remediation_tr : f.remediation || "";
              const sev = (f.severity || "info").toLowerCase();
              return (
                <div key={`${f.rule_id}-${idx}`} style={{ borderTop: "1px solid var(--border)" }}>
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
                    className="row row-interactive cursor-pointer flex-wrap sm:flex-nowrap"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <StatusDot tone={SEV_TONE[sev] ?? "neutral"} label={sev.charAt(0).toUpperCase() + sev.slice(1)} />
                      <span className="truncate" style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
                        {title}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                        {f.owasp_mcp ? `${f.owasp_mcp} · ` : ""}{f.rule_id}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAskAi(f);
                        }}
                        className="btn-ghost !h-6 !px-1.5"
                        style={{ color: "var(--accent)", fontSize: "var(--text-meta)" }}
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

                  {isOpen && (
                    <div className="px-3 pb-3 pt-1 space-y-2" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                      {desc && <p className="m-0" style={{ color: "var(--fg)" }}>{desc}</p>}
                      {(f.location || f.tool_name) && (
                        <div className="flex items-center gap-1.5" style={{ fontFamily: "var(--font-mono)" }}>
                          <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="break-all">
                            {f.location || f.tool_name}{f.line ? `:${f.line}` : ""}
                          </span>
                        </div>
                      )}
                      {f.evidence && (
                        <pre
                          className="m-0 p-2.5 overflow-x-auto"
                          style={{
                            background: "var(--subtle)",
                            borderRadius: "var(--r-md)",
                            fontFamily: "var(--font-mono)",
                            fontSize: "var(--text-meta)",
                            color: "var(--fg)",
                          }}
                        >
                          {f.evidence}
                        </pre>
                      )}
                      {rem && (
                        <div className="pt-1" style={{ color: "var(--safe)" }}>
                          <span style={{ fontWeight: 600 }}>{t("report.remediation")}: </span>
                          <span style={{ color: "var(--fg)" }}>{rem}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : tools.length === 0 ? (
        <p className="m-0 py-4" style={{ fontSize: "var(--text-body)", color: "var(--muted)" }}>
          {t("report.noTools")}
        </p>
      ) : (
        <div style={{ borderBottom: "1px solid var(--border)" }}>
          {tools.map((tool) => {
            const schema = tool.inputSchema || tool.input_schema || {};
            const props =
              schema && typeof schema.properties === "object" && schema.properties
                ? Object.keys(schema.properties as Record<string, unknown>)
                : [];
            return (
              <div
                key={`${tool.name}-${tool.schema_hash || ""}`}
                className="row flex-wrap"
                style={{ borderTop: "1px solid var(--border)" }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span style={{ fontFamily: "var(--font-mono)", fontWeight: 500, color: "var(--fg)" }}>
                      {tool.name}
                    </span>
                    {props.length > 0 && (
                      <span style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                        ({props.slice(0, 5).join(", ")}{props.length > 5 ? ", …" : ""})
                      </span>
                    )}
                  </div>
                  {tool.description && (
                    <div className="truncate mt-0.5" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                      {tool.description}
                    </div>
                  )}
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
    </section>
  );
}
