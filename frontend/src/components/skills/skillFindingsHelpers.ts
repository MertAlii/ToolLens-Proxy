import type { Finding, Verdict } from "../../lib/types";

export type EnrichedFinding = Finding & {
  plain_reason_tr?: string;
  plain_reason_en?: string;
};

export interface GroupedSkillFinding {
  ruleId: string;
  reason: string;
  count: number;
  lines: number[];
  evidence: string;
}

export function readPlainReason(f: EnrichedFinding, tr: boolean): string {
  const meta = (f.metadata ?? {}) as Record<string, unknown>;
  const trText =
    f.plain_reason_tr ||
    (typeof meta.plain_reason_tr === "string" ? meta.plain_reason_tr : "") ||
    f.description_tr ||
    f.title_tr ||
    "";
  const enText =
    f.plain_reason_en ||
    (typeof meta.plain_reason_en === "string" ? meta.plain_reason_en : "") ||
    f.description ||
    f.title ||
    "";
  if (tr) {
    return (
      trText ||
      enText ||
      "Bu dosya olağandışı sistem yetkisi veya harici komut çalıştırma kalıbı içeriyor."
    );
  }
  return (
    enText ||
    trText ||
    "This file contains an unusual permission, external command, or instruction pattern."
  );
}

export function readActionHint(findings: EnrichedFinding[], verdict: Verdict | string, tr: boolean): string {
  const firstFix = findings
    .map((f) => (tr ? f.remediation_tr || f.remediation : f.remediation || f.remediation_tr))
    .find((txt) => Boolean(txt && txt.trim()));
  if (firstFix && firstFix.trim()) return firstFix.trim();
  if (verdict === "critical_risk" || verdict === "high_risk") {
    return tr
      ? "Bu dosyayı kendiniz eklemediyseniz hemen devre dışı bırakın veya silin. Güvendiğiniz bir kaynaktan geldiyse ne yaptığını aşağıdan Copilot ile kontrol edin."
      : "If you did not add this file yourself, disable or remove it right away. If it is from a trusted source, review what it runs using Copilot below.";
  }
  return tr
    ? "Bu öğeyi bilerek kurduysanız içeriğine göz atıp onaylayın. Emin değilseniz aşağıdan Copilot'a sorarak sade bir özet alabilirsiniz."
    : "If you installed this intentionally, skim the file to make sure it matches what you expect. Not sure? Ask Copilot below for a plain breakdown.";
}

export function groupSkillFindings(findings: EnrichedFinding[], tr: boolean): GroupedSkillFinding[] {
  const map = new Map<string, GroupedSkillFinding>();
  for (const f of findings) {
    const reason = readPlainReason(f, tr);
    const key = `${f.rule_id || ""}::${reason}`;
    const prev = map.get(key);
    if (prev) {
      prev.count += 1;
      if (f.line && !prev.lines.includes(f.line)) prev.lines.push(f.line);
      if (!prev.evidence && f.evidence) prev.evidence = f.evidence;
    } else {
      map.set(key, {
        ruleId: f.rule_id || "",
        reason,
        count: 1,
        lines: f.line ? [f.line] : [],
        evidence: f.evidence || "",
      });
    }
  }
  return Array.from(map.values());
}
