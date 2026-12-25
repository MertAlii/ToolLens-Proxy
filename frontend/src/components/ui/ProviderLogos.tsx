import { useState } from "react";
import { Terminal } from "lucide-react";
import antigravitySvg from "../../assets/providers/antigravity.svg?inline";
import claudeColorSvg from "../../assets/providers/claude-color.svg?inline";
import claudeSvg from "../../assets/providers/claude.svg?inline";
import anthropicSvg from "../../assets/providers/anthropic.svg?inline";
import codexSvg from "../../assets/providers/codex.svg?inline";
import openaiSvg from "../../assets/providers/openai.svg?inline";
import geminiColorSvg from "../../assets/providers/gemini-color.svg?inline";
import ollamaSvg from "../../assets/providers/ollama.svg?inline";
import cursorSvg from "../../assets/providers/cursor.svg?inline";
import vscodeSvg from "../../assets/providers/vscode.svg?inline";
import windsurfSvg from "../../assets/providers/windsurf.svg?inline";
import dockerSvg from "../../assets/providers/docker.svg?inline";
import groqSvg from "../../assets/providers/groq.svg?inline";
import openrouterSvg from "../../assets/providers/openrouter.svg?inline";

const PROVIDER_ASSET_MAP: Record<string, { src: string; mono?: boolean }> = {
  antigravity: { src: antigravitySvg },
  agy: { src: antigravitySvg },
  claude: { src: claudeColorSvg },
  claude_desktop: { src: claudeColorSvg },
  claude_code: { src: claudeSvg },
  anthropic: { src: anthropicSvg, mono: true },
  codex: { src: codexSvg },
  openai: { src: openaiSvg, mono: true },
  custom_openai: { src: openaiSvg, mono: true },
  chatgpt: { src: openaiSvg, mono: true },
  gemini: { src: geminiColorSvg },
  gemini_api: { src: geminiColorSvg },
  ollama: { src: ollamaSvg, mono: true },
  cursor: { src: cursorSvg, mono: true },
  vscode: { src: vscodeSvg },
  windsurf: { src: windsurfSvg, mono: true },
  docker: { src: dockerSvg },
  groq: { src: groqSvg, mono: true },
  openrouter: { src: openrouterSvg, mono: true },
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
