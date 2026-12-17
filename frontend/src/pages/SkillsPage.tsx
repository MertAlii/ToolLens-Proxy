import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Bot, FolderSearch, Loader2, Puzzle, RefreshCw } from "lucide-react";
import { api } from "../lib/api";
import { useApp } from "../lib/theme";
import type { SkillArtifactItem } from "../lib/types";
import { ClientIcon, SeverityBadge, VerdictBadge } from "../components/ui/GlassPrimitives";

const CLIENT_FILTERS = ["all", "antigravity", "claude", "codex", "cursor", "custom"] as const;
const KIND_FILTERS = ["all", "plugins", "skills", "hooks", "rules"] as const;

export function SkillsPage() {
  const { resolvedLang, openAiWithContext, t } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") || "all";
  const [kindFilter, setKindFilter] = useState<string>(
    KIND_FILTERS.includes(initialTab as (typeof KIND_FILTERS)[number]) ? initialTab : "all",
  );
  const [clientFilter, setClientFilter] = useState<string>("all");
  const [items, setItems] = useState<SkillArtifactItem[]>([]);
  const [customPath, setCustomPath] = useState("");
  const [loading, setLoading] = useState(true);
  const [scanningPath, setScanningPath] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab && KIND_FILTERS.includes(tab as (typeof KIND_FILTERS)[number])) {
      setKindFilter(tab);
    }
  }, [searchParams]);

  const loadDiscover = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.discoverSkills();
      setItems(res.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDiscover();
  }, [loadDiscover]);

  const handleScanCustom = async () => {
    const p = customPath.trim();
    if (!p || scanningPath) return;
    setScanningPath(true);
    setError(null);
    try {
      const res = await api.scanSkillPath(p);
      if (res.items.length > 0) {
        setItems((prev) => [...res.items, ...prev]);
      } else {
        setItems((prev) => [
          {
            id: `custom:${p}:${Date.now()}`,
            client: "custom",
            kind: "skill",
            name: p.split(/[\\/]/).pop() || p,
            path: p,
            verdict: "safe",
            findings: [],
          },
          ...prev,
        ]);
      }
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
    <div className="space-y-5">
      {/* Header & Custom Path Scan Bar */}
      <section className="glass-card p-5 sm:p-6 bento-enter" style={{ ["--stagger" as string]: 0 }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Puzzle className="w-5 h-5" style={{ color: "var(--accent)" }} />
              <h1 className="text-xl sm:text-2xl m-0" style={{ fontWeight: 600 }}>
                {t("skills.title")}
              </h1>
            </div>
            <p className="text-xs sm:text-sm m-0 mt-1" style={{ color: "var(--ink-muted)" }}>
              {t("skills.subtitle")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadDiscover()}
            disabled={loading}
            className="btn-secondary !h-9"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {t("scan.bento.refresh")}
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleScanCustom();
          }}
          className="mt-4 flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            value={customPath}
            onChange={(e) => setCustomPath(e.target.value)}
            placeholder={t("skills.customPlaceholder")}
            className="glass-input flex-1 !h-10"
          />
          <button
            type="submit"
            disabled={scanningPath || !customPath.trim()}
            className="btn-primary !h-10 shrink-0"
          >
            {scanningPath ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FolderSearch className="w-4 h-4" />
            )}
            {t("skills.scanPath")}
          </button>
        </form>

        {/* Client Filter Pills + Kind Filter Pills */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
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

          <div className="flex flex-wrap items-center gap-1.5">
            {KIND_FILTERS.map((kd) => {
              const active = kindFilter === kd;
              const labelKey = `skills.${kd}` as const;
              return (
                <button
                  key={kd}
                  type="button"
                  onClick={() => {
                    setKindFilter(kd);
                    if (kd === "all") setSearchParams({});
                    else setSearchParams({ tab: kd });
                  }}
                  className="glass-pill border-0 cursor-pointer"
                  style={{
                    background: active ? "var(--tabs-pill)" : "var(--chip-bg)",
                    color: active ? "var(--ink-strong)" : "var(--ink-muted)",
                    boxShadow: active ? "var(--tabs-pill-shadow)" : "none",
                    fontWeight: active ? 600 : 500,
                  }}
                >
                  {t(labelKey)}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <div
            className="mt-3 rounded-[14px] p-3 text-xs"
            style={{ background: "var(--critical-bg)", color: "var(--critical)" }}
          >
            {error}
          </div>
        )}
      </section>

      {/* Cards Grid */}
      {loading ? (
        <div className="glass-card p-8 text-center text-xs" style={{ color: "var(--ink-muted)" }}>
          {t("common.loading")}
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-card p-8 text-center text-xs" style={{ color: "var(--ink-muted)" }}>
          {t("skills.empty")}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((item, idx) => {
            const findings = item.findings ?? [];
            const verdict = item.verdict ?? (findings.length > 0 ? "caution" : "safe");
            return (
              <article
                key={`${item.path}-${idx}`}
                className="glass-card p-4 sm:p-5 bento-enter flex flex-col justify-between gap-3"
                style={{ ["--stagger" as string]: Math.min(idx + 1, 8) }}
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <ClientIcon name={item.client} size={18} />
                      <div className="min-w-0">
                        <h3 className="text-sm m-0 truncate" style={{ fontWeight: 600 }}>
                          {item.name}
                        </h3>
                        <span
                          className="text-[11px] uppercase mono-num"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          {item.client} · {item.kind}
                        </span>
                      </div>
                    </div>
                    <VerdictBadge verdict={verdict} />
                  </div>

                  <div
                    className="mono-num text-[11px] break-all"
                    style={{ color: "var(--ink-quiet)" }}
                  >
                    {item.path}
                  </div>

                  {findings.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {findings.slice(0, 3).map((f, fIdx) => {
                        const title =
                          resolvedLang === "tr" && f.title_tr ? f.title_tr : f.title;
                        const desc =
                          resolvedLang === "tr" && f.description_tr
                            ? f.description_tr
                            : f.description || "";
                        return (
                          <div
                            key={`${f.rule_id}-${fIdx}`}
                            className="rounded-[12px] p-2.5 text-xs space-y-1"
                            style={{
                              background: "var(--bg-subtle)",
                              boxShadow: "inset 0 0 0 1px var(--glass-border)",
                            }}
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <SeverityBadge severity={f.severity} />
                              <span className="mono-num text-[11px]" style={{ color: "var(--ink-muted)" }}>
                                {f.rule_id}
                              </span>
                            </div>
                            <div style={{ fontWeight: 550 }}>{title}</div>
                            {desc && (
                              <div className="text-[11.5px]" style={{ color: "var(--ink-muted)" }}>
                                {desc}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2" style={{ borderTop: "1px solid var(--glass-border)" }}>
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
