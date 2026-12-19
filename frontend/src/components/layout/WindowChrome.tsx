import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Bell, Copy, Menu, Minus, PanelLeft, Sparkles, Square, X } from "lucide-react";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import { NotificationCenter } from "./NotificationCenter";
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
  onToggleSidebar,
  onOpenMobileNav,
  minimal = false,
}: {
  onToggleSidebar?: () => void;
  onOpenMobileNav?: () => void;
  minimal?: boolean;
}) {
  const { aiOpen, setAiOpen, t } = useApp();
  const { unreadNotifications } = useDataCache();
  const location = useLocation();
  const desktop = isDesktopApp();
  const [maximized, setMaximized] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!desktop) return;
    void winIsMaximized().then(setMaximized);
  }, [desktop]);

  const pageLabel = location.pathname.startsWith("/guard")
    ? t("nav.guard")
    : location.pathname.startsWith("/skills")
      ? t("nav.skills")
      : location.pathname.startsWith("/benchmark")
        ? t("nav.benchmark")
        : t("nav.scanShort");

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!desktop || e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button, a, input, [role='button'], [data-tauri-drag-region='false']")) {
      return;
    }
    void winStartDragging();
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
        data-tauri-drag-region
        onMouseDown={handleMouseDown}
        onDoubleClick={(e) => {
          if (!desktop) return;
          if ((e.target as HTMLElement).closest("button, a, input, [role='button']")) return;
          void winToggleMaximize().then(setMaximized);
        }}
        className="relative z-30 h-[46px] px-3 flex items-center justify-between gap-3 shrink-0 select-none border-b border-[var(--border)]"
        style={{ background: "var(--bg-sidebar)" }}
      >
        <div className="flex items-center gap-2 min-w-0" data-tauri-drag-region>
          {!minimal && onOpenMobileNav && (
            <button
              type="button"
              data-tauri-drag-region="false"
              onClick={onOpenMobileNav}
              className="btn-ghost !h-7 !w-7 !p-0 min-[900px]:hidden"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
          )}
          {!minimal && onToggleSidebar && (
            <button
              type="button"
              data-tauri-drag-region="false"
              onClick={onToggleSidebar}
              className="btn-ghost !h-7 !w-7 !p-0 hidden min-[900px]:inline-flex"
              aria-label="Toggle sidebar"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
          )}

          <div className="flex items-center gap-2 min-w-0 pl-0.5" data-tauri-drag-region>
            <img
              src="/toollens-logo.png"
              alt="ToolLens"
              width={22}
              height={22}
              className="w-[22px] h-[22px] rounded-[6px] object-contain shrink-0 pointer-events-none"
            />
            <span style={{ fontSize: "var(--text-body)", fontWeight: 600, color: "var(--ink-strong)" }}>
              ToolLens
            </span>
            <span
              className="px-1.5 py-0.5"
              style={{
                borderRadius: "var(--r-xs)",
                background: "var(--accent-soft)",
                border: "1px solid var(--accent-border)",
                fontFamily: "var(--font-mono)",
                fontSize: "10.5px",
                fontWeight: 600,
                color: "var(--accent-ink)",
              }}
            >
              v3.2.0
            </span>
            {!minimal && (
              <span className="hidden sm:inline" style={{ color: "var(--muted)", fontSize: "var(--text-meta)" }}>
                / {pageLabel}
              </span>
            )}
          </div>
        </div>

        <div className="flex-1 h-full" data-tauri-drag-region />

        <div className="flex items-center gap-1.5 shrink-0" data-tauri-drag-region="false">
          {!minimal && (
            <>
              <button
                ref={notifBtnRef}
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="btn-ghost !h-7 !w-7 !p-0 relative"
                aria-label="Notifications"
                data-testid="titlebar-notifications-btn"
              >
                <Bell className="w-3.5 h-3.5" />
                {unreadNotifications > 0 && (
                  <span
                    className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 rounded-full tabular-num text-[9.5px] font-semibold leading-[14px] text-center"
                    style={{ background: "var(--critical)", color: "#ffffff" }}
                    data-testid="titlebar-notifications-badge"
                  >
                    {unreadNotifications > 9 ? "9+" : unreadNotifications}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setAiOpen(!aiOpen)}
                className="h-7 px-3 inline-flex items-center gap-1.5 cursor-pointer border"
                style={{
                  borderRadius: "var(--r-full)",
                  background: aiOpen ? "var(--violet-soft)" : "var(--surface)",
                  borderColor: aiOpen ? "var(--violet-border)" : "var(--border)",
                  color: aiOpen ? "var(--violet)" : "var(--fg)",
                  fontSize: "var(--text-meta)",
                  fontWeight: 500,
                }}
                data-testid="titlebar-copilot-btn"
              >
                <Sparkles className="w-3.5 h-3.5" style={{ color: aiOpen ? "var(--violet)" : "var(--muted)" }} />
                <span>{t("topbar.ai")}</span>
              </button>
            </>
          )}

          {desktop && (
            <div className="flex items-center gap-0.5 pl-1 ml-1" style={{ borderLeft: minimal ? "0" : "1px solid var(--border)" }}>
              <button
                type="button"
                onClick={() => void winMinimize()}
                className="btn-ghost !h-7 !w-8 !p-0"
                aria-label="Minimize"
                data-testid="win-minimize-btn"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void winToggleMaximize().then(setMaximized)}
                className="btn-ghost !h-7 !w-8 !p-0"
                aria-label={maximized ? "Restore" : "Maximize"}
                data-testid="win-maximize-btn"
              >
                {maximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={() => void winClose()}
                className="btn-ghost !h-7 !w-8 !p-0 hover:!bg-[var(--critical-bg)] hover:!text-[var(--critical)]"
                aria-label="Close"
                data-testid="win-close-btn"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </header>
      <NotificationCenter
        open={notifOpen}
        anchorEl={notifBtnRef.current}
        onClose={() => setNotifOpen(false)}
      />
    </>
  );
}
