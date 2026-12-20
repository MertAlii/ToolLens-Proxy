import React, { useMemo, useState } from "react";
import { Check, Copy, Sparkles } from "lucide-react";
import { useApp } from "../../lib/theme";
import { CopilotWidgetFrame } from "./CopilotWidgetFrame";

type Segment =
  | { kind: "markdown"; text: string }
  | { kind: "widget"; title: string; html: string }
  | { kind: "widget_streaming"; title: string };

const WIDGET_RE =
  /```\s*(?:toollens-widget|html-widget|widget)([^\r\n]*)\r?\n([\s\S]*?)```|```\s*html[^\r\n]*\r?\n(\s*<div\s+class=["'][^"']*\btlw\b[\s\S]*?)```|<widget([^>]*)>([\s\S]*?)<\/widget>/gi;

const PARTIAL_WIDGET_RE =
  /(?:```\s*(?:toollens-widget|html-widget|widget)([^\r\n]*)\r?\n[\s\S]*$|```\s*html[^\r\n]*\r?\n\s*<div\s+class=["'][^"']*\btlw\b[\s\S]*$|<widget([^>]*)>[\s\S]*$)/i;

function extractTitleAttr(attrs: string): string {
  const m = attrs.match(/title\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  if (m) return (m[1] ?? m[2] ?? "").trim();
  return attrs.trim().replace(/^["']|["']$/g, "");
}

function splitSegments(raw: string, streaming?: boolean): Segment[] {
  const segments: Segment[] = [];
  let cursor = 0;
  WIDGET_RE.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = WIDGET_RE.exec(raw)) !== null) {
    if (match.index > cursor) {
      segments.push({ kind: "markdown", text: raw.slice(cursor, match.index) });
    }
    const attrs = (match[1] ?? match[4] ?? "").trim();
    const html = (match[2] ?? match[3] ?? match[5] ?? "").trim();
    segments.push({ kind: "widget", title: extractTitleAttr(attrs), html });
    cursor = match.index + match[0].length;
  }

  const tail = raw.slice(cursor);
  if (tail) {
    if (streaming) {
      const partial = PARTIAL_WIDGET_RE.exec(tail);
      if (partial && partial.index !== undefined) {
        if (partial.index > 0) {
          segments.push({ kind: "markdown", text: tail.slice(0, partial.index) });
        }
        const attrs = (partial[1] ?? partial[2] ?? "").trim();
        segments.push({ kind: "widget_streaming", title: extractTitleAttr(attrs) });
        return segments;
      }
    }
    segments.push({ kind: "markdown", text: tail });
  }
  return segments;
}

function renderInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*[^*\s][^*]*\*)/g;
  let last = 0;
  let idx = 0;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(text)) !== null) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**") && tok.endsWith("**")) {
      nodes.push(
        <strong key={idx++} style={{ fontWeight: 600, color: "var(--ink-strong)" }}>
          {tok.slice(2, -2)}
        </strong>,
      );
    } else if (tok.startsWith("`") && tok.endsWith("`")) {
      nodes.push(
        <code
          key={idx++}
          className="mono-num px-1 py-0.5 rounded-[5px] text-[11.5px]"
          style={{ background: "var(--bg-subtle)", color: "var(--ink-strong)" }}
        >
          {tok.slice(1, -1)}
        </code>,
      );
    } else if (tok.startsWith("[")) {
      const lm = tok.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
      if (lm) {
        nodes.push(
          <a
            key={idx++}
            href={lm[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
            style={{ color: "var(--accent-ink)" }}
          >
            {lm[1]}
          </a>,
        );
      } else {
        nodes.push(tok);
      }
    } else if (tok.startsWith("*") && tok.endsWith("*")) {
      nodes.push(<em key={idx++}>{tok.slice(1, -1)}</em>);
    } else {
      nodes.push(tok);
    }
    last = m.index + tok.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div
      className="my-2 rounded-[10px] overflow-hidden"
      style={{ background: "var(--bg-subtle)", border: "1px solid var(--border)" }}
    >
      <div
        className="px-2.5 py-1 flex items-center justify-between text-[10.5px]"
        style={{ borderBottom: "1px solid var(--border)", color: "var(--ink-muted)" }}
      >
        <span className="mono-num">{lang || "code"}</span>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(code).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1200);
            });
          }}
          className="inline-flex items-center gap-1 border-0 bg-transparent p-0 cursor-pointer"
          style={{ color: "var(--ink-muted)" }}
          aria-label="Copy code"
        >
          {copied ? <Check className="w-3 h-3" style={{ color: "var(--safe)" }} /> : <Copy className="w-3 h-3" />}
        </button>
      </div>
      <pre className="m-0 p-2.5 overflow-x-auto text-[11.5px] leading-relaxed mono-num" style={{ color: "var(--ink-strong)" }}>
        {code}
      </pre>
    </div>
  );
}

