import { NavLink, useLocation } from "react-router-dom";
import {
  BarChart3,
  LayoutDashboard,
  Puzzle,
  Settings,
  Shield,
  Terminal,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import { MacSquircleIcon, type SquircleTone } from "../ui/Primitives";
import { AgentThinkingOrb } from "../libraries/AgentThinkingOrb";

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
  const { t, docker, openSettings, aiOpen, setAiOpen } = useApp();
  const { sseConnected, aiProviders, terminalOpen, setTerminalOpen } = useDataCache();
  const location = useLocation();
  const availableAi = aiProviders.filter((p) => p.available).length;
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform);
  const mod = isMac ? "⌘" : "Ctrl+";

  return (
    <div className="sidebar-shell flex flex-col h-full justify-between p-[10px] select-none">
      <div className="space-y-3">
        {onClose && (
          <div className="flex items-center justify-between px-2 pt-1">
            <div className="flex items-center gap-2">
              <img src="/toollens-logo.png" alt="ToolLens" className="w-5 h-5 rounded-[5px] object-contain" />
              <span style={{ fontSize: "var(--text-title)", fontWeight: 600, color: "var(--fg)" }}>
                ToolLens
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="btn-ghost !h-7 !w-7 !p-0"
              aria-label={t("common.close")}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <nav aria-label="Primary" className="space-y-0.5">
          {NAV_ITEMS.map(({ to, key, shortcut, icon: Icon, tone }) => {
            const active = to === "/" ? location.pathname === "/" : location.pathname.startsWith(to);
            return (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                onClick={onClose}
                className={`sidebar-item ${active ? "is-active" : ""}`}
                style={{ borderRadius: 10 }}
              >
                {active && (
                  <motion.span
                    layoutId="mac-nav-active"
                    transition={{ type: "spring", stiffness: 500, damping: 38 }}
                    className="absolute inset-0"
                    style={{
                      borderRadius: 10,
                      background: "var(--surface)",
                      border: "1px solid var(--border)",
                      boxShadow: "0 2px 8px -2px rgba(0,0,0,0.08)",
                    }}
                  />
                )}
                <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                  <MacSquircleIcon icon={Icon} tone={tone} size={22} />
                  <span className="truncate">{t(key)}</span>
                  {to === "/guard" && sseConnected && (
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ background: "var(--safe)" }}
                      title={t("guard.connected")}
                    />
                  )}
                </span>
                <kbd className="kbd sidebar-shortcut relative z-10">{shortcut}</kbd>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="space-y-0.5 pt-2.5" style={{ borderTop: "1px solid var(--border)" }}>
        <button
          type="button"
          onClick={() => {
            setAiOpen(!aiOpen);
            onClose?.();
          }}
          className={`sidebar-item ${aiOpen ? "is-active" : ""}`}
          style={{ borderRadius: 10, background: aiOpen ? "var(--subtle)" : undefined }}
          data-testid="copilot-toggle-btn"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <AgentThinkingOrb mode={aiOpen ? "thinking" : "idle"} size={20} />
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
          style={{ borderRadius: 10, background: terminalOpen ? "var(--subtle)" : undefined }}
          data-testid="sidebar-terminal-btn"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <MacSquircleIcon icon={Terminal} tone="slate" size={20} />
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
          style={{ borderRadius: 10 }}
          data-testid="sidebar-settings-btn"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <MacSquircleIcon icon={Settings} tone="slate" size={20} />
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
          className="w-full flex items-center justify-between px-2.5 pt-2 mt-1 border-0 bg-transparent cursor-pointer text-left"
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
