import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { MotionConfig } from "motion/react";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import { AppProvider, useApp } from "./lib/theme";
import { DataCacheProvider } from "./lib/dataCache";
import { AppShell } from "./components/layout/AppShell";
import { SettingsModal } from "./components/layout/SettingsModal";
import { OnboardingScreen } from "./components/onboarding/SplashWelcome";
import { ScanPage } from "./pages/ScanPage";
import { GuardPage } from "./pages/GuardPage";
import { SkillsPage } from "./pages/SkillsPage";
import { BenchmarkPage } from "./pages/BenchmarkPage";
import { TerminalPage } from "./pages/TerminalPage";

function AppContent() {
  const { showSplash, settings, settingsLoaded, resolvedReducedMotion, resolvedTheme } = useApp();
  const awaitingSettings = !settingsLoaded && !showSplash;
  const needsOnboarding =
    showSplash || (settingsLoaded && (!settings.onboarding_completed || !settings.terms_accepted));

  return (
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
          <OnboardingScreen />
        ) : (
          <AppShell>
            <Routes>
              <Route path="/" element={<ScanPage />} />
              <Route path="/guard" element={<GuardPage />} />
              <Route path="/skills" element={<SkillsPage />} />
              <Route path="/benchmark" element={<BenchmarkPage />} />
              <Route path="/terminal" element={<TerminalPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AppShell>
        )}
        <SettingsModal />
      </MotionConfig>
    </Theme>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <DataCacheProvider>
          <AppContent />
        </DataCacheProvider>
      </AppProvider>
    </BrowserRouter>
  );
}
