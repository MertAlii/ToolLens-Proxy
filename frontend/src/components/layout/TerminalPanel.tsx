import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  Pause,
  Play,
  Terminal,
  Trash2,
} from "lucide-react";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { TerminalRunResult } from "../../lib/types";

interface CliEntry {
  id: number;
  command: string;
  result?: TerminalRunResult;
  error?: string;
  running?: boolean;
}

export function TerminalPanel() {
  const { t } = useApp();
  const { logs, logsPaused, setLogsPaused, clearLogs, guardEvents, terminalOpen, setTerminalOpen } =
    useDataCache();

  const [tab, setTab] = useState<"output" | "proxy">("output");
  const [height, setHeight] = useState(240);
  const [cmdInput, setCmdInput] = useState("");
  const [history, setHistory] = useState<CliEntry[]>([]);
  const [copied, setCopied] = useState(false);
  const [running, setRunning] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startY: number; startH: number } | null>(null);

  useEffect(() => {
    if (terminalOpen && !logsPaused) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [logs, history, guardEvents, terminalOpen, tab, logsPaused]);

  const startResize = (e: React.PointerEvent) => {
    dragRef.current = { startY: e.clientY, startH: height };
    const onMove = (ev: PointerEvent) => {
      if (!dragRef.current) return;
      const delta = dragRef.current.startY - ev.clientY;
      setHeight(Math.max(160, Math.min(480, dragRef.current.startH + delta)));
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const runCommand = async (raw: string) => {
    const command = raw.trim();
    if (!command || running) return;
    setTab("output");
    setCmdInput("");
    const id = Date.now();
    setHistory((prev) => [...prev, { id, command, running: true }]);
    setRunning(true);
    try {
      const result = await api.runTerminalCommand(command);
      setHistory((prev) => prev.map((it) => (it.id === id ? { ...it, running: false, result } : it)));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setHistory((prev) => prev.map((it) => (it.id === id ? { ...it, running: false, error: msg } : it)));
    } finally {
      setRunning(false);
    }
  };

  const copyContent = async () => {
    const text =
      tab === "proxy"
        ? guardEvents.map((e) => `${e.timestamp} ${e.action} ${e.server_name} ${e.method} ${e.reason || ""}`).join("\n")
        : logs.map((l) => `[${l.ts}] ${l.level} ${l.logger}: ${l.message}`).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const latestEvent = guardEvents[0];
  const latestLog = logs[logs.length - 1];
  const previewLine = latestEvent
    ? `proxy: ${latestEvent.method} ${latestEvent.server_name} (${latestEvent.action})`
    : latestLog
      ? latestLog.message
      : "toollens terminal ready";

  if (!terminalOpen) {
    return (
      <button
        type="button"
        onClick={() => setTerminalOpen(true)}
        className="sticky bottom-0 z-20 shrink-0 w-full h-7 px-4 flex items-center justify-between gap-3 border-0 border-t cursor-pointer text-left"
        style={{
          background: "var(--code-bg)",
          borderColor: "var(--border)",
          color: "var(--muted)",
          fontFamily: "var(--font-mono)",
          fontSize: "var(--text-meta)",
        }}
        aria-label={t("nav.terminal")}
        data-testid="terminal-strip"
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          <Terminal className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{previewLine}</span>
        </span>
        <ChevronUp className="w-3.5 h-3.5 shrink-0" />
      </button>
    );
  }

  return (
    <section
      className="sticky bottom-0 z-20 shrink-0 w-full flex flex-col border-t"
      style={{ height, background: "var(--code-bg)", borderColor: "var(--border)" }}
      aria-label={t("nav.terminal")}
      data-testid="terminal-panel"
    >
      <div
        onPointerDown={startResize}
        className="h-1.5 w-full cursor-row-resize shrink-0"
        title="Resize"
      />
      <div
        className="px-4 h-9 flex items-center justify-between gap-2 shrink-0"
        style={{ borderBottom: "1px solid var(--border)", background: "var(--surface)" }}
      >
        <div className="tabs-underline h-full">
          <button
            type="button"
            onClick={() => setTab("output")}
            className={`tab-underline-btn ${tab === "output" ? "is-active" : ""}`}
          >
            {t("terminal.logs")} ({logs.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("proxy")}
            className={`tab-underline-btn ${tab === "proxy" ? "is-active" : ""}`}
          >
            {t("terminal.cli")} ({guardEvents.length})
          </button>
        </div>

        <div className="flex items-center gap-1">
          {tab === "output" && (
            <button
              type="button"
              onClick={() => setLogsPaused((v) => !v)}
              className="btn-ghost !h-7 !px-2"
              style={{ fontSize: "var(--text-meta)" }}
            >
              {logsPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              <span>{logsPaused ? t("terminal.resume") : t("terminal.pause")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void copyContent()}
            className="btn-ghost !h-7 !px-2"
            style={{ fontSize: "var(--text-meta)" }}
          >
            {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? t("terminal.copied") : t("terminal.copy")}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              clearLogs();
              setHistory([]);
            }}
            className="btn-ghost !h-7 !px-2"
            style={{ fontSize: "var(--text-meta)" }}
            aria-label={t("terminal.clear")}
          >
            <Trash2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setTerminalOpen(false)}
            className="btn-ghost !h-7 !w-7 !p-0"
            aria-label={t("common.close")}
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div
        className="flex-1 overflow-y-auto px-4 py-2 space-y-1"
        style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)", color: "var(--fg)" }}
      >
        {tab === "proxy" ? (
          guardEvents.length === 0 ? (
            <div style={{ color: "var(--muted)" }}>{t("guard.eventsWaiting")}</div>
          ) : (
            guardEvents.map((ev) => (
              <div key={ev.event_id} className="flex items-start gap-2.5 leading-snug">
                <span style={{ color: "var(--muted)" }}>{ev.timestamp?.slice(11, 19) || ""}</span>
                <span
                  style={{
                    color: ev.action === "block" || ev.action === "blocked" ? "var(--critical)" : "var(--safe)",
                    fontWeight: 500,
                  }}
                >
                  {ev.action}
                </span>
                <span>{ev.server_name}</span>
                <span style={{ color: "var(--muted)" }}>{ev.method}</span>
                {ev.reason && <span style={{ color: "var(--muted)" }}>{ev.reason}</span>}
              </div>
            ))
          )
        ) : (
          <>
            {logs.map((entry, idx) => (
              <div key={`${entry.id}-${idx}`} className="flex items-start gap-2 leading-snug">
                <span style={{ color: "var(--muted)" }}>{entry.ts ? entry.ts.slice(11, 19) : ""}</span>
                <span className="break-all">{entry.message}</span>
              </div>
            ))}
            {history.map((item) => (
              <div key={item.id} className="pt-1 space-y-0.5">
                <div className="flex items-center gap-2" style={{ color: "var(--accent)" }}>
                  <span>$ toollens {item.command}</span>
                  {item.running && <Loader2 className="w-3 h-3 animate-spin" />}
                </div>
                {item.error && <pre className="m-0 whitespace-pre-wrap" style={{ color: "var(--critical)" }}>{item.error}</pre>}
                {item.result?.stdout && <pre className="m-0 whitespace-pre-wrap">{item.result.stdout}</pre>}
                {item.result?.stderr && <pre className="m-0 whitespace-pre-wrap" style={{ color: "var(--caution)" }}>{item.result.stderr}</pre>}
              </div>
            ))}
          </>
        )}
        <div ref={endRef} />
      </div>

      {tab === "output" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runCommand(cmdInput);
          }}
          className="px-4 h-9 flex items-center gap-2 shrink-0 border-t"
          style={{ borderColor: "var(--border)", background: "var(--surface)" }}
        >
          <span style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)", color: "var(--accent)" }}>
            $
          </span>
          <input
            type="text"
            value={cmdInput}
            onChange={(e) => setCmdInput(e.target.value)}
            placeholder={t("terminal.placeholder")}
            className="flex-1 min-w-0 border-0 bg-transparent focus:outline-none"
            style={{ fontFamily: "var(--font-mono)", fontSize: "var(--text-meta)", color: "var(--fg)" }}
          />
          <button type="submit" disabled={running || !cmdInput.trim()} className="btn-secondary !h-6 !px-2.5">
            {t("terminal.run")}
          </button>
        </form>
      )}
    </section>
  );
}
