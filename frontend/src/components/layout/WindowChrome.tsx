import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  Badge,
  Button,
  Divider,
  IconButton,
  StatusDot,
  Text,
  Tooltip,
} from "@astryxdesign/core";
import {
  Bell,
  Copy,
  Menu,
  Minus,
  PanelLeft,
  Settings,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import { NotificationCenter } from "./NotificationCenter";
import { APP_VERSION_TAG } from "../../lib/version";
import {
  isDesktopApp,
  winClose,
  winIsMaximized,
  winMinimize,
  winStartDragging,
  winStartResize,
  winToggleMaximize,
  type ResizeDirection,
} from "../../lib/windowBridge";

const RESIZE_GRIPS: Array<{ dir: ResizeDirection; className: string; cursor: string }> = [
  { dir: "North", className: "top-0 left-2 right-2 h-[5px]", cursor: "ns-resize" },
  { dir: "South", className: "bottom-0 left-2 right-2 h-[5px]", cursor: "ns-resize" },
  { dir: "West", className: "left-0 top-2 bottom-2 w-[5px]", cursor: "ew-resize" },
  { dir: "East", className: "right-0 top-2 bottom-2 w-[5px]", cursor: "ew-resize" },
  { dir: "NorthWest", className: "top-0 left-0 w-2 h-2", cursor: "nwse-resize" },
  { dir: "NorthEast", className: "top-0 right-0 w-2 h-2", cursor: "nesw-resize" },
  { dir: "SouthWest", className: "bottom-0 left-0 w-2 h-2", cursor: "nesw-resize" },
  { dir: "SouthEast", className: "bottom-0 right-0 w-2 h-2", cursor: "nwse-resize" },
];

export function WindowChrome({
  sidebarCollapsed = false,
  onToggleSidebar,
  onOpenMobileNav,
  onOpenDeveloper,
  minimal = false,
}: {
  sidebarCollapsed?: boolean;
  onToggleSidebar?: () => void;
  onOpenMobileNav?: () => void;
  onOpenDeveloper?: () => void;
  minimal?: boolean;
}) {
  const { aiOpen, setAiOpen, docker, openSettings, updateAvailable, resolvedLang, t } = useApp();
  const { unreadNotifications } = useDataCache();
  const location = useLocation();
  const desktop = isDesktopApp();
  const tr = resolvedLang === "tr";
  const [maximized, setMaximized] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [logoPulse, setLogoPulse] = useState(false);
  const logoClicksRef = useRef<number[]>([]);
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!desktop) return;
    void winIsMaximized().then(setMaximized);
  }, [desktop]);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    };
  }, []);

  const pageLabel = location.pathname.startsWith("/guard")
    ? t("nav.guard")
    : location.pathname.startsWith("/skills")
      ? t("nav.skills")
      : location.pathname.startsWith("/benchmark")
        ? t("nav.benchmark")
        : location.pathname.startsWith("/terminal")
          ? t("nav.terminal")
          : t("nav.scanShort");

  const dockerLabel = docker?.available ? "Docker" : tr ? "Docker Yok" : "No Docker";
  const dockerTooltip = docker?.available
    ? `${tr ? "Docker hazır" : "Docker ready"}${docker.version ? ` (${docker.version})` : ""}`
    : tr
      ? "Docker kullanılamıyor · statik analiz etkin"
      : "Docker unavailable · static analysis active";

  const handleMouseDown = (e: React.MouseEvent<HTMLElement>) => {
    if (!desktop || e.button !== 0) return;
    if (
      (e.target as HTMLElement).closest(
        "button, a, input, [role='button'], [data-no-drag='true']",
      )
    ) {
      return;
    }
    if (e.detail === 2) {
      e.preventDefault();
      void winToggleMaximize().then(setMaximized);
    } else if (e.detail === 1) {
      void winStartDragging();
    }
  };

  const handleLogoClick = () => {
    const now = Date.now();
    const recent = logoClicksRef.current.filter((ts) => now - ts < 2500);
    recent.push(now);
    logoClicksRef.current = recent;

    setLogoPulse(true);
    if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => setLogoPulse(false), 160);

    if (recent.length >= 5) {
      logoClicksRef.current = [];
      onOpenDeveloper?.();
    }
  };

  return (
    <>
      {desktop &&
        RESIZE_GRIPS.map((g) => (
          <div
            key={g.dir}
            onPointerDown={() => void winStartResize(g.dir)}
            className={`fixed z-50 ${g.className}`}
            style={{ cursor: g.cursor }}
            aria-hidden="true"
          />
        ))}

      <header
        data-testid="app-titlebar"
        onMouseDown={handleMouseDown}
        className="relative z-30 h-12 px-2.5 sm:px-3.5 flex items-center justify-between gap-2 shrink-0 select-none border-b border-[var(--border)] min-w-0"
        style={{ background: "var(--color-background-surface)" }}
      >
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          {!minimal && onOpenMobileNav && (
            <div className="min-[900px]:hidden shrink-0" data-no-drag="true">
              <IconButton
                variant="ghost"
                size="sm"
                icon={<Menu size={16} />}
                label="Open navigation"
                onClick={onOpenMobileNav}
              />
            </div>
          )}
          {!minimal && onToggleSidebar && (
            <div className="hidden min-[900px]:inline-flex shrink-0" data-no-drag="true">
              <IconButton
                variant="ghost"
                size="sm"
                icon={<PanelLeft size={16} />}
                label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                tooltip={
                  sidebarCollapsed
                    ? tr
                      ? "Menüyü genişlet"
                      : "Expand sidebar"
                    : tr
                      ? "Menüyü daralt"
                      : "Collapse sidebar"
                }
                data-testid="titlebar-sidebar-toggle"
                onClick={onToggleSidebar}
              />
            </div>
          )}

          <div className="flex items-center gap-2 min-w-0 pl-0.5">
            <button
              type="button"
              data-testid="titlebar-logo-btn"
              data-no-drag="true"
              onClick={handleLogoClick}
              className="inline-flex items-center gap-2 border-0 bg-transparent p-0.5 rounded-[var(--r-sm)] cursor-pointer shrink-0"
              style={{
                transform: logoPulse ? "scale(0.95)" : "scale(1)",
                opacity: logoPulse ? 0.78 : 1,
                transition: "transform 120ms var(--ease-out), opacity 120ms var(--ease-out)",
              }}
              aria-label="ToolLens"
            >
              <img
                src="/toollens-logo.png"
                alt="ToolLens"
                width={22}
                height={22}
                className="w-[22px] h-[22px] rounded-[6px] object-contain shrink-0 pointer-events-none"
              />
              <Text size="sm" weight="semibold" color="primary" className="shrink-0">
                ToolLens
              </Text>
            </button>
            <span className="hidden min-[460px]:inline-flex shrink-0">
              <Badge variant="neutral" label={APP_VERSION_TAG} />
            </span>
            {!minimal && (
              <span className="hidden md:inline-flex items-center gap-2 min-w-0">
                <span style={{ color: "var(--color-text-disabled)" }} aria-hidden="true">/</span>
                <Text size="xsm" color="secondary" maxLines={1}>
                  {pageLabel}
                </Text>
              </span>
            )}
          </div>
        </div>

        <div className="flex-1 min-w-[8px] h-full" />

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0" data-no-drag="true">
          {!minimal && (
            <>
              <div className="hidden sm:inline-flex shrink-0">
                <Tooltip content={dockerTooltip} placement="below">
                  <span
                    className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full border text-[12px] font-medium whitespace-nowrap"
                    style={{
                      background: "var(--color-background-card)",
                      borderColor: "var(--border)",
                      color: docker?.available
                        ? "var(--color-text-primary)"
                        : "var(--color-text-secondary)",
                    }}
                    data-testid="titlebar-docker-pill"
                  >
                    <StatusDot
                      variant={docker?.available ? "success" : "neutral"}
                      label={dockerTooltip}
                    />
                    <span>{dockerLabel}</span>
                  </span>
                </Tooltip>
              </div>

              <NotificationCenter
                open={notifOpen}
                onOpenChange={setNotifOpen}
                trigger={
                  <span className="relative inline-flex shrink-0">
                    <IconButton
                      variant="ghost"
                      size="sm"
                      icon={<Bell size={15} />}
                      label={tr ? "Bildirimler" : "Notifications"}
                      tooltip={tr ? "Bildirimler" : "Notifications"}
                      data-testid="titlebar-notifications-btn"
                    />
                    {unreadNotifications > 0 && (
                      <span
                        className="pointer-events-none absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full tabular-num text-[9.5px] font-semibold leading-[15px] text-center"
                        style={{ background: "var(--critical)", color: "var(--accent-fg)" }}
                        data-testid="titlebar-notifications-badge"
                      >
                        {unreadNotifications > 9 ? "9+" : unreadNotifications}
                      </span>
                    )}
                  </span>
                }
              />

              <span className="hidden sm:inline-flex shrink-0">
                <Button
                  variant={aiOpen ? "primary" : "secondary"}
                  size="sm"
                  icon={<Sparkles size={14} />}
                  label={t("topbar.ai")}
                  tooltip={`${t("topbar.ai")} (Ctrl+I)`}
                  data-testid="titlebar-copilot-btn"
                  onClick={() => setAiOpen(!aiOpen)}
                />
              </span>
              <span className="inline-flex sm:hidden shrink-0">
                <IconButton
                  variant={aiOpen ? "primary" : "secondary"}
                  size="sm"
                  icon={<Sparkles size={14} />}
                  label={t("topbar.ai")}
                  onClick={() => setAiOpen(!aiOpen)}
                />
              </span>

              <span className="relative inline-flex shrink-0">
                <IconButton
                  variant="ghost"
                  size="sm"
                  icon={<Settings size={15} />}
                  label={t("topbar.settings")}
                  tooltip={`${t("topbar.settings")} (Ctrl+,)`}
                  data-testid="titlebar-settings-btn"
                  onClick={() => openSettings(updateAvailable ? "updates" : undefined)}
                />
                {updateAvailable && (
                  <span
                    className="pointer-events-none absolute top-1 right-1 w-2 h-2 rounded-full"
                    style={{ background: "var(--accent)" }}
                    aria-hidden="true"
                  />
                )}
              </span>
            </>
          )}

          {desktop && (
            <div className="flex items-center gap-0.5 pl-1 ml-0.5">
              {!minimal && (
                <div className="h-4 mr-1 flex items-center">
                  <Divider orientation="vertical" />
                </div>
              )}
              <IconButton
                variant="ghost"
                size="sm"
                icon={<Minus size={14} />}
                label="Minimize"
                data-testid="win-minimize-btn"
                onClick={() => void winMinimize()}
              />
              <IconButton
                variant="ghost"
                size="sm"
                icon={maximized ? <Copy size={12} /> : <Square size={12} />}
                label={maximized ? "Restore" : "Maximize"}
                data-testid="win-maximize-btn"
                onClick={() => void winToggleMaximize().then(setMaximized)}
              />
              <button
                type="button"
                onClick={() => void winClose()}
                className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--r-sm)] border-0 bg-transparent cursor-pointer text-[var(--muted)] hover:bg-[var(--critical-bg)] hover:text-[var(--critical)] transition-colors duration-100"
                aria-label="Close"
                data-testid="win-close-btn"
              >
                <X size={14} />
              </button>
            </div>
          )}
        </div>
      </header>
    </>
  );
}
