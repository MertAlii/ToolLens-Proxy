import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppProvider, useApp } from "./lib/theme";
import { DataCacheProvider } from "./lib/dataCache";
import { AppShell } from "./components/layout/AppShell";
import { AiAssistantDrawer } from "./components/layout/AiAssistantDrawer";
import { SettingsModal } from "./components/layout/SettingsModal";
import { TerminalPanel } from "./components/layout/TerminalPanel";
import { SplashWelcome } from "./components/onboarding/SplashWelcome";
import { ScanPage } from "./pages/ScanPage";
import { GuardPage } from "./pages/GuardPage";
import { SkillsPage } from "./pages/SkillsPage";
import { BenchmarkPage } from "./pages/BenchmarkPage";

function AppContent() {
  const { showSplash } = useApp();

  return (
    <>
      <AppShell>
        <Routes>
          <Route path="/" element={<ScanPage />} />
          <Route path="/guard" element={<GuardPage />} />
          <Route path="/skills" element={<SkillsPage />} />
          <Route path="/benchmark" element={<BenchmarkPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
      <TerminalPanel />
      <AiAssistantDrawer />
      <SettingsModal />
      {showSplash && <SplashWelcome />}
    </>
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
