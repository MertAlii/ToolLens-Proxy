<div align="center">

<img src="site/assets/toollens-logo.png" alt="ToolLens Logo" width="84" />

# ToolLens v3.0.0

**Local-First MCP Security Scanner, Multi-Language AST Analyzer & Real-Time Runtime Guard Proxy**

[English](README.md) · [Türkçe](README.tr.md) · [Architecture](docs/architecture.md) · [OWASP Matrix](docs/owasp-mcp-matrix.md) · [Benchmark](docs/benchmark-methodology.md) · [v3.0.0 Release Notes](docs/releases/v3.0.0.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Python 3.12+](https://img.shields.io/badge/Python-3.12%2B-3776AB.svg)](pyproject.toml)
[![Release v3.0.0](https://img.shields.io/badge/Release-v3.0.0-111827.svg)](docs/releases/v3.0.0.md)
[![OWASP MCP Top 10:2025](https://img.shields.io/badge/OWASP-MCP%20Top%2010%3A2025-0d44e8.svg)](docs/owasp-mcp-matrix.md)
[![Benchmark Precision](https://img.shields.io/badge/64--Case%20Benchmark-100%25%20Precision%20%7C%200%25%20FPR-10b981.svg)](docs/benchmark-methodology.md)

</div>

---

ToolLens audits Model Context Protocol (MCP) servers, AI agent skills, plugins, and live JSON-RPC traffic **100% locally**—catching tool poisoning, rug-pull schema mutations, command injection, and secret exfiltration before they reach your model.

> **Academic Attribution:** Developed as a graduation thesis project at **Sivas Cumhuriyet University** (*Sivas Cumhuriyet Üniversitesi bitirme projesi olarak geliştirilmiştir*).

---

## 30-Second Quickstart

### Windows Installer (Zero Python Required)

Download [`ToolLens-Setup-3.0.0-x64.exe`](https://github.com/MertAlii/ToolLens-Proxy/releases/download/v3.0.0/ToolLens-Setup-3.0.0-x64.exe) from GitHub Releases and verify its digest against `SHA256SUMS.txt`. The installer bundles the standalone desktop app (Light and Pure Pitch-Black AMOLED themes), local FastAPI backend, and global `toollens` CLI on `PATH`.

### Python CLI & Web Workbench (`uv` / `pip`)

```bash
# Install with uv (recommended) or pip
uv tool install git+https://github.com/MertAlii/ToolLens-Proxy.git
# or: pip install git+https://github.com/MertAlii/ToolLens-Proxy.git

# Scan a local MCP server, GitHub repo, HTTP/SSE endpoint, or stdio command
toollens scan ./my-mcp-server

# Enforce a CI/CD severity gate and emit SARIF 2.1.0 for GitHub Code Scanning
toollens scan ./my-mcp-server --fail-on high --format sarif -o toollens.sarif

# Load custom YAML rules alongside built-in OWASP MCP rules
toollens scan ./my-mcp-server --rules ./custom-rules.yaml

# Optional semantic second-opinion via local Ollama or configured AI provider
toollens scan ./my-mcp-server --llm-judge

# Wrap local AI clients (Antigravity, Claude, Codex, Cursor, VS Code, Windsurf)
toollens wrap --client cursor --apply

# Run the MITM guard proxy directly (or execute the built-in live attack self-test)
toollens proxy --live-test --json

# Audit local Agent Skills, plugins, hooks, and rules
toollens skills --json

# Launch the cross-platform local Web UI
toollens ui
```

---

## Architecture

ToolLens combines static analysis, supply-chain checks, active probing, an isolated Docker honeypot, and an inline JSON-RPC MITM proxy behind one canonical normalization and Noisy-OR scoring pipeline:

```mermaid
flowchart LR
    subgraph Clients["AI Clients (7 Supported)"]
        C["Antigravity · Claude · Codex\nCursor · VS Code · Windsurf"]
    end

    subgraph Runtime["Runtime MITM Proxy (stdio & Streamable HTTP/SSE)"]
        P["Framing & Guardrails\nTOFU SHA-256 Pinning (-32099)\nInjection / DLP / PII Redaction (-32098)"]
    end

    subgraph Servers["Upstream MCP Servers"]
        S["Local stdio / Remote HTTP+SSE\nMCP Tools, Resources & Prompts"]
    end

    subgraph Analysis["Static, Dynamic & Sandbox Analysis"]
        A1["Tree-sitter AST (Py / TS / JS / Go)\n+ Custom YAML Rules"]
        A2["OSV.dev CVE SCA\n+ Skills, Plugins & Hooks"]
        A3["Live MCP Prober (2025-03-26)\n+ Optional LLM Semantic Judge"]
        A4["Rootless Docker Honeypot\n(--read-only --network=none)"]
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

## OWASP MCP Top 10:2025 Coverage

| OWASP ID | Threat Category | Static & Supply-Chain Detection | Live / Runtime Proxy Defense |
|---|---|---|---|
| **MCP01:2025** | Token Mismanagement & Secret Exposure | Bulk `os.environ` / `process.env`, `~/.ssh`, `~/.aws`, `.env` reads, hardcoded credentials | DLP secret scanning & optional PII/token redaction (`-32098`) |
| **MCP02:2025** | Privilege Escalation via Scope Creep | Path traversal sinks, `chmod`/`sudo`, overly broad tool permissions, Lethal Trifecta graph | `enforce`/`strict` runtime policy gating on `tools/call` |
| **MCP03:2025** | Tool Poisoning & Context Manipulation | Hidden instructions in docstrings, schemas, ANSI/zero-width/BiDi/Unicode Tag canonicalization | Real-time `tools/list` & `tools/call` payload inspection (`-32098`) |
| **MCP04:2025** | Software Supply Chain & Integrity | Unpinned `npx`/`uvx` runners, `curl\|sh` hooks, OSV.dev CVE dependency checks | Cross-process locked SHA-256 TOFU contract pinning (`-32099`) |
| **MCP05:2025** | Command Injection & Execution | Tree-sitter AST taint for `subprocess`, `child_process`, `exec.Command`, `eval`, encoded PowerShell | Isolated rootless Docker honeypot (`--cap-drop=ALL`, `--network=none`) |
| **MCP06:2025** | Prompt Injection via Contextual Payloads | Instruction-override signatures in tool descriptions, `SKILL.md`, `.cursorrules`, `CLAUDE.md` | Scans `result`, `error`, server `params`, and dict keys (`-32098`) |
| **MCP07:2025** | Insufficient Auth / SSRF & Transport | Dynamic URL sinks (`fetch`, `requests`, `urllib`), TLS-disabled flags | Pin-validated hop-by-hop SSRF shield blocking RFC1918/metadata/IPv6-mapped |
| **MCP08:2025** | Lack of Auditability & Telemetry | Detects audit-disable / history-wipe patterns in hooks & scripts | WAL SQLite event log, live cross-process SSE feed, OS notifications |
| **MCP09:2025** | Shadow MCP & Tool Name Collisions | Per-client cross-server shadowing & dynamic tool registration checks | Rejects `tools/call` tool-smuggling & duplicate-ID response spoofing |
| **MCP10:2025** | Context Injection & Over-Sharing | Cross-server data-flow graph (Untrusted Input + Secret Access + External Sink) | Blocks/redacts sensitive exfiltration before responses reach the LLM |

Full rule traceability is documented in [docs/owasp-mcp-matrix.md](docs/owasp-mcp-matrix.md).

---

## Open-Source Landscape Comparison

| Capability | **ToolLens v3.0** | Snyk `agent-scan` | Cisco `mcp-scanner` + `skill-scanner` | Highflame `ramparts` | Lasso `mcp-gateway` | EQTY `mcp-guardian` | Docker `mcp-gateway` | `agentgateway` |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **Multi-Language Static AST (Py/TS/JS/Go)** | Yes | Partial | Yes | Partial | No | No | No | No |
| **Live MCP Endpoint Prober (stdio/HTTP)** | Yes | Yes | Yes | Yes | No | No | Yes | Yes |
| **Runtime MITM Proxy (TOFU Rug-Pull)** | Yes (`-32099`) | No | No | No | Partial | Yes | Partial | Partial |
| **Runtime Prompt Injection / DLP / Redact** | Yes (`-32098`) | No | No | No | Yes | Partial | No | Partial |
| **Agent Skills, Plugins & Hooks Audit** | Yes | Yes | Yes | No | No | No | No | No |
| **OSV.dev Dependency CVE Checks** | Yes | No | No | No | No | No | Partial | No |
| **Custom YAML Rules (`--rules`)** | Yes | No | Yes | Yes | Yes | No | No | No |
| **Rootless Docker Honeypot Sandbox** | Yes | No | No | No | No | No | Containerized | No |
| **Optional Offline LLM Judge** | Yes | No | Yes | No | No | No | No | No |
| **Desktop App + Local Web Workbench** | Yes | CLI | CLI | CLI | Proxy | Desktop | CLI/Docker | Proxy |
| **Published Real-Corpus Benchmark** | 64 cases (CI) | — | — | — | — | — | — | — |

---

## Empirical 64-Case Real Benchmark

Evaluated across **64 real labeled MCP servers** from 4 unmodified public GitHub repositories (`0` skipped, positive threshold `verdict != safe`, `score >= 10.0`), with exact 95% Clopper–Pearson confidence intervals:

| Dataset | Role | Cases | Languages | TP | FP | TN | FN | Accuracy |
|---|---|---:|---|---:|---:|---:|---:|---:|
| `official_servers` (`modelcontextprotocol/servers`) | Benign | 35 | TS, Py | 0 | 0 | 35 | 0 | **100.0%** |
| `dvmcp` (`damn-vulnerable-MCP-server`) | Vulnerable | 15 | Py | 13 | 0 | 0 | 2 | **86.7%** |
| `vulnerable_mcp` (`integsec/VulnerableMCP`) | Vulnerable | 4 | TS | 4 | 0 | 0 | 0 | **100.0%** |
| `bad_mcp` (`canack/bad-mcp`) | Vulnerable | 10 | Go | 10 | 0 | 0 | 0 | **100.0%** |
| **Total (`N = 64`, `0` skipped)** | **35 Benign / 29 Vuln** | **64** | **Py, TS, Go** | **27** | **0** | **35** | **2** | **96.9%** |

| Metric | Value | 95% Clopper–Pearson CI |
|---|---:|---|
| **Precision** | **100.0%** | `[87.2%, 100.0%]` |
| **Recall** | **93.1%** | `[77.2%, 99.2%]` |
| **F1 Score** | **96.4%** | — |
| **False Positive Rate (FPR)** | **0.0%** | `[0.0%, 10.0%]` |

Reproduce locally and export thesis-ready LaTeX, Markdown, or CSV:

```bash
toollens bench --sync
toollens bench --real --latex
```

See [docs/benchmark-methodology.md](docs/benchmark-methodology.md) for commit SHAs, statistical formulas, and `booktabs` LaTeX tables.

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
        uses: MertAlii/ToolLens-Proxy@v3.0.0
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

Cross-platform desktop and web interface with Light and Pure Pitch-Black AMOLED themes, bilingual TR/EN support, project-scoped scan history, and an optional local AI Copilot.

| Overview (Pure Pitch-Black AMOLED) | Overview (Light Theme) |
| :---: | :---: |
| ![ToolLens Overview Dark](docs/assets/overview-v22-amoled.png) | ![ToolLens Overview Light](docs/assets/overview-v21-light.png) |

| Plugins & Skills Audit | 64-Case Real Benchmark |
| :---: | :---: |
| ![ToolLens Skills Audit](docs/assets/skills-v22-amoled.png) | ![ToolLens Benchmark](docs/assets/benchmark-v21-amoled.png) |

---

## CLI Reference

Global flags: `--lang tr|en` (auto-detects OS locale), `--json`.

| Command | Purpose | Example |
|---|---|---|
| `scan` | Scan directory, GitHub repo, HTTP/SSE URL, or stdio command | `toollens scan ./my-mcp --fail-on high --format sarif -o out.sarif` |
| `proxy` | Run stdio or Streamable HTTP/SSE MITM guard proxy | `toollens proxy --server-name app:srv --policy auto -- npx ...` |
| `wrap` | Preview diff or atomically wrap local AI client & plugin MCPs | `toollens wrap --client cursor --apply` |
| `unwrap` | Surgically unwrap client MCPs in-place (preserving later edits) | `toollens unwrap --client cursor --apply` |
| `pins` | List, inspect, remove, or clear SHA-256 TOFU contract pins | `toollens pins list` |
| `skills` | Audit local Agent Skills, plugins, hooks, and rules | `toollens skills --json` |
| `watch` | Monitor local MCP configs and skill files for drift | `toollens watch --once --json` |
| `honeypot` | Check Docker sandbox readiness or run target in container | `toollens honeypot --json` |
| `bench` | Sync/run the 64-case real benchmark & export LaTeX/MD/CSV | `toollens bench --real --latex` |
| `ai` / `chat` | Local TR/EN security Q&A with policy-gated tool approvals | `toollens chat --policy balanced` |
| `serve` / `ui` | Start localhost FastAPI backend (`127.0.0.1`) & Web UI | `toollens ui` |
| `doctor` | Check Python, SQLite WAL, rules, pins, and local MCP clients | `toollens doctor --json` |

---

## Documentation & License

- [Architecture & 4-Layer Defense Model](docs/architecture.md)
- [OWASP MCP01–MCP10 Traceability Matrix](docs/owasp-mcp-matrix.md)
- [Benchmark Methodology & Clopper–Pearson CIs](docs/benchmark-methodology.md)
- [ToolLens v3.0.0 Release Notes](docs/releases/v3.0.0.md)

Licensed under the [MIT License](LICENSE). Developed as a graduation thesis project at **Sivas Cumhuriyet University**.
