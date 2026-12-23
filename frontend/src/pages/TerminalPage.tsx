import React, { useEffect, useMemo, useRef, useState } from "react";
import { Badge, Button, Divider, EmptyState, IconButton, Text, TextInput } from "@astryxdesign/core";
import { Check, Copy, CornerDownLeft, FolderOpen, Loader2, Pause, Play, Search, Trash2 } from "lucide-react";
import { api } from "../lib/api";
import { useApp } from "../lib/theme";
import { useDataCache } from "../lib/dataCache";
import { pickLocalPath } from "../lib/windowBridge";
import { PageHeader } from "../components/ui/PageHeader";
import { MacSegmented } from "../components/ui/MacSegmented";
import { DotMatrixLogo } from "../components/terminal/DotMatrixLogo";
import type { TerminalRunResult } from "../lib/types";
import type { TerminalCommandMeta, TerminalMetaResponse } from "../lib/typesExtra";

type TerminalMode = "cli" | "logs";
type LogFilter = "all" | "allowed" | "blocked" | "errors";
interface CliEntry { id: number; command: string; result?: TerminalRunResult; error?: string; running?: boolean; }

const HERO_CHIPS = ["doctor", "scan .", "skills", "pins list", "mcp status", "honeypot", "bench --skills", "--version"];
const makeCmd = (
  cmd: string,
  category: string,
  desc_tr: string,
  desc_en: string,
  runnable_immediately = true,
): TerminalCommandMeta => ({ cmd, label_tr: cmd, label_en: cmd, category, desc_tr, desc_en, runnable_immediately });

const FALLBACK_COMMANDS: TerminalCommandMeta[] = [
  makeCmd("doctor", "system", "Ortam ve bağımlılık sağlığını denetle", "Check runtime and dependency health"),
  makeCmd("scan .", "scan", "Aktif klasörü tara", "Scan the active working directory"),
  makeCmd("scan --json .", "scan", "Aktif klasörü JSON çıktı ile tara", "Scan active folder with JSON output"),
  makeCmd("skills", "scan", "Yerel skill, hook ve eklentileri denetle", "Audit local skills, hooks, and plugins"),
  makeCmd("pins list", "guard", "Sabitlenmiş araç sözleşmelerini listele", "List pinned MCP tool contracts"),
  makeCmd("wrap", "guard", "İstemci MCP sunucularını korumaya al", "Wrap client MCP servers with guard proxy", false),
  makeCmd("unwrap", "guard", "İstemci yapılandırmasını geri yükle", "Restore original client MCP config", false),
  makeCmd("mcp status", "guard", "ToolLens MCP sunucu durumunu göster", "Show ToolLens MCP server status"),
  makeCmd("honeypot", "security", "Docker Honeypot sandbox durumunu çalıştır", "Run Docker Honeypot sandbox check"),
  makeCmd("bench --skills", "bench", "Skill tespit doğruluğunu ölç", "Run skill detection benchmark"),
  makeCmd("bench --latency", "bench", "Gecikme ve throughput ölçümü", "Measure scan latency and throughput"),
  makeCmd("update", "system", "Yeni sürüm kontrolü yap", "Check for ToolLens updates"),
  makeCmd('ai "..."', "ai", "ToolLens Copilot'a tekil soru gönder", "Ask ToolLens Copilot from CLI", false),
  makeCmd("--help", "system", "Tüm CLI komut yardımını göster", "Show full CLI usage help"),
  makeCmd("--version", "system", "Kurulu sürüm bilgisini yazdır", "Print installed version info"),
];

const shortenPath = (raw: string) => {
  if (!raw) return "~";
  const parts = raw.replace(/\\/g, "/").split("/").filter(Boolean);
  return parts.length <= 3 ? raw : `…/${parts.slice(-2).join("/")}`;
};

const stripToollensPrefix = (raw: string) =>
  raw.trim().replace(/^toollens(?:\.exe)?(?:\s+|$)/i, "").trim();

