import type {
  AiProviderInfo,
  Finding,
  LocalClientInfo,
  LocalMcpEntry,
  SkillArtifactItem,
  SkillDiscoverResponse,
  SkillFinding,
  Verdict,
} from "./types";

const CLIENT_LABELS: Record<string, string> = {
  antigravity: "Antigravity",
  claude_desktop: "Claude Desktop",
  claude_code: "Claude Code",
  codex: "Codex CLI",
  cursor: "Cursor",
  windsurf: "Windsurf",
  vscode: "VS Code",
};

export interface RawSkillApiResponse {
  scanned?: boolean;
  files_scanned?: number;
  cached_count?: number;
  rescanned_count?: number;
  scanned_at?: string;
  items?: Array<Partial<SkillArtifactItem>>;
  discovered_paths?: string[];
  grouped?: Record<string, Record<string, string[]>>;
  skill_findings?: SkillFinding[];
  findings?: SkillFinding[];
}

function verdictFromFindings(findings: SkillFinding[]): Verdict {
  if (findings.some((f) => f.severity === "critical")) return "critical_risk";
  if (findings.some((f) => f.severity === "high")) return "high_risk";
  if (findings.length > 0) return "caution";
  return "safe";
}

export function normalizeSkillResponse(raw: RawSkillApiResponse): SkillDiscoverResponse {
  const items: SkillArtifactItem[] = [];
  if (Array.isArray(raw.items) && raw.items.length > 0) {
    for (const it of raw.items) {
      const p = String(it.path || "");
      const findings = Array.isArray(it.findings) ? it.findings : [];
      const verdict = (it.verdict as Verdict) || verdictFromFindings(findings);
      items.push({
        id: it.id || `${it.client || "custom"}:${it.kind || "skill"}:${p}`,
        client: it.client || "custom",
        kind: it.artifact_kind || it.kind || "skill",
        artifact_kind: it.artifact_kind || it.kind || "skill",
        name: it.name || p.split(/[\\/]/).filter(Boolean).slice(-2).join("/") || p,
        path: p,
        static_verdict: (it.static_verdict as Verdict) || verdict,
        verdict,
        risk_level: it.risk_level || (verdict === "safe" ? "safe" : verdict),
        cached: Boolean(it.cached),
        scanned_at: it.scanned_at || raw.scanned_at,
        findings,
        ai_reviewed: Boolean(it.ai_reviewed),
        ai_provider: it.ai_provider ?? null,
        ai_verdict: (it.ai_verdict as Verdict | null) ?? null,
        ai_false_positive: Boolean(it.ai_false_positive),
        ai_confidence: typeof it.ai_confidence === "number" ? it.ai_confidence : null,
        ai_subtitle_tr: it.ai_subtitle_tr ?? null,
        ai_subtitle_en: it.ai_subtitle_en ?? null,
        ai_why_tr: it.ai_why_tr ?? null,
        ai_why_en: it.ai_why_en ?? null,
        ai_action_tr: it.ai_action_tr ?? null,
        ai_action_en: it.ai_action_en ?? null,
      });
    }
  } else {
    const allFindings = [...(raw.skill_findings ?? []), ...(raw.findings ?? [])];
    const byPath = new Map<string, SkillFinding[]>();
    for (const f of allFindings) {
      const key = (f.skill_path || f.location || "").toLowerCase();
      if (!key) continue;
      const arr = byPath.get(key) ?? [];
      arr.push(f);
      byPath.set(key, arr);
    }
    const seen = new Set<string>();
    for (const [client, kinds] of Object.entries(raw.grouped ?? {})) {
      for (const [kind, paths] of Object.entries(kinds)) {
        for (const p of paths) {
          const key = p.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          const matched = byPath.get(key) ?? [];
          const verdict = verdictFromFindings(matched);
          items.push({
            id: `${client}:${kind}:${p}`,
            client,
            kind,
            name: p.split(/[\\/]/).filter(Boolean).slice(-2).join("/") || p,
            path: p,
            verdict,
            risk_level: verdict === "safe" ? "safe" : verdict,
            cached: false,
            scanned_at: raw.scanned_at,
            findings: matched,
          });
        }
      }
    }
    for (const [key, list] of byPath.entries()) {
      if (seen.has(key)) continue;
      const first = list[0];
      const p = first.skill_path || first.location || key;
      const verdict = verdictFromFindings(list);
      items.push({
        id: `finding:${p}`,
        client: first.client || "custom",
        kind: first.kind || "skill",
        name: p.split(/[\\/]/).filter(Boolean).slice(-2).join("/") || p,
        path: p,
        verdict,
        risk_level: verdict,
        cached: false,
        scanned_at: raw.scanned_at,
        findings: list,
      });
    }
  }

  return {
    scanned: raw.scanned ?? true,
    files_scanned: raw.files_scanned ?? items.length,
    cached_count: raw.cached_count ?? items.filter((i) => i.cached).length,
    rescanned_count: raw.rescanned_count ?? items.filter((i) => !i.cached).length,
    scanned_at: raw.scanned_at || new Date().toISOString(),
    items,
    counts: {
      total: items.length,
      plugins: items.filter((i) => (i.artifact_kind || i.kind) === "plugin").length,
      skills: items.filter((i) => (i.artifact_kind || i.kind) === "skill").length,
      hooks: items.filter((i) => (i.artifact_kind || i.kind) === "hook").length,
      rules: items.filter((i) => (i.artifact_kind || i.kind) === "rule").length,
    },
  };
}

export function enrichGuardClients(raw: {
  clients?: Array<Record<string, unknown>>;
  all_servers?: LocalMcpEntry[];
  plugin_servers?: LocalMcpEntry[];
  findings?: Finding[];
}): {
  clients: LocalClientInfo[];
  allServers: LocalMcpEntry[];
  pluginServers: LocalMcpEntry[];
  findings: Finding[];
} {
  const findings = raw.findings ?? [];
  const clients: LocalClientInfo[] = (raw.clients ?? []).map((c) => {
    const id = String(c.client_id || c.client_name || c.name || "unknown");
    const clientFindings = findings.filter((f) =>
      (f.location || "").toLowerCase().includes(`#client:${id.toLowerCase()}`),
    );
    const serverCount = Number(c.server_count ?? 0);
    const wrappedCount = Number(c.wrapped_count ?? 0);
    return {
      id,
      client_id: id,
      name: id,
      label: CLIENT_LABELS[id] || id,
      config_path: String(c.path || ""),
      path: String(c.path || ""),
      format: String(c.format || "json"),
      exists: Boolean(c.exists),
      server_count: serverCount,
      wrapped_count: wrappedCount,
      wrapped: serverCount > 0 && wrappedCount >= serverCount,
      servers: (c.servers as LocalClientInfo["servers"]) ?? [],
      has_secrets: clientFindings.some((f) => f.rule_id.includes("SECRET") || f.owasp_mcp === "MCP01"),
      has_unpinned: clientFindings.some((f) => f.rule_id.includes("UNPINNED")),
    };
  });
  return {
    clients,
    allServers: raw.all_servers ?? [],
    pluginServers: raw.plugin_servers ?? [],
    findings,
  };
}

export function normalizeProvider(p: AiProviderInfo): AiProviderInfo {
  const n = p.name.toLowerCase();
  const category =
    p.category ||
    (n === "ollama" ? "ollama" : p.kind === "cli" ? "cli" : "api");
  return { ...p, category };
}
