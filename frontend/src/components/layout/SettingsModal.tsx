import { useEffect, useMemo, useRef, useState } from "react";
import { Bot, Cpu, Palette, Search, Settings2, Shield } from "lucide-react";
import { Dialog, DialogHeader, Divider, Text, TextInput } from "@astryxdesign/core";
import { useApp } from "../../lib/theme";
import { APP_VERSION_TAG } from "../../lib/version";
import { useDataCache } from "../../lib/dataCache";
import { MacSquircleIcon, type SquircleTone } from "../ui/Primitives";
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
  tone: SquircleTone;
}> = [
  {
    id: "general",
    labelEn: "General",
    labelTr: "Genel",
    descEn: "Language, updates, legal docs, and welcome flow.",
    descTr: "Dil, güncellemeler, yasal belgeler ve karşılama akışı.",
    keywords: "general language dil updates guncellemeler replay legal privacy terms",
    icon: Settings2,
    tone: "slate",
  },
  {
    id: "appearance",
    labelEn: "Appearance",
    labelTr: "Görünüm",
    descEn: "Theme mode, UI scale, language, and reduced motion.",
    descTr: "Tema modu, arayüz ölçeği, dil ve azaltılmış hareket.",
    keywords: "appearance gorunum theme tema dark light system amoled scale font motion hareket",
    icon: Palette,
    tone: "blue",
  },
  {
    id: "ai",
    labelEn: "AI Copilot",
    labelTr: "AI Copilot",
    descEn: "Connect local CLI, Ollama, or cloud API providers.",
    descTr: "Yerel CLI, Ollama veya bulut API sağlayıcılarını bağlayın.",
    keywords: "ai copilot models claude codex gemini agy ollama openai anthropic groq api key policy",
    icon: Bot,
    tone: "violet",
  },
  {
    id: "guard",
    labelEn: "Live Guard",
    labelTr: "Canlı Koruma",
    descEn: "Protection policy, DLP redaction, sound alerts, and tray mode.",
    descTr: "Koruma ilkesi, DLP maskeleme, sesli uyarı ve tepsi modu.",
    keywords: "guard koruma proxy enforce audit strict hitl dlp sound bildirim ses tray",
    icon: Shield,
    tone: "emerald",
  },
  {
    id: "environment",
    labelEn: "Environment",
    labelTr: "Ortam",
    descEn: "Docker Honeypot, Playwright browser checks, and skills cache.",
    descTr: "Docker Honeypot, Playwright tarayıcı denetimi ve skill önbelleği.",
    keywords: "environment ortam docker honeypot playwright cache skills",
    icon: Cpu,
    tone: "amber",
  },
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
      if (settingsTab === "updates") {
        setActiveTab("general");
      } else if (settingsTab && CATEGORIES.some((c) => c.id === settingsTab)) {
        setActiveTab(settingsTab as SettingsTab);
      }
      void refreshAiProviders();
    }
  }, [settingsOpen, settingsTab, refreshAiProviders]);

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

  const tr = resolvedLang === "tr";
  const currentMeta = CATEGORIES.find((c) => c.id === activeTab) ?? CATEGORIES[0];

  const handleOpenChange = (isOpen: boolean) => {
    setSettingsOpen(isOpen);
  };

  return (
    <Dialog
      isOpen={settingsOpen}
      onOpenChange={handleOpenChange}
      width="min(840px, 95vw)"
      maxHeight="86dvh"
      padding={0}
      purpose="info"
    >
      <div
        className="flex flex-col sm:flex-row overflow-hidden"
        style={{ height: "min(620px, 86dvh)" }}
        data-testid="settings-modal"
      >
        <aside
          className="sm:w-[228px] shrink-0 p-3 flex flex-col justify-between gap-3"
          style={{
            background: "var(--bg-sidebar)",
            borderRight: "1px solid var(--border)",
          }}
        >
          <div className="space-y-3">
            <TextInput
              type="search"
              label={t("settings.searchPlaceholder")}
              isLabelHidden
              size="sm"
              startIcon={<Search className="w-3.5 h-3.5" />}
              value={search}
              onChange={(val) => setSearch(val)}
              placeholder={t("settings.searchPlaceholder")}
              hasClear
              width="100%"
              data-testid="settings-search-input"
            />

            <nav
              className="flex sm:flex-col gap-1 overflow-x-auto sm:overflow-visible mac-scroll"
              aria-label={t("settings.title")}
            >
              {filteredCategories.map(({ id, labelEn, labelTr, icon, tone }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`sidebar-item shrink-0 sm:shrink ${active ? "is-active" : ""}`}
                    style={{
                      borderRadius: "var(--r-sm)",
                      background: active ? "var(--surface)" : "transparent",
                      border: active ? "1px solid var(--border)" : "1px solid transparent",
                    }}
                    data-testid={`settings-cat-${id}`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <MacSquircleIcon icon={icon} tone={tone} size={20} />
                      <span className="truncate">{tr ? labelTr : labelEn}</span>
                    </span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="hidden sm:block space-y-2 px-1">
            <Divider />
            <Text type="supporting" color="secondary" display="block" className="px-1">
              ToolLens {APP_VERSION_TAG}
            </Text>
          </div>
        </aside>

        <div className="flex-1 min-w-0 flex flex-col min-h-0" style={{ background: "var(--surface)" }}>
          <div className="px-5 pt-5 pb-4 shrink-0 border-b border-[var(--border)]">
            <DialogHeader
              title={tr ? currentMeta.labelTr : currentMeta.labelEn}
              subtitle={tr ? currentMeta.descTr : currentMeta.descEn}
              onOpenChange={handleOpenChange}
            />
          </div>

          <div className="flex-1 overflow-y-auto mac-scroll p-5 space-y-5 min-w-0">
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
    </Dialog>
  );
}
