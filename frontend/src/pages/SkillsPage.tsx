import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FolderSearch, Puzzle, RefreshCw, Search } from "lucide-react";
import { api } from "../lib/api";
import { useApp } from "../lib/theme";
import { useDataCache } from "../lib/dataCache";
import type { SkillAiMode } from "../lib/skillsStream";
import { pickLocalPath } from "../lib/windowBridge";
import type { SkillArtifactItem } from "../lib/types";
import { GlassSurface } from "../components/reactbits/GlassSurface";
import { InfoTip } from "../components/ui/InfoTip";
import { MacSelect, type MacSelectOption } from "../components/ui/MacSelect";
import { MacSegmented } from "../components/ui/MacSegmented";
import { ClientIcon, MacSquircleIcon, ToggleSwitch } from "../components/ui/Primitives";
import {
  mergeSkillItems,
  SkillsCustomPathBar,
  SkillsSummaryBar,
  SkillsUnscannedCard,
} from "../components/skills/SkillsSummaryBar";
import { SkillsProgressCard } from "../components/skills/SkillsProgressCard";
import { SkillsTable } from "../components/skills/SkillsTable";

type RiskFilter = "all" | "risky" | "safe";
type KindFilter = "all" | "skills" | "plugins" | "hooks" | "rules" | "scripts";

function getArtifactKind(item: SkillArtifactItem): string {
  return (item.artifact_kind || item.kind || "skill").toLowerCase();
}

function isCriticalItem(item: SkillArtifactItem): boolean {
  return item.verdict === "critical_risk" || item.verdict === "high_risk";
}

function isSafeItem(item: SkillArtifactItem): boolean {
  return item.verdict === "safe" && (Boolean(item.ai_reviewed) || item.findings.length === 0);
}

