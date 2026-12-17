import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  ExternalLink,
  FileCode,
  KeyRound,
  Play,
  Puzzle,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useApp } from "../../lib/theme";
import type {
  GuardStatus,
  LocalClientInfo,
  ScanHistoryItem,
  SkillDiscoverResponse,
} from "../../lib/types";
import { ClientIcon } from "../ui/GlassPrimitives";
import { ScanHistoryList } from "./ScanHistoryList";

const QUICK_TARGETS = [
  {
    label: "server-memory",
    target: "npx -y @modelcontextprotocol/server-memory",
    desc: "Official Knowledge Graph MCP",
  },
  {
    label: "server-filesystem",
    target: "npx -y @modelcontextprotocol/server-filesystem",
    desc: "Official Filesystem MCP",
  },
  {
    label: "server-fetch",
    target: "https://github.com/modelcontextprotocol/servers",
    desc: "Official Reference Repo",
  },
];

export function ScanBentoGrid({
  clients,
  skills,
  guard,
  history,
  onQuickScan,
  onSelectScan,
  onDeleteScan,
  onLiveTest,
  liveTesting,
}: {
  clients: LocalClientInfo[];
  skills: SkillDiscoverResponse | null;
  guard: GuardStatus | null;
  history: ScanHistoryItem[];
  onQuickScan: (target: string) => void;
  onSelectScan: (scanId: string) => void;
  onDeleteScan: (scanId: string) => void;
  onLiveTest: () => void;
  liveTesting: boolean;
}) {
  const { docker, dockerChecking, refreshDocker, t } = useApp();
  const navigate = useNavigate();
  const [showDockerGuide, setShowDockerGuide] = useState(false);

  const skillCount = (skills?.counts?.skills ?? 0) + (skills?.counts?.rules ?? 0);
  const pluginHookCount = (skills?.counts?.plugins ?? 0) + (skills?.counts?.hooks ?? 0);
  const protectedServers = clients.reduce((acc, c) => acc + (c.wrapped_count ?? 0), 0);

  const detectedClients = clients.filter((c) => c.exists || (c.server_count ?? 0) > 0);
  const displayClients = (detectedClients.length > 0 ? detectedClients : clients).slice(0, 7);

  return (
    <div className="space-y-5">
      {/* Quick Official Open-Source Targets */}
      <div className="flex flex-wrap items-center gap-2 bento-enter" style={{ ["--stagger" as string]: 1 }}>
        <span className="text-xs mr-1" style={{ color: "var(--ink-muted)", fontWeight: 550 }}>
          {t("scan.quickTargets")}:
        </span>
        {QUICK_TARGETS.map((qt) => (
          <button
            key={qt.label}
            type="button"
            onClick={() => onQuickScan(qt.target)}
            className="btn-secondary !h-8 !px-3 !text-xs !rounded-full"
            title={qt.desc}
          >
            <Sparkles className="w-3 h-3" style={{ color: "var(--accent)" }} />
            <span className="mono-num">{qt.label}</span>
          </button>
        ))}
      </div>

      {/* Modular Bento Grid (5 Blocks) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4">
        {/* 1) Projects / Local MCPs Block (7 clients) */}
        <article
          className="glass-card p-5 lg:col-span-7 bento-enter flex flex-col justify-between"
          style={{ ["--stagger" as string]: 2 }}
        >
          <div>
            <div className="flex items-start justify-between gap-2 mb-3.5">
              <div>
                <h2 className="text-[15px] m-0" style={{ fontWeight: 600 }}>
                  {t("scan.bento.projects")}
                </h2>
                <p className="text-xs m-0 mt-0.5" style={{ color: "var(--ink-muted)" }}>
                  {t("scan.bento.projectsSub")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate("/guard")}
                className="btn-secondary !h-7 !px-2.5 !text-xs shrink-0"
              >
                {t("scan.bento.open")}
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {displayClients.length === 0 ? (
                <div
                  className="col-span-full rounded-[14px] p-3 text-xs"
                  style={{ background: "var(--bg-subtle)", color: "var(--ink-muted)" }}
                >
                  Antigravity, Claude Desktop, Claude Code, Codex, Cursor, Windsurf, VS Code
                </div>
              ) : (
                displayClients.map((c) => {
                  const id = c.id || c.client_id || c.name;
                  const count = c.server_count ?? c.servers?.length ?? 0;
                  const targetPath = c.config_path || c.path || "";
                  return (
                    <div
                      key={id}
                      className="rounded-[14px] p-2.5 flex items-center justify-between gap-2 min-w-0"
                      style={{
                        background: "var(--bg-subtle)",
                        boxShadow: "inset 0 0 0 1px var(--glass-border)",
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ClientIcon name={id} size={18} />
                        <div className="min-w-0">
                          <div className="text-xs truncate" style={{ fontWeight: 550 }}>
                            {c.label || c.name}
                          </div>
                          <div className="flex flex-wrap items-center gap-1 mt-0.5">
                            <span className="mono-num text-[11px]" style={{ color: "var(--ink-muted)" }}>
                              {count} {t("scan.servers")}
                            </span>
                            {c.has_secrets && (
                              <span
                                className="glass-pill !py-0 !px-1.5 text-[10px]"
                                style={{ background: "var(--critical-bg)", color: "var(--critical)" }}
                              >
                                <KeyRound className="w-2.5 h-2.5" />
                                {t("scan.secretBadge")}
                              </span>
                            )}
                            {c.has_unpinned && (
                              <span
                                className="glass-pill !py-0 !px-1.5 text-[10px]"
                                style={{ background: "var(--caution-bg)", color: "var(--caution)" }}
                              >
                                {t("scan.unpinnedBadge")}
                              </span>
                            )}
                            {c.wrapped && (
                              <span
                                className="glass-pill !py-0 !px-1.5 text-[10px]"
                                style={{ background: "var(--safe-bg)", color: "var(--safe)" }}
                              >
                                {t("scan.wrappedBadge")}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {targetPath && c.exists && (
                          <button
                            type="button"
                            onClick={() => onQuickScan(targetPath)}
                            className="btn-secondary !h-7 !px-2 !text-[11px]"
                          >
                            {t("scan.bento.scanNow")}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => navigate("/guard")}
                          className="btn-secondary !h-7 !px-2 !text-[11px]"
                        >
                          {t("scan.bento.guardNow")}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </article>

        {/* Right Stack: Live Guard + Docker Status */}
        <div className="lg:col-span-5 grid grid-cols-1 gap-4">
          <article
            className="glass-card glass-card-interactive p-5 bento-enter flex flex-col justify-between gap-3"
            style={{ ["--stagger" as string]: 3 }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-9 h-9 rounded-[12px] flex items-center justify-center shrink-0"
                  style={{ background: "var(--safe-bg)", color: "var(--safe)" }}
                >
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-[15px] m-0" style={{ fontWeight: 600 }}>
                    {t("scan.bento.guard")}
                  </h2>
                  <p className="text-xs m-0" style={{ color: "var(--ink-muted)" }}>
                    {t("scan.bento.guardSub")}
                  </p>
                </div>
              </div>
              <span
                className="glass-pill uppercase mono-num text-[11px]"
                style={{ background: "var(--accent-soft)", color: "var(--accent-ink)" }}
              >
                {guard?.policy || "enforce"}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="text-xs" style={{ color: "var(--ink-muted)" }}>
                <strong className="mono-num text-base mr-1" style={{ color: "var(--ink-strong)" }}>
                  {protectedServers}
                </strong>
                {t("scan.protected")}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onLiveTest}
                  disabled={liveTesting}
                  className="btn-secondary !h-8 !px-3 !text-xs"
                >
                  <Play className="w-3.5 h-3.5" />
                  {liveTesting ? t("guard.testing") : t("scan.bento.liveTest")}
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/guard")}
                  className="btn-secondary !h-8 !px-2.5 !text-xs"
                  aria-label={t("nav.guard")}
                >
                  <Shield className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </article>

          <article
            className="glass-card p-5 bento-enter space-y-2.5"
            style={{ ["--stagger" as string]: 4 }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <img src="/providers/docker.svg" alt="Docker" className="w-5 h-5 shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-[14px] m-0" style={{ fontWeight: 600 }}>
                      {t("scan.bento.docker")}
                    </h2>
                    <span
                      className={`w-2 h-2 rounded-full ${docker?.available ? "status-dot-live" : ""}`}
                      style={{ background: docker?.available ? "var(--safe)" : "var(--ink-quiet)" }}
                    />
                  </div>
                  <p className="text-xs m-0 truncate" style={{ color: "var(--ink-muted)" }}>
                    {docker?.available
                      ? `${t("topbar.dockerReady")}${docker.version ? ` · v${docker.version}` : ""}`
                      : t("scan.bento.dockerSub")}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {!docker?.available && (
                  <button
                    type="button"
                    onClick={() => setShowDockerGuide((v) => !v)}
                    className="btn-secondary !h-8 !px-2.5 !text-xs"
                  >
                    {t("splash.installDocker")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void refreshDocker(true)}
                  disabled={dockerChecking}
                  className="btn-secondary !h-8 !px-2.5 !text-xs"
                  aria-label={t("scan.bento.refresh")}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${dockerChecking ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>

            <div className={`t-acc-panel ${showDockerGuide ? "is-open" : ""}`}>
              <div className="t-acc-panel-inner">
                <div
                  className="pt-2 text-xs space-y-1.5"
                  style={{ borderTop: "1px solid var(--glass-border)", color: "var(--ink-secondary)" }}
                >
                  <p className="m-0">{t("splash.dockerGuideBody")}</p>
                  <a
                    href="https://www.docker.com/products/docker-desktop/"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1"
                    style={{ color: "var(--accent-ink)", fontWeight: 550 }}
                  >
                    docker.com/products/docker-desktop
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>
          </article>
        </div>

        {/* 2) Skill Scan Block */}
        <article
          className="glass-card glass-card-interactive p-5 md:col-span-1 lg:col-span-6 bento-enter flex items-center justify-between gap-4 cursor-pointer"
          style={{ ["--stagger" as string]: 5 }}
          onClick={() => navigate("/skills?tab=skills")}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0"
              style={{ background: "var(--accent-soft)", color: "var(--accent-ink)" }}
            >
              <FileCode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] m-0" style={{ fontWeight: 600 }}>
                {t("scan.bento.skills")}
              </h2>
              <p className="text-xs m-0 mt-0.5 truncate" style={{ color: "var(--ink-muted)" }}>
                {t("scan.bento.skillsSub")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className="glass-pill mono-num"
              style={{ background: "var(--chip-bg)", color: "var(--ink-strong)" }}
            >
              {skillCount} {t("scan.items")}
            </span>
            <ArrowUpRight className="w-4 h-4" style={{ color: "var(--ink-muted)" }} />
          </div>
        </article>

        {/* 3) Plugin & Hook Scan Block */}
        <article
          className="glass-card glass-card-interactive p-5 md:col-span-1 lg:col-span-6 bento-enter flex items-center justify-between gap-4 cursor-pointer"
          style={{ ["--stagger" as string]: 6 }}
          onClick={() => navigate("/skills?tab=plugins")}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0"
              style={{ background: "var(--chip-bg)", color: "var(--ink-strong)" }}
            >
              <Puzzle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] m-0" style={{ fontWeight: 600 }}>
                {t("scan.bento.plugins")}
              </h2>
              <p className="text-xs m-0 mt-0.5 truncate" style={{ color: "var(--ink-muted)" }}>
                {t("scan.bento.pluginsSub")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className="glass-pill mono-num"
              style={{ background: "var(--chip-bg)", color: "var(--ink-strong)" }}
            >
              {pluginHookCount} {t("scan.items")}
            </span>
            <ArrowUpRight className="w-4 h-4" style={{ color: "var(--ink-muted)" }} />
          </div>
        </article>
      </div>

      <ScanHistoryList
        history={history}
        onSelectScan={onSelectScan}
        onDeleteScan={onDeleteScan}
      />
    </div>
  );
}
