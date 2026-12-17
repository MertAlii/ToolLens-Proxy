import { Check, Loader2 } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { AiProviderInfo, AiTestResult } from "../../lib/types";
import { ClientIcon, StatusDot } from "../ui/Primitives";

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
  info?: AiProviderInfo;
}) {
  const { t, resolvedLang } = useApp();
  const tr = resolvedLang === "tr";

  return (
    <div
      className="setting-row flex-wrap sm:flex-nowrap"
      style={selected ? { background: "var(--subtle)" } : undefined}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <ClientIcon name={id} size={16} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span style={{ fontSize: "var(--text-body)", fontWeight: 500, color: "var(--fg)" }}>
              {label}
            </span>
            <StatusDot
              tone={available ? "safe" : "neutral"}
              label={available ? (tr ? "Hazır" : "Ready") : (tr ? "Yok" : "Unavailable")}
            />
          </div>
          <div
            className="truncate mt-0.5"
            style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-caption)", color: "var(--muted)" }}
            title={subtitle}
          >
            {testResult ? (testResult.ok ? `OK · ${Math.round(testResult.latency_ms)}ms` : testResult.message) : subtitle}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          disabled={testing}
          onClick={onTest}
          className="btn-ghost !h-7 !px-2.5"
          style={{ fontSize: "var(--text-meta)" }}
        >
          {testing && <Loader2 className="w-3 h-3 animate-spin" />}
          <span>{t("ai.test")}</span>
        </button>
        <button
          type="button"
          onClick={onSelect}
          className={`${selected ? "btn-primary" : "btn-secondary"} !h-7 !px-2.5`}
          style={{ fontSize: "var(--text-meta)" }}
        >
          {selected && <Check className="w-3 h-3" />}
          <span>{selected ? t("ai.selected") : t("ai.select")}</span>
        </button>
      </div>
    </div>
  );
}
