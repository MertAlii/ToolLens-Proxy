# ToolLens v3.5.1 Architecture

ToolLens is a local-first MCP (Model Context Protocol) and Agent Skill security workbench, multi-language Tree-sitter AST analyzer with optional native `yara-python` (and pure-Python YARA-subset fallback), opt-in `--osv` OSV.dev dependency auditor, hardened Docker honeypot sandbox, and real-time JSON-RPC MITM runtime proxy.

*Developed as a graduation thesis project at Sivas Cumhuriyet University.*

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Clients["Local AI Clients (7 Supported + Plugin MCPs)"]
        C1["Antigravity / Claude / Codex / Cursor / VS Code / Windsurf"]
    end

    subgraph Desktop["Desktop & Web Presentation"]
        UI["Cross-Platform Web UI (React 19 + Vite, Light & Pure AMOLED Dark)"]
        TAURI["Tauri v2 Desktop Shell (Strict CSP + Win32 Job Object + System Tray)"]
        CLI["Rich + Typer CLI (TR/EN i18n, --fail-on, --rules, --yara, --llm-judge, mcp, SARIF 2.1.0)"]
    end

    subgraph Backend["ToolLens Core & FastAPI Local API (127.0.0.1)"]
        API["FastAPI App (TrustedHost + Localhost Origin + TOOLLENS_IPC_TOKEN)"]
        ORCH["Scan Orchestrator (analyzers/orchestrator.py)"]
        AST["Tree-sitter AST (Py, TS, JS, Go) + Custom YAML & YARA Subset"]
        SCA["Opt-In OSV.dev CVE (--osv) & Zip-Slip-Safe .zip Scanner"]
        META["Metadata & Surface Inspector (Static == Live == Proxy)"]
        PROBE["Live MCP Prober (2025-03-26) & MCP Server Mode (toollens mcp)"]
        SKILLS["Skills, Plugins & Hooks Scanner (SkillSpector Taxonomy)"]
        HONEY["Hardened Rootless Docker Honeypot"]
        JUDGE["Nonce-Hardened LLM Meta-Adjudicator (analyzers/llm_judge.py)"]
        TRIAGE["Hybrid AI Triage (analyzers/scan_ai_triage.py + ai_hygiene.py + skill_ai_reviewer.py)"]
        RES["SSRF-Guarded Web Research (safe_fetch / Playwright Guard)"]
        SCORE["Epistemic Noisy-OR Scoring & WAL SQLite Store"]
    end

    subgraph Proxy["Runtime MITM Guard Proxy"]
        FRAMING["JSON-RPC Framing (Single/Batch, 16 MiB, Duplicate-ID Guard)"]
        GUARD["Guardrails (-32099 Rug-Pull / -32098 Injection, Secret DLP, Live Trifecta & HITL)"]
        PINS["Cross-Process Locked TOFU PinStore (~/.toollens/pins.json, multi-hash approved_hashes)"]
        SSE["Live Cross-Process SSE Stream (/api/guard/events/stream)"]
    end

    Clients <-->|"stdio / Streamable HTTP+SSE"| FRAMING
    FRAMING --> GUARD
    GUARD <--> PINS
    GUARD --> SSE
    SSE --> TAURI
    TAURI --> UI
    UI <--> API
    CLI --> ORCH
    API --> ORCH
    ORCH --> AST
    ORCH --> SCA
    ORCH --> META
    ORCH --> PROBE
    ORCH --> SKILLS
    ORCH --> HONEY
    ORCH --> JUDGE
    ORCH --> TRIAGE
    ORCH --> RES
    ORCH --> SCORE
    GUARD --> SCORE
