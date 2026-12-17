import type {
  AiProviderInfo,
  AiTestResult,
  BackendLogEntry,
  BenchmarkRunPayload,
  BenchmarkStatusResponse,
  ChatMessageRecord,
  ChatSession,
  DockerStatus,
  Finding,
  GuardStatus,
  LiveTestResponse,
  LocalClientInfo,
  LocalClientsResponse,
  PinEntry,
  ProjectItem,
  ProxyPolicy,
  ScanHistoryItem,
  ScanReport,
  SkillArtifactItem,
  SkillDiscoverResponse,
  SkillFinding,
  SystemSettings,
  TerminalRunResult,
  UpdateApplyResult,
  UpdateStatus,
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

export function getIpcToken(): string | null {
  if (typeof window !== "undefined" && typeof window.__TOLLENS_TOKEN__ === "string") {
    const trimmed = window.__TOLLENS_TOKEN__.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

export function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  const token = getIpcToken();
  if (token) headers["X-ToolLens-Token"] = token;
  return headers;
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = authHeaders({
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  });
  const res = await fetch(path, { ...init, headers });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      detail = body.detail || body.error || body.message || detail;
    } catch {
      const text = await res.text().catch(() => "");
      if (text) detail = text.slice(0, 220);
    }
    throw new Error(detail);
  }
  const text = await res.text();
  if (!text) return {} as T;
  return JSON.parse(text) as T;
}

