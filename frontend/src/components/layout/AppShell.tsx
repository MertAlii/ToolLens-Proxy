import React, { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  LayoutDashboard,
  Menu,
  PanelRight,
  Puzzle,
  Settings,
  Shield,
  Terminal,
  X,
} from "lucide-react";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import { AiAssistantDrawer } from "./AiAssistantDrawer";

const NAV_ITEMS = [
  { to: "/", key: "nav.scanShort" as const, shortcut: "D", icon: LayoutDashboard },
  { to: "/guard", key: "nav.guard" as const, shortcut: "G", icon: Shield },
  { to: "/skills", key: "nav.skills" as const, shortcut: "S", icon: Puzzle },
  { to: "/benchmark", key: "nav.benchmark" as const, shortcut: "B", icon: BarChart3 },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t, docker, setSettingsOpen, aiOpen, setAiOpen, resolvedLang } = useApp();
  const {
    guardClients,
    guardStatus,
    sseConnected,
    aiProviders,
    terminalOpen,
    setTerminalOpen,
  } = useDataCache();

  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const protectedServers = guardClients.reduce((acc, c) => acc + (c.wrapped_count ?? 0), 0);
  const policyLabel = (guardStatus?.policy || "enforce").toUpperCase();
  const availableAi = aiProviders.filter((p) => p.available).length;

  // Global keyboard shortcuts (Seline-style: d, g, s, b, ',', Ctrl+I)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const inInput =
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        Boolean(target?.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "i") {
        e.preventDefault();
        setAiOpen(!aiOpen);
        return;
      }
      if (inInput || e.ctrlKey || e.metaKey || e.altKey) return;

      const k = e.key.toLowerCase();
      if (k === "d") navigate("/");
      else if (k === "g") navigate("/guard");
      else if (k === "s") navigate("/skills");
      else if (k === "b") navigate("/benchmark");
      else if (k === ",") {
        e.preventDefault();
        setSettingsOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate, setSettingsOpen, aiOpen, setAiOpen]);

  const renderSidebar = (onClose?: () => void) => (
    <div className="flex flex-col h-full justify-between px-3 py-3.5 select-none">
      <div className="space-y-4">
        {/* Brand */}
        <div className="flex items-center justify-between px-1.5">
          <NavLink
            to="/"
            onClick={onClose}
            className="flex items-center gap-2.5 no-underline"
            style={{ color: "var(--ink-strong)" }}
          >
            <span
              className="inline-flex items-center justify-center rounded-[8px] shrink-0"
              style={{
                width: 28,
                height: 28,
                padding: 3,
                background: "#ffffff",
                boxShadow: "0 1px 3px rgba(0,0,0,0.16), 0 0 0 1px rgba(0,0,0,0.08)",
              }}
            >
              <img src="/toollens-logo.png" alt="ToolLens" className="w-full h-full object-contain" />
            </span>
            <span className="text-[14.5px] tracking-tight" style={{ fontWeight: 600 }}>
              ToolLens
            </span>
          </NavLink>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary !h-7 !w-7 !p-0 min-[900px]:hidden"
              aria-label={t("common.close")}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Workspace Guard Pill (Seline workspace selector style) */}
        <button
          type="button"
          onClick={() => {
            navigate("/guard");
            onClose?.();
          }}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[9px] text-left cursor-pointer"
          style={{
            background: "var(--bg-panel)",
            border: "1px solid var(--border)",
            color: "var(--ink-strong)",
          }}
        >
          <span className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${sseConnected ? "status-dot-live" : ""}`}
              style={{ background: sseConnected ? "var(--system-green)" : "var(--ink-muted)" }}
            />
            <span className="text-[12.5px] truncate" style={{ fontWeight: 500 }}>
              {policyLabel}
            </span>
          </span>
          <span className="mono-num text-[11px] shrink-0" style={{ color: "var(--ink-secondary)" }}>
            {protectedServers} {t("scan.protected")}
          </span>
        </button>

        {/* Primary Nav (clean icons + labels, shortcuts active quietly in background) */}
        <nav aria-label="Primary" className="space-y-0.5">
          {NAV_ITEMS.map(({ to, key, icon: Icon }) => {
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
                  <span className="truncate">
                    {to === "/" ? (resolvedLang === "tr" ? "Genel Bakış" : "Dashboard") : t(key)}
                  </span>
                </span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Clean Bottom Footer */}
      <div className="space-y-0.5 pt-3" style={{ borderTop: "1px solid var(--border)" }}>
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
            <span className="truncate">Terminal</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSettingsOpen(true);
            onClose?.();
          }}
          className="sidebar-item"
          data-testid="sidebar-settings-btn"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Settings className="w-4 h-4 shrink-0" />
            <span className="truncate">{t("topbar.settings")}</span>
          </span>
        </button>

        {/* Quiet Status Line */}
        <div className="flex items-center justify-between px-2.5 pt-2 text-[11px]" style={{ color: "var(--ink-muted)" }}>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ background: docker?.available ? "var(--system-green)" : "var(--ink-muted)" }}
            />
            Docker
          </span>
          <span className="inline-flex items-center gap-1.5 mono-num">
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ background: availableAi > 0 ? "var(--accent)" : "var(--ink-muted)" }}
            />
            AI {availableAi > 0 ? `(${availableAi})` : "—"}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen w-full max-w-full flex overflow-x-hidden"
      style={{ background: "var(--bg-canvas)" }}
    >
      {/* Pane 1: Clean Left Sidebar (216px desktop) */}
      <aside
        className="sidebar-shell hidden min-[900px]:block shrink-0 sticky top-0 h-screen overflow-y-auto"
        style={{ width: 216 }}
        aria-label="Sidebar"
      >
        {renderSidebar()}
      </aside>

      {/* Mobile Slide-Over Sidebar (<900px) */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 min-[900px]:hidden flex"
          style={{ background: "var(--backdrop)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <aside className="sidebar-shell w-[232px] max-w-[82vw] h-full overflow-y-auto modal-enter">
            {renderSidebar(() => setDrawerOpen(false))}
          </aside>
        </div>
      )}

      {/* Pane 2: Center Canvas (NO bloated top bar, NO top theme/lang toggles!) */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Ultra-minimal action strip: mobile menu (<900px) + subtle Copilot toggle */}
        <div className="w-full max-w-[1160px] mx-auto px-4 sm:px-7 pt-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="btn-secondary !h-8 !w-8 !p-0 min-[900px]:hidden"
            aria-label="Open navigation"
          >
            <Menu className="w-4 h-4" />
          </button>
          <div className="flex-1 min-[900px]:block" />
          <button
            type="button"
            onClick={() => setAiOpen(!aiOpen)}
            className="btn-secondary !h-8 !px-2.5 !text-xs"
            style={
              aiOpen
                ? { background: "var(--accent-soft)", borderColor: "var(--accent)", color: "var(--accent-ink)" }
                : undefined
            }
            data-testid="copilot-toggle-btn"
            aria-label="Toggle Copilot"
          >
            <PanelRight className="w-3.5 h-3.5" />
            <span>Copilot</span>
          </button>
        </div>

        <main
          className="flex-1 w-full max-w-[1160px] mx-auto px-4 sm:px-7 pt-3 min-w-0"
          style={{ paddingBottom: terminalOpen ? 290 : 36 }}
        >
          {children}
        </main>
      </div>

      {/* Pane 3: Docked Intercom Fin Copilot Right Pane (desktop flex sibling, mobile slide-over) */}
      <AiAssistantDrawer />
    </div>
  );
}
