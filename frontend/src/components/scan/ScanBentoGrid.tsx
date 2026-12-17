import { useNavigate } from "react-router-dom";
import { ArrowUpRight, KeyRound, Play, Sparkles } from "lucide-react";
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
  { label: "@modelcontextprotocol/server-memory", target: "npx -y @modelcontextprotocol/server-memory" },
  { label: "@modelcontextprotocol/server-filesystem", target: "npx -y @modelcontextprotocol/server-filesystem" },
  { label: "modelcontextprotocol/servers", target: "https://github.com/modelcontextprotocol/servers" },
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
  const { docker, resolvedLang, t } = useApp();
  const navigate = useNavigate();

  const totalServers = clients.reduce((sum, c) => sum + (c.server_count ?? c.servers?.length ?? 0), 0);
  const protectedServers = clients.reduce((sum, c) => sum + (c.wrapped_count ?? 0), 0);
  const blockedCount = guard?.blocked_count ?? 0;

  const skillItems = skills?.items ?? [];
  const safeSkillsCount = skillItems.filter((i) => i.verdict === "safe").length;
  const pluginHookCount = (skills?.counts.plugins ?? 0) + (skills?.counts.hooks ?? 0);
  const totalEcosystem = Math.max(1, skillItems.length);

  const detectedClients = clients.filter((c) => c.exists || (c.server_count ?? 0) > 0);
  const displayClients = (detectedClients.length > 0 ? detectedClients : clients).slice(0, 7);
  const maxServers = Math.max(1, ...displayClients.map((c) => c.server_count ?? c.servers?.length ?? 0));

  const tr = resolvedLang === "tr";

  const kpis = [
    { label: tr ? "Yerel MCP Sunucu" : "Local MCP Servers", value: String(totalServers), sub: `${displayClients.length} clients` },
    { label: tr ? "Korumalı Proxy" : "Protected Proxy", value: String(protectedServers), sub: (guard?.policy || "enforce").toUpperCase() },
    { label: tr ? "Engellenen Tehdit" : "Blocked Threats", value: String(blockedCount), sub: tr ? "Canlı Koruma" : "Live Guard" },
    { label: tr ? "Eklenti & Skills" : "Plugins & Skills", value: String(skillItems.length), sub: `${safeSkillsCount} ${t("verdict.safe")}` },
    { label: "Docker Honeypot", value: docker?.available ? (tr ? "Hazır" : "Ready") : (tr ? "Kapalı" : "Off"), sub: docker?.version ? `v${docker.version}` : "Optional" },
  ];

  return (
    <div className="space-y-4">
      {/* Single Seline Horizontal 5-KPI Bar */}
      <section
        className="glass-card overflow-hidden bento-enter"
        style={{ ["--stagger" as string]: 1 }}
        data-testid="seline-kpi-bar"
      >
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
          {kpis.map((kpi, idx) => (
            <div
              key={kpi.label}
              className="px-4 py-3.5"
              style={{
                borderRight: idx < kpis.length - 1 ? "1px solid var(--border)" : undefined,
                borderBottom: "1px solid var(--border)",
              }}
            >
              <div className="text-[11.5px]" style={{ color: "var(--ink-secondary)", fontWeight: 500 }}>
                {kpi.label}
              </div>
              <div className="mono-num text-[22px] leading-tight mt-1" style={{ fontWeight: 600, color: "var(--ink-strong)" }}>
                {kpi.value}
              </div>
              <div className="text-[11px] mono-num mt-0.5" style={{ color: "var(--ink-muted)" }}>
                {kpi.sub}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 2-Column Seline Proportion-Bar Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left Card: Local MCP Servers (proportion bars per client) */}
        <article className="glass-card p-4 sm:p-5 bento-enter space-y-3" style={{ ["--stagger" as string]: 2 }}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[14px] m-0" style={{ fontWeight: 600 }}>
                {t("scan.bento.projects")}
              </h3>
              <p className="text-[11.5px] m-0 mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                {t("scan.bento.projectsSub")}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onLiveTest}
                disabled={liveTesting}
                className="btn-secondary !h-7 !px-2.5 !text-[11.5px]"
              >
                <Play className="w-3 h-3" />
                {liveTesting ? t("guard.testing") : t("scan.bento.liveTest")}
              </button>
              <button
                type="button"
                onClick={() => navigate("/guard")}
                className="btn-secondary !h-7 !px-2 !text-[11.5px]"
                aria-label={t("nav.guard")}
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            {displayClients.length === 0 ? (
              <div className="text-xs py-4 text-center" style={{ color: "var(--ink-muted)" }}>
                Antigravity · Claude · Codex · Cursor · Windsurf · VS Code
              </div>
            ) : (
              displayClients.map((c) => {
                const id = c.id || c.client_id || c.name;
                const count = c.server_count ?? c.servers?.length ?? 0;
                const pct = count > 0 ? Math.max(12, Math.round((count / maxServers) * 100)) : 4;
                const targetPath = c.config_path || c.path || "";
                return (
                  <div key={id} className="prop-row">
                    <span
                      className="prop-row-fill"
                      style={{
                        width: `${pct}%`,
                        background: c.has_secrets ? "var(--bar-fill-amber)" : "var(--bar-fill)",
                      }}
                    />
                    <div className="relative z-10 flex items-center gap-2 min-w-0">
                      <ClientIcon name={id} size={16} />
                      <span className="text-[12.5px] truncate" style={{ fontWeight: 500, color: "var(--ink-strong)" }}>
                        {c.label || c.name}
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
                      {c.wrapped && (
                        <span
                          className="glass-pill !py-0 !px-1.5 text-[10px]"
                          style={{ background: "var(--safe-bg)", color: "var(--safe)" }}
                        >
                          {t("scan.wrappedBadge")}
                        </span>
                      )}
                    </div>
                    <div className="relative z-10 flex items-center gap-2 shrink-0">
                      <span className="mono-num text-xs" style={{ fontWeight: 600, color: "var(--ink-strong)" }}>
                        {count}
                      </span>
                      {targetPath && c.exists && (
                        <button
                          type="button"
                          onClick={() => onQuickScan(targetPath)}
                          className="btn-secondary !h-6 !px-2 !text-[11px]"
                        >
                          {t("scan.bento.scanNow")}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </article>

        {/* Right Card: Ecosystem & Quick Official Targets */}
        <article className="glass-card p-4 sm:p-5 bento-enter space-y-3" style={{ ["--stagger" as string]: 3 }}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[14px] m-0" style={{ fontWeight: 600 }}>
                {tr ? "Ekosistem & Resmi Hedefler" : "Ecosystem & Quick Targets"}
              </h3>
              <p className="text-[11.5px] m-0 mt-0.5" style={{ color: "var(--ink-secondary)" }}>
                {tr ? "Yerel skill/eklenti dağılımı ve tek tık tarama hedefleri" : "Local skill/plugin breakdown and 1-click official targets"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/skills")}
              className="btn-secondary !h-7 !px-2.5 !text-[11.5px]"
            >
              {t("scan.bento.open")}
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-1.5">
            {/* Proportion Row: Safe Skills */}
            <button
              type="button"
              onClick={() => navigate("/skills?tab=skills")}
              className="prop-row w-full border-0 bg-transparent text-left cursor-pointer"
            >
              <span
                className="prop-row-fill"
                style={{
                  width: `${Math.max(12, Math.round((safeSkillsCount / totalEcosystem) * 100))}%`,
                  background: "var(--bar-fill-green)",
                }}
              />
              <span className="relative z-10 text-[12.5px]" style={{ fontWeight: 500, color: "var(--ink-strong)" }}>
                {tr ? "Güvenli Skills & Kurallar" : "Safe Skills & Rules"}
              </span>
              <span className="relative z-10 mono-num text-xs" style={{ fontWeight: 600, color: "var(--safe)" }}>
                {safeSkillsCount}
              </span>
            </button>

            {/* Proportion Row: Plugins & Hooks */}
            <button
              type="button"
              onClick={() => navigate("/skills?tab=plugins")}
              className="prop-row w-full border-0 bg-transparent text-left cursor-pointer"
            >
              <span
                className="prop-row-fill"
                style={{
                  width: `${Math.max(12, Math.round((pluginHookCount / totalEcosystem) * 100))}%`,
                  background: "var(--bar-fill)",
                }}
              />
              <span className="relative z-10 text-[12.5px]" style={{ fontWeight: 500, color: "var(--ink-strong)" }}>
                {t("scan.bento.plugins")}
              </span>
              <span className="relative z-10 mono-num text-xs" style={{ fontWeight: 600, color: "var(--ink-strong)" }}>
                {pluginHookCount}
              </span>
            </button>

            <div className="pt-2 pb-0.5 text-[11px] uppercase tracking-wider" style={{ color: "var(--ink-muted)", fontWeight: 600 }}>
              {t("scan.quickTargets")}
            </div>

            {QUICK_TARGETS.map((qt) => (
              <button
                key={qt.label}
                type="button"
                onClick={() => onQuickScan(qt.target)}
                className="prop-row w-full border-0 bg-transparent text-left cursor-pointer"
                style={{ background: "var(--bg-subtle)" }}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                  <span className="mono-num text-xs truncate" style={{ color: "var(--ink-strong)" }}>
                    {qt.label}
                  </span>
                </span>
                <span className="text-[11px] shrink-0" style={{ color: "var(--accent-ink)", fontWeight: 500 }}>
                  {t("scan.bento.scanNow")} →
                </span>
              </button>
            ))}
          </div>
        </article>
      </div>

      <ScanHistoryList history={history} onSelectScan={onSelectScan} onDeleteScan={onDeleteScan} />
    </div>
  );
}
