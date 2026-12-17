import { useEffect, useState } from "react";
import { Check, RefreshCw, Sparkles, X } from "lucide-react";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { AiPolicy, LangOption, ProxyPolicy, ThemeOption } from "../../lib/types";
import { ToggleSwitch } from "../ui/GlassPrimitives";
import { ThemePickerCards } from "../ui/ThemePickerCards";
import { FlagIcon, SUPPORTED_LANGUAGES } from "../ui/FlagIcons";
import { AiProviderSection } from "../settings/AiProviderSection";

export function SettingsModal() {
  const {
    settings,
    resolvedLang,
    settingsOpen,
    setSettingsOpen,
    updateSettings,
    setThemePreview,
    setLangPreview,
    setShowSplash,
    docker,
    dockerChecking,
    refreshDocker,
    t,
  } = useApp();
  const { refreshAiProviders } = useDataCache();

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
    void refreshAiProviders();
  }, [settingsOpen, settings, refreshAiProviders]);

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
    void refreshAiProviders();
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
      <div className="glass-modal modal-enter w-full max-w-[620px] max-h-[90vh] flex flex-col overflow-hidden">
        <div
          className="px-5 py-3.5 flex items-center justify-between shrink-0"
          style={{ borderBottom: "1px solid var(--hairline)" }}
        >
          <h2 className="text-[15px] m-0" style={{ fontWeight: 600 }}>
            {t("settings.title")}
          </h2>
          <button
            type="button"
            onClick={() => setSettingsOpen(false)}
            className="btn-secondary !h-7 !w-7 !p-0"
            aria-label={t("common.close")}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* Appearance (macOS Visual Desktop Cards) & Flag Language */}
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

            <ThemePickerCards
              compact
              value={theme}
              onChange={(next) => {
                setTheme(next);
                setThemePreview(next);
              }}
            />

            <div className="grid grid-cols-3 gap-2">
              {SUPPORTED_LANGUAGES.map((entry) => {
                const active = lang === entry.code;
                return (
                  <button
                    key={entry.code}
                    type="button"
                    onClick={() => {
                      setLang(entry.code);
                      setLangPreview(entry.code);
                    }}
                    className="flex items-center justify-center gap-2 py-2 px-2.5 rounded-[10px] text-xs border-0 cursor-pointer"
                    style={{
                      background: active ? "var(--accent-soft)" : "var(--chip-bg)",
                      color: active ? "var(--accent-ink)" : "var(--ink-primary)",
                      boxShadow: active
                        ? "inset 0 0 0 1.5px var(--system-blue)"
                        : "inset 0 0 0 1px var(--hairline)",
                      fontWeight: active ? 600 : 500,
                    }}
                  >
                    <FlagIcon code={entry.code} size={15} />
                    <span>{resolvedLang === "tr" ? entry.labelTr : entry.labelEn}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Rich AI Provider Selector (Local CLI | Ollama | API) */}
          <AiProviderSection
            aiPolicy={aiPolicy}
            setAiPolicy={setAiPolicy}
            aiProvider={aiProvider}
            setAiProvider={setAiProvider}
            aiModel={aiModel}
            setAiModel={setAiModel}
            aiBaseUrl={aiBaseUrl}
            setAiBaseUrl={setAiBaseUrl}
            apiKey={apiKey}
            setApiKey={setApiKey}
            hasApiKey={Boolean(settings.has_api_key)}
          />

          {/* Guard, Docker, Playwright & Tray */}
          <section
            className="space-y-3 pt-4"
            style={{ borderTop: "1px solid var(--hairline)" }}
          >
            <h3 className="text-xs uppercase tracking-wider m-0" style={{ color: "var(--ink-muted)" }}>
              {t("settings.guardSection")}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-[11px] mb-1" style={{ color: "var(--ink-muted)" }}>
                  {t("guard.policy")}
                </label>
                <select
                  value={proxyPolicy}
                  onChange={(e) => setProxyPolicy(e.target.value as ProxyPolicy)}
                  className="glass-input !h-8 !text-xs"
                >
                  <option value="enforce">Enforce</option>
                  <option value="audit">Audit</option>
                  <option value="strict">Strict</option>
                </select>
              </div>
              <div
                className="flex items-center justify-between gap-2 rounded-[10px] px-3 h-8"
                style={{ background: "var(--bg-subtle)", boxShadow: "inset 0 0 0 1px var(--hairline)" }}
              >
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

            <div className="flex items-center justify-between py-1">
              <div>
                <div className="text-xs" style={{ fontWeight: 500 }}>Playwright Web Research</div>
                <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                  Headless browser fallback for JS-rendered MCP docs
                </div>
              </div>
              <ToggleSwitch
                checked={playwrightEnabled}
                onChange={setPlaywrightEnabled}
                label="Playwright Web Research"
              />
            </div>

            <div className="flex items-center justify-between py-1">
              <div>
                <div className="text-xs" style={{ fontWeight: 500 }}>System Tray Background Mode</div>
                <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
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
          className="px-5 py-3 flex items-center justify-between shrink-0"
          style={{ borderTop: "1px solid var(--hairline)" }}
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
            <button type="button" onClick={() => setSettingsOpen(false)} className="btn-secondary">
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
