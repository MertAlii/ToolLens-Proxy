import { useEffect, useState } from "react";
import { ArrowLeft, FileText, MessageSquare, Radar, Trash2 } from "lucide-react";
import { Badge, Button, Card, Code, EmptyState, Heading, IconButton, Tab, TabList, Text } from "@astryxdesign/core";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import type { ProjectItem, ScanReport } from "../../lib/types";
import { MiniCodeExplorer } from "./MiniCodeExplorer";
import { ReportView } from "./ReportView";
import { ScanProgressPanel } from "./ScanProgressPanel";
import type { ScanProgressEvent } from "../../lib/typesExtra";

type DetailTab = "report" | "code";

export function ProjectDetailView({
  project,
  initialReport,
  scanning,
  scanProgress,
  onBack,
  onRescan,
  onDelete,
  onOpenCopilot,
}: {
  project: ProjectItem;
  initialReport?: ScanReport | null;
  scanning: boolean;
  scanProgress: ScanProgressEvent | null;
  onBack: () => void;
  onRescan: (project: ProjectItem) => void;
  onDelete: (projectId: string) => void;
  onOpenCopilot: (project: ProjectItem) => void;
}) {
  const { resolvedLang } = useApp();
  const tr = resolvedLang === "tr";
  const [tab, setTab] = useState<DetailTab>("report");
  const [report, setReport] = useState<ScanReport | null>(initialReport ?? null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [fileCount, setFileCount] = useState<number | null>(null);
  const [jumpTarget, setJumpTarget] = useState<{ path: string; line?: number | null; nonce: number } | null>(null);

  useEffect(() => {
    if (initialReport) {
      setReport(initialReport);
    }
  }, [initialReport]);

  useEffect(() => {
    let active = true;
    setLoadingReport(!initialReport && Boolean(project.last_scan_id));
    api
      .getProjectDetail(project.id)
      .then((detail) => {
        if (!active) return;
        const nextReport = (detail.latest_report || detail.last_scan_report || detail.report) as ScanReport | null | undefined;
        if (nextReport && nextReport.scan_id) {
          setReport(nextReport);
        } else if (project.last_scan_id && !initialReport) {
          api
            .getScan(project.last_scan_id)
            .then((r) => { if (active) setReport(r); })
            .catch(() => {});
        }
      })
      .catch(() => {
        if (active && project.last_scan_id && !initialReport) {
          api
            .getScan(project.last_scan_id)
            .then((r) => { if (active) setReport(r); })
            .catch(() => {});
        }
      })
      .finally(() => {
        if (active) setLoadingReport(false);
      });

    api
      .getProjectFiles(project.id)
      .then((res) => {
        if (active) setFileCount(res.available ? res.files.length : 0);
      })
      .catch(() => {
        if (active) setFileCount(0);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id, project.last_scan_id]);

  const openFindingInCode = (location: string, line?: number | null) => {
    setJumpTarget({ path: location, line: line ?? null, nonce: Date.now() });
    setTab("code");
  };

  return (
    <div className="space-y-4 min-w-0" data-testid="project-detail-view">
      <Card padding={4} className="min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-3 min-w-0">
          <div className="space-y-1.5 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <Button
                variant="ghost"
                size="sm"
                icon={<ArrowLeft className="w-3.5 h-3.5" />}
                label={tr ? "Genel Bakış" : "Overview"}
                onClick={onBack}
                data-testid="project-detail-back-btn"
              />
              <Heading level={3} accessibilityLevel={2} className="m-0 truncate">
                {project.name}
              </Heading>
              <Badge variant="neutral" label={project.kind} />
            </div>
            <div className="pl-1 truncate">
              <Code color="secondary" size="inherit">
                {project.target}
              </Code>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <Button
              variant="primary"
              size="sm"
              isLoading={scanning}
              icon={<Radar className="w-3.5 h-3.5" />}
              label={tr ? "Tekrar Tara" : "Re-scan"}
              onClick={() => onRescan(project)}
              data-testid="project-detail-rescan-btn"
            />
            <Button
              variant="secondary"
              size="sm"
              icon={<MessageSquare className="w-3.5 h-3.5" />}
              label="Copilot"
              onClick={() => onOpenCopilot(project)}
            />
            <IconButton
              variant="ghost"
              size="sm"
              label={tr ? "Projeyi sil" : "Delete project"}
              icon={<Trash2 className="w-3.5 h-3.5" />}
              onClick={() => onDelete(project.id)}
            />
          </div>
        </div>
      </Card>

      <TabList
        value={tab}
        onChange={(v) => setTab(v as DetailTab)}
        hasDivider
        size="sm"
      >
        <Tab
          value="report"
          label={tr ? "Rapor & Bulgular" : "Report & Findings"}
          endContent={report ? <Badge variant="neutral" label={String(report.findings?.length ?? 0)} /> : undefined}
        />
        <Tab
          value="code"
          label={tr ? "Kod & Dosyalar" : "Code & Files"}
          endContent={fileCount !== null ? <Badge variant="neutral" label={String(fileCount)} /> : undefined}
          data-testid="project-detail-ide-tab"
        />
      </TabList>

      {tab === "report" ? (
        scanning ? (
          <ScanProgressPanel target={project.target} progress={scanProgress} />
        ) : loadingReport ? (
          <Card padding={6}>
            <Text type="supporting" color="secondary">
              {tr ? "Rapor yükleniyor…" : "Loading report…"}
            </Text>
          </Card>
        ) : report ? (
          <ReportView
            report={report}
            onViewInCode={(fileCount ?? 0) > 0 ? (loc, line) => openFindingInCode(loc, line) : undefined}
          />
        ) : (
          <Card padding={6}>
            <EmptyState
              isCompact
              icon={<FileText className="w-7 h-7 text-[var(--muted)]" />}
              title={tr ? "Henüz tarama raporu yok" : "No scan report yet"}
              description={
                tr
                  ? "Bu proje için güvenlik raporu oluşturmak üzere taramayı başlatın."
                  : "Run a scan to generate a security report for this project."
              }
              actions={
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Radar className="w-3.5 h-3.5" />}
                  label={tr ? "Şimdi Tara" : "Scan Now"}
                  onClick={() => onRescan(project)}
                />
              }
            />
          </Card>
        )
      ) : (
        <MiniCodeExplorer
          projectId={project.id}
          projectName={project.name}
          initialTarget={jumpTarget}
          onFilesMeta={({ count }) => setFileCount(count)}
        />
      )}
    </div>
  );
}
