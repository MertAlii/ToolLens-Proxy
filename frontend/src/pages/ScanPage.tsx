import { useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, Puzzle, Radar, ShieldAlert, ShieldCheck } from "lucide-react";
import { api, streamScan } from "../lib/api";
import { ScanStreamServerError } from "../lib/scanStream";
import { useApp } from "../lib/theme";
import { useDataCache } from "../lib/dataCache";
import type { ProjectItem, ScanReport } from "../lib/types";
import type { ScanProgressEvent } from "../lib/typesExtra";
import { PageHeader } from "../components/ui/PageHeader";
import { MacSquircleIcon } from "../components/ui/Primitives";
import { SpotlightCard } from "../components/reactbits/SpotlightCard";
import { CountUp } from "../components/reactbits/CountUp";
import { CommandField, type HeaderRow } from "../components/scan/CommandField";
import { ScanProgressPanel } from "../components/scan/ScanProgressPanel";
import { EmptyLensHero } from "../components/scan/VerdictReadout";
import { ReportView } from "../components/scan/ReportView";
import { OverviewLists } from "../components/scan/OverviewLists";

export function ScanPage() {
  const { settings, resolvedLang, t } = useApp();
  const {
    scans,
    setScans,
    refreshScans,
    projects,
    refreshProjects,
    activeProjectId,
    setActiveProjectId,
    guardClients,
    guardServers,
    refreshGuard,
    skillsData,
    guardStatus,
  } = useDataCache();

  const [target, setTarget] = useState("");
  const [honeypot, setHoneypot] = useState(settings.default_honeypot ?? true);
  const [research, setResearch] = useState(settings.default_research ?? true);
  const [headerRows, setHeaderRows] = useState<HeaderRow[]>([{ key: "", value: "" }]);
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<ScanProgressEvent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ScanReport | null>(null);
  const [highlightLocal, setHighlightLocal] = useState(false);
  const touchedOptsRef = useRef({ honeypot: false, research: false });
  const tr = resolvedLang === "tr";

  useEffect(() => {
    if (!touchedOptsRef.current.honeypot) setHoneypot(settings.default_honeypot ?? true);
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
    if (overrideTarget && overrideTarget !== "__local_pc__") setTarget(overrideTarget);
    setError(null);
    setScanning(true);
    const startedAt = Date.now();
    setScanProgress({
      stage: "prepare",
      percent: 14,
      message_tr: value === "__local_pc__" ? "Bilgisayardaki AI istemcileri taranıyor..." : "Hedef hazırlanıyor...",
      message_en: value === "__local_pc__" ? "Discovering local AI clients and MCPs..." : "Preparing target...",
    });

    const headers: Record<string, string> = {};
    for (const row of headerRows) {
      if (row.key.trim() && row.value.trim()) headers[row.key.trim()] = row.value.trim();
    }

    const reqPayload = {
      target: value,
      headers: Object.keys(headers).length ? headers : undefined,
      honeypot,
      research,
      include_skills: true,
    };

    try {
      let res: ScanReport;
      try {
        res = await streamScan(reqPayload, setScanProgress);
      } catch (streamErr) {
        if (streamErr instanceof ScanStreamServerError) {
          throw streamErr;
        }
        res = await api.createScan(reqPayload);
      }
      setReport(res);
      const activeProj = activeProjectId ? projects.find((p) => p.id === activeProjectId) : undefined;
      const pid =
        projectId ??
        (activeProj && activeProj.target.trim().toLowerCase() === value.toLowerCase() ? activeProj.id : undefined);
      if (!pid && activeProjectId && value !== "__local_pc__") {
        setActiveProjectId(null);
      }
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
      } else {
        void refreshProjects();
      }
      void refreshScans();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      const elapsed = Date.now() - startedAt;
      if (elapsed < 360) {
        await new Promise((r) => window.setTimeout(r, 360 - elapsed));
      }
      setScanning(false);
      setScanProgress(null);
    }
  };

  const handleScanMyPc = async () => {
    void refreshGuard();
    await executeScan("__local_pc__");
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

  const totalClientsCount = Math.max(7, guardClients.length);
  const totalDiscoveredServers =
    guardServers.length > 0
      ? guardServers.length
      : guardClients.reduce((sum, c) => sum + (c.server_count ?? c.servers?.length ?? 0), 0);
  const wrappedServersCount =
    guardServers.length > 0
      ? guardServers.filter((s) => s.wrapped).length
      : guardClients.reduce((sum, c) => sum + (c.wrapped_count ?? 0), 0);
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
        <ScanProgressPanel
          target={target || (tr ? "Bilgisayarım (Yerel MCP'ler)" : "My PC (Local MCPs)")}
          progress={scanProgress}
        />
      ) : report ? (
        <div className="space-y-3">
          <button type="button" onClick={() => setReport(null)} className="btn-ghost !h-7 !px-2 text-[12px]">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t("nav.scan")}</span>
          </button>
          <ReportView report={report} />
        </div>
      ) : (
        <>
          {scans.length === 0 && (
            <SpotlightCard className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4" style={{ borderRadius: 16 }}>
              <div className="min-w-0 space-y-1">
                <h2 className="m-0 text-[15px] font-semibold text-[var(--fg)]">{t("overview.scanMyPc")}</h2>
                <p className="m-0 text-[12.5px] text-[var(--muted)]">{t("overview.scanMyPcSub")}</p>
              </div>
              <button
                type="button"
                onClick={() => void handleScanMyPc()}
                className="btn-primary !h-9 !px-4 text-[13px] shrink-0"
                data-testid="scan-my-pc-cta"
              >
                <Radar className="w-4 h-4" />
                <span>{t("overview.scanMyPc")}</span>
              </button>
            </SpotlightCard>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SpotlightCard className="p-4 flex items-center gap-3.5" style={{ borderRadius: 16 }}>
              <MacSquircleIcon icon={ShieldCheck} tone="emerald" size={36} />
              <div className="min-w-0">
                <div className="text-[12px] text-[var(--muted)]">{tr ? "Korunan MCP" : "Protected MCPs"}</div>
                <div className="tl-readout-num flex items-baseline gap-1 text-[22px] leading-tight">
                  <CountUp to={wrappedServersCount} />
                  <span className="text-[14px] text-[var(--muted)]">/ {totalDiscoveredServers} {t("scan.servers")}</span>
                </div>
                <div className="text-[11px] text-[var(--muted)]">
                  {tr ? `${totalClientsCount} istemci destekli` : `${totalClientsCount} clients supported`}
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
                  <span className="text-[12px] text-[var(--safe)]">
                    {skillsData?.scanned === false
                      ? tr ? "henüz taranmadı" : "not scanned"
                      : `${safeSkillsCount} ${t("verdict.safe").toLowerCase()}`}
                  </span>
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
