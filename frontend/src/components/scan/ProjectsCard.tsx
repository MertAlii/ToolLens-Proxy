import { useMemo, useState } from "react";
import { Compass, FolderGit2, FolderOpen, MessageSquare, Plus, Radar, Search, Trash2, X } from "lucide-react";
import { Badge, Button, Card, Code, EmptyState, Heading, IconButton, Text, TextInput } from "@astryxdesign/core";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { FamousMcpPreset, ProjectItem } from "../../lib/types";
import { MacSelect } from "../ui/MacSelect";
import { StatusPill, type StatusTone } from "../ui/Primitives";

const VERDICT_TONE: Record<string, StatusTone> = {
  safe: "safe",
  caution: "caution",
  high_risk: "high",
  critical_risk: "critical",
  insufficient_evidence: "neutral",
};

type ProjectKind = "local_mcp" | "folder" | "github" | "http";
type VerdictFilter = "all" | "safe" | "caution" | "high_risk" | "critical_risk";
const INITIAL_VISIBLE_COUNT = 12;

export function ProjectsCard({
  onSelectScan,
  onScanProject,
  onOpenProject,
}: {
  onSelectScan: (scanId: string, projectId?: string) => void;
  onScanProject: (project: ProjectItem) => void;
  onOpenProject?: (project: ProjectItem) => void;
}) {
  const { resolvedLang, openAiWithContext, t } = useApp();
  const { projects, refreshProjects, activeProjectId, setActiveProjectId } = useDataCache();
  const [adding, setAdding] = useState(false);
  const [famousOpen, setFamousOpen] = useState(false);
  const [famousPresets, setFamousPresets] = useState<FamousMcpPreset[]>([]);
  const [famousLoading, setFamousLoading] = useState(false);
  const [addingPresetId, setAddingPresetId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<ProjectKind>("local_mcp");
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>("all");
  const [showAll, setShowAll] = useState(false);
  const tr = resolvedLang === "tr";

  const verdictCounts = useMemo(() => {
    const counts: Record<VerdictFilter, number> = {
      all: projects.length,
      safe: 0,
      caution: 0,
      high_risk: 0,
      critical_risk: 0,
    };
    for (const p of projects) {
      const v = p.last_scan?.verdict?.toLowerCase();
      if (v === "safe" || v === "caution" || v === "high_risk" || v === "critical_risk") {
        counts[v] += 1;
      }
    }
    return counts;
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (verdictFilter !== "all" && p.last_scan?.verdict?.toLowerCase() !== verdictFilter) {
        return false;
      }
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.target.toLowerCase().includes(q);
    });
  }, [projects, searchQuery, verdictFilter]);

  const isFiltered = Boolean(searchQuery.trim()) || verdictFilter !== "all";
  const visibleProjects =
    isFiltered || showAll ? filteredProjects : filteredProjects.slice(0, INITIAL_VISIBLE_COUNT);
  const canToggleExpand = !isFiltered && filteredProjects.length > INITIAL_VISIBLE_COUNT;

  const filterOptions: Array<{ key: VerdictFilter; label: string; dotColor?: string }> = [
    { key: "all", label: tr ? "Tümü" : "All" },
    { key: "safe", label: tr ? "Güvenli" : "Safe", dotColor: "var(--color-success, #22c55e)" },
    { key: "caution", label: tr ? "Dikkat" : "Caution", dotColor: "var(--color-warning, #f59e0b)" },
    { key: "high_risk", label: tr ? "Yüksek" : "High", dotColor: "#f97316" },
    { key: "critical_risk", label: tr ? "Kritik" : "Critical", dotColor: "var(--color-danger, #ef4444)" },
  ];

  const kindOptions: Array<{ value: ProjectKind; label: string }> = [
    { value: "local_mcp", label: tr ? "Yerel MCP" : "Local MCP" },
    { value: "folder", label: tr ? "Klasör" : "Folder" },
    { value: "github", label: "GitHub" },
    { value: "http", label: "HTTP / SSE" },
  ];

  const kindLabelMap: Record<string, string> = {
    local_mcp: tr ? "Yerel MCP" : "Local MCP",
    stdio: "stdio",
    folder: tr ? "Klasör" : "Folder",
    directory: tr ? "Klasör" : "Folder",
    github: "GitHub",
    github_url: "GitHub",
    git_url: "Git",
    git: "Git",
    zip_archive: "ZIP",
    http: "HTTP / SSE",
    client: tr ? "İstemci" : "Client",
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !target.trim() || busy) return;
    setBusy(true);
    try {
      const created = await api.createProject({ name: name.trim(), kind, target: target.trim() });
      setName("");
      setTarget("");
      setAdding(false);
      setActiveProjectId(created.id);
      await refreshProjects();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    await api.deleteProject(id);
    if (activeProjectId === id) setActiveProjectId(null);
    await refreshProjects();
  };

  const toggleFamousPanel = async () => {
    const next = !famousOpen;
    setFamousOpen(next);
    if (next && famousPresets.length === 0 && !famousLoading) {
      setFamousLoading(true);
      try {
        setFamousPresets(await api.getFamousProjects());
      } catch {
        setFamousPresets([]);
      } finally {
        setFamousLoading(false);
      }
    }
  };

  const handleAddAndScanPreset = async (preset: FamousMcpPreset) => {
    if (addingPresetId) return;
    setAddingPresetId(preset.id);
    try {
      const created = await api.createProject({
        name: preset.name,
        kind: preset.kind,
        target: preset.target,
      });
      setActiveProjectId(created.id);
      await refreshProjects();
      setFamousPresets((prev) =>
        prev.map((p) => (p.id === preset.id ? { ...p, already_added: true } : p)),
      );
      setFamousOpen(false);
      onScanProject(created);
    } finally {
      setAddingPresetId(null);
    }
  };

  const openProjectCopilot = (p: ProjectItem) => {
    setActiveProjectId(p.id);
    openAiWithContext(
      {
        page: "project",
        title: p.name,
        target: p.target,
        project_id: p.id,
        summary: p.last_scan
          ? `Last verdict=${p.last_scan.verdict}, score=${p.last_scan.score}`
          : undefined,
      },
      tr
        ? `${p.name} (${p.target}) projesi için güvenlik risklerini değerlendir.`
        : `Review security risks for project ${p.name} (${p.target}).`,
    );
  };

  return (
    <Card padding={0} className="overflow-hidden" data-testid="projects-card">
      <div className="px-4 py-3.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Heading level={4} accessibilityLevel={2} className="m-0">
              {t("overview.projects")}
            </Heading>
            <Badge variant="neutral" label={String(projects.length)} />
          </div>
          <Text type="supporting" color="secondary" display="block" className="mt-0.5">
            {t("overview.projectsGridSub")}
          </Text>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={<Compass className="w-3.5 h-3.5" />}
            label={tr ? "Ünlü MCP'ler" : "Famous MCPs"}
            onClick={() => void toggleFamousPanel()}
            data-testid="projects-famous-toggle-btn"
          />
          <Button
            variant="secondary"
            size="sm"
            icon={<Plus className="w-3.5 h-3.5" />}
            label={t("overview.addProject")}
            onClick={() => setAdding((v) => !v)}
          />
        </div>
      </div>

      {famousOpen && (
        <div
          className="mx-4 mt-4 rounded-lg p-3.5 space-y-2.5 border border-[var(--border)] bg-[var(--surface)]"
          data-testid="projects-famous-panel"
        >
          <div className="flex items-center justify-between gap-2">
            <Text type="label" color="primary" weight="semibold">
              {tr ? "Gerçek Popüler MCP Sunucuları" : "Popular Real-World MCP Servers"}
            </Text>
            <Text type="supporting" color="secondary" size="xsm">
              {tr ? "Tek tıkla proje ekle ve tara" : "1-click add & scan"}
            </Text>
          </div>
          {famousLoading ? (
            <Text type="supporting" color="secondary">
              {tr ? "Yükleniyor..." : "Loading..."}
            </Text>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {famousPresets.map((preset) => (
                <div
                  key={preset.id}
                  className="rounded-lg p-2.5 border border-[var(--border)] flex flex-col justify-between gap-2 min-w-0"
                  style={{ background: "var(--color-background-card)" }}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Text type="label" color="primary" weight="semibold" className="truncate">
                        {preset.name}
                      </Text>
                      <Badge
                        variant={preset.local_cached ? "success" : "neutral"}
                        label={preset.local_cached ? (tr ? "Yerel hazır" : "Local") : "GitHub"}
                      />
                    </div>
                    <Text type="supporting" color="secondary" size="xsm" display="block">
                      {tr ? preset.desc_tr : preset.desc_en}
                    </Text>
                  </div>
                  <div className="flex justify-end">
                    <Button
                      variant={preset.already_added ? "secondary" : "primary"}
                      size="sm"
                      isLoading={addingPresetId === preset.id}
                      isDisabled={Boolean(addingPresetId)}
                      icon={<Radar className="w-3.5 h-3.5" />}
                      label={tr ? "Ekle ve Tara" : "Add & Scan"}
                      onClick={() => void handleAddAndScanPreset(preset)}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {adding && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="mx-4 mt-4 rounded-lg p-3.5 space-y-2.5 border border-[var(--border)] bg-[var(--surface)]"
        >
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-[160px]">
              <TextInput
                label={t("overview.newProjectName")}
                isLabelHidden
                size="sm"
                value={name}
                onChange={setName}
                placeholder={t("overview.newProjectName")}
              />
            </div>
            <MacSelect<ProjectKind>
              value={kind}
              onChange={setKind}
              ariaLabel="Project kind"
              options={kindOptions}
            />
          </div>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <div className="flex-1 min-w-[180px]">
              <TextInput
                label={t("scan.placeholder")}
                isLabelHidden
                size="sm"
                value={target}
                onChange={setTarget}
                placeholder={t("scan.placeholder")}
              />
            </div>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={busy}
              isDisabled={busy || !name.trim() || !target.trim()}
              label={t("settings.save")}
            />
          </div>
        </form>
      )}

      {projects.length === 0 ? (
        <div className="p-5">
          <EmptyState
            isCompact
            icon={<FolderGit2 className="w-7 h-7 text-[var(--muted)]" />}
            title={tr ? "Henüz kayıtlı proje yok" : "No saved projects yet"}
            description={
              tr
                ? "Yeni proje ekleyip taramalarınızı ve Copilot sohbetlerini yan yana düzenli tutabilirsiniz."
                : "Add a project to organize scans and Copilot conversations side by side."
            }
            actions={
              !adding ? (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Plus className="w-3.5 h-3.5" />}
                  label={t("overview.addProject")}
                  onClick={() => setAdding(true)}
                />
              ) : undefined
            }
          />
        </div>
      ) : (
        <>
          <div className="px-4 py-2.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2.5">
            <div className="w-full sm:w-64 min-w-[180px] relative flex items-center">
              <TextInput
                label={tr ? "Proje adı veya yol ara" : "Search project name or path"}
                isLabelHidden
                size="sm"
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder={tr ? "Proje adı veya yol ara…" : "Search project name or path…"}
                startIcon={<Search className="w-3.5 h-3.5" />}
                data-testid="projects-search-input"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={tr ? "Karar filtresi" : "Verdict filter"}>
              {filterOptions.map((opt) => {
                const active = verdictFilter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    data-testid={`projects-filter-${opt.key}`}
                    onClick={() => setVerdictFilter(opt.key)}
                    className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[12px] font-medium whitespace-nowrap cursor-pointer border transition-colors duration-150"
                    style={{
                      background: active ? "var(--accent, #2563eb)" : "var(--surface)",
                      borderColor: active ? "var(--accent, #2563eb)" : "var(--border)",
                      color: active ? "#ffffff" : "var(--ink)",
                    }}
                  >
                    {opt.dotColor && (
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ background: active ? "#ffffff" : opt.dotColor }}
                        aria-hidden="true"
                      />
                    )}
                    <span>{opt.label}</span>
                    <span
                      className="tabular-nums text-[11px]"
                      style={{ opacity: active ? 0.9 : 0.7 }}
                    >
                      {verdictCounts[opt.key]}
                    </span>
                  </button>
                );
              })}
              {isFiltered && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setVerdictFilter("all");
                  }}
                  className="inline-flex items-center gap-1 h-7 px-2 rounded-full text-[12px] cursor-pointer border border-[var(--border)] bg-transparent"
                  style={{ color: "var(--muted)" }}
                  title={tr ? "Filtreyi temizle" : "Clear filter"}
                >
                  <X className="w-3 h-3" />
                  <span>{tr ? "Temizle" : "Clear"}</span>
                </button>
              )}
            </div>
          </div>

          {filteredProjects.length === 0 ? (
            <div className="p-5 flex flex-col items-center justify-center gap-2 text-center">
              <Text type="supporting" color="secondary">
                {tr ? "Bu filtreyle eşleşen proje bulunamadı." : "No projects match the current filter."}
              </Text>
              <Button
                variant="secondary"
                size="sm"
                label={tr ? "Filtreyi temizle" : "Clear filter"}
                onClick={() => {
                  setSearchQuery("");
                  setVerdictFilter("all");
                }}
              />
            </div>
          ) : (
            <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {visibleProjects.map((p) => {
            const verdict = p.last_scan?.verdict?.toLowerCase();
            const isSelected = activeProjectId === p.id;
            const kindLabel = kindLabelMap[p.kind] || p.kind;
            const openCard = () => {
              setActiveProjectId(p.id);
              if (onOpenProject) onOpenProject(p);
              else if (p.last_scan_id) onSelectScan(p.last_scan_id, p.id);
            };
            return (
              <div
                key={p.id}
                role="button"
                tabIndex={0}
                onClick={openCard}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openCard();
                  }
                }}
                className="rounded-lg p-3.5 border flex flex-col justify-between gap-3 min-w-0 cursor-pointer transition-colors duration-150 hover:border-[var(--border-strong)]"
                style={{
                  background: "var(--color-background-card)",
                  borderColor: isSelected ? "var(--border-strong)" : "var(--border)",
                }}
                data-testid="project-grid-card"
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <Text type="label" color="primary" weight="semibold" className="truncate">
                          {p.name}
                        </Text>
                        <Badge
                          variant={p.kind === "github_url" || p.kind === "github" ? "info" : "neutral"}
                          label={kindLabel}
                        />
                        {(p.chat_count ?? 0) > 0 && (
                          <Badge variant="neutral" label={`${p.chat_count} chat`} />
                        )}
                      </div>
                      <div className="truncate">
                        <Code color="secondary" size="inherit">
                          {p.target}
                        </Code>
                      </div>
                    </div>
                    <span onClick={(e) => e.stopPropagation()}>
                      <IconButton
                        variant="ghost"
                        size="sm"
                        label={tr ? "Projeyi sil" : "Delete project"}
                        icon={<Trash2 className="w-3.5 h-3.5" />}
                        onClick={() => void handleDelete(p.id)}
                      />
                    </span>
                  </div>

                  {p.last_scan ? (
                    <div
                      className="rounded-lg px-2.5 py-2 border border-[var(--border)] flex flex-wrap items-center justify-between gap-2"
                      style={{ background: "var(--surface)" }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Text type="label" color="primary" weight="semibold" hasTabularNumbers>
                          {p.last_scan.score === null ? "—" : Math.round(p.last_scan.score)}
                        </Text>
                        {verdict && (
                          <StatusPill
                            tone={VERDICT_TONE[verdict] ?? "neutral"}
                            label={t(`verdict.${verdict}` as Parameters<typeof t>[0])}
                          />
                        )}
                      </div>
                      <Text type="supporting" color="secondary" hasTabularNumbers>
                        {tr
                          ? `${p.last_scan.findings_count} bulgu · ${p.last_scan.tools_inspected} araç`
                          : `${p.last_scan.findings_count} findings · ${p.last_scan.tools_inspected} tools`}
                      </Text>
                    </div>
                  ) : (
                    <Text type="supporting" color="secondary" display="block">
                      {tr ? "Henüz taranmadı" : "Not scanned yet"}
                    </Text>
                  )}
                </div>

                <div
                  className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--border)]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<FolderOpen className="w-3.5 h-3.5" />}
                    label={tr ? "Aç" : "Open"}
                    onClick={openCard}
                    data-testid="project-open-btn"
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<Radar className="w-3.5 h-3.5" />}
                    label={t("scan.bento.scanNow")}
                    onClick={() => {
                      setActiveProjectId(p.id);
                      onScanProject(p);
                    }}
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<MessageSquare className="w-3.5 h-3.5" />}
                    label="Copilot"
                    onClick={() => openProjectCopilot(p)}
                  />
                </div>
              </div>
            );
          })}
            </div>
          )}

          {canToggleExpand && (
            <div className="px-4 py-3 border-t border-[var(--border)] flex justify-center">
              <Button
                variant="secondary"
                size="sm"
                label={
                  showAll
                    ? tr
                      ? "İlk 12 projeyi göster"
                      : "Show first 12"
                    : tr
                      ? `Tümünü göster (${filteredProjects.length})`
                      : `Show all (${filteredProjects.length})`
                }
                onClick={() => setShowAll((v) => !v)}
                data-testid="projects-expand-toggle-btn"
              />
            </div>
          )}
        </>
      )}
    </Card>
  );
}
