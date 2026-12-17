import { NavLink, useLocation } from "react-router-dom";
import {
  BarChart3,
  LayoutDashboard,
  PanelRight,
  Puzzle,
  Settings,
  Shield,
  Terminal,
  X,
} from "lucide-react";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";

const NAV_ITEMS = [
  { to: "/", key: "nav.scanShort" as const, shortcut: "D", icon: LayoutDashboard },
  { to: "/guard", key: "nav.guard" as const, shortcut: "G", icon: Shield },
  { to: "/skills", key: "nav.skills" as const, shortcut: "S", icon: Puzzle },
  { to: "/benchmark", key: "nav.benchmark" as const, shortcut: "B", icon: BarChart3 },
];

export function Sidebar({ onClose }: { onClose?: () => void }) {
  const { t, docker, openSettings, aiOpen, setAiOpen } = useApp();
  const { sseConnected, aiProviders, terminalOpen, setTerminalOpen } = useDataCache();
  const location = useLocation();
  const availableAi = aiProviders.filter((p) => p.available).length;
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform);
  const mod = isMac ? "⌘" : "Ctrl+";

  return (
    <div className="flex flex-col h-full justify-between px-3 py-4 select-none">
      <div className="space-y-4">
        <div className="flex items-center justify-between px-2">
          <NavLink
            to="/"
            onClick={onClose}
            className="flex items-center gap-2 no-underline"
            style={{ color: "var(--fg)" }}
          >
            <img
              src="/toollens-logo.png"
              alt="ToolLens"
              width={20}
              height={20}
              className="w-5 h-5 object-contain shrink-0"
              style={{ borderRadius: "var(--r-xs)" }}
            />
            <span style={{ fontSize: "var(--text-title)", fontWeight: 600, letterSpacing: "-0.011em" }}>
              ToolLens
            </span>
          </NavLink>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="btn-ghost !h-7 !w-7 !p-0 min-[900px]:hidden"
              aria-label={t("common.close")}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <nav aria-label="Primary" className="space-y-0.5">
          {NAV_ITEMS.map(({ to, key, shortcut, icon: Icon }) => {
            const active = to === "/" ? location.pathname === "/" : location.pathname.startsWith(to);
            return (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                onClick={onClose}
                className={`sidebar-item ${active ? "is-active" : ""}`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t(key)}</span>
                  {to === "/guard" && sseConnected && (
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ background: "var(--safe)" }}
                      title={t("guard.connected")}
                    />
                  )}
                </span>
                <kbd className="kbd sidebar-shortcut">{shortcut}</kbd>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="space-y-0.5 pt-3" style={{ borderTop: "1px solid var(--border)" }}>
        <button
          type="button"
          onClick={() => {
            setAiOpen(!aiOpen);
            onClose?.();
          }}
          className={`sidebar-item ${aiOpen ? "is-active" : ""}`}
          data-testid="copilot-toggle-btn"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <PanelRight className="w-4 h-4 shrink-0" />
            <span className="truncate">{t("topbar.ai")}</span>
          </span>
          <span style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>{mod}I</span>
        </button>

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
            <Terminal className="w-4 h-4 shrink-0" />
            <span className="truncate">{t("nav.terminal")}</span>
          </span>
          <span style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>{mod}J</span>
        </button>

        <button
          type="button"
          onClick={() => {
            openSettings();
            onClose?.();
          }}
          className="sidebar-item"
          data-testid="sidebar-settings-btn"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Settings className="w-4 h-4 shrink-0" />
            <span className="truncate">{t("topbar.settings")}</span>
          </span>
          <span style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>{mod},</span>
        </button>

        <button
          type="button"
          onClick={() => {
            openSettings("environment");
            onClose?.();
          }}
          className="w-full flex items-center justify-between px-2.5 pt-2.5 mt-1 border-0 bg-transparent cursor-pointer text-left"
          style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}
          data-testid="sidebar-env-status"
        >
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ background: docker?.available ? "var(--safe)" : "var(--muted)" }}
            />
            Docker
          </span>
          <span className="inline-flex items-center gap-1.5 tabular-num">
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ background: availableAi > 0 ? "var(--safe)" : "var(--muted)" }}
            />
            AI {availableAi > 0 ? availableAi : "—"}
          </span>
        </button>
      </div>
    </div>
  );
}
