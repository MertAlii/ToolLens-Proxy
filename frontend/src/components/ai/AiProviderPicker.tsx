import { useCallback, useEffect, useState } from "react";
import { Check, Eye, EyeOff, Loader2, RefreshCw } from "lucide-react";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { AiProviderInfo, AiTestResult } from "../../lib/types";
import { MacSelect } from "../ui/MacSelect";
import { ProviderLogo } from "../ui/ProviderLogos";

export interface ProviderMeta {
  id: string;
  label: string;
  logo: string;
  group: "cli" | "local" | "api";
  defaultModel: string;
  defaultUrl: string;
  keyPlaceholder?: string;
  needsBaseUrl?: boolean;
  needsKey?: boolean;
}

export const ALL_PROVIDER_METAS: ProviderMeta[] = [
  { id: "agy", label: "Antigravity", logo: "antigravity", group: "cli", defaultModel: "", defaultUrl: "" },
  { id: "claude", label: "Claude Code", logo: "claude", group: "cli", defaultModel: "", defaultUrl: "" },
  { id: "codex", label: "Codex CLI", logo: "codex", group: "cli", defaultModel: "", defaultUrl: "" },
  { id: "gemini", label: "Gemini CLI", logo: "gemini", group: "cli", defaultModel: "", defaultUrl: "" },
  { id: "ollama", label: "Ollama", logo: "ollama", group: "local", defaultModel: "llama3.2", defaultUrl: "http://127.0.0.1:11434", needsBaseUrl: true },
  { id: "openai", label: "OpenAI", logo: "openai", group: "api", defaultModel: "gpt-6.2-sol", defaultUrl: "https://api.openai.com/v1", keyPlaceholder: "sk-...", needsKey: true },
  { id: "anthropic", label: "Anthropic", logo: "anthropic", group: "api", defaultModel: "claude-sonnet-5-5", defaultUrl: "https://api.anthropic.com/v1/messages", keyPlaceholder: "sk-ant-...", needsKey: true },
  { id: "gemini_api", label: "Gemini API", logo: "gemini", group: "api", defaultModel: "gemini-4-hydrogen", defaultUrl: "https://generativelanguage.googleapis.com/v1beta", keyPlaceholder: "AIza...", needsKey: true },
  { id: "groq", label: "Groq", logo: "groq", group: "api", defaultModel: "openai/gpt-oss-120b", defaultUrl: "https://api.groq.com/openai/v1", keyPlaceholder: "gsk_...", needsKey: true },
  { id: "custom_openai", label: "Custom API", logo: "openai", group: "api", defaultModel: "", defaultUrl: "", keyPlaceholder: "sk-...", needsKey: true, needsBaseUrl: true },
];

