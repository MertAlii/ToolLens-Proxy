# Jury Defense 5-Minute Live Demo Script

Target duration: **5 minutes**. Everything runs 100% locally with zero cloud tokens required.

## Minute 0:00–1:00 — Launch, Apple Glass Onboarding & Docker Check
1. Start the local workbench (or open the Tauri v2 desktop app):
   ```powershell
   uv run --python 3.12 toollens ui
   ```
2. Show **Stage 1 -> Stage 2** Apple Liquid Glass onboarding card:
   - Toggle live between **Paper White (`#ffffff`)** and **AMOLED Black (`#000000`)**.
   - Toggle **Türkçe / English** live.
   - Click **Check Docker** (`GET /api/system/docker?refresh=true`) to demonstrate the 8s TTL / 2.0s bounded Docker probe and non-blocking graceful fallback when Docker is stopped.
   - Click **Launch App**.

## Minute 1:00–2:00 — Modular Bento Home & Pre-Flight Scan
1. On `/`, point out the modular Bento layout:
   - **Local MCP Clients** (7-client discovery across Antigravity, Codex, Claude Desktop, Claude Code, Cursor, VS Code, Windsurf).
   - **Skill Scanner** & **Plugins & Hooks** counters.
2. Scan a vulnerable MCP challenge directory (e.g., `C:\Users\merta\.toollens\benchmarks\dvmcp\challenges\easy\challenge3`) or an official reference server (`official_servers/src/fetch`) and show the animated Noisy-OR risk ring, OWASP `MCP01`–`MCP10` finding cards, and one-click **SARIF 2.1.0 / HTML / JSON** export.

## Minute 2:00–3:00 — Live `-32099` / `-32098` Proxy Attack & OS Notification
1. Navigate to **`/guard`** (Live Runtime Guard).
2. Click **Live Attack Test** (`POST /api/guard/live-test`).
3. Highlight the real-time interception cards & live SSE stream:
   - **`-32099`**: Mid-session TOFU SHA-256 Rug-Pull schema mutation blocked.
   - **`-32098`**: Evasion-obfuscated Prompt Injection (`<IMPO\x1b[0mRTANT>`) and DLP secret leak (`AKIA\u200b...`) quarantined before reaching the LLM.
4. Show a **Diff Preview -> Backup + Wrap -> 1-Click Restore** cycle on one local client config.

## Minute 3:00–4:00 — Antigravity / Claude / Codex Skills, Plugins & Hooks Audit
1. Navigate to **`/skills`**.
2. Filter across **Antigravity / Claude / Codex / Cursor** to show live discovery of installed skills, plugins, hooks, and `.cursorrules` / `CLAUDE.md` / `AGENTS.md` files.
3. Click **Ask AI** on a finding to open the expandable `440px <-> 760px` **AI Assistant Drawer**, pointing out:
   - Collapsible `<thought>` reasoning accordion (safe against Turkish `İ` offset shifts).
   - Policy gate (`balanced` requires explicit user approval before mutating tools execute).

## Minute 4:00–5:00 — CLI Power & Reproducible 36-Case Benchmark (`booktabs` LaTeX)
1. Open `/benchmark` to show the **36-case, 0-skipped** evaluation across `official_servers`, `dvmcp`, `vulnerable_mcp`, and all 10 Go `bad_mcp` servers (**100.0% Precision**, **93.1% Recall**, **96.4% F1**, **0.0% FPR**) with **95% Clopper–Pearson CIs**.
2. In the terminal, conclude with:
   ```powershell
   uv run --python 3.12 toollens doctor --json
   uv run --python 3.12 toollens bench --real --latex
   ```
   and explain how the `booktabs` LaTeX table drops directly into the thesis document.
