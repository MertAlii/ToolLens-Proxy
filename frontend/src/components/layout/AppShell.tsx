import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  BarChart3,
  Bot,
  Laptop,
  Moon,
  Puzzle,
  Radar,
  Settings,
  Shield,
  Sun,
} from "lucide-react";
import { useApp } from "../../lib/theme";
import type { ThemeOption } from "../../lib/types";

const NAV_ITEMS = [
  { to: "/", key: "nav.scan" as const, icon: Radar },
  { to: "/guard", key: "nav.guard" as const, icon: Shield },
  { to: "/skills", key: "nav.skills" as const, icon: Puzzle },
  { to: "/benchmark", key: "nav.benchmark" as const, icon: BarChart3 },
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
  const location = useLocation();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const [indicator, setIndicator] = useState({ left: 0, width: 0, ready: false });

  const activeIndex = Math.max(
    0,
    NAV_ITEMS.findIndex((item) =>
      item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to),
    ),
  );

  const measureIndicator = () => {
    const track = trackRef.current;
    const activeEl = tabRefs.current[activeIndex];
    if (!track || !activeEl) return;
    const tRect = track.getBoundingClientRect();
    const aRect = activeEl.getBoundingClientRect();
    setIndicator({
      left: aRect.left - tRect.left,
      width: aRect.width,
      ready: aRect.width > 0,
    });
  };

  useLayoutEffect(() => {
    measureIndicator();
  }, [activeIndex, resolvedLang]);

  useEffect(() => {
    window.addEventListener("resize", measureIndicator);
    return () => window.removeEventListener("resize", measureIndicator);
  }, [activeIndex]);

  const cycleTheme = () => {
    const order: ThemeOption[] = ["light", "dark", "system"];
    const next = order[(order.indexOf(settings.theme) + 1) % order.length];
    void updateSettings({ theme: next });
  };

  const toggleLang = () => {
    const next = resolvedLang === "tr" ? "en" : "tr";
    void updateSettings({ lang: next });
  };

  const ThemeIcon =
    settings.theme === "light" ? Sun : settings.theme === "dark" ? Moon : Laptop;

  return (
    <div className="min-h-screen flex flex-col w-full max-w-full overflow-x-hidden">
      {/* Top Frosted Glass Bar */}
      <header className="glass-bar sticky top-0 z-30 w-full">
        <div className="max-w-[1320px] mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
          {/* Brand */}
          <NavLink
            to="/"
            className="flex items-center gap-2.5 shrink-0 no-underline"
            style={{ color: "var(--ink-strong)" }}
          >
            <div
              className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0"
              style={{
                background: "var(--chip-bg)",
                boxShadow: "inset 0 0 0 1px var(--glass-border)",
              }}
            >
              <img src="/toollens-logo.png" alt="ToolLens" className="w-5 h-5 object-contain" />
            </div>
            <span className="text-[15px] tracking-tight" style={{ fontWeight: 600 }}>
              ToolLens
            </span>
          </NavLink>

          {/* Desktop 4-Tab Sliding Pill */}
          <nav
            ref={trackRef}
            aria-label="Primary"
            className="tabs-track hidden md:inline-flex"
          >
            {indicator.ready && (
              <span
                className="tabs-indicator"
                style={{
                  transform: `translateX(${indicator.left}px)`,
                  width: indicator.width,
                }}
                aria-hidden="true"
              />
            )}
            {NAV_ITEMS.map((item, idx) => {
              const Icon = item.icon;
              const isActive = idx === activeIndex;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  className="relative z-10 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] no-underline whitespace-nowrap"
                  style={{
                    color: isActive ? "var(--ink-strong)" : "var(--ink-muted)",
                    fontWeight: isActive ? 600 : 500,
                    transition: "color 180ms var(--ease-enter)",
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t(item.key)}</span>
                </NavLink>
              );
            })}
          </nav>

          {/* Right Tools */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Live Docker Dot Pill */}
            <button
              type="button"
              onClick={() => void refreshDocker(true)}
              title={docker?.available ? t("topbar.dockerReady") : t("topbar.dockerOff")}
              className="glass-pill cursor-pointer border-0 hidden sm:inline-flex"
              style={{
                background: "var(--chip-bg)",
                color: "var(--ink-secondary)",
                boxShadow: "inset 0 0 0 1px var(--glass-border)",
                height: 34,
                padding: "0 11px",
              }}
            >
              <span
                className={`w-2 h-2 rounded-full ${docker?.available ? "status-dot-live" : ""}`}
                style={{
                  background: docker?.available ? "var(--safe)" : "var(--ink-quiet)",
                }}
              />
              <span className="text-xs hidden lg:inline">
                {docker?.available ? t("topbar.dockerReady") : t("topbar.dockerOff")}
              </span>
            </button>

            {/* TR / EN Toggle */}
            <button
              type="button"
              onClick={toggleLang}
              className="btn-secondary !h-[34px] !px-2.5 !text-xs mono-num"
              aria-label="Toggle language"
            >
              {resolvedLang.toUpperCase()}
            </button>

            {/* Theme Toggle (White / AMOLED / System) */}
            <button
              type="button"
              onClick={cycleTheme}
              className="btn-secondary !h-[34px] !w-[34px] !p-0"
              title={`${t("theme.light")} / ${t("theme.dark")} / ${t("theme.system")}`}
              aria-label="Switch theme"
            >
              <ThemeIcon className="w-4 h-4" />
            </button>

            {/* AI Assistant Button */}
            <button
              type="button"
              onClick={() => setAiOpen(!aiOpen)}
              className="btn-secondary !h-[34px] !px-2.5 sm:!px-3 !text-xs"
              style={
                aiOpen
                  ? {
                      background: "var(--accent-soft)",
                      color: "var(--accent-ink)",
                      boxShadow: "inset 0 0 0 1px var(--accent)",
                    }
                  : undefined
              }
              aria-label={t("topbar.ai")}
            >
              <Bot className="w-4 h-4" />
              <span className="hidden sm:inline">{t("topbar.ai")}</span>
            </button>

            {/* Settings Gear */}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="btn-secondary !h-[34px] !w-[34px] !p-0"
              aria-label={t("topbar.settings")}
              title={t("topbar.settings")}
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile Compact 4-Tab Bar (zero horizontal overflow at 390px) */}
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden px-3 pb-2.5 grid grid-cols-4 gap-1"
        >
          {NAV_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            const isActive = idx === activeIndex;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-[12px] text-[11px] no-underline text-center truncate"
                style={{
                  background: isActive ? "var(--accent-soft)" : "transparent",
                  color: isActive ? "var(--accent-ink)" : "var(--ink-muted)",
                  fontWeight: isActive ? 600 : 500,
                }}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate w-full">{t(item.key)}</span>
              </NavLink>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1320px] mx-auto px-3 sm:px-6 py-5 sm:py-7 min-w-0">
        {children}
      </main>
    </div>
  );
}
