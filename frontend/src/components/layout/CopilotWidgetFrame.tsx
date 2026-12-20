import { useEffect, useMemo, useRef, useState } from "react";
import { IconButton, Text } from "@astryxdesign/core";
import { Check, Code2, Copy, Eye, Maximize2, Minimize2 } from "lucide-react";
import { useApp } from "../../lib/theme";

const THEME_VARS: Record<"light" | "dark", Record<string, string>> = {
  light: {
    "--bg": "#ffffff",
    "--surface": "#f7f7f8",
    "--subtle": "#f1f2f4",
    "--border": "rgba(0, 0, 0, 0.085)",
    "--fg": "#141416",
    "--muted": "#52525b",
    "--accent": "#0066cc",
    "--safe": "#166534",
    "--safe-bg": "rgba(22, 163, 74, 0.11)",
    "--caution": "#92400e",
    "--caution-bg": "rgba(217, 119, 6, 0.12)",
    "--high": "#c2410c",
    "--high-bg": "rgba(234, 88, 12, 0.12)",
    "--critical": "#b91c1c",
    "--critical-bg": "rgba(220, 38, 38, 0.10)",
    "--color-background-card": "#ffffff",
    "--color-background-surface": "#f7f7f8",
    "--color-text-primary": "#141416",
    "--color-text-secondary": "#52525b",
    "--color-border": "rgba(0, 0, 0, 0.085)",
  },
  dark: {
    "--bg": "#000000",
    "--surface": "#0c0c0f",
    "--subtle": "#131317",
    "--border": "rgba(255, 255, 255, 0.10)",
    "--fg": "#f5f5f7",
    "--muted": "#a1a1aa",
    "--accent": "#0a84ff",
    "--safe": "#4ade80",
    "--safe-bg": "rgba(48, 209, 88, 0.15)",
    "--caution": "#fbbf24",
    "--caution-bg": "rgba(251, 191, 36, 0.15)",
    "--high": "#fb923c",
    "--high-bg": "rgba(251, 146, 60, 0.15)",
    "--critical": "#f87171",
    "--critical-bg": "rgba(248, 113, 113, 0.15)",
    "--color-background-card": "#131317",
    "--color-background-surface": "#0c0c0f",
    "--color-text-primary": "#f5f5f7",
    "--color-text-secondary": "#a1a1aa",
    "--color-border": "rgba(255, 255, 255, 0.10)",
  },
};

