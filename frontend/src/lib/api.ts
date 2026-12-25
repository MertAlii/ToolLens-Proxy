import type {
  AblationReport,
  AiModelsResponse,
  AiProviderInfo,
  AiTestResult,
  BackendLogEntry,
  BenchmarkRunPayload,
  BenchmarkStatusResponse,
  ChatMessageRecord,
  ChatSession,
  DockerStatus,
  FamousMcpPreset,
  Finding,
  GuardStatus,
  GuardTelemetryResponse,
  HitlApproval,
  HybridAiBenchmarkSummary,
  LatencyReport,
  LiveTestResponse,
  LocalClientsResponse,
  LocalMcpEntry,
  McpServerStatusResponse,
  NotificationItem,
  PinEntry,
  ProjectDetailResponse,
  ProjectFileContentResponse,
  ProjectFilesResponse,
  ProjectItem,
  ProxyEvent,
  ProxyPolicy,
  ScanHistoryItem,
  ScanReport,
  SkillBenchmarkReport,
  SkillDiscoverResponse,
  SystemSettings,
  TerminalRunResult,
  UpdateApplyResult,
  UpdateStatus,
  WrapAllResult,
} from "./types";
import type { TerminalMetaResponse } from "./typesExtra";
import {
  enrichGuardClients,
  normalizeProvider,
  normalizeSkillResponse,
  type RawSkillApiResponse,
} from "./apiNormalizers";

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

