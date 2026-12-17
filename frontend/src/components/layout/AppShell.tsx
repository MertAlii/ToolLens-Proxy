import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Menu, PanelRight } from "lucide-react";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import { Sidebar } from "./Sidebar";
import { TerminalPanel } from "./TerminalPanel";
import { AiAssistantDrawer } from "./AiAssistantDrawer";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { setSettingsOpen, aiOpen, setAiOpen, t } = useApp();
  const { setTerminalOpen } = useDataCache();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Global keyboard shortcuts: ⌘I Copilot, ⌘J Terminal, ⌘, Settings, D/G/S/B nav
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
      if ((e.ctrlKey || e.metaKey) && e.key === ",") {
        e.preventDefault();
        setSettingsOpen(true);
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
  }, [navigate, setSettingsOpen, setTerminalOpen, aiOpen, setAiOpen]);

  return (
    <div className="min-h-screen w-full max-w-full flex overflow-x-hidden" style={{ background: "var(--bg)" }}>
      {/* Pane 1: Desktop Sidebar (224px) */}
      <aside
        className="sidebar-shell hidden min-[900px]:block shrink-0 sticky top-0 h-screen overflow-y-auto"
        style={{ width: 224 }}
        aria-label="Sidebar"
      >
        <Sidebar />
      </aside>

      {/* Mobile Sidebar Drawer (<900px) */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 min-[900px]:hidden flex"
          style={{ background: "var(--backdrop)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <aside className="sidebar-shell w-[232px] max-w-[82vw] h-full overflow-y-auto modal-enter">
            <Sidebar onClose={() => setDrawerOpen(false)} />
          </aside>
        </div>
      )}

      {/* Pane 2: Center Canvas (NO desktop top bar, left-aligned <=1040px, canvas-only Terminal) */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen tl-canvas-container">
        <div className="min-[900px]:hidden px-4 pt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="btn-secondary !h-8 !w-8 !p-0"
            aria-label="Open navigation"
          >
            <Menu className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setAiOpen(!aiOpen)}
            className="btn-secondary !h-8 !px-2.5"
            aria-label={t("topbar.ai")}
          >
            <PanelRight className="w-3.5 h-3.5" />
            <span>{t("topbar.ai")}</span>
          </button>
        </div>

        <main className="flex-1 w-full max-w-[1040px] px-4 sm:px-8 pt-6 pb-8 min-w-0">
          {children}
        </main>

        <TerminalPanel />
      </div>

      {/* Pane 3: Docked Copilot Panel */}
      <AiAssistantDrawer />
    </div>
  );
}
