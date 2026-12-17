import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "./api";
import { resolveLang, translate, type I18nKey } from "./i18n";
import type {
  AiContextPayload,
  DockerStatus,
  LangOption,
  ResolvedLang,
  SystemSettings,
  ThemeOption,
} from "./types";

export const FONT_SCALE_OPTIONS = [92, 100, 108, 116] as const;
export type FontScale = (typeof FONT_SCALE_OPTIONS)[number];

interface AppContextValue {
  settings: SystemSettings;
  settingsLoaded: boolean;
  resolvedTheme: "light" | "dark";
  resolvedLang: ResolvedLang;
  fontScale: FontScale;
  setFontScale: (next: FontScale) => void;
  t: (key: I18nKey) => string;
  updateSettings: (patch: Partial<SystemSettings> & { ai_api_key?: string }) => Promise<void>;
  setThemePreview: (theme: ThemeOption) => void;
  setLangPreview: (lang: LangOption) => void;
  docker: DockerStatus | null;
  dockerChecking: boolean;
  refreshDocker: (force?: boolean) => Promise<DockerStatus | null>;
  showSplash: boolean;
  setShowSplash: (open: boolean) => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  aiOpen: boolean;
  setAiOpen: (open: boolean) => void;
  aiContext: AiContextPayload | null;
  openAiWithContext: (ctx: AiContextPayload, prompt?: string) => void;
  aiInitialPrompt: string;
  clearAiInitialPrompt: () => void;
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
  has_api_key: false,
  playwright_enabled: false,
  tray_background: false,
};

const AppContext = createContext<AppContextValue | null>(null);

function resolveTheme(opt: ThemeOption): "light" | "dark" {
  if (opt === "light" || opt === "dark") return opt;
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return "dark";
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<SystemSettings>(() => {
    try {
      const savedTheme = (localStorage.getItem("toollens.theme") as ThemeOption) || "system";
      const savedLang = (localStorage.getItem("toollens.lang") as LangOption) || "system";
      const onboarded = localStorage.getItem("toollens.onboarding_completed") === "true";
      return {
        ...DEFAULT_SETTINGS,
        theme: savedTheme,
        lang: savedLang,
        onboarding_completed: onboarded,
      };
    } catch {
      return DEFAULT_SETTINGS;
    }
  });
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : true,
  );
  const [showSplash, setShowSplash] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiContext, setAiContext] = useState<AiContextPayload | null>(null);
  const [aiInitialPrompt, setAiInitialPrompt] = useState("");
  const [docker, setDocker] = useState<DockerStatus | null>(null);
  const [dockerChecking, setDockerChecking] = useState(false);
  const [fontScale, setFontScaleState] = useState<FontScale>(() => {
    try {
      const raw = Number(localStorage.getItem("toollens.fontScale"));
      if ((FONT_SCALE_OPTIONS as readonly number[]).includes(raw)) {
        return raw as FontScale;
      }
    } catch {
      // ignore
    }
    return 100;
  });

  const setFontScale = useCallback((next: FontScale) => {
    setFontScaleState(next);
    document.documentElement.style.fontSize = `${next}%`;
    try {
      localStorage.setItem("toollens.fontScale", String(next));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    document.documentElement.style.fontSize = `${fontScale}%`;
  }, [fontScale]);

  const resolvedTheme: "light" | "dark" =
    settings.theme === "system" ? (systemDark ? "dark" : "light") : settings.theme;
  const resolvedLang = useMemo(() => resolveLang(settings.lang), [settings.lang]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", resolvedTheme);
    document.documentElement.lang = resolvedLang;
    try {
      localStorage.setItem("toollens.theme", settings.theme);
      localStorage.setItem("toollens.lang", settings.lang);
    } catch {
      // ignore
    }
  }, [resolvedTheme, resolvedLang, settings.theme, settings.lang]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const refreshDocker = useCallback(async (force = false) => {
    setDockerChecking(true);
    try {
      const status = await api.dockerStatus(force);
      setDocker(status);
      return status;
    } catch {
      return null;
    } finally {
      setDockerChecking(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api
      .getSettings()
      .then((remote) => {
        if (!active) return;
        const merged: SystemSettings = { ...DEFAULT_SETTINGS, ...remote };
        setSettings(merged);
        setShowSplash(!merged.onboarding_completed);
        try {
          localStorage.setItem(
            "toollens.onboarding_completed",
            merged.onboarding_completed ? "true" : "false",
          );
        } catch {
          // ignore
        }
      })
      .catch(() => {
        if (!active) return;
        setShowSplash(!settings.onboarding_completed);
      })
      .finally(() => {
        if (active) setSettingsLoaded(true);
      });

    void refreshDocker(false);
    return () => {
      active = false;
    };
  }, [refreshDocker]);

  const updateSettings = useCallback(
    async (patch: Partial<SystemSettings> & { ai_api_key?: string }) => {
      setSettings((prev) => ({ ...prev, ...patch }));
      if (typeof patch.onboarding_completed === "boolean") {
        try {
          localStorage.setItem(
            "toollens.onboarding_completed",
            patch.onboarding_completed ? "true" : "false",
          );
        } catch {
          // ignore
        }
      }
      try {
        const saved = await api.updateSettings(patch);
        setSettings((prev) => ({ ...prev, ...saved }));
      } catch {
        // local optimistic state remains active
      }
    },
    [],
  );

  const setThemePreview = useCallback((theme: ThemeOption) => {
    setSettings((prev) => ({ ...prev, theme }));
    document.documentElement.setAttribute("data-theme", resolveTheme(theme));
  }, []);

  const setLangPreview = useCallback((lang: LangOption) => {
    setSettings((prev) => ({ ...prev, lang }));
  }, []);

  const openAiWithContext = useCallback((ctx: AiContextPayload, prompt = "") => {
    setAiContext(ctx);
    if (prompt) setAiInitialPrompt(prompt);
    setAiOpen(true);
  }, []);

  const clearAiInitialPrompt = useCallback(() => setAiInitialPrompt(""), []);

  const t = useCallback((key: I18nKey) => translate(resolvedLang, key), [resolvedLang]);

  const value = useMemo<AppContextValue>(
    () => ({
      settings,
      settingsLoaded,
      resolvedTheme,
      resolvedLang,
      fontScale,
      setFontScale,
      t,
      updateSettings,
      setThemePreview,
      setLangPreview,
      docker,
      dockerChecking,
      refreshDocker,
      showSplash,
      setShowSplash,
      settingsOpen,
      setSettingsOpen,
      aiOpen,
      setAiOpen,
      aiContext,
      openAiWithContext,
      aiInitialPrompt,
      clearAiInitialPrompt,
    }),
    [
      settings,
      settingsLoaded,
      resolvedTheme,
      resolvedLang,
      fontScale,
      setFontScale,
      t,
      updateSettings,
      setThemePreview,
      setLangPreview,
      docker,
      dockerChecking,
      refreshDocker,
      showSplash,
      settingsOpen,
      aiOpen,
      aiContext,
      openAiWithContext,
      aiInitialPrompt,
      clearAiInitialPrompt,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
