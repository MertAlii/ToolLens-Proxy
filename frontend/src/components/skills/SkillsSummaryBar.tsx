import { useRef, useState } from "react";
import { AlertTriangle, Download, FileArchive, FolderOpen, FolderSearch, Loader2, Puzzle, ShieldAlert, ShieldCheck } from "lucide-react";
import { Banner, Button, Card, EmptyState, Heading, ProgressBar, Text, TextInput } from "@astryxdesign/core";
import { buildSkillsExport, type SkillsExportFormat } from "../../lib/skillsExport";
import { useApp } from "../../lib/theme";
import { saveExportFile } from "../../lib/windowBridge";
import type { SkillArtifactItem, SkillDiscoverResponse } from "../../lib/types";
import { CountUp } from "../reactbits/CountUp";
import { MacSquircleIcon, StatusPill } from "../ui/Primitives";

export function mergeSkillItems(
  prev: SkillDiscoverResponse | null,
  added: SkillArtifactItem[],
  getKind: (item: SkillArtifactItem) => string,
): SkillDiscoverResponse {
  const norm = (s: string) => s.replace(/\\/g, "/").toLowerCase();
  const addedKeys = new Set(added.map((a) => norm(a.path)));
  const nextItems = [...added, ...(prev?.items ?? []).filter((it) => !addedKeys.has(norm(it.path)))];
  const byKind = (k: string) => nextItems.filter((i) => getKind(i) === k).length;
  return {
    scanned: true,
    files_scanned: nextItems.length,
    cached_count: prev?.cached_count ?? 0,
    rescanned_count: (prev?.rescanned_count ?? 0) + added.length,
    scanned_at: new Date().toISOString(),
    items: nextItems,
    counts: { total: nextItems.length, plugins: byKind("plugin"), skills: byKind("skill"), hooks: byKind("hook"), rules: byKind("rule") },
  };
}

export function SkillsCustomPathBar({
  value,
  onChange,
  onPickFolder,
  onSubmit,
  onUploadZip,
  busy,
  uploadingZip = false,
}: {
  value: string;
  onChange: (next: string) => void;
  onPickFolder: () => void;
  onSubmit: () => void;
  onUploadZip?: (file: File) => void;
  busy: boolean;
  uploadingZip?: boolean;
}) {
  const { resolvedLang, t } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const tr = resolvedLang === "tr";

  return (
    <Card padding={3} className="min-w-0">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="flex flex-col sm:flex-row gap-2 min-w-0"
      >
        <div className="flex-1 flex items-center gap-1.5 min-w-0">
          <div className="flex-1 min-w-0">
            <TextInput
              label={t("skills.scanPath")}
              isLabelHidden
              size="sm"
              width="100%"
              value={value}
              onChange={(next) => onChange(next)}
              placeholder={t("skills.customPlaceholder")}
              hasAutoFocus
              hasClear
            />
          </div>
          <Button
            size="sm"
            variant="secondary"
            isIconOnly
            icon={<FolderOpen className="w-3.5 h-3.5" />}
            label={tr ? "Klasör seç" : "Choose folder"}
            tooltip={tr ? "Klasör seç" : "Choose folder"}
            onClick={onPickFolder}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onUploadZip && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".zip"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) onUploadZip(f);
                }}
                data-testid="skills-zip-input"
              />
              <Button
                size="sm"
                variant="secondary"
                isDisabled={busy || uploadingZip}
                isLoading={uploadingZip}
                icon={<FileArchive className="w-3.5 h-3.5" />}
                label={tr ? ".zip Yükle & Tara" : "Upload .zip"}
                onClick={() => fileInputRef.current?.click()}
                data-testid="skills-upload-zip-btn"
              />
            </>
          )}
          <Button
            type="submit"
            size="sm"
            variant="primary"
            isDisabled={busy || uploadingZip || !value.trim()}
            isLoading={busy}
            icon={<FolderSearch className="w-3.5 h-3.5" />}
            label={t("scan.cta")}
          />
        </div>
      </form>
    </Card>
  );
}