function MarkdownSection({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) {
      i++;
      continue;
    }

    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim();
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        buf.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push(<CodeBlock key={key++} lang={lang} code={buf.join("\n")} />);
      continue;
    }

    const heading = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      const cls =
        level === 1
          ? "text-[14.5px] mt-2.5 mb-1"
          : level === 2
            ? "text-[13.5px] mt-2.5 mb-1"
            : "text-[13px] mt-2 mb-0.5";
      blocks.push(
        <div key={key++} className={cls} style={{ fontWeight: 600, color: "var(--ink-strong)" }}>
          {renderInline(heading[2])}
        </div>,
      );
      i++;
      continue;
    }

    if (trimmed.startsWith("|") && i + 1 < lines.length && /^\|?[\s:-]+\|/.test(lines[i + 1].trim())) {
      const parseRow = (r: string) =>
        r
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
      const headers = parseRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      blocks.push(
        <div key={key++} className="my-2 overflow-x-auto rounded-[9px]" style={{ border: "1px solid var(--border)" }}>
          <table className="w-full border-collapse text-[11.5px]">
            <thead>
              <tr style={{ background: "var(--bg-subtle)" }}>
                {headers.map((h, ci) => (
                  <th
                    key={ci}
                    className="text-left px-2.5 py-1.5"
                    style={{ fontWeight: 600, color: "var(--ink-strong)", borderBottom: "1px solid var(--border)" }}
                  >
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, ri) => (
                <tr key={ri} style={{ borderTop: ri > 0 ? "1px solid var(--border)" : undefined }}>
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-2.5 py-1.5 align-top" style={{ color: "var(--ink-primary)" }}>
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ""));
        i++;
      }
      blocks.push(
        <ul key={key++} className="my-1.5 pl-4 space-y-1 list-disc">
          {items.map((it, li) => (
            <li key={li} className="text-[12.5px] leading-relaxed" style={{ color: "var(--ink-primary)" }}>
              {renderInline(it)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ""));
        i++;
      }
      blocks.push(
        <ol key={key++} className="my-1.5 pl-4 space-y-1 list-decimal">
          {items.map((it, li) => (
            <li key={li} className="text-[12.5px] leading-relaxed" style={{ color: "var(--ink-primary)" }}>
              {renderInline(it)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    if (trimmed.startsWith(">")) {
      const quotes: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quotes.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push(
        <blockquote
          key={key++}
          className="my-1.5 pl-2.5 text-[12.5px] leading-relaxed"
          style={{ borderLeft: "2px solid var(--border-strong)", color: "var(--ink-secondary)" }}
        >
          {renderInline(quotes.join(" "))}
        </blockquote>,
      );
      continue;
    }

    const para: string[] = [line];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,3}\s+|[-*]\s+|\d+\.\s+|```|>|\|)/.test(lines[i].trim())
    ) {
      para.push(lines[i]);
      i++;
    }
    blocks.push(
      <p key={key++} className="my-1 text-[12.5px] leading-relaxed break-words" style={{ color: "var(--ink-primary)" }}>
        {renderInline(para.join(" "))}
      </p>,
    );
  }

  return <>{blocks}</>;
}

export function CopilotMarkdown({
  msgId,
  content,
  streaming,
}: {
  msgId: string;
  content: string;
  streaming?: boolean;
}) {
  const { resolvedLang } = useApp();
  const segments = useMemo(() => splitSegments(content, streaming), [content, streaming]);

  if (!content.trim()) {
    return (
      <span className="text-[12.5px]" style={{ color: "var(--ink-muted)" }}>
        ...
      </span>
    );
  }

  return (
    <div className="space-y-1.5">
      {segments.map((seg, idx) => {
        if (seg.kind === "widget") {
          return (
            <CopilotWidgetFrame
              key={`${msgId}-w-${idx}`}
              id={`${msgId}-w-${idx}`}
              title={seg.title}
              html={seg.html}
            />
          );
        }
        if (seg.kind === "widget_streaming") {
          return (
            <div
              key={`${msgId}-ws-${idx}`}
              className="my-2 px-3 py-2 rounded-[10px] flex items-center gap-2 text-[11.5px]"
              style={{ background: "var(--bg-subtle)", border: "1px solid var(--border)", color: "var(--ink-muted)" }}
            >
              <Sparkles className="w-3.5 h-3.5 animate-pulse" style={{ color: "var(--accent-ink)" }} />
              <span>
                {seg.title || (resolvedLang === "tr" ? "Görsel güvenlik bloğu hazırlanıyor..." : "Building visual block...")}
              </span>
            </div>
          );
        }
        return <MarkdownSection key={`${msgId}-m-${idx}`} text={seg.text} />;
      })}
    </div>
  );
}
