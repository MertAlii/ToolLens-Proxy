import type { ScanProgressEvent, ScanReport } from "./types";

export class ScanStreamServerError extends Error {
  readonly serverError = true;
  constructor(message: string) {
    super(message);
    this.name = "ScanStreamServerError";
  }
}

function getHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (typeof window !== "undefined" && typeof window.__TOLLENS_TOKEN__ === "string") {
    const trimmed = window.__TOLLENS_TOKEN__.trim();
    if (trimmed) headers["X-ToolLens-Token"] = trimmed;
  }
  return headers;
}

export async function streamScan(
  payload: {
    target: string;
    headers?: Record<string, string>;
    honeypot?: boolean;
    research?: boolean;
    include_skills?: boolean;
    include_sca?: boolean;
  },
  onProgress: (ev: ScanProgressEvent) => void,
  signal?: AbortSignal,
): Promise<ScanReport> {
  const res = await fetch("/api/scans/stream", {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(payload),
    signal,
  });

  if (!res.ok || !res.body) {
    throw new Error(`Scan stream failed (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let eventName = "message";
  let finalReport: ScanReport | null = null;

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
        onProgress({
          stage: String(parsed.stage || "prepare"),
          percent: Number(parsed.percent ?? 20),
          message_tr: String(parsed.message_tr || ""),
          message_en: String(parsed.message_en || ""),
        });
      } else if (eventName === "complete") {
        if (parsed.report && typeof parsed.report === "object") {
          finalReport = parsed.report as ScanReport;
        } else {
          finalReport = parsed as unknown as ScanReport;
        }
      } else if (eventName === "error") {
        throw new ScanStreamServerError(String(parsed.detail || parsed.error || "Scan failed"));
      }
    } catch (err) {
      if (err instanceof ScanStreamServerError) {
        throw err;
      }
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

  if (!finalReport) {
    throw new Error("Scan finished without returning a report.");
  }
  return finalReport;
}
