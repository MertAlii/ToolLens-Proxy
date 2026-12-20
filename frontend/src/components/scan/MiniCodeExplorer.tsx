import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, FileCode2, FileJson, FileText, FolderOpen, PanelLeftClose, PanelLeftOpen, Search, Sparkles } from "lucide-react";
import { Badge, Button, Code, EmptyState, Text, TextInput } from "@astryxdesign/core";
import { api } from "../../lib/api";
import { useApp } from "../../lib/theme";
import type { ProjectFileContentResponse, ProjectFileEntry, ProjectFilesResponse } from "../../lib/types";

type FileFinding = ProjectFileContentResponse["findings"][number];
const KEYWORD_RE = /\b(async|await|break|case|catch|class|const|continue|def|default|elif|else|enum|export|false|finally|for|from|function|if|import|in|interface|let|new|None|null|return|self|struct|switch|throw|true|True|False|try|type|typeof|undefined|var|while|with|yield)\b/;
const TOKEN_RE = /(\/\/.*$|#.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

function tokenizeLine(line: string): Array<{ text: string; kind: "plain" | "comment" | "string" | "keyword" | "number" }> {
  const out: Array<{ text: string; kind: "plain" | "comment" | "string" | "keyword" | "number" }> = [];
  TOKEN_RE.lastIndex = 0;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = TOKEN_RE.exec(line)) !== null) {
    if (m.index > last) out.push({ text: line.slice(last, m.index), kind: "plain" });
    const tok = m[0];
    const kind = tok.startsWith("//") || tok.startsWith("#") ? "comment"
      : tok.startsWith('"') || tok.startsWith("'") || tok.startsWith("`") ? "string"
        : /^\d/.test(tok) ? "number"
          : KEYWORD_RE.test(tok) && tok.match(KEYWORD_RE)?.[0] === tok ? "keyword" : "plain";
    out.push({ text: tok, kind });
    last = m.index + tok.length;
  }
  if (last < line.length) out.push({ text: line.slice(last), kind: "plain" });
  return out;
}

const fileIcon = (ext: string) => {
  const e = ext.toLowerCase();
  if (e === ".json" || e === ".yaml" || e === ".yml" || e === ".toml") return <FileJson className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--muted)" }} />;
  if (e === ".md" || e === ".txt" || e === ".rst") return <FileText className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--muted)" }} />;
  return <FileCode2 className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--muted)" }} />;
};
const isSevere = (sev?: string | null) => ["critical", "high"].includes((sev || "").toLowerCase());
const normPath = (p: string) => p.replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();