export function SkillsScanProgressBanner() {
  const { resolvedLang } = useApp();
  const tr = resolvedLang === "tr";

  return (
    <Card padding={4} className="min-w-0" data-testid="skills-scan-progress">
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <Loader2 className="w-5 h-5 animate-spin shrink-0" style={{ color: "var(--accent)" }} />
          <div className="min-w-0">
            <Text type="label" color="primary" weight="semibold" display="block">
              {tr ? "Yerel eklenti ve skill dosyaları taranıyor…" : "Scanning local plugins and skill files…"}
            </Text>
            <Text type="supporting" color="secondary" display="block">
              {tr
                ? "Antigravity, Claude, Codex, Cursor ve Windsurf klasörleri kontrol ediliyor."
                : "Checking Antigravity, Claude, Codex, Cursor, and Windsurf folders."}
            </Text>
          </div>
        </div>
        <ProgressBar
          label={tr ? "Tarama sürüyor" : "Scan in progress"}
          isLabelHidden
          isIndeterminate
          variant="accent"
        />
      </div>
    </Card>
  );
}

export function SkillsUnscannedCard({ onStartScan }: { onStartScan: () => void }) {
  const { resolvedLang } = useApp();
  const tr = resolvedLang === "tr";

  return (
    <Card padding={6} className="min-w-0" data-testid="skills-unscanned-cta">
      <EmptyState
        icon={<MacSquircleIcon icon={ShieldCheck} tone="violet" size={44} />}
        title={tr ? "Eklentiler ve skill'ler henüz taranmadı" : "Plugins & skills haven't been scanned yet"}
        description={
          tr
            ? "ToolLens siz istemedikçe yerel dosyaları otomatik taramaz. İlk taramayı başlattığınızda temiz dosyalar önbelleğe kaydedilir ve sonraki açılışlarda anında görünür."
            : "ToolLens only scans local files when you ask. Once scanned, clean files are cached so they open immediately next time."
        }
        actions={
          <Button
            variant="primary"
            icon={<Puzzle className="w-4 h-4" />}
            label={tr ? "Eklentileri ve Skill'leri Tara" : "Scan Plugins & Skills"}
            onClick={onStartScan}
            data-testid="skills-initial-scan-btn"
          />
        }
      />
    </Card>
  );
}

