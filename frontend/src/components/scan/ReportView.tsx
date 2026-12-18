import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { saveExportFile } from "../../lib/windowBridge";
import type { Finding, ScanReport } from "../../lib/types";
import { VerdictReadout } from "./VerdictReadout";
import { FindingsTable } from "./FindingsTable";

export function ReportView({ report }: { report: ScanReport }) {
  const { resolvedLang, openAiWithContext, t } = useApp();
  const [exporting, setExporting] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<{ ok: boolean; text: string } | null>(null);
  const tr = resolvedLang === "tr";

  const mergedFindings = useMemo<Finding[]>(() => {
    const base = report.findings ?? [];
    const skillItems: Finding[] = (report.skill_findings ?? []).map((sf) => ({
      rule_id: sf.rule_id,
      owasp_mcp: sf.owasp_mcp,
      title: sf.title,
      title_tr: sf.title_tr,
      description: sf.description,
      description_tr: sf.description_tr,
      remediation: sf.remediation,
      remediation_tr: sf.remediation_tr,
      severity: sf.severity,
      evidence_tier: sf.evidence_tier,
      location: sf.skill_path || sf.location,
      line: sf.line,
      evidence: sf.evidence,
      metadata: sf.metadata,
    }));
    return [...base, ...skillItems];
  }, [report.findings, report.skill_findings]);

  const handleExport = async (format: "sarif" | "json" | "html") => {
    setExporting(format);
    setExportNote(null);
    const ext = format === "sarif" ? "sarif.json" : format;
    const filename = `toollens-${report.scan_id.slice(0, 8)}.${ext}`;
    const mime = format === "html" ? "text/html" : "application/json";

    try {
      let content: string;
      try {
        content = await api.exportScanText(report.scan_id, format, resolvedLang);
      } catch {
        if (format === "json") {
          content = JSON.stringify(report, null, 2);
        } else {
          throw new Error(tr ? "Dışa aktarma başarısız." : "Export failed.");
        }
      }
      const res = await saveExportFile(filename, content, mime);
      if (res.saved) {
        setExportNote({
          ok: true,
          text: res.path ? `${t("report.savedTo")} ${res.path}` : `${t("report.savedTo")} ${filename}`,
        });
      }
    } catch (err) {
      setExportNote({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setExporting(null);
    }
  };

  const critCount = mergedFindings.filter((f) => f.severity === "critical").length;
  const highCount = mergedFindings.filter((f) => f.severity === "high").length;
  const medCount = mergedFindings.filter((f) => f.severity === "medium").length;
  const summary =
    report.verdict === "insufficient_evidence"
      ? t("report.insufficientHint")
      : tr
        ? `${critCount} kritik, ${highCount} yüksek, ${medCount} orta bulgu · ${report.files_scanned} dosya, ${report.tools_inspected} araç`
        : `${critCount} critical, ${highCount} high, ${medCount} medium findings · ${report.files_scanned} files, ${report.tools_inspected} tools`;

  const askAiAboutReport = () => {
    openAiWithContext(
      {
        page: "scan-report",
        title: report.target,
        target: report.target,
        summary: `Verdict=${report.verdict}, Score=${report.score}, Findings=${mergedFindings.length}`,
        data: {
          target: report.target,
          verdict: report.verdict,
          score: report.score,
          findings: mergedFindings.slice(0, 10),
        },
      },
      tr
        ? `Bu tarama raporundaki (${report.target}) en kritik riskleri ve öncelikli çözüm adımlarını özetle.`
        : `Summarize the highest-priority risks and remediation steps for ${report.target}.`,
    );
  };

  const askAiAboutFinding = (f: Finding) => {
    openAiWithContext(
      {
        page: "finding",
        title: `${f.rule_id} (${f.severity})`,
        target: report.target,
        summary: f.title,
        data: f,
      },
      tr
        ? `${f.rule_id} (${f.title}) bulgusunu açıkla ve güvenli kod düzeltmesi öner.`
        : `Explain finding ${f.rule_id} (${f.title}) and suggest a secure fix.`,
    );
  };

  return (
    <div className="space-y-4">
      <VerdictReadout
        target={report.target}
        score={report.score}
        verdict={report.verdict}
        summary={summary}
        timestamp={report.timestamp}
        rightSlot={
          <div className="flex flex-wrap items-center gap-1.5">
            {(["sarif", "json", "html"] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleExport(fmt)}
                className="btn-secondary !h-7 !px-2.5 text-[12px]"
                data-testid={`export-${fmt}-btn`}
              >
                {t(`report.export${fmt.charAt(0).toUpperCase() + fmt.slice(1)}` as Parameters<typeof t>[0])}
              </button>
            ))}
            <button type="button" onClick={askAiAboutReport} className="btn-primary !h-7 !px-3 text-[12px]">
              {t("report.askAi")}
            </button>
          </div>
        }
      />

      {exportNote && (
        <div
          className="px-3.5 py-2 rounded-xl flex items-center gap-2 text-[12.5px]"
          style={{
            background: exportNote.ok ? "var(--safe-bg)" : "var(--critical-bg)",
            color: exportNote.ok ? "var(--safe)" : "var(--critical)",
          }}
          data-testid="export-status-banner"
        >
          {exportNote.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          <span className="break-all">{exportNote.text}</span>
        </div>
      )}

      <FindingsTable findings={mergedFindings} tools={report.tools ?? []} onAskAi={askAiAboutFinding} />
    </div>
  );
}
