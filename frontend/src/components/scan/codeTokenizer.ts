export type CodeTokenKind = "plain" | "comment" | "string" | "keyword" | "number";

export interface CodeToken {
  text: string;
  kind: CodeTokenKind;
}

const KEYWORD_RE = /\b(async|await|break|case|catch|class|const|continue|def|default|elif|else|enum|export|false|finally|for|from|function|if|import|in|interface|let|new|None|null|return|self|struct|switch|throw|true|True|False|try|type|typeof|undefined|var|while|with|yield)\b/;
const TOKEN_RE = /(\/\/.*$|#.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

export function tokenizeLine(line: string): CodeToken[] {
  const out: CodeToken[] = [];
  TOKEN_RE.lastIndex = 0;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = TOKEN_RE.exec(line)) !== null) {
    if (m.index > last) out.push({ text: line.slice(last, m.index), kind: "plain" });
    const tok = m[0];
    const kind: CodeTokenKind = tok.startsWith("//") || tok.startsWith("#") ? "comment"
      : tok.startsWith('"') || tok.startsWith("'") || tok.startsWith("`") ? "string"
        : /^\d/.test(tok) ? "number"
          : KEYWORD_RE.test(tok) && tok.match(KEYWORD_RE)?.[0] === tok ? "keyword" : "plain";
    out.push({ text: tok, kind });
    last = m.index + tok.length;
  }
  if (last < line.length) out.push({ text: line.slice(last), kind: "plain" });
  return out;
}

export function syntaxColor(kind: CodeTokenKind): string {
  return kind === "comment" ? "var(--syntax-comment)"
    : kind === "string" ? "var(--syntax-string)"
      : kind === "keyword" ? "var(--syntax-keyword)"
        : kind === "number" ? "var(--syntax-number)" : "var(--ink-strong)";
}

export function isSevereSeverity(sev?: string | null): boolean {
  return ["critical", "high"].includes((sev || "").toLowerCase());
}
