import { useRef } from "react";
import { motion } from "motion/react";
import { AlertTriangle, FileArchive, FolderOpen, FolderSearch, Loader2, Puzzle, ShieldAlert, ShieldCheck } from "lucide-react";
import { useApp } from "../../lib/theme";
import type { SkillArtifactItem, SkillDiscoverResponse } from "../../lib/types";
import { GlassSurface } from "../reactbits/GlassSurface";
import { SpotlightCard } from "../reactbits/SpotlightCard";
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
    <GlassSurface radius={16} className="p-3">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="flex flex-col sm:flex-row gap-2"
      >
        <div className="relative flex-1 flex items-center gap-1.5">
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={t("skills.customPlaceholder")}
            className="field flex-1"
            autoFocus
          />
          <button
            type="button"
            onClick={onPickFolder}
            className="btn-secondary shrink-0"
            title={tr ? "Klasör seç" : "Choose folder"}
            aria-label={tr ? "Klasör seç" : "Choose folder"}
          >
            <FolderOpen className="w-3.5 h-3.5" />
          </button>
        </div>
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
            <button
              type="button"
              disabled={busy || uploadingZip}
              onClick={() => fileInputRef.current?.click()}
              className="btn-secondary shrink-0"
              data-testid="skills-upload-zip-btn"
            >
              {uploadingZip ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileArchive className="w-3.5 h-3.5" />}
              <span>{tr ? ".zip Yükle & Tara" : "Upload .zip"}</span>
            </button>
          </>
        )}
        <button type="submit" disabled={busy || uploadingZip || !value.trim()} className="btn-primary shrink-0">
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderSearch className="w-3.5 h-3.5" />}
          {t("scan.cta")}
        </button>
      </form>
    </GlassSurface>
  );
}

export function SkillsScanProgressBanner() {
  const { resolvedLang, resolvedReducedMotion } = useApp();
  const tr = resolvedLang === "tr";

  return (
    <GlassSurface radius={18} className="p-5 space-y-3" data-testid="skills-scan-progress">
      <div className="flex items-center gap-3">
        <Loader2 className="w-5 h-5 animate-spin shrink-0" style={{ color: "var(--accent)" }} />
        <div className="min-w-0">
          <div style={{ fontSize: "var(--text-body)", fontWeight: 600, color: "var(--fg)" }}>
            {tr ? "Yerel eklenti ve skill dosyaları taranıyor…" : "Scanning local plugins and skill files…"}
          </div>
          <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)" }}>
            {tr
              ? "Antigravity, Claude, Codex, Cursor ve Windsurf klasörleri kontrol ediliyor."
              : "Checking Antigravity, Claude, Codex, Cursor, and Windsurf folders."}
          </div>
        </div>
      </div>
      <div
        className="w-full h-1.5 overflow-hidden"
        style={{ borderRadius: "var(--r-full)", background: "var(--subtle)" }}
      >
        <motion.div
          initial={resolvedReducedMotion ? false : { x: "-60%" }}
          animate={resolvedReducedMotion ? undefined : { x: "160%" }}
          transition={{ duration: 1.3, repeat: Infinity, ease: "easeInOut" }}
          style={{
            width: "40%",
            height: "100%",
            borderRadius: "var(--r-full)",
            background: "var(--accent)",
          }}
        />
      </div>
    </GlassSurface>
  );
}