export function SkillsSummaryBar({
  total,
  safe,
  caution,
  critical,
  cachedCount,
}: {
  total: number;
  safe: number;
  caution: number;
  critical: number;
  cachedCount?: number;
}) {
  const { resolvedLang, t } = useApp();
  const tr = resolvedLang === "tr";
  const risky = caution + critical;
  const denom = Math.max(1, total);

  const safePct = (safe / denom) * 100;
  const cautionPct = (caution / denom) * 100;
  const criticalPct = (critical / denom) * 100;

  const headline =
    total === 0
      ? tr
        ? "Henüz yerel eklenti veya skill bulunmadı"
        : "No local skills or plugins found yet"
      : risky === 0
        ? tr
          ? `Tüm öğeler temiz · ${safe} güvenli`
          : `Everything looks clean · ${safe} safe`
        : tr
          ? `${risky} öğe kontrol gerektiriyor · ${safe} güvenli`
          : `${risky} items to review · ${safe} safe`;

  return (
    <Card padding={4} className="min-w-0">
      <div className="space-y-4 min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Heading level={3} accessibilityLevel={2} className="m-0 tabular-num">
              {headline}
            </Heading>
            <Text type="supporting" color="secondary" as="p" className="m-0 mt-0.5">
              {tr
                ? `Bu bilgisayardaki ${total} yerel skill, eklenti, hook ve kural tarandı.`
                : `Checked ${total} local skills, plugins, hooks, and rules on this machine.`}
            </Text>
          </div>

          {typeof cachedCount === "number" && (
            <div data-testid="skills-cache-pill">
              <StatusPill
                tone="safe"
                label={`${t("skills.cacheLabel")}: ${cachedCount} ${t("skills.unchanged")}`}
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div
            className="px-3.5 py-3 flex items-center gap-3 rounded-[var(--r-md)] border border-[var(--border)]"
            style={{ background: "var(--surface)" }}
          >
            <MacSquircleIcon icon={ShieldCheck} tone="emerald" size={28} />
            <div className="min-w-0">
              <Text type="supporting" color="secondary" size="xsm" display="block">
                {t("verdict.safe")}
              </Text>
              <div className="tl-readout-num text-[1.35rem] leading-tight" style={{ color: "var(--ink-strong)" }}>
                <CountUp to={safe} />
              </div>
            </div>
          </div>

          <div
            className="px-3.5 py-3 flex items-center gap-3 rounded-[var(--r-md)] border border-[var(--border)]"
            style={{ background: "var(--surface)" }}
          >
            <MacSquircleIcon icon={AlertTriangle} tone="amber" size={28} />
            <div className="min-w-0">
              <Text type="supporting" color="secondary" size="xsm" display="block">
                {t("verdict.caution")}
              </Text>
              <div className="tl-readout-num text-[1.35rem] leading-tight" style={{ color: "var(--ink-strong)" }}>
                <CountUp to={caution} />
              </div>
            </div>
          </div>

          <div
            className="px-3.5 py-3 flex items-center gap-3 rounded-[var(--r-md)] border border-[var(--border)]"
            style={{ background: "var(--surface)" }}
          >
            <MacSquircleIcon icon={ShieldAlert} tone="crimson" size={28} />
            <div className="min-w-0">
              <Text type="supporting" color="secondary" size="xsm" display="block">
                {tr ? "Kritik" : "Critical"}
              </Text>
              <div className="tl-readout-num text-[1.35rem] leading-tight" style={{ color: "var(--ink-strong)" }}>
                <CountUp to={critical} />
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div
            className="w-full h-2 flex overflow-hidden p-[1px] gap-[2px] rounded-full border border-[var(--border)]"
            style={{ background: "var(--surface)" }}
            aria-hidden="true"
          >
            {safe > 0 && (
              <div className="rounded-full" style={{ width: `${safePct}%`, background: "var(--safe-dot)" }} />
            )}
            {caution > 0 && (
              <div className="rounded-full" style={{ width: `${cautionPct}%`, background: "var(--caution)" }} />
            )}
            {critical > 0 && (
              <div className="rounded-full" style={{ width: `${criticalPct}%`, background: "var(--critical)" }} />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StatusPill tone="safe" label={`${t("verdict.safe")} · ${safe}`} />
            <StatusPill tone="caution" label={`${t("verdict.caution")} · ${caution}`} />
            <StatusPill tone="critical" label={`${tr ? "Kritik" : "Critical"} · ${critical}`} />
          </div>
        </div>
      </div>
    </Card>
  );
}

export function SkillsExportBar({ items }: { items: SkillArtifactItem[] }) {
  const { resolvedLang } = useApp();
  const tr = resolvedLang === "tr";
  const [busyFmt, setBusyFmt] = useState<SkillsExportFormat | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const handleExport = async (fmt: SkillsExportFormat) => {
    if (!items.length || busyFmt) return;
    setBusyFmt(fmt);
    setNote(null);
    try {
      const { filename, content, mime } = buildSkillsExport(items, fmt, resolvedLang);
      const res = await saveExportFile(filename, content, mime);
      setNote({
        ok: res.saved,
        text: res.saved
          ? tr ? `Rapor indirildi: ${res.path || filename}` : `Report exported: ${res.path || filename}`
          : tr ? "Dışa aktarma başarısız." : "Export failed.",
      });
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusyFmt(null);
    }
  };

  return (
    <div className="space-y-2 min-w-0" data-testid="skills-export-bar">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg border border-[var(--border)]" style={{ background: "var(--color-background-card)" }}>
        <Text type="supporting" color="secondary">
          {tr ? `Raporu dışa aktar (${items.length} öğe)` : `Export report (${items.length} items)`}
        </Text>
        <div className="flex flex-wrap items-center gap-1.5">
          {(["json", "csv", "md", "html"] as const).map((fmt) => (
            <Button
              key={fmt}
              variant="secondary"
              size="sm"
              isLoading={busyFmt === fmt}
              isDisabled={busyFmt !== null || items.length === 0}
              icon={<Download className="w-3.5 h-3.5" />}
              label={fmt.toUpperCase()}
              onClick={() => void handleExport(fmt)}
              data-testid={`skills-export-${fmt}-btn`}
            />
          ))}
        </div>
      </div>
      {note && (
        <Banner
          status={note.ok ? "success" : "error"}
          title={note.text}
          isDismissable
          dismissLabel={tr ? "Kapat" : "Dismiss"}
          onDismiss={() => setNote(null)}
        />
      )}
    </div>
  );
}
