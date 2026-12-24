# ToolLens Benchmark Methodology & Empirical Evaluation (`v3.4.1`)

> **Canonical Measurement Date:** `2026-12-23`  
> **Version:** `v3.4.1`  
> **Single Source of Truth:** [`docs/benchmarks/v3.4.1-summary.json`](benchmarks/v3.4.1-summary.json) (committed snapshot checked in CI), [`docs/benchmarks/v3.4.1-heldout.json`](benchmarks/v3.4.1-heldout.json) (5-repo blind held-out eval), and local `~/.toollens/benchmarks/{latest_result,latest_ablation,latest_latency}.json`  
> **Principles:** Zero brand/repo whitelisting, no `demo`/`demos` exclusions, deterministic offline execution (`TOOLLENS_DISABLE_SCAN_AI_TRIAGE=1`). *Methodological note:* no separate held-out repository split exists yet; rules were iteratively refined against these 54 active repositories (7 empty `.git`-only directories from the original 61 clones were excluded).

## 1. Canonical Evaluation Corpus (`N = 207` Real MCP Cases Across 54 Repos, `0` Skipped)

ToolLens evaluates against **54 unmodified active public GitHub repositories** cached under `~/.toollens/benchmarks/`, yielding **207 real MCP cases** (`157` benign, `50` vulnerable; `Py: 112, TS: 73, Go: 13, JS: 9`) with `0` `INSUFFICIENT_EVIDENCE` outcomes.

**Corpus & Reporting Caveats:**
- **Repo-level benign FPR:** `16/47 (34.0%)` `[20.9%, 49.3%]` across non-empty benign repositories, because `113/157` benign cases originate from 4 large multi-server monorepos (`awslabs_mcp` 60, `official_servers` 35, `servers_archived` 14, `neo4j_mcp` 4). Case-level FPR (`8.9%`) weights every extracted subcase equally; because Clopper–Pearson assumes independent samples, case-level CIs are narrower than repo-level CIs.
- **Granularity:** `42/207` cases are whole-repo root scans and `87/207` cases had `tools_inspected == 0` (evaluated purely via source AST/rules).
- **Dataset-level labeling:** `expected_vuln` is assigned at the dataset level, so helper/template subcases inside `master_mcp` (such as prompt/resource templates) are counted as vulnerable in FN.

Positive detection threshold: `verdict != safe` (`score >= 10.0`).

### 1.1 Canonical `v3.4.0` Metrics (207-Case Real MCP + 40-Case Controlled Skills)

| Suite | Cases ($N$) | TP / FP / TN / FN | Precision (95% CI) | Recall (95% CI) | F1 Score | Accuracy (95% CI) | FPR (95% CI) |
|---|---:|---|---:|---:|---:|---:|---:|
| **Real MCP (`v3.4.0`, 54 Repos)** | 207 | `40 / 14 / 143 / 10` | **74.1%** `[60.3%, 85.0%]` | **80.0%** `[66.3%, 90.0%]` | **76.9%** | **88.4%** `[83.2%, 92.4%]` | **8.9%** `[5.0%, 14.5%]` |
| **Agent Skills (Controlled Unit Suite)** | 40 | `20 / 0 / 20 / 0` | **100.0%** `[83.2%, 100.0%]` | **100.0%** `[83.2%, 100.0%]` | **100.0%** | **100.0%** `[91.2%, 100.0%]` | **0.0%** `[0.0%, 16.8%]` |

### 1.2 Per-Language Breakdown (`N = 207`, `v3.4.0`)

| Language | Cases ($n$) | TP / FP / TN / FN | Precision | Recall | F1 Score | FPR | Accuracy |
|---|---:|---|---:|---:|---:|---:|---:|
| `Py` | 112 | `22 / 4 / 79 / 7` | 84.6% | 75.9% | 80.0% | 4.8% | 90.2% |
| `TS` | 73 | `4 / 8 / 61 / 0` | 33.3% | 100.0% | 50.0% | 11.6% | 89.0% |
| `Go` | 13 | `10 / 1 / 2 / 0` | 90.9% | 100.0% | 95.2% | 33.3% | 92.3% |
| `JS` | 9 | `4 / 1 / 1 / 3` | 80.0% | 57.1% | 66.7% | 50.0% | 55.6% |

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
| **`v3.4.0` (canonical)** | **`40 / 14 / 143 / 10`** | **74.1%** | **80.0%** | **76.9%** | **8.9%** | **88.4%** |

