import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Banner, Button, Card, EmptyState, StatusDot, Text } from "@astryxdesign/core";
import { api, streamScan } from "../lib/api";
import { ScanStreamServerError } from "../lib/scanStream";
import { useApp } from "../lib/theme";
import { useDataCache } from "../lib/dataCache";
import type { ProjectItem, ScanReport } from "../lib/types";
import type { ScanProgressEvent } from "../lib/typesExtra";
import { PageHeader } from "../components/ui/PageHeader";
import { CountUp } from "../components/reactbits/CountUp";
import { CommandField, type HeaderRow } from "../components/scan/CommandField";
import { ScanProgressPanel } from "../components/scan/ScanProgressPanel";
import { ReportView } from "../components/scan/ReportView";
import { OverviewLists } from "../components/scan/OverviewLists";
import { ProjectDetailView } from "../components/scan/ProjectDetailView";
import { SkillsProgressCard } from "../components/skills/SkillsProgressCard";
import { MacSquircleIcon } from "../components/ui/Primitives";

const STARTER_TARGETS = [
  { label: "server-memory", cmd: "npx -y @modelcontextprotocol/server-memory" },
  { label: "server-filesystem", cmd: "npx -y @modelcontextprotocol/server-filesystem ." },
  { label: "server-fetch", cmd: "uvx mcp-server-fetch" },
];

