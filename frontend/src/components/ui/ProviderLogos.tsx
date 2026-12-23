import { useState } from "react";
import { Terminal } from "lucide-react";

const PROVIDER_ASSET_MAP: Record<string, { src: string; mono?: boolean }> = {
  antigravity: { src: "/providers/antigravity.svg" },
  agy: { src: "/providers/antigravity.svg" },
  claude: { src: "/providers/claude-color.svg" },
  claude_desktop: { src: "/providers/claude-color.svg" },
  claude_code: { src: "/providers/claude.svg" },
  anthropic: { src: "/providers/anthropic.svg", mono: true },
  codex: { src: "/providers/codex.svg" },
  openai: { src: "/providers/openai.svg", mono: true },
  custom_openai: { src: "/providers/openai.svg", mono: true },
  chatgpt: { src: "/providers/openai.svg", mono: true },
  gemini: { src: "/providers/gemini-color.svg" },
  gemini_api: { src: "/providers/gemini-color.svg" },
  ollama: { src: "/providers/ollama.svg", mono: true },
  cursor: { src: "/providers/cursor.svg", mono: true },
  vscode: { src: "/providers/vscode.svg" },
  windsurf: { src: "/providers/windsurf.svg", mono: true },
  docker: { src: "/providers/docker.svg" },
  groq: { src: "/providers/groq.svg", mono: true },
  openrouter: { src: "/providers/openrouter.svg", mono: true },
};

export function normalizeBrandKey(raw: string): string {
  const k = (raw || "").toLowerCase().replace(/[^a-z0-9_]/g, "");
  if (k.includes("antigravity") || k === "agy") return "antigravity";
  if (k.includes("claude_code")) return "claude_code";
  if (k.includes("claude_desktop")) return "claude_desktop";
  if (k.includes("claude")) return "claude";
  if (k.includes("anthropic")) return "anthropic";
  if (k.includes("codex")) return "codex";
  if (k.includes("openai") || k.includes("chatgpt")) return "openai";
  if (k.includes("gemini")) return "gemini";
  if (k.includes("ollama")) return "ollama";
  if (k.includes("cursor")) return "cursor";
  if (k.includes("vscode") || k === "code") return "vscode";
  if (k.includes("windsurf")) return "windsurf";
  if (k.includes("docker")) return "docker";
  if (k.includes("groq")) return "groq";
  if (k.includes("openrouter")) return "openrouter";
  return "custom";
}

export function ProviderLogo({ name, size = 16 }: { name: string; size?: number }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const brand = normalizeBrandKey(name);
  const entry = PROVIDER_ASSET_MAP[brand];

  if (!entry || failedSrc === entry.src) {
    const label = (name || "").trim();
    if (label && entry) {
      const mono = label.slice(0, 2).toUpperCase();
      return (
        <span
          aria-hidden="true"
          className="inline-flex items-center justify-center rounded-full shrink-0 select-none font-semibold"
          style={{
            width: size,
            height: size,
            fontSize: Math.max(8, Math.round(size * 0.48)),
            lineHeight: 1,
            background: "var(--surface)",
            border: "1px solid var(--border)",
            color: "var(--color-text-secondary)",
          }}
        >
          {mono}
        </span>
      );
    }
    return (
      <Terminal
        style={{ width: size, height: size, color: "var(--muted)" }}
        aria-hidden="true"
      />
    );
  }

  return (
    <img
      src={entry.src}
      alt={name}
      width={size}
      height={size}
      className="object-contain shrink-0 select-none"
      style={{
        width: size,
        height: size,
        filter: entry.mono ? "var(--mono-icon-filter, none)" : undefined,
      }}
      draggable={false}
      onError={() => setFailedSrc(entry.src)}
    />
  );
}
