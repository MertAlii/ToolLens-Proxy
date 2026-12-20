import { Loader2, Sparkles, Square } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { SkillScanProgress } from "../../lib/skillsStream";
import { GlassSurface } from "../reactbits/GlassSurface";
import { StatusPill } from "../ui/Primitives";

export function SkillsProgressCard({
  progress,
  onCancel,
}: {
  progress: SkillScanProgress | null;
  onCancel?: () => void;
}) {
  const { resolvedLang } = useApp();
  const tr = resolvedLang === "tr";

  const stage = progress?.stage || "discovering";
  const isAi = stage === "ai_review";
  const pct = Math.max(2, Math.min(100, Math.round(progress?.percent ?? 8)));
  const total = progress?.total ?? 0;
  const current = progress?.current ?? 0;
  const aiTotal = progress?.ai_total ?? 0;
  const aiCurrent = progress?.ai_current ?? 0;

  const title = isAi
    ? tr
      ? `AI İncelemesi · ${aiCurrent} / ${aiTotal}`
      : `AI Review · ${aiCurrent} / ${aiTotal}`
    : stage === "static_scan" && total > 0
      ? tr
        ? `Statik Ön Tarama · ${current} / ${total}`
        : `Static Pre-Scan · ${current} / ${total}`
      : tr
        ? "Yerel eklenti ve skill dosyaları aranıyor…"
        : "Discovering local plugins and skill files…";

  const subtitle =
    (tr ? progress?.message_tr : progress?.message_en) ||
    (tr
      ? "Antigravity, Claude, Codex, Cursor ve Windsurf klasörleri kontrol ediliyor."
      : "Checking Antigravity, Claude, Codex, Cursor, and Windsurf folders.");

  return (
    <GlassSurface radius={16} className="p-4 sm:p-5 space-y-3" data-testid="skills-scan-progress">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div
            className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0"
            style={{
              background: isAi ? "var(--violet-soft)" : "var(--accent-soft)",
              color: isAi ? "var(--violet)" : "var(--accent)",
            }}
          >
            {isAi ? (
              <Sparkles className="w-4 h-4 animate-pulse" />
            ) : (
              <Loader2 className="w-4 h-4 animate-spin" />
            )}
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="tabular-num font-semibold text-[14px]" style={{ color: "var(--ink-strong)" }}>
                {title}
              </span>
              {progress?.ai_provider && (
                <StatusPill tone="accent" label={progress.ai_provider} />
              )}
              {total > 0 && (
                <span className="tabular-num text-[11.5px]" style={{ color: "var(--muted)" }}>
                  {tr ? `${total} öğe bulundu` : `${total} found`}
                </span>
              )}
            </div>
            <div className="text-[12.5px] truncate max-w-full" style={{ color: "var(--muted)" }}>
              {subtitle}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="mono-num text-[13px] font-semibold" style={{ color: "var(--ink-strong)" }}>
            %{pct}
          </span>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="btn-secondary !h-7 !px-2.5 text-[11.5px]"
              data-testid="skills-cancel-scan-btn"
            >
              <Square className="w-3 h-3" />
              <span>{tr ? "Durdur" : "Stop"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Determinate Progress Track */}
      <div
        className="w-full h-2 overflow-hidden"
        style={{ borderRadius: "var(--r-full)", background: "var(--subtle)" }}
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          style={{
            width: `${pct}%`,
            height: "100%",
            borderRadius: "var(--r-full)",
            background: isAi ? "var(--violet)" : "var(--accent)",
            transition: "width 240ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />
      </div>

      {/* Live Counters */}
      <div className="flex flex-wrap items-center gap-4 text-[11.5px] tabular-num" style={{ color: "var(--muted)" }}>
        <span>
          {tr ? "Önbellek:" : "Cached:"}{" "}
          <strong style={{ color: "var(--ink-strong)" }}>{progress?.cached_count ?? 0}</strong>
        </span>
        <span>
          {tr ? "Güvenli:" : "Safe:"}{" "}
          <strong style={{ color: "var(--safe)" }}>{progress?.safe_count ?? 0}</strong>
        </span>
        <span>
          {tr ? "Riskli:" : "Flagged:"}{" "}
          <strong style={{ color: (progress?.risky_count ?? 0) > 0 ? "var(--caution)" : "var(--ink-strong)" }}>
            {progress?.risky_count ?? 0}
          </strong>
        </span>
        {(progress?.fp_cleared ?? 0) > 0 && (
          <span>
            {tr ? "Temizlenen FP:" : "FP cleared:"}{" "}
            <strong style={{ color: "var(--violet)" }}>{progress?.fp_cleared}</strong>
          </span>
        )}
        {progress?.item_name && (
          <span className="ml-auto mono-num truncate max-w-[260px]" style={{ color: "var(--fg)" }}>
            {progress.item_kind ? `[${progress.item_kind}] ` : ""}
            {progress.item_name}
          </span>
        )}
      </div>
    </GlassSurface>
  );
}