export function ScanPage() {
  const { resolvedLang, openAiWithContext, settings, docker, dockerChecking, refreshDocker, t } = useApp();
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
    skillsBusy,
    skillsProgress,
    refreshSkills,
    cancelSkillsScan,
    aiProviders,
    refreshAiProviders,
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
  const [openedProject, setOpenedProject] = useState<ProjectItem | null>(null);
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
      message_tr:
        value === "__local_pc__"
          ? "Bilgisayardaki AI istemcileri taranıyor..."
          : "Hedef hazırlanıyor...",
      message_en:
        value === "__local_pc__"
          ? "Discovering local AI clients and MCPs..."
          : "Preparing target...",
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
    if (!skillsBusy) {
      const providers = aiProviders.length > 0 ? aiProviders : await refreshAiProviders();
      const hasAi = providers.some((p) => p.available);
      void refreshSkills(false, hasAi ? "flagged" : "off");
    }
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
    setOpenedProject(project);
    void executeScan(project.target, project.id);
  };

  const handleDeleteProject = async (projectId: string) => {
    await api.deleteProject(projectId);
    if (activeProjectId === projectId) setActiveProjectId(null);
    if (openedProject?.id === projectId) setOpenedProject(null);
    await refreshProjects();
  };

  const openProjectCopilot = (p: ProjectItem) => {
    setActiveProjectId(p.id);
    openAiWithContext(
      { page: "project", title: p.name, target: p.target, project_id: p.id },
      tr ? `${p.name} (${p.target}) projesi için güvenlik risklerini değerlendir.` : `Review security risks for project ${p.name} (${p.target}).`,
    );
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

  const detectedClientsCount = guardClients.length;
  const totalDiscoveredServers =
    guardServers.length > 0
      ? guardServers.length
      : guardClients.reduce((sum, c) => sum + (c.server_count ?? c.servers?.length ?? 0), 0);
  const wrappedServersCount =
    guardServers.length > 0
      ? guardServers.filter((s) => s.wrapped).length
      : guardClients.reduce((sum, c) => sum + (c.wrapped_count ?? 0), 0);
  const wrappableServersCount =
    guardServers.length > 0
      ? guardServers.filter((s) => s.wrappable_stdio ?? (Boolean(s.command) && !s.is_self_mcp)).length
      : guardClients.reduce((sum, c) => sum + (c.wrappable_stdio_count ?? 0), 0);
  const remoteServersCount =
    guardServers.length > 0
      ? guardServers.filter((s) => s.transport === "remote").length
      : 0;
  const kpiDenominator = wrappableServersCount > 0 ? wrappableServersCount : totalDiscoveredServers;
  const blockedCount = guardStatus?.blocked_count ?? 0;
  const skillItems = skillsData?.items ?? [];
  const safeSkillsCount = skillItems.filter((i) => i.verdict === "safe").length;
  const policy = guardStatus?.policy || settings.proxy_policy || "enforce";

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("scan.heroTitle")}
        subtitle={t("scan.heroSub")}
        action={
          report && !scanning ? (
            <Button
              variant="secondary"
              size="sm"
              icon={<ArrowLeft className="w-3.5 h-3.5" />}
              label={t("nav.scan")}
              onClick={() => setReport(null)}
            />
          ) : undefined
        }
      />

      <CommandField
        target={target}
        onTargetChange={setTarget}
        onSubmit={() => void executeScan()}
        onScanMyPc={() => void handleScanMyPc()}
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

      {settings.default_honeypot && docker && !docker.available && (
        <div data-testid="inline-docker-warning">
          <Banner
            status="warning"
            collapsible={false}
            title={t("scan.dockerBannerTitle")}
            description={t("scan.dockerBannerDesc")}
            endContent={
              <Button
                variant="secondary"
                size="sm"
                isLoading={dockerChecking}
                label={t("scan.bento.refresh")}
                onClick={() => void refreshDocker(true)}
              />
            }
          />
        </div>
      )}

      {scans.length === 0 && !report && !scanning && (
        <div className="flex flex-wrap items-center gap-2">
          <Text type="supporting" color="secondary">
            {tr ? "Hızlı hedefler:" : "Quick targets:"}
          </Text>
          {STARTER_TARGETS.map((st) => (
            <Button
              key={st.label}
              variant="secondary"
              size="sm"
              label={st.label}
              onClick={() => void executeScan(st.cmd)}
            />
          ))}
        </div>
      )}

      {error && (
        <Banner
          status="error"
          title={tr ? "Tarama hatası" : "Scan error"}
          description={error}
          isDismissable
          dismissLabel={t("common.close")}
          onDismiss={() => setError(null)}
        />
      )}

      {skillsBusy && (
        <SkillsProgressCard
          progress={skillsProgress}
          onCancel={() => void cancelSkillsScan()}
        />
      )}

      {!report && !scanning && !openedProject && scans.length === 0 && !skillsBusy && !skillsData?.scanned && (
        <Card padding={6} className="min-w-0" data-testid="overview-first-scan-cta">
          <EmptyState
            icon={<MacSquircleIcon icon={ShieldCheck} tone="blue" size={44} />}
            title={tr ? "Henüz tarama yapılmadı" : "No scans have run yet"}
            description={
              tr
                ? "ToolLens ilk açılışta otomatik tarama yapmaz. Bilgisayarınızdaki tüm yerel MCP sunucularını, eklentileri ve skill'leri tek tıkla inceleyin."
                : "ToolLens does not run automatic scans on launch. Inspect all local MCP servers, plugins, and skills on your PC with a single click."
            }
            actions={
              <Button
                variant="primary"
                icon={<ShieldCheck className="w-4 h-4" />}
                label={tr ? "Bilgisayarı Tara (MCP + Eklentiler & Skills)" : "Scan My PC (MCPs + Plugins & Skills)"}
                onClick={() => void handleScanMyPc()}
              />
            }
          />
        </Card>
      )}

      {openedProject ? (
        <ProjectDetailView
          project={projects.find((p) => p.id === openedProject.id) ?? openedProject}
          initialReport={report && openedProject.target && report.target === openedProject.target ? report : undefined}
          scanning={scanning}
          scanProgress={scanProgress}
          onBack={() => { setOpenedProject(null); setReport(null); }}
          onRescan={handleScanProject}
          onDelete={(id) => void handleDeleteProject(id)}
          onOpenCopilot={openProjectCopilot}
        />
      ) : scanning ? (
        <ScanProgressPanel
          target={target || (tr ? "Bilgisayarım (Yerel MCP'ler)" : "My PC (Local MCPs)")}
          progress={scanProgress}
        />
      ) : report ? (
        <ReportView report={report} />
      ) : (
        <>
          {/* 4-Cell Security Posture KPI Strip */}
          <Card padding={0} className="overflow-hidden" data-testid="security-posture-strip">
            <div className="grid grid-cols-2 lg:grid-cols-4">
              <div className="px-4 py-4 flex flex-col justify-center gap-1 min-w-0">
                <Text type="supporting" color="secondary" className="truncate">{tr ? "Korunan MCP" : "Protected MCPs"}</Text>
                <div className="tl-readout-num flex items-baseline gap-1 text-[22px] font-semibold leading-tight" style={{ color: "var(--ink-strong)" }}>
                  <CountUp to={wrappedServersCount} />
                  <Text type="supporting" color="secondary" hasTabularNumbers>/ {kpiDenominator}</Text>
                </div>
                <Text type="supporting" color="secondary" className="truncate">
                  {remoteServersCount > 0
                    ? tr
                      ? `${wrappableServersCount} yerel · ${remoteServersCount} uzak HTTP`
                      : `${wrappableServersCount} local · ${remoteServersCount} remote HTTP`
                    : detectedClientsCount > 0
                      ? tr
                        ? `${detectedClientsCount} istemci algılandı`
                        : `${detectedClientsCount} clients detected`
                      : tr
                        ? "7 istemci destekli"
                        : "7 clients supported"}
                </Text>
              </div>
              <div className="px-4 py-4 flex flex-col justify-center gap-1 min-w-0 border-l border-[var(--border)]">
                <Text type="supporting" color="secondary" className="truncate">{tr ? "Engellenen" : "Blocked"}</Text>
                <div className="tl-readout-num text-[22px] font-semibold leading-tight" style={{ color: blockedCount > 0 ? "var(--critical)" : "var(--ink-strong)" }}>
                  <CountUp to={blockedCount} />
                </div>
                <Text type="supporting" color="secondary" className="truncate">{tr ? "Son 24 saat" : "Last 24 hours"}</Text>
              </div>
              <div className="px-4 py-4 flex flex-col justify-center gap-1 min-w-0 border-t lg:border-t-0 lg:border-l border-[var(--border)]">
                <Text type="supporting" color="secondary" className="truncate">{tr ? "Eklentiler & Skills" : "Plugins & Skills"}</Text>
                <div className="tl-readout-num text-[22px] font-semibold leading-tight" style={{ color: "var(--ink-strong)" }}>
                  {skillsBusy ? (
                    <span>{skillsProgress?.current ?? skillItems.length}</span>
                  ) : (
                    <CountUp to={skillItems.length} />
                  )}
                </div>
                <Text
                  type="supporting"
                  color={skillsBusy || !skillsData?.scanned ? "secondary" : "inherit"}
                  className="truncate"
                  style={skillsBusy || !skillsData?.scanned ? undefined : { color: "var(--safe)" }}
                >
                  {skillsBusy
                    ? (tr ? "Taranıyor..." : "Scanning...")
                    : !skillsData?.scanned
                      ? (tr ? "Henüz taranmadı" : "Not scanned yet")
                      : `${safeSkillsCount} ${t("verdict.safe").toLowerCase()}`}
                </Text>
              </div>
              <div className="px-4 py-4 flex flex-col justify-center gap-1 min-w-0 border-t lg:border-t-0 border-l border-[var(--border)]">
                <Text type="supporting" color="secondary" className="truncate">{tr ? "Canlı Politika" : "Live Policy"}</Text>
                <div className="flex items-center gap-2 mt-0.5">
                  <StatusDot variant={policy === "audit" ? "warning" : "success"} label={policy} />
                  <Text type="large" color="primary" weight="semibold" className="capitalize truncate">{policy}</Text>
                </div>
                <Text type="supporting" color="secondary" className="truncate">
                  {policy === "audit" ? (tr ? "Yalnızca izleme" : "Log only") : policy === "hitl" ? (tr ? "İnsan onaylı" : "Human approval") : (tr ? "Otomatik engel" : "Auto-block")}
                </Text>
              </div>
            </div>
          </Card>

          <OverviewLists
            history={scans}
            clients={guardClients}
            highlightLocalMcps={highlightLocal}
            onQuickScan={(tgt) => void executeScan(tgt)}
            onScanProject={handleScanProject}
            onOpenProject={(p) => { setActiveProjectId(p.id); setReport(null); setOpenedProject(p); }}
            onSelectScan={(id, pid) => void handleSelectScan(id, pid)}
            onDeleteScan={(id) => void handleDeleteScan(id)}
          />
        </>
      )}
    </div>
  );
}
