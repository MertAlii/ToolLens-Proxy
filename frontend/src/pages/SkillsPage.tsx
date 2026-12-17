import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Bot, CheckCircle2, FolderSearch, Loader2, Puzzle, RefreshCw } from "lucide-react";
import { api } from "../lib/api";
import { useApp } from "../lib/theme";
import { useDataCache } from "../lib/dataCache";
import type { SkillArtifactItem } from "../lib/types";
import { ClientIcon, SeverityBadge, VerdictBadge } from "../components/ui/GlassPrimitives";

const CLIENT_FILTERS = ["all", "antigravity", "claude", "codex", "cursor", "custom"] as const;
const KIND_FILTERS = ["all", "plugins", "skills", "hooks", "rules"] as const;

export function SkillsPage() {
  const { resolvedLang, openAiWithContext, t } = useApp();
  const { skillsData, setSkillsData, skillsBusy, refreshSkills } = useDataCache();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") || "all";
  const [kindFilter, setKindFilter] = useState<string>(
    KIND_FILTERS.includes(initialTab as (typeof KIND_FILTERS)[number]) ? initialTab : "all",
  );
  const [clientFilter, setClientFilter] = useState<string>("all");
  const [customPath, setCustomPath] = useState("");
  const [scanningPath, setScanningPath] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab && KIND_FILTERS.includes(tab as (typeof KIND_FILTERS)[number])) {
      setKindFilter(tab);
    }
  }, [searchParams]);

  const items = skillsData?.items ?? [];

  const handleScanCustom = async () => {
    const p = customPath.trim();
    if (!p || scanningPath) return;
    setScanningPath(true);
    setError(null);
    try {
      const res = await api.scanSkillPath(p);
      const added: SkillArtifactItem[] =
        res.items.length > 0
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
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setScanningPath(false);
    }
  };

  const filtered = useMemo(() => {
    return items.filter((item) => {
      const cl = (item.client || "custom").toLowerCase();
      const kd = (item.kind || "skill").toLowerCase();
      if (clientFilter !== "all" && !cl.includes(clientFilter)) return false;
      if (kindFilter === "plugins" && kd !== "plugin") return false;
      if (kindFilter === "skills" && kd !== "skill") return false;
      if (kindFilter === "hooks" && kd !== "hook") return false;
      if (kindFilter === "rules" && kd !== "rule") return false;
      return true;
    });
  }, [items, clientFilter, kindFilter]);

  const askAi = (item: SkillArtifactItem) => {
    openAiWithContext(
      {
        page: "skills",
        title: `${item.name} (${item.client})`,
        summary: `${item.kind} at ${item.path}`,
        data: item,
      },
      resolvedLang === "tr"
        ? `${item.name} (${item.kind}) için tespit edilen riskleri ve güvenli yapılandırmayı açıkla.`
        : `Explain the risks detected in ${item.name} (${item.kind}) and how to secure it.`,
    );
  };

  return (
    <div className="space-y-4">
      <section className="glass-card p-5 bento-enter" style={{ ["--stagger" as string]: 0 }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Puzzle className="w-5 h-5" style={{ color: "var(--system-blue)" }} />
              <h2 className="text-lg m-0" style={{ fontWeight: 600 }}>
                {t("skills.title")}
              </h2>
              {skillsData && (
                <span
                  className="glass-pill mono-num text-[11px]"
                  style={{ background: "var(--safe-bg)", color: "var(--safe)" }}
                  data-testid="skills-cache-pill"
                >
                  <CheckCircle2 className="w-3 h-3" />
                  {t("skills.cacheLabel")} · {skillsData.cached_count} {t("skills.unchanged")}
                  {skillsData.scanned_at
                    ? ` · ${new Date(skillsData.scanned_at).toLocaleTimeString()}`
                    : ""}
                </span>
              )}
            </div>
            <p className="text-xs m-0 mt-1" style={{ color: "var(--ink-muted)" }}>
              {t("skills.subtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshSkills(true)}
            disabled={skillsBusy}
            className="btn-secondary !h-8 !text-xs"
            data-testid="skills-rescan-btn"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${skillsBusy ? "animate-spin" : ""}`} />
            {t("skills.rescan")}
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleScanCustom();
          }}
          className="mt-4 flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={customPath}
            onChange={(e) => setCustomPath(e.target.value)}
            placeholder={t("skills.customPlaceholder")}
            className="glass-input flex-1 !h-9"
          />
          <button
            type="submit"
            disabled={scanningPath || !customPath.trim()}
            className="btn-primary !h-9 shrink-0"
          >
            {scanningPath ? <Loader2 className="w-4 h-4 animate-spin" /> : <FolderSearch className="w-4 h-4" />}
            {t("skills.scanPath")}
          </button>
        </form>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {CLIENT_FILTERS.map((cl) => {
              const active = clientFilter === cl;
              return (
                <button
                  key={cl}
                  type="button"
                  onClick={() => setClientFilter(cl)}
                  className="glass-pill border-0 cursor-pointer capitalize"
                  style={{
                    background: active ? "var(--accent-soft)" : "var(--chip-bg)",
                    color: active ? "var(--accent-ink)" : "var(--ink-muted)",
                    fontWeight: active ? 600 : 500,
                  }}
                >
                  {cl !== "all" && cl !== "custom" && <ClientIcon name={cl} size={13} />}
                  {cl === "all" ? t("skills.all") : cl}
                </button>
              );
            })}
          </div>

          <div className="tabs-track" role="tablist">
            {KIND_FILTERS.map((kd) => (
              <button
                key={kd}
                type="button"
                role="tab"
                aria-selected={kindFilter === kd}
                onClick={() => {
                  setKindFilter(kd);
                  if (kd === "all") setSearchParams({});
                  else setSearchParams({ tab: kd });
                }}
                className={`seg-btn !py-1 !px-2.5 !text-xs ${kindFilter === kd ? "is-active" : ""}`}
              >
                {t(`skills.${kd}`)}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div
            className="mt-3 rounded-[12px] p-3 text-xs"
            style={{ background: "var(--critical-bg)", color: "var(--critical)" }}
          >
            {error}
          </div>
        )}
      </section>

      {/* Instant Cached Cards Grid (zero loading flash!) */}
      {filtered.length === 0 ? (
        <div className="glass-card p-8 text-center text-xs" style={{ color: "var(--ink-muted)" }}>
          {t("skills.empty")}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filtered.map((item, idx) => {
            const findings = item.findings ?? [];
            const verdict = item.verdict ?? (findings.length > 0 ? "caution" : "safe");
            return (
              <article
                key={`${item.path}-${idx}`}
                className="glass-card p-4 bento-enter flex flex-col justify-between gap-3"
                style={{ ["--stagger" as string]: Math.min(idx + 1, 6) }}
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <ClientIcon name={item.client} size={18} />
                      <div className="min-w-0">
                        <h3 className="text-sm m-0 truncate" style={{ fontWeight: 600 }}>
                          {item.name}
                        </h3>
                        <span className="text-[11px] uppercase mono-num" style={{ color: "var(--ink-muted)" }}>
                          {item.client} · {item.kind}
                        </span>
                      </div>
                    </div>
                    <VerdictBadge verdict={verdict} />
                  </div>

                  <div className="mono-num text-[11px] break-all" style={{ color: "var(--ink-quiet)" }}>
                    {item.path}
                  </div>

                  {findings.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {findings.slice(0, 3).map((f, fIdx) => {
                        const title = resolvedLang === "tr" && f.title_tr ? f.title_tr : f.title;
                        const desc =
                          resolvedLang === "tr" && f.description_tr
                            ? f.description_tr
                            : f.description || "";
                        return (
                          <div
                            key={`${f.rule_id}-${fIdx}`}
                            className="rounded-[10px] p-2.5 text-xs space-y-1"
                            style={{ background: "var(--bg-subtle)", boxShadow: "inset 0 0 0 1px var(--hairline)" }}
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <SeverityBadge severity={f.severity} />
                              <span className="mono-num text-[11px]" style={{ color: "var(--ink-muted)" }}>
                                {f.rule_id}
                              </span>
                            </div>
                            <div style={{ fontWeight: 500 }}>{title}</div>
                            {desc && (
                              <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>
                                {desc}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div
                  className="flex items-center justify-between pt-2"
                  style={{ borderTop: "1px solid var(--hairline)" }}
                >
                  <span className="mono-num text-xs" style={{ color: "var(--ink-muted)" }}>
                    {findings.length} {t("report.findings")}
                  </span>
                  <button
                    type="button"
                    onClick={() => askAi(item)}
                    className="btn-secondary !h-7 !px-2.5 !text-xs"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    {t("report.askAi")}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
