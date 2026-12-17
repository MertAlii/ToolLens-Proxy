import { useEffect, useMemo, useRef, useState } from "react";
import { Bot, Cpu, Palette, Search, Settings2, Shield, X } from "lucide-react";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import { GeneralSection } from "../settings/GeneralSection";
import { AppearanceSection } from "../settings/AppearanceSection";
import { AiProviderSection } from "../settings/AiProviderSection";
import { GuardSection } from "../settings/GuardSection";
import { EnvironmentSection } from "../settings/EnvironmentSection";

type SettingsTab = "general" | "appearance" | "ai" | "guard" | "environment";

const CATEGORIES: Array<{
  id: SettingsTab;
  labelEn: string;
  labelTr: string;
  descEn: string;
  descTr: string;
  keywords: string;
  icon: typeof Settings2;
}> = [
  { id: "general", labelEn: "General", labelTr: "Genel", descEn: "Language, updates, and onboarding.", descTr: "Dil, güncellemeler ve karşılama.", keywords: "general language dil updates guncelleme replay", icon: Settings2 },
  { id: "appearance", labelEn: "Appearance", labelTr: "Görünüm", descEn: "Choose how ToolLens looks.", descTr: "ToolLens'in nasıl görüneceğini seçin.", keywords: "appearance gorunum theme tema dark light auto amoled font yazi boyutu motion hareket", icon: Palette },
  { id: "ai", labelEn: "Copilot & Models", labelTr: "Copilot ve modeller", descEn: "Connect local CLI, Ollama, or API models.", descTr: "Yerel CLI, Ollama veya API sağlayıcılarını bağlayın.", keywords: "ai copilot models claude codex gemini agy ollama openai anthropic api key policy", icon: Bot },
  { id: "guard", labelEn: "Guard & Proxy", labelTr: "Koruma ve proxy", descEn: "Protection mode and background tray.", descTr: "Koruma modu ve arka plan tepsisi.", keywords: "guard koruma proxy enforce audit strict tray", icon: Shield },
  { id: "environment", labelEn: "Environment", labelTr: "Ortam", descEn: "Docker Honeypot, Playwright, and cache.", descTr: "Docker Honeypot, Playwright ve önbellek.", keywords: "environment ortam docker honeypot playwright cache skills", icon: Cpu },
];

export function SettingsModal() {
  const {
    settings,
    resolvedLang,
    settingsOpen,
    setSettingsOpen,
    settingsTab,
    setThemePreview,
    updateSettings,
    setShowSplash,
    t,
  } = useApp();
  const { refreshAiProviders } = useDataCache();
  const wasOpenRef = useRef(false);

  const [activeTab, setActiveTab] = useState<SettingsTab>("general");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!settingsOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      setSearch("");
      if (settingsTab && CATEGORIES.some((c) => c.id === settingsTab)) {
        setActiveTab(settingsTab as SettingsTab);
      }
      void refreshAiProviders();
    }
  }, [settingsOpen, settingsTab, refreshAiProviders]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSettingsOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [settingsOpen, setSettingsOpen]);

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return CATEGORIES;
    return CATEGORIES.filter(
      (c) => c.labelEn.toLowerCase().includes(q) || c.labelTr.toLowerCase().includes(q) || c.keywords.includes(q),
    );
  }, [search]);

  useEffect(() => {
    if (filteredCategories.length > 0 && !filteredCategories.some((c) => c.id === activeTab)) {
      setActiveTab(filteredCategories[0].id);
    }
  }, [filteredCategories, activeTab]);

  if (!settingsOpen) return null;

  const tr = resolvedLang === "tr";
  const currentMeta = CATEGORIES.find((c) => c.id === activeTab) ?? CATEGORIES[0];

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
        className="tl-modal modal-enter flex flex-col sm:flex-row overflow-hidden"
        style={{ width: "min(760px, 94vw)", height: "min(560px, 86vh)" }}
      >
        <aside
          className="sm:w-[216px] shrink-0 p-3 flex flex-col justify-between gap-3"
          style={{ background: "var(--bg)", borderRight: "1px solid var(--border)" }}
        >
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: "var(--muted)" }} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("settings.searchPlaceholder")}
                className="field !h-8 !pl-8"
                data-testid="settings-search-input"
              />
            </div>

            <nav className="flex sm:flex-col gap-0.5 overflow-x-auto sm:overflow-visible" aria-label="Settings Categories">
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
          </div>

          <div className="hidden sm:block px-2 pt-2" style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>
            ToolLens 1.3.0
          </div>
        </aside>

        <div className="flex-1 min-w-0 flex flex-col min-h-0" style={{ background: "var(--surface)" }}>
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="m-0" style={{ fontSize: "var(--text-page)", fontWeight: 600, color: "var(--fg)" }}>
                  {tr ? currentMeta.labelTr : currentMeta.labelEn}
                </h2>
                <p className="m-0 mt-1" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
                  {tr ? currentMeta.descTr : currentMeta.descEn}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="btn-ghost !h-7 !w-7 !p-0 shrink-0"
                aria-label={t("common.close")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeTab === "general" && (
              <GeneralSection
                onReplayIntro={() => {
                  setSettingsOpen(false);
                  setShowSplash(true);
                }}
              />
            )}

            {activeTab === "appearance" && (
              <AppearanceSection
                theme={settings.theme}
                onThemeChange={(next) => {
                  setThemePreview(next);
                  void updateSettings({ theme: next });
                }}
              />
            )}

            {activeTab === "ai" && <AiProviderSection />}
            {activeTab === "guard" && <GuardSection />}
            {activeTab === "environment" && <EnvironmentSection />}
          </div>
        </div>
      </div>
    </div>
  );
}
