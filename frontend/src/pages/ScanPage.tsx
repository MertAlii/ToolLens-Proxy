import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, Puzzle, ShieldAlert, ShieldCheck } from "lucide-react";
import { api } from "../lib/api";
import { useApp } from "../lib/theme";
import { useDataCache } from "../lib/dataCache";
import type { ProjectItem, ScanReport } from "../lib/types";
import { PageHeader } from "../components/ui/PageHeader";
import { MacSquircleIcon } from "../components/ui/Primitives";
import { SpotlightCard } from "../components/reactbits/SpotlightCard";
import { CountUp } from "../components/reactbits/CountUp";
import { CommandField, type HeaderRow } from "../components/scan/CommandField";
import { EmptyLensHero, VerdictReadout } from "../components/scan/VerdictReadout";
import { ReportView } from "../components/scan/ReportView";
import { OverviewLists } from "../components/scan/OverviewLists";

export function ScanPage() {
  const { settings, t } = useApp();
  const {
    scans,
    setScans,
    refreshScans,
    projects,
    refreshProjects,
    activeProjectId,
    setActiveProjectId,
    guardClients,
    skillsData,
    guardStatus,
  } = useDataCache();

  const [target, setTarget] = useState("");
  const [honeypot, setHoneypot] = useState(Boolean(settings.default_honeypot));
  const [research, setResearch] = useState(settings.default_research ?? true);
  const [headerRows, setHeaderRows] = useState<HeaderRow[]>([{ key: "", value: "" }]);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ScanReport | null>(null);
  const [highlightLocal, setHighlightLocal] = useState(false);
  const touchedOptsRef = useRef({ honeypot: false, research: false });

  useEffect(() => {
    if (!touchedOptsRef.current.honeypot) setHoneypot(Boolean(settings.default_honeypot));
    if (!touchedOptsRef.current.research) setResearch(settings.default_research ?? true);
  }, [settings.default_honeypot, settings.default_research]);

  useEffect(() => {
    try {
      if (window.localStorage.getItem("toollens_focus_local_mcps") === "1") {
        window.localStorage.removeItem("toollens_focus_local_mcps");
        setHighlightLocal(true);
        const timer = window.setTimeout(() => setHighlightLocal(false), 3200);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const executeScan = async (overrideTarget?: string, projectId?: string) => {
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
      if (projectId || activeProjectId) {
        const pid = projectId || activeProjectId;
        if (pid) {
          const existing = projects.find((p) => p.id === pid);
          void api
            .createProject({
              id: pid,
              name: existing?.name || value,
              kind: existing?.kind || "scan",
              target: existing?.target || value,
              last_scan_id: res.scan_id,
            })
            .then(() => refreshProjects())
            .catch(() => {});
        }
      }
      void refreshScans();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setScanning(false);
    }
  };

  const handleSelectScan = async (scanId: string, projectId?: string) => {
    setError(null);
    if (projectId) setActiveProjectId(projectId);
    try {
      const res = await api.getScan(scanId);
      setReport(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleScanProject = (project: ProjectItem) => {
    setActiveProjectId(project.id);
    void executeScan(project.target, project.id);
  };

  const handleDeleteScan = async (scanId: string) => {
    try {
      await api.deleteScan(scanId);
      setScans((prev) => prev.filter((item) => item.scan_id !== scanId));
      if (report?.scan_id === scanId) setReport(null);
    } catch {
      // ignore
    }
  };

  const protectedClientsCount = guardClients.filter((c) => c.wrapped).length;
  const totalClientsCount = Math.max(7, guardClients.length);
  const blockedCount = guardStatus?.blocked_count ?? 0;
  const skillItems = skillsData?.items ?? [];
  const safeSkillsCount = skillItems.filter((i) => i.verdict === "safe").length;

  return (
    <div className="space-y-5">
      <PageHeader title={t("scan.heroTitle")} subtitle={t("scan.heroSub")} />

      <CommandField
        target={target}
        onTargetChange={setTarget}
        onSubmit={() => void executeScan()}
        scanning={scanning}
        honeypot={honeypot}
        onHoneypotChange={(v) => {
          touchedOptsRef.current.honeypot = true;
          setHoneypot(v);
        }}
        research={research}
        onResearchChange={(v) => {
          touchedOptsRef.current.research = true;
          setResearch(v);
        }}
        headerRows={headerRows}
        onHeaderRowsChange={setHeaderRows}
      />

      {error && (
        <div
          className="px-3.5 py-2.5 flex items-center gap-2 rounded-xl text-[13px]"
          style={{ background: "var(--critical-bg)", color: "var(--critical)" }}
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span className="break-words">{error}</span>
        </div>
      )}

      {scanning ? (
        <VerdictReadout target={target} score={null} verdict="insufficient_evidence" scanning />
      ) : report ? (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setReport(null)}
            className="btn-ghost !h-7 !px-2 text-[12px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t("nav.scan")}</span>
          </button>
          <ReportView report={report} />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SpotlightCard className="p-4 flex items-center gap-3.5" style={{ borderRadius: 16 }}>
              <MacSquircleIcon icon={ShieldCheck} tone="emerald" size={36} />
              <div className="min-w-0">
                <div className="text-[12px] text-[var(--muted)]">{t("scan.protectedClients")}</div>
                <div className="tl-readout-num flex items-baseline gap-1 text-[22px] leading-tight">
                  <CountUp to={protectedClientsCount} />
                  <span className="text-[14px] text-[var(--muted)]">/ {totalClientsCount}</span>
                </div>
              </div>
            </SpotlightCard>

            <SpotlightCard className="p-4 flex items-center gap-3.5" style={{ borderRadius: 16 }}>
              <MacSquircleIcon icon={ShieldAlert} tone={blockedCount > 0 ? "crimson" : "amber"} size={36} />
              <div className="min-w-0">
                <div className="text-[12px] text-[var(--muted)]">{t("scan.blockedLabel")}</div>
                <div className="tl-readout-num text-[22px] leading-tight">
                  <CountUp to={blockedCount} />
                </div>
              </div>
            </SpotlightCard>

            <SpotlightCard className="p-4 flex items-center gap-3.5" style={{ borderRadius: 16 }}>
              <MacSquircleIcon icon={Puzzle} tone="violet" size={36} />
              <div className="min-w-0">
                <div className="text-[12px] text-[var(--muted)]">{t("scan.scannedPlugins")}</div>
                <div className="tl-readout-num flex items-baseline gap-1.5 text-[22px] leading-tight">
                  <CountUp to={skillItems.length} />
                  <span className="text-[12px] text-[var(--safe)]">{safeSkillsCount} {t("verdict.safe").toLowerCase()}</span>
                </div>
              </div>
            </SpotlightCard>
          </div>

          <OverviewLists
            history={scans}
            clients={guardClients}
            highlightLocalMcps={highlightLocal}
            onQuickScan={(tgt) => void executeScan(tgt)}
            onScanProject={handleScanProject}
            onSelectScan={(id, pid) => void handleSelectScan(id, pid)}
            onDeleteScan={(id) => void handleDeleteScan(id)}
          />

          {scans.length === 0 && <EmptyLensHero onQuickScan={(tgt) => void executeScan(tgt)} />}
        </>
      )}
    </div>
  );
}
