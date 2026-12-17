import { useEffect, useMemo, useState } from "react";
import {
  Bot,
  Check,
  Cpu,
  Palette,
  RefreshCw,
  Search,
  Settings2,
  Shield,
  Sparkles,
  X,
} from "lucide-react";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { AiPolicy, LangOption, ProxyPolicy, ThemeOption } from "../../lib/types";
import { ToggleSwitch } from "../ui/GlassPrimitives";
import { ThemePickerCards } from "../ui/ThemePickerCards";
import { FlagIcon, SUPPORTED_LANGUAGES } from "../ui/FlagIcons";
import { AiProviderSection } from "../settings/AiProviderSection";

type SettingsTab = "general" | "appearance" | "ai" | "guard" | "environment";

const CATEGORIES: Array<{
  id: SettingsTab;
  labelEn: string;
  labelTr: string;
  keywords: string;
  icon: typeof Settings2;
}> = [
  { id: "general", labelEn: "General", labelTr: "Genel", keywords: "general language dil turkce english replay intro welcome onboarding", icon: Settings2 },
  { id: "appearance", labelEn: "Appearance", labelTr: "Görünüm", keywords: "appearance theme dark light auto amoled color mode", icon: Palette },
  { id: "ai", labelEn: "AI & Models", labelTr: "AI & Modeller", keywords: "ai models copilot cli claude codex gemini agy ollama openai anthropic api key policy", icon: Bot },
  { id: "guard", labelEn: "Guard & Proxy", labelTr: "Koruma & Proxy", keywords: "guard proxy policy enforce audit strict tray background desktop", icon: Shield },
  { id: "environment", labelEn: "Environment", labelTr: "Ortam", keywords: "environment docker honeypot playwright browser cache skills", icon: Cpu },
];

