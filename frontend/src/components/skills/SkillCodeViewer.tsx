import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, FileCode2, Sparkles, X } from "lucide-react";
import { Badge, Button, Code, IconButton, Text } from "@astryxdesign/core";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import type { ProjectFileContentResponse } from "../../lib/types";
import { isSevereSeverity, syntaxColor, tokenizeLine } from "../scan/codeTokenizer";

type FileFinding = ProjectFileContentResponse["findings"][number];

export function SkillCodeViewer({
  filePath,
  itemName,
  initialLine,
  onAskAi,
  onClose,
}: {
  filePath: string;
  itemName: string;
  initialLine?: number | null;
  onAskAi: () => void;
  onClose: () => void;
}) {
  const { resolvedLang, resolvedTheme } = useApp();
  const tr = resolvedLang === "tr";
  const dark = resolvedTheme === "dark";

  const [fileData, setFileData] = useState<ProjectFileContentResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [highlightLine, setHighlightLine] = useState<number | null>(initialLine ?? null);
  const lineRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    lineRefs.current = {};
    api
      .getSkillFile(filePath)
      .then((res) => {
        if (!active) return;
        setFileData(res);
        if (!initialLine) {
          const firstLine = res.findings.find((f) => typeof f.line === "number" && f.line > 0)?.line ?? null;
          setHighlightLine(firstLine);
        }
      })
      .catch((err) => {
        if (!active) return;
        setFileData(null);
        setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filePath, initialLine]);

  useEffect(() => {
    if (initialLine && initialLine > 0) setHighlightLine(initialLine);
  }, [initialLine]);

  useEffect(() => {
    if (fileData && highlightLine) {
      lineRefs.current[highlightLine]?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }, [fileData, highlightLine]);

  const findingsByLine = useMemo(() => {
    const map = new Map<number, FileFinding[]>();
    for (const f of fileData?.findings ?? []) {
      const ln = typeof f.line === "number" && f.line > 0 ? f.line : 0;
      if (ln) map.set(ln, [...(map.get(ln) ?? []), f]);
    }
    return map;
  }, [fileData]);

  const jumpPills = useMemo(() => {
    const out: Array<{ line: number; ruleId: string; severe: boolean }> = [];
    const seen = new Set<string>();
    for (const f of fileData?.findings ?? []) {
      if (typeof f.line !== "number" || f.line <= 0) continue;
      const key = `${f.line}:${f.rule_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ line: f.line, ruleId: f.rule_id, severe: isSevereSeverity(f.severity) });
    }
    return out.sort((a, b) => a.line - b.line);
  }, [fileData]);

  const lines = fileData ? fileData.content.split(/\r?\n/) : [];
  const fileFindingsNoLine = (fileData?.findings ?? []).filter((f) => !f.line || f.line <= 0);

  return (
    <div
      className="rounded-[var(--r-md)] border border-[var(--border-strong)] overflow-hidden min-w-0"
      style={{ background: "var(--color-background-card)" }}
      data-testid="skill-code-viewer"
    >
      <div
        className="px-3 py-2 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2"
        style={{ background: "var(--surface)" }}
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <FileCode2 className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--muted)" }} />
          <Code color="primary" size="inherit" className="truncate max-w-[260px]">
            {itemName}
          </Code>
          {fileData && (
            <>
              <Badge variant="neutral" label={fileData.language || "text"} />
              <Text type="supporting" color="secondary" hasTabularNumbers>
                {fileData.line_count} {tr ? "satır" : "lines"}
              </Text>
              {fileData.truncated && <Badge variant="warning" label={tr ? "Kısaltıldı" : "Truncated"} />}
            </>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            icon={<Sparkles className="w-3.5 h-3.5" />}
            label={tr ? "Copilot'a Sor" : "Ask Copilot"}
            onClick={onAskAi}
          />
          <IconButton
            variant="ghost"
            size="sm"
            icon={<X className="w-3.5 h-3.5" />}
            label={tr ? "Kodu kapat" : "Close code viewer"}
            tooltip={tr ? "Kapat" : "Close"}
            onClick={onClose}
          />
        </div>
      </div>

      {jumpPills.length > 0 && (
        <div
          className="px-3 py-1.5 border-b border-[var(--border)] flex flex-wrap items-center gap-1.5"
          style={{ background: "var(--surface)" }}
        >
          <Text type="supporting" color="secondary" className="text-[11px] mr-1">
            {tr ? "Bulgulara git:" : "Jump to finding:"}
          </Text>
          {jumpPills.map((p, i) => (
            <button
              key={`${p.line}-${p.ruleId}-${i}`}
              type="button"
              onClick={() => {
                setHighlightLine(p.line);
                lineRefs.current[p.line]?.scrollIntoView({ block: "center", behavior: "smooth" });
              }}
              className="px-2 py-0.5 rounded-[var(--r-xs)] border font-mono text-[11px] tabular-num cursor-pointer"
              style={{
                borderColor: p.severe ? "var(--critical)" : "var(--border-strong)",
                background: highlightLine === p.line ? "var(--color-background-card)" : "transparent",
                color: p.severe ? "var(--critical)" : "var(--color-text-primary)",
              }}
            >
              {tr ? "Satır" : "Line"} {p.line}
              {p.ruleId ? ` · ${p.ruleId}` : ""}
            </button>
          ))}
        </div>
      )}

      <div className="max-h-[420px] overflow-auto mac-scroll" style={{ background: "var(--code-surface)" }}>
        {loading ? (
          <div className="p-6 text-center">
            <Text type="supporting" color="secondary">
              {tr ? "Dosya okunuyor…" : "Reading file…"}
            </Text>
          </div>
        ) : error ? (
          <div className="p-6 text-center">
            <Text type="supporting" style={{ color: "var(--critical)" }}>
              {error}
            </Text>
          </div>
        ) : !fileData ? null : (
          <div className="font-mono text-[12px] leading-[1.6] min-w-max py-2">
            {fileFindingsNoLine.length > 0 && (
              <div
                className="mx-3 mb-2 rounded-md border px-3 py-2 space-y-1"
                style={{ borderColor: "var(--border-strong)", background: "var(--surface)" }}
              >
                {fileFindingsNoLine.map((f, i) => (
                  <div key={i} className="flex items-center gap-2 text-[11.5px] font-sans">
                    <AlertTriangle
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: isSevereSeverity(f.severity) ? "var(--critical)" : "var(--caution)" }}
                    />
                    <span className="font-semibold">{f.rule_id}</span>
                    {f.owasp_mcp && <Badge variant="info" label={f.owasp_mcp} />}
                    <span className="truncate">{tr && f.title_tr ? f.title_tr : f.title}</span>
                  </div>
                ))}
              </div>
            )}
            {lines.map((line, idx) => {
              const ln = idx + 1;
              const hits = findingsByLine.get(ln) ?? [];
              const hasSevere = hits.some((f) => isSevereSeverity(f.severity));
              const isTarget = highlightLine === ln;
              const rowBg = hits.length
                ? hasSevere
                  ? dark ? "rgba(248,113,113,0.14)" : "rgba(220,38,38,0.08)"
                  : dark ? "rgba(251,191,36,0.14)" : "rgba(217,119,6,0.09)"
                : isTarget
                  ? dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)"
                  : "transparent";
              const borderLeftColor = hits.length
                ? hasSevere ? "var(--critical)" : "var(--caution)"
                : isTarget ? "var(--border-strong)" : "transparent";
              return (
                <div key={ln} ref={(el) => { lineRefs.current[ln] = el; }} data-line={ln}>
                  <div className="flex items-start pr-4" style={{ background: rowBg, borderLeft: `3px solid ${borderLeftColor}` }}>
                    <span className="w-12 shrink-0 select-none text-right pr-3 tabular-num" style={{ color: "var(--muted)" }}>
                      {ln}
                    </span>
                    <span className="whitespace-pre">
                      {line.length === 0
                        ? " "
                        : tokenizeLine(line).map((tok, ti) => (
                            <span key={ti} style={{ color: syntaxColor(tok.kind) }}>
                              {tok.text}
                            </span>
                          ))}
                    </span>
                  </div>
                  {hits.map((f, fi) => (
                    <div
                      key={fi}
                      className="ml-12 mr-3 my-1 px-3 py-1.5 rounded-md border text-[11.5px] font-sans flex flex-wrap items-center gap-2"
                      style={{
                        background: "var(--code-inline-card)",
                        borderColor: isSevereSeverity(f.severity) ? "var(--critical)" : "var(--caution)",
                        color: "var(--ink-strong)",
                      }}
                    >
                      <AlertTriangle
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: isSevereSeverity(f.severity) ? "var(--critical)" : "var(--caution)" }}
                      />
                      <span className="font-semibold">{f.rule_id}</span>
                      {f.owasp_mcp && <Badge variant="info" label={f.owasp_mcp} />}
                      <span>{tr && f.title_tr ? f.title_tr : f.title}</span>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