export function sanitizeWidgetHtml(raw: string): string {
  return raw
    .replace(/<\/?(?:iframe|object|embed|form|link|meta|base)[^>]*>/gi, "")
    .replace(/<script\b[^>]*\bsrc\s*=[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/\bsrc\s*=\s*(?:"https?:[^"]*"|'https?:[^']*'|https?:[^\s>]+)/gi, "")
    .replace(/(?:javascript|vbscript)\s*:/gi, "")
    .replace(/@(?:import|font-face)\b[^;]*(?:;|$)/gi, "")
    .replace(/url\s*\(\s*["']?(?!#|data:image\/)[^)]*\)/gi, "")
    .replace(/https?:\/\/[^\s"'<>)]+/gi, "")
    .replace(/\b(?:fetch\s*\(|XMLHttpRequest\b|WebSocket\b|EventSource\b|import\s*\(|window\.open\b|top\.location\b|parent\.location\b|document\.cookie\b|localStorage\b|sessionStorage\b)/gi, "/*blocked*/");
}

function buildWidgetSrcDoc(id: string, html: string, theme: "light" | "dark"): string {
  const vars = THEME_VARS[theme];
  const cssVars = Object.entries(vars)
    .map(([k, v]) => `${k}:${v};`)
    .join("");
  const safeHtml = sanitizeWidgetHtml(html);
  const safeId = JSON.stringify(id);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; connect-src 'none';" />
<style>
:root{
  ${cssVars}
  --font-sans:"Figtree",system-ui,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
  --font-mono:"JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
}
*,*::before,*::after{box-sizing:border-box;}
html,body{
  margin:0;padding:10px;background:var(--color-background-card);color:var(--color-text-primary);
  font-family:var(--font-sans);font-size:12.5px;line-height:1.45;
  -webkit-font-smoothing:antialiased;overflow-x:hidden;
}
code,pre,.mono{font-family:var(--font-mono);font-variant-numeric:tabular-nums;}
table{width:100%;border-collapse:collapse;}
svg{max-width:100%;height:auto;}
</style>
</head>
<body>
<div id="tl-root">${safeHtml}</div>
<script>
(function(){
  var wid=${safeId};
  var root=document.getElementById("tl-root")||document.body;
  function send(){
    try{
      var h=Math.ceil(Math.max(root.scrollHeight,document.body.scrollHeight)+20);
      window.parent.postMessage({type:"tl-widget-height",id:wid,height:h},"*");
    }catch(e){}
  }
  if(typeof ResizeObserver!=="undefined"){
    var ro=new ResizeObserver(send);
    ro.observe(root);
  }
  window.addEventListener("load",send);
  setTimeout(send,60);
  setTimeout(send,240);
})();
</script>
</body>
</html>`;
}

export function CopilotWidgetFrame({
  id,
  title,
  html,
}: {
  id: string;
  title: string;
  html: string;
}) {
  const { resolvedTheme, resolvedLang } = useApp();
  const [expanded, setExpanded] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [measuredHeight, setMeasuredHeight] = useState<number | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const tr = resolvedLang === "tr";

  const srcDoc = useMemo(
    () => buildWidgetSrcDoc(id, html, resolvedTheme),
    [id, html, resolvedTheme],
  );

  const estimatedHeight = useMemo(() => {
    const blocks = (html.match(/<(?:div|tr|li|path|circle|rect)\b/gi) || []).length;
    if (blocks <= 5) return 150;
    if (blocks <= 12) return 220;
    if (blocks <= 22) return 280;
    return 340;
  }, [html]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data as { type?: string; id?: string; height?: number } | null;
      if (!data || data.type !== "tl-widget-height" || data.id !== id) return;
      if (typeof data.height === "number" && Number.isFinite(data.height)) {
        setMeasuredHeight(Math.max(90, Math.min(560, Math.ceil(data.height))));
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [id]);

  const autoHeight = Math.max(90, Math.min(560, measuredHeight ?? estimatedHeight));
  const frameHeight = expanded ? Math.max(460, autoHeight) : autoHeight;
  const label = title || (tr ? "Canlı Görsel Blok" : "Interactive Widget");

  const copyHtml = () => {
    void navigator.clipboard?.writeText(html).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    });
  };

  return (
    <div
      className="my-2 min-w-0 max-w-full rounded-lg overflow-hidden border border-[var(--border)]"
      style={{ background: "var(--color-background-card)" }}
      data-testid="copilot-widget-card"
    >
      <div
        className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-[var(--border)] min-w-0"
        style={{ background: "var(--color-background-surface)" }}
      >
        <Text size="xsm" weight="medium" color="secondary" maxLines={1}>
          {label}
        </Text>
        <div className="flex items-center gap-0.5 shrink-0">
          <IconButton
            variant="ghost"
            size="sm"
            icon={showCode ? <Eye size={13} /> : <Code2 size={13} />}
            label={showCode ? (tr ? "Önizleme" : "Preview") : (tr ? "Kod" : "Code")}
            tooltip={showCode ? (tr ? "Önizleme" : "Preview") : (tr ? "Kod" : "Code")}
            onClick={() => setShowCode((v) => !v)}
            data-testid="copilot-widget-code-toggle"
          />
          <IconButton
            variant="ghost"
            size="sm"
            icon={copied ? <Check size={13} style={{ color: "var(--safe)" }} /> : <Copy size={13} />}
            label={tr ? "HTML Kopyala" : "Copy HTML"}
            tooltip={tr ? "HTML Kopyala" : "Copy HTML"}
            onClick={copyHtml}
          />
          {!showCode && (
            <IconButton
              variant="ghost"
              size="sm"
              icon={expanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              label={expanded ? (tr ? "Daralt" : "Compact") : (tr ? "Genişlet" : "Expand")}
              tooltip={expanded ? (tr ? "Daralt" : "Compact") : (tr ? "Genişlet" : "Expand")}
              onClick={() => setExpanded((v) => !v)}
            />
          )}
        </div>
      </div>

      {showCode ? (
        <pre
          className="m-0 p-3 text-[11.5px] font-mono overflow-auto mac-scroll max-h-[360px] whitespace-pre-wrap break-words"
          style={{ background: "var(--surface)", color: "var(--ink-strong)" }}
          data-testid="copilot-widget-source"
        >
          {html}
        </pre>
      ) : (
        <iframe
          ref={iframeRef}
          sandbox="allow-scripts"
          srcDoc={srcDoc}
          title={label}
          className="w-full max-w-full border-0 block"
          style={{
            height: `${frameHeight}px`,
            transition: "height 160ms var(--ease-out)",
            background: "var(--color-background-card)",
          }}
        />
      )}
    </div>
  );
}
