import { Loader2, Sparkles, Square } from "lucide-react";
import { Badge, Button, Card, Code, ProgressBar, Text } from "@astryxdesign/core";
import { useApp } from "../../lib/theme";
import type { SkillScanProgress } from "../../lib/skillsStream";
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
      ? `AI İncelemesi · ${aiCurrent} / ${aiTotal || total}`
      : `AI Review · ${aiCurrent} / ${aiTotal || total}`
    : stage === "ai_unavailable"
      ? tr
        ? "AI sağlayıcı bulunamadı — statik kontrol tamamlanıyor"
        : "No AI provider available — finishing static check"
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
    <Card padding={4} className="min-w-0" data-testid="skills-scan-progress">
      <div className="space-y-3 min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-3 min-w-0">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div
              className="w-9 h-9 rounded-[var(--r-md)] flex items-center justify-center shrink-0"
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
            <div className="min-w-0 space-y-0.5 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <Text type="label" color="primary" weight="semibold" hasTabularNumbers>
                  {title}
                </Text>
                {progress?.ai_provider && (
                  <StatusPill tone="accent" label={progress.ai_provider} />
                )}
                {total > 0 && (
                  <Badge
                    variant="neutral"
                    label={tr ? `${total} öğe` : `${total} found`}
                  />
                )}
              </div>
              <Text type="supporting" color="secondary" as="p" maxLines={1} className="m-0">
                {subtitle}
              </Text>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Text type="code" color="primary" weight="semibold" hasTabularNumbers>
              {tr ? `%${pct}` : `${pct}%`}
            </Text>
            {onCancel && (
              <Button
                size="sm"
                variant="secondary"
                icon={<Square className="w-3 h-3" />}
                label={tr ? "Durdur" : "Stop"}
                onClick={onCancel}
                data-testid="skills-cancel-scan-btn"
              />
            )}
          </div>
        </div>

        <ProgressBar
          label={title}
          isLabelHidden
          value={pct}
          max={100}
          variant={isAi ? "accent" : "neutral"}
        />

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] tabular-num" style={{ color: "var(--muted)" }}>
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
            <Code color="primary" className="sm:ml-auto truncate max-w-full sm:max-w-[280px] text-[11.5px]">
              {progress.item_kind ? `[${progress.item_kind}] ` : ""}
              {progress.item_name}
            </Code>
          )}
        </div>
      </div>
    </Card>
  );
}
