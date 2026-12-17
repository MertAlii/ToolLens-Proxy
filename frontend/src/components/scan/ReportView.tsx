import { useState } from "react";
import {
  Bot,
  ChevronDown,
  Code2,
  Download,
  FileCode2,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { extractScoreDelta, type Finding, type ScanReport, type ToolContract } from "../../lib/types";
import { ScoreRing, SeverityBadge, VerdictBadge } from "../ui/GlassPrimitives";

function downloadText(filename: string, content: string, mime = "text/plain") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function FindingCard({
  finding,
  onAskAi,
}: {
  finding: Finding;
  onAskAi: (f: Finding) => void;
}) {
  const { resolvedLang, t } = useApp();
  const [open, setOpen] = useState(false);

  const title = resolvedLang === "tr" && finding.title_tr ? finding.title_tr : finding.title;
  const desc =
    resolvedLang === "tr" && finding.description_tr
      ? finding.description_tr
      : finding.description || "";
  const rem =
    resolvedLang === "tr" && finding.remediation_tr
      ? finding.remediation_tr
      : finding.remediation || "";

  return (
    <div
      className="rounded-[16px] p-3.5"
      style={{
        background: "var(--bg-subtle)",
        boxShadow: "inset 0 0 0 1px var(--glass-border)",
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <SeverityBadge severity={finding.severity} />
            {finding.owasp_mcp && (
              <span
                className="glass-pill mono-num text-[11px]"
                style={{ background: "var(--accent-soft)", color: "var(--accent-ink)" }}
              >
                {finding.owasp_mcp}
              </span>
            )}
            <span
              className="glass-pill mono-num text-[11px]"
              style={{ background: "var(--chip-bg)", color: "var(--ink-muted)" }}
            >
              {finding.rule_id}
            </span>
            {finding.evidence_tier && (
              <span className="text-[11px] uppercase mono-num" style={{ color: "var(--ink-quiet)" }}>
                {finding.evidence_tier}
              </span>
            )}
          </div>
          <h4 className="text-[13.5px] m-0" style={{ fontWeight: 600 }}>
            {title}
          </h4>
          {desc && (
            <p className="text-xs m-0" style={{ color: "var(--ink-secondary)" }}>
              {desc}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onAskAi(finding)}
            className="btn-secondary !h-7 !px-2.5 !text-xs"
          >
            <Bot className="w-3.5 h-3.5" />
            {t("report.askAi")}
          </button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="btn-secondary !h-7 !w-7 !p-0"
            aria-label="Toggle finding details"
          >
            <ChevronDown
              className="w-3.5 h-3.5"
              style={{
                transform: open ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 180ms var(--ease-enter)",
              }}
            />
          </button>
        </div>
      </div>

      <div className={`t-acc-panel ${open ? "is-open" : ""}`}>
        <div className="t-acc-panel-inner">
          <div
            className="mt-3 pt-3 space-y-2 text-xs"
            style={{ borderTop: "1px solid var(--glass-border)" }}
          >
            {(finding.location || finding.tool_name) && (
              <div className="flex flex-wrap items-center gap-2 mono-num" style={{ color: "var(--ink-muted)" }}>
                <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                <span className="break-all">
                  {finding.location || finding.tool_name}
                  {finding.line ? `:${finding.line}` : ""}
                </span>
              </div>
            )}
            {finding.evidence && (
              <pre
                className="m-0 p-2.5 rounded-[12px] mono-num text-[11.5px] overflow-x-auto"
                style={{ background: "var(--code-bg)", color: "var(--ink-primary)" }}
              >
                {finding.evidence}
              </pre>
            )}
            {rem && (
              <div
                className="p-2.5 rounded-[12px]"
                style={{ background: "var(--safe-bg)", color: "var(--ink-primary)" }}
              >
                <span className="block text-[11px] mb-0.5" style={{ color: "var(--safe)", fontWeight: 600 }}>
                  {t("report.remediation")}
                </span>
                <span>{rem}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ToolContractList({ tools }: { tools: ToolContract[] }) {
  const { t } = useApp();
  if (!tools.length) {
    return (
      <p className="text-xs m-0" style={{ color: "var(--ink-muted)" }}>
        {t("report.noTools")}
      </p>
    );
  }
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
      {tools.map((tool) => {
        const schema = tool.inputSchema || tool.input_schema || {};
        const props =
          schema && typeof schema.properties === "object" && schema.properties
            ? Object.keys(schema.properties as Record<string, unknown>)
            : [];
        return (
          <div
            key={`${tool.name}-${tool.schema_hash || ""}`}
            className="rounded-[14px] p-3"
            style={{
              background: "var(--bg-subtle)",
              boxShadow: "inset 0 0 0 1px var(--glass-border)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Wrench className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                <span className="mono-num text-xs truncate" style={{ fontWeight: 600 }}>
                  {tool.name}
                </span>
              </div>
              {tool.schema_hash && (
                <span
                  className="mono-num text-[10.5px] shrink-0"
                  style={{ color: "var(--ink-quiet)" }}
                >
                  {tool.schema_hash.slice(0, 10)}
                </span>
              )}
            </div>
            {tool.description && (
              <p className="text-xs mt-1 mb-0 line-clamp-2" style={{ color: "var(--ink-muted)" }}>
                {tool.description}
              </p>
            )}
            {props.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-2">
                {props.slice(0, 6).map((p) => (
                  <span
                    key={p}
                    className="glass-pill mono-num text-[10.5px]"
                    style={{ background: "var(--chip-bg)", color: "var(--ink-secondary)" }}
                  >
                    {p}
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function ReportView({ report }: { report: ScanReport }) {
  const { resolvedLang, openAiWithContext, t } = useApp();
  const [tab, setTab] = useState<"findings" | "tools">("findings");
  const [exporting, setExporting] = useState<string | null>(null);

  const handleExport = async (format: "sarif" | "json" | "html") => {
    setExporting(format);
    try {
      const content = await api.exportScanText(report.scan_id, format, resolvedLang);
      const ext = format === "sarif" ? "sarif.json" : format;
      const mime =
        format === "html" ? "text/html" : "application/json";
      downloadText(`toollens-${report.scan_id.slice(0, 8)}.${ext}`, content, mime);
    } catch {
      if (format === "json") {
        downloadText(
          `toollens-${report.scan_id.slice(0, 8)}.json`,
          JSON.stringify(report, null, 2),
          "application/json",
        );
      }
    } finally {
      setExporting(null);
    }
  };

  const askAiAboutReport = () => {
    openAiWithContext(
      {
        page: "scan-report",
        title: report.target,
        summary: `Verdict=${report.verdict}, Score=${report.score}, Findings=${report.findings.length}`,
        data: {
          target: report.target,
          verdict: report.verdict,
          score: report.score,
          findings: report.findings.slice(0, 10),
        },
      },
      resolvedLang === "tr"
        ? `Bu tarama raporundaki (${report.target}) en kritik riskleri ve öncelikli çözüm adımlarını özetle.`
        : `Summarize the highest-priority risks and remediation steps for ${report.target}.`,
    );
  };

  const askAiAboutFinding = (f: Finding) => {
    openAiWithContext(
      {
        page: "finding",
        title: `${f.rule_id} (${f.severity})`,
        summary: f.title,
        data: f,
      },
      resolvedLang === "tr"
        ? `${f.rule_id} (${f.title}) bulgusunu açıkla ve güvenli kod düzeltmesi öner.`
        : `Explain finding ${f.rule_id} (${f.title}) and suggest a secure fix.`,
    );
  };

  const isInsufficient = report.score === null || report.verdict === "insufficient_evidence";
  const scoreDelta = extractScoreDelta(report.delta);

  return (
    <section className="glass-card p-5 sm:p-6 bento-enter" style={{ ["--stagger" as string]: 1 }}>
      {/* Top Summary Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          <ScoreRing score={report.score} verdict={report.verdict} />
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <VerdictBadge verdict={report.verdict} />
              {report.target_type && (
                <span
                  className="glass-pill mono-num text-[11px]"
                  style={{ background: "var(--chip-bg)", color: "var(--ink-muted)" }}
                >
                  {report.target_type}
                </span>
              )}
              {scoreDelta !== null && scoreDelta !== 0 && (
                <span
                  className="glass-pill mono-num text-[11px]"
                  style={{
                    background: scoreDelta > 0 ? "var(--critical-bg)" : "var(--safe-bg)",
                    color: scoreDelta > 0 ? "var(--critical)" : "var(--safe)",
                  }}
                >
                  Δ {scoreDelta > 0 ? `+${scoreDelta.toFixed(0)}` : scoreDelta.toFixed(0)}
                </span>
              )}
            </div>
            <h3 className="text-base m-0 break-all" style={{ fontWeight: 600 }}>
              {report.target}
            </h3>
            {isInsufficient && (
              <p className="text-xs m-0" style={{ color: "var(--ink-muted)" }}>
                {t("report.insufficientHint")}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-4 text-xs" style={{ color: "var(--ink-muted)" }}>
              <span>
                {t("report.files")}: <strong className="mono-num">{report.files_scanned}</strong>
              </span>
              <span>
                {t("report.tools")}: <strong className="mono-num">{report.tools_inspected}</strong>
              </span>
              <span>
                {t("report.findings")}:{" "}
                <strong className="mono-num">{report.findings.length}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Export & Ask AI */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleExport("sarif")}
            disabled={exporting !== null}
            className="btn-secondary !h-8 !px-3 !text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            {t("report.exportSarif")}
          </button>
          <button
            type="button"
            onClick={() => void handleExport("json")}
            disabled={exporting !== null}
            className="btn-secondary !h-8 !px-3 !text-xs"
          >
            <Code2 className="w-3.5 h-3.5" />
            {t("report.exportJson")}
          </button>
          <button
            type="button"
            onClick={() => void handleExport("html")}
            disabled={exporting !== null}
            className="btn-secondary !h-8 !px-3 !text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            {t("report.exportHtml")}
          </button>
          <button type="button" onClick={askAiAboutReport} className="btn-primary !h-8 !px-3 !text-xs">
            <Bot className="w-3.5 h-3.5" />
            {t("report.askAi")}
          </button>
        </div>
      </div>

      {/* Findings / Tool Contracts Tabs */}
      <div
        className="mt-5 pt-4 flex items-center gap-2"
        style={{ borderTop: "1px solid var(--glass-border)" }}
      >
        <button
          type="button"
          onClick={() => setTab("findings")}
          className="glass-pill border-0 cursor-pointer"
          style={{
            background: tab === "findings" ? "var(--accent-soft)" : "var(--chip-bg)",
            color: tab === "findings" ? "var(--accent-ink)" : "var(--ink-muted)",
            fontWeight: tab === "findings" ? 600 : 500,
          }}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          {t("report.findings")} ({report.findings.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("tools")}
          className="glass-pill border-0 cursor-pointer"
          style={{
            background: tab === "tools" ? "var(--accent-soft)" : "var(--chip-bg)",
            color: tab === "tools" ? "var(--accent-ink)" : "var(--ink-muted)",
            fontWeight: tab === "tools" ? 600 : 500,
          }}
        >
          <Wrench className="w-3.5 h-3.5" />
          {t("report.contracts")} ({report.tools?.length ?? 0})
        </button>
      </div>

      <div className="mt-4">
        {tab === "findings" ? (
          report.findings.length === 0 ? (
            <p className="text-xs m-0 py-3" style={{ color: "var(--safe)" }}>
              {t("report.noFindings")}
            </p>
          ) : (
            <div className="space-y-2.5">
              {report.findings.map((f, idx) => (
                <FindingCard
                  key={`${f.rule_id}-${f.location || ""}-${f.line ?? idx}-${idx}`}
                  finding={f}
                  onAskAi={askAiAboutFinding}
                />
              ))}
            </div>
          )
        ) : (
          <ToolContractList tools={report.tools ?? []} />
        )}
      </div>
    </section>
  );
}
