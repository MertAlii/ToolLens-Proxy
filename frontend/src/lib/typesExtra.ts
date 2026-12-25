export interface LocalMcpEntry {
  client_id: string;
  plugin_name?: string | null;
  server_name: string;
  command?: string | null;
  args?: string[];
  url?: string | null;
  config_path?: string | null;
  transport?: "stdio" | "remote";
  is_self_mcp?: boolean;
  wrapped: boolean;
  needs_repair?: boolean;
  wrappable?: boolean;
  wrappable_stdio?: boolean;
}

export interface WrapAllResult {
  wrapped_clients: string[];
  wrapped_servers: string[];
  already_wrapped_servers?: string[];
  skipped_remote_servers?: string[];
  errors?: string[];
  total_protected_now?: number;
  backups: string[];
  restart_notice_tr?: string;
  restart_notice_en?: string;
}

export interface ProjectFileEntry {
  path: string;
  name: string;
  dir: string;
  size: number;
  ext: string;
  findings_count: number;
  max_severity?: "critical" | "high" | "medium" | "low" | "info" | string | null;
}

export interface ProjectFilesResponse {
  available: boolean;
  root_label: string;
  root_kind: "local" | "github_cache" | "script_dir" | "none" | string;
  files: ProjectFileEntry[];
}

export interface ProjectFileContentResponse {
  path: string;
  language: string;
  line_count: number;
  content: string;
  truncated: boolean;
  findings: Array<{
    rule_id: string;
    owasp_mcp?: string;
    title: string;
    title_tr?: string;
    description?: string;
    description_tr?: string;
    remediation?: string;
    remediation_tr?: string;
    severity: "critical" | "high" | "medium" | "low" | "info" | string;
    location?: string;
    line?: number | null;
    evidence?: string;
  }>;
}

export interface ProjectDetailResponse {
  id: string;
  name: string;
  kind: string;
  target: string;
  client_name?: string;
  created_at: string;
  updated_at: string;
  last_scan_id?: string | null;
  last_scan?: {
    scan_id: string;
    score: number | null;
    verdict: string;
    verdict_label?: string;
    timestamp: string;
    findings_count: number;
    tools_inspected: number;
  } | null;
  chat_count?: number;
  latest_report?: Record<string, unknown> | null;
  last_scan_report?: Record<string, unknown> | null;
  report?: Record<string, unknown> | null;
  has_files?: boolean;
  files_root_kind?: "local" | "github_cache" | "script_dir" | "none" | string;
  files_root_label?: string;
}

export interface ScanProgressEvent {
  stage: string;
  percent: number;
  message_tr: string;
  message_en: string;
}

export interface HitlApproval {
  id: string;
  server_name: string;
  tool_name: string;
  reason: string;
  rule_ids: string[];
  status: string;
  created_at: string;
}

export interface SkillBenchmarkCase {
  case_id: string;
  dataset_id: string;
  language?: string;
  role: "benign" | "malicious" | string;
  outcome: "TP" | "FP" | "TN" | "FN" | string;
  verdict: string;
  score: number;
  duration_ms: number;
  rule_ids: string[];
  expected_rules?: string[];
  description_en?: string;
  description_tr?: string;
}

export interface SkillBenchmarkReport {
  suite_name?: string;
  threshold_rule?: string;
  cached?: boolean;
  metrics?: {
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
  };
  cases: SkillBenchmarkCase[];
  by_category?: Record<string, Record<string, unknown>>;
  latex?: string;
  markdown?: string;
}

export interface NotificationItem {
  id: string;
  ts: string;
  kind: "proxy_block" | "rug_pull" | "trifecta" | "hitl_pending" | "scan_alert" | "system_test" | string;
  severity: "info" | "low" | "medium" | "high" | "critical" | string;
  title_tr: string;
  title_en: string;
  body_tr: string;
  body_en: string;
  route?: string;
  read: boolean;
  metadata?: Record<string, unknown>;
}

export interface GuardTelemetryBucket {
  ts: string;
  end_ts?: string;
  label: string;
  allowed: number;
  blocked: number;
  hitl: number;
  synthetic: number;
}

export interface GuardActiveServer {
  server_name: string;
  allowed: number;
  blocked: number;
  pinned?: boolean;
  last_seen?: string | null;
  wrapped?: boolean;
}

export interface GuardCalendarDay {
  allowed: number;
  blocked: number;
  hitl: number;
  total: number;
}

export interface GuardTelemetryResponse {
  window: "60s" | "24h" | "7d" | "day" | string;
  selected_date?: string | null;
  real_total: number;
  real_allowed: number;
  real_blocked: number;
  real_hitl: number;
  window_total?: number;
  window_allowed?: number;
  window_blocked?: number;
  window_hitl?: number;
  synthetic_total: number;
  buckets: GuardTelemetryBucket[];
  calendar_days?: Record<string, GuardCalendarDay>;
  available_dates?: string[];
  active_servers: GuardActiveServer[];
  servers?: GuardActiveServer[];
}

