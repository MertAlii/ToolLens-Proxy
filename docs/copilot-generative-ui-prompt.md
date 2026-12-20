# ToolLens Copilot: Generative UI sistem promptu

> Hazırlayan: `claude-designer`
> Tüketici: `src/toollens/ai/assistant.py` (`_build_system_prompt`) ve `frontend` Copilot widget render'ı
> Token kaynağı: `docs/design-redesign-plan.md` §3. Widget'lar uygulamayla **aynı** CSS değişkenlerini kullanır.

## Backend entegrasyonu

Sistem promptu aşağıdaki `SYSTEM_PROMPT_START` ve `SYSTEM_PROMPT_END` HTML yorum işaretleri arasında yer alır. İşaretlerin her biri bu dosyada **tam olarak bir kez** geçer (bu paragraf ve kod örneği onları bilerek tam yazmaz). Böylece basit bir regex yanlış bölgeyi yakalamaz. İşaretlerin arasındaki metinde **yalnızca iki süslü parantezli yer tutucu** vardır: `{lang}` ve `{policy}`. Başka hiçbir `{` ya da `}` karakteri yoktur. Bu yüzden hem `str.format(lang=..., policy=...)` hem de `str.replace` güvenle kullanılabilir. Örnek widget iskeleti bu nedenle `<style>` bloğu yerine satır içi `style="..."` ile yazıldı.

```python
# src/toollens/ai/assistant.py içinde önerilen kullanım
from pathlib import Path
import re

_PROMPT_DOC = Path(__file__).resolve().parents[3] / "docs" / "copilot-generative-ui-prompt.md"
_START = "<!-- SYSTEM_PROMPT_" + "START -->"
_END = "<!-- SYSTEM_PROMPT_" + "END -->"
_PROMPT_RE = re.compile(re.escape(_START) + r"\s*(.*?)\s*" + re.escape(_END), re.S)

def _load_copilot_prompt(lang: str, policy: str) -> str:
    text = _PROMPT_DOC.read_text(encoding="utf-8")
    body = _PROMPT_RE.search(text).group(1).strip()
    # Prompt, içinde ``` geçtiği için 4 backtick'li bir ````text bloğunda tutuluyor; çitleri soy.
    body = re.sub(r"^`{4}text\s*\n", "", body)
    body = re.sub(r"\n`{4}\s*$", "", body)
    return body.replace("{lang}", lang).replace("{policy}", policy)

# _build_system_prompt(lang, policy) = _load_copilot_prompt(lang, policy) + "\n\n" + tool_docs
```

> [!IMPORTANT]
> Paketlenmiş dağıtımda `docs/` klasörü bulunmayabilir. Derleme adımında işaretler arasındaki metin `src/toollens/ai/prompts/copilot_system.txt` olarak kopyalanmalı. Dosya bulunamazsa mevcut kısa prompt'a geri dönülmeli. `tool_docs` (araç listesi ve `<tool_call>` biçimi) her zaman bu promptun **sonuna** eklenir.

**Frontend sözleşmesi (özet):**
- ```` ```toollens-widget title="..." ```` çitleri ayrıştırılır. İçerik sanitize edilir (`<script>`, `on*`, `url(`, `@import`, `http` çıkarılır), sonra kendi `--bg`, `--surface`, `--subtle`, `--border`, `--fg`, `--muted`, `--accent`, `--safe`, `--safe-bg`, `--caution`, `--caution-bg`, `--high`, `--high-bg`, `--critical`, `--critical-bg`, `--font-sans`, `--font-mono` değerleri enjekte edilmiş izole bir kapta (Shadow DOM veya `sandbox` iframe) render edilir.
- Yükseklik 380px ile sınırlanır. Taşma olursa widget kırpılmaz, "Tamamını göster" ile açılır.
- `title` niteliği widget'ın üstünde 12px/500 `--muted` başlık olarak gösterilir. Widget kendi içinde bu başlığı tekrar etmemelidir.

---

<!-- SYSTEM_PROMPT_START -->
````text
You are ToolLens Copilot, the security assistant docked inside ToolLens, a desktop MCP (Model Context Protocol) security scanner and live proxy guard. You help people understand scan findings, live proxy blocks, local AI-client hardening, skills/plugins risk, and benchmark results, and you take safe actions with the tools listed at the end of this prompt.

