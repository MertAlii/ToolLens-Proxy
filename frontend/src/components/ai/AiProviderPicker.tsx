import { useCallback, useEffect, useState } from "react";
import { Check, Eye, EyeOff, Plug, RefreshCw } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  IconButton,
  SelectableCard,
  SelectableCardGroup,
  StatusDot,
  Text,
  TextInput,
} from "@astryxdesign/core";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { AiProviderInfo, AiTestResult } from "../../lib/types";
import { MacSelect } from "../ui/MacSelect";
import { ProviderLogo } from "../ui/ProviderLogos";
import { AiSpeedEffortPanel } from "./AiSpeedEffortPanel";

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
      if (!meta) return;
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
        setModelsSource(res.source === "live" ? "live" : res.source === "cli" ? "cli" : "fallback");
        if (!res.ok && res.error && res.source !== "live" && meta.group !== "cli") {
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
    if (!activeMeta) {
      setModelsList([]);
      setModelsSource("");
      return;
    }
    const infoModels = activeInfo?.models ?? [];
    setModelsList(infoModels);
    setModelsSource(infoModels.length > 0 ? "fallback" : "");
    if (
      activeMeta.group === "cli" ||
      activeMeta.group === "local" ||
      activeInfo?.available ||
      (hasSavedKey && activeMeta.needsKey)
    ) {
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
      setTestResult({ ok: false, provider: targetId, latency_ms: 0, message: err instanceof Error ? err.message : String(err) });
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
  if (model && !modelsList.includes(model)) modelOptions.unshift({ value: model, label: model });

  return (
    <div className="space-y-3 min-w-0" data-testid="ai-provider-picker">
      <SelectableCardGroup
        label={tr ? "AI Sağlayıcı" : "AI Provider"}
        isLabelHidden
        type="single"
        value={selectedProvider || null}
        onChange={(nextId) => {
          const meta = ALL_PROVIDER_METAS.find((m) => m.id === nextId);
          if (meta) onSelectProvider(meta);
        }}
        controlClassName="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 w-full"
      >
        {ALL_PROVIDER_METAS.map((meta) => {
          const info = findInfo(meta.id);
          const isReady = Boolean(info?.available || (meta.id === "ollama" && info?.daemon_running));
          const subText =
            meta.group === "cli"
              ? isReady ? (tr ? "Hazır" : "Ready") : (tr ? "Yok" : "Missing")
              : meta.id === "ollama"
                ? info?.daemon_running ? `${info.models?.length ?? 0} model` : (tr ? "Kapalı" : "Stopped")
                : isReady ? (tr ? "Bağlı" : "Linked") : "API";

          return (
            <SelectableCard key={meta.id} value={meta.id} label={meta.label} padding={2} width="100%" data-testid={`ai-card-${meta.id}`}>
              <div className="flex flex-col gap-1.5 min-w-0">
                <div className="flex items-center justify-between gap-1.5">
                  <ProviderLogo name={meta.logo} size={18} />
                  <StatusDot variant={isReady ? "success" : "neutral"} label={isReady ? (tr ? "Hazır" : "Ready") : (tr ? "Yapılandırılmadı" : "Not configured")} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium leading-tight whitespace-normal" style={{ color: "var(--fg)" }}>{meta.label}</div>
                  <div className="text-[11px] leading-tight mt-0.5" style={{ color: "var(--muted)" }}>{subText}</div>
                </div>
              </div>
            </SelectableCard>
          );
        })}
      </SelectableCardGroup>

      {activeMeta && (
        <Card padding={3} variant="muted" data-testid="ai-provider-config-panel">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ProviderLogo name={activeMeta.logo} size={16} />
                <Text type="label" color="primary">{activeMeta.label}</Text>
                {testResult && (
                  <Badge variant={testResult.ok ? "success" : "error"} label={testResult.ok ? `${Math.round(testResult.latency_ms)} ms` : (tr ? "Hata" : "Failed")} />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <Button
                  variant="ghost"
                  size="sm"
                  isLoading={fetchingModels}
                  icon={<RefreshCw className={`w-3.5 h-3.5 ${fetchingModels ? "animate-spin" : ""}`} />}
                  label={tr ? "Modelleri Getir" : "Fetch Models"}
                  onClick={() => void loadModels(activeMeta.id)}
                  data-testid="ai-fetch-models-btn"
                />
                <Button
                  variant={testResult ? (testResult.ok ? "primary" : "destructive") : "secondary"}
                  size="sm"
                  isLoading={testing}
                  icon={!testing ? (testResult?.ok ? <Check className="w-3.5 h-3.5" /> : <Plug className="w-3.5 h-3.5" />) : undefined}
                  label={testResult ? (testResult.ok ? (tr ? "Bağlandı" : "Connected") : (tr ? "Başarısız" : "Failed")) : t("ai.test")}
                  onClick={() => void handleTest()}
                  data-testid="ai-inline-test-btn"
                />
                {showSaveButton && onSave && (
                  <Button
                    variant="primary"
                    size="sm"
                    isLoading={saving}
                    icon={savedOk ? <Check className="w-3.5 h-3.5" /> : undefined}
                    label={savedOk ? (tr ? "Kaydedildi" : "Saved") : t("settings.save")}
                    onClick={() => void handleSaveClick()}
                    data-testid="ai-inline-save-btn"
                  />
                )}
              </div>
            </div>

            {needsConfigPanel ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeMeta.needsKey && (
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <Text type="supporting" weight="medium" color="primary">
                        {t("settings.apiKey")}
                      </Text>
                      {hasSavedKey && !apiKey && (
                        <Badge variant="success" label={t("settings.apiKeySet")} />
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="flex-1 min-w-0">
                        <TextInput
                          type={showKey ? "text" : "password"}
                          label={t("settings.apiKey")}
                          isLabelHidden
                          size="sm"
                          value={apiKey}
                          onChange={(val) => onChangeApiKey(val)}
                          placeholder={activeMeta.keyPlaceholder || "API Key"}
                          autoComplete="off"
                          width="100%"
                          data-testid="ai-api-key-input"
                        />
                      </div>
                      <IconButton
                        size="sm"
                        variant="ghost"
                        label={showKey ? (tr ? "Anahtarı gizle" : "Hide key") : (tr ? "Anahtarı göster" : "Show key")}
                        icon={showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        onClick={() => setShowKey((v) => !v)}
                      />
                    </div>
                    {apiKey.trim() && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => void loadModels(activeMeta.id, apiKey.trim())}
                          className="border-0 bg-transparent p-0 text-[11px] cursor-pointer hover:underline"
                          style={{ color: "var(--accent)" }}
                        >
                          {tr ? "Anahtarla modelleri yenile" : "Refresh models with key"}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Text type="supporting" weight="medium" color="primary">Model</Text>
                      {modelsSource && (
                        <Badge
                          variant={modelsSource === "live" ? "success" : "neutral"}
                          label={
                            modelsSource === "live"
                              ? `${tr ? "Canlı" : "Live"} (${modelsList.length})`
                              : tr ? "Önerilen" : "Curated"
                          }
                        />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setCustomModelMode((v) => !v)}
                      className="border-0 bg-transparent p-0 text-[11px] cursor-pointer hover:underline shrink-0"
                      style={{ color: "var(--accent)" }}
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
                      className="w-full"
                    />
                  ) : (
                    <TextInput
                      label="Model"
                      isLabelHidden
                      size="sm"
                      value={model}
                      onChange={(val) => onChangeModel(val)}
                      placeholder={activeMeta.defaultModel || "model-id"}
                      width="100%"
                      data-testid="ai-model-input"
                    />
                  )}
                </div>

                {(activeMeta.needsBaseUrl || activeMeta.id === "ollama") && (
                  <div className="sm:col-span-2">
                    <TextInput
                      label="Base URL"
                      size="sm"
                      value={baseUrl}
                      onChange={(val) => onChangeBaseUrl(val)}
                      placeholder={activeMeta.defaultUrl || "https://api.example.com/v1"}
                      width="100%"
                      data-testid="ai-base-url-input"
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Text type="supporting" weight="medium" color="primary">Model</Text>
                      {modelsSource && (
                        <Badge
                          variant={modelsSource === "live" ? "success" : "neutral"}
                          label={modelsSource === "live" ? `${tr ? "Canlı" : "Live"} (${modelsList.length})` : tr ? "Önerilen" : "Curated"}
                        />
                      )}
                    </div>
                  </div>
                  {modelOptions.length > 0 ? (
                    <MacSelect
                      value={model || modelOptions[0]?.value || ""}
                      onChange={onChangeModel}
                      ariaLabel="Model"
                      options={modelOptions}
                      className="w-full"
                    />
                  ) : (
                    <TextInput
                      label="Model"
                      isLabelHidden
                      size="sm"
                      value={model}
                      onChange={(val) => onChangeModel(val)}
                      placeholder="model-id"
                      width="100%"
                      data-testid="ai-model-input"
                    />
                  )}
                </div>
                <Text type="supporting" color="secondary" display="block" className="truncate font-mono">
                  {activeInfo?.binary_path ||
                    activeInfo?.target ||
                    (activeInfo?.available
                      ? "PATH"
                      : tr
                        ? "Bilgisayarda bulunamadı. Kurduktan sonra yenileyin."
                        : "Not detected on PATH. Install and refresh.")}
                </Text>
              </div>
            )}

            <AiSpeedEffortPanel primaryProvider={activeMeta.id} />

            {testResult && !testResult.ok && (
              <Text type="supporting" display="block" style={{ color: "var(--critical)" }}>
                {testResult.message}
              </Text>
            )}
            {testResult?.ok && testResult.message && (
              <Text type="supporting" display="block" style={{ color: "var(--safe)" }}>
                {testResult.message}
              </Text>
            )}
            {!testResult && modelsError && (
              <Text type="supporting" color="secondary" display="block">
                {modelsError}
              </Text>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