> *Historical Footnote (Not Current Canonical Benchmark):* An early 4-repo prototype summary (`official_servers`, `dvmcp`, `vulnerable_mcp`, `bad_mcp`; 64 cases) is superseded by the 54-repo / **207-case** canonical corpus above (`2026-12-23`). All current release claims, thesis tables, and automated checks (`scripts/check_doc_sync.py`) validate strictly against the 207-case `latest_result.json`.

## 4. 4-Stage Ablation Study (`N = 207`, `latest_ablation.json`)

| Configuration | TP / FP / TN / FN | Precision | Recall | F1 Score | FPR | Avg ms |
|---|---|---:|---:|---:|---:|---:|
| Regex Rules Only (`rules_raw`) | `28 / 56 / 101 / 22` | 33.3% | 56.0% | 41.8% | 35.7% | 264.11 |
| Rules + Canonical Normalization (`rules_norm`) | `28 / 56 / 101 / 22` | 33.3% | 56.0% | 41.8% | 35.7% | 229.51 |
| Rules + Norm + Multi-Lang AST & Metadata (`rules_norm_ast`) | `40 / 10 / 147 / 10` | **80.0%** | **80.0%** | **80.0%** | **6.4%** | 400.34 |
| Full Pipeline: AST + Metadata + SCA (`full_static_sca`) | `40 / 14 / 143 / 10` | 74.1% | 80.0% | 76.9% | 8.9% | 610.48 |

Note: `rules_raw` and `rules_norm` tie (`28/56/101/22`) on this corpus because text canonicalization targets zero-width/BiDi/Unicode-Tag/homoglyph evasion (covered by unit and Skill benchmark tests) that rarely appears in un-obfuscated public repositories. Adding SCA flags 4 additional legitimate unpinned `mcp.json` / dependency hygiene warnings (+4 FP), explaining the intentional precision trade-off between `rules_norm_ast` (`80.0%` F1) and `full_static_sca` (`76.9%` F1).

## 5. In-Process Guardrails Latency Micro-Benchmark (`N = 400` Frames, `latest_latency.json`)

> Measures Python `ProxyGuardrails` inspection logic directly with `_NoOpStore` (excludes OS stdio/HTTP transport framing, IPC I/O, and SQLite disk writes).

| Category | N | p50 (ms) | p95 (ms) | p99 (ms) | Mean (ms) | Throughput (FPS) |
|---|---:|---:|---:|---:|---:|---:|
| Clean `tools/call` | 200 | 0.121 | 0.136 | 0.165 | 0.223 | 4,481.7 |
| Poisoned `tools/call` (Block) | 100 | 0.194 | 0.252 | 0.356 | 0.204 | 4,901.6 |
| `tools/list` TOFU Rug-Pull | 50 | 1.027 | 1.375 | 8.466 | 1.196 | 836.2 |
| `sampling` / `elicitation` Guard | 50 | 0.269 | 0.419 | 0.644 | 0.306 | 3,268.6 |
| **Overall Proxy Inspection** | **400** | **0.1848** | **1.038** | **1.331** | **0.350** | **2,854.7** |

## 6. Blind Held-Out Evaluation (`N = 5` Unseen Public MCP Repos, `v3.4.1`)

Evaluated once with zero post-evaluation rule tuning against 5 public MCP servers excluded from the 54-repo dev corpus ([`docs/benchmarks/v3.4.1-heldout.json`](benchmarks/v3.4.1-heldout.json)):

| Repo | Language | Commit SHA | Files | Tools | Score | Verdict | Rule IDs |
|---|---|---|---:|---:|---:|---|---|
| `motherduck_mcp` | Python | `181ad176d099` | 12 | 5 | 2.21 | `safe` | `MCP01-ENV-SECRET-ACCESS` (×3) |
| `meilisearch_mcp` | Python | `40194cbbbd1b` | 14 | 26 | 0.00 | `safe` | — |
| `jupyter_mcp` | Python | `b63aa935e67c` | 81 | 24 | 0.00 | `safe` | — |
| `slack_mcp` | Go | `b88c0de3f706` | 36 | 0 | 2.22 | `safe` | `MCP01-ENV-SECRET-ACCESS` (×22) |
| `mongodb_mcp` | TypeScript | `b30919cf83d8` | 418 | 0 | 99.75 | `critical_risk` | `MCP01-BULK-ENV-EXFIL`, `MCP01-ENV-SECRET-ACCESS`, `MCP03-UNICODE-STEGO`, `MCP05-UNSAFE-EXEC`, `MCP10-DLP-PRIVATE-KEY` |

Outcome: **`4/5 safe`**, **`1/5 critical_risk`**, **`0` `insufficient_evidence`**.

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
  \caption{ToolLens v3.4.0 MCP Security Benchmark ($N=207$, 54 Repos, 95\% Clopper--Pearson CI)}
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
