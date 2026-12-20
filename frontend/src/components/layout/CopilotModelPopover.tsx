import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Divider, IconButton, StatusDot, Text } from "@astryxdesign/core";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import type { AiProviderInfo } from "../../lib/types";
import { MacSegmented } from "../ui/MacSegmented";
import { MacSelect } from "../ui/MacSelect";
import { ProviderLogo } from "../ui/ProviderLogos";

export function CopilotModelPopover({
  aiProviders,
  selectedProvider,
  selectedModel,
  speedMode,
  effort,
  onSelectProvider,
  onSelectModel,
  onChangeSpeedMode,
  onChangeEffort,
  onClose,
}: {
  aiProviders: AiProviderInfo[];
  selectedProvider: string;
  selectedModel: string;
  speedMode: "fast" | "deep";
  effort: "low" | "medium" | "high";
  onSelectProvider: (name: string) => void;
  onSelectModel: (model: string) => void;
  onChangeSpeedMode: (mode: "fast" | "deep") => void;
  onChangeEffort: (eff: "low" | "medium" | "high") => void;
  onClose: () => void;
}) {
  const { resolvedLang } = useApp();
  const tr = resolvedLang === "tr";
  const [models, setModels] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const loadModels = async (prov: string) => {
    if (!prov || prov === "auto") {
      setModels([]);
      return;
    }
    setLoading(true);
    try {
      const res = await api.aiListModels({ provider: prov });
      setModels(res.models ?? []);
      if (!selectedModel && res.default_model) {
        onSelectModel(res.default_model);
      }
    } catch {
      const fallback = aiProviders.find((p) => p.name === prov)?.models ?? [];
      setModels(fallback);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadModels(selectedProvider);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProvider]);

  const modelOptions = models.map((m) => ({ value: m, label: m }));
  if (selectedModel && !models.includes(selectedModel)) {
    modelOptions.unshift({ value: selectedModel, label: selectedModel });
  }

  return (
    <div className="p-2.5 space-y-2.5" data-testid="copilot-provider-menu">
      <div className="space-y-1">
        <Text size="2xs" weight="semibold" color="secondary" display="block">
          {tr ? "Hız & Efor" : "Speed & Effort"}
        </Text>
        <div className="grid grid-cols-1 gap-1.5">
          <MacSegmented<"fast" | "deep">
            value={speedMode}
            onChange={(m) => {
              onChangeSpeedMode(m);
              onChangeEffort(m === "fast" ? "low" : "high");
            }}
            ariaLabel={tr ? "Çalışma Modu" : "Speed Mode"}
            options={[
              { value: "fast", label: tr ? "Hızlı" : "Fast", testId: "copilot-speed-fast" },
              { value: "deep", label: tr ? "Derin" : "Deep", testId: "copilot-speed-deep" },
            ]}
          />
          <MacSegmented<"low" | "medium" | "high">
            value={effort}
            onChange={onChangeEffort}
            ariaLabel={tr ? "Efor" : "Effort"}
            options={[
              { value: "low", label: tr ? "Düşük" : "Low", testId: "copilot-effort-low" },
              { value: "medium", label: tr ? "Orta" : "Med", testId: "copilot-effort-medium" },
              { value: "high", label: tr ? "Yüksek" : "High", testId: "copilot-effort-high" },
            ]}
          />
        </div>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <Text size="2xs" weight="semibold" color="secondary">
            Model
          </Text>
          <IconButton
            variant="ghost"
            size="sm"
            icon={<RefreshCw size={11} className={loading ? "animate-spin" : ""} />}
            label={tr ? "Modelleri yenile" : "Refresh models"}
            onClick={() => void loadModels(selectedProvider)}
          />
        </div>
        {modelOptions.length > 0 ? (
          <MacSelect
            value={selectedModel || modelOptions[0].value}
            onChange={onSelectModel}
            ariaLabel="Model"
            options={modelOptions}
            className="w-full"
          />
        ) : (
          <Text size="2xs" color="secondary" display="block">
            {tr ? "Varsayılan model kullanılıyor" : "Using default model"}
          </Text>
        )}
      </div>

      <Divider />

      <div className="max-h-[180px] overflow-y-auto mac-scroll space-y-0.5">
        {aiProviders.length === 0 ? (
          <div className="px-2 py-2">
            <Text size="xsm" color="secondary">
              {tr ? "Sağlayıcı bulunamadı" : "No providers found"}
            </Text>
          </div>
        ) : (
          aiProviders.map((p) => {
            const active = p.name === selectedProvider;
            return (
              <button
                key={p.name}
                type="button"
                onClick={() => {
                  onSelectProvider(p.name);
                  onSelectModel("");
                  onClose();
                }}
                className="w-full px-2 py-1.5 rounded-[var(--r-sm)] text-left border-0 bg-transparent cursor-pointer row-interactive flex items-center justify-between gap-2 min-w-0"
                style={{ background: active ? "var(--color-neutral)" : "transparent" }}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <ProviderLogo name={p.name} size={14} />
                  <Text size="xsm" weight={active ? "semibold" : "medium"} color="primary" maxLines={1}>
                    {p.label || p.name}
                  </Text>
                </span>
                <StatusDot
                  variant={p.available ? "success" : "neutral"}
                  label={p.available ? "Available" : "Offline"}
                />
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
