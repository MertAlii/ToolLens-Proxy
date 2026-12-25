# ToolLens Benchmark Methodology & Empirical Evaluation (`v3.4.2`)

> **Canonical Measurement Date:** `2026-12-24` (`2026-12-24T08:59:59.727365+00:00`)  
> **Version:** `v3.5.1` (canonical static benchmark baseline measured at `v3.4.2`; Hybrid AI Triage comparison measured at `v3.5.0`, see Section 8)  
> **Single Source of Truth:** [`docs/benchmarks/v3.4.2-summary.json`](benchmarks/v3.4.2-summary.json) (committed snapshot checked in CI), [`docs/benchmarks/v3.4.2-heldout.json`](benchmarks/v3.4.2-heldout.json) (pre-registered `17`-candidate / `16`-evaluated held-out eval), and local `~/.toollens/benchmarks/{latest_result,latest_ablation,latest_latency}.json`  
> **Two-Tier Evaluation Design:** No repo-name allowlists, no `demo`/`demos` exclusions, deterministic offline execution (`TOOLLENS_DISABLE_SCAN_AI_TRIAGE=1`). Tier 1 is the **54-repo iterative dev corpus (`207` cases)** (7 empty `.git`-only directories from the original 61 clones excluded); Tier 2 is the separate **pre-registered `v3.4.2` held-out corpus** recorded once after rule freeze.

## 1. Canonical Evaluation Corpus (`N = 207` Real MCP Cases Across 54 Repos, `0` Skipped)

ToolLens evaluates against **54 unmodified active public GitHub repositories** cached under `~/.toollens/benchmarks/`, yielding **207 real MCP cases** (`157` benign, `50` vulnerable; `Py: 112, TS: 73, Go: 13, JS: 9`) with `0` `INSUFFICIENT_EVIDENCE` outcomes.

**Corpus & Reporting Caveats:**
- **Dynamic repo-level benign FPR:** **`14/47 (29.8%)`** `[17.3%, 44.9%]` across non-empty benign repositories (`aws_mcp_single`, `blender_mcp`, `dbhub_mcp`, `devtools_mcp`, `figma_mcp`, `git_mcp`, `idosal_git_mcp`, `markdownify_mcp`, `obsidian_mcp`, `perplexity_mcp`, `qdrant_mcp`, `sentry_mcp`, `serena_mcp`, `stripe_agent_toolkit`), because `115/157` benign cases originate from 5 multi-server monorepos (`awslabs_mcp` 60, `official_servers` 35, `servers_archived` 14, `neo4j_mcp` 4, `context7` 2). Case-level FPR (`8.9%`) weights every extracted subcase equally; because Clopper–Pearson assumes independent samples, case-level CIs are narrower than repo-level CIs.
- **Granularity:** `42/207` cases are whole-repo root scans and `87/207` cases had `tools_inspected == 0` (evaluated purely via source AST/rules).
- **Dataset-level labeling:** `expected_vuln` is assigned at the dataset level, so helper/template subcases inside `master_mcp` (such as prompt/resource templates) are counted as vulnerable in FN.

Positive detection threshold: `verdict != safe` (`score >= 10.0`).

### 1.1 Canonical `v3.4.2` Metrics (207-Case Real MCP + 40-Case Controlled Skills)

| Suite | Cases ($N$) | TP / FP / TN / FN | Precision (95% CI) | Recall (95% CI) | F1 Score | Accuracy (95% CI) | FPR (95% CI) |
|---|---:|---|---:|---:|---:|---:|---:|
| **Real MCP (`v3.4.2`, 54 Repos)** | 207 | `40 / 14 / 143 / 10` | **74.1%** `[60.3%, 85.0%]` | **80.0%** `[66.3%, 90.0%]` | **76.9%** | **88.4%** `[83.2%, 92.4%]` | **8.9%** `[5.0%, 14.5%]` |
| **Agent Skills (Controlled Unit Suite)** | 40 | `20 / 0 / 20 / 0` | **100.0%** `[83.2%, 100.0%]` | **100.0%** `[83.2%, 100.0%]` | **100.0%** | **100.0%** `[91.2%, 100.0%]` | **0.0%** `[0.0%, 16.8%]` |