export function SkillsPage() {
  const { resolvedLang, settings, updateSettings, openAiWithContext, t } = useApp();
  const { skillsData, setSkillsData, skillsBusy, skillsProgress, refreshSkills, cancelSkillsScan, aiProviders } = useDataCache();
  const hasAi = aiProviders.some((p) => p.available);
  const [aiMode, setAiMode] = useState<SkillAiMode>("all");
  const effectiveAiMode: SkillAiMode = hasAi ? aiMode : "off";
  const [searchParams] = useSearchParams();
  const tr = resolvedLang === "tr";

  const [cacheChecked, setCacheChecked] = useState(Boolean(skillsData));
  const [savingWatch, setSavingWatch] = useState(false);
  const [riskFilter, setRiskFilter] = useState<RiskFilter>("risky");
  const [userPickedFilter, setUserPickedFilter] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [query, setQuery] = useState("");
  const [showCustomBar, setShowCustomBar] = useState(false);
  const [customPath, setCustomPath] = useState("");
  const [scanningPath, setScanningPath] = useState(false);
  const [uploadingZip, setUploadingZip] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load ONLY cached results on mount — never auto-scan when cache is empty & auto_scan_skills is off
  useEffect(() => {
    let active = true;
    if (skillsData) { setCacheChecked(true); return; }
    api.getCachedSkills()
      .then((cached) => { if (active) { setSkillsData(cached); setCacheChecked(true); } })
      .catch(() => { if (active) setCacheChecked(true); });
    return () => { active = false; };
  }, [skillsData, setSkillsData]);

  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab === "plugins" || tab === "skills" || tab === "hooks" || tab === "rules") {
      setKindFilter(tab);
      setRiskFilter("all");
      setUserPickedFilter(true);
    }
  }, [searchParams]);

  const items = skillsData?.items ?? [];
  const isScanned = Boolean(skillsData?.scanned) || items.length > 0;

  const counts = useMemo(() => {
    let safe = 0, caution = 0, critical = 0, skills = 0, plugins = 0, hooks = 0, rules = 0, scripts = 0;
    for (const item of items) {
      if (isSafeItem(item)) safe += 1;
      else if (isCriticalItem(item)) critical += 1;
      else caution += 1;
      const kd = getArtifactKind(item);
      if (kd === "plugin") plugins += 1;
      else if (kd === "hook") hooks += 1;
      else if (kd === "rule") rules += 1;
      else if (kd === "script") scripts += 1;
      else skills += 1;
    }
    return { total: items.length, safe, caution, critical, risky: caution + critical, skills, plugins, hooks, rules, scripts };
  }, [items]);

  // Smart default: highlight flagged items when present, or show all safe items cleanly when all clear
  useEffect(() => {
    if (!userPickedFilter && counts.total > 0) {
      setRiskFilter(counts.risky > 0 ? "risky" : "all");
    }
  }, [counts.total, counts.risky, userPickedFilter]);

  const sourceOptions = useMemo<Array<MacSelectOption<string>>>(
    () => [
      { value: "all", label: tr ? "Uygulama: Tümü" : "App: All" },
      { value: "antigravity", label: "Antigravity", icon: <ClientIcon name="antigravity" size={13} /> },
      { value: "claude", label: "Claude Code", icon: <ClientIcon name="claude" size={13} /> },
      { value: "codex", label: "Codex", icon: <ClientIcon name="codex" size={13} /> },
      { value: "cursor", label: "Cursor", icon: <ClientIcon name="cursor" size={13} /> },
      { value: "windsurf", label: "Windsurf", icon: <ClientIcon name="windsurf" size={13} /> },
      { value: "custom", label: tr ? "Özel" : "Custom" },
    ],
    [tr],
  );

  const categoryPills: Array<{ key: KindFilter; label: string; count: number }> = [
    { key: "all", label: tr ? "Tümü" : "All", count: counts.total },
    { key: "skills", label: "Skills", count: counts.skills },
    { key: "plugins", label: tr ? "Eklentiler" : "Plugins", count: counts.plugins },
    { key: "hooks", label: "Hooks", count: counts.hooks },
    { key: "rules", label: tr ? "Kurallar" : "Rules", count: counts.rules },
    ...(counts.scripts > 0 ? [{ key: "scripts" as KindFilter, label: tr ? "Betikler" : "Scripts", count: counts.scripts }] : []),
  ];

  const scopedItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const kindTarget = kindFilter === "all" ? null : kindFilter.replace(/s$/, "");
    return items.filter((item) => {
      if (sourceFilter !== "all" && !(item.client || "custom").toLowerCase().includes(sourceFilter)) return false;
      const kd = getArtifactKind(item);
      if (kindTarget && kd !== kindTarget) return false;
      return !q || `${item.name} ${item.path} ${item.client} ${kd}`.toLowerCase().includes(q);
    });
  }, [items, sourceFilter, kindFilter, query]);

  const scopedSafeCount = useMemo(() => scopedItems.filter(isSafeItem).length, [scopedItems]);

  const filtered = useMemo(
    () => scopedItems.filter((item) => riskFilter === "all" || (riskFilter === "safe" ? isSafeItem(item) : !isSafeItem(item))),
    [scopedItems, riskFilter],
  );

  const handleToggleAutoWatch = async (next: boolean) => {
    setSavingWatch(true);
    setError(null);
    try {
      await updateSettings({ auto_scan_skills: next });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingWatch(false);
    }
  };

  const handlePickCustomFolder = async () => {
    const picked = await pickLocalPath("folder");
    if (picked) setCustomPath(picked);
  };

  const mergeAddedItems = (added: SkillArtifactItem[]) => {
    setSkillsData((prev) => mergeSkillItems(prev, added, getArtifactKind));
    setRiskFilter("all");
    setUserPickedFilter(true);
    setShowCustomBar(false);
  };

  const handleScanCustom = async () => {
    const p = customPath.trim();
    if (!p || scanningPath) return;
    setScanningPath(true);
    setError(null);
    try {
      const res = await api.scanSkillPath(p);
      mergeAddedItems(res.items.length ? res.items : [{
        id: `custom:${p}:${Date.now()}`, client: "custom", kind: "skill", artifact_kind: "skill",
        name: p.split(/[\\/]/).filter(Boolean).pop() || p, path: p, verdict: "safe", risk_level: "safe",
        cached: false, scanned_at: new Date().toISOString(), findings: [],
      }]);
      setCustomPath("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setScanningPath(false);
    }
  };

  const handleUploadZip = async (file: File) => {
    if (uploadingZip) return;
    setUploadingZip(true);
    setError(null);
    try {
      const res = await api.uploadSkillZip(file);
      const label = res.filename || file.name;
      mergeAddedItems(res.items.length ? res.items : [{
        id: `zip:${label}:${Date.now()}`, client: "custom", kind: "skill", artifact_kind: "skill",
        name: label, path: `zip://${label}`, verdict: "safe", risk_level: "safe",
        cached: false, scanned_at: new Date().toISOString(), findings: [],
      }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setUploadingZip(false);
    }
  };

  const askAi = (item: SkillArtifactItem) => {
    const kd = getArtifactKind(item);
    openAiWithContext(
      {
        page: "skills",
        title: `${item.name} (${item.client})`,
        summary: `${kd} — ${item.path}`,
        data: item,
      },
      tr
        ? `${item.name} (${kd}) için tespit edilen riskleri sade bir dille açıkla ve ne yapmam gerektiğini söyle.`
        : `Explain the risks found in ${item.name} (${kd}) in plain English and tell me what I should do.`,
    );
  };

  return (
    <div className="space-y-5 min-w-0 max-w-full">
      {/* Header with Auto-Watch toggle + InfoTip + Scan CTA */}
      <header className="flex flex-wrap items-center justify-between gap-3 min-w-0">
        <div className="flex items-center gap-3 min-w-0">
          <MacSquircleIcon icon={Puzzle} tone="violet" size={34} />
          <div className="min-w-0">
            <h1 className="m-0" style={{ color: "var(--fg)", fontWeight: 600 }}>
              {tr ? "Eklentiler & Skills" : "Plugins & Skills"}
            </h1>
            <p className="m-0 mt-0.5" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
              {t("skills.subtitle")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
          {/* Auto-watch new skills/plugins toggle */}
          <div
            className="inline-flex items-center gap-2 px-3 h-9 max-w-full"
            style={{
              borderRadius: "var(--r-md)",
              background: "var(--surface)",
              border: "1px solid var(--border)",
            }}
            data-testid="skills-autowatch-box"
          >
            <span style={{ fontSize: "var(--text-meta)", color: "var(--fg)", fontWeight: 500 }}>
              {tr ? "Otomatik izleme" : "Auto-watch"}
            </span>
            <InfoTip
              title={tr ? "Otomatik izleme" : "Auto-watch new skills & plugins"}
              bullets={tr ? [
                "Açıkken yeni veya değişen eklenti ve skill dosyalarını otomatik tarar.",
                "Kapalıyken yalnızca 'Şimdi Tara' dediğinizde tarama yapılır.",
                "Değişmeyen güvenli dosyalar önbellekten anında gösterilir.",
              ] : [
                "When on, watches for new or modified plugins and skills and scans only changes.",
                "When off, scans only run when you click Scan Now.",
                "Unchanged safe items load immediately from cache.",
              ]}
            />
            <ToggleSwitch
              checked={Boolean(settings.auto_scan_skills)}
              disabled={savingWatch}
              onChange={(next) => void handleToggleAutoWatch(next)}
              label={tr ? "Yeni eklenti ve skill'leri otomatik izle" : "Auto-watch new plugins and skills"}
            />
          </div>

          <button
            type="button"
            onClick={() => setShowCustomBar((v) => !v)}
            className="btn-secondary"
          >
            <FolderSearch className="w-3.5 h-3.5" />
            {t("skills.scanPath")}
          </button>

              <MacSegmented<SkillAiMode>
                value={effectiveAiMode}
                onChange={setAiMode}
                ariaLabel={tr ? "Tarama modu" : "Scan mode"}
                options={[
                  { value: "all", label: tr ? "Tam AI" : "Full AI" },
                  { value: "flagged", label: tr ? "Şüpheliler" : "Flagged" },
                  { value: "off", label: tr ? "Statik" : "Static" },
                ]}
              />
              <button type="button" onClick={() => void refreshSkills(isScanned, effectiveAiMode)} disabled={skillsBusy} className="btn-primary" data-testid="skills-rescan-btn">
                <RefreshCw className={`w-3.5 h-3.5 ${skillsBusy ? "animate-spin" : ""}`} />
                {skillsBusy ? (tr ? "Taranıyor…" : "Scanning…") : isScanned ? t("skills.rescan") : (tr ? "Şimdi Tara" : "Scan Now")}
              </button>
        </div>
      </header>

      {showCustomBar && (
        <SkillsCustomPathBar
          value={customPath}
          onChange={setCustomPath}
          onPickFolder={() => void handlePickCustomFolder()}
          onSubmit={() => void handleScanCustom()}
          onUploadZip={(file) => void handleUploadZip(file)}
          busy={scanningPath}
          uploadingZip={uploadingZip}
        />
      )}

      {error && (
        <div
          className="py-2.5 px-3.5"
          style={{
            borderRadius: "var(--r-md)",
            background: "var(--critical-bg)",
            color: "var(--critical)",
            fontSize: "var(--text-meta)",
          }}
        >
          {error}
        </div>
      )}

      {skillsBusy && <SkillsProgressCard progress={skillsProgress} onCancel={cancelSkillsScan} />}

      {cacheChecked && !isScanned && !skillsBusy ? (
        <SkillsUnscannedCard onStartScan={() => void refreshSkills(false, effectiveAiMode)} />
      ) : isScanned ? (
        <>
          <SkillsSummaryBar
            total={counts.total}
            safe={counts.safe}
            caution={counts.caution}
            critical={counts.critical}
            cachedCount={skillsData?.cached_count}
          />

          {/* Filter Strip: Category Pills + Search + Risk Segmented + App MacSelect */}
          <GlassSurface radius={16} className="p-3 space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5" data-testid="skills-category-pills">
              {categoryPills.map((pill) => {
                const active = kindFilter === pill.key;
                return (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => {
                      setKindFilter(pill.key);
                      setUserPickedFilter(true);
                    }}
                    className={active ? "btn-primary !h-7 !px-2.5 tabular-num" : "btn-secondary !h-7 !px-2.5 tabular-num"}
                    style={{ fontSize: "var(--text-caption)" }}
                  >
                    {pill.label} ({pill.count})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[180px]">
                <Search
                  className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: "var(--muted)" }}
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={tr ? "Ad, yol veya uygulama ara…" : "Filter by name, path, or app…"}
                  className="field !h-8 !pl-8"
                />
              </div>

              <MacSegmented<RiskFilter>
                value={riskFilter}
                onChange={(next) => {
                  setRiskFilter(next);
                  setUserPickedFilter(true);
                }}
                ariaLabel={tr ? "Risk filtresi" : "Risk filter"}
                options={[
                  { value: "all", label: t("skills.all") },
                  { value: "risky", label: tr ? "Kontrol Gereken" : "To Review" },
                  { value: "safe", label: t("verdict.safe") },
                ]}
              />

              <MacSelect
                value={sourceFilter}
                options={sourceOptions}
                onChange={setSourceFilter}
                ariaLabel={tr ? "Kaynak filtresi" : "Source filter"}
                className="min-w-0 w-full sm:w-auto sm:min-w-[152px]"
              />
            </div>
          </GlassSurface>

          {filtered.length === 0 ? (
            <GlassSurface radius={18} className="p-8 text-center space-y-2">
              <p className="m-0" style={{ color: "var(--muted)", fontSize: "var(--text-body)" }}>
                {riskFilter === "risky" && scopedSafeCount > 0
                  ? tr
                    ? `Bu filtrede incelenecek sorun yok. Eşleşen ${scopedSafeCount} öğenin tamamı güvenli.`
                    : `Nothing flagged in this view. All ${scopedSafeCount} matching items passed checks.`
                  : t("skills.empty")}
              </p>
              {riskFilter === "risky" && scopedSafeCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setRiskFilter("all");
                    setUserPickedFilter(true);
                  }}
                  className="btn-secondary"
                >
                  {tr
                    ? `Güvenli öğeleri göster (${scopedSafeCount})`
                    : `View safe items (${scopedSafeCount})`}
                </button>
              )}
            </GlassSurface>
          ) : (
            <SkillsTable items={filtered} onAskAi={askAi} />
          )}
        </>
      ) : null}
    </div>
  );
}
