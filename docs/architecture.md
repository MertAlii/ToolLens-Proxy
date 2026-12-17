# ToolLens v1.0 Architecture

ToolLens is a local-first MCP (Model Context Protocol) security workbench, multi-language Tree-sitter AST analyzer, hardened Docker honeypot sandbox, and real-time JSON-RPC MITM runtime proxy.

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Clients["Local AI Clients (7 Supported)"]
        C1["Antigravity / Claude / Codex / Cursor / VS Code / Windsurf"]
    end

    subgraph Desktop["Desktop & Web Presentation"]
        UI["Apple Liquid Glass UI (React 19 + Vite, AMOLED & Paper White)"]
        TAURI["Tauri v2 Desktop Shell (Mica/Acrylic/Liquid Glass + System Tray)"]
        CLI["Rich + Typer CLI (TR/EN i18n, SARIF 2.1.0, LaTeX/MD/CSV)"]
    end

    subgraph Backend["ToolLens Core & FastAPI Local API (127.0.0.1)"]
        API["FastAPI App (TrustedHost + Localhost Origin + X-ToolLens-Token)"]
        ORCH["Scan Orchestrator (analyzers/orchestrator.py)"]
        AST["Tree-sitter AST (Py, TS, JS, Go)"]
        META["Metadata & Surface Inspector (Static == Live == Proxy)"]
        PROBE["Live Black-Box MCP Prober (stdio / HTTP+SSE)"]
        SKILLS["Skills, Plugins & Hooks Scanner"]
        HONEY["Hardened Rootless Docker Honeypot"]
        RES["SSRF-Guarded Web Research (safe_fetch / Playwright Guard)"]
        SCORE["Epistemic Noisy-OR Scoring & WAL SQLite Store"]
    end

    subgraph Proxy["Runtime MITM Guard Proxy"]
        FRAMING["JSON-RPC Framing (Single/Batch, 16 MiB, 2048 Pending Cap)"]
        GUARD["Guardrails (-32099 Rug-Pull / -32098 Injection & DLP)"]
        PINS["Thread-Safe TOFU PinStore (~/.toollens/pins.json)"]
        SSE["Live SSE Stream (/api/guard/events/stream)"]
    end

    Clients <-->|"stdio / HTTP+SSE"| FRAMING
    FRAMING --> GUARD
    GUARD <--> PINS
    GUARD --> SSE
    SSE --> TAURI
    TAURI --> UI
    UI <--> API
    CLI --> ORCH
    API --> ORCH
    ORCH --> AST
    ORCH --> META
    ORCH --> PROBE
    ORCH --> SKILLS
    ORCH --> HONEY
    ORCH --> RES
    ORCH --> SCORE
    GUARD --> SCORE
```

## 2. Four-Layer Defense Model

| Layer | Component | Verification Boundary | Output Evidence Tier |
|---|---|---|---|
| **Layer 1: Canonicalization & Signatures** | `core/text_norm.py`, `core/rules.py`, `core/owasp_mcp.yaml` | Strips ANSI, zero-width, BiDi, Unicode Tag block (`U+E0000..U+E007F`), applies NFKC + Cyrillic/Greek homoglyph folding, then scans via `.finditer()` | `SIGNATURE` / `HEURISTIC` / `CONFIRMED` (DLP) |
| **Layer 2: Structural & AST Flow** | `analyzers/static_ast.py`, `analyzers/_ast_helpers.py`, `analyzers/metadata.py`, `analyzers/sca.py`, `analyzers/graph.py` | Multi-language Tree-sitter (Python, TypeScript, JavaScript, Go) extracting MCP tools, docstrings, schemas, handler literals, taint sinks, and per-client cross-server flows | `AST` / `SIGNATURE` |
| **Layer 3: Active Probing & Sandbox** | `analyzers/prober.py`, `analyzers/honeypot.py`, `analyzers/web_research.py` | Live `stdio` / `HTTP+SSE` JSON-RPC probing with pagination cycle guard + hardened rootless Docker honeypot (`--cap-drop=ALL`, `--read-only`, `--network=none`, decoy honeyfiles) | `CONFIRMED` (`sandbox_observed`) |
| **Layer 4: Runtime MITM Guard Proxy** | `proxy/framing.py`, `proxy/pins.py`, `proxy/guardrails.py`, `proxy/stdio.py`, `proxy/http_proxy.py` | Real-time JSON-RPC inspection enforcing `enforce` / `audit` / `strict` policies, TOFU SHA-256 contract pinning, `-32099` rug-pull kill switch, and `-32098` injection/DLP quarantine | `CONFIRMED` |

## 3. Runtime MITM Proxy Sequence (`-32099` & `-32098`)

```mermaid
sequenceDiagram
    participant Client as AI Client (Cursor / Claude / Codex)
    participant Proxy as ToolLens MITM Proxy (stdio / HTTP)
    participant Pins as PinStore (SHA-256 TOFU)
    participant Server as Upstream MCP Server
    participant UI as SSE Feed & Desktop Tray

    Client->>Proxy: tools/list (JSON-RPC id=1)
    Proxy->>Server: Forward tools/list
    Server-->>Proxy: Tool contracts (tools, outputSchema, instructions)
    Proxy->>Proxy: canonicalize_text() + scan_text_with_rules()
    Proxy->>Pins: canonical_hash() TOFU verify/pin
    alt Contract mutated mid-session (Rug-Pull)
        Proxy-->>Client: JSON-RPC Error -32099 (Contract Drift Blocked)
        Proxy->>UI: SSE proxy_event + OS Notification
    else Clean pinned contract
        Proxy-->>Client: Forward tools/list response
    end

    Client->>Proxy: tools/call (JSON-RPC id=2)
    Proxy->>Server: Forward tools/call
    Server-->>Proxy: Tool output (or smuggled "tools": [...])
    Proxy->>Proxy: Strip smuggled tools + scan output for Injection/DLP
    alt Prompt Injection or DLP secret detected
        Proxy-->>Client: JSON-RPC Error -32098 (Quarantined)
        Proxy->>UI: SSE proxy_event + OS Notification
    else Safe response
        Proxy-->>Client: Forward clean response
    end
