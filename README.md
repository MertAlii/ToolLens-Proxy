<div align="center">

<img src="site/assets/toollens-logo.png" alt="ToolLens Logo" width="84" />

# ToolLens v3.5.1

**Local-First MCP & Agent Skill Security Scanner, YARA/AST Analyzer & Real-Time Runtime Guard Proxy**

[English](README.md) · [Türkçe](README.tr.md) · [Website](https://mertalii.github.io/ToolLens-Proxy/) · [Architecture](docs/architecture.md) · [OWASP Matrix](docs/owasp-mcp-matrix.md) · [Benchmark](docs/benchmark-methodology.md) · [Thesis Pack](docs/thesis-pack.md) · [Final Thesis PDF](docs/ToolLens-Bitirme-Projesi-Final-Raporu.pdf) · [v3.5.1 Release Notes](docs/releases/v3.5.1.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Python 3.11–3.13](https://img.shields.io/badge/Python-3.11%E2%80%933.13-3776AB.svg)](pyproject.toml)
[![Release v3.5.1](https://img.shields.io/badge/Release-v3.5.1-111827.svg)](docs/releases/v3.5.1.md)
[![OWASP MCP Top 10:2025](https://img.shields.io/badge/OWASP-MCP%20Top%2010%3A2025-0d44e8.svg)](docs/owasp-mcp-matrix.md)
[![207-Case Real Benchmark](https://img.shields.io/badge/207--Case%20Real%20MCP-80.0%25%20Recall%20%7C%208.9%25%20FPR%20%7C%2054%20Repos-10b981.svg)](docs/benchmark-methodology.md)

</div>

---

ToolLens audits Model Context Protocol (MCP) servers, AI agent skills, `.zip` bundles, plugins, and live JSON-RPC traffic **100% locally**—catching tool poisoning, rug-pull schema mutations, memory poisoning, command injection, and secret exfiltration before they reach your model.

> **Academic Attribution:** Developed as a graduation thesis project at **Sivas Cumhuriyet University — Şarkışla School of Applied Sciences** (*Sivas Cumhuriyet Üniversitesi — Şarkışla Uygulamalı Bilimler Yüksekokulu*). See the [Final Graduation Thesis PDF (19 pages)](docs/ToolLens-Bitirme-Projesi-Final-Raporu.pdf), the [5-Minute Presentation Guide PDF (7 pages)](docs/ToolLens-5dk-Sunum-Konusmasi.pdf), and [docs/thesis-pack.md](docs/thesis-pack.md) for the full report, honest failure analysis, and ready-to-paste LaTeX tables.

---

## 30-Second Quickstart

### Windows Desktop Installer (Zero Python Required)

Download the latest [`ToolLens-Setup-3.5.1-x64.exe`](https://github.com/MertAlii/ToolLens-Proxy/releases/latest) (Windows x64 `.exe` / `.msi`) from GitHub Releases and verify its digest against `SHA256SUMS.txt`. The desktop package bundles the standalone app (Light and Pure Pitch-Black AMOLED themes), local FastAPI backend, and global `toollens` CLI on `PATH`. On macOS and Linux, use the Python CLI & Web Workbench (`uv` / `pip`) below.

### Python CLI & Web Workbench (`uv` / `pip`)

```bash
# Install with uv (recommended) or pip
uv tool install git+https://github.com/MertAlii/ToolLens-Proxy.git
# or: pip install git+https://github.com/MertAlii/ToolLens-Proxy.git

# Scan a local MCP server, GitHub repo, HTTP/SSE endpoint, stdio command, or .zip skill bundle
toollens scan ./my-mcp-server
toollens scan ./skill-bundle.zip

# Enforce a CI/CD severity gate and emit SARIF 2.1.0 for GitHub Code Scanning
toollens scan ./my-mcp-server --fail-on high --format sarif -o toollens.sarif

# Optional native yara-python for full YARA syntax (pure-Python subset fallback built in)
pip install "toollens[yara]"

# Load custom YAML rules, YARA rules, or opt-in OSV.dev dependency CVE lookup
toollens scan ./my-mcp-server --rules ./custom-rules.yaml --yara ./custom.yar --osv

# Optional randomized-nonce LLM Meta-Adjudicator via local Ollama or configured provider
toollens scan ./my-mcp-server --llm-judge

# Wrap local AI clients (auto-repairs broken/relative proxy paths with backup)
toollens wrap --client cursor --include-remote --apply

# Manage ToolLens in MCP Server Mode for coding agents (status | install | uninstall)
toollens mcp status
toollens mcp install --client cursor

# Run the real MCP benchmark, Skill benchmark, 4-stage ablation, and proxy latency micro-benchmark
toollens bench --real --latex
toollens bench --skills --json
toollens bench --ablation --latex
toollens bench --latency --latex

# Launch the interactive Codex-style dot-matrix CLI or local Web UI
toollens tui
toollens ui
```

---

## Key Capabilities (v3.5.1)

- **Principled Multi-Language AST + YARA Subset + Opt-In SCA Engine:** Combines Tree-sitter AST pattern & single-scope heuristic analysis (Python, TypeScript, JavaScript, Go; no inter-procedural taint tracking), OWASP MCP01–MCP10 YAML rules, optional native `yara-python` (`pip install "toollens[yara]"`) with a pure-Python YARA-subset fallback (literal/regex strings and boolean conditions; `filesize`/hex/offset operators require native `yara-python`), and opt-in `--osv` OSV.dev CVE checks (off by default to keep scans offline). Standard non-production dirs (`tests`, `fixtures`, `docs`, `examples`, `samples`, `mocks`, `evals`, `node_modules`, `.venv`, `.git`, `.github`, `dist`, `build`) are excluded by default while `demo`/`demos` remain scanned. With **zero brand whitelisting**, the 207-case real MCP benchmark reaches **Precision `74.1%`**, **Recall `80.0%`**, **F1 `76.9%`**, **case-level FPR `8.9%`**, and **Accuracy `88.4%`** (down from `47.8%` baseline FPR).
- **Real-Time MITM Guard Proxy (`stdio` & Streamable HTTP/SSE):** Intercepts live JSON-RPC traffic with cross-process locked SHA-256 TOFU contract pinning (`-32099`, hashing `tools/list` + `initialize.instructions`) with **multi-hash contract pin approval** (`approved_hashes`, 1-click **Approve & Pin** from a blocked `MCP03-RUG-PULL` event, v3.4.8), injection and Secret DLP redaction (API keys, JWTs, private keys; `-32098`), `sampling/createMessage` and `elicitation/create` guards, per-request DNS-rebinding checks on the HTTP proxy, declarative `~/.toollens/toollens-policy.yaml`, workspace-scoped 7-client `wrap`/`unwrap`, live telemetry chart, and calendar traffic history.
- **Hybrid AI Triage (v3.5.0) & Benchmark Hybrid AI Card (v3.5.1):** Dual-use `contextual_risk` classification (`caution`, never a fake `0.0 safe`), deterministic flow-signal grounding (`analyzers/ai_hygiene.py`, `analyzers/scan_ai_triage.py`, `analyzers/skill_ai_reviewer.py`) and a deep 2-pass adversarial judge. On the 74-MCP hybrid benchmark (`47` benign, `7` vulnerable labs, `20` malicious samples) AI triage filters **`333`** static false positives and cuts benign repo-level FPR **`40.4% -> 8.5%`** while keeping **`100.0%` recall (`27/27`)**. The Benchmark page ships a **Hybrid AI Triage** card with an optional **`AI Triage Dahil`** (`ai_triage`) toggle; the measurement is committed as [`docs/benchmarks/v3.5.0-hybrid-ai-summary.json`](docs/benchmarks/v3.5.0-hybrid-ai-summary.json).
- **Agent Skills, Plugins, Hooks & `.zip` Security Audit:** Audits local skills, rules, hooks, and zip-slip-safe `.zip` bundles using SkillSpector rules, AI semantic skill review (`Fast` / `Deep` speed modes, effort controls), incremental SHA-256 caching, and `JSON`/`CSV`/`MD`/`HTML` export.
- **Codex-Style Dot-Matrix CLI (`toollens` / `toollens tui`) & `/terminal` Page:** Launches a ~14 FPS rotating 3D Unicode Braille dot-matrix CLI in interactive TTYs (with Tab autocomplete, slash commands, history, and inline AI Markdown replies) and mirrors it inside a dedicated `/terminal` desktop page with a **Live Logs** tab, quick-run chips, and working-directory selector.
- **Desktop Workbench, Project Catalog & Jailed Read-Only Mini-IDE:** Light and Pure Pitch-Black AMOLED (`#000000`) themes with Figtree typography, searchable/filterable Project Catalog (7 built-in presets via `/api/projects/famous` plus user-added local folders and GitHub URLs, with optional offline text snapshots up to 300 files / 12 MB after scanning), jailed read-only Mini-IDE (secret-file blocking + finding highlights), 10-provider Copilot (including **Groq** and live `POST /api/ai/models` discovery) with sandboxed HTML widgets, and comprehensive long-form TR/EN legal docs.
- **Reproducible Benchmarks, Doc-Sync Guard & Academic Artifacts:** Ships `scripts/check_doc_sync.py` + `tests/test_doc_sync.py` to check versions and canonical metrics across manifests and core docs, backed by a **246-test `pytest` suite**, alongside the **19-page** final thesis PDF, **7-page** 5-minute presentation PDF, and Jury Technical Defense Card.

---

## Interface Gallery

| Interactive Codex-Style CLI (`toollens` / `toollens tui`) | CLI Scan & Findings Table (`toollens scan`) |
| :---: | :---: |
| <img src="docs/assets/cli-tui-codex.png" alt="ToolLens interactive dot-matrix CLI TUI" width="460" /> | <img src="docs/assets/cli-scan-output.png" alt="ToolLens CLI banner and scan findings output" width="460" /> |

| Overview & Project Catalog (AMOLED Dark) | Read-Only Project Detail & Mini-IDE (AMOLED Dark) |
| :---: | :---: |
| <img src="docs/assets/overview-v34-amoled.png" alt="ToolLens v3.5.1 desktop overview and project catalog in AMOLED dark mode" width="460" /> | <img src="docs/assets/mini-ide-v34-amoled.png" alt="ToolLens v3.5.1 jailed read-only Mini-IDE in AMOLED dark mode" width="460" /> |

| Live Guard & Telemetry Chart (AMOLED Dark) | Plugins, Skills & Hooks Audit (AMOLED Dark) |
| :---: | :---: |
| <img src="docs/assets/guard-v34-amoled.png" alt="ToolLens v3.5.1 live guard and telemetry chart in AMOLED dark mode" width="460" /> | <img src="docs/assets/skills-v34-amoled.png" alt="ToolLens v3.5.1 plugins and skills audit in AMOLED dark mode" width="460" /> |

| 207-Case Real Benchmark (AMOLED Dark) | In-App Terminal Workspace (`/terminal`) |
| :---: | :---: |
| <img src="docs/assets/benchmark-v34-amoled.png" alt="ToolLens v3.5.1 real MCP benchmark view in AMOLED dark mode" width="460" /> | <img src="docs/assets/app-terminal-amoled.png" alt="ToolLens v3.5.1 in-app terminal workspace with dot-matrix logo" width="460" /> |

| Benchmark Hybrid AI Triage Card (`AI Triage Dahil` toggle, AMOLED Dark) |
| :---: |
| <img src="docs/assets/benchmark-hybrid-v35-amoled.png" alt="ToolLens v3.5.1 Benchmark Hybrid AI Triage card: 74 MCPs, benign repo FPR 40.4% to 8.5%, 333 false positives filtered, 100% recall" width="940" /> |

---

## Architecture

ToolLens combines static analysis, optional native `yara-python` (with a pure-Python YARA-subset fallback), AI semantic skill review, opt-in `--osv` supply-chain CVE checks, zip-slip-safe bundle inspection, active probing, an isolated Docker honeypot, and an inline JSON-RPC MITM proxy behind one canonical normalization and Noisy-OR scoring pipeline:

```mermaid
flowchart LR
    subgraph Clients["AI Clients (7 Local + Remote HTTP/SSE)"]
        C["Antigravity · Claude · Codex\nCursor · VS Code · Windsurf"]
    end

    subgraph Runtime["Runtime MITM Proxy (stdio & Streamable HTTP/SSE)"]
        P["Framing, Policy YAML & Guards\nTOFU SHA-256 Pinning (-32099)\nInjection / Secret DLP Redaction (-32098)\nsampling & elicitation Guards\nLive Lethal Trifecta & HITL Queue"]
    end

    subgraph Servers["Upstream MCP Servers"]
        S["Local stdio / Remote HTTP+SSE\nMCP Tools, Resources & Prompts"]
    end

    subgraph Analysis["Static, Dynamic & Sandbox Analysis"]
        A1["Tree-sitter AST (Py / TS / JS / Go)\n+ YAML (--rules) & YARA (--yara)"]
        A2["Opt-In OSV.dev CVE (--osv) + .zip\n+ SkillSpector & AI Skill Reviewer"]
        A3["Live MCP Prober (2025-03-26)\n+ Nonce-Hardened LLM Adjudicator"]
        A4["Rootless Docker Honeypot\n+ MCP Server Mode (toollens mcp)"]
    end

    C <-->|"JSON-RPC"| P
    P <-->|"Verified Traffic"| S
    A1 --> R["Canonical Normalizer &\nNoisy-OR Risk Engine\n(SARIF / JSON / HTML / UI)"]
    A2 --> R
    A3 --> R
    A4 --> R
    P -->|"SSE Events & NotificationHub"| R
```

See [docs/architecture.md](docs/architecture.md) for the full 4-layer defense model, runtime sequence diagrams, and scoring equations.

---

## OWASP MCP Top 10:2025 & Skill Security Coverage

| Threat ID / Rule Family | Threat Category | Static & Supply-Chain Detection | Live / Runtime Proxy Defense |
|---|---|---|---|
| **MCP01:2025** | Token Mismanagement & Secret Exposure | Context-aware `MCP01-BULK-ENV-EXFIL`, `~/.ssh`, `~/.aws`, `.env` reads, `MCP01-ELICITATION-PHISHING` | Secret DLP scanning & optional redaction (API keys, JWTs, private keys) + `elicitation/create` blocking (`-32098`) |
| **MCP02:2025** | Privilege Escalation via Scope Creep | Path traversal sinks, `MCP-LP-OVERPRIVILEGE`, Lethal Trifecta graph | Declarative `toollens-policy.yaml` (`MCP02-POLICY-DENY`) & `enforce`/`strict`/`hitl` queue |
| **MCP03:2025** | Tool Poisoning & Context Manipulation | Hidden instructions, ANSI/zero-width/BiDi/Unicode Tag canonicalization, `MCP-TP-MISMATCH` | Real-time `tools/list`, `resources/list`, `prompts/list` & `tools/call` payload inspection (`-32098`) |
| **MCP04:2025** | Software Supply Chain & Integrity | Unpinned `npx`/`uvx` runners, `curl\|sh` hooks, opt-in `--osv` OSV.dev CVE dependency checks | Cross-process locked SHA-256 TOFU contract pinning (`-32099`, `tools/list` + `initialize.instructions`) & `pin_tofu` telemetry |
| **MCP05:2025** | Command Injection & Execution | Tree-sitter AST pattern & single-scope heuristic checks for `subprocess`, `child_process`, `exec.Command`, encoded PowerShell | Isolated rootless Docker honeypot (`--cap-drop=ALL`, `--network=none`) |
| **MCP06:2025** | Prompt Injection via Contextual Payloads | Instruction-override signatures in descriptions, `SKILL.md`, `.cursorrules`, `CLAUDE.md` | Scans `result`, `error`, `sampling/createMessage` (`MCP06-SAMPLING-ABUSE`) & dict keys (`-32098`) |
| **MCP07:2025** | Insufficient Authentication & Authorization *(+ ToolLens TLS/SSRF checks)* | Dynamic URL sinks (`fetch`, `requests`, `urllib`), `MCP07-OAUTH-WILDCARD-REDIRECT`, `MCP07-OAUTH-TOKEN-PASSTHROUGH` | Pin-validated hop-by-hop SSRF & per-request DNS-rebinding shield blocking RFC1918/metadata/IPv6-mapped |
| **MCP08:2025** | Lack of Auditability & Telemetry | Detects audit-disable / history-wipe patterns in hooks & scripts | WAL SQLite event log, live SSE telemetry, `NotificationHub` & Windows toast + audio |
| **MCP09:2025** | Shadow MCP & Tool Name Collisions | Per-client cross-server shadowing & dynamic tool registration checks | Rejects `tools/call` tool-smuggling & duplicate-ID response spoofing |
| **MCP10:2025** | Context Injection & Over-Sharing *(+ ToolLens Lethal Trifecta & Secret DLP)* | Cross-server data-flow graph (Untrusted Input + Secret Access + External Sink) | `MCP10-LIVE-TRIFECTA` runtime chain blocking, Secret DLP redaction & exfiltration quarantine |
| **SkillSpector Suite** | Agent Skill & Scanner Attacks | `SKILL-MEMORY-POISONING`, `SKILL-SYSTEM-PROMPT-LEAK`, `SKILL-TRIGGER-HIJACK`, `SKILL-SCANNER-JAILBREAK`, YARA & `.zip` checks | Nonce-hardened LLM Meta-Adjudicator, AI Semantic Skill Reviewer & Web UI `.zip` scanner |

Full rule traceability is documented in [docs/owasp-mcp-matrix.md](docs/owasp-mcp-matrix.md).

---

## Empirical 54-Repo / 207-Case Real MCP Benchmark & Skill Suite

Evaluated deterministically (`2026-12-24`) using a **two-tier evaluation design** with **no repo-name allowlists**, exact 95% Clopper–Pearson confidence intervals, and `0` `INSUFFICIENT_EVIDENCE` outcomes across **54 active public GitHub repositories** (out of 61 initially cloned; 7 empty `.git`-only directories were excluded from the iterative dev corpus), yielding **207 real MCP cases** (`50` vulnerable, `157` benign; `Py: 112, TS: 73, Go: 13, JS: 9`), plus a **separate pre-registered `v3.4.2` held-out corpus** ([`docs/benchmarks/v3.4.2-heldout.json`](docs/benchmarks/v3.4.2-heldout.json)) and the **40-case controlled Agent Skill suite**.

| Suite | Cases ($N$) | TP / FP / TN / FN | Precision (95% CI) | Recall (95% CI) | F1 Score | Accuracy (95% CI) | Case-Level FPR (95% CI) |
|---|---:|---|---:|---:|---:|---:|---:|
| **Expanded Real MCP (54 Active Repos, v3.4.2)** | 207 | `40 / 14 / 143 / 10` | **74.1%** `[60.3%, 85.0%]` | **80.0%** `[66.3%, 90.0%]` | **76.9%** | **88.4%** `[83.2%, 92.4%]` | **8.9%** `[5.0%, 14.5%]` |
| **Labeled Agent Skills (Controlled)** | 40 | `20 / 0 / 20 / 0` | **100.0%** `[83.2%, 100.0%]` | **100.0%** `[83.2%, 100.0%]` | **100.0%** | **100.0%** `[91.2%, 100.0%]` | **0.0%** `[0.0%, 16.8%]` |

> **Important Corpus & Repo-Level FPR Caveats:**
> - **Dynamic repo-level benign FPR is `14/47 (29.8%)` `[17.3%, 44.9%]`** because `115/157` benign cases originate from 5 multi-server monorepos (`awslabs_mcp` 60, `official_servers` 35, `servers_archived` 14, `neo4j_mcp` 4, `context7` 2). Case-level FPR (`8.9%`) weights each extracted subcase equally, and Clopper–Pearson assumes independent samples so case-level CIs are narrower than repo-level CIs.
> - **Corpus granularity:** `42/207` cases are whole-repo root scans, `87/207` cases had `tools_inspected == 0` (evaluated via source AST/rules), and `expected_vuln` is assigned at dataset level (so helper/template subcases inside `master_mcp` also count as vulnerable in FN).
> - **Committed reproducible summary:** See [`docs/benchmarks/v3.4.2-summary.json`](docs/benchmarks/v3.4.2-summary.json) (checked in CI by `scripts/check_doc_sync.py`).
> - **Pre-Registered `v3.4.2` Held-Out Evaluation ([`docs/benchmarks/v3.4.2-heldout.json`](docs/benchmarks/v3.4.2-heldout.json), zero post-eval rule edits):** `17` pre-registered → `16` evaluated, `1` `clone_failed` (`mcp_vulnerable_testbed`, Windows NTFS colon path). Full MCP contract coverage (`tools_inspected > 0`, `7` repos): `5/5` benign `safe` and `2` vulnerable (`1 critical_risk`, `1 caution`). Source-only coverage (`tools_inspected == 0`, `9` benign repos): `5 safe`, `2 high_risk`, `1 critical_risk`, `1 insufficient_evidence`. `mongodb_mcp` is disclosed as a post-`#388` re-verification (dropped `99.75` → `64.69`), not never-before-seen.

**Progression across versions on the exact same 207-case corpus:**
- Baseline (`5082ea3`): `TP=36, FP=75, TN=82, FN=14` — Precision `32.4%`, Recall `72.0%`, F1 `44.7%`, FPR `47.8%`, Accuracy `57.0%`.
- `v3.3.4`: `TP=38, FP=44, TN=113, FN=12` — Precision `46.3%`, Recall `76.0%`, F1 `57.6%`, FPR `28.0%`, Accuracy `73.0%`.
- **`v3.4.2` (canonical):** `TP=40, FP=14, TN=143, FN=10` — **Precision `74.1%`**, **Recall `80.0%`**, **F1 `76.9%`**, **FPR `8.9%`**, **Accuracy `88.4%`** (zero SSRF FPs, zero `MCP03-CROSS-TOOL-SHADOWING` FPs, zero non-lifecycle `MCP04-UNPINNED-RUNNER` FPs).

> **Honest Academic Analysis (Remaining 14 Nuanced FPs & 10 FNs):**
> With zero brand whitelisting, the 14 remaining false positives reflect genuine high-privilege capabilities or hygiene choices: unpinned `mcp.json` runners (`git_mcp`, `obsidian_mcp`, `perplexity_mcp`, `qdrant_mcp`, `blender_mcp`), credential/key access (`aws_mcp_single`, `dbhub_mcp`), dynamic execution/shells (`blender_mcp`, `devtools_mcp`, `serena_mcp`, `sentry_mcp`, `figma_mcp`, `stripe_agent_toolkit`), permissive CORS with credentials (`idosal_git_mcp`), and bare env forwarding (`markdownify_mcp`). The 10 false negatives (`dvmcp/identity/challenge12–13`, 4 remote/package-level `appsecco_lab` cases, and 4 remaining `master_mcp` cases) reflect runtime/inter-procedural, dataset-level labeling, and multilingual boundaries—which is why ToolLens pairs static AST analysis with **AI semantic triage** and **live runtime proxy guardrails**.

- **207-Case Ablation Study (`toollens bench --ablation --latex`):** `rules_raw` (`28/56/101/22`, F1 `41.8%`, FPR `35.7%`) → `rules_norm` (`28/56/101/22`, F1 `41.8%`, FPR `35.7%`) → `rules_norm_ast` (`40/10/147/10`, F1 `80.0%`, FPR `6.4%`) → `full_static_sca` (`40/14/143/10`, F1 `76.9%`, FPR `8.9%`).
- **In-Process Guardrails Latency Micro-Benchmark (`toollens bench --latency --latex`):** Measures Python `ProxyGuardrails` inspection logic across 400 in-process JSON-RPC frames using `_NoOpStore` (excludes OS stdio/HTTP transport and SQLite disk I/O): **p50 = 0.1724 ms**, **p95 = 0.9236 ms**, **p99 = 1.3181 ms** (**3,381.4 FPS**).

### Hybrid AI Triage — 74-MCP Same-Run Comparison (`v3.5.0`, shown in `v3.5.1`)

Measured `2026-12-25` (provider `agy`, model `gemini-4-neon-high`) on `74` MCPs (`47` benign, `7` vulnerable labs, `20` malicious samples), comparing static-only vs static + AI triage in the same run. A repo is flagged when `verdict in {high_risk, critical_risk}` (this differs from the canonical static `score >= 10.0` rule, so the two tables are not interchangeable). Source: [`docs/benchmarks/v3.5.0-hybrid-ai-summary.json`](docs/benchmarks/v3.5.0-hybrid-ai-summary.json).

| Mode | TP / FP / TN / FN | Precision | Recall | F1 | Benign Repo FPR (95% CI) | Accuracy |
|---|---|---:|---:|---:|---:|---:|
| Static only | `27 / 19 / 28 / 0` | `58.7%` | `100.0%` | `74.0%` | `40.4%` `[26.4%, 55.7%]` | `74.3%` |
| **Hybrid AI Triage** | `27 / 4 / 43 / 0` | **`87.1%`** | **`100.0%`** `[87.2%, 100.0%]` (`27/27`) | **`93.1%`** | **`8.5%`** `[2.4%, 20.4%]` | **`94.6%`** |

AI triage dismissed **`333`** static false positives while retaining all `7/7` vulnerable labs and `20/20` malicious samples. Four benign repos remain flagged and are disclosed rather than hidden: `cyanheads/git-mcp-server`, `cyanheads/obsidian-mcp-server`, `idosal/git-mcp`, `sammcj/mcp-devtools`. The canonical `v3.4.2` 207-case static numbers above are unchanged.

See [docs/benchmark-methodology.md](docs/benchmark-methodology.md) and [docs/thesis-pack.md](docs/thesis-pack.md) for commit SHAs, statistical formulas, honest FN/FP failure analysis, and `booktabs` LaTeX tables.

---

## GitHub Actions CI/CD Gate + SARIF Upload

Add ToolLens to any repository using the bundled [`action.yml`](action.yml) to fail pull requests on high/critical findings and upload SARIF 2.1.0 alerts directly to GitHub Security:

```yaml
name: ToolLens MCP Security Gate

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read
  security-events: write

jobs:
  mcp-security:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Run ToolLens MCP Security Scan
        uses: MertAlii/ToolLens-Proxy@v3.5.1
        with:
          target: "."
          fail-on: "high"
          out: "toollens.sarif"

      - name: Upload SARIF to GitHub Code Scanning
        if: always()
        uses: github/codeql-action/upload-sarif@v3
        with:
          sarif_file: toollens.sarif
```

---

## CLI Reference

Global flags: `--lang tr|en` (auto-detects OS locale), `--json`.

| Command | Purpose | Example |
|---|---|---|
| `scan` | Scan directory, single file, GitHub repo, HTTP/SSE URL, stdio command, or `.zip` bundle | `toollens scan ./my-mcp --fail-on high --yara rules.yar --osv --format sarif -o out.sarif` |
| `mcp` | Run ToolLens MCP server or manage 7-client registration (`status\|install\|uninstall`) | `toollens mcp install --client cursor` |
| `proxy` | Run stdio or Streamable HTTP/SSE MITM guard proxy (`enforce`/`audit`/`strict`/`hitl`) | `toollens proxy --server-name app:srv --policy hitl -- npx ...` |
| `wrap` | Preview diff, auto-repair broken proxy paths, or wrap local & remote MCP configs | `toollens wrap --client cursor --include-remote --apply` |
| `unwrap` | Surgically unwrap client MCPs in-place (preserving later edits) | `toollens unwrap --client cursor --apply` |
| `pins` | List, inspect, remove, or clear SHA-256 TOFU contract pins | `toollens pins list` |
| `skills` | Audit local Agent Skills, plugins, hooks, and rules | `toollens skills --json` |
| `watch` | Monitor local MCP configs and skill files for drift | `toollens watch --once --json` |
| `honeypot` | Check Docker sandbox readiness or run target in container | `toollens honeypot --json` |
| `bench` | Run MCP/Skill benchmarks, 4-stage ablation, and proxy latency micro-benchmark | `toollens bench --ablation --latex` / `toollens bench --latency --latex` |
| `tui` | Launch the Codex-style animated dot-matrix interactive CLI (auto on bare `toollens` in TTY) | `toollens tui` |
| `ai` / `chat` | Local TR/EN security Q&A with policy-gated tool approvals | `toollens chat --policy balanced` |
| `serve` / `ui` | Start localhost FastAPI backend (`127.0.0.1`) & Web UI | `toollens ui` |
| `doctor` | Check Python, SQLite WAL, rules, pins, and local MCP clients | `toollens doctor --json` |

---

## Documentation & License

- [Architecture & 4-Layer Defense Model](docs/architecture.md)
- [OWASP MCP01–MCP10 Traceability Matrix](docs/owasp-mcp-matrix.md)
- [Benchmark Methodology & Clopper–Pearson CIs](docs/benchmark-methodology.md)
- [61-Repo MCP Evaluation Report (TR)](docs/MCP-61-Degerlendirme-Raporu.md)
- [Sivas Cumhuriyet University Thesis Pack](docs/thesis-pack.md)
- [Presentation & Jury Defense Guide (TR)](docs/Sunum-ve-Juri-Savunma-Rehberi.md)
- [Final Graduation Thesis PDF — 19 pages (TR)](docs/ToolLens-Bitirme-Projesi-Final-Raporu.pdf)
- [5-Minute Presentation Guide PDF — 7 pages (TR)](docs/ToolLens-5dk-Sunum-Konusmasi.pdf)
- [ToolLens v3.5.1 Release Notes](docs/releases/v3.5.1.md)
- [ToolLens v3.5.0 Release Notes](docs/releases/v3.5.0.md)
- [ToolLens v3.4.4 Release Notes](docs/releases/v3.4.4.md)
- [ToolLens v3.4.3 Release Notes](docs/releases/v3.4.3.md)
- [ToolLens v3.4.2 Release Notes](docs/releases/v3.4.2.md)

Licensed under the [MIT License](LICENSE). Developed as a graduation thesis project at **Sivas Cumhuriyet University — Şarkışla School of Applied Sciences**.
