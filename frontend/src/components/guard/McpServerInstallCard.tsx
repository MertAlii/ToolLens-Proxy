import { useEffect, useState } from "react";
import { Download, Loader2, Plug, Trash2, Wrench } from "lucide-react";
import { Banner, Button, Card, Code, CodeBlock, Heading, Text } from "@astryxdesign/core";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import type { McpServerStatusResponse } from "../../lib/types";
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

  if (loading && !status) {
    return (
      <Card padding={6}>
        <div className="flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" style={{ color: "var(--muted)" }} />
          <Text type="supporting" color="secondary">
            {tr ? "MCP sunucu durumu yükleniyor…" : "Loading MCP server status…"}
          </Text>
        </div>
      </Card>
    );
  }

  const tools = status?.tools?.length
    ? status.tools
    : ["scan_skill", "scan_mcp", "check_local_mcps", "get_guard_status"];
  const clients = status?.clients ?? [];

  return (
    <div className="space-y-4 min-w-0" data-testid="mcp-server-install-card">
      <Card padding={4}>
        <div className="space-y-3 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Plug className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />
                <Heading level={4} accessibilityLevel={3} className="m-0">
                  {tr ? "ToolLens'i AI Ajanlarına MCP Sunucusu Olarak Ekle" : "Expose ToolLens as an MCP Server to AI Agents"}
                </Heading>
              </div>
              <Text type="supporting" color="secondary" as="p" className="m-0">
                {tr
                  ? "Kodlama ajanınız bu 4 salt-okunur güvenlik aracını doğrudan çağırarak yeni eklentileri ve MCP sunucularını kurmadan önce tarayabilir."
                  : "Your coding agent can call these 4 read-only security tools directly to audit skills and MCP servers before trusting them."}
              </Text>
            </div>
            <Code color="secondary">toollens mcp</Code>
          </div>

          <div className="flex flex-wrap gap-2">
            {tools.map((name) => (
              <span
                key={name}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--r-sm)] border border-[var(--border)]"
                style={{ background: "var(--surface)" }}
                title={TOOL_DESCS[name]?.[tr ? "tr" : "en"] || name}
              >
                <Wrench className="w-3 h-3 shrink-0" style={{ color: "var(--accent)" }} />
                <Code className="text-[12px] font-medium">{name}</Code>
              </span>
            ))}
          </div>

          {notice && (
            <div data-testid="mcp-install-notice">
              <Banner
                status={notice.ok ? "success" : "error"}
                collapsible={false}
                isDismissable
                onDismiss={() => setNotice(null)}
                dismissLabel={tr ? "Kapat" : "Dismiss"}
                title={notice.text}
              />
            </div>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {clients.map((c) => {
          const busy = busyId === c.client_id;
          return (
            <Card key={c.client_id} padding={3} className="min-w-0">
              <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 min-w-0">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <ClientIcon name={c.client_id} size={18} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Text type="label" color="primary" weight="semibold" className="truncate">
                        {CLIENT_LABELS[c.client_id] || c.client_id}
                      </Text>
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
                    <Text type="code" color="secondary" size="xsm" maxLines={1} display="block">
                      {c.path}
                    </Text>
                  </div>
                </div>

                <Button
                  size="sm"
                  variant={c.installed ? "secondary" : "primary"}
                  isLoading={busy}
                  icon={c.installed ? <Trash2 className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                  label={c.installed ? (tr ? "Kaldır" : "Remove") : (tr ? "ToolLens MCP Ekle" : "Add ToolLens MCP")}
                  onClick={() => void handleToggleInstall(c.client_id, c.installed)}
                  data-testid={`mcp-install-btn-${c.client_id}`}
                />
              </div>
            </Card>
          );
        })}
      </div>

      {status?.snippets && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 min-w-0">
          {(["json", "toml"] as const).map((kind) => (
            <div key={kind} className="min-w-0">
              <CodeBlock
                code={status.snippets[kind]}
                language={kind}
                title={kind === "json" ? "JSON (Antigravity / Claude / Cursor)" : "TOML (Codex CLI)"}
                width="100%"
                size="sm"
                hasCopyButton
                container="card"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
