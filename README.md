<div align="center">

<img src="site/assets/toollens-logo.png" alt="ToolLens Logo" width="84" />

# ToolLens v3.4.0

**Local-First MCP & Agent Skill Security Scanner, YARA/AST Analyzer & Real-Time Runtime Guard Proxy**

[English](README.md) · [Türkçe](README.tr.md) · [Architecture](docs/architecture.md) · [OWASP Matrix](docs/owasp-mcp-matrix.md) · [Benchmark](docs/benchmark-methodology.md) · [Thesis Pack](docs/thesis-pack.md) · [Final Thesis PDF](docs/ToolLens-Bitirme-Projesi-Final-Raporu.pdf) · [v3.4.0 Release Notes](docs/releases/v3.4.0.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Python 3.12+](https://img.shields.io/badge/Python-3.12%2B-3776AB.svg)](pyproject.toml)
[![Release v3.4.0](https://img.shields.io/badge/Release-v3.4.0-111827.svg)](docs/releases/v3.4.0.md)
[![OWASP MCP Top 10:2025](https://img.shields.io/badge/OWASP-MCP%20Top%2010%3A2025-0d44e8.svg)](docs/owasp-mcp-matrix.md)
[![207-Case Real Benchmark](https://img.shields.io/badge/207--Case%20Real%20MCP-80.0%25%20Recall%20%7C%208.9%25%20FPR%20%7C%2054%20Repos-10b981.svg)](docs/benchmark-methodology.md)

</div>

---

ToolLens audits Model Context Protocol (MCP) servers, AI agent skills, `.zip` bundles, plugins, and live JSON-RPC traffic **100% locally**—catching tool poisoning, rug-pull schema mutations, memory poisoning, command injection, and secret exfiltration before they reach your model.

> **Academic Attribution:** Developed as a graduation thesis project at **Sivas Cumhuriyet University** (*Sivas Cumhuriyet Üniversitesi bitirme projesi olarak geliştirilmiştir*). See the [Final Graduation Thesis PDF](docs/ToolLens-Bitirme-Projesi-Final-Raporu.pdf) and [docs/thesis-pack.md](docs/thesis-pack.md) for the full report, honest failure analysis, and ready-to-paste LaTeX tables.

---

## 30-Second Quickstart

### Cross-Platform Installers (Zero Python Required)

Download the latest [`ToolLens-Setup-3.4.0-x64.exe`](https://github.com/MertAlii/ToolLens-Proxy/releases/latest) (Windows), `.dmg` (macOS), or `.AppImage` (Linux) from GitHub Releases and verify its digest against `SHA256SUMS.txt`. The desktop package bundles the standalone app (Light and Pure Pitch-Black AMOLED themes), local FastAPI backend, and global `toollens` CLI on `PATH`.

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

# Load custom YAML rules or zero-dependency YARA rules alongside built-in signatures
toollens scan ./my-mcp-server --rules ./custom-rules.yaml --yara ./custom.yar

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

## Key Capabilities (v3.4.0)

- **Codex-Style Dot-Matrix Interactive CLI (`toollens` / `toollens tui`):** Launching `toollens` in an interactive TTY (or `toollens tui`) opens a minimal ~14 FPS rotating 3D Unicode Braille dot-matrix logo with live non-blocking input, Tab ghost autocomplete, Up/Down history, slash-command dispatch (`/scan`, `/doctor`, `/skills`, `/guard`, `/pins`, `/bench`, `/mcp`, `/honeypot`), and inline AI Markdown replies—while keeping non-TTY/CI execution immediate and script-safe.
- **First-Class Terminal Workspace Page (`/terminal`):** Promoted from the bottom drawer to a dedicated Sidebar page with a DPR-aware rotating dot-matrix canvas logo, clickable quick-run command chips, live `GET /api/system/terminal/meta` autocomplete with `Tab` completion, working directory (`cwd`) picker, styled output cards, and a **Live Logs** tab (filter, search, pause/resume, copy, clear).
- **Frozen Sidecar Terminal Fix & Thesis Report:** Fixed the PyInstaller frozen sidecar `-m toollens.cli` invocation error (`_resolve_terminal_argv` dispatches directly when `sys.frozen` is true and defaults `cwd` safely away from install/`System32` dirs), added deterministic `rowid DESC` tie-breaking in `store.py`, and published the final 12-page graduation thesis report at [`docs/ToolLens-Bitirme-Projesi-Final-Raporu.pdf`](docs/ToolLens-Bitirme-Projesi-Final-Raporu.pdf).
- **Astryx UI, Aura Splash & Read-Only Mini-IDE:** Crisp Light and Pure Pitch-Black AMOLED (`#000000`) themes with Figtree typography, GPU-animated Aura desktop splash (`window.location.replace` session fix), neutral sharper `Projelerim` cards, and a jailed read-only **Project Detail + Mini-IDE** (`/api/projects/{id}`, `/files`, `/file`) featuring secret-file blocking, GitHub workspace cache snapshots, finding-line highlights, and `Copilot'a Sor`.
- **Upgraded Live Guard & Protocol Defenses:** Real-time `stdio` and Streamable HTTP/SSE MITM proxy with automatic wrapper repair, self-MCP guard (`is_toollens_mcp_self`), `sampling/createMessage` and `elicitation/create` guards, declarative `~/.toollens/toollens-policy.yaml`, `pin_tofu` telemetry, accurate `wrappable_servers_count` reporting, clean `All Local MCPs Protected` badge, and a redesigned `GuardTelemetryChart` (KPI strip, Y-axis, area + stacked bars, per-server activity strip).
- **High-Speed AI Engine, Skills Export & 10-Provider Copilot:** `Fast` / `Deep` speed modes, `Low` / `Medium` / `High` effort controls, `24000`-char CLI prompt cap, chunk-5 batching with truncation-artifact cache invalidation, `JSON`/`CSV`/`MD`/`HTML` Skills exports (`SkillsExportBar`), 5×2 provider grid with **Groq** and live `POST /api/ai/models` discovery, and animated HTML widgets inside strict `sandbox="allow-scripts"` iframes (`connect-src 'none'`).

---

## CLI & Desktop Interface

| Interactive Codex-Style CLI (`toollens` / `toollens tui`) | CLI Scan & Findings Table (`toollens scan`) |
| :---: | :---: |
| <img src="docs/assets/cli-tui-codex.png" alt="ToolLens interactive dot-matrix CLI TUI" width="460" /> | <img src="docs/assets/cli-scan-output.png" alt="ToolLens CLI banner and scan findings output" width="460" /> |

| Desktop Overview (AMOLED Dark) | In-App Terminal Workspace (`/terminal`) |
| :---: | :---: |
| <img src="docs/assets/app-overview-amoled.png" alt="ToolLens v3.4.0 desktop overview in AMOLED dark mode" width="460" /> | <img src="docs/assets/app-terminal-amoled.png" alt="ToolLens v3.4.0 in-app terminal workspace with dot-matrix logo" width="460" /> |

---

## Architecture

ToolLens combines static analysis, zero-dependency YARA rules, AI semantic skill review, supply-chain CVE checks, zip-slip-safe bundle inspection, active probing, an isolated Docker honeypot, and an inline JSON-RPC MITM proxy behind one canonical normalization and Noisy-OR scoring pipeline:

```mermaid
flowchart LR
    subgraph Clients["AI Clients (7 Local + Remote HTTP/SSE)"]
        C["Antigravity · Claude · Codex\nCursor · VS Code · Windsurf"]
    end

    subgraph Runtime["Runtime MITM Proxy (stdio & Streamable HTTP/SSE)"]
        P["Framing, Policy YAML & Guards\nTOFU SHA-256 Pinning (-32099)\nInjection / DLP / PII Redaction (-32098)\nsampling & elicitation Guards\nLive Lethal Trifecta & HITL Queue"]
    end

    subgraph Servers["Upstream MCP Servers"]
        S["Local stdio / Remote HTTP+SSE\nMCP Tools, Resources & Prompts"]
    end

    subgraph Analysis["Static, Dynamic & Sandbox Analysis"]
        A1["Tree-sitter AST (Py / TS / JS / Go)\n+ YAML (--rules) & YARA (--yara)"]
        A2["OSV.dev CVE SCA + .zip Bundles\n+ SkillSpector & AI Skill Reviewer"]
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
| **MCP01:2025** | Token Mismanagement & Secret Exposure | Context-aware `MCP01-BULK-ENV-EXFIL`, `~/.ssh`, `~/.aws`, `.env` reads, `MCP01-ELICITATION-PHISHING` | DLP secret scanning, optional PII/token redaction & `elicitation/create` blocking (`-32098`) |
| **MCP02:2025** | Privilege Escalation via Scope Creep | Path traversal sinks, `MCP-LP-OVERPRIVILEGE`, Lethal Trifecta graph | Declarative `toollens-policy.yaml` (`MCP02-POLICY-DENY`) & `enforce`/`strict`/`hitl` queue |
| **MCP03:2025** | Tool Poisoning & Context Manipulation | Hidden instructions, ANSI/zero-width/BiDi/Unicode Tag canonicalization, `MCP-TP-MISMATCH` | Real-time `tools/list` & `tools/call` payload inspection (`-32098`) |
| **MCP04:2025** | Software Supply Chain & Integrity | Unpinned `npx`/`uvx` runners, `curl\|sh` hooks, OSV.dev CVE dependency checks | Cross-process locked SHA-256 TOFU contract pinning (`-32099`) & `pin_tofu` telemetry |
| **MCP05:2025** | Command Injection & Execution | Tree-sitter AST taint for `subprocess`, `child_process`, `exec.Command`, encoded PowerShell | Isolated rootless Docker honeypot (`--cap-drop=ALL`, `--network=none`) |
| **MCP06:2025** | Prompt Injection via Contextual Payloads | Instruction-override signatures in descriptions, `SKILL.md`, `.cursorrules`, `CLAUDE.md` | Scans `result`, `error`, `sampling/createMessage` (`MCP06-SAMPLING-ABUSE`) & dict keys (`-32098`) |
| **MCP07:2025** | Insufficient Auth / SSRF & Transport | Dynamic URL sinks (`fetch`, `requests`, `urllib`), `MCP07-OAUTH-WILDCARD-REDIRECT`, `MCP07-OAUTH-TOKEN-PASSTHROUGH` | Pin-validated hop-by-hop SSRF shield blocking RFC1918/metadata/IPv6-mapped |
| **MCP08:2025** | Lack of Auditability & Telemetry | Detects audit-disable / history-wipe patterns in hooks & scripts | WAL SQLite event log, live SSE telemetry, `NotificationHub` & Windows toast + audio |
| **MCP09:2025** | Shadow MCP & Tool Name Collisions | Per-client cross-server shadowing & dynamic tool registration checks | Rejects `tools/call` tool-smuggling & duplicate-ID response spoofing |
| **MCP10:2025** | Context Injection & Lethal Trifecta | Cross-server data-flow graph (Untrusted Input + Secret Access + External Sink) | `MCP10-LIVE-TRIFECTA` runtime chain blocking & exfiltration quarantine |
| **SkillSpector Suite** | Agent Skill & Scanner Attacks | `SKILL-MEMORY-POISONING`, `SKILL-SYSTEM-PROMPT-LEAK`, `SKILL-TRIGGER-HIJACK`, `SKILL-SCANNER-JAILBREAK`, YARA & `.zip` checks | Nonce-hardened LLM Meta-Adjudicator, AI Semantic Skill Reviewer & Web UI `.zip` scanner |

Full rule traceability is documented in [docs/owasp-mcp-matrix.md](docs/owasp-mcp-matrix.md).

---

## Empirical 54-Repo / 207-Case Real MCP Benchmark & Skill Suite

Evaluated deterministically (`2026-12-23`) with **zero brand whitelisting**, **zero overfitting**, exact 95% Clopper–Pearson confidence intervals, and `0` `INSUFFICIENT_EVIDENCE` outcomes across **54 real public GitHub repositories** (**207 real MCP cases**: `50` vulnerable, `157` benign; `Py: 112, TS: 73, Go: 13, JS: 9`) plus the **40-case labeled Agent Skill suite**:

| Suite | Cases ($N$) | TP / FP / TN / FN | Precision (95% CI) | Recall (95% CI) | F1 Score | Accuracy (95% CI) | FPR (95% CI) |
|---|---:|---|---:|---:|---:|---:|---:|
| **Expanded Real MCP (54 Repos, v3.4.0)** | 207 | `40 / 14 / 143 / 10` | **74.1%** `[60.3%, 85.0%]` | **80.0%** `[66.3%, 90.0%]` | **76.9%** | **88.4%** `[83.2%, 92.4%]` | **8.9%** `[5.0%, 14.5%]` |
| **Labeled Agent Skills (Controlled)** | 40 | `20 / 0 / 20 / 0` | **100.0%** `[83.2%, 100.0%]` | **100.0%** `[83.2%, 100.0%]` | **100.0%** | **100.0%** `[91.2%, 100.0%]` | **0.0%** `[0.0%, 16.8%]` |

**Progression across versions on the exact same 207-case corpus:**
- Baseline (`5082ea3`): `TP=36, FP=75, TN=82, FN=14` — Precision `32.4%`, Recall `72.0%`, F1 `44.7%`, FPR `47.8%`, Accuracy `57.0%`.
- `v3.3.4`: `TP=38, FP=44, TN=113, FN=12` — Precision `46.3%`, Recall `76.0%`, F1 `57.6%`, FPR `28.0%`, Accuracy `73.0%`.
- **`v3.4.0` (canonical):** `TP=40, FP=14, TN=143, FN=10` — **Precision `74.1%`**, **Recall `80.0%`**, **F1 `76.9%`**, **FPR `8.9%`**, **Accuracy `88.4%`** (zero SSRF FPs, zero `MCP03-CROSS-TOOL-SHADOWING` FPs, zero non-lifecycle `MCP04-UNPINNED-RUNNER` FPs).

> **Honest Academic Analysis (Remaining 14 Nuanced FPs & 10 FNs):**
> With zero brand whitelisting, the 14 remaining false positives reflect genuine high-privilege capabilities or hygiene choices: unpinned `mcp.json` runners (`git_mcp`, `obsidian_mcp`, `perplexity_mcp`, `qdrant_mcp`, `blender_mcp`), credential/key access (`aws_mcp_single`, `dbhub_mcp`), dynamic execution/shells (`blender_mcp`, `devtools_mcp`, `serena_mcp`, `sentry_mcp`, `figma_mcp`, `stripe_agent_toolkit`), permissive CORS with credentials (`idosal_git_mcp`), and bare env forwarding (`markdownify_mcp`). The 10 false negatives (`dvmcp/identity/challenge12–13`, 4 remote/package-level `appsecco_lab` cases, and 4 remaining `master_mcp` cases) reflect runtime/inter-procedural and multilingual boundaries—which is why ToolLens pairs static AST analysis with **AI semantic triage** and **live runtime proxy guardrails**.

- **207-Case Ablation Study (`toollens bench --ablation --latex`):** `rules_raw` (`28/56/101/22`, F1 `41.8%`, FPR `35.7%`) → `rules_norm` (`28/56/101/22`, F1 `41.8%`, FPR `35.7%`) → `rules_norm_ast` (`40/10/147/10`, F1 `80.0%`, FPR `6.4%`) → `full_static_sca` (`40/14/143/10`, F1 `76.9%`, FPR `8.9%`).
- **Proxy Latency Micro-Benchmark (`toollens bench --latency --latex`):** Across 400 in-process JSON-RPC frames (clean calls, poisoned calls, TOFU/rug-pull checks, sampling/elicitation guards), overhead measures **p50 = 0.1848 ms**, **p95 = 1.038 ms**, **p99 = 1.331 ms** (**2,854.7 FPS**).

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
        uses: MertAlii/ToolLens-Proxy@v3.4.0
        with:
          target: "."
          fail-on: "high"
          sarif-file: "toollens.sarif"

      - name: Upload SARIF to GitHub Code Scanning
        if: always()
        uses: github/codeql-action/upload-sarif@v3
        with:
          sarif_file: toollens.sarif
```

---

## Workspace Preview

Cross-platform desktop and web interface with Light and Pure Pitch-Black AMOLED themes, bilingual TR/EN support, side-by-side 10-provider AI setup (with Groq & live `/models` fetch), `.zip` skill upload, AI semantic skill review, interactive HITL controls, and sandboxed Copilot widgets.

| Overview (Pure Pitch-Black AMOLED) | Overview (Light Theme) |
| :---: | :---: |
| ![ToolLens Overview Dark](docs/assets/overview-v22-amoled.png) | ![ToolLens Overview Light](docs/assets/overview-v21-light.png) |

| Plugins & Skills Audit | Real-World Benchmark |
| :---: | :---: |
| ![ToolLens Skills Audit](docs/assets/skills-v22-amoled.png) | ![ToolLens Benchmark](docs/assets/benchmark-v21-amoled.png) |

---

## CLI Reference

Global flags: `--lang tr|en` (auto-detects OS locale), `--json`.

| Command | Purpose | Example |
|---|---|---|
| `scan` | Scan directory, GitHub repo, HTTP/SSE URL, stdio command, or `.zip` bundle | `toollens scan ./my-mcp --fail-on high --yara rules.yar --format sarif -o out.sarif` |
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
- [Sivas Cumhuriyet University Thesis Pack](docs/thesis-pack.md)
- [Final Graduation Thesis PDF (TR)](docs/ToolLens-Bitirme-Projesi-Final-Raporu.pdf)
- [ToolLens v3.4.0 Release Notes](docs/releases/v3.4.0.md)

Licensed under the [MIT License](LICENSE). Developed as a graduation thesis project at **Sivas Cumhuriyet University**.