const MONO: React.CSSProperties = { fontFamily: "var(--font-family-code)" };
const CHIP_STYLE: React.CSSProperties = {
  ...MONO,
  fontSize: "12px",
  border: "1px solid var(--border)",
  background: "var(--color-background-card)",
  color: "var(--color-text-secondary)",
  transition: "border-color var(--dur-press) var(--ease-out), color var(--dur-press) var(--ease-out), background-color var(--dur-press) var(--ease-out)",
};
const SHELL_CLS = "flex flex-col rounded-[var(--r-lg)] border border-[var(--border)] overflow-hidden min-h-[500px] h-[calc(100vh-14.5rem)] max-h-[780px]";

export function TerminalPage() {
  const { t, resolvedLang } = useApp();
  const tr = resolvedLang === "tr";
  const { logs, logsPaused, setLogsPaused, clearLogs, guardEvents } = useDataCache();

  const [mode, setMode] = useState<TerminalMode>("cli");
  const [meta, setMeta] = useState<TerminalMetaResponse | null>(null);
  const [selectedCwd, setSelectedCwd] = useState("");
  const [cmdInput, setCmdInput] = useState("");
  const [history, setHistory] = useState<CliEntry[]>([]);
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [running, setRunning] = useState(false);
  const [copiedId, setCopiedId] = useState<number | "logs" | null>(null);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(0);
  const [logFilter, setLogFilter] = useState<LogFilter>("all");
  const [logQuery, setLogQuery] = useState("");

  const inputRef = useRef<HTMLInputElement | null>(null);
  const streamEndRef = useRef<HTMLDivElement | null>(null);
  const logsEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    api.getTerminalMeta().then((res) => {
      if (!active) return;
      setMeta(res);
      if (res.cwd) setSelectedCwd((prev) => prev || res.cwd);
    }).catch(() => { /* fallback list covers offline mode */ });
    return () => { active = false; };
  }, []);

  const commands = useMemo(() => {
    const rawList = meta?.commands?.length ? meta.commands : FALLBACK_COMMANDS;
    return rawList.map((c) => {
      const cleaned = stripToollensPrefix(c.cmd) || c.cmd;
      return cleaned === c.cmd ? c : { ...c, cmd: cleaned, label_tr: stripToollensPrefix(c.label_tr) || c.label_tr, label_en: stripToollensPrefix(c.label_en) || c.label_en };
    });
  }, [meta]);
  const version = meta?.version || "3.4.0";
  const activeCwd = selectedCwd || meta?.cwd || "";

  const suggestions = useMemo(() => {
    const q = cmdInput.trim().toLowerCase();
    if (!q) return commands.slice(0, 8);
    return commands.filter((c) =>
      [c.cmd, c.label_tr, c.label_en, c.desc_tr, c.desc_en].some((v) => v.toLowerCase().includes(q)),
    );
  }, [commands, cmdInput]);

  useEffect(() => { setActiveSuggestion(0); }, [cmdInput]);
  useEffect(() => { if (mode === "cli" && history.length > 0) streamEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [history, mode]);
  useEffect(() => { if (mode === "logs" && !logsPaused) logsEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [logs, guardEvents, mode, logFilter, logsPaused]);

  const handlePickFolder = async () => {
    const chosen = await pickLocalPath("folder");
    if (chosen) {
      setSelectedCwd(chosen);
      inputRef.current?.focus();
    }
  };

  const runCommand = async (raw: string) => {
    const command = stripToollensPrefix(raw);
    if (!command || running) return;
    setMode("cli");
    setCmdInput("");
    setPopoverOpen(false);
    setHistoryIdx(-1);
    setCmdHistory((prev) => (prev[0] === command ? prev : [command, ...prev.slice(0, 49)]));
    const id = Date.now();
    setHistory((prev) => [...prev, { id, command, running: true }]);
    setRunning(true);
    try {
      const result = await api.runTerminalCommand(command, activeCwd || undefined);
      setHistory((prev) => prev.map((it) => (it.id === id ? { ...it, running: false, result } : it)));
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      setHistory((prev) => prev.map((it) => (it.id === id ? { ...it, running: false, error } : it)));
    } finally {
      setRunning(false);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  };

  const handleChipClick = (cmdText: string) => {
    const found = commands.find((c) => c.cmd === cmdText);
    if (found && !found.runnable_immediately) {
      setCmdInput(cmdText.replace('"..."', '""'));
      setPopoverOpen(false);
      inputRef.current?.focus();
      return;
    }
    void runCommand(cmdText);
  };

  const applySuggestion = (item: TerminalCommandMeta) => {
    setCmdInput(stripToollensPrefix(item.cmd));
    setPopoverOpen(false);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Tab" && suggestions.length > 0) {
      e.preventDefault();
      const target = suggestions[Math.min(activeSuggestion, suggestions.length - 1)];
      if (target) applySuggestion(target);
      return;
    }
    if (e.key === "Escape" && popoverOpen) { e.preventDefault(); setPopoverOpen(false); return; }
    if (popoverOpen && suggestions.length > 0 && cmdInput.trim()) {
      if (e.key === "ArrowDown") { e.preventDefault(); setActiveSuggestion((i) => (i + 1) % suggestions.length); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setActiveSuggestion((i) => (i - 1 + suggestions.length) % suggestions.length); return; }
    }
    if (e.key === "ArrowUp" && cmdHistory.length > 0) {
      e.preventDefault();
      const next = Math.min(historyIdx + 1, cmdHistory.length - 1);
      setHistoryIdx(next);
      setCmdInput(cmdHistory[next]);
      setPopoverOpen(false);
    } else if (e.key === "ArrowDown" && historyIdx >= 0) {
      e.preventDefault();
      const next = historyIdx - 1;
      setHistoryIdx(next);
      setCmdInput(next < 0 ? "" : cmdHistory[next]);
    }
  };

  const copyText = async (text: string, marker: number | "logs") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(marker);
      window.setTimeout(() => setCopiedId((c) => (c === marker ? null : c)), 1400);
    } catch { /* ignore */ }
  };

  const logRows = useMemo(() => {
    const q = logQuery.trim().toLowerCase();
    const out: Array<{ key: string; ts: string; tag: string; variant: "neutral" | "success" | "error" | "warning"; text: string }> = [];
    if (logFilter !== "errors") {
      for (const ev of guardEvents) {
        const isBlock = ev.action === "block" || ev.action === "blocked";
        if (logFilter === "blocked" && !isBlock) continue;
        if (logFilter === "allowed" && isBlock) continue;
        const text = `${ev.server_name} · ${ev.method}${ev.reason ? ` — ${ev.reason}` : ""}`;
        if (q && !text.toLowerCase().includes(q) && !ev.action.toLowerCase().includes(q)) continue;
        out.push({ key: `ev-${ev.event_id}`, ts: ev.timestamp?.slice(11, 19) || "", tag: isBlock ? "BLOCK" : "ALLOW", variant: isBlock ? "error" : "success", text });
      }
    }
    if (logFilter === "all" || logFilter === "errors") {
      for (let i = 0; i < logs.length; i += 1) {
        const l = logs[i];
        const lvl = (l.level || "INFO").toUpperCase();
        if (logFilter === "errors" && lvl !== "ERROR" && lvl !== "WARNING" && lvl !== "CRITICAL") continue;
        const text = `${l.logger ? `${l.logger}: ` : ""}${l.message}`;
        if (q && !text.toLowerCase().includes(q)) continue;
        out.push({ key: `lg-${l.id}-${i}`, ts: l.ts?.slice(11, 19) || "", tag: lvl.slice(0, 5), variant: lvl === "ERROR" || lvl === "CRITICAL" ? "error" : lvl === "WARNING" ? "warning" : "neutral", text });
      }
    }
    return out;
  }, [guardEvents, logs, logFilter, logQuery]);

  return (
    <div className="space-y-4 min-w-0" data-testid="terminal-page">
      <PageHeader
        title={t("terminal.title")}
        subtitle={t("terminal.subtitle")}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handlePickFolder()}
              title={activeCwd || t("terminal.defaultFolder")}
              data-testid="terminal-cwd-btn"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[var(--r-md)] border border-[var(--border)] cursor-pointer max-w-[240px] hover:border-[var(--border-strong)]"
              style={{ ...MONO, background: "var(--color-background-card)", color: "var(--color-text-secondary)", fontSize: "11.5px", transition: "border-color var(--dur-press) var(--ease-out), color var(--dur-press) var(--ease-out)" }}
            >
              <FolderOpen size={13} className="shrink-0" />
              <span className="truncate">{activeCwd ? shortenPath(activeCwd) : t("terminal.changeFolder")}</span>
            </button>
            <MacSegmented
              value={mode}
              onChange={setMode}
              ariaLabel={t("terminal.title")}
              options={[
                { value: "cli", label: t("terminal.tabCli"), testId: "terminal-tab-cli" },
                { value: "logs", label: t("terminal.tabLogs"), testId: "terminal-tab-logs" },
              ]}
            />
          </div>
        }
      />

      {mode === "cli" ? (
        <section className={SHELL_CLS} style={{ background: "var(--color-background-surface)" }} data-testid="terminal-cli-shell">
          {history.length > 0 && (
            <div className="px-3.5 py-2 flex items-center gap-2 border-b border-[var(--border)] shrink-0 min-w-0">
              <div className="flex flex-1 items-center gap-1.5 overflow-x-auto mac-scroll min-w-0 pr-2">
                {HERO_CHIPS.map((cmd) => (
                  <button key={cmd} type="button" onClick={() => handleChipClick(cmd)} disabled={running} className="shrink-0 px-2.5 py-1 rounded-[var(--r-sm)] cursor-pointer hover:text-[var(--color-text-primary)] hover:border-[var(--border-strong)] disabled:opacity-50" style={CHIP_STYLE}>
                    {cmd}
                  </button>
                ))}
              </div>
              <div className="shrink-0 pl-2 border-l border-[var(--border)]">
                <IconButton variant="ghost" size="sm" icon={<Trash2 size={14} />} label={t("terminal.clearHistory")} tooltip={t("terminal.clearHistory")} onClick={() => setHistory([])} />
              </div>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto mac-scroll p-4 space-y-3">
            {history.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center gap-5 px-4 py-6">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 justify-center">
                    <span className="text-lg font-semibold tracking-tight" style={{ ...MONO, color: "var(--color-text-primary)" }}>&gt;_ ToolLens</span>
                    <Badge variant="neutral" label={`v${version}`} />
                    {meta?.frozen && <Badge variant="info" label={t("terminal.frozenBadge")} />}
                  </div>
                  <div className="text-xs px-2.5 py-1 rounded-[var(--r-full)] border border-[var(--border)] inline-block max-w-full truncate" style={{ ...MONO, color: "var(--color-text-secondary)", background: "var(--color-background-card)" }} title={activeCwd}>
                    {activeCwd ? shortenPath(activeCwd) : t("terminal.defaultFolder")}
                  </div>
                </div>
                <DotMatrixLogo size={136} />
                <div className="space-y-3 max-w-[600px]">
                  <Text type="supporting" size="xsm" color="secondary" display="block">{t("terminal.heroHint")}</Text>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {HERO_CHIPS.map((cmd) => (
                      <button key={cmd} type="button" onClick={() => handleChipClick(cmd)} disabled={running} data-testid={`terminal-chip-${cmd.replace(/[^a-z0-9]+/gi, "-")}`} className="px-3 py-1.5 rounded-[var(--r-md)] cursor-pointer hover:text-[var(--color-text-primary)] hover:border-[var(--border-strong)] disabled:opacity-50" style={CHIP_STYLE}>
                        {cmd}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {history.map((item) => {
                  const ok = item.result ? item.result.ok && item.result.exit_code === 0 : !item.error;
                  const payload = `$ toollens ${item.command}\n${item.result?.stdout ?? ""}${item.result?.stderr ?? ""}${item.error ?? ""}`;
                  return (
                    <article key={item.id} className="rounded-[var(--r-lg)] border border-[var(--border)] overflow-hidden" style={{ background: "var(--color-background-card)" }}>
                      <div className="px-3.5 py-2 flex items-center justify-between gap-2 border-b border-[var(--border)]">
                        <div className="flex items-center gap-2 min-w-0" style={{ ...MONO, fontSize: "12px" }}>
                          <span style={{ color: "var(--accent)" }}>$</span>
                          <span className="font-medium truncate" style={{ color: "var(--color-text-primary)" }}>toollens {item.command}</span>
                          {item.running ? <Loader2 size={13} className="animate-spin shrink-0" style={{ color: "var(--color-text-secondary)" }} /> : item.result ? <Badge variant={ok ? "success" : "error"} label={`exit ${item.result.exit_code}`} /> : <Badge variant="error" label={t("common.error")} />}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {item.result && <span className="tabular-num text-[11px]" style={{ ...MONO, color: "var(--color-text-disabled)" }}>{item.result.duration_ms} ms</span>}
                          <IconButton variant="ghost" size="sm" icon={copiedId === item.id ? <Check size={13} style={{ color: "var(--safe)" }} /> : <Copy size={13} />} label={t("terminal.copy")} tooltip={copiedId === item.id ? t("terminal.copied") : t("terminal.copy")} onClick={() => void copyText(payload, item.id)} />
                        </div>
                      </div>
                      <div className="p-3.5 overflow-x-auto" style={{ ...MONO, fontSize: "12px", lineHeight: 1.55 }}>
                        {item.running && <Text size="xsm" color="secondary">{t("terminal.running")}</Text>}
                        {item.error && <pre className="m-0 whitespace-pre-wrap break-words" style={{ color: "var(--critical)" }}>{item.error}</pre>}
                        {item.result?.stdout && <pre className="m-0 whitespace-pre-wrap break-words" style={{ color: "var(--color-text-primary)" }}>{item.result.stdout}</pre>}
                        {item.result?.stderr && <pre className="m-0 whitespace-pre-wrap break-words mt-1.5" style={{ color: ok ? "var(--caution)" : "var(--critical)" }}>{item.result.stderr}</pre>}
                        {!item.running && !item.error && !item.result?.stdout && !item.result?.stderr && <span style={{ color: "var(--color-text-disabled)" }}>{t("terminal.noOutput")}</span>}
                      </div>
                    </article>
                  );
                })}
                <div ref={streamEndRef} />
              </>
            )}
          </div>

          <div className="relative shrink-0 border-t border-[var(--border)]" style={{ background: "var(--color-background-card)" }}>
            {popoverOpen && suggestions.length > 0 && (
              <div className="absolute bottom-full left-3 right-3 mb-2 rounded-[var(--r-lg)] border border-[var(--border-strong)] overflow-hidden z-20 max-h-[260px] overflow-y-auto mac-scroll" style={{ background: "var(--color-background-popover)", boxShadow: "var(--popover-shadow)" }} role="listbox" aria-label={t("terminal.suggestions")} data-testid="terminal-autocomplete">
                {suggestions.map((s, idx) => {
                  const active = idx === activeSuggestion;
                  return (
                    <button key={s.cmd} type="button" role="option" aria-selected={active} onMouseDown={(e) => { e.preventDefault(); applySuggestion(s); }} className="w-full px-3 py-2 flex items-center justify-between gap-3 text-left cursor-pointer border-b border-[var(--border)] last:border-b-0" style={{ background: active ? "var(--color-overlay-hover)" : "transparent", transition: "background-color var(--dur-press) var(--ease-out)" }}>
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="font-medium shrink-0" style={{ ...MONO, fontSize: "12px", color: "var(--color-text-primary)" }}>{s.cmd}</span>
                        <Badge variant="neutral" label={s.category} />
                        <span className="text-xs truncate" style={{ color: "var(--color-text-secondary)" }}>{tr ? s.desc_tr : s.desc_en}</span>
                      </div>
                      {active && <span className="text-[10px] px-1.5 py-0.5 rounded-[var(--r-xs)] border border-[var(--border)] shrink-0" style={{ ...MONO, color: "var(--color-text-secondary)" }}>Tab</span>}
                    </button>
                  );
                })}
              </div>
            )}
            <form onSubmit={(e) => { e.preventDefault(); void runCommand(cmdInput); }} className="px-3.5 h-12 flex items-center gap-2 min-w-0">
              <span className="shrink-0 font-semibold select-none" style={{ ...MONO, fontSize: "12.5px", color: "var(--color-text-secondary)" }}><span style={{ color: "var(--accent)" }}>›</span> toollens</span>
              <input ref={inputRef} type="text" value={cmdInput} onChange={(e) => { setCmdInput(e.target.value); setPopoverOpen(true); }} onFocus={() => setPopoverOpen(true)} onBlur={() => window.setTimeout(() => setPopoverOpen(false), 120)} onKeyDown={handleKeyDown} placeholder={t("terminal.promptPlaceholder")} aria-label={t("terminal.commandBarLabel")} data-testid="terminal-command-input" className="flex-1 min-w-0 border-0 bg-transparent focus:outline-none" style={{ ...MONO, fontSize: "12.5px", color: "var(--color-text-primary)" }} />
              <Button type="submit" variant="primary" size="sm" icon={<CornerDownLeft size={13} />} isLoading={running} isDisabled={running || !cmdInput.trim()} label={t("terminal.run")} data-testid="terminal-run-btn" />
            </form>
          </div>
        </section>
      ) : (
        <section className={SHELL_CLS} style={{ background: "var(--color-background-surface)" }} data-testid="terminal-logs-shell">
          <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <MacSegmented
                value={logFilter}
                onChange={setLogFilter}
                ariaLabel={t("terminal.tabLogs")}
                options={[
                  { value: "all", label: t("terminal.filterAll") },
                  { value: "allowed", label: t("terminal.filterAllowed") },
                  { value: "blocked", label: t("terminal.filterBlocked") },
                  { value: "errors", label: t("terminal.filterErrors") },
                ]}
              />
              <Badge variant="neutral" label={String(logRows.length)} />
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <div className="w-36 sm:w-48">
                <TextInput label={t("terminal.searchLogs")} isLabelHidden size="sm" value={logQuery} onChange={(val) => setLogQuery(val)} placeholder={t("terminal.searchLogs")} startIcon={<Search size={13} />} hasClear />
              </div>
              <IconButton variant="ghost" size="sm" icon={logsPaused ? <Play size={14} /> : <Pause size={14} />} label={logsPaused ? t("terminal.resume") : t("terminal.pause")} tooltip={logsPaused ? t("terminal.resume") : t("terminal.pause")} onClick={() => setLogsPaused((v) => !v)} />
              <IconButton variant="ghost" size="sm" icon={copiedId === "logs" ? <Check size={14} style={{ color: "var(--safe)" }} /> : <Copy size={14} />} label={t("terminal.copy")} tooltip={copiedId === "logs" ? t("terminal.copied") : t("terminal.copy")} onClick={() => void copyText(logRows.map((r) => `[${r.ts}] ${r.tag} ${r.text}`).join("\n"), "logs")} />
              <IconButton variant="ghost" size="sm" icon={<Trash2 size={14} />} label={t("terminal.clear")} tooltip={t("terminal.clear")} onClick={() => clearLogs()} />
            </div>
          </div>
          <Divider />
          <div className="flex-1 min-h-0 overflow-y-auto mac-scroll px-4 py-3 space-y-1" style={{ ...MONO, background: "var(--code-bg)", fontSize: "12px", color: "var(--color-text-primary)" }}>
            {logRows.length === 0 ? (
              <EmptyState isCompact title={t("terminal.noLogsTitle")} description={t("terminal.noLogs")} />
            ) : (
              logRows.map((r) => (
                <div key={r.key} className="flex items-start gap-2.5 leading-relaxed py-1 border-b border-[var(--border)] last:border-b-0 min-w-0">
                  <span className="tabular-num shrink-0 pt-0.5" style={{ color: "var(--color-text-disabled)" }}>{r.ts}</span>
                  <span className="shrink-0"><Badge variant={r.variant} label={r.tag} /></span>
                  <span className="break-words min-w-0 pt-0.5">{r.text}</span>
                </div>
              ))
            )}
            <div ref={logsEndRef} />
          </div>
        </section>
      )}
    </div>
  );
}