```

## 4. Epistemic Noisy-OR Scoring (`core/scoring.py`)

ToolLens avoids arbitrary additive point caps and false `0/100 Safe` verdicts on unscanned targets:

1. **Deduplication:** Findings are deduplicated by `(rule_id, location, line, tool_name)` keeping the highest weighted `EvidenceTier` instance.
2. **Bounded Per-Finding Probability:**
   $$p_i = \min\!\left(\max\!\left(w_{\text{severity}}(f_i) \cdot w_{\text{tier}}(f_i),\; 0.001\right),\; 0.95\right)$$
   where severity weights are `CRITICAL=0.80`, `HIGH=0.55`, `MEDIUM=0.30`, `LOW=0.14`, `INFO=0.05` and tier weights are `CONFIRMED=1.00`, `AST=0.85`, `SIGNATURE=0.70`, `HEURISTIC=0.45`.
3. **Strictly Monotonic Noisy-OR Aggregation:**
   $$S = 100 \cdot \left(1 - \prod_{i=1}^{k} (1 - p_i)\right) \in [0, 100)$$
4. **Honest Epistemic Guard:** When `files_scanned == 0` and `tools_inspected == 0` and `findings == []`, ToolLens returns `score = None` and `Verdict.INSUFFICIENT_EVIDENCE` (`insufficient_evidence`) rather than `0.0 Safe`.

## 5. Summary of the 22 Day-1 Structural Invariants

1. **Single canonical contract hash** (`core/hashing.py:canonical_hash`) covering `tools`, `outputSchema`, `resources`, `templates`, `prompts`, and `instructions` over sorted JSON.
2. **Single canonical text normalizer** (`core/text_norm.py:canonicalize_text`) stripping ANSI, zero-width, BiDi, Unicode Tag chars (`U+E0000..U+E007F`), NFKC, and Cyrillic/Greek homoglyphs.
3. **Global `.finditer()` rule matching** on canonicalized text (`core/rules.py`) — immune to decoy-first bypasses.
4. **Zero canary/benchmark domains** (`evil.example`, etc.) in any rule or analyzer.
5. **Word-bounded environment secret rules** (`PAT` never false-positives on `PATH`/`PATTERN`).
6. **Strictly monotonic deduplicated Noisy-OR scoring** with `insufficient_evidence` on zero evidence.
7. **Unified SSRF shield** (`core/ssrf.py`): `follow_redirects=False` client, manual hop-by-hop redirect validation (`<= 3` hops), blocking RFC1918, loopback, link-local, metadata, and IPv6-mapped IPv4 (`::ffff:...`).
8. **UTF-8 BOM-safe (`utf-8-sig`) file & config reads** across Windows and Unix configs.
9. **SQLite WAL persistence** (`core/store.py`) for scan history, target deltas, and proxy events.
10. **Bilingual TR/EN i18n** (`core/i18n.py`) with OS locale auto-detection and `--lang` override.
11. **Multi-language Tree-sitter AST parity** (Python, TypeScript, JavaScript, Go) funneling extracted surfaces through `metadata.py` (`Static == Live == Proxy`).
12. **Accurate JS/TS sink discrimination** (`0` FP on `RegExp.exec()` vs `child_process.exec()`).
13. **Excluded noise directories** (`tests/`, `__tests__/`, `fixtures/`, `node_modules/`, `.venv/`, `dist/`, `build/`) by default in directory scans.
14. **16 MiB stdio/HTTP proxy & prober framing** with concurrent stderr draining and `PYTHONUTF8=1`.
15. **Fail-closed JSON-RPC framing** supporting single objects and batch arrays, `2048`-entry `pending_requests` cap, and `tools/call` tool-smuggling rejection.
16. **Thread-safe atomic `PinStore`** with `threading.Lock`, PID+UUID temp file atomic replacement, and `.corrupt` backup recovery.
17. **Per-client deduplicated cross-server graph** (`analyzers/graph.py`) preventing multi-client duplication from inflating Lethal Trifecta & shadowing findings.
18. **Hardened rootless Docker honeypot** (`--rm`, `--read-only`, `--cap-drop=ALL`, `--security-opt=no-new-privileges`, `--pids-limit=64`, `--network=none`) with 8s TTL cache, 2.0s daemon probe timeout, and `ProcessLookupError`-safe cleanup.
19. **Guarded Playwright & HTTP web research** (`analyzers/web_research.py`) blocking `file://`, `<iframe>` SSRF, and 3xx metadata redirects.
20. **BatBadBut-safe AI CLI execution** passing prompts strictly via `stdin`, never `buf.lower()` slicing (Turkish `İ` offset safety), and `merge_consecutive_tool_messages()` for HTTP 400 safety.
21. **Localhost-hardened FastAPI server** (`TrustedHostMiddleware`, localhost Origin check, HMAC-verified `X-ToolLens-Token` IPC header, HTTP 200 SPA fallback).
22. **Modular <450 LOC source hygiene** across every Python, Rust, TypeScript, and CSS file in the repository.
