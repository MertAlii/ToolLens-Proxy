import { useState } from "react";
import { AlertTriangle, Puzzle, ShieldAlert, ShieldCheck } from "lucide-react";
import { api } from "../lib/api";
import { useApp } from "../lib/theme";
import { useDataCache } from "../lib/dataCache";
import type { ScanReport } from "../lib/types";
import { PageHeader } from "../components/ui/PageHeader";
import { MacSquircleIcon } from "../components/ui/Primitives";
import { SpotlightCard } from "../components/reactbits/SpotlightCard";
import { CountUp } from "../components/reactbits/CountUp";
import { CommandField, type HeaderRow } from "../components/scan/CommandField";
import { EmptyLensHero, VerdictReadout } from "../components/scan/VerdictReadout";
import { ReportView } from "../components/scan/ReportView";
import { OverviewLists } from "../components/scan/OverviewLists";

export function ScanPage() {
  const { resolvedLang, t } = useApp();
  const { scans, setScans, refreshScans, guardClients, skillsData, guardStatus } = useDataCache();

  const [target, setTarget] = useState("");
  const [honeypot, setHoneypot] = useState(false);
  const [research, setResearch] = useState(false);
  const [headerRows, setHeaderRows] = useState<HeaderRow[]>([{ key: "", value: "" }]);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ScanReport | null>(null);
  const tr = resolvedLang === "tr";

  const executeScan = async (overrideTarget?: string) => {
    const value = (overrideTarget ?? target).trim();
    if (!value || scanning) return;
    if (overrideTarget) setTarget(overrideTarget);
    setError(null);
    setScanning(true);

    const headers: Record<string, string> = {};
    for (const row of headerRows) {
      if (row.key.trim() && row.value.trim()) headers[row.key.trim()] = row.value.trim();
    }

    try {
      const res = await api.createScan({
        target: value,
        headers: Object.keys(headers).length ? headers : undefined,
        honeypot,
        research,
        include_skills: true,
      });
      setReport(res);
      void refreshScans();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setScanning(false);
    }
  };

  const handleSelectScan = async (scanId: string) => {
    setError(null);
    try {
      const res = await api.getScan(scanId);
      setReport(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteScan = async (scanId: string) => {
    try {
      await api.deleteScan(scanId);
      setScans((prev) => prev.filter((item) => item.scan_id !== scanId));
      if (report?.scan_id === scanId) setReport(null);
    } catch { /* ignore */ }
  };

  const protectedClientsCount = guardClients.filter((c) => c.wrapped).length;
  const totalClientsCount = Math.max(7, guardClients.length);
  const blockedCount = guardStatus?.blocked_count ?? 0;
  const skillItems = skillsData?.items ?? [];
  const safeSkillsCount = skillItems.filter((i) => i.verdict === "safe").length;
  const latestHistory = scans[0];

  return (
    <div className="space-y-5">
      <PageHeader title={t("scan.heroTitle")} subtitle={t("scan.heroSub")} />

      <CommandField
        target={target}
        onTargetChange={setTarget}
        onSubmit={() => void executeScan()}
        scanning={scanning}
        honeypot={honeypot}
        onHoneypotChange={setHoneypot}
        research={research}
        onResearchChange={setResearch}
        headerRows={headerRows}
        onHeaderRowsChange={setHeaderRows}
      />

      {error && (
        <div
          className="px-3.5 py-2.5 flex items-center gap-2"
          style={{ background: "var(--critical-bg)", color: "var(--critical)", borderRadius: "var(--r-md)", fontSize: "var(--text-body)" }}
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span className="break-words">{error}</span>
        </div>
      )}

      {scanning ? (
        <VerdictReadout target={target} score={null} verdict="insufficient_evidence" scanning />
      ) : report ? (
        <ReportView report={report} />
      ) : latestHistory ? (
        <VerdictReadout
          target={latestHistory.target}
          score={latestHistory.score}
          verdict={latestHistory.verdict}
          timestamp={latestHistory.timestamp}
          summary={
            latestHistory.findings?.length
              ? tr
                ? `${latestHistory.findings.length} bulgu tespit edildi`
                : `${latestHistory.findings.length} findings detected`
              : undefined
          }
          onOpenReport={() => void handleSelectScan(latestHistory.scan_id)}
        />
      ) : (
        <EmptyLensHero onQuickScan={(tgt) => void executeScan(tgt)} />
      )}

      {/* 3 Vibrant Metric SpotlightCards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <SpotlightCard className="p-4 flex items-center gap-3.5" style={{ borderRadius: 16 }}>
          <MacSquircleIcon icon={ShieldCheck} tone="emerald" size={36} />
          <div className="min-w-0">
            <div style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>{t("scan.protectedClients")}</div>
            <div className="tl-readout-num flex items-baseline gap-1" style={{ fontSize: "var(--text-readout)", lineHeight: 1.1 }}>
              <CountUp to={protectedClientsCount} />
              <span style={{ fontSize: "var(--text-title)", color: "var(--muted)" }}>/ {totalClientsCount}</span>
            </div>
          </div>
        </SpotlightCard>

        <SpotlightCard className="p-4 flex items-center gap-3.5" style={{ borderRadius: 16 }}>
          <MacSquircleIcon icon={ShieldAlert} tone={blockedCount > 0 ? "crimson" : "amber"} size={36} />
          <div className="min-w-0">
            <div style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>{t("scan.blockedLabel")}</div>
            <div className="tl-readout-num" style={{ fontSize: "var(--text-readout)", lineHeight: 1.1 }}>
              <CountUp to={blockedCount} />
            </div>
          </div>
        </SpotlightCard>

        <SpotlightCard className="p-4 flex items-center gap-3.5" style={{ borderRadius: 16 }}>
          <MacSquircleIcon icon={Puzzle} tone="violet" size={36} />
          <div className="min-w-0">
            <div style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>{t("scan.scannedPlugins")}</div>
            <div className="tl-readout-num flex items-baseline gap-1.5" style={{ fontSize: "var(--text-readout)", lineHeight: 1.1 }}>
              <CountUp to={skillItems.length} />
              <span style={{ fontSize: "var(--text-meta)", color: "var(--safe)" }}>{safeSkillsCount} {t("verdict.safe").toLowerCase()}</span>
            </div>
          </div>
        </SpotlightCard>
      </div>

      <OverviewLists
        history={scans}
        clients={guardClients}
        onQuickScan={(tgt) => void executeScan(tgt)}
        onSelectScan={(id) => void handleSelectScan(id)}
        onDeleteScan={(id) => void handleDeleteScan(id)}
      />
    </div>
  );
}
