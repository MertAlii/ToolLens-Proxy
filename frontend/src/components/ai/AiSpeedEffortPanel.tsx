import { Zap, Brain, Layers } from "lucide-react";
import { Badge, Text } from "@astryxdesign/core";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import { MacSegmented } from "../ui/MacSegmented";
import { ProviderLogo } from "../ui/ProviderLogos";
import { ALL_PROVIDER_METAS } from "./AiProviderPicker";

export function AiSpeedEffortPanel({ primaryProvider }: { primaryProvider: string }) {
  const { settings, updateSettings, resolvedLang } = useApp();
  const { aiProviders } = useDataCache();
  const tr = resolvedLang === "tr";

  const speedMode: "fast" | "deep" = settings.ai_speed_mode === "deep" ? "deep" : "fast";
  const effort: "low" | "medium" | "high" =
    settings.ai_effort === "high" || settings.ai_effort === "medium" ? settings.ai_effort : "low";
  const pool = Array.isArray(settings.ai_fallback_providers) ? settings.ai_fallback_providers : [];

  const otherProviders = ALL_PROVIDER_METAS.filter((m) => m.id !== primaryProvider);

  const togglePoolProvider = (id: string) => {
    const next = pool.includes(id) ? pool.filter((x) => x !== id) : [...pool, id];
    void updateSettings({ ai_fallback_providers: next });
  };

  return (
    <div
      className="pt-3 mt-1 border-t border-[var(--border)] space-y-3"
      data-testid="ai-speed-effort-panel"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-1.5">
            {speedMode === "fast" ? (
              <Zap className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
            ) : (
              <Brain className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
            )}
            <Text type="supporting" weight="medium" color="primary">
              {tr ? "Çalışma Modu" : "Speed Mode"}
            </Text>
          </div>
          <MacSegmented<"fast" | "deep">
            value={speedMode}
            onChange={(next) =>
              void updateSettings({
                ai_speed_mode: next,
                ai_effort: next === "fast" ? "low" : "high",
              })
            }
            ariaLabel={tr ? "Çalışma Modu" : "Speed Mode"}
            options={[
              { value: "fast", label: tr ? "Hızlı" : "Fast", testId: "ai-speed-fast" },
              { value: "deep", label: tr ? "Derin" : "Deep", testId: "ai-speed-deep" },
            ]}
          />
        </div>

        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-1.5">
            <Text type="supporting" weight="medium" color="primary">
              {tr ? "Akıl Yürütme Eforu" : "Reasoning Effort"}
            </Text>
          </div>
          <MacSegmented<"low" | "medium" | "high">
            value={effort}
            onChange={(next) => void updateSettings({ ai_effort: next })}
            ariaLabel={tr ? "Akıl Yürütme Eforu" : "Reasoning Effort"}
            options={[
              { value: "low", label: tr ? "Düşük" : "Low", testId: "ai-effort-low" },
              { value: "medium", label: tr ? "Orta" : "Medium", testId: "ai-effort-medium" },
              { value: "high", label: tr ? "Yüksek" : "High", testId: "ai-effort-high" },
            ]}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Layers className="w-3.5 h-3.5" style={{ color: "var(--color-text-secondary)" }} />
            <Text type="supporting" weight="medium" color="primary">
              {tr ? "Yedek / Paralel Havuz" : "Fallback / Parallel Pool"}
            </Text>
            {pool.length > 0 && <Badge variant="neutral" label={`${pool.length}`} />}
          </div>
          <Text type="supporting" color="secondary">
            {tr ? "Otomatik geçiş & paralel tarama" : "Auto-failover & parallel batch"}
          </Text>
        </div>

        <div className="flex flex-wrap gap-1.5" data-testid="ai-fallback-pool-chips">
          {otherProviders.map((meta) => {
            const selected = pool.includes(meta.id);
            const info = aiProviders.find((p) => p.name.toLowerCase() === meta.id.toLowerCase());
            const ready = Boolean(info?.available || info?.daemon_running);
            return (
              <button
                key={meta.id}
                type="button"
                onClick={() => togglePoolProvider(meta.id)}
                aria-pressed={selected}
                data-testid={`ai-pool-chip-${meta.id}`}
                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full border text-[11.5px] font-medium cursor-pointer"
                style={{
                  background: selected ? "var(--accent-soft)" : "var(--color-background-surface)",
                  borderColor: selected ? "var(--accent-border)" : "var(--border)",
                  color: selected ? "var(--accent-ink)" : ready ? "var(--color-text-primary)" : "var(--color-text-secondary)",
                }}
              >
                <ProviderLogo name={meta.logo} size={13} />
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
