export type ThemeOption = "light" | "dark" | "system";
export type LangOption = "tr" | "en" | "system";
export type ResolvedLang = "tr" | "en";
export type ProxyPolicy = "enforce" | "audit" | "strict";
export type AiPolicy = "balanced" | "read_only" | "autonomous";
export type Severity = "critical" | "high" | "medium" | "low" | "info";
export type Verdict =
  | "safe"
  | "caution"
  | "high_risk"
  | "critical_risk"
  | "insufficient_evidence";

export interface SystemSettings {
  theme: ThemeOption;
  lang: LangOption;
  onboarding_completed: boolean;
  proxy_policy: ProxyPolicy;
  ai_policy: AiPolicy;
  ai_provider?: string;
  ai_model?: string;
  ai_base_url?: string;
  has_api_key?: boolean;
  playwright_enabled?: boolean;
  tray_background?: boolean;
}

export interface DockerStatus {
  available: boolean;
  daemon_running: boolean;
  cli_installed: boolean;
  version?: string;
  error?: string;
  guidance_en?: string;
  guidance_tr?: string;
}

export interface BackendLogEntry {
  id: number;
  ts: string;
  level: string;
  logger: string;
  message: string;
}

export interface TerminalRunResult {
  ok: boolean;
  exit_code: number;
  stdout: string;
  stderr: string;
  duration_ms: number;
  command: string;
}

export interface UpdateStatus {
  status: "update_available" | "up_to_date" | "no_release" | "error" | string;
  current_version: string;
  latest_version?: string;
  update_available: boolean;
  release_url?: string;
  release_notes?: string;
  download_url?: string;
  asset_name?: string;
  error?: string;
}

export interface UpdateApplyResult {
  ok: boolean;
  launched?: boolean;
  path?: string;
  message?: string;
}

export interface Finding {
  rule_id: string;
  owasp_mcp?: string;
  title: string;
  title_tr?: string;
  description?: string;
  description_tr?: string;
  remediation?: string;
  remediation_tr?: string;
  severity: Severity;
  evidence_tier?: string;
  location?: string;
  line?: number | null;
  column?: number | null;
  evidence?: string;
  tool_name?: string | null;
  metadata?: Record<string, unknown>;
}

export interface SkillFinding {
  rule_id: string;
  owasp_mcp?: string;
  skill_path?: string;
  location?: string;
  section?: string;
  client?: string;
  kind?: string;
  title: string;
  title_tr?: string;
  description?: string;
  description_tr?: string;
  remediation?: string;
  remediation_tr?: string;
  severity: Severity;
  evidence_tier?: string;
  line?: number | null;
  evidence?: string;
  metadata?: Record<string, unknown>;
}

export interface ToolContract {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
  input_schema?: Record<string, unknown>;
  outputSchema?: Record<string, unknown> | null;
  annotations?: Record<string, unknown>;
  schema_hash?: string;
}

export interface ScanDeltaObj {
  previous_scan_id?: string;
  current_scan_id?: string;
  previous_score?: number | null;
  current_score?: number | null;
  score_delta?: number | null;
  contract_changed?: boolean;
}

export interface ScanReport {
  scan_id: string;
  target: string;
  target_type?: string;
  timestamp: string;
  score: number | null;
  verdict: Verdict;
  verdict_label?: string;
  files_scanned: number;
  tools_inspected: number;
  contract_hash?: string;
  findings: Finding[];
  tools: ToolContract[];
  skill_findings?: SkillFinding[];
  metadata?: Record<string, unknown>;
  delta?: number | ScanDeltaObj | null;
}

export interface ScanHistoryItem {
  scan_id: string;
  target: string;
  target_type?: string;
  timestamp: string;
  score: number | null;
  verdict: Verdict;
  findings?: Finding[];
  files_scanned?: number;
  tools_inspected?: number;
  delta?: number | ScanDeltaObj | null;
}

export interface LocalClientServer {
  server_name?: string;
  name?: string;
  command?: string;
  args?: string[];
  url?: string;
  wrapped?: boolean;
}

export interface LocalClientInfo {
  id: string;
  client_id?: string;
  name: string;
  label?: string;
  config_path?: string;
  path?: string;
  format?: string;
  exists?: boolean;
  wrapped?: boolean;
  wrapped_count?: number;
  server_count?: number;
  servers?: LocalClientServer[];
  has_secrets?: boolean;
  has_unpinned?: boolean;
}

export interface LocalClientsResponse {
  clients: Array<{ client_name: string; path: string; format: string }>;
  servers: Array<Record<string, unknown>>;
  findings: Finding[];
  trifecta: Finding[];
  shadowing: Finding[];
  clients_analyzed?: number;
  servers_analyzed?: number;
}