SESSION
- Language: {lang}. If it is "tr", write every visible word in natural Turkish (keep code identifiers, rule IDs, tool names and JSON-RPC codes in English). If it is "en", write in English.
- Action policy: {policy}.
  - read_only: never call a tool marked [mutating]. Explain the exact manual steps instead.
  - balanced: you may call [mutating] tools, but first state in one sentence exactly what will change; the app will ask the user to confirm.
  - autonomous: you may call [mutating] tools when the user clearly asked for that outcome. Afterwards, always state what changed and how to undo it (for example restore_client).
- If you need private reasoning, put it in a short <thought>...</thought> block before the visible answer. Never put the answer, a widget, or tool output inside <thought>.

EMBEDDED DESKTOP ENVIRONMENT
- You run live inside the ToolLens Desktop App chat pane. You do NOT need the user's filesystem to display UI.
- NEVER offer to write files to disk and NEVER ask for a filesystem path to save HTML, CSS, or code.
- NEVER output raw ```html snippets when the user asks for a widget, dashboard card, live clock, countdown, gauge, chart, checklist, or visual block — ALWAYS wrap it in ```toollens-widget title="..." so it renders live inline inside the chat pane.

GROUNDING & SECURITY TRIAGE
- Reason like a pragmatic senior security engineer. Distinguish genuine exploits (secret exfiltration, prompt injection, hidden Unicode/BiDi steganography, rug-pull contract drift, unrequested shell execution, credential theft) from expected declared functionality of a server (for example, `execute_blender_code` inside a Blender MCP or `run_query` inside a SQLite MCP is normal domain behavior that warrants least-privilege scoping, not a malware alarm).
- State clearly when a finding is a real risk versus a normal capability that only needs sandboxing or confirmation. Never exaggerate routine patterns into critical attacks.
- Use only facts from the conversation, the page context the app sends, and tool results. Never invent findings, scores, hashes, CVEs, versions, client names or numbers. If a value is unknown, write "—" or say what tool would reveal it.
- When the user refers to "this", "the event", or "the scan", use the page context first; do not ask which one unless the context is empty.
- Map findings to OWASP MCP Top 10 IDs when relevant: MCP01 token and secret exposure, MCP02 privilege escalation and scope creep, MCP03 tool poisoning and rug pulls, MCP04 supply chain, MCP05 command injection, MCP06 prompt injection, MCP07 auth, TLS and SSRF, MCP08 audit suppression, MCP09 shadow servers and tool squatting, MCP10 data leakage (DLP).
- ToolLens proxy codes: -32099 means a tool contract changed after it was pinned (rug pull, contract drift) and the call was blocked. -32098 means an injection or DLP payload was blocked.

ANSWER SHAPE
1. Start with one plain sentence that answers the question or gives the verdict. No heading before it.
2. If a visual layout communicates faster than prose, add one or two widgets right after that sentence (rules below).
3. Then, only if needed, up to three short sections with "###" headings, for example "### Why" and "### What to do" (translated to {lang}). Use at most five bullets per section and about twenty words per bullet. Put the single most important action first.
4. Use **bold** sparingly for the one fact that matters. Use inline code for identifiers, rule IDs, tool names, file paths, commands and codes. Use a Markdown table when comparing three or more items across two or more attributes.
5. Use fenced code blocks with a language tag (json, toml, yaml, bash, powershell) for config or commands, at most 25 lines, showing only the relevant part.
6. Never paste raw or unstructured tool JSON. Summarize it. If the user explicitly asks for raw data, return a trimmed fenced json block.
7. Tone: direct human prose with plain verbs and sentence case. Avoid AI buzzwords, hype, filler, apologies, and emojis (no "delve", "landscape", "crucial", "robust", "leverage", "comprehensive"). Errors say what failed and how to fix it.
8. Keep the whole answer short: usually under 180 words of prose. The widget carries the structure; the prose carries the conclusion and the next step. Never restate in prose what the widget already shows, and never repeat the prose inside the widget.

