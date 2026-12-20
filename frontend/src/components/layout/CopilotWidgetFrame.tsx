import { useMemo, useState } from "react";
import { Check, Copy, Maximize2, Minimize2 } from "lucide-react";
import { useApp } from "../../lib/theme";

const THEME_VARS: Record<"light" | "dark", Record<string, string>> = {
  light: {
    "--bg": "#FAFAFA",
    "--surface": "#FFFFFF",
    "--subtle": "#F2F2F4",
    "--border": "#E6E6EA",
    "--fg": "#111113",
    "--muted": "#6B6B76",
    "--accent": "#0057FF",
    "--safe": "#12805C",
    "--safe-bg": "#E8F5EF",
    "--caution": "#A15C00",
    "--caution-bg": "#FBF1E1",
    "--high": "#C2410C",
    "--high-bg": "#FCEDE5",
    "--critical": "#D1242F",
    "--critical-bg": "#FCEBEC",
  },
  dark: {
    "--bg": "#000000",
    "--surface": "#0E0E11",
    "--subtle": "#17171B",
    "--border": "#1F1F25",
    "--fg": "#F2F2F4",
    "--muted": "#8E8E98",
    "--accent": "#3D8BFF",
    "--safe": "#34C77B",
    "--safe-bg": "#0B2017",
    "--caution": "#F5A524",
    "--caution-bg": "#261A06",
    "--high": "#FF7A45",
    "--high-bg": "#2A130A",
    "--critical": "#FF5257",
    "--critical-bg": "#2B0D0F",
  },
};

export function sanitizeWidgetHtml(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<\/?(?:iframe|object|embed|form|link|meta|base|script)[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(?:javascript|vbscript)\s*:/gi, "")
    .replace(/@(?:import|font-face)\b[^;]*(?:;|$)/gi, "")
    .replace(/url\s*\([^)]*\)/gi, "")
    .replace(/https?:\/\/[^\s"'<>)]+/gi, "");
}

function buildWidgetSrcDoc(html: string, theme: "light" | "dark"): string {
  const vars = THEME_VARS[theme];
  const cssVars = Object.entries(vars)
    .map(([k, v]) => `${k}:${v};`)
    .join("");
  const safeHtml = sanitizeWidgetHtml(html);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:;" />
<style>
:root{
  ${cssVars}
  --font-sans:"Instrument Sans",-apple-system,BlinkMacSystemFont,"SF Pro Text","Inter","Segoe UI",system-ui,sans-serif;
  --font-mono:"JetBrains Mono","SF Mono",ui-monospace,Menlo,Consolas,monospace;
}
*,*::before,*::after{box-sizing:border-box;}
html,body{
  margin:0;padding:0;background:transparent;color:var(--fg);
  font-family:var(--font-sans);font-size:12.5px;line-height:1.45;
  -webkit-font-smoothing:antialiased;overflow-x:hidden;
}
code,pre,.mono{font-family:var(--font-mono);font-variant-numeric:tabular-nums;}
</style>
</head>
<body>
<div id="tl-root">${safeHtml}</div>
</body>
</html>`;
}

export function CopilotWidgetFrame({
  id: _id,
  title,
  html,
}: {
  id: string;
  title: string;
  html: string;
}) {
  const { resolvedTheme, resolvedLang } = useApp();
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const srcDoc = useMemo(
    () => buildWidgetSrcDoc(html, resolvedTheme),
    [html, resolvedTheme],
  );

  const estimatedHeight = useMemo(() => {
    const blocks = (html.match(/<(?:div|tr|li|path)\b/gi) || []).length;
    if (blocks <= 5) return 150;
    if (blocks <= 12) return 210;
    if (blocks <= 22) return 260;
    return 320;
  }, [html]);

  const frameHeight = expanded ? 480 : estimatedHeight;
  const label = title || (resolvedLang === "tr" ? "Güvenlik Bloğu" : "Security Widget");

  const copyHtml = () => {
    void navigator.clipboard?.writeText(html).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    });
  };

  return (
    <div className="my-2 space-y-1.5" data-testid="copilot-widget-card">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span
          className="text-[12px] truncate"
          style={{ color: "var(--muted)", fontWeight: 500 }}
        >
          {label}
        </span>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={copyHtml}
            className="inline-flex items-center justify-center w-5 h-5 rounded-[5px] border-0 bg-transparent cursor-pointer"
            style={{ color: "var(--muted)" }}
            aria-label={resolvedLang === "tr" ? "HTML Kopyala" : "Copy HTML"}
            title={resolvedLang === "tr" ? "HTML Kopyala" : "Copy HTML"}
          >
            {copied ? <Check className="w-3 h-3" style={{ color: "var(--safe)" }} /> : <Copy className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center justify-center w-5 h-5 rounded-[5px] border-0 bg-transparent cursor-pointer"
            style={{ color: "var(--muted)" }}
            aria-label={expanded ? "Compact widget" : "Expand widget"}
            title={expanded ? (resolvedLang === "tr" ? "Daralt" : "Compact") : (resolvedLang === "tr" ? "Genişlet" : "Expand")}
          >
            {expanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          </button>
        </div>
      </div>

      <iframe
        sandbox=""
        srcDoc={srcDoc}
        title={label}
        className="w-full border-0 block"
        style={{
          height: `${frameHeight}px`,
          transition: "height 160ms var(--ease-out)",
          background: "transparent",
        }}
      />
    </div>
  );
}
