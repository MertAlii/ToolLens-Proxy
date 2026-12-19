import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Copy, Loader2, Pause, Play, Search, Trash2 } from "lucide-react";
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

type LogFilter = "all" | "blocked" | "allowed" | "errors" | "cli";

export function TerminalPanel() {
  const { t, resolvedLang } = useApp();
  const tr = resolvedLang === "tr";
  const { logs, logsPaused, setLogsPaused, clearLogs, guardEvents, terminalOpen, setTerminalOpen } =
    useDataCache();

  const [filter, setFilter] = useState<LogFilter>("all");
  const [query, setQuery] = useState("");
  const [height, setHeight] = useState(250);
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
  }, [logs, history, guardEvents, terminalOpen, filter, logsPaused]);

  const startResize = (e: React.PointerEvent) => {
    dragRef.current = { startY: e.clientY, startH: height };
    const onMove = (ev: PointerEvent) => {
      if (!dragRef.current) return;
      setHeight(Math.max(170, Math.min(480, dragRef.current.startH + dragRef.current.startY - ev.clientY)));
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
    setFilter("cli");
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

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: Array<{ key: string; ts: string; tag: string; tone: "neutral" | "safe" | "critical" | "caution"; text: string }> = [];

    if (filter === "all" || filter === "blocked" || filter === "allowed") {
      for (const ev of guardEvents) {
        const isBlock = ev.action === "block" || ev.action === "blocked";
        if (filter === "blocked" && !isBlock) continue;
        if (filter === "allowed" && isBlock) continue;
        const text = `${ev.server_name} · ${ev.method}${ev.reason ? ` — ${ev.reason}` : ""}`;
        if (q && !text.toLowerCase().includes(q) && !ev.action.toLowerCase().includes(q)) continue;
        out.push({
          key: `ev-${ev.event_id}`,
          ts: ev.timestamp?.slice(11, 19) || "",
          tag: isBlock ? "BLOCK" : "ALLOW",
          tone: isBlock ? "critical" : "safe",
          text,
        });
      }
    }

    if (filter === "all" || filter === "errors") {
      for (let i = 0; i < logs.length; i += 1) {
        const l = logs[i];
        const lvl = (l.level || "INFO").toUpperCase();
        const isErr = lvl === "ERROR" || lvl === "WARNING" || lvl === "CRITICAL";
        if (filter === "errors" && !isErr) continue;
        const text = `${l.logger ? `${l.logger}: ` : ""}${l.message}`;
        if (q && !text.toLowerCase().includes(q)) continue;
        out.push({
          key: `lg-${l.id}-${i}`,
          ts: l.ts ? l.ts.slice(11, 19) : "",
          tag: lvl.slice(0, 5),
          tone: lvl === "ERROR" || lvl === "CRITICAL" ? "critical" : lvl === "WARNING" ? "caution" : "neutral",
          text,
        });
      }
    }
    return out;
  }, [guardEvents, logs, filter, query]);

  const copyContent = async () => {
    const text = rows.map((r) => `[${r.ts}] ${r.tag} ${r.text}`).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch { /* ignore */ }
  };

  if (!terminalOpen) return null;

  const filterPills: Array<{ id: LogFilter; label: string }> = [
    { id: "all", label: tr ? "Tümü" : "All" },
    { id: "blocked", label: tr ? "Engellenen" : "Blocked" },
    { id: "allowed", label: tr ? "İzin Verilen" : "Allowed" },
    { id: "errors", label: tr ? "Hatalar" : "Errors" },
    { id: "cli", label: "CLI" },
  ];

  return (
    <section
      className="shrink-0 w-full flex flex-col overflow-hidden rounded-none border-t border-x-0 border-b-0 border-[var(--border)]"
      style={{ height, background: "var(--surface)" }}
      aria-label={t("nav.terminal")}
      data-testid="terminal-panel"
    >
      <div onPointerDown={startResize} className="h-1.5 w-full cursor-row-resize shrink-0" title="Resize" />
      <div className="px-3.5 pb-2 pt-1 flex flex-wrap items-center justify-between gap-2 shrink-0 border-b border-[var(--border)]">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[12px] font-medium mr-1" style={{ color: "var(--ink-strong)" }}>
            {tr ? "Konsol Kayıtları" : "Console logs"}
          </span>
          {filterPills.map((fp) => (
            <button
              key={fp.id}
              type="button"
              onClick={() => setFilter(fp.id)}
              className="h-6 px-2.5 border cursor-pointer text-[11px] font-medium"
              style={{
                borderRadius: "var(--r-full)",
                background: filter === fp.id ? "var(--accent)" : "var(--subtle-soft)",
                borderColor: filter === fp.id ? "var(--accent)" : "var(--border)",
                color: filter === fp.id ? "var(--accent-fg)" : "var(--muted)",
              }}
            >
              {fp.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          {filter !== "cli" && (
            <label className="relative flex items-center">
              <Search className="w-3 h-3 absolute left-2 pointer-events-none" style={{ color: "var(--ash)" }} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tr ? "Ara..." : "Filter..."}
                className="h-6 w-32 pl-6 pr-2 border border-[var(--border)] bg-[var(--input-bg)] text-[11px] focus:outline-none"
                style={{ borderRadius: "var(--r-full)", color: "var(--ink-strong)" }}
              />
            </label>
          )}
          <button type="button" onClick={() => setLogsPaused((v) => !v)} className="btn-ghost !h-6 !px-2 text-[11px]">
            {logsPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            <span>{logsPaused ? t("terminal.resume") : t("terminal.pause")}</span>
          </button>
          <button type="button" onClick={() => void copyContent()} className="btn-ghost !h-6 !px-2 text-[11px]">
            {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
          </button>
          <button type="button" onClick={() => { clearLogs(); setHistory([]); }} className="btn-ghost !h-6 !px-2 text-[11px]" aria-label={t("terminal.clear")}>
            <Trash2 className="w-3 h-3" />
          </button>
          <button type="button" onClick={() => setTerminalOpen(false)} className="btn-ghost !h-6 !w-6 !p-0" aria-label={t("common.close")}>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div
        className="flex-1 overflow-y-auto mac-scroll px-3.5 py-2 space-y-1"
        style={{ background: "var(--code-bg)", fontFamily: "var(--font-mono)", fontSize: "11.5px", color: "var(--fg)" }}
      >
        {filter === "cli" ? (
          history.length === 0 ? (
            <div style={{ color: "var(--muted)" }}>
              {tr ? "Örnek: status, clients, scan --help, bench" : "Try: status, clients, scan --help, bench"}
            </div>
          ) : (
            history.map((item) => (
              <div key={item.id} className="pt-1 space-y-0.5">
                <div className="flex items-center gap-2 font-medium" style={{ color: "var(--ink-strong)" }}>
                  <span>$ toollens {item.command}</span>
                  {item.running && <Loader2 className="w-3 h-3 animate-spin" />}
                </div>
                {item.error && <pre className="m-0 whitespace-pre-wrap" style={{ color: "var(--critical)" }}>{item.error}</pre>}
                {item.result?.stdout && <pre className="m-0 whitespace-pre-wrap">{item.result.stdout}</pre>}
                {item.result?.stderr && <pre className="m-0 whitespace-pre-wrap" style={{ color: "var(--caution)" }}>{item.result.stderr}</pre>}
              </div>
            ))
          )
        ) : rows.length === 0 ? (
          <div style={{ color: "var(--muted)" }}>{tr ? "Eşleşen kayıt yok." : "No matching console entries."}</div>
        ) : (
          rows.map((r) => (
            <div key={r.key} className="flex items-start gap-2.5 leading-snug py-0.5 border-b border-[var(--border)] last:border-b-0">
              <span className="tabular-num shrink-0" style={{ color: "var(--ash)" }}>{r.ts}</span>
              <span
                className="shrink-0 px-1.5 text-[10px] font-medium"
                style={{
                  borderRadius: "var(--r-xs)",
                  background: r.tone === "critical" ? "var(--critical-bg)" : r.tone === "safe" ? "var(--safe-bg)" : r.tone === "caution" ? "var(--caution-bg)" : "var(--subtle)",
                  color: r.tone === "critical" ? "var(--critical)" : r.tone === "safe" ? "var(--safe)" : r.tone === "caution" ? "var(--caution)" : "var(--muted)",
                }}
              >
                {r.tag}
              </span>
              <span className="break-all min-w-0">{r.text}</span>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); void runCommand(cmdInput); }}
        className="px-3.5 h-9 flex items-center gap-2 shrink-0 border-t border-[var(--border)]"
        style={{ background: "var(--surface)" }}
      >
        <span style={{ fontFamily: "var(--font-mono)", fontSize: "12px", color: "var(--muted)" }}>$</span>
        <input
          type="text"
          value={cmdInput}
          onChange={(e) => setCmdInput(e.target.value)}
          placeholder={t("terminal.placeholder")}
          className="flex-1 min-w-0 border-0 bg-transparent focus:outline-none"
          style={{ fontFamily: "var(--font-mono)", fontSize: "12px", color: "var(--ink-strong)" }}
        />
        <button type="submit" disabled={running || !cmdInput.trim()} className="btn-primary !h-6 !px-3 text-[11px]">
          {t("terminal.run")}
        </button>
      </form>
    </section>
  );
}
