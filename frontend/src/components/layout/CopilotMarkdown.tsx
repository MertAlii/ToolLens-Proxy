import React, { useMemo } from "react";
import { Card, Code, CodeBlock, Text } from "@astryxdesign/core";
import { Sparkles } from "lucide-react";
import { useApp } from "../../lib/theme";
import { CopilotWidgetFrame } from "./CopilotWidgetFrame";

type Segment =
  | { kind: "markdown"; text: string }
  | { kind: "widget"; title: string; html: string }
  | { kind: "widget_streaming"; title: string };

const WIDGET_RE =
  /```\s*(?:toollens-widget|html-widget|widget)([^\r\n]*)\r?\n([\s\S]*?)```|```\s*html[^\r\n]*\r?\n(\s*(?:<div\s+class=["'][^"']*\btlw\b|<!doctype\s+html|<html\b|<style\b|<svg\b|(?:(?!```)[\s\S])*?<style\b(?:(?!```)[\s\S])*?<(?:div|svg)\b)[\s\S]*?)```|<widget([^>]*)>([\s\S]*?)<\/widget>/gi;

const PARTIAL_WIDGET_RE =
  /(?:```\s*(?:toollens-widget|html-widget|widget)([^\r\n]*)\r?\n[\s\S]*$|```\s*html[^\r\n]*\r?\n\s*(?:<div\s+class=["'][^"']*\btlw\b|<!doctype\s+html|<html\b|<style\b|<svg\b)[\s\S]*$|<widget([^>]*)>[\s\S]*$)/i;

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
        <strong key={idx++} style={{ fontWeight: 600, color: "var(--color-text-primary)" }}>
          {tok.slice(2, -2)}
        </strong>,
      );
    } else if (tok.startsWith("`") && tok.endsWith("`")) {
      nodes.push(
        <span key={idx++} className="break-all">
          <Code size="inherit">{tok.slice(1, -1)}</Code>
        </span>,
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
            className="underline break-all"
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
      blocks.push(
        <div key={key++} className="my-2 min-w-0 max-w-full overflow-x-auto mac-scroll rounded-[var(--r-md)]">
          <CodeBlock
            code={buf.join("\n")}
            language={lang || "plaintext"}
            size="sm"
            width="100%"
            isWrapped
            hasCopyButton
          />
        </div>,
      );
      continue;
    }

    const heading = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      const cls =
        level === 1
          ? "text-[14.5px] mt-2.5 mb-1 min-w-0 break-words"
          : level === 2
            ? "text-[13.5px] mt-2.5 mb-1 min-w-0 break-words"
            : "text-[13px] mt-2 mb-0.5 min-w-0 break-words";
      blocks.push(
        <div key={key++} className={cls} style={{ fontWeight: 600, color: "var(--color-text-primary)" }}>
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
        <div
          key={key++}
          className="my-2 min-w-0 max-w-full overflow-x-auto mac-scroll rounded-[var(--r-md)]"
          style={{ border: "1px solid var(--border)" }}
        >
          <table className="w-full border-collapse text-[12px]">
            <thead>
              <tr style={{ background: "var(--color-background-surface)" }}>
                {headers.map((h, ci) => (
                  <th
                    key={ci}
                    className="text-left px-2.5 py-1.5 whitespace-nowrap"
                    style={{
                      fontWeight: 600,
                      color: "var(--color-text-primary)",
                      borderBottom: "1px solid var(--border)",
                    }}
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
                    <td
                      key={ci}
                      className="px-2.5 py-1.5 align-top break-words"
                      style={{ color: "var(--color-text-primary)" }}
                    >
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
        <ul key={key++} className="my-1.5 pl-4 space-y-1 list-disc min-w-0">
          {items.map((it, li) => (
            <li
              key={li}
              className="text-[12.5px] leading-relaxed break-words"
              style={{ color: "var(--color-text-primary)" }}
            >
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
        <ol key={key++} className="my-1.5 pl-4 space-y-1 list-decimal min-w-0">
          {items.map((it, li) => (
            <li
              key={li}
              className="text-[12.5px] leading-relaxed break-words"
              style={{ color: "var(--color-text-primary)" }}
            >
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
          className="my-1.5 pl-2.5 text-[12.5px] leading-relaxed min-w-0 break-words"
          style={{
            borderLeft: "2px solid var(--color-border-emphasized)",
            color: "var(--color-text-secondary)",
          }}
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
      <p
        key={key++}
        className="my-1 text-[12.5px] leading-relaxed break-words min-w-0"
        style={{ color: "var(--color-text-primary)" }}
      >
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
    return null;
  }

  return (
    <div className="space-y-1.5 min-w-0 max-w-full overflow-hidden">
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
            <Card key={`${msgId}-ws-${idx}`} variant="muted" padding={2}>
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-3.5 h-3.5 animate-pulse shrink-0" style={{ color: "var(--accent-ink)" }} />
                <Text size="xsm" color="secondary" maxLines={1}>
                  {seg.title ||
                    (resolvedLang === "tr"
                      ? "Görsel güvenlik bloğu hazırlanıyor..."
                      : "Building visual block...")}
                </Text>
              </div>
            </Card>
          );
        }
        return <MarkdownSection key={`${msgId}-m-${idx}`} text={seg.text} />;
      })}
    </div>
  );
}