export function MiniCodeExplorer({
  projectId, projectName, initialTarget, onFilesMeta,
}: {
  projectId: string;
  projectName: string;
  initialTarget?: { path: string; line?: number | null; nonce: number } | null;
  onFilesMeta?: (meta: { available: boolean; count: number; rootKind?: string }) => void;
}) {
  const { resolvedLang, resolvedTheme, openAiWithContext } = useApp();
  const tr = resolvedLang === "tr";
  const dark = resolvedTheme === "dark";

  const [meta, setMeta] = useState<ProjectFilesResponse | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [treeOpen, setTreeOpen] = useState(true);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [fileData, setFileData] = useState<ProjectFileContentResponse | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [highlightLine, setHighlightLine] = useState<number | null>(null);
  const lineRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    let active = true;
    setLoadingList(true); setListError(null);
    api.getProjectFiles(projectId)
      .then((res) => {
        if (!active) return;
        setMeta(res);
        onFilesMeta?.({ available: Boolean(res.available), count: res.files?.length ?? 0, rootKind: res.root_kind });
        if (res.files?.length && !selectedPath) {
          setSelectedPath((res.files.find((f) => f.findings_count > 0) ?? res.files[0]).path);
        }
      })
      .catch((err) => {
        if (!active) return;
        setListError(err instanceof Error ? err.message : String(err));
        onFilesMeta?.({ available: false, count: 0, rootKind: "none" });
      })
      .finally(() => { if (active) setLoadingList(false); });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  useEffect(() => {
    if (!initialTarget || !meta?.files?.length) return;
    const needle = normPath(initialTarget.path);
    const hit = meta.files.find((f) => normPath(f.path) === needle)
      ?? meta.files.find((f) => needle.endsWith(normPath(f.path)) || normPath(f.path).endsWith(needle));
    if (hit) { setSelectedPath(hit.path); setHighlightLine(initialTarget.line ?? null); }
  }, [initialTarget, meta]);

  useEffect(() => {
    if (!selectedPath) return;
    let active = true;
    setLoadingFile(true); setFileError(null); lineRefs.current = {};
    api.getProjectFile(projectId, selectedPath)
      .then((res) => { if (active) setFileData(res); })
      .catch((err) => { if (active) { setFileData(null); setFileError(err instanceof Error ? err.message : String(err)); } })
      .finally(() => { if (active) setLoadingFile(false); });
    return () => { active = false; };
  }, [projectId, selectedPath]);

  useEffect(() => {
    if (fileData && highlightLine) lineRefs.current[highlightLine]?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [fileData, highlightLine]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, ProjectFileEntry[]>();
    for (const f of (meta?.files ?? []).filter((x) => !q || x.path.toLowerCase().includes(q) || x.name.toLowerCase().includes(q))) {
      const dir = f.dir || ".";
      map.set(dir, [...(map.get(dir) ?? []), f]);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [meta, query]);

  const findingsByLine = useMemo(() => {
    const map = new Map<number, FileFinding[]>();
    for (const f of fileData?.findings ?? []) {
      const ln = typeof f.line === "number" && f.line > 0 ? f.line : 0;
      if (ln) map.set(ln, [...(map.get(ln) ?? []), f]);
    }
    return map;
  }, [fileData]);

  const syntaxColor = (kind: "plain" | "comment" | "string" | "keyword" | "number") =>
    kind === "comment" ? (dark ? "#71717a" : "#6b7280")
      : kind === "string" ? (dark ? "#86efac" : "#15803d")
        : kind === "keyword" ? (dark ? "#93c5fd" : "#1d4ed8")
          : kind === "number" ? (dark ? "#fdba74" : "#b45309") : "var(--ink-strong)";

  const askCopilotFile = () => {
    if (!fileData) return;
    openAiWithContext(
      {
        page: "project-file", title: `${projectName} / ${fileData.path}`, target: fileData.path, project_id: projectId,
        summary: `language=${fileData.language}, lines=${fileData.line_count}, findings=${fileData.findings.length}`,
        data: { path: fileData.path, findings: fileData.findings, snippet: fileData.content.slice(0, 4000) },
      },
      tr ? `${fileData.path} dosyasını güvenlik açısından incele ve tespit edilen riskler için düzeltme öner.` : `Review ${fileData.path} for security risks and suggest concrete fixes.`,
    );
  };

  if (loadingList) {
    return (
      <div className="rounded-lg border border-[var(--border)] p-8 text-center" style={{ background: "var(--color-background-card)" }}>
        <Text type="supporting" color="secondary">{tr ? "Dosya ağacı yükleniyor…" : "Loading file tree…"}</Text>
      </div>
    );
  }
  if (listError || !meta?.available || !(meta.files?.length)) {
    return (
      <div className="rounded-lg border border-[var(--border)] p-6" style={{ background: "var(--color-background-card)" }} data-testid="mini-ide-empty">
        <EmptyState
          isCompact
          icon={<FolderOpen className="w-7 h-7 text-[var(--muted)]" />}
          title={tr ? "Kaynak dosya bulunamadı" : "No browsable source files"}
          description={listError || (tr
            ? "Bu proje uzak HTTP/SSE veya önbelleksiz stdio hedefi olduğu için yerel kaynak kodu görüntülenemiyor."
            : "This target is a remote HTTP/SSE or uncached stdio endpoint without local source files.")}
        />
      </div>
    );
  }

  const lines = fileData ? fileData.content.split(/\r?\n/) : [];
  const fileFindingsNoLine = (fileData?.findings ?? []).filter((f) => !f.line || f.line <= 0);

  return (
    <div
      className="rounded-lg border border-[var(--border)] overflow-hidden flex flex-col md:flex-row min-h-[460px] max-h-[680px]"
      style={{ background: "var(--color-background-card)" }}
      data-testid="mini-code-explorer"
    >
      {treeOpen && (
        <aside className="w-full md:w-[260px] shrink-0 border-b md:border-b-0 md:border-r border-[var(--border)] flex flex-col min-h-0" style={{ background: "var(--surface)" }}>
          <div className="p-2.5 border-b border-[var(--border)] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <FolderOpen className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--muted)" }} />
                <Text type="label" color="primary" className="truncate">{meta.root_label || projectName}</Text>
              </div>
              <button type="button" className="p-1 rounded hover:bg-[var(--card)] md:hidden" aria-label={tr ? "Dosya ağacını gizle" : "Hide file tree"} onClick={() => setTreeOpen(false)}>
                <PanelLeftClose className="w-3.5 h-3.5" style={{ color: "var(--muted)" }} />
              </button>
            </div>
            <TextInput type="search" size="sm" label={tr ? "Dosya ara" : "Search files"} isLabelHidden startIcon="search" hasClear value={query} onChange={setQuery} placeholder={tr ? "Dosya ara…" : "Filter files…"} />
          </div>
          <div className="flex-1 overflow-y-auto mac-scroll p-2 space-y-2 max-h-[220px] md:max-h-none">
            {grouped.length === 0 ? (
              <div className="p-3 text-center">
                <Search className="w-4 h-4 mx-auto mb-1" style={{ color: "var(--muted)" }} />
                <Text type="supporting" color="secondary">{tr ? "Eşleşen dosya yok" : "No matching files"}</Text>
              </div>
            ) : grouped.map(([dir, entries]) => (
              <div key={dir} className="space-y-0.5">
                <div className="px-2 py-0.5 text-[11px] font-medium truncate" style={{ color: "var(--muted)" }}>{dir === "." ? "/" : dir}</div>
                {entries.map((entry) => {
                  const active = selectedPath === entry.path;
                  const severe = isSevere(entry.max_severity);
                  return (
                    <button
                      key={entry.path}
                      type="button"
                      onClick={() => { setSelectedPath(entry.path); setHighlightLine(null); }}
                      className="w-full px-2 py-1.5 rounded-md flex items-center justify-between gap-2 text-left text-[12px] transition-colors duration-150 border"
                      style={{
                        background: active ? "var(--color-background-card)" : "transparent",
                        borderColor: active ? "var(--border-strong)" : "transparent",
                        color: active ? "var(--ink-strong)" : "var(--ink)",
                      }}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">{fileIcon(entry.ext)}<span className="truncate">{entry.name}</span></span>
                      {entry.findings_count > 0 && (
                        <span className="inline-flex items-center gap-1 shrink-0 text-[10.5px] font-mono tabular-num" style={{ color: severe ? "var(--critical)" : "var(--caution)" }}>
                          <span className="w-1.5 h-1.5 rounded-full" style={{ background: severe ? "var(--critical)" : "var(--caution)" }} />
                          {entry.findings_count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </aside>
      )}

      <section className="flex-1 flex flex-col min-w-0 min-h-0">
        <div className="px-3 py-2 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2" style={{ background: "var(--surface)" }}>
          <div className="flex items-center gap-2 min-w-0">
            {!treeOpen && (
              <button type="button" className="p-1 rounded border border-[var(--border)]" aria-label={tr ? "Dosya ağacını göster" : "Show file tree"} onClick={() => setTreeOpen(true)}>
                <PanelLeftOpen className="w-3.5 h-3.5" style={{ color: "var(--muted)" }} />
              </button>
            )}
            <Code color="primary" size="inherit" className="truncate max-w-[340px]">{selectedPath || "—"}</Code>
            {fileData && (
              <>
                <Badge variant="neutral" label={fileData.language || "text"} />
                <Text type="supporting" color="secondary" hasTabularNumbers>{fileData.line_count} {tr ? "satır" : "lines"}</Text>
                {fileData.truncated && <Badge variant="warning" label={tr ? "Kısaltıldı" : "Truncated"} />}
              </>
            )}
          </div>
          {fileData && <Button variant="secondary" size="sm" icon={<Sparkles className="w-3.5 h-3.5" />} label={tr ? "Copilot'a Sor" : "Ask Copilot"} onClick={askCopilotFile} />}
        </div>

        <div className="flex-1 overflow-auto mac-scroll" style={{ background: dark ? "#050507" : "#fafafa" }}>
          {loadingFile ? (
            <div className="p-6 text-center"><Text type="supporting" color="secondary">{tr ? "Dosya okunuyor…" : "Reading file…"}</Text></div>
          ) : fileError ? (
            <div className="p-6 text-center"><Text type="supporting" style={{ color: "var(--critical)" }}>{fileError}</Text></div>
          ) : !fileData ? (
            <div className="p-6 text-center"><Text type="supporting" color="secondary">{tr ? "Sol panelden bir dosya seçin." : "Select a file from the left tree."}</Text></div>
          ) : (
            <div className="font-mono text-[12px] leading-[1.6] min-w-max py-2">
              {fileFindingsNoLine.length > 0 && (
                <div className="mx-3 mb-2 rounded-md border px-3 py-2 space-y-1" style={{ borderColor: "var(--border-strong)", background: "var(--surface)" }}>
                  {fileFindingsNoLine.map((f, i) => (
                    <div key={i} className="flex items-center gap-2 text-[11.5px] font-sans">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" style={{ color: isSevere(f.severity) ? "var(--critical)" : "var(--caution)" }} />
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
                const hasSevere = hits.some((f) => isSevere(f.severity));
                const isTarget = highlightLine === ln;
                const rowBg = hits.length
                  ? hasSevere ? (dark ? "rgba(248,113,113,0.14)" : "rgba(220,38,38,0.08)") : (dark ? "rgba(251,191,36,0.14)" : "rgba(217,119,6,0.09)")
                  : isTarget ? (dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)") : "transparent";
                const borderLeftColor = hits.length ? (hasSevere ? "var(--critical)" : "var(--caution)") : isTarget ? "var(--border-strong)" : "transparent";
                return (
                  <div key={ln} ref={(el) => { lineRefs.current[ln] = el; }}>
                    <div className="flex items-start pr-4" style={{ background: rowBg, borderLeft: `3px solid ${borderLeftColor}` }}>
                      <span className="w-12 shrink-0 select-none text-right pr-3 tabular-num" style={{ color: "var(--muted)" }}>{ln}</span>
                      <span className="whitespace-pre">{line.length === 0 ? " " : tokenizeLine(line).map((tok, ti) => <span key={ti} style={{ color: syntaxColor(tok.kind) }}>{tok.text}</span>)}</span>
                    </div>
                    {hits.map((f, fi) => (
                      <div key={fi} className="ml-12 mr-3 my-1 px-3 py-1.5 rounded-md border text-[11.5px] font-sans flex flex-wrap items-center gap-2" style={{ background: dark ? "#141418" : "#ffffff", borderColor: isSevere(f.severity) ? "var(--critical)" : "var(--caution)", color: "var(--ink-strong)" }}>
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" style={{ color: isSevere(f.severity) ? "var(--critical)" : "var(--caution)" }} />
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
      </section>
    </div>
  );
}
