import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FolderSearch, Puzzle, RefreshCw } from "lucide-react";
import { Badge, Banner, Button, Card, EmptyState, Heading, Tab, TabList, Text, TextInput } from "@astryxdesign/core";
import { api } from "../lib/api";
import { useApp } from "../lib/theme";
import { useDataCache } from "../lib/dataCache";
import type { SkillAiMode } from "../lib/skillsStream";
import { pickLocalPath } from "../lib/windowBridge";
import type { SkillArtifactItem } from "../lib/types";
import { InfoTip } from "../components/ui/InfoTip";
import { MacSelect, type MacSelectOption } from "../components/ui/MacSelect";
import { MacSegmented } from "../components/ui/MacSegmented";
import { ClientIcon, MacSquircleIcon, ToggleSwitch } from "../components/ui/Primitives";
import {
  mergeSkillItems,
  SkillsCustomPathBar,
  SkillsExportBar,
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
  const [stoppedCount, setStoppedCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  useEffect(() => {
    if (!userPickedFilter && counts.total > 0) {
      setRiskFilter(counts.risky > 0 ? "risky" : "all");
    }
  }, [counts.total, counts.risky, userPickedFilter]);

  const sourceOptions = useMemo<Array<MacSelectOption<string>>>(() => [
    { value: "all", label: tr ? "Uygulama: Tümü" : "App: All" },
    { value: "antigravity", label: "Antigravity", icon: <ClientIcon name="antigravity" size={13} /> },
    { value: "claude", label: "Claude Code", icon: <ClientIcon name="claude" size={13} /> },
    { value: "codex", label: "Codex", icon: <ClientIcon name="codex" size={13} /> },
    { value: "cursor", label: "Cursor", icon: <ClientIcon name="cursor" size={13} /> },
    { value: "windsurf", label: "Windsurf", icon: <ClientIcon name="windsurf" size={13} /> },
    { value: "custom", label: tr ? "Özel" : "Custom" },
  ], [tr]);

  const categoryTabs: Array<{ key: KindFilter; label: string; count: number }> = [
    { key: "all", label: tr ? "Tümü" : "All", count: counts.total },
    { key: "plugins", label: tr ? "Eklentiler" : "Plugins", count: counts.plugins },
    { key: "skills", label: "Skills", count: counts.skills },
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
      <header className="flex flex-wrap items-center justify-between gap-3 min-w-0">
        <div className="flex items-center gap-3 min-w-0">
          <MacSquircleIcon icon={Puzzle} tone="violet" size={34} />
          <div className="min-w-0">
            <Heading level={1} className="m-0">
              {tr ? "Eklentiler & Skills" : "Plugins & Skills"}
            </Heading>
            <Text type="supporting" color="secondary" as="p" className="m-0 mt-0.5">
              {t("skills.subtitle")}
            </Text>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
          <div
            className="inline-flex items-center gap-2 px-3 h-9 max-w-full rounded-[var(--r-md)] border border-[var(--border)]"
            style={{ background: "var(--surface)" }}
            data-testid="skills-autowatch-box"
          >
            <Text type="label" color="primary" weight="medium">
              {tr ? "Otomatik izleme" : "Auto-watch"}
            </Text>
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

          <Button
            size="sm"
            variant="secondary"
            icon={<FolderSearch className="w-3.5 h-3.5" />}
            label={t("skills.scanPath")}
            onClick={() => setShowCustomBar((v) => !v)}
          />

          <MacSegmented<SkillAiMode>
            value={aiMode === "flagged" ? "flagged" : "all"}
            onChange={(next) => setAiMode(next)}
            ariaLabel={tr ? "Tarama modu" : "Scan mode"}
            options={[
              { value: "all", label: t("skills.aiModeFull") },
              { value: "flagged", label: t("skills.aiModeFlagged") },
            ]}
          />

          <Button
            size="sm"
            variant="primary"
            isLoading={skillsBusy}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            label={skillsBusy ? (tr ? "Taranıyor…" : "Scanning…") : isScanned ? t("skills.rescan") : (tr ? "Şimdi Tara" : "Scan Now")}
            onClick={() => {
              setStoppedCount(null);
              void refreshSkills(isScanned, effectiveAiMode);
            }}
            data-testid="skills-rescan-btn"
          />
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
        <Banner
          status="error"
          collapsible={false}
          isDismissable
          onDismiss={() => setError(null)}
          dismissLabel={tr ? "Kapat" : "Dismiss"}
          title={error}
        />
      )}

      {stoppedCount !== null && !skillsBusy && (
        <div data-testid="skills-stopped-banner">
          <Banner
            status="info" collapsible={false} isDismissable
            onDismiss={() => setStoppedCount(null)} dismissLabel={tr ? "Kapat" : "Dismiss"}
            title={t("skills.stoppedBannerTitle")}
            description={t("skills.stoppedBannerDesc").replace("{count}", String(stoppedCount))}
          />
        </div>
      )}
      {skillsBusy && <SkillsProgressCard progress={skillsProgress} onCancel={() => void cancelSkillsScan().then(setStoppedCount)} />}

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
          <SkillsExportBar items={filtered.length > 0 ? filtered : items} />

          <Card padding={3} className="min-w-0">
            <div className="space-y-3 min-w-0">
              <div className="min-w-0 max-w-full" data-testid="skills-category-pills">
                <TabList value={kindFilter} onChange={(val) => { setKindFilter(val as KindFilter); setUserPickedFilter(true); }} hasDivider size="sm">
                  {categoryTabs.map((tab) => (
                    <Tab key={tab.key} value={tab.key} label={tab.label} endContent={<Badge variant="neutral" label={String(tab.count)} />} />
                  ))}
                </TabList>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <div className="flex-1 min-w-[180px]">
                  <TextInput
                    type="search"
                    size="sm"
                    width="100%"
                    label={tr ? "Ara" : "Filter"}
                    isLabelHidden
                    startIcon="search"
                    hasClear
                    value={query}
                    onChange={(val) => setQuery(val)}
                    placeholder={tr ? "Ad, yol veya uygulama ara…" : "Filter by name, path, or app…"}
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
            </div>
          </Card>

          {filtered.length === 0 ? (
            <Card padding={6} className="min-w-0">
              <EmptyState
                isCompact
                title={
                  riskFilter === "risky" && scopedSafeCount > 0
                    ? tr
                      ? `Bu filtrede incelenecek sorun yok. Eşleşen ${scopedSafeCount} öğenin tamamı güvenli.`
                      : `Nothing flagged in this view. All ${scopedSafeCount} matching items passed checks.`
                    : t("skills.empty")
                }
                actions={
                  riskFilter === "risky" && scopedSafeCount > 0 ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      label={tr ? `Güvenli öğeleri göster (${scopedSafeCount})` : `View safe items (${scopedSafeCount})`}
                      onClick={() => {
                        setRiskFilter("all");
                        setUserPickedFilter(true);
                      }}
                    />
                  ) : undefined
                }
              />
            </Card>
          ) : (
            <SkillsTable items={filtered} onAskAi={askAi} />
          )}
        </>
      ) : null}
    </div>
  );
}