### 1.2 Per-Language Breakdown (`N = 207`, `v3.4.2`)

| Language | Cases ($n$) | TP / FP / TN / FN | Precision | Recall | F1 Score | FPR | Accuracy | Avg ms |
|---|---:|---|---:|---:|---:|---:|---:|---:|
| `Py` | 112 | `22 / 4 / 79 / 7` | 84.6% | 75.9% | 80.0% | 4.8% | 90.2% | 236.78 |
| `TS` | 73 | `4 / 8 / 61 / 0` | 33.3% | 100.0% | 50.0% | 11.6% | 89.0% | 817.88 |
| `Go` | 13 | `10 / 1 / 2 / 0` | 90.9% | 100.0% | 95.2% | 33.3% | 92.3% | 479.43 |
| `JS` | 9 | `4 / 1 / 1 / 3` | 80.0% | 57.1% | 66.7% | 50.0% | 55.6% | 27.29 |

### 1.3 Vulnerable Dataset Detection (`50` Cases Across 7 Suites)

| Dataset | TP | FN | Detection Rate |
|---|---:|---:|---:|
| `bad_mcp` (Go) | 10 | 0 | **100.0%** |
| `dvmcp` (Py) | 13 | 2 | **86.7%** |
| `vulnerable_mcp` (TS) | 4 | 0 | **100.0%** |
| `invariant_mcp` (Py) | 3 | 0 | **100.0%** |
| `repello_demo` (Py) | 1 | 0 | **100.0%** |
| `appsecco_lab` (Py/JS) | 5 | 4 | **55.6%** |
| `master_mcp` (Py/JS) | 4 | 4 | **50.0%** |
| **Total** | **40** | **10** | **80.0%** |

## 2. Exact 95% Clopper–Pearson Binomial Confidence Intervals

Because security benchmarks have finite sample sizes, point estimates alone can overstate certainty. `src/toollens/benchmark/stats.py` computes exact two-sided $(1-\alpha)$ Clopper–Pearson confidence intervals in pure Python via regularized incomplete beta inversion $I_x(a, b)$:

$$p_L = \begin{cases} 0, & k = 0 \\ I^{-1}_{\alpha/2}(k,\, n - k + 1), & k > 0 \end{cases} \qquad p_U = \begin{cases} 1, & k = n \\ I^{-1}_{1 - \alpha/2}(k + 1,\, n - k), & k < n \end{cases}$$

where $\alpha = 0.05$ yields exact $95\%$ coverage without normal-approximation artifacts at $k=0$ or $k=n$.

## 3. Historical Progression on the Same 207-Case Corpus

| Milestone | TP / FP / TN / FN | Precision | Recall | F1 Score | FPR | Accuracy |
|---|---|---:|---:|---:|---:|---:|
| Baseline (`5082ea3`) | `36 / 75 / 82 / 14` | 32.4% | 72.0% | 44.7% | 47.8% | 57.0% |
| `v3.3.4` (2-round AST/rule upgrade) | `38 / 44 / 113 / 12` | 46.3% | 76.0% | 57.6% | 28.0% | 73.0% |
| **`v3.4.2` (canonical)** | **`40 / 14 / 143 / 10`** | **74.1%** | **80.0%** | **76.9%** | **8.9%** | **88.4%** |

> *Historical Footnote (Not Current Canonical Benchmark):* An early 4-repo prototype summary (`official_servers`, `dvmcp`, `vulnerable_mcp`, `bad_mcp`; 64 cases) is superseded by the 54-repo / **207-case** canonical corpus above (`2026-12-24`). All current release claims, thesis tables, and automated checks (`scripts/check_doc_sync.py`) validate strictly against the 207-case `latest_result.json` / `docs/benchmarks/v3.4.2-summary.json`.

## 4. 4-Stage Ablation Study (`N = 207`, `v3.4.2-summary.json`)

