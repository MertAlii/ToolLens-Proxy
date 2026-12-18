import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { AiPolicy, AiProviderInfo, AiTestResult } from "../../lib/types";
import { MacSegmented } from "../ui/MacSegmented";
import { MacSelect } from "../ui/MacSelect";
import { ClientIcon, SettingRow } from "../ui/Primitives";
import { AgentThinkingOrb } from "../libraries/AgentThinkingOrb";
import { ProviderRow } from "./ProviderRow";

const CLI_IDS = ["agy", "claude", "codex", "gemini"] as const;
const API_PRESETS = [
  { id: "openai", label: "OpenAI", defaultModel: "gpt-4.1-mini", defaultUrl: "https://api.openai.com/v1" },
  { id: "anthropic", label: "Anthropic", defaultModel: "claude-sonnet-4-20250514", defaultUrl: "https://api.anthropic.com/v1/messages" },
  { id: "gemini_api", label: "Gemini API", defaultModel: "gemini-2.5-flash", defaultUrl: "https://generativelanguage.googleapis.com/v1beta" },
  { id: "custom_openai", label: "Custom OpenAI", defaultModel: "", defaultUrl: "" },
] as const;

export function AiProviderSection() {
  const { settings, updateSettings, resolvedLang, t } = useApp();
  const { aiProviders, refreshAiProviders } = useDataCache();
  const tr = resolvedLang === "tr";

  const initialCat = settings.ai_provider === "ollama" ? "ollama" : API_PRESETS.some((p) => p.id === settings.ai_provider) ? "api" : "cli";
  const [category, setCategory] = useState<"cli" | "ollama" | "api">(initialCat);
  const [aiModel, setAiModel] = useState(settings.ai_model || "");
  const [aiBaseUrl, setAiBaseUrl] = useState(settings.ai_base_url || "");
  const [apiKey, setApiKey] = useState("");
  const [testingId, setTestingId] = useState<string | null>(null);
  const [savingKey, setSavingKey] = useState(false);
  const [testResults, setTestResults] = useState<Record<string, AiTestResult>>({});
  const [refreshing, setRefreshing] = useState(false);

  const findProvider = (name: string): AiProviderInfo | undefined =>
    aiProviders.find((p) => p.name.toLowerCase() === name.toLowerCase());
  const ollamaInfo = findProvider("ollama");
  const ollamaModels = ollamaInfo?.models ?? [];
  const activeProvider = settings.ai_provider || "";

  const selectProvider = (id: string, model?: string, baseUrl?: string) =>
    void updateSettings({
      ai_provider: id,
      ...(model !== undefined ? { ai_model: model } : {}),
      ...(baseUrl !== undefined ? { ai_base_url: baseUrl } : {}),
    });

  const handleTest = async (providerName: string, overrideModel?: string) => {
    setTestingId(providerName);
    try {
      const res = await api.aiTest({
        provider: providerName,
        model: overrideModel || aiModel || undefined,
        base_url: aiBaseUrl || undefined,
        api_key: apiKey.trim() || undefined,
      });
      setTestResults((prev) => ({ ...prev, [providerName]: res }));
      if (providerName === "ollama" && res.models?.length) void refreshAiProviders();
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [providerName]: { ok: false, provider: providerName, latency_ms: 0, message: err instanceof Error ? err.message : String(err) },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleSaveApiConfig = async () => {
    setSavingKey(true);
    try {
      await updateSettings({
        ai_provider: activeProvider || "openai",
        ai_model: aiModel || undefined,
        ai_base_url: aiBaseUrl || undefined,
        ...(apiKey.trim() ? { ai_api_key: apiKey.trim() } : {}),
      });
      setApiKey("");
      void refreshAiProviders();
    } finally {
      setSavingKey(false);
    }
  };

  return (
    <div className="space-y-4">
      <MacSegmented
        value={category}
        onChange={setCategory}
        ariaLabel={t("settings.aiSection")}
        options={[
          { value: "cli", label: t("ai.cat.cli") },
          { value: "ollama", label: t("ai.cat.ollama") },
          { value: "api", label: t("ai.cat.api") },
        ]}
      />

      {category === "cli" && (
        <div className="list-group overflow-hidden">
          {CLI_IDS.map((id) => {
            const info = findProvider(id);
            return (
              <ProviderRow
                key={id}
                id={id}
                label={info?.label || id.toUpperCase()}
                subtitle={info?.binary_path || info?.target || (info?.available ? "PATH" : tr ? "Bulunamadı" : "Not found")}
                available={Boolean(info?.available)}
                selected={activeProvider === id}
                testing={testingId === id}
                testResult={testResults[id]}
                onTest={() => void handleTest(id)}
                onSelect={() => {
                  setAiModel("");
                  setAiBaseUrl("");
                  selectProvider(id, "", "");
                }}
              />
            );
          })}
        </div>
      )}

      {category === "ollama" && (
        <div className="list-group overflow-hidden">
          <div className="setting-row flex-wrap gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <ClientIcon name="ollama" size={16} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      background: (testResults.ollama ? testResults.ollama.ok : Boolean(ollamaInfo?.daemon_running || ollamaInfo?.available))
                        ? "#22c55e"
                        : "#ef4444",
                    }}
                  />
                  <span className="text-[13px] font-medium text-[var(--fg)]">Ollama</span>
                  {testResults.ollama && (
                    <span className="text-[11px] font-mono" style={{ color: testResults.ollama.ok ? "#22c55e" : "#ef4444" }}>
                      {testResults.ollama.ok ? `✓ ${Math.round(testResults.ollama.latency_ms)}ms` : tr ? "Hata" : "Failed"}
                    </span>
                  )}
                </div>
                <div className="truncate mt-0.5 text-[12px] text-[var(--muted)]">
                  {testResults.ollama?.message || (ollamaInfo?.daemon_running ? "Daemon running" : "Local daemon")}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={refreshing}
                onClick={async () => { setRefreshing(true); await refreshAiProviders(); setRefreshing(false); }}
                className="btn-ghost !h-7 !px-2 text-[12px]"
              >
                <RefreshCw className={`w-3 h-3 ${refreshing ? "animate-spin" : ""}`} />
                {t("ai.refreshModels")}
              </button>
              <button
                type="button"
                disabled={testingId === "ollama"}
                onClick={() => { selectProvider("ollama"); void handleTest("ollama"); }}
                className="btn-secondary !h-7 !px-2.5 text-[12px]"
                data-testid="provider-test-ollama"
              >
                {testingId === "ollama" && <AgentThinkingOrb mode="thinking" size={20} />}
                {t("ai.test")}
              </button>
            </div>
          </div>
          <SettingRow
            title="Model"
            control={
              ollamaModels.length > 0 ? (
                <MacSelect
                  value={aiModel || ollamaInfo?.model || ollamaModels[0]}
                  onChange={(val) => { setAiModel(val); selectProvider("ollama", val); }}
                  ariaLabel="Ollama model"
                  options={ollamaModels.map((m) => ({ value: m, label: m }))}
                />
              ) : (
                <input type="text" value={aiModel} onChange={(e) => setAiModel(e.target.value)} onBlur={() => selectProvider("ollama", aiModel)} placeholder="qwen2.5-coder:7b" className="field !h-8 w-[180px]" />
              )
            }
          />
          <SettingRow
            title="Host URL"
            control={<input type="text" value={aiBaseUrl} onChange={(e) => setAiBaseUrl(e.target.value)} onBlur={() => selectProvider("ollama", undefined, aiBaseUrl)} placeholder="http://127.0.0.1:11434" className="field !h-8 w-[210px]" style={{ fontFamily: "var(--font-mono)" }} />}
          />
        </div>
      )}

      {category === "api" && (
        <div className="space-y-3">
          <div className="list-group overflow-hidden">
            {API_PRESETS.map((preset) => (
              <ProviderRow
                key={preset.id}
                id={preset.id.replace("_api", "")}
                label={preset.label}
                subtitle={preset.defaultUrl || (tr ? "Özel OpenAI uyumlu uç nokta" : "Custom OpenAI-compatible endpoint")}
                available={Boolean(findProvider(preset.id)?.available)}
                selected={activeProvider === preset.id}
                testing={testingId === preset.id}
                testResult={testResults[preset.id]}
                onTest={() => void handleTest(preset.id)}
                onSelect={() => {
                  const nextModel = preset.defaultModel;
                  const nextUrl = preset.defaultUrl;
                  setAiModel(nextModel);
                  setAiBaseUrl(nextUrl);
                  selectProvider(preset.id, nextModel, nextUrl);
                }}
              />
            ))}
          </div>

          <div className="list-group overflow-hidden">
            <SettingRow title="Model" control={<input type="text" value={aiModel} onChange={(e) => setAiModel(e.target.value)} placeholder="gpt-4.1-mini" className="field !h-8 w-[210px]" />} />
            <SettingRow title="Base URL" control={<input type="text" value={aiBaseUrl} onChange={(e) => setAiBaseUrl(e.target.value)} placeholder="https://api.openai.com/v1" className="field !h-8 w-[210px]" style={{ fontFamily: "var(--font-mono)" }} />} />
            <SettingRow
              title={t("settings.apiKey")}
              description={settings.has_api_key ? t("settings.apiKeySet") : undefined}
              control={
                <div className="flex items-center gap-1.5">
                  <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="sk-..." className="field !h-8 w-[160px]" autoComplete="off" />
                  <button type="button" disabled={savingKey} onClick={() => void handleSaveApiConfig()} className="btn-ghost !h-8 !px-2" style={{ color: "var(--accent)", fontSize: "var(--text-meta)" }}>
                    {savingKey ? "..." : t("settings.save")}
                  </button>
                  <button type="button" disabled={testingId === (activeProvider || "openai")} onClick={() => void handleTest(activeProvider || "openai")} className="btn-ghost !h-8 !px-2" style={{ fontSize: "var(--text-meta)" }}>
                    {testingId === (activeProvider || "openai") && <AgentThinkingOrb mode="thinking" size={20} />}
                    {t("ai.test")}
                  </button>
                </div>
              }
            />
          </div>
        </div>
      )}

      <div className="list-group overflow-hidden">
        <SettingRow
          title={t("settings.aiPolicy")}
          control={
            <MacSelect<AiPolicy>
              value={settings.ai_policy}
              onChange={(ai_policy) => void updateSettings({ ai_policy })}
              ariaLabel={t("settings.aiPolicy")}
              options={[
                { value: "balanced", label: tr ? "Dengeli (Onaylı)" : "Balanced (Confirm)" },
                { value: "read_only", label: tr ? "Salt okunur" : "Read-Only" },
                { value: "autonomous", label: tr ? "Otonom" : "Autonomous" },
              ]}
            />
          }
        />
      </div>
    </div>
  );
}
