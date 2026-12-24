import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { MotionConfig } from "motion/react";
import { Theme } from "@astryxdesign/core/theme";
import { InternationalizationProvider } from "@astryxdesign/core/i18n";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import { api } from "./lib/api";
import { AppProvider, useApp } from "./lib/theme";
import { DataCacheProvider } from "./lib/dataCache";
import { AppShell } from "./components/layout/AppShell";
import { ErrorBoundary } from "./components/layout/ErrorBoundary";

const SettingsModal = lazy(() =>
  import("./components/layout/SettingsModal").then((m) => ({ default: m.SettingsModal })),
);

const OnboardingScreen = lazy(() =>
  import("./components/onboarding/SplashWelcome").then((m) => ({ default: m.OnboardingScreen })),
);
const ScanPage = lazy(() => import("./pages/ScanPage").then((m) => ({ default: m.ScanPage })));
const GuardPage = lazy(() => import("./pages/GuardPage").then((m) => ({ default: m.GuardPage })));
const SkillsPage = lazy(() => import("./pages/SkillsPage").then((m) => ({ default: m.SkillsPage })));
const BenchmarkPage = lazy(() =>
  import("./pages/BenchmarkPage").then((m) => ({ default: m.BenchmarkPage })),
);
const TerminalPage = lazy(() =>
  import("./pages/TerminalPage").then((m) => ({ default: m.TerminalPage })),
);

type AstryxMessagesMap = Record<string, Record<string, string>>;
const EMPTY_ASTRYX_MESSAGES: AstryxMessagesMap = {};
let cachedTrMessages: AstryxMessagesMap | null = null;

function AppContent() {
  const {
    showSplash,
    setShowSplash,
    settings,
    settingsLoaded,
    settingsOpen,
    resolvedLang,
    resolvedReducedMotion,
    resolvedTheme,
  } = useApp();

  const [astryxMessages, setAstryxMessages] = useState<AstryxMessagesMap>(() =>
    cachedTrMessages ?? EMPTY_ASTRYX_MESSAGES,
  );
  const [settingsMounted, setSettingsMounted] = useState(settingsOpen);

  useEffect(() => {
    if (settingsOpen) setSettingsMounted(true);
  }, [settingsOpen]);

  useEffect(() => {
    if (resolvedLang !== "tr" || cachedTrMessages) return;
    let active = true;
    void import("@astryxdesign/core/locales/tr-TR.generated.js").then((mod) => {
      cachedTrMessages = { "tr-TR": mod.default };
      if (active) setAstryxMessages(cachedTrMessages);
    });
    return () => {
      active = false;
    };
  }, [resolvedLang]);

  // Guard against transient startup failures on ephemeral ports where localStorage
  // is empty and theme.tsx's single getSettings() call falls back to showSplash=true.
  const checkedOnceRef = useRef(false);
  const [remoteCheck, setRemoteCheck] = useState<"idle" | "checking" | "done" | "needed">("idle");
  const isLocallyOnboarded = Boolean(settings.onboarding_completed && settings.terms_accepted);
  const effectivelyOnboarded = isLocallyOnboarded || remoteCheck === "done";

  useEffect(() => {
    if (!settingsLoaded || isLocallyOnboarded || checkedOnceRef.current) return;
    checkedOnceRef.current = true;
    let active = true;
    let finished = false;
    setRemoteCheck("checking");

    const verify = async () => {
      const delays = [0, 250, 500, 1000];
      for (let i = 0; i < delays.length; i += 1) {
        if (!active) return;
        if (delays[i] > 0) {
          await new Promise((resolve) => window.setTimeout(resolve, delays[i]));
          if (!active) return;
        }
        try {
          const remote = await api.getSettings();
          if (!active) return;
          if (remote.onboarding_completed && remote.terms_accepted) {
            try {
              window.localStorage.setItem("toollens.onboarding_completed", "true");
              window.localStorage.setItem("toollens.terms_accepted", "true");
            } catch {
              // ignore storage errors
            }
            finished = true;
            setRemoteCheck("done");
            setShowSplash(false);
            return;
          }
          finished = true;
          setRemoteCheck("needed");
          return;
        } catch {
          // retry on transient backend readiness or token timing errors
        }
      }
      if (active) {
        finished = true;
        setRemoteCheck("needed");
      }
    };

    void verify();
    return () => {
      active = false;
      if (!finished) {
        checkedOnceRef.current = false;
      }
    };
  }, [settingsLoaded, isLocallyOnboarded, setShowSplash]);

  const awaitingSettings =
    (!settingsLoaded && !showSplash) ||
    (settingsLoaded && !effectivelyOnboarded && (remoteCheck === "idle" || remoteCheck === "checking"));
  const needsOnboarding =
    (effectivelyOnboarded && showSplash) ||
    (settingsLoaded && !effectivelyOnboarded && remoteCheck === "needed");

  return (
    <InternationalizationProvider
      locale={resolvedLang === "tr" ? "tr-TR" : "en-US"}
      messages={resolvedLang === "tr" ? astryxMessages : EMPTY_ASTRYX_MESSAGES}
    >
      <Theme theme={neutralTheme} mode={resolvedTheme}>
        <MotionConfig reducedMotion={resolvedReducedMotion ? "always" : "user"}>
          {awaitingSettings ? (
            <div
              className="h-screen w-screen flex flex-col items-center justify-center gap-3 select-none"
              style={{ background: "var(--color-background-body)", color: "var(--color-text-secondary)" }}
              data-testid="app-settings-loading"
            >
              <img
                src="/toollens-logo.png"
                alt="ToolLens"
                className="w-10 h-10 rounded-[10px] opacity-90 animate-pulse"
                draggable={false}
              />
            </div>
          ) : needsOnboarding ? (
            <Suspense
              fallback={
                <div
                  className="h-screen w-screen flex items-center justify-center"
                  style={{ background: "var(--color-background-body)" }}
                />
              }
            >
              <OnboardingScreen />
            </Suspense>
          ) : (
            <AppShell>
              <Suspense
                fallback={
                  <div className="space-y-4 animate-pulse" aria-busy="true">
                    <div
                      className="h-14 rounded-2xl"
                      style={{ background: "var(--color-background-surface)" }}
                    />
                    <div
                      className="h-36 rounded-2xl"
                      style={{ background: "var(--color-background-surface)" }}
                    />
                  </div>
                }
              >
                <Routes>
                  <Route path="/" element={<ScanPage />} />
                  <Route path="/guard" element={<GuardPage />} />
                  <Route path="/skills" element={<SkillsPage />} />
                  <Route path="/benchmark" element={<BenchmarkPage />} />
                  <Route path="/terminal" element={<TerminalPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </AppShell>
          )}
          {settingsMounted && (
            <Suspense fallback={null}>
              <SettingsModal />
            </Suspense>
          )}
        </MotionConfig>
      </Theme>
    </InternationalizationProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AppProvider>
          <DataCacheProvider>
            <AppContent />
          </DataCacheProvider>
        </AppProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
