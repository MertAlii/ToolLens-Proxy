import { normalizeSkillResponse, type RawSkillApiResponse } from "./apiNormalizers";
import type { SkillArtifactItem, SkillDiscoverResponse } from "./types";

export type SkillAiMode = "all" | "flagged" | "off";

export interface SkillScanProgress {
  stage: "discovering" | "static_scan" | "ai_review" | "ai_unavailable" | string;
  percent: number;
  total: number;
  current: number;
  ai_total?: number;
  ai_current?: number;
  ai_provider?: string;
  ai_available?: boolean;
  cached_count: number;
  safe_count: number;
  risky_count: number;
  fp_cleared: number;
  item_name: string;
  item_kind: string;
  message_tr: string;
  message_en: string;
}

function getHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (typeof window !== "undefined" && typeof window.__TOLLENS_TOKEN__ === "string") {
    const trimmed = window.__TOLLENS_TOKEN__.trim();
    if (trimmed) headers["X-ToolLens-Token"] = trimmed;
  }
  return headers;
}

export async function streamSkillsDiscover(
  opts: { force?: boolean; refresh?: boolean; ai_mode?: SkillAiMode; workspace?: string },
  callbacks: {
    onProgress: (ev: SkillScanProgress) => void;
    onItem?: (item: SkillArtifactItem) => void;
  },
  signal?: AbortSignal,
): Promise<SkillDiscoverResponse> {
  const res = await fetch("/api/skills/discover/stream", {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({
      force: Boolean(opts.force),
      refresh: opts.refresh ?? true,
      ai_mode: opts.ai_mode ?? "all",
      ...(opts.workspace ? { workspace: opts.workspace } : {}),
    }),
    signal,
  });

  if (!res.ok || !res.body) {
    throw new Error(`Skills stream failed (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let eventName = "message";
  let finalResponse: SkillDiscoverResponse | null = null;

  const processLine = (rawLine: string) => {
    const line = rawLine.replace(/\r$/, "");
    if (!line) {
      eventName = "message";
      return;
    }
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
        callbacks.onProgress(parsed as unknown as SkillScanProgress);
      } else if (eventName === "item" && parsed.item && typeof parsed.item === "object") {
        const norm = normalizeSkillResponse({ items: [parsed.item as Partial<SkillArtifactItem>] });
        if (norm.items[0]) callbacks.onItem?.(norm.items[0]);
      } else if (eventName === "complete") {
        finalResponse = normalizeSkillResponse(parsed as RawSkillApiResponse);
      }
    } catch {
      // ignore malformed SSE chunks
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

  if (!finalResponse) {
    throw new Error("Skills stream ended without final result.");
  }
  return finalResponse;
}
