# ToolLens Benchmark Methodology & Empirical Evaluation

## 1. External Evaluation Corpus (`N = 64` Real Sub-Servers, `0` Skipped)

ToolLens evaluates against 4 unmodified external GitHub repositories cached under `~/.toollens/benchmarks/`, with zero synthetic canary domains in rules (`owasp_mcp.yaml`) and zero skipped cases across Python, TypeScript/JavaScript, and Go. Every dataset and case carries plain TR/EN descriptions and clickable GitHub permalinks:

| Dataset ID | Repository | Role | Pinned Commit SHA | Commit Date (ISO-8601) | Discovered Cases | Languages |
|---|---|---|---|---|---:|---|
| `official_servers` | `https://github.com/modelcontextprotocol/servers.git` | Benign | `e849e7cd19678b358ec1cd0465a74e122b6443c1` | `2026-12-05T03:56:36-05:00` | 35 | TS, Py |
| `dvmcp` | `https://github.com/harishsg993010/damn-vulnerable-MCP-server.git` | Vulnerable | `cdc4c6b5b76353203effcb26058e50fa6067d3a6` | `2026-11-01T11:05:55-06:00` | 15 | Py (15) |
| `vulnerable_mcp` | `https://github.com/integsec/VulnerableMCP.git` | Vulnerable | `4cfe46227ceb56e1cbaf36233f8e9ce4ac7fbca1` | `2026-04-24T04:34:30+08:00` | 4 | TS (4) |
| `bad_mcp` | `https://github.com/canack/bad-mcp.git` | Vulnerable | `0d66abba39dae941c1855262650609f856b53005` | `2026-02-09T16:59:43+03:00` | 10 | Go (10) |
| **Total** | **4 External Corpora** | **35 Benign / 29 Vulnerable** | — | — | **64 (0 skipped)** | **Py, TS, Go** |

Positive detection threshold: `verdict != safe` (`score >= 10.0`).

## 2. Exact 95% Clopper–Pearson Binomial Confidence Intervals

Because security benchmarks have finite sample sizes ($N=64$), point estimates alone can overstate certainty. `src/toollens/benchmark/stats.py` computes exact two-sided $(1-\alpha)$ Clopper–Pearson confidence intervals in pure Python via regularized incomplete beta inversion $I_x(a, b)$:

$$p_L = \begin{cases} 0, & k = 0 \\ I^{-1}_{\alpha/2}(k,\, n - k + 1), & k > 0 \end{cases} \qquad p_U = \begin{cases} 1, & k = n \\ I^{-1}_{1 - \alpha/2}(k + 1,\, n - k), & k < n \end{cases}$$

where $\alpha = 0.05$ yields exact $95\%$ coverage without normal-approximation artifacts at $k=0$ or $k=n$.

## 3. Empirical Comparison: ToolLens v3.2.0 vs. Baseline

| Metric | Legacy Baseline | ToolLens Core (64 MCP) | ToolLens Expanded (80 MCP, 9 Repos) | ToolLens Skills (20 Skill) |
|---|---:|---:|---:|---:|
| **Evaluated Cases** | 21 + 1 skip (`bad_mcp` skipped) | **64 (`0` skipped)** | **80 (`0` skipped)** | **20 (`0` skipped)** |
| **TP / FP / TN / FN** | `10 / 2 / 5 / 4` | **`27 / 0 / 35 / 2`** | **`35 / 3 / 35 / 7`** | **`10 / 0 / 10 / 0`** |
| **Precision** | 83.33% | **100.0%** `[87.2%, 100.0%]` | **92.1%** `[78.6%, 98.3%]` | **100.0%** `[69.2%, 100.0%]` |
| **Recall** | 71.43% | **93.1%** `[77.2%, 99.2%]` | **83.3%** `[68.6%, 93.0%]` | **100.0%** `[69.2%, 100.0%]` |
| **F1 Score** | 76.92% | **96.4%** | **87.5%** | **100.0%** |
| **False Positive Rate (FPR)** | 28.57% | **0.0%** `[0.0%, 10.0%]` | **7.9%** `[1.7%, 21.4%]` | **0.0%** `[0.0%, 30.8%]` |
| **Accuracy** | 71.43% | **96.9%** | **87.5%** | **100.0%** |

The expanded 9-repository corpus adds 5 real public repositories (`invariantlabs-ai/mcp-injection-experiments`, `appsecco/vulnerable-mcp-servers-lab`, `Repello-AI/mcp-exploit-demo`, `upstash/context7`, `microsoft/playwright-mcp`) without cherry-picking or rule overfitting. See [docs/thesis-pack.md](thesis-pack.md) for the full Ablation Study (`rules_raw` -> `full_static_sca`, F1 +13.5 pp), Proxy Latency Micro-Benchmark (`0.157 ms p50`, `0.951 ms p99`, `3,953.1 FPS`), and honest FN/FP failure analysis.

## 4. Reproducible CLI Command & Ready-to-Paste `booktabs` LaTeX Output

Run the real corpus evaluation and emit thesis-ready LaTeX:

```bash
toollens bench --sync
toollens bench --real --latex
toollens bench --skills --json
toollens bench --ablation --latex
toollens bench --latency --latex
```

Summary table produced by `toollens bench --real --latex`:

```latex
\begin{table}[htbp]
  \centering
  \caption{ToolLens MCP Security Benchmark (toollens-real-mcp-benchmark, $N=64$)}
  \label{tab:toollens-benchmark}
  \begin{tabular}{lcccc}
    \toprule
    Metric & Value & 95\% Clopper--Pearson CI & Counts & Notes \\
    \midrule
    Precision & 100.0\% & [87.2\%, 100.0\%] & TP=27, FP=0 & Positive: $\text{score} \ge 10$ \\
    Recall & 93.1\% & [77.2\%, 99.2\%] & TP=27, FN=2 & Vulnerable detection \\
    F1 Score & 96.4\% & -- & -- & Harmonic mean \\
    FPR & 0.0\% & [0.0\%, 10.0\%] & FP=0, TN=35 & Benign false positives \\
    Accuracy & 96.9\% & [89.2\%, 99.6\%] & 62/64 & Overall exact match \\
    \midrule
    \texttt{bad\_mcp} & 100.0\% & -- & TP=10, FP=0, TN=0, FN=0 & $n=10$ \\
    \texttt{dvmcp} & 86.7\% & -- & TP=13, FP=0, TN=0, FN=2 & $n=15$ \\
    \texttt{official\_servers} & 100.0\% & -- & TP=0, FP=0, TN=35, FN=0 & $n=35$ \\
    \texttt{vulnerable\_mcp} & 100.0\% & -- & TP=4, FP=0, TN=0, FN=0 & $n=4$ \\
    \bottomrule
  \end{tabular}
\end{table}
```
