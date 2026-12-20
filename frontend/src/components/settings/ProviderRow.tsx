import { Check } from "lucide-react";
import { Badge, Button, StatusDot, Text } from "@astryxdesign/core";
import { useApp } from "../../lib/theme";
import type { AiTestResult } from "../../lib/types";
import { ClientIcon } from "../ui/Primitives";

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
      className="setting-row flex-wrap sm:flex-nowrap gap-3"
      style={selected ? { background: "var(--accent-soft)" } : undefined}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <ClientIcon name={id} size={16} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusDot
              variant={isHealthy ? "success" : "error"}
              label={isHealthy ? "healthy" : "unavailable"}
            />
            <Text type="label" color="primary">{label}</Text>
            {testResult && (
              <Badge
                variant={testResult.ok ? "success" : "error"}
                label={
                  testResult.ok
                    ? `${Math.round(testResult.latency_ms)} ms`
                    : tr ? "Hata" : "Failed"
                }
              />
            )}
          </div>
          <div
            className="truncate mt-0.5 font-mono text-[11px]"
            style={{ color: testResult && !testResult.ok ? "var(--critical)" : "var(--muted)" }}
            title={displaySub}
          >
            {displaySub}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <Button
          variant="ghost"
          size="sm"
          isLoading={testing}
          label={t("ai.test")}
          onClick={onTest}
          data-testid={`provider-test-${id}`}
        />
        <Button
          variant={selected ? "primary" : "secondary"}
          size="sm"
          icon={selected ? <Check className="w-3.5 h-3.5" /> : undefined}
          label={selected ? t("ai.selected") : t("ai.select")}
          onClick={onSelect}
        />
      </div>
    </div>
  );
}
