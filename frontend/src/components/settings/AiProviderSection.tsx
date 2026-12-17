import { useState } from "react";
import { Check, Loader2, RefreshCw, Zap } from "lucide-react";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { AiPolicy, AiProviderInfo, AiTestResult } from "../../lib/types";
import { ClientIcon } from "../ui/GlassPrimitives";

const CLI_IDS = ["agy", "claude", "codex", "gemini"] as const;
const API_PRESETS = [
  { id: "openai", label: "OpenAI", defaultModel: "gpt-4.1-mini", defaultUrl: "https://api.openai.com/v1" },
  { id: "anthropic", label: "Anthropic", defaultModel: "claude-sonnet-4-20250514", defaultUrl: "https://api.anthropic.com" },
  { id: "gemini_api", label: "Gemini API", defaultModel: "gemini-2.5-flash", defaultUrl: "https://generativelanguage.googleapis.com" },
  { id: "custom_openai", label: "Custom OpenAI", defaultModel: "", defaultUrl: "" },
] as const;

export function AiProviderSection({
  aiPolicy,
  setAiPolicy,
  aiProvider,
  setAiProvider,
  aiModel,
  setAiModel,
  aiBaseUrl,
  setAiBaseUrl,
  apiKey,
  setApiKey,
  hasApiKey,
}: {
  aiPolicy: AiPolicy;
  setAiPolicy: (v: AiPolicy) => void;
  aiProvider: string;
  setAiProvider: (v: string) => void;
  aiModel: string;
  setAiModel: (v: string) => void;
  aiBaseUrl: string;
  setAiBaseUrl: (v: string) => void;
  apiKey: string;
  setApiKey: (v: string) => void;
  hasApiKey: boolean;
}) {
  const { t } = useApp();
  const { aiProviders, refreshAiProviders } = useDataCache();

  const initialCat =
    aiProvider === "ollama"
      ? "ollama"
      : API_PRESETS.some((p) => p.id === aiProvider)
        ? "api"
        : "cli";
  const [category, setCategory] = useState<"cli" | "ollama" | "api">(initialCat);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, AiTestResult>>({});
  const [refreshing, setRefreshing] = useState(false);

  const findProvider = (name: string): AiProviderInfo | undefined =>
    aiProviders.find((p) => p.name.toLowerCase() === name.toLowerCase());

  const ollamaInfo = findProvider("ollama");
  const ollamaModels = ollamaInfo?.models ?? [];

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
      if (providerName === "ollama" && res.models?.length) {
        void refreshAiProviders();
      }
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [providerName]: {
          ok: false,
          provider: providerName,
          latency_ms: 0,
          message: err instanceof Error ? err.message : String(err),
        },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleRefreshProviders = async () => {
    setRefreshing(true);
    await refreshAiProviders();
    setRefreshing(false);
  };

  const activeTest = testResults[aiProvider];

  return (
    <section
      className="space-y-3 pt-4"
      style={{ borderTop: "1px solid var(--hairline)" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs uppercase tracking-wider m-0" style={{ color: "var(--ink-muted)" }}>
          {t("settings.aiSection")}
        </h3>
        <div className="tabs-track" role="tablist">
          {(["cli", "ollama", "api"] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={category === cat}
              onClick={() => setCategory(cat)}
              className={`seg-btn !py-1 !px-2.5 !text-xs ${category === cat ? "is-active" : ""}`}
            >
              {t(`ai.cat.${cat}`)}
            </button>
          ))}
        </div>
      </div>

      {/* Category 1: Local CLIs */}
      {category === "cli" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {CLI_IDS.map((id) => {
            const info = findProvider(id);
            const avail = Boolean(info?.available);
            const selected = aiProvider === id;
            const tr = testResults[id];
            return (
              <div
                key={id}
                className="rounded-[12px] p-3 flex flex-col justify-between gap-2"
                style={{
                  background: selected ? "var(--accent-soft)" : "var(--bg-subtle)",
                  boxShadow: selected
                    ? "inset 0 0 0 1.5px var(--system-blue)"
                    : "inset 0 0 0 1px var(--hairline)",
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <ClientIcon name={id} size={18} />
                    <div className="min-w-0">
                      <div className="text-xs truncate" style={{ fontWeight: 600 }}>
                        {info?.label || id.toUpperCase()}
                      </div>
                      <div
                        className="mono-num text-[10.5px] truncate"
                        style={{ color: "var(--ink-muted)" }}
                        title={info?.binary_path || info?.target || ""}
                      >
                        {info?.binary_path || info?.target || (avail ? "PATH" : "Not found")}
                      </div>
                    </div>
                  </div>
                  <span
                    className="w-2 h-2 rounded-full mt-1 shrink-0"
                    style={{ background: avail ? "var(--system-green)" : "var(--ink-quiet)" }}
                  />
                </div>

                {tr && (
                  <div
                    className="text-[11px] mono-num truncate"
                    style={{ color: tr.ok ? "var(--safe)" : "var(--critical)" }}
                    title={tr.message}
                  >
                    {tr.ok ? `OK · ${Math.round(tr.latency_ms)}ms` : tr.message}
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={testingId === id}
                    onClick={() => void handleTest(id)}
                    className="btn-secondary !h-7 !px-2.5 !text-[11px] flex-1"
                  >
                    {testingId === id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Zap className="w-3 h-3" />}
                    {t("ai.test")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiProvider(id)}
                    className={`${selected ? "btn-primary" : "btn-secondary"} !h-7 !px-2.5 !text-[11px] flex-1`}
                  >
                    {selected && <Check className="w-3 h-3" />}
                    {selected ? t("ai.selected") : t("ai.select")}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Category 2: Ollama Local Daemon */}
      {category === "ollama" && (
        <div
          className="rounded-[12px] p-3.5 space-y-3"
          style={{ background: "var(--bg-subtle)", boxShadow: "inset 0 0 0 1px var(--hairline)" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClientIcon name="ollama" size={18} />
              <span className="text-xs" style={{ fontWeight: 600 }}>Ollama Local</span>
              <span
                className="glass-pill text-[11px]"
                style={{
                  background: ollamaInfo?.daemon_running || ollamaInfo?.available ? "var(--safe-bg)" : "var(--chip-bg)",
                  color: ollamaInfo?.daemon_running || ollamaInfo?.available ? "var(--safe)" : "var(--ink-muted)",
                }}
              >
                {ollamaInfo?.daemon_running
                  ? "Daemon Running"
                  : ollamaInfo?.available
                    ? "CLI Ready"
                    : "Offline"}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleRefreshProviders()}
                disabled={refreshing}
                className="btn-secondary !h-7 !px-2.5 !text-[11px]"
              >
                <RefreshCw className={`w-3 h-3 ${refreshing ? "animate-spin" : ""}`} />
                {t("ai.refreshModels")}
              </button>
              <button
                type="button"
                disabled={testingId === "ollama"}
                onClick={() => {
                  setAiProvider("ollama");
                  void handleTest("ollama");
                }}
                className="btn-primary !h-7 !px-2.5 !text-[11px]"
              >
                {testingId === "ollama" ? <Loader2 className="w-3 h-3 animate-spin" /> : <Zap className="w-3 h-3" />}
                {t("ai.test")}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] mb-1" style={{ color: "var(--ink-muted)" }}>
                Model ({ollamaModels.length})
              </label>
              {ollamaModels.length > 0 ? (
                <select
                  value={aiModel || ollamaInfo?.model || ollamaModels[0]}
                  onChange={(e) => {
                    setAiProvider("ollama");
                    setAiModel(e.target.value);
                  }}
                  className="glass-input !h-8 !text-xs"
                >
                  {ollamaModels.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={aiModel}
                  onChange={(e) => {
                    setAiProvider("ollama");
                    setAiModel(e.target.value);
                  }}
                  placeholder="qwen2.5-coder:7b / llama3.2"
                  className="glass-input !h-8 !text-xs"
                />
              )}
            </div>
            <div>
              <label className="block text-[11px] mb-1" style={{ color: "var(--ink-muted)" }}>
                Host URL
              </label>
              <input
                type="text"
                value={aiBaseUrl}
                onChange={(e) => {
                  setAiProvider("ollama");
                  setAiBaseUrl(e.target.value);
                }}
                placeholder="http://127.0.0.1:11434"
                className="glass-input !h-8 !text-xs mono-num"
              />
            </div>
          </div>
          {testResults.ollama && (
            <div
              className="text-[11px] mono-num"
              style={{ color: testResults.ollama.ok ? "var(--safe)" : "var(--critical)" }}
            >
              {testResults.ollama.ok ? "OK: " : ""}
              {testResults.ollama.message}
            </div>
          )}
        </div>
      )}

      {/* Category 3: Cloud & Custom API */}
      {category === "api" && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {API_PRESETS.map((preset) => {
              const selected = aiProvider === preset.id;
              const info = findProvider(preset.id);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setAiProvider(preset.id);
                    if (!aiModel && preset.defaultModel) setAiModel(preset.defaultModel);
                    if (preset.defaultUrl) setAiBaseUrl(preset.defaultUrl);
                  }}
                  className="rounded-[10px] p-2.5 flex items-center gap-2 border-0 cursor-pointer text-left"
                  style={{
                    background: selected ? "var(--accent-soft)" : "var(--bg-subtle)",
                    color: selected ? "var(--accent-ink)" : "var(--ink-primary)",
                    boxShadow: selected
                      ? "inset 0 0 0 1.5px var(--system-blue)"
                      : "inset 0 0 0 1px var(--hairline)",
                  }}
                >
                  <ClientIcon name={preset.id.replace("_api", "")} size={15} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11.5px] truncate" style={{ fontWeight: 600 }}>
                      {preset.label}
                    </div>
                    <div className="text-[10px]" style={{ color: info?.available ? "var(--safe)" : "var(--ink-muted)" }}>
                      {info?.available ? "Ready" : "Key needed"}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] mb-1" style={{ color: "var(--ink-muted)" }}>
                Model
              </label>
              <input
                type="text"
                value={aiModel}
                onChange={(e) => setAiModel(e.target.value)}
                placeholder="gpt-4.1-mini / claude-sonnet-4"
                className="glass-input !h-8 !text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] mb-1" style={{ color: "var(--ink-muted)" }}>
                Base URL
              </label>
              <input
                type="text"
                value={aiBaseUrl}
                onChange={(e) => setAiBaseUrl(e.target.value)}
                placeholder="https://api.openai.com/v1"
                className="glass-input !h-8 !text-xs mono-num"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                {t("settings.apiKey")}
              </label>
              {hasApiKey && (
                <span className="glass-pill text-[10.5px]" style={{ background: "var(--safe-bg)", color: "var(--safe)" }}>
                  {t("settings.apiKeySet")}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-..."
                className="glass-input !h-8 !text-xs flex-1"
                autoComplete="off"
              />
              <button
                type="button"
                disabled={testingId === (aiProvider || "openai")}
                onClick={() => void handleTest(aiProvider || "openai")}
                className="btn-secondary !h-8 !px-3 !text-xs shrink-0"
              >
                {testingId ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
                {t("ai.test")}
              </button>
            </div>
            {activeTest && (
              <div
                className="text-[11px] mono-num mt-1"
                style={{ color: activeTest.ok ? "var(--safe)" : "var(--critical)" }}
              >
                {activeTest.message}
              </div>
            )}
          </div>
        </div>
      )}

      {/* AI Execution Policy */}
      <div>
        <label className="block text-[11px] mb-1" style={{ color: "var(--ink-muted)" }}>
          AI Policy
        </label>
        <select
          value={aiPolicy}
          onChange={(e) => setAiPolicy(e.target.value as AiPolicy)}
          className="glass-input !h-8 !text-xs"
        >
          <option value="balanced">Balanced (Approve Actions)</option>
          <option value="read_only">Read-Only</option>
          <option value="autonomous">Autonomous</option>
        </select>
      </div>
    </section>
  );
}
