import { useEffect, useState } from "react";
import { Check, CheckCircle2, Copy, Download, Loader2, Plug, Trash2, Wrench } from "lucide-react";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import type { McpServerStatusResponse } from "../../lib/types";
import { SpotlightCard } from "../reactbits/SpotlightCard";
import { ClientIcon, StatusPill } from "../ui/Primitives";

const CLIENT_LABELS: Record<string, string> = {
  antigravity: "Antigravity",
  claude_desktop: "Claude Desktop",
  claude_code: "Claude Code",
  codex: "Codex CLI",
  cursor: "Cursor",
  windsurf: "Windsurf",
  vscode: "VS Code",
};

const TOOL_DESCS: Record<string, { tr: string; en: string }> = {
  scan_skill: { tr: "Skill/eklenti dosyasını tarar", en: "Scan a skill or plugin file" },
  scan_mcp: { tr: "MCP hedefini denetler", en: "Audit an MCP target" },
  check_local_mcps: { tr: "Yerel MCP kurulumlarını listeler", en: "Inspect local MCP configs" },
  get_guard_status: { tr: "Canlı koruma durumunu okur", en: "Read live guard status" },
};

export function McpServerInstallCard() {
  const { resolvedLang } = useApp();
  const tr = resolvedLang === "tr";

  const [status, setStatus] = useState<McpServerStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<"json" | "toml" | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getMcpServerStatus();
      setStatus(res);
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleToggleInstall = async (clientId: string, installed: boolean) => {
    setBusyId(clientId);
    setNotice(null);
    try {
      if (installed) {
        await api.uninstallMcpServer(clientId);
        setNotice({
          ok: true,
          text: tr
            ? `ToolLens MCP sunucusu ${CLIENT_LABELS[clientId] || clientId} yapılandırmasından kaldırıldı. Değişikliğin etkili olması için uygulamayı yeniden başlatın.`
            : `ToolLens MCP server removed from ${CLIENT_LABELS[clientId] || clientId}. Restart that AI app to apply.`,
        });
      } else {
        await api.installMcpServer(clientId);
        setNotice({
          ok: true,
          text: tr
            ? `ToolLens MCP sunucusu ${CLIENT_LABELS[clientId] || clientId} içine eklendi (yedek oluşturuldu). AI ajanının araçları görmesi için uygulamayı yeniden başlatın.`
            : `ToolLens MCP server added to ${CLIENT_LABELS[clientId] || clientId} (backup created). Restart that AI app so it discovers the tools.`,
        });
      }
      await load();
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusyId(null);
    }
  };

  const handleCopy = async (kind: "json" | "toml", text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(kind);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch { /* ignore */ }
  };

  if (loading && !status) {
    return (
      <SpotlightCard className="p-6 flex items-center justify-center gap-2 text-[13px]" style={{ color: "var(--muted)" }}>
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>{tr ? "MCP sunucu durumu yükleniyor…" : "Loading MCP server status…"}</span>
      </SpotlightCard>
    );
  }

  const tools = status?.tools?.length
    ? status.tools
    : ["scan_skill", "scan_mcp", "check_local_mcps", "get_guard_status"];
  const clients = status?.clients ?? [];

  return (
    <div className="space-y-4" data-testid="mcp-server-install-card">
      <SpotlightCard className="p-4 space-y-3" style={{ borderRadius: 12 }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Plug className="w-4 h-4" style={{ color: "var(--accent)" }} />
              <h3 className="m-0 text-[15px] font-semibold" style={{ color: "var(--ink-strong)" }}>
                {tr ? "ToolLens'i AI Ajanlarına MCP Sunucusu Olarak Ekle" : "Expose ToolLens as an MCP Server to AI Agents"}
              </h3>
            </div>
            <p className="m-0 text-[12.5px]" style={{ color: "var(--muted)" }}>
              {tr
                ? "Kodlama ajanınız bu 4 salt-okunur güvenlik aracını doğrudan çağırarak yeni eklentileri ve MCP sunucularını kurmadan önce tarayabilir."
                : "Your coding agent can call these 4 read-only security tools directly to audit skills and MCP servers before trusting them."}
            </p>
          </div>
          <span className="mono-num px-2.5 py-1 text-[11px] rounded-[6px]" style={{ background: "var(--subtle)", color: "var(--muted)" }}>
            toollens mcp
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {tools.map((name) => (
            <div
              key={name}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] border border-[var(--border)]"
              style={{ background: "var(--elevated)" }}
              title={TOOL_DESCS[name]?.[tr ? "tr" : "en"] || name}
            >
              <Wrench className="w-3 h-3" style={{ color: "var(--accent)" }} />
              <span className="mono-num text-[12px] font-medium" style={{ color: "var(--ink-strong)" }}>
                {name}
              </span>
            </div>
          ))}
        </div>

        {notice && (
          <div
            className="px-3 py-2 rounded-[8px] flex items-center gap-2 text-[12px]"
            style={{
              background: notice.ok ? "var(--safe-bg)" : "var(--critical-bg)",
              color: notice.ok ? "var(--safe)" : "var(--critical)",
            }}
            data-testid="mcp-install-notice"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice.text}</span>
          </div>
        )}
      </SpotlightCard>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {clients.map((c) => {
          const busy = busyId === c.client_id;
          return (
            <SpotlightCard key={c.client_id} className="p-3.5 flex items-center justify-between gap-3" style={{ borderRadius: 12 }}>
              <div className="flex items-center gap-2.5 min-w-0">
                <ClientIcon name={c.client_id} size={18} />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[13px] font-semibold" style={{ color: "var(--ink-strong)" }}>
                      {CLIENT_LABELS[c.client_id] || c.client_id}
                    </span>
                    <StatusPill
                      tone={c.installed ? "safe" : c.exists ? "neutral" : "caution"}
                      label={
                        c.installed
                          ? tr ? "Kurulu" : "Installed"
                          : c.exists
                            ? tr ? "Hazır" : "Ready"
                            : tr ? "Yapılandırma yok" : "No config"
                      }
                    />
                  </div>
                  <div className="truncate mono-num text-[11px]" style={{ color: "var(--muted)" }} title={c.path}>
                    {c.path}
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleToggleInstall(c.client_id, c.installed)}
                className={c.installed ? "btn-secondary !h-7 !px-2.5 text-[11.5px] shrink-0" : "btn-primary !h-7 !px-2.5 text-[11.5px] shrink-0"}
                data-testid={`mcp-install-btn-${c.client_id}`}
              >
                {busy ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : c.installed ? (
                  <Trash2 className="w-3 h-3" />
                ) : (
                  <Download className="w-3 h-3" />
                )}
                <span>
                  {c.installed
                    ? tr ? "Kaldır" : "Remove"
                    : tr ? "ToolLens MCP Ekle" : "Add ToolLens MCP"}
                </span>
              </button>
            </SpotlightCard>
          );
        })}
      </div>

      {status?.snippets && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {(["json", "toml"] as const).map((kind) => (
            <SpotlightCard key={kind} className="p-3.5 space-y-2" style={{ borderRadius: 12 }}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold mono-num" style={{ color: "var(--muted)" }}>
                  {kind === "json" ? "JSON (Antigravity / Claude / Cursor)" : "TOML (Codex CLI)"}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopy(kind, status.snippets[kind])}
                  className="btn-ghost !h-6 !px-2 text-[11.5px]"
                >
                  {copiedKey === kind ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === kind ? (tr ? "Kopyalandı" : "Copied") : (tr ? "Kopyala" : "Copy")}</span>
                </button>
              </div>
              <pre
                className="m-0 p-2.5 rounded-[8px] overflow-x-auto text-[11.5px] leading-relaxed mono-num"
                style={{ background: "var(--code-bg)", color: "var(--fg)", border: "1px solid var(--border)" }}
              >
                {status.snippets[kind]}
              </pre>
            </SpotlightCard>
          ))}
        </div>
      )}
    </div>
  );
}
