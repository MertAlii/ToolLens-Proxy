import React, { Suspense, lazy, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import { Aurora } from "../reactbits/Aurora";
import { WindowChrome } from "./WindowChrome";
import { Sidebar } from "./Sidebar";

const AiAssistantDrawer = lazy(() =>
  import("./AiAssistantDrawer").then((m) => ({ default: m.AiAssistantDrawer })),
);
const DeveloperModal = lazy(() =>
  import("./DeveloperModal").then((m) => ({ default: m.DeveloperModal })),
);
const NotificationToasts = lazy(() =>
  import("./NotificationToasts").then((m) => ({ default: m.NotificationToasts })),
);

const SIDEBAR_COLLAPSED_KEY = "toollens.sidebarCollapsed";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { setSettingsOpen, aiOpen, setAiOpen, resolvedReducedMotion, resolvedLang } = useApp();
  const { notificationToasts } = useDataCache();
  const tr = resolvedLang === "tr";
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
    } catch {
      return false;
    }
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [devMounted, setDevMounted] = useState(false);
  const [aiMounted, setAiMounted] = useState(aiOpen);
  const [toastsMounted, setToastsMounted] = useState(notificationToasts.length > 0);

  useEffect(() => {
    if (aiOpen) setAiMounted(true);
  }, [aiOpen]);

  useEffect(() => {
    if (devOpen) setDevMounted(true);
  }, [devOpen]);

  useEffect(() => {
    if (notificationToasts.length > 0) setToastsMounted(true);
  }, [notificationToasts.length]);

  useEffect(() => {
    if (mobileNavOpen) {
      lastFocusedRef.current = document.activeElement as HTMLElement | null;
    } else if (lastFocusedRef.current) {
      lastFocusedRef.current.focus();
      lastFocusedRef.current = null;
    }
  }, [mobileNavOpen]);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "true" : "false");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const inInput =
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        Boolean(target?.isContentEditable);

      if (e.key === "Escape" && mobileNavOpen) {
        e.preventDefault();
        setMobileNavOpen(false);
        return;
      }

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
      else if (k === "t") navigate("/terminal");
      else if (k === ",") {
        e.preventDefault();
        setSettingsOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate, setSettingsOpen, aiOpen, setAiOpen, mobileNavOpen]);

  return (
    <div
      className="relative h-screen w-screen flex flex-col overflow-hidden"
      style={{ background: "var(--color-background-body)", color: "var(--color-text-primary)" }}
    >
      <Aurora />

      <WindowChrome
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={toggleSidebar}
        onOpenMobileNav={() => setMobileNavOpen(true)}
        onOpenDeveloper={() => setDevOpen(true)}
      />

      <div className="flex-1 min-h-0 flex min-w-0">
        <aside
          className="hidden min-[900px]:block shrink-0 h-full overflow-hidden"
          style={{
            width: sidebarCollapsed ? 60 : 236,
            transition: "width 160ms var(--ease-out)",
          }}
          aria-label={tr ? "Kenar çubuğu" : "Sidebar"}
        >
          <Sidebar collapsed={sidebarCollapsed} />
        </aside>

        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-50 min-[900px]:hidden flex"
            style={{ background: "var(--color-overlay)" }}
            role="dialog"
            aria-modal="true"
            aria-label={tr ? "Gezinme" : "Navigation"}
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileNavOpen(false);
            }}
          >
            <aside className="w-[248px] max-w-[84vw] h-full modal-enter">
              <Sidebar onClose={() => setMobileNavOpen(false)} />
            </aside>
          </div>
        )}

        <div className="flex-1 min-w-0 flex flex-col min-h-0 tl-canvas-container">
          <main
            className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden mac-scroll"
            style={{ background: "var(--color-background-body)" }}
          >
            <div className="w-full max-w-[1080px] mx-auto px-4 sm:px-6 lg:px-8 py-6 min-w-0">
              {resolvedReducedMotion ? (
                <div>{children}</div>
              ) : (
                <div key={location.pathname} className="route-enter">
                  {children}
                </div>
              )}
            </div>
          </main>
        </div>

        <div className="tl-copilot-frame shrink-0 h-full">
          {aiMounted && (
            <Suspense fallback={null}>
              <AiAssistantDrawer />
            </Suspense>
          )}
        </div>
      </div>

      {devMounted && (
        <Suspense fallback={null}>
          <DeveloperModal open={devOpen} onClose={() => setDevOpen(false)} />
        </Suspense>
      )}
      {toastsMounted && (
        <Suspense fallback={null}>
          <NotificationToasts />
        </Suspense>
      )}
    </div>
  );
}
