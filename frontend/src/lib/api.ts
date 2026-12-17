import type {
  AiChatEvent,
  AiProviderInfo,
  BenchmarkRunPayload,
  BenchmarkStatusResponse,
  DockerStatus,
  Finding,
  GuardStatus,
  LiveTestResponse,
  LocalClientInfo,
  LocalClientsResponse,
  PinEntry,
  ProxyPolicy,
  ScanHistoryItem,
  ScanReport,
  SkillArtifactItem,
  SkillDiscoverResponse,
  SkillFinding,
  SystemSettings,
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
  if (token) {
    headers["X-ToolLens-Token"] = token;
  }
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
  const allFindings = [...(raw.skill_findings ?? []), ...(raw.findings ?? [])];
  const byPath = new Map<string, SkillFinding[]>();
  for (const f of allFindings) {
    const key = (f.skill_path || f.location || "").toLowerCase();
    if (!key) continue;
    const arr = byPath.get(key) ?? [];
    arr.push(f);
    byPath.set(key, arr);
  }

  const items: SkillArtifactItem[] = [];
  const seen = new Set<string>();
  const grouped = raw.grouped ?? {};
  for (const [client, kinds] of Object.entries(grouped)) {
    for (const [kind, paths] of Object.entries(kinds)) {
      for (const p of paths) {
        const key = p.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        const matched = byPath.get(key) ?? [];
        const name = p.split(/[\\/]/).filter(Boolean).slice(-2).join("/") || p;
        items.push({
          id: `${client}:${kind}:${p}`,
          client,
          kind,
          name,
          path: p,
          verdict: verdictFromFindings(matched),
          findings: matched,
        });
      }
    }
  }

  for (const [key, list] of byPath.entries()) {
    if (seen.has(key)) continue;
    const first = list[0];
    const p = first.skill_path || first.location || key;
    items.push({
      id: `finding:${p}`,
      client: first.client || "custom",
      kind: first.kind || "skill",
      name: p.split(/[\\/]/).filter(Boolean).slice(-2).join("/") || p,
      path: p,
      verdict: verdictFromFindings(list),
      findings: list,
    });
  }

  const counts = {
    total: items.length,
    plugins: items.filter((i) => i.kind === "plugin").length,
    skills: items.filter((i) => i.kind === "skill").length,
    hooks: items.filter((i) => i.kind === "hook").length,
    rules: items.filter((i) => i.kind === "rule").length,
  };
  return { files_scanned: raw.files_scanned ?? items.length, items, counts };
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

  discoverSkills: async (): Promise<SkillDiscoverResponse> => {
    const raw = await requestJson<RawSkillApiResponse>("/api/skills/discover");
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
    return Array.isArray(raw) ? raw : raw.providers ?? [];
  },
  aiConfirm: (approvalId: string, approved: boolean) =>
    requestJson<{ reply?: string; thoughts?: string[]; tool_records?: Array<Record<string, unknown>> }>(
      "/api/ai/confirm",
      {
        method: "POST",
        body: JSON.stringify({ approval_id: approvalId, approved }),
      },
    ),
};

export async function streamAiChat(
  payload: {
    prompt: string;
    provider?: string;
    page_context?: string;
    target?: string;
    lang?: string;
  },
  onEvent: (event: AiChatEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch("/api/ai/chat", {
    method: "POST",
    headers: authHeaders({
      "Content-Type": "application/json",
      Accept: "text/event-stream, application/json",
    }),
    body: JSON.stringify({ ...payload, stream: true }),
    signal,
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(txt || `AI chat failed (${res.status})`);
  }

  const ctype = res.headers.get("content-type") || "";
  if (ctype.includes("application/json")) {
    const data = await res.json();
    for (const th of data.thoughts ?? []) {
      onEvent({ type: "thought", text: String(th) });
    }
    if (data.reply) onEvent({ type: "text", text: String(data.reply) });
    if (data.pending_approval) {
      onEvent({ type: "approval_required", ...data.pending_approval });
    }
    onEvent({ type: "done" });
    return;
  }

  const reader = res.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = "";
  let currentEvent = "message";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        currentEvent = "message";
        continue;
      }
      if (line.startsWith("event:")) {
        currentEvent = line.slice(6).trim();
        continue;
      }
      if (line.startsWith("data:")) {
        const dataStr = line.slice(5).trim();
        if (!dataStr || dataStr === "[DONE]") {
          onEvent({ type: "done" });
          continue;
        }
        try {
          const parsed = JSON.parse(dataStr);
          const evType = (parsed.type || currentEvent) as AiChatEvent["type"];
          onEvent({
            ...parsed,
            type:
              evType === "thought" ||
              evType === "text" ||
              evType === "tool_result" ||
              evType === "approval_required" ||
              evType === "done" ||
              evType === "error"
                ? evType
                : "text",
          });
        } catch {
          onEvent({ type: "text", text: dataStr });
        }
      }
    }
  }
}