export function SkillsUnscannedCard({ onStartScan }: { onStartScan: () => void }) {
  const { resolvedLang } = useApp();
  const tr = resolvedLang === "tr";

  return (
    <SpotlightCard className="p-7 sm:p-9 text-center space-y-4" data-testid="skills-unscanned-cta">
      <div className="flex justify-center">
        <MacSquircleIcon icon={ShieldCheck} tone="violet" size={44} />
      </div>
      <div className="max-w-lg mx-auto space-y-1.5">
        <h2 className="m-0" style={{ fontSize: "var(--text-title)", fontWeight: 600, color: "var(--fg)" }}>
          {tr ? "Eklentiler ve skill'ler henüz taranmadı" : "Plugins & skills haven't been scanned yet"}
        </h2>
        <p className="m-0 leading-relaxed" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
          {tr
            ? "ToolLens siz istemedikçe yerel dosyaları otomatik taramaz. İlk taramayı başlattığınızda temiz dosyalar önbelleğe kaydedilir ve sonraki açılışlarda anında görünür."
            : "ToolLens only scans local files when you ask. Once scanned, clean files are cached so they open immediately next time."}
        </p>
      </div>
      <div className="flex justify-center pt-1">
        <button
          type="button"
          onClick={onStartScan}
          className="btn-primary !px-5 !h-10"
          data-testid="skills-initial-scan-btn"
        >
          <Puzzle className="w-4 h-4" />
          {tr ? "Eklentileri ve Skill'leri Tara" : "Scan Plugins & Skills"}
        </button>
      </div>
    </SpotlightCard>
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
    <SpotlightCard className="p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p
            className="m-0 tabular-num"
            style={{ fontSize: "var(--text-title)", color: "var(--fg)", fontWeight: 600 }}
          >
            {headline}
          </p>
          <p className="m-0 mt-0.5" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
            {tr
              ? `Bu bilgisayardaki ${total} yerel skill, eklenti, hook ve kural tarandı.`
              : `Checked ${total} local skills, plugins, hooks, and rules on this machine.`}
          </p>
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

      {/* 3 CountUp Metric Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div
          className="px-3.5 py-3 flex items-center gap-3"
          style={{
            borderRadius: "var(--r-md)",
            background: "var(--subtle)",
            border: "1px solid var(--border)",
          }}
        >
          <MacSquircleIcon icon={ShieldCheck} tone="emerald" size={28} />
          <div className="min-w-0">
            <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)", fontWeight: 500 }}>
              {t("verdict.safe")}
            </div>
            <div style={{ fontSize: "1.35rem", fontWeight: 600, color: "var(--fg)", lineHeight: 1.15 }}>
              <CountUp to={safe} />
            </div>
          </div>
        </div>

        <div
          className="px-3.5 py-3 flex items-center gap-3"
          style={{
            borderRadius: "var(--r-md)",
            background: "var(--subtle)",
            border: "1px solid var(--border)",
          }}
        >
          <MacSquircleIcon icon={AlertTriangle} tone="amber" size={28} />
          <div className="min-w-0">
            <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)", fontWeight: 500 }}>
              {t("verdict.caution")}
            </div>
            <div style={{ fontSize: "1.35rem", fontWeight: 600, color: "var(--fg)", lineHeight: 1.15 }}>
              <CountUp to={caution} />
            </div>
          </div>
        </div>

        <div
          className="px-3.5 py-3 flex items-center gap-3"
          style={{
            borderRadius: "var(--r-md)",
            background: "var(--subtle)",
            border: "1px solid var(--border)",
          }}
        >
          <MacSquircleIcon icon={ShieldAlert} tone="crimson" size={28} />
          <div className="min-w-0">
            <div style={{ fontSize: "var(--text-caption)", color: "var(--muted)", fontWeight: 500 }}>
              {tr ? "Kritik" : "Critical"}
            </div>
            <div style={{ fontSize: "1.35rem", fontWeight: 600, color: "var(--fg)", lineHeight: 1.15 }}>
              <CountUp to={critical} />
            </div>
          </div>
        </div>
      </div>

      {/* Multi-segment rounded distribution bar using pure semantic theme tokens */}
      <div className="space-y-2">
        <div
          className="w-full h-2 flex overflow-hidden p-[1px] gap-[2px]"
          style={{
            borderRadius: "var(--r-full)",
            background: "var(--subtle)",
            border: "1px solid var(--border)",
          }}
          aria-hidden="true"
        >
          {safe > 0 && (
            <div style={{ width: `${safePct}%`, borderRadius: "var(--r-full)", background: "var(--safe)" }} />
          )}
          {caution > 0 && (
            <div style={{ width: `${cautionPct}%`, borderRadius: "var(--r-full)", background: "var(--caution)" }} />
          )}
          {critical > 0 && (
            <div style={{ width: `${criticalPct}%`, borderRadius: "var(--r-full)", background: "var(--critical)" }} />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusPill tone="safe" label={`${t("verdict.safe")} · ${safe}`} />
          <StatusPill tone="caution" label={`${t("verdict.caution")} · ${caution}`} />
          <StatusPill tone="critical" label={`${tr ? "Kritik" : "Critical"} · ${critical}`} />
        </div>
      </div>
    </SpotlightCard>
  );
}
