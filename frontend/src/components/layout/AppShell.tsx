import React, { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  BarChart3,
  Bot,
  Laptop,
  Menu,
  Moon,
  Puzzle,
  Radar,
  Settings,
  Shield,
  Sun,
  Terminal,
  X,
} from "lucide-react";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { ThemeOption } from "../../lib/types";
import { FlagIcon, SUPPORTED_LANGUAGES } from "../ui/FlagIcons";

const ROUTE_TITLES: Array<{ path: string; key: "nav.scan" | "nav.guard" | "nav.skills" | "nav.benchmark" }> = [
  { path: "/guard", key: "nav.guard" },
  { path: "/skills", key: "nav.skills" },
  { path: "/benchmark", key: "nav.benchmark" },
  { path: "/", key: "nav.scan" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    settings,
    resolvedLang,
    t,
    updateSettings,
    docker,
    refreshDocker,
    setSettingsOpen,
    aiOpen,
    setAiOpen,
  } = useApp();
  const {
    guardEvents,
    guardStatus,
    sseConnected,
    skillsData,
    aiProviders,
    terminalOpen,
    setTerminalOpen,
  } = useDataCache();

  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);

  const activeTitleKey =
    ROUTE_TITLES.find((r) =>
      r.path === "/" ? location.pathname === "/" : location.pathname.startsWith(r.path),
    )?.key ?? "nav.scan";

  const blockedCount =
    guardStatus?.blocked_count ??
    guardEvents.filter((e) => e.action === "block" || e.action === "blocked").length;
  const skillsCount = skillsData?.counts.total ?? 0;
  const availableAi = aiProviders.filter((p) => p.available).length;

  const cycleTheme = () => {
    const order: ThemeOption[] = ["light", "dark", "system"];
    const next = order[(order.indexOf(settings.theme) + 1) % order.length];
    void updateSettings({ theme: next });
  };

  const ThemeIcon =
    settings.theme === "light" ? Sun : settings.theme === "dark" ? Moon : Laptop;

  const renderSidebarContent = (onNav?: () => void) => (
    <div className="flex flex-col h-full justify-between gap-4 p-3 select-none">
      <div className="space-y-4">
        {/* Brand Header */}
        <div className="flex items-center justify-between px-1.5 pt-0.5">
          <NavLink
            to="/"
            onClick={onNav}
            className="flex items-center gap-2.5 no-underline min-w-0"
            style={{ color: "var(--ink-strong)" }}
          >
            <div
              className="w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0"
              style={{
                background: "var(--fill-primary)",
                boxShadow: "inset 0 0 0 1px var(--hairline)",
              }}
            >
              <img src="/toollens-logo.png" alt="ToolLens" className="w-[18px] h-[18px] object-contain" />
            </div>
            <div className="min-w-0">
              <div className="text-[14px] leading-tight truncate" style={{ fontWeight: 600 }}>
                ToolLens
              </div>
              <div className="text-[10.5px] mono-num leading-tight" style={{ color: "var(--ink-muted)" }}>
                v1.1
              </div>
            </div>
          </NavLink>
          {onNav && (
            <button
              type="button"
              onClick={onNav}
              className="btn-secondary !h-7 !w-7 !p-0 min-[900px]:hidden"
              aria-label={t("common.close")}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Section: Security */}
        <div>
          <div
            className="px-2.5 pb-1.5 text-[11px] uppercase tracking-wider"
            style={{ color: "var(--ink-muted)", fontWeight: 600 }}
          >
            {t("sidebar.security")}
          </div>
          <nav aria-label="Primary" className="space-y-0.5">
            <NavLink
              to="/"
              end
              onClick={onNav}
              className={({ isActive }) => `sidebar-item ${isActive ? "is-active" : ""}`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Radar className="w-4 h-4 shrink-0" />
                <span className="truncate">{t("nav.scan")}</span>
              </span>
            </NavLink>

            <NavLink
              to="/guard"
              onClick={onNav}
              className={({ isActive }) => `sidebar-item ${isActive ? "is-active" : ""}`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Shield className="w-4 h-4 shrink-0" />
                <span className="truncate">{t("nav.guard")}</span>
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${sseConnected ? "status-dot-live" : ""}`}
                  style={{ background: sseConnected ? "var(--system-green)" : "var(--ink-quiet)" }}
                />
                {blockedCount > 0 && (
                  <span
                    className="mono-num text-[10.5px] px-1.5 py-0.5 rounded-full"
                    style={{ background: "var(--critical-bg)", color: "var(--critical)", fontWeight: 600 }}
                  >
                    {blockedCount}
                  </span>
                )}
              </span>
            </NavLink>

            <NavLink
              to="/skills"
              onClick={onNav}
              className={({ isActive }) => `sidebar-item ${isActive ? "is-active" : ""}`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Puzzle className="w-4 h-4 shrink-0" />
                <span className="truncate">{t("nav.skills")}</span>
              </span>
              {skillsCount > 0 && (
                <span
                  className="mono-num text-[10.5px] px-1.5 py-0.5 rounded-full shrink-0"
                  style={{ background: "var(--fill-primary)", color: "var(--ink-muted)" }}
                >
                  {skillsCount}
                </span>
              )}
            </NavLink>

            <NavLink
              to="/benchmark"
              onClick={onNav}
              className={({ isActive }) => `sidebar-item ${isActive ? "is-active" : ""}`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <BarChart3 className="w-4 h-4 shrink-0" />
                <span className="truncate">{t("nav.benchmark")}</span>
              </span>
            </NavLink>
          </nav>
        </div>

        {/* Section: Tools */}
        <div>
          <div
            className="px-2.5 pb-1.5 text-[11px] uppercase tracking-wider"
            style={{ color: "var(--ink-muted)", fontWeight: 600 }}
          >
            {t("sidebar.tools")}
          </div>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setAiOpen(!aiOpen);
                onNav?.();
              }}
              className={`sidebar-item ${aiOpen ? "is-active" : ""}`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Bot className="w-4 h-4 shrink-0" />
                <span className="truncate">{t("topbar.ai")}</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTerminalOpen((v) => !v);
                onNav?.();
              }}
              className={`sidebar-item ${terminalOpen ? "is-active" : ""}`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Terminal className="w-4 h-4 shrink-0" />
                <span className="truncate">{t("nav.terminal")}</span>
              </span>
              <span className="mono-num text-[10px]" style={{ color: "var(--ink-quiet)" }}>
                ^J
              </span>
            </button>
          </div>
        </div>

        {/* Section: System */}
        <div>
          <div
            className="px-2.5 pb-1.5 text-[11px] uppercase tracking-wider"
            style={{ color: "var(--ink-muted)", fontWeight: 600 }}
          >
            {t("sidebar.system")}
          </div>
          <button
            type="button"
            onClick={() => {
              setSettingsOpen(true);
              onNav?.();
            }}
            className="sidebar-item"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Settings className="w-4 h-4 shrink-0" />
              <span className="truncate">{t("topbar.settings")}</span>
            </span>
          </button>
        </div>
      </div>

      <div className="pt-2.5 space-y-1.5" style={{ borderTop: "1px solid var(--hairline)" }}>
        <button
          type="button"
          onClick={() => void refreshDocker(true)}
          className="w-full flex items-center justify-between px-2 py-1.5 rounded-[8px] border-0 bg-transparent cursor-pointer text-[11.5px]"
          style={{ color: "var(--ink-secondary)" }}
        >
          <span className="flex items-center gap-2 truncate">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${docker?.available ? "status-dot-live" : ""}`}
              style={{ background: docker?.available ? "var(--system-green)" : "var(--ink-quiet)" }}
            />
            <span className="truncate">{docker?.available ? t("topbar.dockerReady") : t("topbar.dockerOff")}</span>
          </span>
          <img src="/providers/docker.svg" alt="" className="w-3.5 h-3.5 opacity-80 shrink-0" />
        </button>
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="w-full flex items-center justify-between px-2 py-1 rounded-[8px] border-0 bg-transparent cursor-pointer text-[11.5px]"
          style={{ color: "var(--ink-muted)" }}
        >
          <span className="flex items-center gap-2 truncate">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: availableAi > 0 ? "var(--system-blue)" : "var(--ink-quiet)" }} />
            <span className="truncate">AI: {availableAi > 0 ? `${availableAi} active` : "Setup"}</span>
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full max-w-full flex overflow-x-hidden" style={{ background: "var(--bg-canvas)" }}>
      {/* Desktop Floating Liquid Glass Sidebar (232px) */}
      <aside
        className="hidden min-[900px]:block shrink-0 p-3 pr-0"
        style={{ width: 244 }}
        aria-label="Sidebar"
      >
        <div
          className="glass-sidebar sticky top-3 overflow-y-auto"
          style={{ height: "calc(100vh - 24px)" }}
        >
          {renderSidebarContent()}
        </div>
      </aside>

      {/* Mobile / Narrow Slide-Over Sidebar Drawer (<900px) */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 min-[900px]:hidden flex"
          style={{ background: "var(--backdrop)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <aside className="glass-sidebar m-2.5 w-[248px] max-w-[82vw] h-[calc(100vh-20px)] overflow-y-auto modal-enter">
            {renderSidebarContent(() => setDrawerOpen(false))}
          </aside>
        </div>
      )}

      {/* Right Column: Unified macOS Top Toolbar (52px) + Crisp Content Canvas */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <header className="glass-toolbar sticky top-0 z-20 h-[52px] px-3 sm:px-6 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="btn-secondary !h-8 !w-8 !p-0 min-[900px]:hidden shrink-0"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-[15px] m-0 truncate" style={{ fontWeight: 600 }}>
              {t(activeTitleKey)}
            </h1>
          </div>

          {/* Right Toolbar Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Compact SVG Flag Language Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setLangMenuOpen((v) => !v)}
                className="btn-secondary !h-8 !px-2.5 !text-xs"
                aria-label="Switch language"
                data-testid="lang-switcher-btn"
              >
                <FlagIcon code={settings.lang === "system" ? resolvedLang : settings.lang} size={15} />
                <span className="mono-num hidden sm:inline">{resolvedLang.toUpperCase()}</span>
              </button>
              {langMenuOpen && (
                <div
                  className="glass-modal absolute right-0 mt-1.5 p-1.5 min-w-[144px] z-40 space-y-0.5 modal-enter"
                  role="menu"
                >
                  {SUPPORTED_LANGUAGES.map((entry) => {
                    const active = settings.lang === entry.code;
                    return (
                      <button
                        key={entry.code}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          void updateSettings({ lang: entry.code });
                          setLangMenuOpen(false);
                        }}
                        className={`sidebar-item !py-1.5 !text-xs ${active ? "is-active" : ""}`}
                      >
                        <span className="flex items-center gap-2">
                          <FlagIcon code={entry.code} size={15} />
                          <span>{resolvedLang === "tr" ? entry.labelTr : entry.labelEn}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Quick Theme Toggle */}
            <button
              type="button"
              onClick={cycleTheme}
              className="btn-secondary !h-8 !w-8 !p-0"
              title={`${t("theme.light")} / ${t("theme.dark")} / ${t("theme.system")}`}
              aria-label="Switch theme"
            >
              <ThemeIcon className="w-4 h-4" />
            </button>

            {/* Terminal Toggle */}
            <button
              type="button"
              onClick={() => setTerminalOpen((v) => !v)}
              className="btn-secondary !h-8 !w-8 !p-0"
              style={
                terminalOpen
                  ? { background: "var(--accent-soft)", color: "var(--accent-ink)" }
                  : undefined
              }
              title={`${t("nav.terminal")} (Ctrl+J)`}
              aria-label={t("nav.terminal")}
              data-testid="toolbar-terminal-btn"
            >
              <Terminal className="w-4 h-4" />
            </button>

            {/* AI Inspector Button */}
            <button
              type="button"
              onClick={() => setAiOpen(!aiOpen)}
              className="btn-secondary !h-8 !px-2.5 !text-xs"
              style={
                aiOpen
                  ? {
                      background: "var(--accent-soft)",
                      color: "var(--accent-ink)",
                      boxShadow: "inset 0 0 0 1px var(--system-blue)",
                    }
                  : undefined
              }
              aria-label={t("topbar.ai")}
            >
              <Bot className="w-4 h-4" />
              <span className="hidden sm:inline">{t("topbar.ai")}</span>
            </button>
          </div>
        </header>

        {/* Crisp Main Canvas */}
        <main
          className="flex-1 w-full max-w-[1220px] mx-auto px-3 sm:px-6 py-5 min-w-0"
          style={{ paddingBottom: terminalOpen ? 300 : 28 }}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
