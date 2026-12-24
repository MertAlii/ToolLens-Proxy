import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "./api";
import { resolveLang, translate, type I18nKey } from "./i18n";
import { winSetBackgroundTray, winSetTheme } from "./windowBridge";
import type {
  AiContextPayload,
  DockerStatus,
  LangOption,
  ResolvedLang,
  SystemSettings,
  ThemeOption,
} from "./types";

export const UI_SCALE_OPTIONS = [0.923, 1, 1.077, 1.154] as const;
export type UiScale = (typeof UI_SCALE_OPTIONS)[number];
export const FONT_SCALE_OPTIONS = [92, 100, 108, 116] as const;
export type FontScale = (typeof FONT_SCALE_OPTIONS)[number];
export type ReducedMotionOption = "system" | "on" | "off";

const FONT_TO_UI: Record<FontScale, UiScale> = { 92: 0.923, 100: 1, 108: 1.077, 116: 1.154 };
const UI_TO_FONT: Record<UiScale, FontScale> = { 0.923: 92, 1: 100, 1.077: 108, 1.154: 116 };

interface AppContextValue {
  settings: SystemSettings;
  settingsLoaded: boolean;
  resolvedTheme: "light" | "dark";
  resolvedLang: ResolvedLang;
  uiScale: UiScale;
  setUiScale: (next: UiScale) => void;
  fontScale: FontScale;
  setFontScale: (next: FontScale) => void;
  reducedMotion: ReducedMotionOption;
  setReducedMotion: (next: ReducedMotionOption) => void;
  resolvedReducedMotion: boolean;
  t: (key: I18nKey) => string;
  updateSettings: (
    patch: Partial<SystemSettings> & { ai_api_key?: string },
    opts?: { skipRemote?: boolean },
  ) => Promise<void>;
  setThemePreview: (theme: ThemeOption) => void;
  setLangPreview: (lang: LangOption) => void;
  docker: DockerStatus | null;
  dockerChecking: boolean;
  refreshDocker: (force?: boolean) => Promise<DockerStatus | null>;
  showSplash: boolean;
  setShowSplash: (open: boolean) => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  settingsTab: string | null;
  openSettings: (tab?: string) => void;
  aiOpen: boolean;
  setAiOpen: (open: boolean) => void;
  aiContext: AiContextPayload | null;
  openAiWithContext: (ctx: AiContextPayload, prompt?: string) => void;
  aiInitialPrompt: string;
  clearAiInitialPrompt: () => void;
  updateAvailable: boolean;
  latestVersion: string | null;
}

const DEFAULT_SETTINGS: SystemSettings = {
  theme: "system",
  lang: "system",
  onboarding_completed: false,
  proxy_policy: "enforce",
  ai_policy: "balanced",
  ai_provider: "",
  ai_model: "",
  ai_base_url: "",
  ai_speed_mode: "fast",
  ai_effort: "low",
  ai_fallback_providers: [],
  has_api_key: false,
  playwright_enabled: true,
  tray_background: false,
  terms_accepted: false,
  default_honeypot: true,
  default_research: true,
  auto_update_check: true,
  auto_scan_skills: false,
};

const AppContext = createContext<AppContextValue | null>(null);