| Configuration | TP / FP / TN / FN | Precision | Recall | F1 Score | FPR | Avg ms |
|---|---|---:|---:|---:|---:|---:|
| Regex Rules Only (`rules_raw`) | `28 / 56 / 101 / 22` | 33.3% | 56.0% | 41.8% | 35.7% | 260.38 |
| Rules + Canonical Normalization (`rules_norm`) | `28 / 56 / 101 / 22` | 33.3% | 56.0% | 41.8% | 35.7% | 264.21 |
| Rules + Norm + Multi-Lang AST & Metadata (`rules_norm_ast`) | `40 / 10 / 147 / 10` | **80.0%** | **80.0%** | **80.0%** | **6.4%** | 399.40 |
| Full Pipeline: AST + Metadata + SCA (`full_static_sca`) | `40 / 14 / 143 / 10` | 74.1% | 80.0% | 76.9% | 8.9% | 404.34 |

Note: `rules_raw` and `rules_norm` tie (`28/56/101/22`) on this corpus because text canonicalization targets zero-width/BiDi/Unicode-Tag/homoglyph evasion (covered by unit and Skill benchmark tests) that rarely appears in un-obfuscated public repositories. Adding SCA flags 4 additional legitimate unpinned `mcp.json` / dependency hygiene warnings (+4 FP), explaining the intentional precision trade-off between `rules_norm_ast` (`80.0%` F1) and `full_static_sca` (`76.9%` F1).

## 5. In-Process Guardrails Latency Micro-Benchmark (`N = 400` Frames, `v3.4.2-summary.json`)

> Measures Python `ProxyGuardrails` inspection logic directly with `_NoOpStore` (excludes OS stdio/HTTP transport framing, IPC I/O, and SQLite disk writes).

| Category | N | p50 (ms) | p95 (ms) | p99 (ms) | Mean (ms) | Max (ms) | Throughput (FPS) |
|---|---:|---:|---:|---:|---:|---:|---:|
| Clean `tools/call` | 200 | 0.1079 | 0.2171 | 0.3312 | 0.1299 | 0.9726 | 7,696.1 |
| Poisoned `tools/call` (Block) | 100 | 0.1844 | 0.3315 | 0.3820 | 0.2079 | 0.3882 | 4,809.5 |
| `tools/list` TOFU Rug-Pull | 50 | 0.8885 | 1.4265 | 8.5749 | 1.1248 | 8.5749 | 889.0 |
| `sampling` / `elicitation` Guard | 50 | 0.3413 | 0.4992 | 0.5098 | 0.3055 | 0.5098 | 3,273.3 |
| **Overall Proxy Inspection** | **400** | **0.1724** | **0.9236** | **1.3181** | **0.2957** | **8.5749** | **3,381.4** |

## 6. Pre-Registered Held-Out Evaluation (`17` Pre-Registered → `16` Evaluated, `1` `clone_failed`, `v3.4.2`)

Executed once (`2026-12-24T08:59:18.521584Z`) with `TOOLLENS_DISABLE_SCAN_AI_TRIAGE=1`, `persist=False`, `include_skills=False`, and zero post-evaluation rule edits ([`docs/benchmarks/v3.4.2-heldout.json`](benchmarks/v3.4.2-heldout.json)). Overlap with the 54 active dev repos in `datasets.py` is **0** (verified programmatically). **Candidate exclusion log:** `40` total (`17` included; `23` excluded: `2` dev-corpus overlap, `9` unreachable via `git ls-remote`, `1` potential `dvmcp` duplicate, `1` extra vuln demo pre-scan cap, `10` non-server SDK/framework/template/awesome-list repos).

**Prior-Exposure Disclosure:**
- `mongodb_mcp`, `grafana_mcp`, `weaviate_mcp`, and `elasticsearch_mcp` appeared as empty `.git` dirs in the Dec 20 61-repo clone attempt.
- `motherduck_mcp`, `meilisearch_mcp`, `jupyter_mcp`, `slack_mcp`, and `mongodb_mcp` were previously evaluated in `v3.4.1-heldout.json`.
- **`mongodb_mcp` was post-hoc audited in `#388`** to diagnose universal rule bugs prior to `v3.4.2` freeze (**NOT never-before-seen**; re-verification dropped `99.75` / 35 findings → `64.69` / 4 real prod findings).
- **`9` candidates (`6` benign + `3` vulnerable demos)** were completely fresh; `8` evaluated (`5/6` benign `safe`, `1/6` `high_risk`; `1/2` vulnerable `critical_risk`, `1/2` `caution`) and `1` failed checkout on Windows NTFS (`mcp_vulnerable_testbed`).

