import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Loader2,
  Pause,
  Play,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import { useDataCache } from "../../lib/dataCache";
import type { TerminalRunResult } from "../../lib/types";

const QUICK_COMMANDS = ["doctor", "skills", "pins", "bench --real", "scan ."];

interface CliEntry {
  id: number;
  command: string;
  result?: TerminalRunResult;
  error?: string;
  running?: boolean;
}

export function TerminalPanel() {
  const { t } = useApp();
  const { logs, logsPaused, setLogsPaused, clearLogs, terminalOpen, setTerminalOpen } =
    useDataCache();

  const [tab, setTab] = useState<"logs" | "cli">("logs");
  const [cmdInput, setCmdInput] = useState("");
  const [history, setHistory] = useState<CliEntry[]>([]);
  const [copied, setCopied] = useState(false);
  const [running, setRunning] = useState(false);
  const logEndRef = useRef<HTMLDivElement | null>(null);
  const cliEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (terminalOpen && tab === "logs" && !logsPaused) {
      logEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [logs, terminalOpen, tab, logsPaused]);

  useEffect(() => {
    if (terminalOpen && tab === "cli") {
      cliEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [history, terminalOpen, tab]);

  if (!terminalOpen) return null;

  const runCommand = async (raw: string) => {
    const command = raw.trim();
    if (!command || running) return;
    setTab("cli");
    setCmdInput("");
    const id = Date.now();
    setHistory((prev) => [...prev, { id, command, running: true }]);
    setRunning(true);
    try {
      const result = await api.runTerminalCommand(command);
      setHistory((prev) =>
        prev.map((item) => (item.id === id ? { ...item, running: false, result } : item)),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setHistory((prev) =>
        prev.map((item) => (item.id === id ? { ...item, running: false, error: msg } : item)),
      );
    } finally {
      setRunning(false);
    }
  };

  const copyLogs = async () => {
    const text = logs
      .map((l) => `[${l.ts}] ${l.level} ${l.logger}: ${l.message}`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const levelColor = (level: string) => {
    const u = level.toUpperCase();
    if (u === "ERROR" || u === "CRITICAL") return "var(--system-red)";
    if (u === "WARNING" || u === "WARN") return "var(--system-orange)";
    return "var(--system-green)";
  };

  return (
    <section
      className="glass-modal fixed left-2 right-2 min-[900px]:left-[252px] min-[900px]:right-4 bottom-2.5 z-30 flex flex-col overflow-hidden modal-enter"
      style={{ height: 276 }}
      aria-label={t("nav.terminal")}
      data-testid="terminal-panel"
    >
      {/* Header Bar */}
      <div
        className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{ borderBottom: "1px solid var(--hairline)" }}
      >
        <div className="flex items-center gap-2.5">
          <Terminal className="w-4 h-4" style={{ color: "var(--system-blue)" }} />
          <div className="tabs-track" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "logs"}
              onClick={() => setTab("logs")}
              className={`seg-btn !py-1 !px-2.5 !text-xs ${tab === "logs" ? "is-active" : ""}`}
            >
              {t("terminal.logs")} ({logs.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "cli"}
              onClick={() => setTab("cli")}
              className={`seg-btn !py-1 !px-2.5 !text-xs ${tab === "cli" ? "is-active" : ""}`}
            >
              {t("terminal.cli")}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {tab === "logs" ? (
            <>
              <button
                type="button"
                onClick={() => setLogsPaused((v) => !v)}
                className="btn-secondary !h-7 !px-2 !text-xs"
              >
                {logsPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                <span className="hidden sm:inline">
                  {logsPaused ? t("terminal.resume") : t("terminal.pause")}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void copyLogs()}
                className="btn-secondary !h-7 !px-2 !text-xs"
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={clearLogs}
                className="btn-secondary !h-7 !px-2 !text-xs"
                aria-label={t("terminal.clear")}
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setHistory([])}
              className="btn-secondary !h-7 !px-2 !text-xs"
              aria-label={t("terminal.clear")}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setTerminalOpen(false)}
            className="btn-secondary !h-7 !w-7 !p-0"
            aria-label={t("common.close")}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      {tab === "logs" ? (
        <div
          className="flex-1 overflow-y-auto px-3.5 py-2 mono-num text-[11.5px] space-y-1"
          style={{ background: "var(--code-bg)" }}
        >
          {logs.length === 0 ? (
            <div style={{ color: "var(--ink-muted)" }}>Waiting for backend logs...</div>
          ) : (
            logs.map((entry, idx) => (
              <div key={`${entry.id}-${idx}`} className="flex items-start gap-2 leading-snug">
                <span className="shrink-0" style={{ color: "var(--ink-quiet)" }}>
                  {entry.ts ? entry.ts.slice(11, 19) : ""}
                </span>
                <span
                  className="shrink-0 uppercase w-[52px]"
                  style={{ color: levelColor(entry.level), fontWeight: 600 }}
                >
                  {entry.level}
                </span>
                <span className="break-all" style={{ color: "var(--ink-primary)" }}>
                  {entry.message}
                </span>
              </div>
            ))
          )}
          <div ref={logEndRef} />
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0" style={{ background: "var(--code-bg)" }}>
          {/* Quick Command Chips */}
          <div
            className="px-3.5 py-1.5 flex flex-wrap items-center gap-1.5 shrink-0"
            style={{ borderBottom: "1px solid var(--hairline)" }}
          >
            {QUICK_COMMANDS.map((cmd) => (
              <button
                key={cmd}
                type="button"
                disabled={running}
                onClick={() => void runCommand(cmd)}
                className="btn-secondary !h-6 !px-2 !text-[11px] mono-num"
              >
                $ {cmd}
              </button>
            ))}
          </div>

          {/* Output History */}
          <div className="flex-1 overflow-y-auto px-3.5 py-2 mono-num text-[11.5px] space-y-2.5">
            {history.map((item) => (
              <div key={item.id} className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span style={{ color: "var(--system-blue)", fontWeight: 600 }}>
                    $ toollens {item.command}
                  </span>
                  {item.running ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: "var(--ink-muted)" }} />
                  ) : item.result ? (
                    <span
                      className="text-[10.5px]"
                      style={{ color: item.result.ok ? "var(--system-green)" : "var(--system-red)" }}
                    >
                      exit {item.result.exit_code} · {Math.round(item.result.duration_ms)}ms
                    </span>
                  ) : null}
                </div>
                {item.error && (
                  <pre className="m-0 whitespace-pre-wrap break-words" style={{ color: "var(--system-red)" }}>
                    {item.error}
                  </pre>
                )}
                {item.result?.stdout && (
                  <pre className="m-0 whitespace-pre-wrap break-words" style={{ color: "var(--ink-primary)" }}>
                    {item.result.stdout}
                  </pre>
                )}
                {item.result?.stderr && (
                  <pre className="m-0 whitespace-pre-wrap break-words" style={{ color: "var(--system-orange)" }}>
                    {item.result.stderr}
                  </pre>
                )}
              </div>
            ))}
            <div ref={cliEndRef} />
          </div>

          {/* Interactive Prompt */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runCommand(cmdInput);
            }}
            className="px-3 py-2 flex items-center gap-2 shrink-0"
            style={{ borderTop: "1px solid var(--hairline)" }}
          >
            <span className="mono-num text-xs shrink-0" style={{ color: "var(--system-blue)", fontWeight: 600 }}>
              toollens&gt;
            </span>
            <input
              type="text"
              value={cmdInput}
              onChange={(e) => setCmdInput(e.target.value)}
              placeholder={t("terminal.placeholder")}
              className="glass-input !h-8 mono-num !text-xs flex-1"
            />
            <button
              type="submit"
              disabled={running || !cmdInput.trim()}
              className="btn-primary !h-8 !px-3 !text-xs shrink-0"
            >
              {t("terminal.run")}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
