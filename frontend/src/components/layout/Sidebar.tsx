import { NavLink, useLocation } from "react-router-dom";
import { BarChart3, LayoutDashboard, Puzzle, Settings, Shield, Terminal, X } from "lucide-react";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import { MacSquircleIcon, type SquircleTone } from "../ui/Primitives";

const NAV_ITEMS: Array<{
  to: string;
  key: "nav.scanShort" | "nav.guard" | "nav.skills" | "nav.benchmark";
  shortcut: string;
  icon: typeof LayoutDashboard;
  tone: SquircleTone;
}> = [
  { to: "/", key: "nav.scanShort", shortcut: "D", icon: LayoutDashboard, tone: "blue" },
  { to: "/guard", key: "nav.guard", shortcut: "G", icon: Shield, tone: "emerald" },
  { to: "/skills", key: "nav.skills", shortcut: "S", icon: Puzzle, tone: "violet" },
  { to: "/benchmark", key: "nav.benchmark", shortcut: "B", icon: BarChart3, tone: "amber" },
];

export function Sidebar({ onClose }: { onClose?: () => void }) {
  const { t, docker, resolvedLang, openSettings, updateAvailable } = useApp();
  const { sseConnected, aiProviders, terminalOpen, setTerminalOpen, guardEvents, guardStatus, guardServers } = useDataCache();
  const location = useLocation();
  const tr = resolvedLang === "tr";
  const availableAi = aiProviders.filter((p) => p.available).length;
  const protectedServers =
    guardStatus?.wrapped_servers_count ?? guardServers.filter((s) => s.wrapped).length;
  const blockedCount = guardEvents.filter(
    (e) => e.server_name !== "live-test-server" && (e.action === "block" || e.action === "blocked"),
  ).length;

  return (
    <div
      className="flex flex-col h-full justify-between p-3 select-none rounded-none border-r border-[var(--border)]"
      style={{ background: "var(--bg-sidebar)" }}
      data-testid="workspace-sidebar"
    >
      <div className="space-y-3 min-h-0 overflow-y-auto mac-scroll">
        <div className="flex items-center justify-between px-1.5 pt-0.5">
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em]" style={{ color: "var(--ash)" }}>
            {tr ? "Çalışma Alanı" : "Workspace"}
          </div>
          {onClose && (
            <button type="button" onClick={onClose} className="btn-ghost !h-6 !w-6 !p-0" aria-label={t("common.close")}>
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <nav aria-label="Primary" className="space-y-1">
          {NAV_ITEMS.map(({ to, key, shortcut, icon: Icon, tone }) => {
            const active = to === "/" ? location.pathname === "/" : location.pathname.startsWith(to);
            const isGuard = to === "/guard";
            return (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                onClick={onClose}
                className={`sidebar-item ${active ? "is-active" : ""}`}
                style={
                  active
                    ? {
                        background: "var(--accent-soft)",
                        color: "var(--ink-strong)",
                        fontWeight: 600,
                      }
                    : undefined
                }
              >
                {active && (
                  <span
                    className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full"
                    style={{ background: "var(--accent)" }}
                    aria-hidden="true"
                  />
                )}
                <span className="flex items-center gap-2.5 min-w-0">
                  <MacSquircleIcon icon={Icon} tone={active ? "blue" : tone} size={22} />
                  <span className="truncate">{t(key)}</span>
                </span>

                <span className="flex items-center gap-1.5 shrink-0">
                  {isGuard && sseConnected && (
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ background: protectedServers > 0 ? "var(--safe-dot)" : "var(--caution)" }}
                      title={
                        protectedServers > 0
                          ? tr
                            ? `Canlı koruma aktif (${protectedServers} sunucu)`
                            : `Live guard active (${protectedServers} servers)`
                          : tr
                            ? "Canlı akış bağlı · henüz sarılı sunucu yok"
                            : "Live stream connected · no wrapped servers yet"
                      }
                    />
                  )}
                  {isGuard && blockedCount > 0 && (
                    <span
                      className="px-1.5 py-0.5 tabular-num text-[10.5px] font-semibold leading-none"
                      style={{
                        borderRadius: "var(--r-full)",
                        background: "var(--critical-bg)",
                        color: "var(--critical)",
                      }}
                    >
                      {blockedCount}
                    </span>
                  )}
                  <kbd className="kbd sidebar-shortcut">{shortcut}</kbd>
                </span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Bottom Utilities: Terminal, THE ONLY Settings Button, and Read-Only Status Footer */}
      <div className="pt-2.5 mt-2 space-y-1 shrink-0" style={{ borderTop: "1px solid var(--border)" }}>
        <button
          type="button"
          onClick={() => {
            setTerminalOpen((v) => !v);
            onClose?.();
          }}
          className={`sidebar-item ${terminalOpen ? "is-active" : ""}`}
          data-testid="sidebar-terminal-btn"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Terminal className="w-4 h-4 shrink-0" style={{ color: terminalOpen ? "var(--accent)" : "var(--muted)" }} />
            <span className="truncate">{tr ? "Konsol" : "Console"}</span>
          </span>
          <kbd className="kbd">Ctrl+J</kbd>
        </button>

        <button
          type="button"
          onClick={() => {
            openSettings(updateAvailable ? "updates" : undefined);
            onClose?.();
          }}
          className="sidebar-item"
          data-testid="sidebar-settings-btn"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <span className="relative inline-flex shrink-0">
              <Settings className="w-4 h-4" style={{ color: "var(--muted)" }} />
              {updateAvailable && (
                <span
                  className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full"
                  style={{ background: "var(--accent)" }}
                  aria-label="Update available"
                />
              )}
            </span>
            <span className="truncate">{t("topbar.settings")}</span>
          </span>
          <kbd className="kbd">Ctrl+,</kbd>
        </button>

        {/* Non-clickable Read-Only Status Footer */}
        <div
          className="px-2.5 pt-2 pb-0.5 flex items-center justify-between gap-2 text-[11px]"
          style={{ color: "var(--muted)", borderTop: "1px solid var(--border)" }}
          aria-label={tr ? "Sistem durumu" : "System status"}
        >
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ background: docker?.available ? "var(--safe-dot)" : "var(--ash)" }}
            />
            <span>Docker</span>
          </span>
          <span className="inline-flex items-center gap-1.5 tabular-num">
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ background: availableAi > 0 ? "var(--safe-dot)" : "var(--ash)" }}
            />
            <span>AI{availableAi > 0 ? ` (${availableAi})` : ""}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