```

## 2. Four-Layer Defense Model

| Layer | Component | Verification Boundary | Output Evidence Tier |
|---|---|---|---|
| **Layer 1: Canonicalization & Signatures** | `core/text_norm.py`, `core/rules.py`, `core/owasp_mcp.yaml` | Strips ANSI, zero-width, BiDi, Unicode Tag block (`U+E0000..U+E007F`), applies NFKC + Cyrillic/Greek homoglyph folding, runs built-in + custom `--rules` YAML via `.finditer()` | `SIGNATURE` / `HEURISTIC` / `CONFIRMED` (DLP) |
| **Layer 2: Structural AST, SCA & Skills** | `analyzers/static_ast.py`, `analyzers/metadata.py`, `analyzers/sca.py`, `analyzers/graph.py`, `analyzers/skills_plugins.py` | Thread-safe Tree-sitter (Python, TypeScript, JavaScript, Go), opt-in `--osv` OSV.dev dependency CVEs, Agent Skills/Plugins/Hooks, and per-client cross-server Lethal Trifecta & shadowing | `AST` / `SIGNATURE` |
| **Layer 3: Active Probing, Sandbox & Judge** | `analyzers/prober.py`, `analyzers/honeypot.py`, `analyzers/llm_judge.py`, `analyzers/web_research.py` | Live `stdio` / `HTTP+SSE` MCP `2025-03-26` probing, hardened rootless Docker honeypot (`--cap-drop=ALL`, `--read-only`, `--network=none`), opt-in offline LLM judge, pin-validated SSRF shield | `CONFIRMED` (`sandbox_observed`) / `HEURISTIC` |
| **Layer 4: Runtime MITM Guard Proxy** | `proxy/framing.py`, `proxy/pins.py`, `proxy/guardrails.py`, `proxy/stdio.py`, `proxy/http_proxy.py` | Real-time JSON-RPC inspection across `result`, `error`, server `params`, and dict keys; `enforce` / `audit` / `strict` / `hitl` policies; cross-process locked TOFU pinning (`-32099`, `tools/list` + `initialize.instructions`); injection & Secret DLP redaction (`-32098`, API keys/JWTs/private keys); Streamable HTTP `GET`/`DELETE` with per-request DNS-rebinding check | `CONFIRMED` |

## 3. Runtime MITM Proxy Sequence (`-32099` & `-32098`)

```mermaid
sequenceDiagram
    participant Client as AI Client (Antigravity / Claude / Codex / Cursor)
    participant Proxy as ToolLens MITM Proxy (stdio / Streamable HTTP)
    participant Pins as PinStore (Locked SHA-256 TOFU)
    participant Server as Upstream MCP Server
    participant UI as SSE Feed & Desktop Tray

    Client->>Proxy: tools/list (JSON-RPC id=1)
    Proxy->>Server: Forward tools/list
    Server-->>Proxy: Tool contracts (tools/list + initialize.instructions)
    Proxy->>Proxy: canonicalize_text() + scan_text_with_rules()
    Proxy->>Pins: canonical_hash() TOFU verify/pin (cross-process locked)
    alt Contract mutated mid-session (Rug-Pull)
        Proxy-->>Client: JSON-RPC Error -32099 (Contract Drift Blocked)
        Proxy->>UI: SSE proxy_event + Async OS Notification
    else Clean pinned contract
        Proxy-->>Client: Forward tools/list response
    end

    Client->>Proxy: tools/call (JSON-RPC id=2)
    Proxy->>Server: Forward tools/call
    Server-->>Proxy: Tool output / JSON-RPC error / server params
    Proxy->>Proxy: Strip smuggled tools + scan keys & values for Injection/DLP
    alt Prompt Injection or DLP secret detected
        Proxy-->>Client: JSON-RPC Error -32098 (Blocked or Secret-DLP Redacted)
        Proxy->>UI: SSE proxy_event + Async OS Notification
    else Safe response
        Proxy-->>Client: Forward clean response
    end
