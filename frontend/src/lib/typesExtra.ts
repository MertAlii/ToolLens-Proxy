export interface LocalMcpEntry {
  client_id: string;
  plugin_name?: string | null;
  server_name: string;
  command?: string | null;
  args?: string[];
  url?: string | null;
  config_path?: string | null;
  wrapped: boolean;
  wrappable?: boolean;
}

export interface WrapAllResult {
  wrapped_clients: string[];
  wrapped_servers: string[];
  backups: string[];
  restart_notice_tr?: string;
  restart_notice_en?: string;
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
