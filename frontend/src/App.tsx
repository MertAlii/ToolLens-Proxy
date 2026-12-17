import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { MotionConfig } from "motion/react";
import { AppProvider, useApp } from "./lib/theme";
import { DataCacheProvider } from "./lib/dataCache";
import { AppShell } from "./components/layout/AppShell";
import { SettingsModal } from "./components/layout/SettingsModal";
import { SplashWelcome } from "./components/onboarding/SplashWelcome";
import { ScanPage } from "./pages/ScanPage";
import { GuardPage } from "./pages/GuardPage";
import { SkillsPage } from "./pages/SkillsPage";
import { BenchmarkPage } from "./pages/BenchmarkPage";

function AppContent() {
  const { showSplash, resolvedReducedMotion } = useApp();

  return (
    <MotionConfig reducedMotion={resolvedReducedMotion ? "always" : "user"}>
      <AppShell>
        <Routes>
          <Route path="/" element={<ScanPage />} />
          <Route path="/guard" element={<GuardPage />} />
          <Route path="/skills" element={<SkillsPage />} />
          <Route path="/benchmark" element={<BenchmarkPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
      <SettingsModal />
      {showSplash && <SplashWelcome />}
    </MotionConfig>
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
