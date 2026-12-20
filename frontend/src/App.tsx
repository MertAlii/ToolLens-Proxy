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
  const { showSplash, settings, resolvedReducedMotion, resolvedTheme } = useApp();
  const needsOnboarding = showSplash || !settings.onboarding_completed || !settings.terms_accepted;

  return (
    <Theme theme={neutralTheme} mode={resolvedTheme}>
      <MotionConfig reducedMotion={resolvedReducedMotion ? "always" : "user"}>
        {needsOnboarding ? (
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