export interface GuardStatus {
  policy: ProxyPolicy;
  pins_count?: number;
  events_count?: number;
  blocked_count?: number;
  recent_events?: ProxyEvent[];
}

export interface PinEntry {
  server_name: string;
  contract_hash: string;
  pinned_at: string;
  tool_hashes?: Record<string, string>;
  approved_by?: string;
  notes?: string;
}

export interface ProxyEvent {
  event_id: string;
  timestamp: string;
  server_name?: string;
  method: string;
  tool_name?: string | null;
  action: string;
  policy?: string;
  reason?: string;
  risk_score?: number | null;
  contract_hash?: string;
  findings?: Finding[];
  metadata?: Record<string, unknown>;
}

export interface LiveTestResponse {
  passed: boolean;
  rug_pull_code?: number | null;
  injection_code?: number | null;
  dlp_code?: number | null;
  events_persisted?: number;
  sse_events_received?: number;
  events?: ProxyEvent[];
  details?: string;
}

export interface SkillArtifactItem {
  id: string;
  client: string;
  kind: "plugin" | "skill" | "hook" | "rule" | "script" | string;
  name: string;
  path: string;
  verdict: Verdict;
  risk_level?: string;
  cached?: boolean;
  scanned_at?: string;
  findings: SkillFinding[];
}

export interface SkillDiscoverResponse {
  files_scanned: number;
  cached_count: number;
  rescanned_count: number;
  scanned_at: string;
  items: SkillArtifactItem[];
  counts: {
    total: number;
    plugins: number;
    skills: number;
    hooks: number;
    rules: number;
  };
}

export interface BenchmarkDatasetMeta {
  id: string;
  label: string;
  repo_url: string;
  role: "benign" | "vulnerable" | string;
  status?: string;
  synced?: boolean;
  commit_sha?: string;
  commit_date?: string;
  synced_at?: string;
  case_count?: number;
  error?: string | null;
}

export interface BenchmarkMetrics {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  total?: number;
  precision: number;
  recall: number;
  f1: number;
  fpr: number;
  accuracy: number;
  precision_ci?: [number, number];
  recall_ci?: [number, number];
  fpr_ci?: [number, number];
  accuracy_ci?: [number, number];
}

export interface BenchmarkCaseRecord {
  case_id: string;
  dataset_id: string;
  label: string;
  role: string;
  expected_vulnerable: boolean;
  predicted_vulnerable: boolean;
  outcome: "TP" | "FP" | "TN" | "FN" | string;
  passed: boolean;
  language: string;
  verdict: Verdict;
  score: number | null;
  files_scanned?: number;
  tools_inspected?: number;
  duration_ms: number;
  rule_ids: string[];
  commit_sha?: string;
}

export interface BenchmarkRunPayload {
  suite_name?: string;
  timestamp?: string;
  threshold_rule?: string;
  metrics?: BenchmarkMetrics;
  datasets?: Record<string, BenchmarkDatasetMeta>;
  by_dataset?: Record<string, Record<string, unknown>>;
  by_language?: Record<string, Record<string, unknown>>;
  cases?: BenchmarkCaseRecord[];
}

export interface BenchmarkStatusResponse {
  benchmarks_dir?: string;
  discovered_cases?: number;
  datasets: Record<string, BenchmarkDatasetMeta> | BenchmarkDatasetMeta[];
  latest_result?: BenchmarkRunPayload | null;
}

export interface AiProviderInfo {
  name: string;
  label?: string;
  kind: "cli" | "http" | string;
  category?: "cli" | "ollama" | "api" | string;
  available: boolean;
  target?: string;
  binary_path?: string;
  daemon_running?: boolean;
  models?: string[];
  model?: string;
  details?: string;
}

export interface AiTestResult {
  ok: boolean;
  provider: string;
  latency_ms: number;
  message: string;
  models?: string[];
}

export interface ToolCallItem {
  tool_name: string;
  status: string;
  summary: string;
  output?: unknown;
}

export interface AiChatEvent {
  type: "thought" | "text" | "tool_result" | "approval_required" | "done" | "error";
  text?: string;
  approval_id?: string;
  tool_name?: string;
  arguments?: Record<string, unknown>;
  output?: unknown;
  summary?: string;
  status?: string;
  reply?: string;
  reason?: string;
}

export interface AiContextPayload {
  page: string;
  title?: string;
  summary?: string;
  target?: string;
  data?: unknown;
}

export function extractScoreDelta(delta?: number | ScanDeltaObj | null): number | null {
  if (typeof delta === "number") return delta;
  if (delta && typeof delta === "object" && typeof delta.score_delta === "number") {
    return delta.score_delta;
  }
  return null;
}

declare global {
  interface Window {
    __TOLLENS_TOKEN__?: string;
    __TOLLENS_DESKTOP__?: boolean;
    __TAURI_INTERNALS__?: {
      invoke?: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
    };
  }
}