function readInitialUiScale(): UiScale {
  try {
    const rawUi = Number(localStorage.getItem("toollens.uiScale"));
    if ((UI_SCALE_OPTIONS as readonly number[]).includes(rawUi)) return rawUi as UiScale;
    const rawFont = Number(localStorage.getItem("toollens.fontScale"));
    if ((FONT_SCALE_OPTIONS as readonly number[]).includes(rawFont)) return FONT_TO_UI[rawFont as FontScale];
  } catch { /* ignore */ }
  return 1;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<SystemSettings>(() => {
    try {
      return {
        ...DEFAULT_SETTINGS,
        theme: (localStorage.getItem("toollens.theme") as ThemeOption) || "system",
        lang: (localStorage.getItem("toollens.lang") as LangOption) || "system",
        onboarding_completed: localStorage.getItem("toollens.onboarding_completed") === "true",
        terms_accepted: localStorage.getItem("toollens.terms_accepted") === "true",
      };
    } catch { return DEFAULT_SETTINGS; }
  });
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== "undefined" ? Boolean(window.matchMedia?.("(prefers-color-scheme: dark)").matches) : true,
  );
  const [systemReducedMotion, setSystemReducedMotion] = useState(() =>
    typeof window !== "undefined" ? Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) : false,
  );
  const [showSplash, setShowSplash] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<string | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiContext, setAiContext] = useState<AiContextPayload | null>(null);
  const [aiInitialPrompt, setAiInitialPrompt] = useState("");
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [latestVersion, setLatestVersion] = useState<string | null>(null);
  const [docker, setDocker] = useState<DockerStatus | null>(null);
  const [dockerChecking, setDockerChecking] = useState(false);
  const [uiScale, setUiScaleState] = useState<UiScale>(readInitialUiScale);
  const [reducedMotion, setReducedMotionState] = useState<ReducedMotionOption>(() => {
    try {
      const v = localStorage.getItem("toollens.reducedMotion");
      if (v === "on" || v === "off" || v === "system") return v;
    } catch { /* ignore */ }
    return "system";
  });

  const setUiScale = useCallback((next: UiScale) => {
    setUiScaleState(next);
    document.documentElement.style.setProperty("--ui-scale", String(next));
    try {
      localStorage.setItem("toollens.uiScale", String(next));
      localStorage.setItem("toollens.fontScale", String(UI_TO_FONT[next]));
    } catch { /* ignore */ }
  }, []);

  const fontScale: FontScale = UI_TO_FONT[uiScale] ?? 100;
  const setFontScale = useCallback((next: FontScale) => setUiScale(FONT_TO_UI[next] ?? 1), [setUiScale]);

  const setReducedMotion = useCallback((next: ReducedMotionOption) => {
    setReducedMotionState(next);
    try { localStorage.setItem("toollens.reducedMotion", next); } catch { /* ignore */ }
  }, []);

  const resolvedReducedMotion = reducedMotion === "on" || (reducedMotion === "system" && systemReducedMotion);
  const resolvedTheme: "light" | "dark" = settings.theme === "system" ? (systemDark ? "dark" : "light") : settings.theme;
  const resolvedLang = useMemo(() => resolveLang(settings.lang), [settings.lang]);

  useEffect(() => {
    document.documentElement.style.setProperty("--ui-scale", String(uiScale));
  }, [uiScale]);

  useEffect(() => {
    document.documentElement.setAttribute(
      "data-reduced-motion",
      reducedMotion === "system" ? (systemReducedMotion ? "on" : "system") : reducedMotion,
    );
  }, [reducedMotion, systemReducedMotion]);

  const syncOsTheme = useCallback(async () => {
    try {
      const res = await api.getOsTheme();
      if (res?.theme === "dark" || res?.theme === "light") {
        setSystemDark(res.theme === "dark");
        return res.theme;
      }
    } catch { /* fallback to matchMedia */ }
    const dark = typeof window !== "undefined" ? Boolean(window.matchMedia?.("(prefers-color-scheme: dark)").matches) : true;
    setSystemDark(dark);
    return dark ? "dark" : "light";
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", resolvedTheme);
    document.documentElement.lang = resolvedLang;
    void winSetTheme(settings.theme);
    try {
      localStorage.setItem("toollens.theme", settings.theme);
      localStorage.setItem("toollens.lang", settings.lang);
    } catch { /* ignore */ }
  }, [resolvedTheme, resolvedLang, settings.theme, settings.lang]);

  useEffect(() => {
    void syncOsTheme();
    if (typeof window === "undefined") return;
    const onFocus = () => {
      if (settings.theme === "system") void syncOsTheme();
    };
    window.addEventListener("focus", onFocus);
    if (!window.matchMedia) return () => window.removeEventListener("focus", onFocus);
    const mqDark = window.matchMedia("(prefers-color-scheme: dark)");
    const mqRm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onDark = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    const onRm = (e: MediaQueryListEvent) => setSystemReducedMotion(e.matches);
    mqDark.addEventListener("change", onDark);
    mqRm.addEventListener("change", onRm);
    return () => {
      window.removeEventListener("focus", onFocus);
      mqDark.removeEventListener("change", onDark);
      mqRm.removeEventListener("change", onRm);
    };
  }, [settings.theme, syncOsTheme]);

  const refreshDocker = useCallback(async (force = false) => {
    setDockerChecking(true);
    try {
      const status = await api.dockerStatus(force);
      setDocker(status);
      return status;
    } catch { return null; }
    finally { setDockerChecking(false); }
  }, []);

  useEffect(() => {
    let active = true;
    let dockerTimer: number | undefined;
    const scheduleDocker = () => {
      dockerTimer = window.setTimeout(() => {
        if (active) void refreshDocker(false);
      }, 400);
    };
    api.getSettings().then((remote) => {
      if (!active) return;
      const merged: SystemSettings = { ...DEFAULT_SETTINGS, ...remote };
      setSettings(merged);
      setShowSplash(!merged.onboarding_completed || !merged.terms_accepted);
      void winSetBackgroundTray(Boolean(merged.tray_background));
      if (merged.auto_update_check) {
        api.checkUpdate().then((upd) => {
          if (!active) return;
          if (upd.update_available && upd.latest_version) {
            setUpdateAvailable(true);
            setLatestVersion(upd.latest_version);
          }
        }).catch(() => {});
      }
      try {
        localStorage.setItem("toollens.onboarding_completed", merged.onboarding_completed ? "true" : "false");
        localStorage.setItem("toollens.terms_accepted", merged.terms_accepted ? "true" : "false");
      } catch { /* ignore */ }
      scheduleDocker();
    }).catch(() => {
      if (active) {
        setShowSplash(!settings.onboarding_completed || !settings.terms_accepted);
        scheduleDocker();
      }
    }).finally(() => {
      if (active) setSettingsLoaded(true);
    });
    return () => {
      active = false;
      if (dockerTimer !== undefined) window.clearTimeout(dockerTimer);
    };
  }, [refreshDocker]);

  const updateSettings = useCallback(async (
    patch: Partial<SystemSettings> & { ai_api_key?: string },
    opts?: { skipRemote?: boolean },
  ) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    if (patch.theme === "system") {
      void syncOsTheme();
    }
    if (typeof patch.onboarding_completed === "boolean") {
      try { localStorage.setItem("toollens.onboarding_completed", patch.onboarding_completed ? "true" : "false"); } catch { /* ignore */ }
    }
    if (typeof patch.terms_accepted === "boolean") {
      try { localStorage.setItem("toollens.terms_accepted", patch.terms_accepted ? "true" : "false"); } catch { /* ignore */ }
    }
    if (typeof patch.tray_background === "boolean") {
      void winSetBackgroundTray(patch.tray_background);
    }
    if (opts?.skipRemote) return;
    try {
      const saved = await api.updateSettings(patch);
      setSettings((prev) => ({ ...prev, ...saved }));
    } catch { /* keep optimistic state */ }
  }, [syncOsTheme]);

  const setThemePreview = useCallback((theme: ThemeOption) => {
    setSettings((prev) => ({ ...prev, theme }));
    if (theme === "system") {
      document.documentElement.setAttribute("data-theme", systemDark ? "dark" : "light");
      void syncOsTheme().then((resolved) => {
        document.documentElement.setAttribute("data-theme", resolved);
      });
    } else {
      document.documentElement.setAttribute("data-theme", theme);
    }
  }, [systemDark, syncOsTheme]);

  const setLangPreview = useCallback((lang: LangOption) => setSettings((prev) => ({ ...prev, lang })), []);
  const openSettings = useCallback((tab?: string) => { if (tab) setSettingsTab(tab); setSettingsOpen(true); }, []);
  const openAiWithContext = useCallback((ctx: AiContextPayload, prompt = "") => {
    setAiContext(ctx);
    if (prompt) setAiInitialPrompt(prompt);
    setAiOpen(true);
  }, []);
  const clearAiInitialPrompt = useCallback(() => setAiInitialPrompt(""), []);
  const t = useCallback((key: I18nKey) => translate(resolvedLang, key), [resolvedLang]);

  const value = useMemo<AppContextValue>(
    () => ({
      settings, settingsLoaded, resolvedTheme, resolvedLang,
      uiScale, setUiScale, fontScale, setFontScale,
      reducedMotion, setReducedMotion, resolvedReducedMotion,
      t, updateSettings, setThemePreview, setLangPreview,
      docker, dockerChecking, refreshDocker,
      showSplash, setShowSplash, settingsOpen, setSettingsOpen, settingsTab, openSettings,
      aiOpen, setAiOpen, aiContext, openAiWithContext, aiInitialPrompt, clearAiInitialPrompt,
      updateAvailable, latestVersion,
    }),
    [
      settings, settingsLoaded, resolvedTheme, resolvedLang,
      uiScale, setUiScale, fontScale, setFontScale,
      reducedMotion, setReducedMotion, resolvedReducedMotion,
      t, updateSettings, setThemePreview, setLangPreview,
      docker, dockerChecking, refreshDocker,
      showSplash, settingsOpen, settingsTab, openSettings,
      aiOpen, aiContext, openAiWithContext, aiInitialPrompt, clearAiInitialPrompt,
      updateAvailable, latestVersion,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
