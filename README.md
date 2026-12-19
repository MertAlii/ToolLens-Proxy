<div align="center">

<img src="site/assets/toollens-logo.png" alt="ToolLens Logo" width="84" />

# ToolLens v3.1.1

**Local-First MCP & Agent Skill Security Scanner, YARA/AST Analyzer & Real-Time Runtime Guard Proxy**

[English](README.md) · [Türkçe](README.tr.md) · [Architecture](docs/architecture.md) · [OWASP Matrix](docs/owasp-mcp-matrix.md) · [Benchmark](docs/benchmark-methodology.md) · [Thesis Pack](docs/thesis-pack.md) · [v3.1.1 Release Notes](docs/releases/v3.1.1.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Python 3.12+](https://img.shields.io/badge/Python-3.12%2B-3776AB.svg)](pyproject.toml)
[![Release v3.1.1](https://img.shields.io/badge/Release-v3.1.1-111827.svg)](docs/releases/v3.1.1.md)
[![OWASP MCP Top 10:2025](https://img.shields.io/badge/OWASP-MCP%20Top%2010%3A2025-0d44e8.svg)](docs/owasp-mcp-matrix.md)
[![84-Case Benchmark](https://img.shields.io/badge/84--Case%20Benchmark-100%25%20Precision%20%7C%200%25%20FPR-10b981.svg)](docs/benchmark-methodology.md)

</div>

---

ToolLens audits Model Context Protocol (MCP) servers, AI agent skills, `.zip` bundles, plugins, and live JSON-RPC traffic **100% locally**—catching tool poisoning, rug-pull schema mutations, memory poisoning, command injection, and secret exfiltration before they reach your model.

> **Academic Attribution:** Developed as a graduation thesis project at **Sivas Cumhuriyet University** (*Sivas Cumhuriyet Üniversitesi bitirme projesi olarak geliştirilmiştir*). See [docs/thesis-pack.md](docs/thesis-pack.md) for the full thesis summary and ready-to-paste LaTeX tables.

---

## 30-Second Quickstart

### Cross-Platform Installers (Zero Python Required)

Download [`ToolLens-Setup-3.1.1-x64.exe`](https://github.com/MertAlii/ToolLens-Proxy/releases/download/v3.1.1/ToolLens-Setup-3.1.1-x64.exe) (Windows), `.dmg` (macOS), or `.AppImage` (Linux) from GitHub Releases and verify its digest against `SHA256SUMS.txt`. The desktop package bundles the standalone app (Light and Pure Pitch-Black AMOLED themes), local FastAPI backend, and global `toollens` CLI on `PATH`.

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

# Wrap local AI clients (including remote HTTP/SSE MCP servers)
toollens wrap --client cursor --include-remote --apply

# Run ToolLens as an MCP Server so coding agents can invoke scans directly
toollens mcp

# Run the 64-case MCP benchmark or 20-case labeled Skill benchmark
toollens bench --real --latex
toollens bench --skills --json

# Launch the cross-platform local Web UI
toollens ui
```

---

## Architecture

ToolLens combines static analysis, zero-dependency YARA rules, supply-chain CVE checks, zip-slip-safe bundle inspection, active probing, an isolated Docker honeypot, and an inline JSON-RPC MITM proxy behind one canonical normalization and Noisy-OR scoring pipeline:

```mermaid
flowchart LR
    subgraph Clients["AI Clients (7 Local + Remote HTTP/SSE)"]
        C["Antigravity · Claude · Codex\nCursor · VS Code · Windsurf"]
    end

    subgraph Runtime["Runtime MITM Proxy (stdio & Streamable HTTP/SSE)"]
        P["Framing & Guardrails\nTOFU SHA-256 Pinning (-32099)\nInjection / DLP / PII Redaction (-32098)\nLive Lethal Trifecta & HITL Queue"]
    end

    subgraph Servers["Upstream MCP Servers"]
        S["Local stdio / Remote HTTP+SSE\nMCP Tools, Resources & Prompts"]
    end

    subgraph Analysis["Static, Dynamic & Sandbox Analysis"]
        A1["Tree-sitter AST (Py / TS / JS / Go)\n+ YAML (--rules) & YARA (--yara)"]
        A2["OSV.dev CVE SCA + .zip Bundles\n+ SkillSpector Rules & Hooks"]
        A3["Live MCP Prober (2025-03-26)\n+ Nonce-Hardened LLM Adjudicator"]
        A4["Rootless Docker Honeypot\n+ MCP Server Mode (toollens mcp)"]
    end

    C <-->|"JSON-RPC"| P
    P <-->|"Verified Traffic"| S
    A1 --> R["Canonical Normalizer &\nNoisy-OR Risk Engine\n(SARIF / JSON / HTML / UI)"]
    A2 --> R
    A3 --> R
    A4 --> R
    P -->|"Live SSE Events"| R
```

See [docs/architecture.md](docs/architecture.md) for the full 4-layer defense model, runtime sequence diagrams, and scoring equations.

---

## OWASP MCP Top 10:2025 & Skill Security Coverage

| Threat ID / Rule Family | Threat Category | Static & Supply-Chain Detection | Live / Runtime Proxy Defense |
|---|---|---|---|
| **MCP01:2025** | Token Mismanagement & Secret Exposure | Bulk `os.environ`/`process.env`, `~/.ssh`, `~/.aws`, `.env` reads, hardcoded secrets | DLP secret scanning & optional PII/token redaction (`-32098`) |
| **MCP02:2025** | Privilege Escalation via Scope Creep | Path traversal sinks, `MCP-LP-OVERPRIVILEGE`, Lethal Trifecta graph | `enforce`/`strict`/`hitl` interactive approval queue on `tools/call` |
| **MCP03:2025** | Tool Poisoning & Context Manipulation | Hidden instructions, ANSI/zero-width/BiDi/Unicode Tag canonicalization, `MCP-TP-MISMATCH` | Real-time `tools/list` & `tools/call` payload inspection (`-32098`) |
| **MCP04:2025** | Software Supply Chain & Integrity | Unpinned `npx`/`uvx` runners, `curl\|sh` hooks, OSV.dev CVE dependency checks | Cross-process locked SHA-256 TOFU contract pinning (`-32099`) |
| **MCP05:2025** | Command Injection & Execution | Tree-sitter AST taint for `subprocess`, `child_process`, `exec.Command`, encoded PowerShell | Isolated rootless Docker honeypot (`--cap-drop=ALL`, `--network=none`) |
| **MCP06:2025** | Prompt Injection via Contextual Payloads | Instruction-override signatures in descriptions, `SKILL.md`, `.cursorrules`, `CLAUDE.md` | Scans `result`, `error`, server `params`, and dict keys (`-32098`) |
| **MCP07:2025** | Insufficient Auth / SSRF & Transport | Dynamic URL sinks (`fetch`, `requests`, `urllib`), TLS-disabled flags | Pin-validated hop-by-hop SSRF shield blocking RFC1918/metadata/IPv6-mapped |
| **MCP08:2025** | Lack of Auditability & Telemetry | Detects audit-disable / history-wipe patterns in hooks & scripts | WAL SQLite event log, live cross-process SSE feed, OS notifications |
| **MCP09:2025** | Shadow MCP & Tool Name Collisions | Per-client cross-server shadowing & dynamic tool registration checks | Rejects `tools/call` tool-smuggling & duplicate-ID response spoofing |
| **MCP10:2025** | Context Injection & Lethal Trifecta | Cross-server data-flow graph (Untrusted Input + Secret Access + External Sink) | `MCP10-LIVE-TRIFECTA` runtime chain blocking & exfiltration quarantine |
| **SkillSpector Suite** | Agent Skill & Scanner Attacks | `SKILL-MEMORY-POISONING`, `SKILL-SYSTEM-PROMPT-LEAK`, `SKILL-TRIGGER-HIJACK`, `SKILL-SCANNER-JAILBREAK`, YARA & `.zip` checks | Nonce-hardened LLM Meta-Adjudicator + Web UI `.zip` scanner |

Full rule traceability is documented in [docs/owasp-mcp-matrix.md](docs/owasp-mcp-matrix.md).

---

## Empirical 84-Case Benchmark (64 MCP + 20 Skill)

Evaluated across **64 real labeled MCP servers** from 4 unmodified public GitHub repositories plus **20 labeled Agent Skill cases** (`0` skipped across all 84 cases), with exact 95% Clopper–Pearson confidence intervals:

| Suite / Dataset | Role | Cases | Languages | TP | FP | TN | FN | Accuracy |
|---|---|---:|---|---:|---:|---:|---:|---:|
| `official_servers` (`modelcontextprotocol/servers`) | Benign | 35 | TS, Py | 0 | 0 | 35 | 0 | **100.0%** |
| `dvmcp` (`damn-vulnerable-MCP-server`) | Vulnerable | 15 | Py | 13 | 0 | 0 | 2 | **86.7%** |
| `vulnerable_mcp` (`integsec/VulnerableMCP`) | Vulnerable | 4 | TS | 4 | 0 | 0 | 0 | **100.0%** |
| `bad_mcp` (`canack/bad-mcp`) | Vulnerable | 10 | Go | 10 | 0 | 0 | 0 | **100.0%** |
| **MCP Corpus Subtotal (`N = 64`)** | **35 Benign / 29 Vuln** | **64** | **Py, TS, Go** | **27** | **0** | **35** | **2** | **96.9%** |
| **Skill Benchmark (`N = 20`)** | **10 Benign / 10 Vuln** | **20** | **Markdown / Hooks** | **10** | **0** | **10** | **0** | **100.0%** |
| **Combined Total (`N = 84`, `0` skipped)** | **45 Benign / 39 Vuln** | **84** | **Py, TS, Go, MD** | **37** | **0** | **45** | **2** | **97.6%** |

| Suite | Precision (95% CI) | Recall (95% CI) | F1 Score | FPR (95% CI) |
|---|---:|---:|---:|---:|
| **64-Case Real MCP** | **100.0%** `[87.2%, 100.0%]` | **93.1%** `[77.2%, 99.2%]` | **96.4%** | **0.0%** `[0.0%, 10.0%]` |
| **20-Case Labeled Skill** | **100.0%** `[69.2%, 100.0%]` | **100.0%** `[69.2%, 100.0%]` | **100.0%** | **0.0%** `[0.0%, 30.8%]` |

See [docs/benchmark-methodology.md](docs/benchmark-methodology.md) and [docs/thesis-pack.md](docs/thesis-pack.md) for commit SHAs, statistical formulas, and `booktabs` LaTeX tables.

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
        uses: MertAlii/ToolLens-Proxy@v3.1.1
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

Cross-platform desktop and web interface with Light and Pure Pitch-Black AMOLED themes, bilingual TR/EN support, `.zip` skill upload, interactive HITL approval controls, and an optional local AI Copilot.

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
| `mcp` | Run ToolLens in MCP Server Mode for direct coding-agent integration | `toollens mcp` |
| `proxy` | Run stdio or Streamable HTTP/SSE MITM guard proxy (`enforce`/`audit`/`strict`/`hitl`) | `toollens proxy --server-name app:srv --policy hitl -- npx ...` |
| `wrap` | Preview diff or atomically wrap local & remote HTTP/SSE MCP configs | `toollens wrap --client cursor --include-remote --apply` |
| `unwrap` | Surgically unwrap client MCPs in-place (preserving later edits) | `toollens unwrap --client cursor --apply` |
| `pins` | List, inspect, remove, or clear SHA-256 TOFU contract pins | `toollens pins list` |
| `skills` | Audit local Agent Skills, plugins, hooks, and rules | `toollens skills --json` |
| `watch` | Monitor local MCP configs and skill files for drift | `toollens watch --once --json` |
| `honeypot` | Check Docker sandbox readiness or run target in container | `toollens honeypot --json` |
| `bench` | Sync/run the 64-case MCP & 20-case Skill benchmarks and export LaTeX/MD/CSV | `toollens bench --real --latex` / `toollens bench --skills` |
| `ai` / `chat` | Local TR/EN security Q&A with policy-gated tool approvals | `toollens chat --policy balanced` |
| `serve` / `ui` | Start localhost FastAPI backend (`127.0.0.1`) & Web UI | `toollens ui` |
| `doctor` | Check Python, SQLite WAL, rules, pins, and local MCP clients | `toollens doctor --json` |

---

## Documentation & License

- [Architecture & 4-Layer Defense Model](docs/architecture.md)
- [OWASP MCP01–MCP10 Traceability Matrix](docs/owasp-mcp-matrix.md)
- [Benchmark Methodology & Clopper–Pearson CIs](docs/benchmark-methodology.md)
- [Sivas Cumhuriyet University Thesis Pack](docs/thesis-pack.md)
- [ToolLens v3.1.1 Release Notes](docs/releases/v3.1.1.md)

Licensed under the [MIT License](LICENSE). Developed as a graduation thesis project at **Sivas Cumhuriyet University**.
