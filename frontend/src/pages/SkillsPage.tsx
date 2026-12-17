import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FolderSearch, Loader2, Puzzle, RefreshCw, Search } from "lucide-react";
import { api } from "../lib/api";
import { useApp } from "../lib/theme";
import { useDataCache } from "../lib/dataCache";
import type { SkillArtifactItem } from "../lib/types";
import { GlassSurface } from "../components/reactbits/GlassSurface";
import { MacSelect, type MacSelectOption } from "../components/ui/MacSelect";
import { MacSegmented } from "../components/ui/MacSegmented";
import { ClientIcon, MacSquircleIcon } from "../components/ui/Primitives";
import { SkillsSummaryBar } from "../components/skills/SkillsSummaryBar";
import { SkillsTable } from "../components/skills/SkillsTable";

type RiskFilter = "all" | "risky" | "safe";

function isCriticalItem(item: SkillArtifactItem): boolean {
  return item.verdict === "critical_risk" || item.verdict === "high_risk";
}

function isSafeItem(item: SkillArtifactItem): boolean {
  return item.verdict === "safe" && item.findings.length === 0;
}

export function SkillsPage() {
  const { resolvedLang, openAiWithContext, t } = useApp();
  const { skillsData, setSkillsData, skillsBusy, refreshSkills } = useDataCache();
  const [searchParams] = useSearchParams();
  const tr = resolvedLang === "tr";

  const [riskFilter, setRiskFilter] = useState<RiskFilter>("risky");
  const [userPickedFilter, setUserPickedFilter] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [kindFilter, setKindFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [showCustomBar, setShowCustomBar] = useState(false);
  const [customPath, setCustomPath] = useState("");
  const [scanningPath, setScanningPath] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab === "plugins" || tab === "skills" || tab === "hooks" || tab === "rules") {
      setKindFilter(tab);
      setRiskFilter("all");
      setUserPickedFilter(true);
    }
  }, [searchParams]);

  const items = skillsData?.items ?? [];

  const counts = useMemo(() => {
    let safe = 0;
    let caution = 0;
    let critical = 0;
    for (const item of items) {
      if (isSafeItem(item)) safe += 1;
      else if (isCriticalItem(item)) critical += 1;
      else caution += 1;
    }
    return { total: items.length, safe, caution, critical, risky: caution + critical };
  }, [items]);

  // Smart default: highlight risky items when present, or show all safe items immediately if clean
  useEffect(() => {
    if (!userPickedFilter && counts.total > 0) {
      setRiskFilter(counts.risky > 0 ? "risky" : "all");
    }
  }, [counts.total, counts.risky, userPickedFilter]);

  const sourceOptions = useMemo<Array<MacSelectOption<string>>>(
    () => [
      { value: "all", label: tr ? "Kaynak: Tümü" : "Source: All" },
      { value: "antigravity", label: "Antigravity", icon: <ClientIcon name="antigravity" size={13} /> },
      { value: "claude", label: "Claude Code", icon: <ClientIcon name="claude" size={13} /> },
      { value: "codex", label: "Codex", icon: <ClientIcon name="codex" size={13} /> },
      { value: "cursor", label: "Cursor", icon: <ClientIcon name="cursor" size={13} /> },
      { value: "windsurf", label: "Windsurf", icon: <ClientIcon name="windsurf" size={13} /> },
      { value: "custom", label: tr ? "Özel" : "Custom" },
    ],
    [tr],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const safe = isSafeItem(item);
      if (riskFilter === "risky" && safe) return false;
      if (riskFilter === "safe" && !safe) return false;
      if (sourceFilter !== "all" && !(item.client || "custom").toLowerCase().includes(sourceFilter)) {
        return false;
      }
      const kd = (item.kind || "skill").toLowerCase();
      if (kindFilter === "plugins" && kd !== "plugin") return false;
      if (kindFilter === "skills" && kd !== "skill") return false;
      if (kindFilter === "hooks" && kd !== "hook") return false;
      if (kindFilter === "rules" && kd !== "rule") return false;
      if (q && !`${item.name} ${item.path} ${item.client} ${item.kind}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [items, riskFilter, sourceFilter, kindFilter, query]);

  const handleScanCustom = async () => {
    const p = customPath.trim();
    if (!p || scanningPath) return;
    setScanningPath(true);
    setError(null);
    try {
      const res = await api.scanSkillPath(p);
      const added: SkillArtifactItem[] = res.items.length
        ? res.items
        : [
            {
              id: `custom:${p}:${Date.now()}`,
              client: "custom",
              kind: "skill",
              name: p.split(/[\\/]/).filter(Boolean).pop() || p,
              path: p,
              verdict: "safe",
              risk_level: "safe",
              cached: false,
              scanned_at: new Date().toISOString(),
              findings: [],
            },
          ];
      setSkillsData((prev) => {
        const nextItems = [...added, ...(prev?.items ?? [])];
        return {
          files_scanned: (prev?.files_scanned ?? 0) + res.files_scanned,
          cached_count: prev?.cached_count ?? 0,
          rescanned_count: (prev?.rescanned_count ?? 0) + added.length,
          scanned_at: new Date().toISOString(),
          items: nextItems,
          counts: {
            total: nextItems.length,
            plugins: nextItems.filter((i) => i.kind === "plugin").length,
            skills: nextItems.filter((i) => i.kind === "skill").length,
            hooks: nextItems.filter((i) => i.kind === "hook").length,
            rules: nextItems.filter((i) => i.kind === "rule").length,
          },
        };
      });
      setCustomPath("");
      setRiskFilter("all");
      setUserPickedFilter(true);
      setShowCustomBar(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setScanningPath(false);
    }
  };

  const askAi = (item: SkillArtifactItem) => {
    openAiWithContext(
      {
        page: "skills",
        title: `${item.name} (${item.client})`,
        summary: `${item.kind} — ${item.path}`,
        data: item,
      },
      tr
        ? `${item.name} (${item.kind}) için tespit edilen riskleri ve güvenli yapılandırmayı açıkla.`
        : `Explain the risks detected in ${item.name} (${item.kind}) and how to secure it.`,
    );
  };

  return (
    <div className="space-y-5">
      {/* Header with colorful MacSquircleIcon */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <MacSquircleIcon icon={Puzzle} tone="violet" size={34} />
          <div className="min-w-0">
            <h1 className="m-0" style={{ color: "var(--fg)", fontWeight: 600 }}>
              {t("skills.title")}
            </h1>
            <p className="m-0 mt-0.5" style={{ fontSize: "var(--text-meta)", color: "var(--muted)" }}>
              {t("skills.subtitle")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowCustomBar((v) => !v)}
            className="btn-secondary"
          >
            <FolderSearch className="w-3.5 h-3.5" />
            {t("skills.scanPath")}
          </button>
          <button
            type="button"
            onClick={() => void refreshSkills(true)}
            disabled={skillsBusy}
            className="btn-primary"
            data-testid="skills-rescan-btn"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${skillsBusy ? "animate-spin" : ""}`} />
            {t("skills.rescan")}
          </button>
        </div>
      </header>

      {showCustomBar && (
        <GlassSurface radius={16} className="p-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleScanCustom();
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={customPath}
              onChange={(e) => setCustomPath(e.target.value)}
              placeholder={t("skills.customPlaceholder")}
              className="field flex-1"
              autoFocus
            />
            <button type="submit" disabled={scanningPath || !customPath.trim()} className="btn-primary shrink-0">
              {scanningPath ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderSearch className="w-3.5 h-3.5" />}
              {t("scan.cta")}
            </button>
          </form>
        </GlassSurface>
      )}

      {/* SpotlightCard Summary Banner */}
      <SkillsSummaryBar
        total={counts.total}
        safe={counts.safe}
        caution={counts.caution}
        critical={counts.critical}
        cachedCount={skillsData?.cached_count}
      />

      {/* Frosted Filter Bar (MacSegmented + MacSelect — ZERO raw <select>) */}
      <GlassSurface radius={16} className="p-3 flex flex-wrap items-center gap-2.5">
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
          className="min-w-[152px]"
        />

        {kindFilter !== "all" && (
          <button
            type="button"
            onClick={() => setKindFilter("all")}
            className="btn-ghost !h-8"
            style={{ fontSize: "var(--text-meta)" }}
          >
            {tr ? `Tür: ${kindFilter} ✕` : `Kind: ${kindFilter} ✕`}
          </button>
        )}
      </GlassSurface>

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

      {filtered.length === 0 ? (
        <GlassSurface radius={18} className="p-8 text-center space-y-2">
          <p className="m-0" style={{ color: "var(--muted)", fontSize: "var(--text-body)" }}>
            {riskFilter === "risky" && counts.safe > 0
              ? tr
                ? `İncelenmesi gereken bir sorun yok. Bulunan ${counts.safe} öğenin tamamı güvenli.`
                : `Nothing flagged. All ${counts.safe} discovered items passed checks.`
              : t("skills.empty")}
          </p>
          {riskFilter === "risky" && counts.safe > 0 && (
            <button
              type="button"
              onClick={() => {
                setRiskFilter("all");
                setUserPickedFilter(true);
              }}
              className="btn-secondary"
            >
              {tr ? `Tüm güvenli öğeleri göster (${counts.safe})` : `View all safe items (${counts.safe})`}
            </button>
          )}
        </GlassSurface>
      ) : (
        <SkillsTable items={filtered} onAskAi={askAi} />
      )}
    </div>
  );
}
