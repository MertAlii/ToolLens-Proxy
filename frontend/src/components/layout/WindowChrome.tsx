import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Copy, Menu, Minus, PanelLeft, Settings, Square, X } from "lucide-react";
import { useApp } from "../../lib/theme";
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
import { Orb } from "../reactbits/Orb";
import { AgentThinkingOrb } from "../libraries/AgentThinkingOrb";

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
}: {
  onToggleSidebar: () => void;
  onOpenMobileNav: () => void;
}) {
  const { aiOpen, setAiOpen, openSettings, t } = useApp();
  const location = useLocation();
  const desktop = isDesktopApp();
  const [maximized, setMaximized] = useState(false);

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

  const handleDrag = (e: React.PointerEvent) => {
    if (!desktop || e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button, a, input, [role='button']")) return;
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
        onPointerDown={handleDrag}
        onDoubleClick={() => {
          if (desktop) void winToggleMaximize().then(setMaximized);
        }}
        className="relative z-30 h-[42px] px-3 flex items-center justify-between gap-3 shrink-0 select-none"
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            className="btn-ghost !h-7 !w-7 !p-0 min-[900px]:hidden"
            aria-label="Open navigation"
          >
            <Menu className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleSidebar}
            className="btn-ghost !h-7 !w-7 !p-0 hidden min-[900px]:inline-flex"
            aria-label="Toggle sidebar"
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 min-w-0 pl-0.5">
            <Orb size={22} hoverIntensity={0.22} />
            <span style={{ fontSize: "var(--text-body)", fontWeight: 600, color: "var(--fg)" }}>
              ToolLens
            </span>
            <span
              className="px-1.5 py-0.5"
              style={{
                borderRadius: "var(--r-xs)",
                background: "var(--subtle)",
                fontFamily: "var(--font-mono)",
                fontSize: "10.5px",
                color: "var(--muted)",
              }}
            >
              v2.0
            </span>
            <span className="hidden sm:inline" style={{ color: "var(--muted)", fontSize: "var(--text-meta)" }}>
              / {pageLabel}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setAiOpen(!aiOpen)}
            className="h-7 px-2.5 inline-flex items-center gap-1.5 cursor-pointer border"
            style={{
              borderRadius: "var(--r-full)",
              background: aiOpen ? "var(--accent-soft)" : "var(--glass-bg)",
              borderColor: aiOpen ? "var(--accent-border)" : "var(--border)",
              color: aiOpen ? "var(--accent-ink)" : "var(--fg)",
              fontSize: "var(--text-meta)",
              fontWeight: 500,
              WebkitBackdropFilter: "blur(16px)",
              backdropFilter: "blur(16px)",
            }}
            data-testid="titlebar-copilot-btn"
          >
            <AgentThinkingOrb mode={aiOpen ? "thinking" : "idle"} size={20} />
            <span>{t("topbar.ai")}</span>
          </button>

          <button
            type="button"
            onClick={() => openSettings()}
            className="btn-ghost !h-7 !w-7 !p-0"
            aria-label={t("topbar.settings")}
          >
            <Settings className="w-3.5 h-3.5" />
          </button>

          {desktop && (
            <div className="flex items-center gap-0.5 pl-1 ml-1" style={{ borderLeft: "1px solid var(--border)" }}>
              <button
                type="button"
                onClick={() => void winMinimize()}
                className="btn-ghost !h-7 !w-8 !p-0"
                aria-label="Minimize"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void winToggleMaximize().then(setMaximized)}
                className="btn-ghost !h-7 !w-8 !p-0"
                aria-label={maximized ? "Restore" : "Maximize"}
              >
                {maximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={() => void winClose()}
                className="btn-ghost !h-7 !w-8 !p-0 hover:!bg-[var(--critical)] hover:!text-white"
                aria-label={t("common.close")}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </header>
    </>
  );
}