interface RawSkillApiResponse {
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

function normalizeSkillResponse(raw: RawSkillApiResponse): SkillDiscoverResponse {
  const items: SkillArtifactItem[] = [];
  if (Array.isArray(raw.items) && raw.items.length > 0) {
    for (const it of raw.items) {
      const p = String(it.path || "");
      const findings = Array.isArray(it.findings) ? it.findings : [];
      const verdict = (it.verdict as Verdict) || verdictFromFindings(findings);
      items.push({
        id: it.id || `${it.client || "custom"}:${it.kind || "skill"}:${p}`,
        client: it.client || "custom",
        kind: it.kind || "skill",
        name: it.name || p.split(/[\\/]/).filter(Boolean).slice(-2).join("/") || p,
        path: p,
        verdict,
        risk_level: it.risk_level || (verdict === "safe" ? "safe" : verdict),
        cached: Boolean(it.cached),
        scanned_at: it.scanned_at || raw.scanned_at,
        findings,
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
    files_scanned: raw.files_scanned ?? items.length,
    cached_count: raw.cached_count ?? items.filter((i) => i.cached).length,
    rescanned_count: raw.rescanned_count ?? items.filter((i) => !i.cached).length,
    scanned_at: raw.scanned_at || new Date().toISOString(),
    items,
    counts: {
      total: items.length,
      plugins: items.filter((i) => i.kind === "plugin").length,
      skills: items.filter((i) => i.kind === "skill").length,
      hooks: items.filter((i) => i.kind === "hook").length,
      rules: items.filter((i) => i.kind === "rule").length,
    },
  };
}

function enrichGuardClients(raw: {
  clients?: Array<Record<string, unknown>>;
  findings?: Finding[];
}): { clients: LocalClientInfo[]; findings: Finding[] } {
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
  return { clients, findings };
}

function normalizeProvider(p: AiProviderInfo): AiProviderInfo {
  const n = p.name.toLowerCase();
  const category =
    p.category ||
    (n === "ollama" ? "ollama" : p.kind === "cli" ? "cli" : "api");
  return { ...p, category };
}

export const api = {
  health: () => requestJson<{ status: string; version?: string }>("/api/system/health"),
  dockerStatus: (refresh = false) =>
    requestJson<DockerStatus>(`/api/system/docker?refresh=${refresh ? "true" : "false"}`),
  getSettings: () => requestJson<SystemSettings>("/api/system/settings"),
  updateSettings: (patch: Partial<SystemSettings> & { ai_api_key?: string }) =>
    requestJson<SystemSettings>("/api/system/settings", {
      method: "PUT",
      body: JSON.stringify(patch),
    }),
  getSystemLogs: async (limit = 200): Promise<BackendLogEntry[]> => {
    const res = await requestJson<{ logs?: BackendLogEntry[] }>(`/api/system/logs?limit=${limit}`);
    return res.logs ?? [];
  },
  runTerminalCommand: (command: string) =>
    requestJson<TerminalRunResult>("/api/system/terminal/run", {
      method: "POST",
      body: JSON.stringify({ command }),
    }),
  checkUpdate: () => requestJson<UpdateStatus>("/api/system/update"),
  applyUpdate: (downloadUrl?: string) =>
    requestJson<UpdateApplyResult>("/api/system/update/apply", {
      method: "POST",
      body: JSON.stringify(downloadUrl ? { download_url: downloadUrl } : {}),
    }),

  localClients: () => requestJson<LocalClientsResponse>("/api/clients/local"),
  listScans: async (): Promise<ScanHistoryItem[]> => {
    const data = await requestJson<{ scans?: ScanHistoryItem[] } | ScanHistoryItem[]>("/api/scans");
    return Array.isArray(data) ? data : data.scans ?? [];
  },
  getScan: (scanId: string) => requestJson<ScanReport>(`/api/scans/${encodeURIComponent(scanId)}`),
  deleteScan: (scanId: string) =>
    requestJson<{ deleted?: boolean }>(`/api/scans/${encodeURIComponent(scanId)}`, {
      method: "DELETE",
    }),
  createScan: (payload: {
    target: string;
    headers?: Record<string, string>;
    honeypot?: boolean;
    research?: boolean;
    include_skills?: boolean;
  }) =>
    requestJson<ScanReport>("/api/scans", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  exportScanText: async (scanId: string, format: "sarif" | "json" | "html", lang: "tr" | "en") => {
    const res = await fetch(
      `/api/scans/${encodeURIComponent(scanId)}/export?format=${format}&lang=${lang}`,
      { headers: authHeaders() },
    );
    if (!res.ok) throw new Error(`Export failed (${res.status})`);
    return res.text();
  },

  guardStatus: () => requestJson<GuardStatus>("/api/guard/status"),
  setGuardPolicy: (policy: ProxyPolicy) =>
    requestJson<{ policy: ProxyPolicy }>("/api/guard/policy", {
      method: "PUT",
      body: JSON.stringify({ policy }),
    }),
  guardClients: async () => {
    const raw = await requestJson<{ clients?: Array<Record<string, unknown>>; findings?: Finding[] }>(
      "/api/guard/clients",
    );
    return enrichGuardClients(raw);
  },
  guardClientDiff: (clientId: string) =>
    requestJson<{ diff: string; changed?: boolean; path?: string; wrapped_servers?: string[] }>(
      `/api/guard/clients/${encodeURIComponent(clientId)}/diff`,
      { method: "POST" },
    ),
  guardClientWrap: (clientId: string) =>
    requestJson<{ applied?: boolean; changed?: boolean; diff?: string; backup_path?: string }>(
      `/api/guard/clients/${encodeURIComponent(clientId)}/wrap`,
      { method: "POST" },
    ),
  guardClientRestore: (clientId: string) =>
    requestJson<{ applied?: boolean; restored_from_backup?: boolean; diff?: string }>(
      `/api/guard/clients/${encodeURIComponent(clientId)}/restore`,
      { method: "POST" },
    ),
  guardPins: async (): Promise<PinEntry[]> => {
    const raw = await requestJson<{ pins?: PinEntry[] } | PinEntry[]>("/api/guard/pins");
    return Array.isArray(raw) ? raw : raw.pins ?? [];
  },
  deletePin: (serverName: string) =>
    requestJson<{ removed?: boolean }>(`/api/guard/pins/${encodeURIComponent(serverName)}`, {
      method: "DELETE",
    }),
  runLiveTest: () => requestJson<LiveTestResponse>("/api/guard/live-test", { method: "POST" }),
  clearSyntheticGuardEvents: () =>
    requestJson<{ deleted: number }>("/api/guard/events/synthetic", { method: "DELETE" }),

  getProjects: async (): Promise<ProjectItem[]> => {
    const res = await requestJson<{ projects?: ProjectItem[] }>("/api/projects");
    return res.projects ?? [];
  },
  createProject: (payload: {
    name: string;
    kind: string;
    target: string;
    client_name?: string;
    last_scan_id?: string;
    id?: string;
  }) =>
    requestJson<ProjectItem>("/api/projects", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteProject: (projectId: string) =>
    requestJson<{ deleted: boolean; project_id: string }>(
      `/api/projects/${encodeURIComponent(projectId)}`,
      { method: "DELETE" },
    ),

  listAiSessions: async (projectId?: string): Promise<ChatSession[]> => {
    const qs = projectId ? `?project_id=${encodeURIComponent(projectId)}` : "";
    const res = await requestJson<{ sessions?: ChatSession[] }>(`/api/ai/sessions${qs}`);
    return res.sessions ?? [];
  },
  createAiSession: (payload: { project_id?: string; title?: string }) =>
    requestJson<ChatSession>("/api/ai/sessions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getAiSessionMessages: async (sessionId: string): Promise<ChatMessageRecord[]> => {
    const res = await requestJson<{ messages?: ChatMessageRecord[] }>(
      `/api/ai/sessions/${encodeURIComponent(sessionId)}/messages`,
    );
    return res.messages ?? [];
  },
  deleteAiSession: (sessionId: string) =>
    requestJson<{ deleted: boolean; session_id: string }>(
      `/api/ai/sessions/${encodeURIComponent(sessionId)}`,
      { method: "DELETE" },
    ),

  discoverSkills: async (opts?: { refresh?: boolean; force?: boolean }): Promise<SkillDiscoverResponse> => {
    const qs = new URLSearchParams();
    if (opts?.refresh) qs.set("refresh", "true");
    if (opts?.force) qs.set("force", "true");
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const raw = await requestJson<RawSkillApiResponse>(`/api/skills/discover${suffix}`);
    return normalizeSkillResponse(raw);
  },
  scanSkillPath: async (path: string): Promise<SkillDiscoverResponse> => {
    const raw = await requestJson<RawSkillApiResponse>("/api/skills/scan", {
      method: "POST",
      body: JSON.stringify({ path }),
    });
    return normalizeSkillResponse(raw);
  },

  benchmarkStatus: () => requestJson<BenchmarkStatusResponse>("/api/benchmark/status"),
  benchmarkSync: () =>
    requestJson<{ datasets: BenchmarkStatusResponse["datasets"]; total_cases?: number }>(
      "/api/benchmark/sync",
      { method: "POST" },
    ),
  benchmarkRun: () => requestJson<BenchmarkRunPayload>("/api/benchmark/run", { method: "POST" }),
  benchmarkExport: async (format: "latex" | "markdown" | "csv") => {
    const res = await fetch(`/api/benchmark/export?format=${format}`, {
      headers: authHeaders(),
    });
    if (!res.ok) throw new Error(`Benchmark export failed (${res.status})`);
    return res.text();
  },

  aiProviders: async (): Promise<AiProviderInfo[]> => {
    const raw = await requestJson<{ providers?: AiProviderInfo[] } | AiProviderInfo[]>(
      "/api/ai/providers",
    );
    const list = Array.isArray(raw) ? raw : raw.providers ?? [];
    return list.map(normalizeProvider);
  },
  aiTest: (payload: {
    provider: string;
    model?: string;
    base_url?: string;
    api_key?: string;
  }) =>
    requestJson<AiTestResult>("/api/ai/test", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  aiConfirm: (approvalId: string, approved: boolean) =>
    requestJson<{ reply?: string; thoughts?: string[]; tool_records?: Array<Record<string, unknown>> }>(
      "/api/ai/confirm",
      {
        method: "POST",
        body: JSON.stringify({ approval_id: approvalId, approved }),
      },
    ),
};

export { streamAiChat } from "./aiStream";