const TAB_META: Record<SettingsTab, [string, string, string, string]> = {
  general: ["General", "Genel", "Configure interface language and onboarding preferences.", "Arayüz dilini ve başlangıç deneyimini yapılandırın."],
  appearance: ["Appearance", "Görünüm", "Choose crisp Light or pitch-black AMOLED Dark mode.", "Açık Seline veya Pitch AMOLED Koyu temayı seçin."],
  ai: ["AI & Models", "AI & Modeller", "Connect local CLI agents, Ollama models, or cloud API keys.", "Yerel CLI, Ollama veya bulut API sağlayıcılarını bağlayın."],
  guard: ["Guard & Proxy", "Koruma & Proxy", "Control MCP proxy enforcement policy and background tray mode.", "MCP proxy engelleme politikasını ve arka plan korumasını ayarlayın."],
  environment: ["Environment", "Ortam", "Manage Docker Honeypot, Playwright browser, and local caches.", "Docker Honeypot, Playwright ve önbellek ayarlarını yönetin."],
};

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
  const { refreshAiProviders, refreshSkills, skillsBusy } = useDataCache();

  const [activeTab, setActiveTab] = useState<SettingsTab>("general");
  const [search, setSearch] = useState("");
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
    setSearch("");
    void refreshAiProviders();
  }, [settingsOpen, settings, refreshAiProviders]);

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return CATEGORIES;
    return CATEGORIES.filter(
      (c) =>
        c.labelEn.toLowerCase().includes(q) ||
        c.labelTr.toLowerCase().includes(q) ||
        c.keywords.includes(q),
    );
  }, [search]);

  useEffect(() => {
    if (filteredCategories.length > 0 && !filteredCategories.some((c) => c.id === activeTab)) {
      setActiveTab(filteredCategories[0].id);
    }
  }, [filteredCategories, activeTab]);

  if (!settingsOpen) return null;

  const tr = resolvedLang === "tr";

  const handleSave = async () => {
    await updateSettings({
      theme, lang, proxy_policy: proxyPolicy, ai_policy: aiPolicy,
      ai_provider: aiProvider || undefined, ai_model: aiModel || undefined,
      ai_base_url: aiBaseUrl || undefined, ...(apiKey.trim() ? { ai_api_key: apiKey.trim() } : {}),
      playwright_enabled: playwrightEnabled, tray_background: trayBackground,
    });
    setApiKey("");
    void refreshAiProviders();
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      style={{ background: "var(--backdrop)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) setSettingsOpen(false);
      }}
      role="dialog"
      aria-modal="true"
      aria-label={t("settings.title")}
      data-testid="settings-modal"
    >
      <div
        className="glass-modal modal-enter flex flex-col sm:flex-row overflow-hidden"
        style={{ width: "min(860px, 94vw)", height: "min(640px, 86vh)" }}
      >
        {/* Left Navigation Sidebar (216px — exact Antigravity Settings layout) */}
        <aside
          className="sm:w-[216px] shrink-0 p-3 flex flex-col gap-3"
          style={{
            background: "var(--bg-sidebar)",
            borderBottom: "1px solid var(--border)",
            borderRight: "1px solid var(--border)",
          }}
        >
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--ink-muted)" }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tr ? "Ayarlarda ara..." : "Search settings"}
              className="glass-input !h-8 !pl-8 !text-xs"
              data-testid="settings-search-input"
            />
          </div>

          <nav className="flex sm:flex-col gap-1 overflow-x-auto sm:overflow-visible" aria-label="Settings Categories">
            {filteredCategories.map(({ id, labelEn, labelTr, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`sidebar-item shrink-0 sm:shrink ${active ? "is-active" : ""}`}
                  data-testid={`settings-cat-${id}`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{tr ? labelTr : labelEn}</span>
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Detail Pane */}
        <div className="flex-1 min-w-0 flex flex-col min-h-0" style={{ background: "var(--bg-panel)" }}>
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
            {/* Top Close Button Row */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[20px] leading-tight m-0" style={{ fontWeight: 600 }}>
                  {tr ? TAB_META[activeTab][1] : TAB_META[activeTab][0]}
                </h2>
                <p className="text-xs m-0 mt-1" style={{ color: "var(--ink-secondary)" }}>
                  {tr ? TAB_META[activeTab][3] : TAB_META[activeTab][2]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="btn-secondary !h-7 !w-7 !p-0 shrink-0"
                aria-label={t("common.close")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Category 1: General */}
            {activeTab === "general" && (
              <div className="space-y-4">
                <div>
                  <div className="text-xs mb-2" style={{ color: "var(--ink-secondary)", fontWeight: 500 }}>
                    {t("splash.langLabel")}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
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
                          className={`option-card ${active ? "is-selected" : ""}`}
                          data-testid={`settings-lang-${entry.code}`}
                        >
                          <div className="flex items-center gap-2">
                            <FlagIcon code={entry.code} size={16} />
                            <span className="text-[13px]" style={{ fontWeight: 600, color: "var(--ink-strong)" }}>
                              {tr ? entry.labelTr : entry.labelEn}
                            </span>
                          </div>
                          <span className="text-[11px]" style={{ color: "var(--ink-secondary)" }}>
                            {entry.code === "system" ? (tr ? "İşletim sistemini izle" : "Match OS language") : entry.short}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-[11px] overflow-hidden" style={{ border: "1px solid var(--border)" }}>
                  <div className="setting-row">
                    <div>
                      <div className="text-[13px]" style={{ fontWeight: 500, color: "var(--ink-strong)" }}>
                        {t("settings.replayIntro")}
                      </div>
                      <div className="text-xs" style={{ color: "var(--ink-secondary)" }}>
                        {tr ? "İlk açılış karşılama kartını tekrar açın." : "Re-open the welcome setup experience."}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsOpen(false);
                        setShowSplash(true);
                      }}
                      className="btn-secondary shrink-0"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {tr ? "Tekrar İzle" : "Replay"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Category 2: Appearance */}
            {activeTab === "appearance" && (
              <div className="space-y-4">
                <ThemePickerCards value={theme} onChange={(next) => { setTheme(next); setThemePreview(next); }} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {([
                    ["light" as const, tr ? "Açık (Seline Beyaz)" : "Light (Crisp Paper)", "#FAFAFA canvas, #FFFFFF cards, 1px hairlines"],
                    ["dark" as const, tr ? "Koyu (AMOLED Siyah)" : "Dark (AMOLED Black)", "#000000 canvas, #111114 panels, high contrast"],
                  ] as const).map(([mode, title, desc]) => (
                    <button key={mode} type="button" onClick={() => { setTheme(mode); setThemePreview(mode); }} className={`option-card ${theme === mode ? "is-selected" : ""}`}>
                      <span className="text-[13px]" style={{ fontWeight: 600, color: "var(--ink-strong)" }}>{title}</span>
                      <span className="text-xs" style={{ color: "var(--ink-secondary)" }}>{desc}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Category 3: AI & Models */}
            {activeTab === "ai" && (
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
            )}

            {/* Category 4: Guard & Proxy */}
            {activeTab === "guard" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {([
                    { id: "enforce" as const, title: "Enforce", descEn: "Block -32099 rug-pull & -32098 injection automatically.", descTr: "-32099 rug-pull ve -32098 enjeksiyonlarını otomatik engeller." },
                    { id: "strict" as const, title: "Strict", descEn: "Zero-trust: block unpinned tools and medium-risk anomalies.", descTr: "Sıfır güven: sabitlenmemiş araçları ve orta riskleri de engeller." },
                    { id: "audit" as const, title: "Audit Only", descEn: "Log threats to Live Guard stream without blocking traffic.", descTr: "Trafiği kesmeden tüm tehditleri canlı akışa kaydeder." },
                  ]).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setProxyPolicy(p.id)}
                      className={`option-card ${proxyPolicy === p.id ? "is-selected" : ""}`}
                    >
                      <span className="text-[13px]" style={{ fontWeight: 600, color: "var(--ink-strong)" }}>
                        {p.title}
                      </span>
                      <span className="text-xs" style={{ color: "var(--ink-secondary)" }}>
                        {tr ? p.descTr : p.descEn}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="rounded-[11px] overflow-hidden" style={{ border: "1px solid var(--border)" }}>
                  <div className="setting-row">
                    <div>
                      <div className="text-[13px]" style={{ fontWeight: 500, color: "var(--ink-strong)" }}>
                        System Tray Background Mode
                      </div>
                      <div className="text-xs" style={{ color: "var(--ink-secondary)" }}>
                        {tr ? "Pencere kapatıldığında Canlı Koruma'yı tepside açık tut." : "Keep Live Guard active in the system tray on window close."}
                      </div>
                    </div>
                    <ToggleSwitch checked={trayBackground} onChange={setTrayBackground} label="System Tray Background Mode" />
                  </div>
                </div>
              </div>
            )}

            {/* Category 5: Environment */}
            {activeTab === "environment" && (
              <div className="rounded-[11px] overflow-hidden divide-y" style={{ border: "1px solid var(--border)", borderColor: "var(--border)" }}>
                <div className="setting-row">
                  <div>
                    <div className="text-[13px]" style={{ fontWeight: 500, color: "var(--ink-strong)" }}>
                      Docker Honeypot Sandbox
                    </div>
                    <div className="text-xs" style={{ color: "var(--ink-secondary)" }}>
                      {docker?.available
                        ? `${t("topbar.dockerReady")}${docker.version ? ` (v${docker.version})` : ""}`
                        : t("topbar.dockerOff")}
                    </div>
                  </div>
                  <button type="button" onClick={() => void refreshDocker(true)} disabled={dockerChecking} className="btn-secondary shrink-0">
                    <RefreshCw className={`w-3.5 h-3.5 ${dockerChecking ? "animate-spin" : ""}`} />
                    {t("splash.checkDocker")}
                  </button>
                </div>

                <div className="setting-row" style={{ borderTop: "1px solid var(--border)" }}>
                  <div>
                    <div className="text-[13px]" style={{ fontWeight: 500, color: "var(--ink-strong)" }}>
                      Playwright Web Research
                    </div>
                    <div className="text-xs" style={{ color: "var(--ink-secondary)" }}>
                      {tr ? "JS ile oluşturulan dokümanlar için başsız tarayıcı yedeği." : "Headless browser fallback for JS-rendered MCP docs."}
                    </div>
                  </div>
                  <ToggleSwitch checked={playwrightEnabled} onChange={setPlaywrightEnabled} label="Playwright Web Research" />
                </div>

                <div className="setting-row" style={{ borderTop: "1px solid var(--border)" }}>
                  <div>
                    <div className="text-[13px]" style={{ fontWeight: 500, color: "var(--ink-strong)" }}>
                      {tr ? "Skills & Eklenti Önbelleğini Yenile" : "Refresh Skills & Plugins Cache"}
                    </div>
                    <div className="text-xs" style={{ color: "var(--ink-secondary)" }}>
                      {tr ? "Tüm yerel skill, hook ve eklentileri sıfırdan yeniden tarar." : "Force a full rescan of all local skills, hooks, and plugins."}
                    </div>
                  </div>
                  <button type="button" onClick={() => void refreshSkills(true)} disabled={skillsBusy} className="btn-secondary shrink-0">
                    <RefreshCw className={`w-3.5 h-3.5 ${skillsBusy ? "animate-spin" : ""}`} />
                    {t("skills.rescan")}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Sticky Footer */}
          <div
            className="px-5 py-3 flex items-center justify-between shrink-0"
            style={{ borderTop: "1px solid var(--border)", background: "var(--bg-sidebar)" }}
          >
            <span className="text-xs" style={{ color: "var(--safe)" }}>
              {savedNotice && (
                <span className="inline-flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  {t("settings.saved")}
                </span>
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
    </div>
  );
}