export const api = {
  health: () => requestJson<{ status: string; version?: string }>("/api/system/health"),
  getOsTheme: () => requestJson<{ theme: "light" | "dark" | null }>("/api/system/os-theme"),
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
  getTerminalMeta: () => requestJson<TerminalMetaResponse>("/api/system/terminal/meta"),
  runTerminalCommand: (command: string, cwd?: string) =>
    requestJson<TerminalRunResult>("/api/system/terminal/run", {
      method: "POST",
      body: JSON.stringify(cwd ? { command, cwd } : { command }),
    }),
  checkUpdate: () => requestJson<UpdateStatus>("/api/system/update"),
  applyUpdate: (downloadUrl?: string) =>
    requestJson<UpdateApplyResult>("/api/system/update/apply", {
      method: "POST",
      body: JSON.stringify(downloadUrl ? { download_url: downloadUrl } : {}),
    }),
  exportReportViaBackend: (filename: string, content: string) =>
    requestJson<{ saved: boolean; path: string; filename: string }>("/api/system/export", {
      method: "POST",
      body: JSON.stringify({ filename, content }),
    }),
  pickPathViaBackend: (mode: "folder" | "file" = "folder") =>
    requestJson<{ path: string | null; cancelled: boolean }>("/api/system/pick-path", {
      method: "POST",
      body: JSON.stringify({ mode }),
    }),
  getNotifications: () =>
    requestJson<{ items: NotificationItem[]; unread_count: number }>("/api/system/notifications"),
  markNotificationsRead: (id: string | null = null) =>
    requestJson<{ ok: boolean; unread_count: number }>("/api/system/notifications/read", {
      method: "POST",
      body: JSON.stringify({ id }),
    }),
  clearNotifications: () =>
    requestJson<{ ok: boolean }>("/api/system/notifications", { method: "DELETE" }),
  sendTestNotification: () =>
    requestJson<NotificationItem>("/api/system/notifications/test", { method: "POST" }),
  factoryReset: (includeBenchmarks = false) =>
    requestJson<{
      reset: boolean;
      deleted_rows: Record<string, number>;
      cleared_files: string[];
      benchmarks_cleared: boolean;
    }>("/api/system/factory-reset", {
      method: "POST",
      body: JSON.stringify({ confirm: true, include_benchmarks: includeBenchmarks }),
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
    const raw = await requestJson<{
      clients?: Array<Record<string, unknown>>;
      all_servers?: LocalMcpEntry[];
      plugin_servers?: LocalMcpEntry[];
      all_local_protected?: boolean;
      findings?: Finding[];
    }>("/api/guard/clients");
    const enriched = enrichGuardClients(raw);
    const rawById = new Map<string, Record<string, unknown>>();
    for (const c of raw.clients ?? []) {
      const id = String(c.client_id || c.client_name || c.name || "unknown");
      rawById.set(id, c);
    }
    const clients = enriched.clients.map((c) => {
      const src = rawById.get(c.id);
      if (!src) return c;
      const servers = Array.isArray(c.servers) ? c.servers : [];
      const wrappedCount = Number(
        src.wrapped_count ?? servers.filter((s) => s.wrapped).length,
      );
      const wrappableStdioCount = Number(
        src.wrappable_stdio_count ??
          servers.filter((s) => s.wrappable_stdio ?? (Boolean(s.command) && !s.is_self_mcp)).length,
      );
      const needsRepairCount = Number(
        src.needs_repair_count ?? servers.filter((s) => s.needs_repair).length,
      );
      const wrapped =
        typeof src.wrapped === "boolean"
          ? src.wrapped
          : wrappableStdioCount > 0 && wrappedCount >= wrappableStdioCount && needsRepairCount === 0;
      return {
        ...c,
        wrapped_count: wrappedCount,
        wrappable_stdio_count: wrappableStdioCount,
        needs_repair_count: needsRepairCount,
        wrapped,
      };
    });
    return { ...enriched, clients, all_local_protected: Boolean(raw.all_local_protected) };
  },
  wrapAllClients: (policy?: ProxyPolicy) =>
    requestJson<WrapAllResult>("/api/guard/clients/wrap-all", {
      method: "POST",
      body: JSON.stringify(policy ? { policy } : {}),
    }),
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
  approvePinHash: (serverName: string, contractHash: string) =>
    requestJson<{ approved?: boolean; pin?: PinEntry }>(
      `/api/guard/pins/${encodeURIComponent(serverName)}/approve`,
      {
        method: "POST",
        body: JSON.stringify({ contract_hash: contractHash }),
      },
    ),
  runLiveTest: () => requestJson<LiveTestResponse>("/api/guard/live-test", { method: "POST" }),
  clearSyntheticGuardEvents: () =>
    requestJson<{ deleted: number }>("/api/guard/events/synthetic", { method: "DELETE" }),
  clearGuardEvents: (includePins = false) =>
    requestJson<{ deleted: number; pins_cleared?: boolean }>(
      `/api/guard/events${includePins ? "?include_pins=true" : ""}`,
      { method: "DELETE" },
    ),
  guardEventsQuery: (opts?: {
    date?: string | null;
    start?: string | null;
    end?: string | null;
    serverName?: string | null;
    includeSynthetic?: boolean;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (opts?.date) qs.set("date", opts.date);
    if (opts?.start) qs.set("start", opts.start);
    if (opts?.end) qs.set("end", opts.end);
    if (opts?.serverName) qs.set("server_name", opts.serverName);
    if (opts?.includeSynthetic) qs.set("include_synthetic", "true");
    if (typeof opts?.limit === "number") qs.set("limit", String(opts.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return requestJson<{
      events: ProxyEvent[];
      count: number;
      total_matched: number;
    }>(`/api/guard/events${suffix}`);
  },
  getPendingHitlApprovals: async (): Promise<HitlApproval[]> => {
    const res = await requestJson<{ approvals?: HitlApproval[] }>("/api/guard/hitl/pending");
    return res.approvals ?? [];
  },
  decideHitlApproval: (approvalId: string, decision: "allow" | "deny") =>
    requestJson<{ approval_id: string; decision: string; ok: boolean }>(
      `/api/guard/hitl/${encodeURIComponent(approvalId)}/decide`,
      { method: "POST", body: JSON.stringify({ decision }) },
    ),
  guardTelemetry: (
    windowRange: "60s" | "24h" | "7d" | "day" = "24h",
    includeSynthetic = false,
    date?: string | null,
  ) => {
    const qs = new URLSearchParams({
      window: date ? "day" : windowRange,
      include_synthetic: includeSynthetic ? "true" : "false",
    });
    if (date) qs.set("date", date);
    return requestJson<GuardTelemetryResponse>(`/api/guard/telemetry?${qs.toString()}`);
  },
  getMcpServerStatus: () => requestJson<McpServerStatusResponse>("/api/guard/mcp-server"),
  installMcpServer: (clientId: string) =>
    requestJson<{ diff?: string; changed?: boolean; applied?: boolean; backup_path?: string }>(
      `/api/guard/mcp-server/install/${encodeURIComponent(clientId)}`,
      { method: "POST" },
    ),
  uninstallMcpServer: (clientId: string) =>
    requestJson<{ diff?: string; changed?: boolean; applied?: boolean; backup_path?: string }>(
      `/api/guard/mcp-server/install/${encodeURIComponent(clientId)}`,
      { method: "DELETE" },
    ),

  getProjects: async (): Promise<ProjectItem[]> => {
    const res = await requestJson<{ projects?: ProjectItem[] }>("/api/projects");
    return res.projects ?? [];
  },
  getFamousProjects: async (): Promise<FamousMcpPreset[]> => {
    const res = await requestJson<{ presets?: FamousMcpPreset[] }>("/api/projects/famous");
    return res.presets ?? [];
  },
  getProjectDetail: (projectId: string) =>
    requestJson<ProjectDetailResponse>(`/api/projects/${encodeURIComponent(projectId)}`),
  getProjectFiles: (projectId: string) =>
    requestJson<ProjectFilesResponse>(`/api/projects/${encodeURIComponent(projectId)}/files`),
  getProjectFile: (projectId: string, relPath: string) =>
    requestJson<ProjectFileContentResponse>(
      `/api/projects/${encodeURIComponent(projectId)}/file?path=${encodeURIComponent(relPath)}`,
    ),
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

  getCachedSkills: async (): Promise<SkillDiscoverResponse> => {
    const raw = await requestJson<RawSkillApiResponse>("/api/skills/cached");
    return normalizeSkillResponse(raw);
  },
  discoverSkills: async (opts?: { refresh?: boolean; force?: boolean }): Promise<SkillDiscoverResponse> => {
    const qs = new URLSearchParams();
    if (opts?.refresh) qs.set("refresh", "true");
    if (opts?.force) qs.set("force", "true");
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    const raw = await requestJson<RawSkillApiResponse>(`/api/skills/discover${suffix}`);
    return normalizeSkillResponse(raw);
  },
  getSkillFile: (path: string) =>
    requestJson<ProjectFileContentResponse>(`/api/skills/file?path=${encodeURIComponent(path)}`),
  scanSkillPath: async (path: string): Promise<SkillDiscoverResponse> => {
    const raw = await requestJson<RawSkillApiResponse>("/api/skills/scan", {
      method: "POST",
      body: JSON.stringify({ path }),
    });
    return normalizeSkillResponse(raw);
  },
  uploadSkillZip: async (file: File): Promise<SkillDiscoverResponse & { filename?: string }> => {
    const buf = await file.arrayBuffer();
    const res = await fetch("/api/skills/upload-zip", {
      method: "POST",
      headers: authHeaders({
        "Content-Type": "application/zip",
        "X-Filename": encodeURIComponent(file.name),
      }),
      body: buf,
    });
    if (!res.ok) {
      let detail = `ZIP upload failed (${res.status})`;
      try {
        const body = await res.json();
        detail = body.detail || body.error || detail;
      } catch {
        // keep status detail
      }
      throw new Error(detail);
    }
    const raw = (await res.json()) as RawSkillApiResponse & { filename?: string };
    return { ...normalizeSkillResponse(raw), filename: raw.filename || file.name };
  },

  benchmarkStatus: () => requestJson<BenchmarkStatusResponse>("/api/benchmark/status"),
  getHybridAiBenchmark: () => requestJson<HybridAiBenchmarkSummary>("/api/benchmark/hybrid-ai"),
  getSkillBenchmark: () => requestJson<SkillBenchmarkReport>("/api/benchmark/skills"),
  runSkillBenchmark: () => requestJson<SkillBenchmarkReport>("/api/benchmark/skills/run", { method: "POST" }),
  getAblation: () => requestJson<AblationReport | null>("/api/benchmark/ablation"),
  runAblation: () => requestJson<AblationReport>("/api/benchmark/ablation", { method: "POST" }),
  getLatency: () => requestJson<LatencyReport | null>("/api/benchmark/latency"),
  runLatency: () => requestJson<LatencyReport>("/api/benchmark/latency", { method: "POST" }),
  benchmarkSync: () =>
    requestJson<{ datasets: BenchmarkStatusResponse["datasets"]; total_cases?: number }>(
      "/api/benchmark/sync",
      { method: "POST" },
    ),
  benchmarkRun: (aiTriage = false) =>
    requestJson<BenchmarkRunPayload>(`/api/benchmark/run?ai_triage=${aiTriage ? "true" : "false"}`, {
      method: "POST",
    }),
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
  aiListModels: (payload: {
    provider: string;
    base_url?: string;
    api_key?: string;
  }) =>
    requestJson<AiModelsResponse>("/api/ai/models", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  aiConfirm: (approvalId: string, approved: boolean) =>
    requestJson<{
      reply?: string;
      thoughts?: string[];
      tool_records?: Array<{ tool_name?: string; status?: string; summary?: string; output?: unknown }>;
      pending_approval?: { approval_id: string; tool_name?: string; arguments?: Record<string, unknown> } | null;
    }>("/api/ai/confirm", {
      method: "POST",
      body: JSON.stringify({ approval_id: approvalId, approved }),
    }),
};

export { streamAiChat } from "./aiStream";
export { streamScan } from "./scanStream";
