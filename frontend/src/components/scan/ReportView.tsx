import { useState } from "react";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import type { Finding, ScanReport } from "../../lib/types";
import { VerdictReadout } from "./VerdictReadout";
import { FindingsTable } from "./FindingsTable";

function downloadText(filename: string, content: string, mime = "text/plain") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ReportView({ report }: { report: ScanReport }) {
  const { resolvedLang, openAiWithContext, t } = useApp();
  const [exporting, setExporting] = useState<string | null>(null);
  const tr = resolvedLang === "tr";

  const handleExport = async (format: "sarif" | "json" | "html") => {
    setExporting(format);
    try {
      const content = await api.exportScanText(report.scan_id, format, resolvedLang);
      const ext = format === "sarif" ? "sarif.json" : format;
      downloadText(`toollens-${report.scan_id.slice(0, 8)}.${ext}`, content, format === "html" ? "text/html" : "application/json");
    } catch {
      if (format === "json") {
        downloadText(`toollens-${report.scan_id.slice(0, 8)}.json`, JSON.stringify(report, null, 2), "application/json");
      }
    } finally {
      setExporting(null);
    }
  };

  const highCount = report.findings.filter((f) => f.severity === "critical" || f.severity === "high").length;
  const medCount = report.findings.filter((f) => f.severity === "medium").length;
  const summary =
    report.verdict === "insufficient_evidence"
      ? t("report.insufficientHint")
      : tr
        ? `${highCount} yüksek, ${medCount} orta bulgu · ${report.files_scanned} dosya, ${report.tools_inspected} araç`
        : `${highCount} high, ${medCount} medium findings · ${report.files_scanned} files, ${report.tools_inspected} tools`;

  const askAiAboutReport = () => {
    openAiWithContext(
      {
        page: "scan-report",
        title: report.target,
        summary: `Verdict=${report.verdict}, Score=${report.score}, Findings=${report.findings.length}`,
        data: { target: report.target, verdict: report.verdict, score: report.score, findings: report.findings.slice(0, 10) },
      },
      tr
        ? `Bu tarama raporundaki (${report.target}) en kritik riskleri ve öncelikli çözüm adımlarını özetle.`
        : `Summarize the highest-priority risks and remediation steps for ${report.target}.`,
    );
  };

  const askAiAboutFinding = (f: Finding) => {
    openAiWithContext(
      { page: "finding", title: `${f.rule_id} (${f.severity})`, summary: f.title, data: f },
      tr ? `${f.rule_id} (${f.title}) bulgusunu açıkla ve güvenli kod düzeltmesi öner.` : `Explain finding ${f.rule_id} (${f.title}) and suggest a secure fix.`,
    );
  };

  return (
    <div className="space-y-5">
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
                className="btn-secondary !h-7 !px-2.5"
                style={{ fontSize: "var(--text-meta)" }}
              >
                {t(`report.export${fmt.charAt(0).toUpperCase() + fmt.slice(1)}` as Parameters<typeof t>[0])}
              </button>
            ))}
            <button type="button" onClick={askAiAboutReport} className="btn-primary !h-7 !px-2.5" style={{ fontSize: "var(--text-meta)" }}>
              {t("report.askAi")}
            </button>
          </div>
        }
      />

      <FindingsTable findings={report.findings} tools={report.tools ?? []} onAskAi={askAiAboutFinding} />
    </div>
  );
}
