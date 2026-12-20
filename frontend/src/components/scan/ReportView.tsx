import { useMemo, useState } from "react";
import { Download, Sparkles } from "lucide-react";
import { Banner, Button } from "@astryxdesign/core";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { saveExportFile } from "../../lib/windowBridge";
import type { Finding, ScanReport } from "../../lib/types";
import { VerdictReadout, type EvidenceLayerBadge } from "./VerdictReadout";
import { FindingsTable } from "./FindingsTable";

export function ReportView({
  report,
  onViewInCode,
}: {
  report: ScanReport;
  onViewInCode?: (location: string, line?: number | null) => void;
}) {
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

  const evidenceLayers = useMemo<EvidenceLayerBadge[]>(() => {
    const layers: EvidenceLayerBadge[] = [];
    const meta = (report.metadata ?? {}) as Record<string, unknown>;
    const tiers = new Set(
      mergedFindings.map((f) => (f.evidence_tier || "").toLowerCase()).filter(Boolean),
    );

    if (report.files_scanned > 0 || tiers.has("static") || tiers.has("ast")) {
      layers.push({ label: tr ? "Statik AST" : "Static AST", variant: "info" });
    }
    if (report.tools_inspected > 0 || (report.tools && report.tools.length > 0)) {
      layers.push({ label: tr ? "Sözleşme Analizi" : "Contracts", variant: "purple" });
    }
    if (tiers.has("runtime") || tiers.has("honeypot") || meta.honeypot_ran === true) {
      layers.push({ label: "Docker Honeypot", variant: "orange" });
    }
    if (tiers.has("research") || meta.research_ran === true) {
      layers.push({ label: tr ? "Doküman Analizi" : "Docs Research", variant: "teal" });
    }
    if ((report.skill_findings && report.skill_findings.length > 0) || tiers.has("skill")) {
      layers.push({ label: "Skills & Hooks", variant: "cyan" });
    }
    if (layers.length === 0 && report.verdict === "insufficient_evidence") {
      layers.push({ label: tr ? "Yetersiz Kanıt" : "Limited Evidence", variant: "neutral" });
    }
    return layers;
  }, [mergedFindings, report.files_scanned, report.metadata, report.skill_findings, report.tools, report.tools_inspected, report.verdict, tr]);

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
        evidenceLayers={evidenceLayers}
        rightSlot={
          <div className="flex flex-wrap items-center gap-1.5">
            {(["sarif", "json", "html"] as const).map((fmt) => (
              <span key={fmt} data-testid={`export-${fmt}-btn`}>
                <Button
                  variant="secondary"
                  size="sm"
                  isLoading={exporting === fmt}
                  isDisabled={exporting !== null}
                  icon={<Download className="w-3.5 h-3.5" />}
                  label={t(`report.export${fmt.charAt(0).toUpperCase() + fmt.slice(1)}` as Parameters<typeof t>[0])}
                  onClick={() => void handleExport(fmt)}
                />
              </span>
            ))}
            <Button
              variant="primary"
              size="sm"
              icon={<Sparkles className="w-3.5 h-3.5" />}
              label={t("report.askAi")}
              onClick={askAiAboutReport}
            />
          </div>
        }
      />

      {exportNote && (
        <div data-testid="export-status-banner">
          <Banner
            status={exportNote.ok ? "success" : "error"}
            title={exportNote.text}
            isDismissable
            dismissLabel={t("common.close")}
            onDismiss={() => setExportNote(null)}
          />
        </div>
      )}

      {onViewInCode && mergedFindings.some((f) => Boolean(f.location)) && (
        <div className="flex flex-wrap items-center gap-1.5" data-testid="report-view-in-code-strip">
          {mergedFindings
            .filter((f) => Boolean(f.location))
            .slice(0, 4)
            .map((f, i) => (
              <Button
                key={`${f.rule_id}-code-${i}`}
                variant="ghost"
                size="sm"
                label={`${tr ? "Kodda Gör" : "View in Code"}: ${f.rule_id}${f.line ? `:${f.line}` : ""}`}
                onClick={() => onViewInCode(f.location!, f.line)}
              />
            ))}
        </div>
      )}

      <FindingsTable findings={mergedFindings} tools={report.tools ?? []} onAskAi={askAiAboutFinding} />
    </div>
  );
}