export function AiProviderPicker({
  selectedProvider,
  model,
  baseUrl,
  apiKey,
  hasSavedKey = false,
  onSelectProvider,
  onChangeModel,
  onChangeBaseUrl,
  onChangeApiKey,
  onSave,
  showSaveButton = false,
}: {
  selectedProvider: string;
  model: string;
  baseUrl: string;
  apiKey: string;
  hasSavedKey?: boolean;
  onSelectProvider: (meta: ProviderMeta) => void;
  onChangeModel: (val: string) => void;
  onChangeBaseUrl: (val: string) => void;
  onChangeApiKey: (val: string) => void;
  onSave?: () => Promise<void> | void;
  showSaveButton?: boolean;
}) {
  const { resolvedLang, t } = useApp();
  const { aiProviders, refreshAiProviders } = useDataCache();
  const tr = resolvedLang === "tr";

  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [testResult, setTestResult] = useState<AiTestResult | null>(null);
  const [fetchingModels, setFetchingModels] = useState(false);
  const [modelsSource, setModelsSource] = useState<"live" | "fallback" | "cli" | "">("");
  const [modelsList, setModelsList] = useState<string[]>([]);
  const [modelsError, setModelsError] = useState("");
  const [customModelMode, setCustomModelMode] = useState(false);

  const findInfo = (id: string): AiProviderInfo | undefined =>
    aiProviders.find((p) => p.name.toLowerCase() === id.toLowerCase());

  const activeMeta =
    ALL_PROVIDER_METAS.find((m) => m.id === selectedProvider) ||
    (selectedProvider && selectedProvider !== "auto" ? ALL_PROVIDER_METAS[0] : null);
  const activeInfo = activeMeta ? findInfo(activeMeta.id) : undefined;
  const needsConfigPanel = Boolean(activeMeta && (activeMeta.group === "api" || activeMeta.group === "local"));

  const loadModels = useCallback(
    async (providerId: string, overrideKey?: string, overrideUrl?: string) => {
      if (!providerId || providerId === "auto") return;
      const meta = ALL_PROVIDER_METAS.find((m) => m.id === providerId);
      if (!meta || meta.group === "cli") return;
      setFetchingModels(true);
      setModelsError("");
      try {
        const res = await api.aiListModels({
          provider: providerId,
          base_url: overrideUrl || baseUrl || undefined,
          api_key: (overrideKey ?? apiKey).trim() || undefined,
        });
        const curated = findInfo(providerId)?.models ?? [];
        const nextList = res.models?.length ? res.models : curated;
        setModelsList(nextList);
        setModelsSource(res.source === "live" ? "live" : "fallback");
        if (!res.ok && res.error && res.source !== "live") {
          setModelsError(res.error);
        }
        if (!model && (res.default_model || nextList[0])) {
          onChangeModel(res.default_model || nextList[0]);
        }
      } catch (err) {
        const fallback = findInfo(providerId)?.models ?? [];
        setModelsList(fallback);
        setModelsSource("fallback");
        setModelsError(err instanceof Error ? err.message : String(err));
      } finally {
        setFetchingModels(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [apiKey, baseUrl, aiProviders],
  );

  useEffect(() => {
    setTestResult(null);
    setModelsError("");
    setCustomModelMode(false);
    if (!activeMeta || activeMeta.group === "cli") {
      setModelsList([]);
      setModelsSource("");
      return;
    }
    const infoModels = activeInfo?.models ?? [];
    setModelsList(infoModels);
    setModelsSource(infoModels.length > 0 ? "fallback" : "");
    if (activeMeta.group === "local" || activeInfo?.available || (hasSavedKey && activeMeta.needsKey)) {
      void loadModels(activeMeta.id, undefined, activeMeta.defaultUrl || baseUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProvider]);

  const handleTest = async () => {
    const targetId = activeMeta?.id || selectedProvider || "ollama";
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api.aiTest({
        provider: targetId,
        model: model || activeMeta?.defaultModel || undefined,
        base_url: baseUrl || activeMeta?.defaultUrl || undefined,
        api_key: apiKey.trim() || undefined,
      });
      setTestResult(res);
      if (targetId === "ollama" && res.models?.length) {
        setModelsList(res.models);
        setModelsSource("live");
        void refreshAiProviders();
      }
    } catch (err) {
      setTestResult({
        ok: false,
        provider: targetId,
        latency_ms: 0,
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSaveClick = async () => {
    if (!onSave) return;
    setSaving(true);
    setSavedOk(false);
    try {
      await onSave();
      setSavedOk(true);
      window.setTimeout(() => setSavedOk(false), 1800);
    } finally {
      setSaving(false);
    }
  };

  const modelOptions = modelsList.map((m) => ({ value: m, label: m }));
  if (model && !modelsList.includes(model)) {
    modelOptions.unshift({ value: model, label: model });
  }

  return (
    <div className="space-y-3" data-testid="ai-provider-picker">
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
        {ALL_PROVIDER_METAS.map((meta) => {
          const info = findInfo(meta.id);
          const isSelected = selectedProvider === meta.id;
          const isReady = Boolean(info?.available || (meta.id === "ollama" && info?.daemon_running));
          const subText =
            meta.group === "cli"
              ? isReady
                ? tr ? "Hazır" : "Ready"
                : tr ? "Yok" : "Missing"
              : meta.id === "ollama"
                ? info?.daemon_running
                  ? `${info.models?.length ?? 0} model`
                  : tr ? "Kapalı" : "Stopped"
                : isReady
                  ? tr ? "Bağlı" : "Linked"
                  : "API";

          return (
            <button
              key={meta.id}
              type="button"
              onClick={() => onSelectProvider(meta)}
              data-testid={`ai-card-${meta.id}`}
              className="text-left rounded-[11px] p-2.5 cursor-pointer border transition-[border-color,background-color] duration-150"
              style={{
                background: isSelected ? "var(--accent-soft)" : "var(--surface)",
                borderColor: isSelected ? "var(--accent)" : "var(--border)",
              }}
            >
              <div className="flex items-center justify-between gap-1.5">
                <ProviderLogo name={meta.logo} size={18} />
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ background: isReady ? "#22c55e" : "#9ca3af" }}
                  title={isReady ? (tr ? "Kullanıma hazır" : "Ready") : (tr ? "Yapılandırılmadı" : "Not configured")}
                />
              </div>
              <div className="mt-2 text-[11.5px] font-medium truncate text-[var(--fg)]">{meta.label}</div>
              <div className="text-[10.5px] truncate text-[var(--muted)] mt-0.5">{subText}</div>
            </button>
          );
        })}
      </div>

      {activeMeta && (
        <div
          className="rounded-[12px] border border-[var(--border)] p-3.5 space-y-3"
          style={{ background: "var(--subtle)" }}
          data-testid="ai-provider-config-panel"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ProviderLogo name={activeMeta.logo} size={16} />
              <span className="text-[13px] font-semibold text-[var(--fg)]">{activeMeta.label}</span>
              {testResult && (
                <span
                  className="text-[11px] font-mono"
                  style={{ color: testResult.ok ? "#22c55e" : "#ef4444" }}
                >
                  {testResult.ok
                    ? `✓ ${Math.round(testResult.latency_ms)}ms`
                    : tr ? "Hata" : "Failed"}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {needsConfigPanel && (
                <button
                  type="button"
                  disabled={fetchingModels}
                  onClick={() => void loadModels(activeMeta.id)}
                  className="btn-ghost !h-7 !px-2 text-[11.5px]"
                  data-testid="ai-fetch-models-btn"
                >
                  <RefreshCw className={`w-3 h-3 ${fetchingModels ? "animate-spin" : ""}`} />
                  <span>{tr ? "Modelleri Getir" : "Fetch Models"}</span>
                </button>
              )}
              <button
                type="button"
                disabled={testing}
                onClick={() => void handleTest()}
                className="btn-secondary !h-7 !px-2.5 text-[11.5px]"
                data-testid="ai-inline-test-btn"
              >
                {testing && <Loader2 className="w-3 h-3 animate-spin" />}
                <span>{t("ai.test")}</span>
              </button>
              {showSaveButton && onSave && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveClick()}
                  className="btn-primary !h-7 !px-2.5 text-[11.5px]"
                  data-testid="ai-inline-save-btn"
                >
                  {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : savedOk ? <Check className="w-3 h-3" /> : null}
                  <span>{t("settings.save")}</span>
                </button>
              )}
            </div>
          </div>

          {needsConfigPanel ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {activeMeta.needsKey && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="font-medium text-[var(--fg)]">{t("settings.apiKey")}</span>
                    {hasSavedKey && !apiKey && (
                      <span className="text-[10.5px]" style={{ color: "var(--safe)" }}>
                        {t("settings.apiKeySet")}
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type={showKey ? "text" : "password"}
                      value={apiKey}
                      onChange={(e) => onChangeApiKey(e.target.value)}
                      onBlur={() => {
                        if (apiKey.trim()) void loadModels(activeMeta.id, apiKey.trim());
                      }}
                      placeholder={activeMeta.keyPlaceholder || "API Key"}
                      className="field !h-8 w-full !pr-8"
                      autoComplete="off"
                      data-testid="ai-api-key-input"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 border-0 bg-transparent p-0 cursor-pointer text-[var(--muted)]"
                      aria-label={showKey ? "Hide key" : "Show key"}
                    >
                      {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11.5px]">
                  <span className="font-medium text-[var(--fg)] flex items-center gap-1.5">
                    <span>Model</span>
                    {modelsSource && (
                      <span
                        className="px-1.5 py-0.2 rounded-full text-[10px] font-mono"
                        style={{
                          background: modelsSource === "live" ? "var(--safe-bg)" : "var(--surface)",
                          color: modelsSource === "live" ? "var(--safe)" : "var(--muted)",
                        }}
                      >
                        {modelsSource === "live"
                          ? `${tr ? "Canlı" : "Live"} (${modelsList.length})`
                          : tr ? "Önerilen" : "Recommended"}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCustomModelMode((v) => !v)}
                    className="border-0 bg-transparent p-0 text-[10.5px] cursor-pointer text-[var(--accent)] hover:underline"
                  >
                    {customModelMode ? (tr ? "Listeden seç" : "Pick list") : (tr ? "Elle yaz" : "Custom ID")}
                  </button>
                </div>
                {!customModelMode && modelOptions.length > 0 ? (
                  <MacSelect
                    value={model || modelOptions[0]?.value || ""}
                    onChange={onChangeModel}
                    ariaLabel="Model"
                    options={modelOptions}
                  />
                ) : (
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => onChangeModel(e.target.value)}
                    placeholder={activeMeta.defaultModel || "model-id"}
                    className="field !h-8 w-full"
                    style={{ fontFamily: "var(--font-mono)" }}
                    data-testid="ai-model-input"
                  />
                )}
              </div>

              {(activeMeta.needsBaseUrl || activeMeta.id === "ollama") && (
                <div className="space-y-1 sm:col-span-2">
                  <span className="text-[11.5px] font-medium text-[var(--fg)]">Base URL</span>
                  <input
                    type="text"
                    value={baseUrl}
                    onChange={(e) => onChangeBaseUrl(e.target.value)}
                    placeholder={activeMeta.defaultUrl || "https://api.example.com/v1"}
                    className="field !h-8 w-full"
                    style={{ fontFamily: "var(--font-mono)" }}
                    data-testid="ai-base-url-input"
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="text-[12px] text-[var(--muted)] truncate">
              {activeInfo?.binary_path || activeInfo?.target || (activeInfo?.available ? "PATH" : tr ? "Bilgisayarda bulunamadı. Kurduktan sonra yenileyin." : "Not detected on PATH. Install and refresh.")}
            </div>
          )}

          {(testResult && !testResult.ok) && (
            <div className="text-[11.5px]" style={{ color: "var(--critical)" }}>
              {testResult.message}
            </div>
          )}
          {(testResult?.ok && testResult.message) && (
            <div className="text-[11.5px]" style={{ color: "var(--safe)" }}>
              {testResult.message}
            </div>
          )}
          {(!testResult && modelsError) && (
            <div className="text-[11px] text-[var(--muted)]">{modelsError}</div>
          )}
        </div>
      )}
    </div>
  );
}
