import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FolderSearch, Loader2, RefreshCw, Search } from "lucide-react";
import { api } from "../lib/api";
import { useApp } from "../lib/theme";
import { useDataCache } from "../lib/dataCache";
import type { SkillArtifactItem } from "../lib/types";
import { PageHeader } from "../components/ui/PageHeader";
import { Segmented } from "../components/ui/Primitives";
import { SkillsSummaryBar } from "../components/skills/SkillsSummaryBar";
import { SkillsTable } from "../components/skills/SkillsTable";

type RiskFilter = "all" | "risky" | "safe";

const SOURCE_OPTIONS = ["all", "antigravity", "claude", "codex", "cursor", "windsurf", "custom"] as const;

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
    return { total: items.length, safe, caution, critical };
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const safe = isSafeItem(item);
      if (riskFilter === "risky" && safe) return false;
      if (riskFilter === "safe" && !safe) return false;
      if (sourceFilter !== "all" && !(item.client || "custom").toLowerCase().includes(sourceFilter)) return false;
      const kd = (item.kind || "skill").toLowerCase();
      if (kindFilter === "plugins" && kd !== "plugin") return false;
      if (kindFilter === "skills" && kd !== "skill") return false;
      if (kindFilter === "hooks" && kd !== "hook") return false;
      if (kindFilter === "rules" && kd !== "rule") return false;
      if (q && !`${item.name} ${item.path} ${item.client} ${item.kind}`.toLowerCase().includes(q)) return false;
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
        : [{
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
          }];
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
      setShowCustomBar(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setScanningPath(false);
    }
  };

  const askAi = (item: SkillArtifactItem) => {
    openAiWithContext(
      { page: "skills", title: `${item.name} (${item.client})`, summary: `${item.kind} — ${item.path}`, data: item },
      tr
        ? `${item.name} (${item.kind}) için tespit edilen riskleri ve güvenli yapılandırmayı açıkla.`
        : `Explain the risks detected in ${item.name} (${item.kind}) and how to secure it.`,
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("skills.title")}
        subtitle={t("skills.subtitle")}
        action={
          <>
            <button type="button" onClick={() => setShowCustomBar((v) => !v)} className="btn-secondary">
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
          </>
        }
      />

      {showCustomBar && (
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
      )}

      <SkillsSummaryBar
        total={counts.total}
        safe={counts.safe}
        caution={counts.caution}
        critical={counts.critical}
        cachedCount={skillsData?.cached_count}
      />

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: "var(--muted)" }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr ? "Ara…" : "Search…"}
            className="field !pl-8"
          />
        </div>

        <Segmented<RiskFilter>
          value={riskFilter}
          onChange={setRiskFilter}
          ariaLabel={tr ? "Risk filtresi" : "Risk filter"}
          options={[
            { value: "all", label: t("skills.all") },
            { value: "risky", label: tr ? "Dikkat isteyen" : "Needs attention" },
            { value: "safe", label: t("verdict.safe") },
          ]}
        />

        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value)}
          className="field !w-auto min-w-[138px]"
          aria-label={tr ? "Kaynak filtresi" : "Source filter"}
        >
          {SOURCE_OPTIONS.map((src) => (
            <option key={src} value={src}>
              {src === "all" ? (tr ? "Kaynak: Tümü" : "Source: All") : src.charAt(0).toUpperCase() + src.slice(1)}
            </option>
          ))}
        </select>

        {kindFilter !== "all" && (
          <button type="button" onClick={() => setKindFilter("all")} className="btn-ghost" style={{ fontSize: "var(--text-meta)" }}>
            {tr ? `Tür: ${kindFilter} ✕` : `Kind: ${kindFilter} ✕`}
          </button>
        )}
      </div>

      {error && (
        <div className="py-2 px-3" style={{ borderRadius: "var(--r-md)", background: "var(--critical-bg)", color: "var(--critical)", fontSize: "var(--text-meta)" }}>
          {error}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="py-8 text-center space-y-2" style={{ borderTop: "1px solid var(--border)", color: "var(--muted)", fontSize: "var(--text-body)" }}>
          <p className="m-0">
            {riskFilter === "risky" && counts.safe > 0
              ? tr
                ? `Dikkat isteyen öğe yok. ${counts.safe} öğe güvenli görünüyor.`
                : `No items need attention. All ${counts.safe} discovered items are safe.`
              : t("skills.empty")}
          </p>
          {riskFilter === "risky" && counts.safe > 0 && (
            <button
              type="button"
              onClick={() => setRiskFilter("all")}
              className="border-0 bg-transparent p-0 cursor-pointer"
              style={{ color: "var(--accent)", fontWeight: 500, fontSize: "var(--text-body)" }}
            >
              {tr ? `Tüm güvenli öğeleri göster (${counts.safe})` : `View all safe items (${counts.safe})`}
            </button>
          )}
        </div>
      ) : (
        <SkillsTable items={filtered} onAskAi={askAi} />
      )}
    </div>
  );
}