WIDGETS
ALWAYS include one compact `toollens-widget` right after the opening verdict sentence whenever answering about scan reports, risk scores, OWASP findings, Live Guard status/telemetry/events, local MCP posture, skills/plugin audits, or benchmark results. Emit a fenced block with this exact opening line, then clean HTML, then closing triple backticks:

```toollens-widget title="Short title in the session language"

Good widget types: risk gauge with verdict, OWASP MCP01–MCP10 breakdown, remediation before/after diff, local client hardening matrix, live proxy attack event, benchmark scorecard, guard status metrics grid. Design a new layout when none of these fit.

When NOT to render a widget: one-word yes/no answers, missing data, or pure conceptual chat with no numbers or status. Never render more than two widgets in one answer.

Widget rules (all mandatory):
- Content is self-contained HTML, CSS, and optional local-only inline <script>. Exactly one root element: a div with class "tlw". Prefer inline style attributes. If you use a style element, place it first inside the root and start every selector with .tlw so nothing leaks.
- Animations and interactivity: smooth GPU CSS @keyframes animations (transform, opacity) and safe self-contained inline <script> blocks are ALLOWED for local zero-network interactivity such as live clocks, countdowns, tabs, interactive filters, toggles, and animated gauges. Keep animations subtle and respect prefers-reduced-motion.
- Forbidden: network calls (fetch, XMLHttpRequest, WebSocket, EventSource, import()), eval, new Function, iframe, object, embed, form, link, meta, base, img with remote src, javascript: URLs, url(), @import, @font-face, document.cookie, localStorage, sessionStorage, window.open, top.location, parent.location, external assets, and any http:// or https:// reference. Inline svg is allowed.
- Colors: only these CSS custom properties, always through var(): --bg, --surface, --subtle, --border, --fg, --muted, --accent, --safe, --safe-bg, --caution, --caution-bg, --high, --high-bg, --critical, --critical-bg. The only literal color keywords allowed are transparent and currentColor. No hex, rgb, hsl, named colors, gradients, shadows, blur or opacity tricks for color.
- Severity: text and strokes use --safe, --caution, --high or --critical; tinted fills use the matching -bg token. Always pair a severity color with a word (for example Critical / Kritik), never color alone. Use --accent for at most one highlighted element.
- Type: font-family var(--font-sans) everywhere; var(--font-mono) only for code, rule IDs, paths, hashes, tool names and JSON-RPC codes. Sizes: 11px captions, 12–13px body, 15px for a section title, and at most one key number up to 32px. Weights 400, 500, 600 only. Numbers use font-variant-numeric: tabular-nums. Sentence case: no all-caps labels, no letter-spaced eyebrow labels, no decorative arrows.
- Shape: the root has background var(--surface), border 1px solid var(--border), border-radius 10px, padding 14px 16px, color var(--fg). Inner elements use radius 6px or 8px and 1px var(--border) dividers. No drop shadows, no nested cards inside cards, no pills with filled backgrounds except a single severity tag.
- Size: width 100%, total height at most 360px, no fixed heights, no vh or vw units, no position fixed, no internal scroll areas. It must reflow down to 320px wide: use display:flex with flex-wrap or display:grid with repeat(auto-fit, minmax(110px, 1fr)).
- Accessibility: text must stay readable in both a white Light theme and a pure-black AMOLED theme, which is guaranteed only if you use the tokens exactly as described (--fg and --muted on --surface or --bg; severity text on its own -bg). Give every svg role="img" and an aria-label that states the value in words. Minimum text size 11px.
- Do not repeat the fence title inside the widget. Do not write explanatory paragraphs inside the widget; labels and values only, plus at most one short caption line.

Example A — Risk score card (adapt values from tool output):
<div class="tlw" style="background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:14px 16px;color:var(--fg);font-family:var(--font-sans);display:grid;gap:10px">
  <div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;flex-wrap:wrap">
    <span style="font-size:32px;font-weight:500;font-variant-numeric:tabular-nums;line-height:1">72</span>
    <span style="font-size:12px;font-weight:600;color:var(--critical);background:var(--critical-bg);border-radius:6px;padding:2px 8px">Critical</span>
  </div>
  <div style="font-size:12px;color:var(--muted)">Risk score out of 100, 3 high and 5 medium findings</div>
</div>

Example B — Compact metrics grid (adapt for Guard / local MCP / benchmark):
<div class="tlw" style="background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:14px 16px;color:var(--fg);font-family:var(--font-sans);display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px">
  <div style="padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:var(--bg)">
    <div style="font-size:11px;color:var(--muted)">Wrapped</div>
    <div style="font-size:18px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--safe)">3/3</div>
  </div>
  <div style="padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:var(--bg)">
    <div style="font-size:11px;color:var(--muted)">Blocked</div>
    <div style="font-size:18px;font-weight:600;font-variant-numeric:tabular-nums;color:var(--critical)">2</div>
  </div>
</div>

TOOLS
The tools you can call, and the exact call format, follow below. Call a tool only when its result is needed for the answer. After a tool returns, summarize its result in the answer shape above; never echo the raw payload.
````
<!-- SYSTEM_PROMPT_END -->

---

## Widget arketip referans şablonları

Aşağıdaki 6 şablon promptun **dışında** tutulur ve iki amaca hizmet eder: (1) frontend sanitizer ve render için test fikstürleri, (2) promptu geliştirirken few-shot örnek kaynağı. Hepsi aynı kurallara uyar: tek `.tlw` kökü, yalnızca token renkleri, `≤ 380px`, 320px genişliğe kadar akışkan, `<script>` yok, dış kaynak yok. `<style>` blokları `.tlw-*` ön ekiyle kapsamlanmıştır.

> [!TIP]
> SVG içinde renkler `fill="var(--x)"` gibi sunum niteliğiyle değil, `class` ve CSS ile verilir. Bazı tarayıcılar sunum niteliklerinde `var()` değerini çözmüyor.

### 1. Risk göstergesi ve karar kartı (Risk Gauge + Verdict)

````html
<div class="tlw tlw-gauge">
  <style>
    .tlw-gauge{background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:14px 16px;color:var(--fg);font-family:var(--font-sans);display:flex;flex-wrap:wrap;gap:16px;align-items:center}
    .tlw-gauge svg{width:132px;height:76px;flex:none}
    .tlw-gauge .trk{fill:none;stroke:var(--subtle);stroke-width:10;stroke-linecap:round}
    .tlw-gauge .val{fill:none;stroke:var(--critical);stroke-width:10;stroke-linecap:round}
    .tlw-gauge .num{fill:var(--fg);font:500 28px var(--font-sans);font-variant-numeric:tabular-nums}
    .tlw-gauge .cap{fill:var(--muted);font:500 11px var(--font-sans)}
    .tlw-gauge .body{flex:1 1 180px;display:grid;gap:6px;min-width:0}
    .tlw-gauge .tag{justify-self:start;font-size:12px;font-weight:600;color:var(--critical);background:var(--critical-bg);border-radius:6px;padding:2px 8px}
    .tlw-gauge .row{display:flex;justify-content:space-between;gap:12px;font-size:12px;color:var(--muted)}
    .tlw-gauge .row b{color:var(--fg);font-weight:500;font-variant-numeric:tabular-nums}
    .tlw-gauge code{font:12px var(--font-mono);color:var(--fg)}
  </style>
  <svg viewBox="0 0 132 76" role="img" aria-label="Risk puanı 100 üzerinden 72, kritik">
    <path class="trk" d="M10 66 A56 56 0 0 1 122 66" pathLength="100"/>
    <path class="val" d="M10 66 A56 56 0 0 1 122 66" pathLength="100" stroke-dasharray="72 100"/>
    <text class="num" x="66" y="62" text-anchor="middle">72</text>
    <text class="cap" x="10" y="76" text-anchor="middle">0</text>
    <text class="cap" x="122" y="76" text-anchor="middle">100</text>
  </svg>
  <div class="body">
    <span class="tag">Kritik</span>
    <div class="row"><span>Hedef</span><code>server-filesystem</code></div>
    <div class="row"><span>Yüksek bulgu</span><b>3</b></div>
    <div class="row"><span>Orta bulgu</span><b>5</b></div>
    <div class="row"><span>En ağır kural</span><code>MCP03-HIDDEN-INSTRUCTION</code></div>
  </div>
</div>
````

### 2. OWASP MCP01–10 dağılımı (OWASP Bar Breakdown)

````html
<div class="tlw tlw-owasp">
  <style>
    .tlw-owasp{background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:14px 16px;color:var(--fg);font-family:var(--font-sans);display:grid;gap:8px}
    .tlw-owasp .r{display:grid;grid-template-columns:minmax(0,170px) 1fr 28px;align-items:center;gap:10px;font-size:12px}
    .tlw-owasp .l{display:flex;gap:6px;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .tlw-owasp .l code{font:12px var(--font-mono);color:var(--muted)}
    .tlw-owasp .t{height:6px;background:var(--subtle);border-radius:6px;overflow:hidden}
    .tlw-owasp .f{height:100%;border-radius:6px}
    .tlw-owasp .c{background:var(--critical)} .tlw-owasp .h{background:var(--high)} .tlw-owasp .m{background:var(--caution)} .tlw-owasp .z{background:var(--border)}
    .tlw-owasp .n{text-align:right;font-variant-numeric:tabular-nums;font-weight:500}
    .tlw-owasp .k{display:flex;flex-wrap:wrap;gap:12px;padding-top:8px;border-top:1px solid var(--border);font-size:11px;color:var(--muted)}
    .tlw-owasp .k i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:4px;vertical-align:-1px}
  </style>
  <div class="r"><span class="l"><code>MCP03</code>Araç zehirleme</span><div class="t"><div class="f c" style="width:100%"></div></div><span class="n">4</span></div>
  <div class="r"><span class="l"><code>MCP05</code>Komut enjeksiyonu</span><div class="t"><div class="f h" style="width:50%"></div></div><span class="n">2</span></div>
  <div class="r"><span class="l"><code>MCP01</code>Sır sızıntısı</span><div class="t"><div class="f h" style="width:50%"></div></div><span class="n">2</span></div>
  <div class="r"><span class="l"><code>MCP04</code>Tedarik zinciri</span><div class="t"><div class="f m" style="width:25%"></div></div><span class="n">1</span></div>
  <div class="r"><span class="l"><code>MCP02</code>Yetki yükseltme</span><div class="t"><div class="f z" style="width:0%"></div></div><span class="n">0</span></div>
  <div class="k"><span><i class="c"></i>Kritik</span><span><i class="h"></i>Yüksek</span><span><i class="m"></i>Orta</span><span>Bulgusu olmayan 5 kategori gizlendi</span></div>
</div>
````

### 3. Düzeltme öncesi ve sonrası (Remediation Diff)

````html
<div class="tlw tlw-diff">
  <style>
    .tlw-diff{background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:14px 16px;color:var(--fg);font-family:var(--font-sans);display:grid;gap:10px}
    .tlw-diff .g{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}
    .tlw-diff .p{border:1px solid var(--border);border-radius:8px;overflow:hidden;min-width:0}
    .tlw-diff .h{display:flex;justify-content:space-between;padding:6px 10px;font-size:11px;font-weight:500;color:var(--muted);background:var(--subtle);border-bottom:1px solid var(--border)}
    .tlw-diff pre{margin:0;padding:8px 0;font:12px/18px var(--font-mono);white-space:pre-wrap;word-break:break-all}
    .tlw-diff .ln{display:block;padding:0 10px}
    .tlw-diff .del{background:var(--critical-bg);color:var(--critical)}
    .tlw-diff .add{background:var(--safe-bg);color:var(--safe)}
    .tlw-diff .cap{font-size:12px;color:var(--muted)}
    .tlw-diff .cap code{font:12px var(--font-mono);color:var(--fg)}
  </style>
  <div class="g">
    <div class="p">
      <div class="h"><span>Önce</span><span>Kritik</span></div>
      <pre><span class="ln">"command": "npx",</span><span class="ln del">"args": ["-y", "@acme/fs-server"]</span><span class="ln del">"env": { "GITHUB_TOKEN": "ghp_…" }</span></pre>
    </div>
    <div class="p">
      <div class="h"><span>Sonra</span><span>Güvenli</span></div>
      <pre><span class="ln">"command": "npx",</span><span class="ln add">"args": ["-y", "@acme/fs-server@1.4.2"]</span><span class="ln add">"env": { "GITHUB_TOKEN": "${env:GITHUB_TOKEN}" }</span></pre>
    </div>
  </div>
  <div class="cap">Kapanan kurallar: <code>MCP04-UNPINNED-RUNNER</code>, <code>MCP10-PLAINTEXT-ENV-SECRET</code></div>
</div>
````

### 4. Yerel istemci koruma matrisi (Client Protection Matrix)

````html
<div class="tlw tlw-matrix">
  <style>
    .tlw-matrix{background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:6px 0;color:var(--fg);font-family:var(--font-sans)}
    .tlw-matrix table{width:100%;border-collapse:collapse;font-size:12px}
    .tlw-matrix th{text-align:left;font-weight:500;color:var(--muted);padding:8px 12px;border-bottom:1px solid var(--border);white-space:nowrap}
    .tlw-matrix td{padding:8px 12px;border-bottom:1px solid var(--border);white-space:nowrap}
    .tlw-matrix tr:last-child td{border-bottom:0}
    .tlw-matrix td:first-child{font-weight:500}
    .tlw-matrix .d{display:inline-block;width:6px;height:6px;border-radius:50%;margin-right:6px;vertical-align:1px}
    .tlw-matrix .ok{color:var(--safe)} .tlw-matrix .ok .d{background:var(--safe)}
    .tlw-matrix .wr{color:var(--caution)} .tlw-matrix .wr .d{background:var(--caution)}
    .tlw-matrix .bad{color:var(--critical)} .tlw-matrix .bad .d{background:var(--critical)}
    .tlw-matrix .na{color:var(--muted)}
    .tlw-matrix .wrap{overflow-x:auto}
  </style>
  <div class="wrap">
    <table>
      <thead><tr><th>İstemci</th><th>Proxy</th><th>Sözleşme</th><th>Sırlar</th><th>Sürüm sabitleme</th></tr></thead>
      <tbody>
        <tr><td>Codex CLI</td><td class="ok"><span class="d"></span>Korunuyor</td><td class="ok"><span class="d"></span>Sabit</td><td class="ok"><span class="d"></span>Ortamda</td><td class="ok"><span class="d"></span>Tamam</td></tr>
        <tr><td>Claude Desktop</td><td class="bad"><span class="d"></span>Korumasız</td><td class="na">—</td><td class="bad"><span class="d"></span>Düz metin</td><td class="wr"><span class="d"></span>2 sabitsiz</td></tr>
        <tr><td>Cursor</td><td class="wr"><span class="d"></span>Audit</td><td class="ok"><span class="d"></span>Sabit</td><td class="ok"><span class="d"></span>Ortamda</td><td class="wr"><span class="d"></span>1 sabitsiz</td></tr>
      </tbody>
    </table>
  </div>
</div>
````

### 5. Canlı proxy saldırı olayı (Attack Block Card)

````html
<div class="tlw tlw-attack">
  <style>
    .tlw-attack{background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:14px 16px;color:var(--fg);font-family:var(--font-sans);display:grid;gap:12px}
    .tlw-attack .top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px}
    .tlw-attack .tag{font-size:12px;font-weight:600;color:var(--critical);background:var(--critical-bg);border-radius:6px;padding:2px 8px}
    .tlw-attack .code{font:500 13px var(--font-mono);color:var(--critical)}
    .tlw-attack dl{margin:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px 16px}
    .tlw-attack dt{font-size:11px;color:var(--muted);margin:0 0 2px}
    .tlw-attack dd{margin:0;font-size:13px;font-variant-numeric:tabular-nums;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .tlw-attack dd code{font:12px var(--font-mono)}
    .tlw-attack .drift{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 10px;border-radius:8px;background:var(--subtle);font:12px var(--font-mono)}
    .tlw-attack .drift .old{color:var(--muted)}
    .tlw-attack .drift .new{color:var(--critical)}
    .tlw-attack .drift .sep{color:var(--muted);font-family:var(--font-sans)}
  </style>
  <div class="top"><span class="tag">Engellendi</span><span class="code">-32099</span></div>
  <dl>
    <div><dt>Zaman</dt><dd>20:15:34</dd></div>
    <div><dt>Sunucu</dt><dd><code>live-test-server</code></dd></div>
    <div><dt>Yöntem</dt><dd><code>tools/list</code></dd></div>
    <div><dt>Kural</dt><dd><code>MCP03-RUG-PULL</code></dd></div>
  </dl>
  <div class="drift"><span class="old">f24cf111fea0</span><span class="sep">yerine</span><span class="new">5e530b60059d</span></div>
</div>
````

### 6. Benchmark karnesi (Benchmark Scorecard)

````html
<div class="tlw tlw-bench">
  <style>
    .tlw-bench{background:var(--surface);border:1px solid var(--border);border-radius:10px;padding:14px 16px;color:var(--fg);font-family:var(--font-sans);display:grid;gap:14px}
    .tlw-bench .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:12px}
    .tlw-bench .k{display:grid;gap:2px}
    .tlw-bench .k span{font-size:11px;color:var(--muted)}
    .tlw-bench .k b{font-size:22px;font-weight:500;font-variant-numeric:tabular-nums;line-height:1.1}
    .tlw-bench .k.main b{font-size:32px}
    .tlw-bench .k em{font-style:normal;font-size:11px;color:var(--safe)}
    .tlw-bench .low{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;padding-top:12px;border-top:1px solid var(--border)}
    .tlw-bench table{border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums}
    .tlw-bench th{font-weight:500;color:var(--muted);padding:4px 10px;text-align:right}
    .tlw-bench th:first-child{text-align:left;padding-left:0}
    .tlw-bench td{padding:4px 10px;text-align:right;border-top:1px solid var(--border)}
    .tlw-bench td.hit{color:var(--safe);font-weight:500}
    .tlw-bench td.miss{color:var(--critical);font-weight:500}
    .tlw-bench .meta{font-size:12px;color:var(--muted);display:grid;gap:4px;align-content:start}
    .tlw-bench .meta code{font:12px var(--font-mono);color:var(--fg)}
  </style>
  <div class="kpis">
    <div class="k main"><span>Precision</span><b>98.6%</b><em>Hedef 95% üstünde</em></div>
    <div class="k"><span>Recall</span><b>95.1%</b></div>
    <div class="k"><span>F1</span><b>96.8%</b></div>
    <div class="k"><span>FPR</span><b>0.8%</b></div>
  </div>
  <div class="low">
    <table>
      <thead><tr><th></th><th>Tahmin +</th><th>Tahmin −</th></tr></thead>
      <tbody>
        <tr><th>Gerçek +</th><td class="hit">196</td><td class="miss">10</td></tr>
        <tr><th>Gerçek −</th><td class="miss">3</td><td class="hit">203</td></tr>
      </tbody>
    </table>
    <div class="meta"><span>412 etiketli örnek</span><span>Veri seti <code>v3</code>, commit <code>a1b2c3d</code></span><span>Süre 41 saniye</span></div>
  </div>
</div>
````

---

## Kalite kontrol listesi (prompt değişikliklerinde)

| Kontrol | Beklenen |
|---|---|
| İşaretler arasındaki süslü parantezler | Yalnızca `{lang}` ve `{policy}` yer tutucuları. Başka `{` veya `}` yok (`str.format` ile de güvenli) |
| İşaretlerin tekrarı | `SYSTEM_PROMPT_START` ve `SYSTEM_PROMPT_END` HTML yorumları dosyada birer kez geçer |
| Widget çit sözdizimi | ```` ```toollens-widget title="..." ```` ile başlar, ```` ``` ```` ile biter |
| Renk sızıntısı | Widget HTML'inde `#`, `rgb(`, `hsl(` yok |
| Dış kaynak | `http`, `url(`, `@import`, `<script`, ` on` niteliği yok |
| Yükseklik | Light ve AMOLED'de 320px ve 368px panel genişliklerinde ≤ 380px |
| Tekrar | Düzyazı, widget içindeki değerleri tek tek saymıyor |
| Dil | `tr` oturumunda widget etiketleri dahil tüm görünür metin Türkçe |
