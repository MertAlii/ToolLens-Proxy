import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { useApp } from "../../lib/theme";
import { Aurora } from "../reactbits/Aurora";
import { WindowChrome } from "./WindowChrome";
import { Sidebar } from "./Sidebar";
import { TerminalPanel } from "./TerminalPanel";
import { AiAssistantDrawer } from "./AiAssistantDrawer";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { setSettingsOpen, aiOpen, setAiOpen, resolvedReducedMotion } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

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
      if (document.querySelector('[role="dialog"], [aria-modal="true"]')) return;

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

  return (
    <div className="relative h-screen w-screen flex flex-col overflow-hidden" style={{ background: "var(--bg)" }}>
      <Aurora className="fixed inset-0 z-0 opacity-75" />

      <WindowChrome
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        onOpenMobileNav={() => setMobileNavOpen(true)}
      />

      {/* BAMA Floating Inset 3-Pane Workspace */}
      <div className="relative z-10 flex-1 min-h-0 flex gap-2 px-2 pb-2">
        {sidebarOpen && (
          <aside className="hidden min-[900px]:block shrink-0 h-full overflow-y-auto mac-scroll" style={{ width: 240 }} aria-label="Sidebar">
            <Sidebar />
          </aside>
        )}

        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-40 min-[900px]:hidden flex p-2"
            style={{ background: "var(--backdrop)" }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileNavOpen(false);
            }}
          >
            <aside className="w-[248px] max-w-[84vw] h-full modal-enter">
              <Sidebar onClose={() => setMobileNavOpen(false)} />
            </aside>
          </div>
        )}

        {/* Center Content Stage + Frosted Terminal Drawer */}
        <div className="flex-1 min-w-0 flex flex-col gap-2 min-h-0 tl-canvas-container">
          <main className="flex-1 min-h-0 overflow-y-auto mac-scroll">
            <div className="w-full max-w-[1240px] mx-auto px-3 sm:px-6 py-4">
              {resolvedReducedMotion ? (
                <div>{children}</div>
              ) : (
                <motion.div
                  key={location.pathname}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                >
                  {children}
                </motion.div>
              )}
            </div>
          </main>

          <TerminalPanel />
        </div>

        {/* Floating 20px-Radius Right Copilot Frame */}
        <div className="tl-copilot-frame shrink-0 h-full">
          <AiAssistantDrawer />
        </div>
      </div>
    </div>
  );
}
