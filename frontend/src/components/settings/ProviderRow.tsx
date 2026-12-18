import { Check } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { AiTestResult } from "../../lib/types";
import { ClientIcon } from "../ui/Primitives";
import { AgentThinkingOrb } from "../libraries/AgentThinkingOrb";

export function ProviderRow({
  id,
  label,
  subtitle,
  available,
  selected,
  testing,
  testResult,
  onTest,
  onSelect,
}: {
  id: string;
  label: string;
  subtitle: string;
  available: boolean;
  selected: boolean;
  testing: boolean;
  testResult?: AiTestResult;
  onTest: () => void;
  onSelect: () => void;
}) {
  const { t, resolvedLang } = useApp();
  const tr = resolvedLang === "tr";
  const isHealthy = testResult ? testResult.ok : available;
  const dotColor = isHealthy ? "#22c55e" : "#ef4444";

  const formatTestMessage = (msg: string) => {
    if (!tr) return msg;
    if (/api key is required|missing api key|unauthorized|401/i.test(msg)) return "API anahtarı gerekli veya geçersiz.";
    if (/ollama not found/i.test(msg)) return "Ollama bulunamadı.";
    if (/not found|command not found/i.test(msg)) return "CLI aracı sistemde bulunamadı.";
    return msg;
  };
  const displaySub = testResult ? formatTestMessage(testResult.message) : subtitle;

  return (
    <div
      className="setting-row flex-wrap sm:flex-nowrap"
      style={selected ? { background: "var(--subtle)" } : undefined}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <ClientIcon name={id} size={16} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ background: dotColor }}
              aria-label={isHealthy ? "healthy" : "unavailable"}
            />
            <span className="text-[13px] font-medium text-[var(--fg)]">{label}</span>
            {testResult && (
              <span
                className="text-[11px] font-mono"
                style={{ color: testResult.ok ? "#22c55e" : "#ef4444" }}
              >
                {testResult.ok ? `✓ ${Math.round(testResult.latency_ms)}ms` : tr ? "Hata" : "Failed"}
              </span>
            )}
          </div>
          <div
            className="truncate mt-0.5 font-mono text-[11px]"
            style={{ color: testResult && !testResult.ok ? "#ef4444" : "var(--muted)" }}
            title={displaySub}
          >
            {displaySub}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          disabled={testing}
          onClick={onTest}
          className="btn-ghost !h-7 !px-2.5 text-[12px]"
          data-testid={`provider-test-${id}`}
        >
          {testing && <AgentThinkingOrb mode="thinking" size={20} />}
          <span>{t("ai.test")}</span>
        </button>
        <button
          type="button"
          onClick={onSelect}
          className={`${selected ? "btn-primary" : "btn-secondary"} !h-7 !px-2.5 text-[12px]`}
        >
          {selected && <Check className="w-3 h-3" />}
          <span>{selected ? t("ai.selected") : t("ai.select")}</span>
        </button>
      </div>
    </div>
  );
}
