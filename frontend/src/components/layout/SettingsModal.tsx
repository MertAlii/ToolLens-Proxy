import { useEffect, useState } from "react";
import { Check, RefreshCw, Sparkles, X } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { AiPolicy, LangOption, ProxyPolicy, ThemeOption } from "../../lib/types";
import { ToggleSwitch } from "../ui/GlassPrimitives";

export function SettingsModal() {
  const {
    settings,
    settingsOpen,
    setSettingsOpen,
    updateSettings,
    setShowSplash,
    docker,
    dockerChecking,
    refreshDocker,
    t,
  } = useApp();

  const [theme, setTheme] = useState<ThemeOption>(settings.theme);
  const [lang, setLang] = useState<LangOption>(settings.lang);
  const [proxyPolicy, setProxyPolicy] = useState<ProxyPolicy>(settings.proxy_policy);
  const [aiPolicy, setAiPolicy] = useState<AiPolicy>(settings.ai_policy);
  const [aiProvider, setAiProvider] = useState(settings.ai_provider || "");
  const [aiModel, setAiModel] = useState(settings.ai_model || "");
  const [aiBaseUrl, setAiBaseUrl] = useState(settings.ai_base_url || "");
  const [apiKey, setApiKey] = useState("");
  const [playwrightEnabled, setPlaywrightEnabled] = useState(Boolean(settings.playwright_enabled));
  const [trayBackground, setTrayBackground] = useState(Boolean(settings.tray_background));
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (!settingsOpen) return;
    setTheme(settings.theme);
    setLang(settings.lang);
    setProxyPolicy(settings.proxy_policy);
    setAiPolicy(settings.ai_policy);
    setAiProvider(settings.ai_provider || "");
    setAiModel(settings.ai_model || "");
    setAiBaseUrl(settings.ai_base_url || "");
    setApiKey("");
    setPlaywrightEnabled(Boolean(settings.playwright_enabled));
    setTrayBackground(Boolean(settings.tray_background));
    setSavedNotice(false);
  }, [settingsOpen, settings]);

  if (!settingsOpen) return null;

  const handleSave = async () => {
    await updateSettings({
      theme,
      lang,
      proxy_policy: proxyPolicy,
      ai_policy: aiPolicy,
      ai_provider: aiProvider || undefined,
      ai_model: aiModel || undefined,
      ai_base_url: aiBaseUrl || undefined,
      ...(apiKey.trim() ? { ai_api_key: apiKey.trim() } : {}),
      playwright_enabled: playwrightEnabled,
      tray_background: trayBackground,
    });
    setApiKey("");
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleReplayIntro = () => {
    setSettingsOpen(false);
    setShowSplash(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
      style={{ background: "var(--backdrop)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) setSettingsOpen(false);
      }}
      role="dialog"
      aria-modal="true"
      aria-label={t("settings.title")}
    >
      <div className="glass-modal modal-enter w-full max-w-[560px] max-h-[90vh] flex flex-col overflow-hidden">
        <div
          className="px-5 py-4 flex items-center justify-between shrink-0"
          style={{ borderBottom: "1px solid var(--glass-border)" }}
        >
          <h2 className="text-base m-0" style={{ fontWeight: 600 }}>
            {t("settings.title")}
          </h2>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="btn-secondary !h-8 !w-8 !p-0"
            aria-label={t("common.close")}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* Appearance & Replay Intro */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs uppercase tracking-wider m-0" style={{ color: "var(--ink-muted)" }}>
                {t("settings.appearance")}
              </h3>
              <button
                type="button"
                onClick={handleReplayIntro}
                className="btn-secondary !h-7 !px-2.5 !text-xs"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {t("settings.replayIntro")}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs mb-1.5" style={{ color: "var(--ink-muted)" }}>
                  {t("splash.themeLabel")}
                </label>
                <select
                  value={theme}
                  onChange={(e) => setTheme(e.target.value as ThemeOption)}
                  className="glass-input !h-9"
                >
                  <option value="light">{t("theme.light")}</option>
                  <option value="dark">{t("theme.dark")}</option>
                  <option value="system">{t("theme.system")}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs mb-1.5" style={{ color: "var(--ink-muted)" }}>
                  {t("splash.langLabel")}
                </label>
                <select
                  value={lang}
                  onChange={(e) => setLang(e.target.value as LangOption)}
                  className="glass-input !h-9"
                >
                  <option value="tr">{t("lang.tr")}</option>
                  <option value="en">{t("lang.en")}</option>
                  <option value="system">{t("lang.system")}</option>
                </select>
              </div>
            </div>
          </section>

          {/* AI Section */}
          <section
            className="space-y-3 pt-4"
            style={{ borderTop: "1px solid var(--glass-border)" }}
          >
            <h3 className="text-xs uppercase tracking-wider m-0" style={{ color: "var(--ink-muted)" }}>
              {t("settings.aiSection")}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs mb-1.5" style={{ color: "var(--ink-muted)" }}>
                  AI Policy
                </label>
                <select
                  value={aiPolicy}
                  onChange={(e) => setAiPolicy(e.target.value as AiPolicy)}
                  className="glass-input !h-9"
                >
                  <option value="balanced">Balanced (Approve Actions)</option>
                  <option value="read_only">Read-Only</option>
                  <option value="autonomous">Autonomous</option>
                </select>
              </div>
              <div>
                <label className="block text-xs mb-1.5" style={{ color: "var(--ink-muted)" }}>
                  Provider
                </label>
                <input
                  type="text"
                  value={aiProvider}
                  onChange={(e) => setAiProvider(e.target.value)}
                  placeholder="claude / codex / openai / ollama"
                  className="glass-input !h-9"
                />
              </div>
              <div>
                <label className="block text-xs mb-1.5" style={{ color: "var(--ink-muted)" }}>
                  Model
                </label>
                <input
                  type="text"
                  value={aiModel}
                  onChange={(e) => setAiModel(e.target.value)}
                  placeholder="gpt-4.1-mini / claude-sonnet-4"
                  className="glass-input !h-9"
                />
              </div>
              <div>
                <label className="block text-xs mb-1.5" style={{ color: "var(--ink-muted)" }}>
                  Base URL
                </label>
                <input
                  type="text"
                  value={aiBaseUrl}
                  onChange={(e) => setAiBaseUrl(e.target.value)}
                  placeholder="https://api.openai.com/v1"
                  className="glass-input !h-9"
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs" style={{ color: "var(--ink-muted)" }}>
                  {t("settings.apiKey")}
                </label>
                {settings.has_api_key && (
                  <span
                    className="glass-pill text-[11px]"
                    style={{ background: "var(--safe-bg)", color: "var(--safe)" }}
                  >
                    {t("settings.apiKeySet")}
                  </span>
                )}
              </div>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-..."
                className="glass-input !h-9"
                autoComplete="off"
              />
            </div>
          </section>

          {/* Guard, Docker, Playwright & Tray */}
          <section
            className="space-y-3 pt-4"
            style={{ borderTop: "1px solid var(--glass-border)" }}
          >
            <h3 className="text-xs uppercase tracking-wider m-0" style={{ color: "var(--ink-muted)" }}>
              {t("settings.guardSection")}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-xs mb-1.5" style={{ color: "var(--ink-muted)" }}>
                  {t("guard.policy")}
                </label>
                <select
                  value={proxyPolicy}
                  onChange={(e) => setProxyPolicy(e.target.value as ProxyPolicy)}
                  className="glass-input !h-9"
                >
                  <option value="enforce">Enforce</option>
                  <option value="audit">Audit</option>
                  <option value="strict">Strict</option>
                </select>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-[14px] px-3 h-9" style={{ background: "var(--bg-subtle)", boxShadow: "inset 0 0 0 1px var(--glass-border)" }}>
                <span className="text-xs truncate">
                  Docker: {docker?.available ? t("topbar.dockerReady") : t("topbar.dockerOff")}
                </span>
                <button
                  type="button"
                  onClick={() => void refreshDocker(true)}
                  className="bg-transparent border-0 p-1 cursor-pointer"
                  style={{ color: "var(--ink-muted)" }}
                  aria-label="Refresh Docker"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${dockerChecking ? "animate-spin" : ""}`} />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between py-1.5">
              <div>
                <div className="text-xs" style={{ fontWeight: 550 }}>Playwright Web Research</div>
                <div className="text-[11.5px]" style={{ color: "var(--ink-muted)" }}>
                  Headless browser fallback for JS-rendered MCP docs
                </div>
              </div>
              <ToggleSwitch
                checked={playwrightEnabled}
                onChange={setPlaywrightEnabled}
                label="Playwright Web Research"
              />
            </div>

            <div className="flex items-center justify-between py-1.5">
              <div>
                <div className="text-xs" style={{ fontWeight: 550 }}>System Tray Background Mode</div>
                <div className="text-[11.5px]" style={{ color: "var(--ink-muted)" }}>
                  Keep Live Guard active when closing the desktop window
                </div>
              </div>
              <ToggleSwitch
                checked={trayBackground}
                onChange={setTrayBackground}
                label="System Tray Background Mode"
              />
            </div>
          </section>
        </div>

        <div
          className="px-5 py-3.5 flex items-center justify-between shrink-0"
          style={{ borderTop: "1px solid var(--glass-border)" }}
        >
          <span className="text-xs" style={{ color: "var(--safe)" }}>
            {savedNotice ? (
              <span className="inline-flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                {t("settings.saved")}
              </span>
            ) : (
              ""
            )}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="btn-secondary"
            >
              {t("common.close")}
            </button>
            <button type="button" onClick={() => void handleSave()} className="btn-primary">
              {t("settings.save")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
