<div align="center">

<img src="site/assets/toollens-logo.png" alt="ToolLens Logo" width="84" />

# ToolLens v1.0

**Local-First MCP Security Workbench, Multi-Language AST Analyzer & Real-Time Runtime Proxy**

[English](README.md) · [Türkçe](README.tr.md) · [Architecture](docs/architecture.md) · [OWASP Matrix](docs/owasp-mcp-matrix.md) · [Benchmark](docs/benchmark-methodology.md) · [Jury Demo](docs/jury-defense-demo.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Python 3.11–3.13](https://img.shields.io/badge/Python-3.11--3.13-3776AB.svg)](pyproject.toml)
[![OWASP MCP01–MCP10](https://img.shields.io/badge/OWASP-MCP01--MCP10-0d44e8.svg)](docs/owasp-mcp-matrix.md)
[![Benchmark Precision](https://img.shields.io/badge/Precision-100.0%25%20(0%25%20FPR)-10b981.svg)](docs/benchmark-methodology.md)

</div>

---

ToolLens inspects Model Context Protocol (MCP) servers, AI agent skills, plugins, and runtime JSON-RPC traffic **100% locally** before untrusted tools, hidden instructions, or secret leaks ever reach your model.

## Visual Showcase (Apple Liquid Glass · Paper White & AMOLED Dark)

| Onboarding Setup (`splash-glass.png`) | Paper White Bento Home (`home-white.png`) |
| :---: | :---: |
| ![ToolLens Apple Glass Welcome](docs/assets/splash-glass.png) | ![ToolLens Paper White Home](docs/assets/home-white.png) |

| AMOLED Dark Home (`home-amoled.png`) | Live Guard `-32099`/`-32098` (`guard-amoled.png`) |
| :---: | :---: |
| ![ToolLens AMOLED Dark Home](docs/assets/home-amoled.png) | ![ToolLens Live Runtime Guard](docs/assets/guard-amoled.png) |

| Real 36-Case Benchmark (`benchmark-white.png`) |
| :---: |
| ![ToolLens Benchmark Results](docs/assets/benchmark-white.png) |

---

## Core Architecture (4-Layer Defense-in-Depth)

1. **Canonical Normalization & OWASP MCP01–MCP10 Signatures** (`src/toollens/core/`):
   Strips ANSI escapes, zero-width characters, BiDi controls, and Unicode Tag blocks (`U+E0000..U+E007F`), applies NFKC + Cyrillic/Greek homoglyph folding, and executes `.finditer()` signatures across all text.
2. **Multi-Language Tree-sitter AST & Surface Parity** (`src/toollens/analyzers/`):
   Parses **Python, TypeScript, JavaScript, and Go** MCP servers (`@mcp.tool`, `server.tool`, `server.setRequestHandler`, `mcp.NewTool`), routes all extracted surfaces through `metadata.py` (`Static == Live == Proxy`), audits Agent Skills/Plugins/Hooks (`SKILL.md`, `.cursorrules`, `CLAUDE.md`, `AGENTS.md`), and detects per-client cross-server Lethal Trifecta & shadowing.
3. **Black-Box Probing, Hardened Honeypot & SSRF-Safe Research**:
   Probes live `stdio` / `HTTP+SSE` MCP endpoints (`16 MiB` framing, pagination cycle guard), runs an optional rootless Docker honeypot (`--rm --read-only --cap-drop=ALL --security-opt=no-new-privileges --pids-limit=64 --network=none`), and fetches external docs strictly through `core/ssrf.py` (`safe_fetch`, <=3 validated hops, blocking RFC1918/loopback/metadata/IPv6-mapped IPv4).
4. **Real-Time MITM Runtime Guard Proxy** (`src/toollens/proxy/`):
   Wraps any of 7 local AI clients (**Antigravity, Codex, Claude Desktop, Claude Code, Cursor, VS Code, Windsurf**) with atomic backup/restore, thread-safe SHA-256 TOFU pinning (`~/.toollens/pins.json`), JSON-RPC **`-32099`** rug-pull kill switch, and **`-32098`** prompt injection & DLP quarantine.

See [docs/architecture.md](docs/architecture.md) for Mermaid sequence diagrams, Noisy-OR scoring formulas, and the 22 structural invariants.

---

## Quick Start

### Python CLI & Web Workbench (`uv`)

```powershell
git clone https://github.com/MertAlii/ToolLens-Proxy.git
cd ToolLens-Proxy
uv sync --python 3.12 --extra dev
uv run --python 3.12 toollens ui
```

### Docker (Multi-Stage)

```powershell
docker build -t toollens .
docker run --rm -p 127.0.0.1:8765:8765 toollens
```

### Tauri v2 Desktop App (`desktop/src-tauri/`)

```powershell
Set-Location desktop\src-tauri
cargo check
```

The Tauri v2 desktop shell embeds native Mica/Acrylic/Liquid Glass window vibrancy, manages the local `127.0.0.1` FastAPI backend with ephemeral `X-ToolLens-Token` IPC auth, and streams live `-32099` / `-32098` SSE alerts to OS system tray notifications.

---

## Full CLI Reference

Global options: `--lang tr|en` (auto-detects OS locale by default), `--json`.

| Command | Purpose | Example |
|---|---|---|
| `scan` | Scan directory, GitHub repo, HTTP/SSE URL, or stdio command | `toollens scan ./my-mcp --sarif -o report.sarif` |
| `proxy` | Run stdio or HTTP/SSE MITM guard proxy (or `--live-test`) | `toollens proxy --live-test --json` |
| `wrap` | Preview unified diff or atomically wrap 7 local client MCP configs | `toollens wrap --client cursor --apply` |
| `unwrap` | 1-click restore client MCP configs from timestamped backups | `toollens unwrap --client cursor --apply` |
| `pins` | List, remove, or clear SHA-256 TOFU contract pins | `toollens pins list` |
| `watch` | Monitor local client MCP configs and skill files for drift | `toollens watch --once --json` |
| `skills` | Audit Antigravity, Claude, Codex, Cursor & custom skills/plugins/hooks | `toollens skills --json` |
| `honeypot` | Check Docker sandbox readiness or execute command in hardened container | `toollens honeypot --json` |
| `bench` | Sync/run the 36-case real MCP benchmark & export LaTeX/MD/CSV | `toollens bench --real --latex` |
| `ai` | Single-shot TR/EN security Q&A with live `<thought>` traces | `toollens ai "Explain MCP03 findings" --target .` |
| `chat` | Interactive terminal AI assistant with `[y/N]` mutating tool gates | `toollens chat --policy balanced` |
| `serve` | Start the localhost-hardened FastAPI web API & SPA server | `toollens serve --host 127.0.0.1 --port 8765` |
| `ui` | Start the local server and launch the Web UI in your browser | `toollens ui` |
| `doctor` | Check Python, SQLite WAL mode, rules, pins, and local client MCPs | `toollens doctor --json` |

---

## Real-World Benchmark (`N = 36` Cases, `0` Skipped)

Evaluated across 4 unmodified external repositories (`official_servers`, `dvmcp`, `vulnerable_mcp`, `bad_mcp` Go servers) at positive threshold `verdict != safe` (`score >= 10.0`):

| Evaluation | Cases | TP / FP / TN / FN | Precision | Recall | F1 | FPR |
|---|---:|---|---:|---:|---:|---:|
| ToolLens v4 Baseline | 21 + 1 skip | `10 / 2 / 5 / 4` | 83.3% | 71.4% | 76.9% | 28.6% |
| **ToolLens v1.0 (Current)** | **36 (`0` skip)** | **`27 / 0 / 7 / 2`** | **100.0%** `[87.2%, 100.0%]` | **93.1%** `[77.2%, 99.2%]` | **96.4%** | **0.0%** `[0.0%, 41.0%]` |

---

## Documentation

- [Architecture, Sequence Diagrams & 22 Invariants](docs/architecture.md)
- [OWASP MCP01–MCP10 Traceability Matrix](docs/owasp-mcp-matrix.md)
- [Benchmark Methodology, Clopper–Pearson CIs & LaTeX Output](docs/benchmark-methodology.md)
- [5-Minute Jury Defense Live Demo Script](docs/jury-defense-demo.md)

Licensed under the [MIT License](LICENSE).