```

## 4. Epistemic Noisy-OR Scoring (`core/scoring.py`)

ToolLens avoids arbitrary additive point caps and false `0/100 Safe` verdicts on unscanned targets:

1. **Deduplication & Per-Rule Diminishing Returns:** Findings are deduplicated by `(rule_id, location, line, tool_name)` keeping the highest weighted `EvidenceTier`, and repeated instances of the same rule decay geometrically so noisy medium/low patterns cannot inflate benign developer servers to `100/100 Critical`.
2. **Bounded Per-Finding Probability & Noisy-OR Combination:**
   $$p_i = \min\!\left(\max\!\left(w_{\text{severity}}(f_i) \cdot w_{\text{tier}}(f_i),\; 0.001\right),\; 0.95\right), \qquad p = 1 - \prod_{i=1}^{k} (1 - p_i)$$
3. **Monotonic Severity-Band Compression up to Saturation (`99.9`):**
   Scores are **monotonic up to saturation (99.9) over deduplicated findings** rather than flat-clamped at `72.0`. `has_verified_critical` distinguishes `CRITICAL` findings with `evidence_tier != HEURISTIC` from purely heuristic `CRITICAL` signals:
   - `CRITICAL` (`CONFIRMED`/`AST`/`SIGNATURE`): $S = 75.0 + 24.9\,p \in [75.0, 99.9]$ (`critical_risk`)
   - `CRITICAL` (`HEURISTIC` only): $S = 74.0 \cdot (1 - (1 - p)^{2.5}) \in (0, 74.0)$ (`high_risk`, strictly above `HIGH` band for all $p$, asymptotically $< 75.0$)
   - `HIGH`: $S = 74.0 \cdot (1 - (1 - p)^{2.0}) \in (0, 74.0)$
   - `MEDIUM`: $S = 44.5 \cdot (1 - (1 - p)^{1.8}) \in (0, 44.5)$
   - `LOW` / `INFO`: $S = 28.0\,p \in (0, 28.0)$ (pure low/info findings never inflate to `high_risk`)

   | Representative Input | Score | Verdict |
   |---|---:|---|
   | `1× LOW+AST` | `1.90` | `safe` |
   | `3× INFO+SIG` | `2.84` | `safe` |
   | `20× LOW+SIG` | `19.16` | `caution` |
   | `1× MEDIUM+HEUR` | `10.22` | `caution` |
   | `1× MEDIUM+SIG` | `15.39` | `caution` |
   | `19× UNPINNED-RUNNER (MED+SIG)` | `17.29` | `caution` |
   | `1× HIGH+AST` | `53.02` | `high_risk` |
   | `10× HIGH+AST` | `74.00` | `high_risk` |
   | `1× CRITICAL+HEUR` | `49.75` | `high_risk` |
   | `1× CRITICAL+SIG` | `88.94` | `critical_risk` |
   | `1× CRITICAL+AST` | `91.93` | `critical_risk` |
   | `1× CRITICAL+CONF` | `94.92` | `critical_risk` |
   | `2× CRITICAL+CONF` | `98.90` | `critical_risk` |
4. **Honest Epistemic Guard:** When `files_scanned == 0` and `tools_inspected == 0` and `findings == []`, ToolLens returns `score = None` and `Verdict.INSUFFICIENT_EVIDENCE` rather than `0.0 Safe`.

## 5. Key Engineering Invariants

1. **Single canonical contract hash** (`core/hashing.py:canonical_hash`) aligned across static scans, `PinStore.pin_report()`, and runtime `ProxyGuardrails`.
2. **Single canonical text normalizer** (`core/text_norm.py:canonicalize_text`) stripping ANSI, zero-width, BiDi, Unicode Tag chars (`U+E0000..U+E007F`), NFKC, and Cyrillic/Greek homoglyphs.
3. **Global `.finditer()` rule matching** on canonicalized text (`core/rules.py`) for built-in and custom `--rules` YAML files.
4. **Zero canary/benchmark domains** in any rule or analyzer.
5. **Pin-validated SSRF shield** (`core/ssrf.py`): `follow_redirects=False`, manual hop-by-hop validation (`<= 3` hops), blocking RFC1918, loopback, link-local, metadata, and IPv6-mapped IPv4.
6. **Env-var OS notifications & BatBadBut-safe CLI execution:** Zero shell/AppleScript interpolation (`TOOLLENS_TOAST_TITLE`/`BODY`, `osascript -- argv`) and `stdin`-only prompt passing for local AI CLIs.
7. **Pinned official updater (`core/updater.py`):** Restricts release URLs to `MertAlii/ToolLens-Proxy` and requires verified `SHA256SUMS.txt` digest match.
8. **Cross-process locked `PinStore`:** File locking (`msvcrt`/`fcntl`) + atomic temp replacement; fails closed on corrupt pins in `enforce`/`strict` modes.
9. **Process-group & Win32 Job Object sidecar lifecycle:** Exiting the desktop app terminates both the sidecar wrapper and inner Python server cleanly.
10. **Strict desktop webview & localhost API boundaries:** `TOOLLENS_IPC_TOKEN` passed via environment variable, strict CSP, navigation guard limited to assigned `127.0.0.1` port, and non-scripted sandboxed Copilot widget frames.

## 6. Hybrid AI Triage, Multi-Hash Pin Approval & Benchmark Hybrid AI Card (`v3.4.8` – `v3.5.1`)

- **`analyzers/ai_hygiene.py`:** `sanitize_for_llm()` (ANSI stripping, `[ZW]` marking of zero-width/bidi characters, C0/C1 control removal, untrusted-delimiter redaction), bounded same-line `is_defensive_prohibition_line()` suppression for non-executable documentation lines only, and deterministic `extract_flow_signals()` (`sensitive_sources`, `external_sinks`, `concealment_markers`, `matches_declared_tool`).
- **`analyzers/scan_ai_triage.py`:** Triage of static findings against declared tool names/descriptions (`repo_context`) and cached workspace excerpts. Findings are classified `true_positive` / `false_positive` / `contextual_risk` (dual-use, `caution`, never a fake `0.0 safe`); `deep` mode adds a 2-pass adversarial decomposition whose threat verdicts fail-safely override lenient Pass 1 results. 128-bit randomized prompt delimiters (`secrets.token_hex(16)`) and anti-self-attestation handling harden the prompt.
- **`analyzers/skill_ai_reviewer.py`:** The same dual-use `contextual_risk` vs `threat` semantics for Agent Skills, plugins and hooks (`Fast` / `Deep` speed modes).
- **Multi-hash contract pin approval (`proxy/pins.py`, `v3.4.8`):** `PinEntry.approved_hashes` plus `PinStore.approve_hash()` let a legitimately upgraded or dynamic MCP server be approved with one click (**Approve & Pin** / **Onayla & Sabitle**, `POST /api/guard/pins/{server_name}/approve`) from a blocked `MCP03-RUG-PULL` event; `verify_or_pin()` accepts either the primary `contract_hash` or any approved hash, while unapproved drift still returns `-32099`.
- **Benchmark Hybrid AI card (`v3.5.1`):** The Benchmark page adds a **Hybrid AI Triage** card driven by an optional `ai_triage` flag (UI toggle **AI Triage Dahil**), comparing static-only and static + AI results on the same 74-MCP run (`40.4% -> 8.5%` benign repo FPR, `333` FPs filtered, `27/27` recall). The committed measurement lives in [`docs/benchmarks/v3.5.0-hybrid-ai-summary.json`](benchmarks/v3.5.0-hybrid-ai-summary.json); canonical static benchmarks stay deterministic with AI triage disabled.