export interface FamousMcpPreset {
  id: string;
  name: string;
  bench_id: string;
  repo_url: string;
  target: string;
  kind: "folder" | "github" | string;
  local_cached: boolean;
  already_added: boolean;
  desc_tr: string;
  desc_en: string;
}

export interface McpServerClientRow {
  client_id: string;
  path: string;
  exists: boolean;
  installed: boolean;
}

export interface McpServerStatusResponse {
  command: string;
  args: string[];
  tools: string[];
  snippets: { json: string; toml: string };
  clients: McpServerClientRow[];
}

export interface AblationRow {
  config_id: string;
  label_en: string;
  label_tr: string;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  precision: number;
  recall: number;
  f1: number;
  fpr: number;
  avg_ms: number;
}

export interface AblationReport {
  timestamp?: string;
  total_cases?: number;
  rows: AblationRow[];
  latex?: string;
  markdown?: string;
}

export interface LatencyCategoryStat {
  category_id: string;
  label_en: string;
  label_tr: string;
  samples: number;
  p50_ms: number;
  p95_ms: number;
  p99_ms: number;
  mean_ms: number;
  max_ms: number;
  throughput_fps: number;
}

export interface LatencyReport {
  timestamp?: string;
  total_samples?: number;
  overall: LatencyCategoryStat;
  categories: LatencyCategoryStat[];
  latex?: string;
  markdown?: string;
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

export interface AiModelsResponse {
  ok: boolean;
  provider: string;
  models: string[];
  source: "live" | "fallback" | "cli" | string;
  default_model?: string;
  error?: string;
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
  session_id?: string;
}

export interface AiContextPayload {
  page: string;
  title?: string;
  summary?: string;
  target?: string;
  project_id?: string;
  data?: unknown;
}

export interface TerminalCommandMeta {
  cmd: string;
  label_tr: string;
  label_en: string;
  category: string;
  desc_tr: string;
  desc_en: string;
  runnable_immediately: boolean;
}

export interface TerminalMetaResponse {
  cwd: string;
  version: string;
  frozen: boolean;
  commands: TerminalCommandMeta[];
}

export interface HybridAiMetricsBlock {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  total: number;
  precision: number;
  recall: number;
  f1: number;
  fpr: number;
  accuracy: number;
  precision_ci: [number, number];
  recall_ci: [number, number];
  fpr_ci: [number, number];
  accuracy_ci: [number, number];
}

export interface HybridAiCaseRow {
  name: string;
  target: string;
  role: "benign" | "vulnerable" | "malicious_local" | string;
  static_score: number;
  static_verdict: string;
  hybrid_score: number;
  hybrid_verdict: string;
  ai_triaged: boolean;
  ai_fp_count: number;
}

export interface HybridAiBenchmarkSummary {
  version: string;
  provider: string;
  model: string;
  measured_at: string;
  total_mcps: number;
  benign_repos: number;
  vulnerable_labs: number;
  malicious_samples: number;
  fp_filtered_total: number;
  fp_filtered_labeled?: number;
  triaged_count?: number;
  all_scans_count?: number;
  threshold_rule: string;
  static_same_run: HybridAiMetricsBlock;
  hybrid_ai: HybridAiMetricsBlock;
  vulnerable_labs_recall: {
    static_tp: number;
    hybrid_tp: number;
    total: number;
  };
  malicious_samples_recall: {
    static_tp: number;
    hybrid_tp: number;
    total: number;
  };
  canonical_static_reference: {
    version: string;
    cases: number;
    case_fpr: number;
    repo_benign_fp: number;
    repo_benign_total: number;
    repo_fpr: number;
    threshold_rule: string;
  };
  notable_calibrations: HybridAiCaseRow[];
  remaining_benign_fps: HybridAiCaseRow[];
  cases?: HybridAiCaseRow[];
}

declare global {
  interface Window {
    __TOLLENS_TOKEN__?: string;
    __TOLLENS_DESKTOP__?: boolean;
    __TAURI_INTERNALS__?: {
      invoke?: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
    };
    __TAURI__?: {
      core?: {
        invoke?: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
      };
      window?: {
        getCurrentWindow?: () => {
          startDragging?: () => Promise<void>;
          minimize?: () => Promise<void>;
          toggleMaximize?: () => Promise<void>;
          isMaximized?: () => Promise<boolean>;
          close?: () => Promise<void>;
          setTheme?: (theme: "light" | "dark" | null) => Promise<void>;
        };
      };
    };
  }
}
