import { useState } from "react";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { AiPolicy } from "../../lib/types";
import { AiProviderPicker, type ProviderMeta } from "../ai/AiProviderPicker";
import { MacSelect } from "../ui/MacSelect";
import { SettingRow } from "../ui/Primitives";

export function AiProviderSection() {
  const { settings, updateSettings, resolvedLang, t } = useApp();
  const { refreshAiProviders } = useDataCache();
  const tr = resolvedLang === "tr";

  const [selectedProvider, setSelectedProvider] = useState(settings.ai_provider || "agy");
  const [aiModel, setAiModel] = useState(settings.ai_model || "");
  const [aiBaseUrl, setAiBaseUrl] = useState(settings.ai_base_url || "");
  const [apiKey, setApiKey] = useState("");

  const handleSelectProvider = (meta: ProviderMeta) => {
    setSelectedProvider(meta.id);
    const nextModel = meta.id === settings.ai_provider ? (settings.ai_model || meta.defaultModel) : meta.defaultModel;
    const nextUrl = meta.id === settings.ai_provider ? (settings.ai_base_url || meta.defaultUrl) : meta.defaultUrl;
    setAiModel(nextModel);
    setAiBaseUrl(nextUrl);
    if (meta.group === "cli") {
      void updateSettings({ ai_provider: meta.id, ai_model: "", ai_base_url: "" });
    }
  };

  const handleSave = async () => {
    await updateSettings({
      ai_provider: selectedProvider || "openai",
      ai_model: aiModel || "",
      ai_base_url: aiBaseUrl || "",
      ...(apiKey.trim() ? { ai_api_key: apiKey.trim() } : {}),
    });
    setApiKey("");
    void refreshAiProviders();
  };

  return (
    <div className="space-y-4">
      <AiProviderPicker
        selectedProvider={selectedProvider}
        model={aiModel}
        baseUrl={aiBaseUrl}
        apiKey={apiKey}
        hasSavedKey={Boolean(settings.has_api_key && settings.ai_provider === selectedProvider)}
        onSelectProvider={handleSelectProvider}
        onChangeModel={setAiModel}
        onChangeBaseUrl={setAiBaseUrl}
        onChangeApiKey={setApiKey}
        onSave={handleSave}
        showSaveButton
      />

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
