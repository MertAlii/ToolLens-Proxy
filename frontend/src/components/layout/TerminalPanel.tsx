import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Badge,
  Button,
  Divider,
  EmptyState,
  IconButton,
  SegmentedControl,
  SegmentedControlItem,
  Text,
  TextInput,
} from "@astryxdesign/core";
import {
  Check,
  ChevronDown,
  Copy,
  Loader2,
  Pause,
  Play,
  Search,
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

type LogFilter = "all" | "blocked" | "allowed" | "errors" | "cli";

export function TerminalPanel() {
  const { t, resolvedLang } = useApp();
  const tr = resolvedLang === "tr";
  const {
    logs,
    logsPaused,
    setLogsPaused,
    clearLogs,
    guardEvents,
    terminalOpen,
    setTerminalOpen,
  } = useDataCache();

  const [filter, setFilter] = useState<LogFilter>("all");
  const [query, setQuery] = useState("");
  const [height, setHeight] = useState(256);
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
      setHeight(
        Math.max(170, Math.min(500, dragRef.current.startH + dragRef.current.startY - ev.clientY)),
      );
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
      setHistory((prev) =>
        prev.map((it) => (it.id === id ? { ...it, running: false, result } : it)),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setHistory((prev) =>
        prev.map((it) => (it.id === id ? { ...it, running: false, error: msg } : it)),
      );
    } finally {
      setRunning(false);
    }
  };

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: Array<{
      key: string;
      ts: string;
      tag: string;
      tone: "neutral" | "safe" | "critical" | "caution";
      text: string;
    }> = [];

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
          tone:
            lvl === "ERROR" || lvl === "CRITICAL"
              ? "critical"
              : lvl === "WARNING"
                ? "caution"
                : "neutral",
          text,
        });
      }
    }
    return out;
  }, [guardEvents, logs, filter, query]);

  const copyContent = async () => {
    const text =
      filter === "cli"
        ? history
            .map(
              (h) =>
                `$ toollens ${h.command}\n${h.result?.stdout ?? ""}${h.result?.stderr ?? ""}${h.error ?? ""}`,
            )
            .join("\n")
        : rows.map((r) => `[${r.ts}] ${r.tag} ${r.text}`).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  if (!terminalOpen) return null;

  const badgeVariant = (tone: "neutral" | "safe" | "critical" | "caution") =>
    tone === "critical"
      ? "error"
      : tone === "safe"
        ? "success"
        : tone === "caution"
          ? "warning"
          : "neutral";

  return (
    <section
      className="shrink-0 w-full flex flex-col overflow-hidden border-t border-[var(--border)] min-w-0"
      style={{ height, background: "var(--color-background-surface)" }}
      aria-label={t("nav.terminal")}
      data-testid="terminal-panel"
    >
      <div
        onPointerDown={startResize}
        className="h-2 w-full cursor-row-resize shrink-0 flex items-center justify-center group"
        title={tr ? "Yüksekliği ayarla" : "Resize console"}
      >
        <span
          className="w-8 h-[3px] rounded-full opacity-40 group-hover:opacity-90 transition-opacity duration-150"
          style={{ background: "var(--color-border-emphasized)" }}
          aria-hidden="true"
        />
      </div>

      <div className="px-3 sm:px-4 pb-2 pt-0.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <div className="inline-flex items-center gap-1.5 shrink-0">
            <Terminal className="w-3.5 h-3.5" style={{ color: "var(--color-text-secondary)" }} />
            <Text size="xsm" weight="semibold" color="primary">
              {tr ? "Konsol" : "Console"}
            </Text>
            <Badge
              variant="neutral"
              label={String(filter === "cli" ? history.length : rows.length)}
            />
          </div>

          <div className="max-w-full overflow-x-auto mac-scroll">
            <SegmentedControl
              value={filter}
              onChange={(next) => setFilter(next as LogFilter)}
              label={tr ? "Konsol filtresi" : "Console filter"}
              size="sm"
            >
              <SegmentedControlItem value="all" label={tr ? "Tümü" : "All"} />
              <SegmentedControlItem value="blocked" label={tr ? "Engel" : "Blocked"} />
              <SegmentedControlItem value="allowed" label={tr ? "İzin" : "Allowed"} />
              <SegmentedControlItem value="errors" label={tr ? "Hata" : "Errors"} />
              <SegmentedControlItem value="cli" label="CLI" />
            </SegmentedControl>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {filter !== "cli" && (
            <div className="w-32 sm:w-40">
              <TextInput
                label={tr ? "Kayıt ara" : "Filter logs"}
                isLabelHidden
                size="sm"
                value={query}
                onChange={(val) => setQuery(val)}
                placeholder={tr ? "Ara..." : "Filter..."}
                startIcon={<Search size={13} />}
                hasClear
              />
            </div>
          )}
          <IconButton
            variant="ghost"
            size="sm"
            icon={logsPaused ? <Play size={14} /> : <Pause size={14} />}
            label={logsPaused ? t("terminal.resume") : t("terminal.pause")}
            tooltip={logsPaused ? t("terminal.resume") : t("terminal.pause")}
            onClick={() => setLogsPaused((v) => !v)}
          />
          <IconButton
            variant="ghost"
            size="sm"
            icon={copied ? <Check size={14} style={{ color: "var(--safe)" }} /> : <Copy size={14} />}
            label={tr ? "Kopyala" : "Copy"}
            tooltip={tr ? "Kopyala" : "Copy"}
            onClick={() => void copyContent()}
          />
          <IconButton
            variant="ghost"
            size="sm"
            icon={<Trash2 size={14} />}
            label={t("terminal.clear")}
            tooltip={t("terminal.clear")}
            onClick={() => {
              clearLogs();
              setHistory([]);
            }}
          />
          <IconButton
            variant="ghost"
            size="sm"
            icon={<ChevronDown size={15} />}
            label={t("common.close")}
            tooltip={t("common.close")}
            onClick={() => setTerminalOpen(false)}
          />
        </div>
      </div>

      <Divider />

      <div
        className="flex-1 overflow-y-auto mac-scroll px-3.5 py-2.5 space-y-1 min-h-0"
        style={{
          background: "var(--code-bg)",
          fontFamily: "var(--font-family-code)",
          fontSize: "11.5px",
          color: "var(--color-text-primary)",
        }}
      >
        {filter === "cli" ? (
          history.length === 0 ? (
            <EmptyState
              isCompact
              title={tr ? "CLI hazır" : "CLI ready"}
              description={
                tr
                  ? "Örnek: status, clients, scan --help, bench"
                  : "Try: status, clients, scan --help, bench"
              }
            />
          ) : (
            history.map((item) => (
              <div
                key={item.id}
                className="py-1.5 space-y-1 border-b border-[var(--border)] last:border-b-0"
              >
                <div className="flex items-center gap-2 font-medium" style={{ color: "var(--color-text-primary)" }}>
                  <span style={{ color: "var(--accent)" }}>$</span>
                  <span>toollens {item.command}</span>
                  {item.running && <Loader2 className="w-3 h-3 animate-spin" />}
                </div>
                {item.error && (
                  <pre className="m-0 whitespace-pre-wrap break-words" style={{ color: "var(--critical)" }}>
                    {item.error}
                  </pre>
                )}
                {item.result?.stdout && (
                  <pre className="m-0 whitespace-pre-wrap break-words">{item.result.stdout}</pre>
                )}
                {item.result?.stderr && (
                  <pre className="m-0 whitespace-pre-wrap break-words" style={{ color: "var(--caution)" }}>
                    {item.result.stderr}
                  </pre>
                )}
              </div>
            ))
          )
        ) : rows.length === 0 ? (
          <EmptyState
            isCompact
            title={tr ? "Kayıt yok" : "No console entries"}
            description={
              tr
                ? "Eşleşen koruma olayı veya sistem kaydı bulunamadı."
                : "No matching guard events or system logs found."
            }
          />
        ) : (
          rows.map((r) => (
            <div
              key={r.key}
              className="flex items-start gap-2.5 leading-relaxed py-1 border-b border-[var(--border)] last:border-b-0 min-w-0"
            >
              <span className="tabular-num shrink-0 pt-0.5" style={{ color: "var(--color-text-disabled)" }}>
                {r.ts}
              </span>
              <span className="shrink-0">
                <Badge variant={badgeVariant(r.tone)} label={r.tag} />
              </span>
              <span className="break-words min-w-0 pt-0.5">{r.text}</span>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      <Divider />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runCommand(cmdInput);
        }}
        className="px-3.5 h-10 flex items-center gap-2 shrink-0 min-w-0"
        style={{ background: "var(--color-background-card)" }}
      >
        <span
          className="shrink-0 font-semibold"
          style={{ fontFamily: "var(--font-family-code)", fontSize: "12px", color: "var(--accent)" }}
        >
          $
        </span>
        <input
          type="text"
          value={cmdInput}
          onChange={(e) => setCmdInput(e.target.value)}
          placeholder={t("terminal.placeholder")}
          className="flex-1 min-w-0 border-0 bg-transparent focus:outline-none"
          style={{
            fontFamily: "var(--font-family-code)",
            fontSize: "12px",
            color: "var(--color-text-primary)",
          }}
        />
        <Button
          type="submit"
          variant="primary"
          size="sm"
          isLoading={running}
          isDisabled={running || !cmdInput.trim()}
          label={t("terminal.run")}
        />
      </form>
    </section>
  );
}