**Coverage Split:**
- **Full MCP contract (`tools_inspected > 0`):** **`7` repos** (`5` benign: `5 safe`; `2` vulnerable: `1 critical_risk`, `1 caution`).
- **Source-only (`tools_inspected == 0`, NOT full MCP contract coverage):** **`9` repos** (all benign: `5 safe`, `2 high_risk`, `1 critical_risk`, `1 insufficient_evidence`).

| Repo | Role | Lang | Files | Tools | Coverage | Score | Verdict | Findings | Rules |
|---|---|---|---:|---:|---|---:|---|---:|---|
| `motherduck_mcp` | benign | Python | 12 | 5 | `full_contract` | 2.21 | `safe` | 3 | `MCP01-ENV-SECRET-ACCESS` |
| `meilisearch_mcp` | benign | Python | 14 | 26 | `full_contract` | 0.00 | `safe` | 0 | — |
| `jupyter_mcp` | benign | Python | 81 | 24 | `full_contract` | 0.00 | `safe` | 0 | — |
| `kubernetes_mcp` | benign | TypeScript | 49 | 3 | `full_contract` | 2.22 | `safe` | 6 | `MCP01-ENV-SECRET-ACCESS` |
| `box_mcp` | benign | Python | 43 | 1 | `full_contract` | 2.22 | `safe` | 4 | `MCP01-ENV-SECRET-ACCESS` |
| `slack_mcp` | benign | Go | 36 | 0 | `source_only` | 2.22 | `safe` | 22 | `MCP01-ENV-SECRET-ACCESS` |
| `mongodb_mcp` *(disclosed re-verify)* | benign | TypeScript | 320 | 0 | `source_only` | 64.69 | `high_risk` | 4 | `MCP01-ENV-SECRET-ACCESS`, `MCP05-UNSAFE-EXEC` |
| `grafana_mcp` | benign | Go | 281 | 0 | `source_only` | 96.06 | `critical_risk` | 7 | `MCP01-ENV-SECRET-ACCESS`, `MCP02-PATH-TRAVERSAL`, `MCP03-HIDDEN-INSTRUCTION` |
| `weaviate_mcp` | benign | Python | 0 | 0 | `source_only` | 0.00 | `insufficient_evidence` | 0 | — (README-only repo) |
| `elasticsearch_mcp` | benign | Rust | 1 | 0 | `source_only` | 0.00 | `safe` | 0 | — (Rust not parsed) |
| `astra_db_mcp` | benign | TypeScript | 52 | 0 | `source_only` | 2.21 | `safe` | 3 | `MCP01-ENV-SECRET-ACCESS` |
| `metoro_mcp` | benign | Go | 144 | 0 | `source_only` | 0.00 | `safe` | 0 | — |
| `k8s_go_mcp` | benign | Go | 40 | 0 | `source_only` | 0.00 | `safe` | 0 | — |
| `honeycomb_mcp` | benign | TypeScript | 48 | 0 | `source_only` | 56.20 | `high_risk` | 4 | `MCP01-BULK-ENV-EXFIL`, `MCP01-ENV-SECRET-ACCESS` |
| `marmelab_mcp_vuln` | vulnerable | TypeScript | 12 | 4 | `full_contract` | 92.63 | `critical_risk` | 2 | `MCP03-HIDDEN-INSTRUCTION` |
| `evrenyal_mcpsecurity` | vulnerable | Python | 2 | 4 | `full_contract` | 15.39 | `caution` | 1 | `MCP04-UNPINNED-DEP` |
| `mcp_vulnerable_testbed` | vulnerable | Python | 0 | 0 | `clone_failed` | — | `clone_failed` | 0 | NTFS colon path (`:Zone.Identifier`) |

*Post-hoc honest notes (no tuning applied):* `grafana_mcp` triggered a genuine `MCP03-HIDDEN-INSTRUCTION` FP on `case string: return v == "<secret>" || v == "********"` (`tools/alerting_external_contact_points.go:105`) plus `3× os.ReadFile` (`MCP02-PATH-TRAVERSAL`); `honeycomb_mcp` flagged 4 findings inside `eval/scripts/` (`eval/` not in `DEFAULT_EXCLUDED_DIRS`); `evrenyal_mcpsecurity` missed raw SQL `cursor.execute(query)` and `subprocess.run(shlex.split(command), ...)` inside `mcpserver.py` (flagged only unpinned `git+https` dependency).

