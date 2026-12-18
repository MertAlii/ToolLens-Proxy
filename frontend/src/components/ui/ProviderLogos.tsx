export function normalizeBrandKey(raw: string): string {
  const k = (raw || "").toLowerCase().replace(/[^a-z0-9_]/g, "");
  if (k.includes("antigravity") || k === "agy") return "antigravity";
  if (k.includes("claude_code")) return "claude_code";
  if (k.includes("claude_desktop")) return "claude_desktop";
  if (k.includes("claude")) return "claude";
  if (k.includes("anthropic")) return "anthropic";
  if (k.includes("codex")) return "codex";
  if (k.includes("openai")) return "openai";
  if (k.includes("gemini")) return "gemini";
  if (k.includes("ollama")) return "ollama";
  if (k.includes("cursor")) return "cursor";
  if (k.includes("vscode") || k.includes("code")) return "vscode";
  if (k.includes("windsurf")) return "windsurf";
  if (k.includes("docker")) return "docker";
  return "custom";
}

export function ProviderLogo({ name, size = 16 }: { name: string; size?: number }) {
  const brand = normalizeBrandKey(name);
  const s = { width: size, height: size };

  switch (brand) {
    case "antigravity":
      return (
        <svg viewBox="0 0 24 24" style={s} aria-hidden="true">
          <defs>
            <linearGradient id="agy-g" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="100%" stopColor="#3b82f6" />
            </linearGradient>
          </defs>
          <path fill="url(#agy-g)" d="M12 2.5L20.5 19.5H16.6L12 9.8L7.4 19.5H3.5L12 2.5Z" />
          <circle cx="12" cy="17.2" r="2.2" fill="#93c5fd" />
        </svg>
      );
    case "claude":
    case "claude_code":
    case "claude_desktop":
    case "anthropic":
      return (
        <svg viewBox="0 0 24 24" style={s} aria-hidden="true">
          <path
            fill="#d97757"
            d="M14.7 3.5h2.2l4.1 17h-2.3l-1-4.3H12.4l-1.3 4.3H8.7l6-17zm-1.7 10.6h4.2l-1.8-7.4-2.4 7.4z"
          />
          {brand !== "anthropic" && <circle cx="6.2" cy="7.5" r="2.4" fill="#d97757" />}
        </svg>
      );
    case "gemini":
      return (
        <svg viewBox="0 0 24 24" style={s} aria-hidden="true">
          <defs>
            <linearGradient id="gem-g" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#4285f4" />
              <stop offset="55%" stopColor="#9b72cb" />
              <stop offset="100%" stopColor="#d96570" />
            </linearGradient>
          </defs>
          <path fill="url(#gem-g)" d="M12 2c.7 5.2 4.8 9.3 10 10-5.2.7-9.3 4.8-10 10-.7-5.2-4.8-9.3-10-10 5.2-.7 9.3-4.8 10-10z" />
        </svg>
      );
    case "openai":
    case "codex":
      return (
        <svg viewBox="0 0 24 24" fill="none" style={s} aria-hidden="true">
          <circle cx="12" cy="12" r="8.2" stroke="currentColor" strokeWidth="1.8" />
          <path
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            d="M12 4.2v15.6M5.2 8.1l13.6 7.8M18.8 8.1L5.2 15.9"
          />
        </svg>
      );
    case "ollama":
      return (
        <svg viewBox="0 0 24 24" fill="none" style={s} aria-hidden="true">
          <path
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
            d="M7.5 20V11c0-2.6 2-4.6 4.5-4.6s4.5 2 4.5 4.6v9M9 6.7L8 3.6M15 6.7l1-3.1"
          />
          <circle cx="10.2" cy="11.2" r="1" fill="currentColor" />
          <circle cx="13.8" cy="11.2" r="1" fill="currentColor" />
        </svg>
      );
    case "cursor":
      return (
        <svg viewBox="0 0 24 24" style={s} aria-hidden="true">
          <path fill="currentColor" opacity="0.9" d="M12 2.5L20 7.2v9.6L12 21.5 4 16.8V7.2L12 2.5z" />
          <path fill="var(--bg)" d="M12 4.8l5.8 3.4L12 11.7 6.2 8.2 12 4.8z" />
          <path fill="var(--accent)" d="M12.6 12.6l5.4-3.1v6.4l-5.4 3.2v-6.5z" />
        </svg>
      );
    case "vscode":
      return (
        <svg viewBox="0 0 24 24" style={s} aria-hidden="true">
          <path fill="#007acc" d="M17.2 2.6L21 4.4v15.2l-3.8 1.8L8.4 13.8l-3.8 2.9-1.9-1 3.7-3.7-3.7-3.7 1.9-1 3.8 2.9 8.8-7.6zm0 4.3L11 12l6.2 5.1V6.9z" />
        </svg>
      );
    case "windsurf":
      return (
        <svg viewBox="0 0 24 24" style={s} aria-hidden="true">
          <path
            fill="#06b6d4"
            d="M4 17.5C6.5 11 10.5 7 16 5.2L14 11c2.5-.6 4.8-.3 6.5.9-2.8 1.9-5.8 4.2-7.8 7.6-2.4-.7-5.3-1.4-8.7-2z"
          />
        </svg>
      );
    case "docker":
      return (
        <svg viewBox="0 0 24 24" style={s} aria-hidden="true">
          <path
            fill="#2496ed"
            d="M13 6h2.6v2.4H13V6zm-3.2 0h2.6v2.4H9.8V6zM6.6 9.2h2.6v2.4H6.6V9.2zm3.2 0h2.6v2.4H9.8V9.2zm3.2 0h2.6v2.4H13V9.2zm5.6 1.5c-.6-.4-1.6-.6-2.4-.5-.2-1-.9-1.8-1.6-2.3l-.5-.3-.3.5c-.4.7-.5 1.8-.1 2.7-.5.3-1.3.5-2.1.5H3.1l-.1.6c-.2 2 .3 4 1.5 5.4 1.2 1.4 3 2.1 5.3 2.1 4.6 0 7.9-2.1 9.5-6 1 .1 2.1-.1 2.7-.9l.3-.4-.7-.5z"
          />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" fill="none" style={s} aria-hidden="true">
          <rect x="3.5" y="4.5" width="17" height="15" rx="3" stroke="currentColor" strokeWidth="1.8" />
          <path stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" d="M8 9.5l3 2.5-3 2.5M12.5 14.5H16" />
        </svg>
      );
  }
}
