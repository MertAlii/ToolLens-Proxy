import { authHeaders, api } from "./api";
import type { BenchmarkRunPayload } from "./types";

export interface BenchmarkProgress {
  stage: "discovering" | "running" | string;
  current: number;
  total: number;
  percent: number;
  case_id: string;
  dataset_id: string;
  label: string;
  outcome: string;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  ai_triage?: boolean;
  elapsed_s: number;
}

export function makeInitialBenchmarkProgress(): BenchmarkProgress {
  return {
    stage: "discovering",
    current: 0,
    total: 0,
    percent: 2,
    case_id: "",
    dataset_id: "",
    label: "",
    outcome: "",
    tp: 0,
    fp: 0,
    tn: 0,
    fn: 0,
    elapsed_s: 0,
  };
}

export async function streamBenchmarkRun(
  onProgress: (ev: BenchmarkProgress) => void,
  signal?: AbortSignal,
  aiTriage = false,
): Promise<BenchmarkRunPayload> {
  const res = await fetch(`/api/benchmark/run/stream?ai_triage=${aiTriage ? "true" : "false"}`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    signal,
  });

  if (res.status === 404) {
    return api.benchmarkRun(aiTriage);
  }
  if (!res.ok || !res.body) {
    let detail = `Benchmark stream failed (${res.status})`;
    try {
      const body = await res.json();
      detail = body.detail || body.error || detail;
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(detail);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let eventName = "message";
  let finalResult: BenchmarkRunPayload | null = null;
  let streamError: string | null = null;

  const processLine = (rawLine: string) => {
    const line = rawLine.replace(/\r$/, "");
    if (!line) {
      eventName = "message";
      return;
    }
    if (line.startsWith(":")) return;
    if (line.startsWith("event:")) {
      eventName = line.slice(6).trim();
      return;
    }
    if (!line.startsWith("data:")) return;
    const raw = line.slice(5).trim();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (eventName === "progress") {
        onProgress(parsed as unknown as BenchmarkProgress);
      } else if (eventName === "complete") {
        finalResult = parsed as unknown as BenchmarkRunPayload;
      } else if (eventName === "error") {
        streamError = String(parsed.detail || parsed.error || "Benchmark failed");
      }
    } catch {
      // ignore malformed SSE chunk
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx = buffer.indexOf("\n");
    while (idx !== -1) {
      processLine(buffer.slice(0, idx));
      buffer = buffer.slice(idx + 1);
      idx = buffer.indexOf("\n");
    }
  }
  if (buffer.trim()) processLine(buffer);

  if (streamError) {
    throw new Error(streamError);
  }
  if (!finalResult) {
    throw new Error("Benchmark stream ended without final result.");
  }
  return finalResult;
}