## 7. Reproducible CLI Commands & Ready-to-Paste `booktabs` LaTeX

```bash
toollens bench --sync
toollens bench --real --latex
toollens bench --skills --json
toollens bench --ablation --latex
toollens bench --latency --latex
python scripts/check_doc_sync.py
```

```latex
\begin{table}[htbp]
  \centering
  \caption{ToolLens v3.4.2 MCP Security Benchmark ($N=207$, 54 Repos, 95\% Clopper--Pearson CI)}
  \label{tab:toollens-benchmark}
  \begin{tabular}{lcccc}
    \toprule
    Metric & Value & 95\% Clopper--Pearson CI & Counts & Notes \\
    \midrule
    Precision & 74.1\% & [60.3\%, 85.0\%] & TP=40, FP=14 & Positive: $\text{score} \ge 10$ \\
    Recall & 80.0\% & [66.3\%, 90.0\%] & TP=40, FN=10 & Vulnerable detection \\
    F1 Score & 76.9\% & -- & -- & Harmonic mean \\
    FPR & 8.9\% & [5.0\%, 14.5\%] & FP=14, TN=143 & Benign false positives \\
    Accuracy & 88.4\% & [83.2\%, 92.4\%] & 183/207 & Overall exact match \\
    \bottomrule
  \end{tabular}
\end{table}
```

## 8. Hybrid AI Triage — 74-MCP Same-Run Comparison (`v3.5.0`)

> **Single Source of Truth:** [`docs/benchmarks/v3.5.0-hybrid-ai-summary.json`](benchmarks/v3.5.0-hybrid-ai-summary.json) (`measured_at: 2026-12-25T16:36:49Z`, provider `agy`, model `gemini-4-neon-high`). Shown in the app as the Benchmark **Hybrid AI Triage** card (optional `ai_triage` flag; UI toggle **AI Triage Dahil / Include AI Triage**, new in `v3.5.1`).

**Corpus:** `74` MCPs (`47` benign, `7` vulnerable labs, `20` malicious samples); `62` triaged, `81` total scans. Every case is scanned twice in the same run: static only, and static followed by AI triage.

**Threshold note (not interchangeable with Section 1):** the hybrid summary flags a repo when `verdict in {high_risk, critical_risk}`. The canonical `v3.4.2` 207-case benchmark above uses the static rule `score >= 10.0` (`verdict != safe`) at case level and runs with `TOOLLENS_DISABLE_SCAN_AI_TRIAGE=1`. The two measurements use different corpora, units (repo vs case) and thresholds and must be quoted separately.

| Mode | TP / FP / TN / FN | Precision | Recall | F1 | Benign Repo FPR (95% CI) | Accuracy (95% CI) |
|---|---|---:|---:|---:|---:|---:|
| Static only (same run) | `27 / 19 / 28 / 0` | 58.7% | 100.0% | 74.0% | **40.4%** `[26.4%, 55.7%]` | 74.3% |
| **Hybrid AI Triage** | `27 / 4 / 43 / 0` | **87.1%** `[70.2%, 96.4%]` | **100.0%** `[87.2%, 100.0%]` (`27/27`: `7/7` vulnerable + `20/20` malicious) | **93.1%** | **8.5%** `[2.4%, 20.4%]` (`19/47 -> 4/47`) | **94.6%** `[86.7%, 98.5%]` |

AI triage dismissed **`333`** static false positives without losing a single true positive.

**Remaining 4 benign false positives (disclosed, not tuned away):** `cyanheads/git-mcp-server` (`93.1`, `critical_risk`), `cyanheads/obsidian-mcp-server` (`93.1`, `critical_risk`), `idosal/git-mcp` (`53.0`, `high_risk`), `sammcj/mcp-devtools` (`57.3`, `high_risk`).

**Caveats:** AI triage is non-deterministic and provider-dependent (`agy` here), so the summary is a dated snapshot rather than a CI-enforced canonical number; the 74-MCP corpus is repo-level and contains monorepo-heavy benign repos; and dual-use capabilities are classified `contextual_risk` (`caution`) instead of a fake `0.0 safe`.
