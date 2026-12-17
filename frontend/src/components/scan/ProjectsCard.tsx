import { useState } from "react";
import { MessageSquare, Plus, Radar, Trash2 } from "lucide-react";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { ProjectItem } from "../../lib/types";
import { SpotlightCard } from "../reactbits/SpotlightCard";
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

export function ProjectsCard({
  onSelectScan,
  onScanProject,
}: {
  onSelectScan: (scanId: string, projectId?: string) => void;
  onScanProject: (project: ProjectItem) => void;
}) {
  const { resolvedLang, openAiWithContext, t } = useApp();
  const { projects, refreshProjects, activeProjectId, setActiveProjectId } = useDataCache();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<ProjectKind>("local_mcp");
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const tr = resolvedLang === "tr";

  const kindOptions: Array<{ value: ProjectKind; label: string }> = [
    { value: "local_mcp", label: tr ? "Yerel MCP / Komut" : "Local MCP / Command" },
    { value: "folder", label: tr ? "Yerel Klasör" : "Local Folder" },
    { value: "github", label: "GitHub Repo" },
    { value: "http", label: "HTTP / SSE" },
  ];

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
    <SpotlightCard className="p-4 space-y-2.5" style={{ borderRadius: 16 }} data-testid="projects-card">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
        <div>
          <h2 className="m-0 text-[15px] font-semibold text-[var(--fg)]">{t("overview.projects")}</h2>
          <p className="m-0 text-[12px] text-[var(--muted)]">{t("overview.projectsSub")}</p>
        </div>
        <button type="button" onClick={() => setAdding((v) => !v)} className="btn-secondary !h-7 !px-2.5 text-[12px]">
          <Plus className="w-3.5 h-3.5" />
          <span>{t("overview.addProject")}</span>
        </button>
      </div>

      {adding && (
        <form onSubmit={(e) => void handleCreate(e)} className="rounded-xl p-3 space-y-2.5 border border-[var(--border)] bg-[var(--subtle)]">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("overview.newProjectName")}
              className="field !h-8 flex-1 min-w-[140px]"
            />
            <MacSelect<ProjectKind>
              value={kind}
              onChange={setKind}
              ariaLabel="Project kind"
              options={kindOptions}
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder={t("scan.placeholder")}
              className="field !h-8 flex-1 min-w-0 font-mono text-[12px]"
            />
            <button type="submit" disabled={busy || !name.trim() || !target.trim()} className="btn-primary !h-8 !px-3 text-[12px]">
              {t("settings.save")}
            </button>
          </div>
        </form>
      )}

      {projects.length === 0 ? (
        <p className="m-0 py-5 text-center text-[12.5px] text-[var(--muted)]">
          {tr ? "Henüz kayıtlı proje yok. Yeni proje ekleyip tarama ve Copilot sohbetlerini gruplayabilirsiniz." : "No saved projects yet. Add one to group scans and Copilot threads."}
        </p>
      ) : (
        <div className="divide-y divide-[var(--border)] max-h-[290px] overflow-y-auto mac-scroll">
          {projects.map((p) => {
            const verdict = p.last_scan?.verdict?.toLowerCase();
            const isSelected = activeProjectId === p.id;
            return (
              <div
                key={p.id}
                className="row flex-wrap sm:flex-nowrap gap-2 !border-b-0"
                style={isSelected ? { background: "var(--accent-soft)", borderRadius: 10 } : undefined}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[13px] font-medium text-[var(--fg)]">{p.name}</span>
                    {verdict && (
                      <StatusPill
                        tone={VERDICT_TONE[verdict] ?? "neutral"}
                        label={`${t(`verdict.${verdict}` as Parameters<typeof t>[0])}${p.last_scan?.score !== null && p.last_scan?.score !== undefined ? ` · ${Math.round(p.last_scan.score)}` : ""}`}
                      />
                    )}
                    {(p.chat_count ?? 0) > 0 && (
                      <span className="pill-neutral font-mono text-[10.5px]">{p.chat_count} chat</span>
                    )}
                  </div>
                  <div className="truncate font-mono text-[11.5px] text-[var(--muted)]">{p.target}</div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {p.last_scan_id ? (
                    <button
                      type="button"
                      onClick={() => onSelectScan(p.last_scan_id!, p.id)}
                      className="btn-secondary !h-6 !px-2 text-[11px]"
                    >
                      {t("scan.openReport")}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveProjectId(p.id);
                      onScanProject(p);
                    }}
                    className="btn-primary !h-6 !px-2 text-[11px]"
                  >
                    <Radar className="w-3 h-3" />
                    <span>{t("scan.bento.scanNow")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openProjectCopilot(p)}
                    className="btn-secondary !h-6 !px-2 text-[11px]"
                    title={t("overview.askCopilot")}
                  >
                    <MessageSquare className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(p.id)}
                    className="btn-ghost !h-6 !w-6 !p-0 text-[var(--muted)]"
                    aria-label="Delete project"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </SpotlightCard>
  );
}
