import type { ToolCallItem } from "./typesExtra";

export type ThemeOption = "light" | "dark" | "system";
export type LangOption = "tr" | "en" | "system";
export type ResolvedLang = "tr" | "en";
export type ProxyPolicy = "enforce" | "audit" | "strict" | "hitl";
export type DlpMode = "block" | "redact";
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
  dlp_mode?: DlpMode;
  ai_policy: AiPolicy;
  ai_provider?: string;
  ai_model?: string;
  ai_base_url?: string;
  ai_speed_mode?: "fast" | "deep";
  ai_effort?: "low" | "medium" | "high";
  ai_fallback_providers?: string[];
  has_api_key?: boolean;
  playwright_enabled?: boolean;
  tray_background?: boolean;
  terms_accepted: boolean;
  default_honeypot: boolean;
  default_research: boolean;
  auto_update_check: boolean;
  auto_scan_skills: boolean;
  autostart_enabled?: boolean;
  notification_sound?: boolean;
}
export type WebSettings = SystemSettings;
export interface ProjectLastScan { scan_id: string; score: number | null; verdict: Verdict; verdict_label?: string; timestamp: string; findings_count: number; tools_inspected: number; }
export interface ProjectItem { id: string; name: string; kind: "directory" | "github" | "http" | "stdio" | "client" | string; target: string; client_name?: string; created_at: string; updated_at: string; last_scan_id?: string | null; last_scan?: ProjectLastScan | null; chat_count?: number; }
export interface ChatSession { id: string; project_id?: string | null; title: string; created_at: string; updated_at: string; message_count?: number; }
export interface ChatMessageRecord { id: string; session_id: string; role: "user" | "assistant" | string; content: string; thought?: string; tool_calls?: ToolCallItem[]; created_at: string; }
export interface DockerStatus { available: boolean; daemon_running: boolean; cli_installed: boolean; version?: string; error?: string; guidance_en?: string; guidance_tr?: string; }
export interface BackendLogEntry { id: number; ts: string; level: string; logger: string; message: string; }
export interface TerminalRunResult { ok: boolean; exit_code: number; stdout: string; stderr: string; duration_ms: number; command: string; }
export interface UpdateStatus {
  status: "update_available" | "up_to_date" | "ahead_of_release" | "no_release" | "error" | string;
  current_version: string;
  latest_version?: string;
  update_available: boolean;
  release_url?: string;
  release_notes?: string;
  download_url?: string;
  asset_name?: string;
  error?: string;
}
export interface UpdateApplyResult { ok: boolean; launched?: boolean; path?: string; message?: string; }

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
  artifact_kind?: "skill" | "plugin" | "hook" | "rule" | "script" | string;
  plain_reason_tr?: string;
  plain_reason_en?: string;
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
  client_id?: string;
  plugin_name?: string | null;
  server_name?: string;
  name?: string;
  command?: string;
  args?: string[];
  url?: string;
  config_path?: string;
  transport?: "stdio" | "remote";
  is_self_mcp?: boolean;
  wrapped?: boolean;
  needs_repair?: boolean;
  wrappable?: boolean;
  wrappable_stdio?: boolean;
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
  needs_repair_count?: number;
  wrappable_stdio_count?: number;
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
  dlp_mode?: DlpMode;
  pins_count?: number;
  events_count?: number;
  blocked_count?: number;
  allowed_count?: number;
  real_events_count?: number;
  real_blocked_count?: number;
  real_allowed_count?: number;
  synthetic_count?: number;
  wrapped_servers_count?: number;
  healthy_wrapped_count?: number;
  wrappable_servers_count?: number;
  remote_servers_count?: number;
  repair_needed_count?: number;
  total_servers_count?: number;
  trifecta_alerts?: number;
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
  artifact_kind?: "plugin" | "skill" | "hook" | "rule" | "script" | string;
  name: string;
  path: string;
  static_verdict?: Verdict;
  verdict: Verdict;
  risk_level?: string;
  cached?: boolean;
  scanned_at?: string;
  findings: SkillFinding[];
  ai_reviewed?: boolean;
  ai_provider?: string | null;
  ai_verdict?: Verdict | null;
  ai_false_positive?: boolean;
  ai_confidence?: number | null;
  ai_subtitle_tr?: string | null;
  ai_subtitle_en?: string | null;
  ai_why_tr?: string | null;
  ai_why_en?: string | null;
  ai_action_tr?: string | null;
  ai_action_en?: string | null;
}

export interface SkillDiscoverResponse {
  scanned?: boolean;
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
  description_en?: string;
  description_tr?: string;
  source_url?: string;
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
  description_en?: string;
  description_tr?: string;
  source_url?: string;
}

export interface BenchmarkRunPayload {
  suite_name?: string;
  timestamp?: string;
  threshold_rule?: string;
  ai_triage_enabled?: boolean;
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

export type AiChatReference = {
  kind: "project" | "mcp" | "skill" | "plugin";
  name: string;
  target?: string;
  summary?: string;
};

export type AiStreamEvent =
  | { type: "status"; stage?: string; elapsed_s?: number }
  | { type: "thought"; text?: string }
  | { type: "text"; text?: string }
  | { type: "tool_result"; tool_name?: string; status?: string; summary?: string; output?: unknown }
  | {
      type: "approval_required";
      approval_id?: string;
      tool_name?: string;
      arguments?: Record<string, unknown>;
    }
  | { type: "done"; session_id?: string }
  | { type: "error"; reason?: string; text?: string };

export * from "./typesExtra";

export function extractScoreDelta(delta?: number | ScanDeltaObj | null): number | null {
  if (typeof delta === "number") return delta;
  if (delta && typeof delta === "object" && typeof delta.score_delta === "number") {
    return delta.score_delta;
  }
  return null;
}
