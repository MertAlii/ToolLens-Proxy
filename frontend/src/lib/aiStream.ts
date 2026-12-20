import type { AiChatReference, AiStreamEvent } from "./types";
import { authHeaders } from "./api";

export async function streamAiChat(
  payload: {
    prompt: string;
    provider?: string;
    model?: string;
    effort?: "low" | "medium" | "high";
    speed_mode?: "fast" | "deep";
    page_context?: string;
    target?: string;
    lang?: string;
    project_id?: string;
    session_id?: string;
    references?: AiChatReference[];
  },
  onEvent: (event: AiStreamEvent) => void,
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
    for (const th of data.thoughts ?? []) onEvent({ type: "thought", text: String(th) });
    for (const rec of data.tool_records ?? []) {
      onEvent({
        type: "tool_result",
        tool_name: rec.tool_name,
        status: rec.status,
        summary: rec.summary,
        output: rec.output,
      });
    }
    if (data.reply) onEvent({ type: "text", text: String(data.reply) });
    if (data.pending_approval) onEvent({ type: "approval_required", ...data.pending_approval });
    onEvent({ type: "done", session_id: data.session_id });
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
          const evType = (parsed.type || currentEvent) as AiStreamEvent["type"];
          onEvent({
            ...parsed,
            type:
              evType === "status" ||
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
