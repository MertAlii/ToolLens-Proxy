import type { ResolvedLang, SkillArtifactItem } from "./types";

export type SkillsExportFormat = "json" | "csv" | "md" | "html";

function summarize(items: SkillArtifactItem[]) {
  let safe = 0, caution = 0, highOrCritical = 0, findingsTotal = 0;
  for (const item of items) {
    if (item.verdict === "critical_risk" || item.verdict === "high_risk") highOrCritical += 1;
    else if (item.verdict === "safe" && (Boolean(item.ai_reviewed) || item.findings.length === 0)) safe += 1;
    else caution += 1;
    findingsTotal += item.findings.length;
  }
  return { total: items.length, safe, caution, highOrCritical, findingsTotal, generatedAt: new Date().toISOString() };
}

const getKind = (item: SkillArtifactItem) => (item.artifact_kind || item.kind || "skill").toLowerCase();
const getAiText = (item: SkillArtifactItem, tr: boolean) => ({
  subtitle: (tr ? item.ai_subtitle_tr || item.ai_subtitle_en : item.ai_subtitle_en || item.ai_subtitle_tr) || "",
  why: (tr ? item.ai_why_tr || item.ai_why_en : item.ai_why_en || item.ai_why_tr) || "",
  action: (tr ? item.ai_action_tr || item.ai_action_en : item.ai_action_en || item.ai_action_tr) || "",
});
const csvCell = (v: unknown) => {
  const s = String(v ?? "").replace(/\r?\n/g, " ");
  return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const escMd = (v: unknown) => String(v ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
const escHtml = (v: unknown) =>
  String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export function exportSkillsJson(items: SkillArtifactItem[], lang: ResolvedLang): string {
  const tr = lang === "tr";
  return JSON.stringify(
    {
      schema: "toollens.skills_report.v1",
      language: lang,
      summary: summarize(items),
      items: items.map((item) => {
        const ai = getAiText(item, tr);
        return {
          id: item.id, name: item.name, client: item.client, kind: getKind(item), verdict: item.verdict, path: item.path,
          ai_reviewed: Boolean(item.ai_reviewed),
          ai_summary: ai.subtitle || undefined, ai_why: ai.why || undefined, ai_action: ai.action || undefined,
          findings: item.findings.map((f) => ({
            rule_id: f.rule_id, owasp_mcp: f.owasp_mcp, severity: f.severity,
            title: tr && f.title_tr ? f.title_tr : f.title, location: f.location || f.skill_path, line: f.line,
          })),
        };
      }),
    },
    null,
    2,
  );
}

export function exportSkillsCsv(items: SkillArtifactItem[], lang: ResolvedLang): string {
  const tr = lang === "tr";
  const headers = tr
    ? ["Ad", "İstemci", "Tür", "Karar", "Bulgu Sayısı", "AI Özeti", "AI Neden", "AI Öneri", "Bulgular", "Yol"]
    : ["Name", "Client", "Kind", "Verdict", "Findings Count", "AI Summary", "AI Why", "AI Action", "Findings", "Path"];
  const rows = items.map((item) => {
    const ai = getAiText(item, tr);
    const fStr = item.findings.map((f) => `[${f.severity}] ${f.rule_id}: ${tr && f.title_tr ? f.title_tr : f.title}`).join(" | ");
    return [item.name, item.client, getKind(item), item.verdict, item.findings.length, ai.subtitle, ai.why, ai.action, fStr, item.path]
      .map(csvCell).join(",");
  });
  return [headers.map(csvCell).join(","), ...rows].join("\n");
}

export function exportSkillsMarkdown(items: SkillArtifactItem[], lang: ResolvedLang): string {
  const tr = lang === "tr";
  const s = summarize(items);
  const lines = [
    tr ? "# ToolLens — Eklentiler & Skills Güvenlik Raporu" : "# ToolLens — Plugins & Skills Security Report",
    "",
    `- **${tr ? "Tarih" : "Generated"}:** ${s.generatedAt}`,
    `- **${tr ? "Toplam" : "Total"}:** ${s.total} | **${tr ? "Güvenli" : "Safe"}:** ${s.safe} | **${tr ? "Dikkat" : "Caution"}:** ${s.caution} | **${tr ? "Yüksek/Kritik" : "High/Critical"}:** ${s.highOrCritical} | **${tr ? "Bulgular" : "Findings"}:** ${s.findingsTotal}`,
    "",
    tr ? "| Ad | İstemci | Tür | Karar | AI Özeti | Bulgular | Yol |" : "| Name | Client | Kind | Verdict | AI Summary | Findings | Path |",
    "| --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const item of items) {
    const ai = getAiText(item, tr);
    const fStr = item.findings.map((f) => `${f.rule_id} (${f.severity})`).join(", ") || "—";
    lines.push(`| ${escMd(item.name)} | ${escMd(item.client)} | ${escMd(getKind(item))} | ${escMd(item.verdict)} | ${escMd(ai.subtitle || "—")} | ${escMd(fStr)} | \`${escMd(item.path)}\` |`);
  }
  return lines.join("\n");
}

export function exportSkillsHtml(items: SkillArtifactItem[], lang: ResolvedLang): string {
  const tr = lang === "tr";
  const s = summarize(items);
  const rows = items.map((item) => {
    const ai = getAiText(item, tr);
    const fHtml = item.findings.length
      ? item.findings.map((f) => `<div class="f"><b>${escHtml(f.rule_id)}</b> <span class="sev ${escHtml(f.severity)}">${escHtml(f.severity)}</span> ${escHtml(tr && f.title_tr ? f.title_tr : f.title)}</div>`).join("")
      : "—";
    const aiBlock = [ai.subtitle, ai.why, ai.action].filter(Boolean).map((t) => `<div>${escHtml(t)}</div>`).join("") || "—";
    return `<tr><td><b>${escHtml(item.name)}</b><div class="p">${escHtml(item.path)}</div></td><td>${escHtml(item.client)}</td><td>${escHtml(getKind(item))}</td><td><span class="badge ${escHtml(item.verdict)}">${escHtml(item.verdict)}</span></td><td>${aiBlock}</td><td>${fHtml}</td></tr>`;
  }).join("");
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escHtml(tr ? "ToolLens Eklenti & Skill Raporu" : "ToolLens Plugins & Skills Report")}</title>
<style>
:root{--bg:#fff;--card:#f8f9fb;--fg:#111827;--muted:#6b7280;--bd:#e5e7eb}
@media(prefers-color-scheme:dark){:root{--bg:#000;--card:#0e0e12;--fg:#f5f5f7;--muted:#9ca3af;--bd:#222}}
body{margin:0;padding:24px;background:var(--bg);color:var(--fg);font:13px/1.45 system-ui,-apple-system,Segoe UI,sans-serif}
h1{margin:0 0 6px;font-size:20px}.meta{color:var(--muted);margin-bottom:16px}
.kpis{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:18px}.kpi{padding:10px 14px;background:var(--card);border:1px solid var(--bd);border-radius:8px;min-width:110px}.kpi b{display:block;font-size:18px}
table{width:100%;border-collapse:collapse;border:1px solid var(--bd);border-radius:8px;overflow:hidden}
th,td{padding:9px 10px;text-align:left;vertical-align:top;border-bottom:1px solid var(--bd)}th{background:var(--card);font-weight:600}
.p{color:var(--muted);font-family:ui-monospace,Consolas,monospace;font-size:11px;margin-top:3px;word-break:break-all}
.f{margin-bottom:3px;font-size:12px}.badge,.sev{display:inline-block;padding:1px 6px;border-radius:99px;font-size:11px;border:1px solid var(--bd)}
.safe{color:#15803d}.caution,.medium{color:#b45309}.high_risk,.critical_risk,.high,.critical{color:#b91c1c}
</style></head><body>
<h1>${escHtml(tr ? "ToolLens — Eklentiler & Skills Raporu" : "ToolLens — Plugins & Skills Report")}</h1>
<div class="meta">${escHtml(s.generatedAt)}</div>
<div class="kpis">
<div class="kpi"><span>${escHtml(tr ? "Toplam" : "Total")}</span><b>${s.total}</b></div>
<div class="kpi"><span>${escHtml(tr ? "Güvenli" : "Safe")}</span><b>${s.safe}</b></div>
<div class="kpi"><span>${escHtml(tr ? "Dikkat" : "Caution")}</span><b>${s.caution}</b></div>
<div class="kpi"><span>${escHtml(tr ? "Yüksek/Kritik" : "High/Critical")}</span><b>${s.highOrCritical}</b></div>
<div class="kpi"><span>${escHtml(tr ? "Toplam Bulgu" : "Findings")}</span><b>${s.findingsTotal}</b></div>
</div>
<table><thead><tr><th>${escHtml(tr ? "Öğe & Yol" : "Item & Path")}</th><th>${escHtml(tr ? "İstemci" : "Client")}</th><th>${escHtml(tr ? "Tür" : "Kind")}</th><th>${escHtml(tr ? "Karar" : "Verdict")}</th><th>${escHtml(tr ? "AI Değerlendirmesi" : "AI Review")}</th><th>${escHtml(tr ? "Bulgular" : "Findings")}</th></tr></thead><tbody>${rows}</tbody></table>
</body></html>`;
}

export function buildSkillsExport(items: SkillArtifactItem[], format: SkillsExportFormat, lang: ResolvedLang) {
  const stamp = new Date().toISOString().slice(0, 10);
  if (format === "json") return { filename: `toollens-skills-${stamp}.json`, content: exportSkillsJson(items, lang), mime: "application/json" };
  if (format === "csv") return { filename: `toollens-skills-${stamp}.csv`, content: exportSkillsCsv(items, lang), mime: "text/csv;charset=utf-8" };
  if (format === "md") return { filename: `toollens-skills-${stamp}.md`, content: exportSkillsMarkdown(items, lang), mime: "text/markdown;charset=utf-8" };
  return { filename: `toollens-skills-${stamp}.html`, content: exportSkillsHtml(items, lang), mime: "text/html;charset=utf-8" };
}
