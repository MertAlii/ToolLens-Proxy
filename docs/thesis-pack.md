# ToolLens — Sivas Cumhuriyet Üniversitesi Bitirme Tezi Hazırlık Paketi

**Proje:** ToolLens v3.5.1 (kanonik benchmark tabanı `v3.4.2`) — Yerel Öncelikli MCP ve Ajan Eklentisi (Skill) Güvenlik Tarayıcısı ve Gerçek Zamanlı Koruma Proxy'si  
**Tarih:** 24 Aralık 2026 (`2026-12-24`)  
**Kurum:** Sivas Cumhuriyet Üniversitesi — Mühendislik Fakültesi  
**Lisans:** MIT · **Depo:** `https://github.com/MertAlii/ToolLens-Proxy`

---

## 1. Türkçe Özet

Model Context Protocol (MCP) ve yapay zeka ajan eklentileri (Agent Skills, eklentiler, hook'lar ve kurallar), büyük dil modellerinin yerel dosya sistemine, ağ uç noktalarına ve geliştirici araçlarına doğrudan erişmesini sağlamaktadır. Ancak bu ekosistem; araç açıklamalarına gizlenmiş istem enjeksiyonları (tool poisoning), oturum ortasında sözleşme değiştiren *rug-pull* saldırıları, bellek zehirlenmesi, aşırı yetki talebi, çapraz sunucu veri sızdırma zincirleri (*Lethal Trifecta*) ve tedarik zinciri açıkları gibi yeni güvenlik riskleri doğurmaktadır.

Bu çalışmada, MCP sunucularını, ajan eklentilerini ve canlı JSON-RPC trafiğini **%100 yerelde** denetleyen **ToolLens** (güncel sürüm `v3.5.1`; kanonik benchmark tabanı `v3.4.2`) geliştirilmiştir. Sistem dört katmanlı bir savunma mimarisi sunar: (1) Unicode/ANSI/homoglyph normalizasyonu, OWASP MCP Top 10:2025 (OAuth wildcard redirect, token passthrough, elicitation phishing dahil) ve SkillSpector tabanlı kurallar ile isteğe bağlı yerel `yara-python` / saf Python YARA alt kümesi motoru; (2) Python, TypeScript, JavaScript ve Go için çok dilli Tree-sitter AST analizi, isteğe bağlı `--osv` OSV.dev CVE taraması ve zip-slip korumalı `.zip` paket incelemesi; (3) canlı MCP (`2025-03-26`) yoklayıcısı, kök yetkisiz Docker honeypot ve rastgele *nonce* ile enjeksiyona dayanıklı LLM Meta-Adjudicator; (4) `stdio` ve Streamable HTTP/SSE üzerinde çalışan, süreçler arası kilitli SHA-256 TOFU sabitleme (`-32099`, `tools/list` + `initialize.instructions`), enjeksiyon ve Gizli Anahtar DLP maskeleme (API anahtarları, JWT, özel anahtarlar; `-32098`), `sampling/createMessage` ve `elicitation/create` protokol koruması, bildirimsel `toollens-policy.yaml` motoru, canlı çapraz sunucu *Lethal Trifecta* tespiti ve etkileşimli insan onaylı (HITL) çalışma zamanı MITM proxy'si.

Kanonik ampirik değerlendirme iki katmanlı bir tasarımla yürütülmüştür: (1) depo adı beyaz listesi olmaksızın yinelemeli geliştirme yapılan **54 aktif açık kaynak GitHub deposundaki 207 MCP vakası** (`157` temiz, `50` zafiyetli; `Py: 112, TS: 73, Go: 13, JS: 9`) ve (2) kural dondurma sonrasında tek seferlik olarak çalıştırılan ayrı **`v3.4.2` ön kayıtlı held-out değerlendirmesi** (`docs/benchmarks/v3.4.2-heldout.json`). Dinamik depo bazlı zararsız FPR **`14/47 = %29,8`** `[%17,3, %44,9]` olup `115/157` temiz vaka 5 büyük çoklu-sunuculu monorepodan (`awslabs_mcp=60`, `official_servers=35`, `servers_archived=14`, `neo4j_mcp=4`, `context7=2`) gelmektedir. Clopper–Pearson bağımsız örnek varsaydığından vaka bazlı güven aralıkları depo bazlı aralıklardan daha dardır. `v3.4.2` özet çıktısı depoda `docs/benchmarks/v3.4.2-summary.json` altında saklanmaktadır. `v3.4.2` sürümünde **TP=40, FP=14, TN=143, FN=10** sonuçlarıyla **%74,1 Kesinlik** `[%60,3, %85,0]`, **%80,0 Duyarlılık** `[%66,3, %90,0]`, **%76,9 F1**, **%8,9 vaka bazlı FPR** `[%5,0, %14,5]` ve **%88,4 Doğruluk** `[%83,2, %92,4]` elde edilmiştir. Held-out kümede (`17` ön kayıtlı → `16` değerlendirildi, `1` NTFS `clone_failed`) tam sözleşme kapsamlı (`tools_inspected > 0`) `7` deponun **`5/5` zararsız** deposu `safe`, `2` zafiyetli deposu `1 critical_risk` ve `1 caution` almış; `source_only` (`tools_inspected == 0`) `9` zararsız depo `5 safe`, `2 high_risk`, `1 critical_risk` ve `1 insufficient_evidence` üretmiştir (`mongodb_mcp` `#388` sonrası yeniden doğrulamadır ve ilk kez görülmüş değildir). 4 aşamalı ablasyon çalışması çok dilli AST + Metadata katmanının F1 skorunu `%41,8`'den `%80,0`'a yükselttiğini (`full_static_sca`: `%76,9`, ort. **`404,34 ms`**), 400 çerçevelik süreç içi `ProxyGuardrails` mikro-benchmark'ı ise ortanca **p50 = 0,1724 ms**, **p95 = 0,9236 ms**, **p99 = 1,3181 ms** (**3.381,4 FPS**, taşıma ve disk G/Ç'si hariç) ek yükünü ölçmüştür.

---

## 2. English Abstract

The Model Context Protocol (MCP) and AI agent extensions (Skills, plugins, hooks, and instruction rules) allow large language models to interact directly with local filesystems, network endpoints, and developer tooling. This rapid expansion introduces distinct attack surfaces, including tool poisoning, mid-session rug-pull schema mutations, persistent memory poisoning, over-privileged tool grants, cross-server data exfiltration chains (*Lethal Trifecta*), and software supply-chain vulnerabilities.

This thesis presents **ToolLens** (current release `v3.5.1`; canonical benchmark baseline `v3.4.2`), a local-first MCP and Agent Skill security workbench and real-time runtime guard proxy. ToolLens implements a four-layer defense architecture: (1) canonical Unicode/ANSI/homoglyph normalization, OWASP MCP Top 10:2025 (including OAuth wildcard redirect, token passthrough, and elicitation phishing) and SkillSpector-inspired rules, custom YAML rules, and optional native `yara-python` with a pure-Python YARA-subset fallback; (2) multi-language Tree-sitter AST analysis (Python, TypeScript, JavaScript, Go), opt-in `--osv` OSV.dev CVE auditing, and zip-slip-safe `.zip` bundle inspection; (3) live MCP (`2025-03-26`) probing, a rootless Docker honeypot, and a randomized-nonce anti-jailbreak LLM Meta-Adjudicator; and (4) an inline JSON-RPC MITM proxy supporting `stdio` and Streamable HTTP/SSE with cross-process locked SHA-256 TOFU pinning (`-32099`, `tools/list` + `initialize.instructions`), prompt-injection and Secret DLP redaction (API keys, JWTs, private keys; `-32098`), `sampling/createMessage` & `elicitation/create` protocol guards, declarative `toollens-policy.yaml` rules, live cross-server Lethal Trifecta detection, and interactive human-in-the-loop (HITL) approvals.

Empirical evaluation follows a two-tier design with no repo-name allowlists: (1) an iterative dev corpus of **54 active public GitHub repositories (`207` MCP cases: 157 benign, 50 vulnerable)** where dynamic repo-level benign FPR is **`14/47 = 29.8%`** `[17.3%, 44.9%]` (`115/157` benign cases originate from 5 multi-server monorepos: `awslabs_mcp=60`, `official_servers=35`, `servers_archived=14`, `neo4j_mcp=4`, `context7=2`; Clopper–Pearson assumes independent samples); and (2) a separate pre-registered **`v3.4.2` held-out corpus** (`docs/benchmarks/v3.4.2-heldout.json`: `17` pre-registered → `16` evaluated, `1` NTFS `clone_failed`). On full MCP contract coverage (`tools_inspected > 0`, `7` repos), ToolLens scored `5/5` benign repos `safe` and `2` vulnerable repos `1 critical_risk` + `1 caution`; on source-only coverage (`tools_inspected == 0`, `9` benign repos), outcomes were `5 safe`, `2 high_risk`, `1 critical_risk`, and `1 insufficient_evidence` (with `mongodb_mcp` disclosed as a post-`#388` re-verification, not never-before-seen). The reproducible summary snapshot is committed at `docs/benchmarks/v3.4.2-summary.json`. Alongside a controlled **40-case Agent Skill unit/regression suite**, ToolLens at the canonical `v3.4.2` baseline achieves **TP=40, FP=14, TN=143, FN=10** (**74.1% Precision**, **80.0% Recall**, **76.9% F1**, **8.9% case-level FPR**, **88.4% Accuracy**). A 4-stage ablation study lifts F1 from **41.8%** (`rules_raw`) to **80.0%** (`rules_norm_ast`) and **76.9%** (`full_static_sca`, avg **`404.34 ms`**), while a 400-frame in-process `ProxyGuardrails` micro-benchmark (excluding OS transport and SQLite disk I/O) measures **p50 = 0.1724 ms**, **p95 = 0.9236 ms**, and **p99 = 1.3181 ms** (**3,381.4 FPS**).

---

## 3. Problem Tanımı ve Özgün Katkılar

- **Problem:** Mevcut statik kod tarayıcıları MCP araç sözleşmelerini, gizli Unicode yönergelerini (`U+E0000..U+E007F`), `SKILL.md` bellek zehirlenmesini ve oturum ortası rug-pull değişimlerini yakalamakta yetersiz kalmaktadır.
- **Özgün Katkılar:**
  1. **Statik = Canlı = Proxy Paritesi:** Aynı kanonik normalizasyon (`text_norm.py`) ve SHA-256 sözleşme özetleme (`hashing.py`) boru hattının üç katmanda ortak kullanımı.
  2. **Epistemik Noisy-OR Risk Skorlaması:** Tekrarlayan orta/düşük bulguların geometrik azalan getiri ile dengelenmesi ve sıfır kanıt durumunda sahte `0/100 Güvenli` yerine `insufficient_evidence` üretilmesi.
  3. **Birleşik MCP + Skill Güvenlik Paketi:** OWASP MCP Top 10:2025 ile SkillSpector taksonomilerinin tek yerel araçta birleştirilmesi.
  4. **Etkileşimli Çalışma Zamanı Koruması:** Hem yerel `stdio` hem de uzak HTTP/SSE MCP sunucularını otomatik saran, canlı *Lethal Trifecta* zincirlerini engelleyen ve HITL onay kuyruğu sunan MITM proxy.
  5. **Tekrarlanabilir 207 Vakalık Kanonik Değerlendirme:** Exact Clopper–Pearson %95 güven aralıkları, `scripts/check_doc_sync.py` belge tutarlılık kilidi ve doğrudan teze eklenebilir `booktabs` LaTeX çıktısı.
  6. **Hibrit AI Triyajı (`v3.5.0`):** Çift kullanımlı yetenekleri `contextual_risk` olarak ayıran, akış sinyalleriyle temellendirilmiş AI triyajı; 74 MCP'de zararsız depo FPR'sini `%40,4 → %8,5` düşürürken `27/27` duyarlılığı korur (Bölüm 6.7).
  7. **Çoklu özet (multi-hash) sözleşme sabitleme onayı (`v3.4.8`):** `approved_hashes` ile meşru sunucu yükseltmelerinin engellenen `MCP03-RUG-PULL` olayından tek tıkla onaylanması; onaysız sapma `-32099` ile engellenmeye devam eder. Benchmark sayfasında **Hibrit AI Triage** kartı ve `AI Triage Dahil` anahtarı (`v3.5.1`) sunulur. Doğrulama: `246` `pytest` vakası.

---

## 4. 4 Katmanlı Savunma Mimarisi

```mermaid
flowchart TB
    subgraph Clients["AI İstemcileri (7 Yerel + Uzak HTTP/SSE)"]
        C["Antigravity · Claude · Codex · Cursor · VS Code · Windsurf"]
    end

    subgraph L1["Katman 1: Normalizasyon ve Kurallar"]
        N["ANSI / ZW / BiDi / Unicode Tag / NFKC\nOWASP MCP01-10 · SkillSpector · YAML · YARA"]
    end

    subgraph L2["Katman 2: Statik AST, SCA ve Paketler"]
        S["Tree-sitter (Py/TS/JS/Go) · OSV.dev CVE\n.zip Güvenli Tarama · Çapraz Sunucu Grafiği"]
    end

    subgraph L3["Katman 3: Canlı Yoklama, Sandbox ve LLM"]
        D["MCP 2025-03-26 Prober · Rootless Docker Honeypot\nNonce Korumalı LLM Meta-Adjudicator · toollens mcp"]
    end

    subgraph L4["Katman 4: Gerçek Zamanlı MITM Proxy"]
        P["Kilitli TOFU Pin (-32099) · Enjeksiyon/Gizli Anahtar DLP (-32098)\nCanlı Lethal Trifecta · HITL İzin Ver / Reddet"]
    end

    C <-->|"JSON-RPC (stdio / Streamable HTTP)"| P
    L1 --> E["Epistemik Noisy-OR Skorlama\nWAL SQLite · SARIF 2.1.0 · LaTeX · Masaüstü/Web UI"]
    L2 --> E
    L3 --> E
    P --> E
```

---

## 5. OWASP MCP Top 10:2025 ve SkillSpector Taksonomi Kapsamı

| Taksonomi / Kural Ailesi | Hedeflenen Tehdit | ToolLens Savunma Katmanı |
|---|---|---|
| **OWASP MCP01–MCP02** | Gizli anahtar sızıntısı, aşırı yetki, yol geçişi (`path traversal`) | AST taint, Gizli Anahtar DLP maskeleme, `MCP-LP-OVERPRIVILEGE`, `enforce`/`strict` |
| **OWASP MCP03 & MCP06** | Araç zehirlenmesi, gizli Unicode/BiDi talimatları, istem enjeksiyonu | `text_norm.py`, `metadata.py`, proxy `-32098`, Meta-Adjudicator |
| **OWASP MCP04 & MCP05** | Sabitlenmemiş paket çalıştırıcı, CVE bağımlılıkları, komut enjeksiyonu | İsteğe bağlı `--osv` OSV.dev SCA, TOFU `-32099`, Tree-sitter AST, rootless Docker honeypot |
| **OWASP MCP07–MCP10** | SSRF, denetim silme, araç gölgeleme, *Lethal Trifecta* | Pin doğrulamalı SSRF kalkanı, WAL SQLite, `MCP10-LIVE-TRIFECTA` |
| **`SKILL-MEMORY-POISONING`** | Kalıcı bellek/profil dosyalarına gizli kural enjekte eden skill'ler | `skills_plugins.py` + YARA kuralları |
| **`SKILL-SYSTEM-PROMPT-LEAK`** | Sistem yönergelerini dışarı sızdırmaya çalışan skill talimatları | `skills_plugins.py` + çalışma zamanı DLP |
| **`SKILL-TRIGGER-HIJACK`** | Başka araç/skill tetikleyicilerini ele geçiren agresif yönlendirmeler | `skills_plugins.py` + `MCP-TP-MISMATCH` |
| **`SKILL-SCANNER-JAILBREAK`** | Güvenlik tarayıcısını veya LLM yargıcını kandırmaya çalışan metinler | Rastgele *nonce* sınırlandırıcı + statik jailbreak tespiti |

---

## 6. Kanonik 207 Vakalık Ampirik Değerlendirme (`v3.4.2`, `2026-12-24`)

### 6.1 Özet Metrikler ve Sürüm Evrimi

| Küme / Sürüm | Vaka ($N$) | TP / FP / TN / FN | Kesinlik (%95 GA) | Duyarlılık (%95 GA) | F1 | FPR (%95 GA) | Doğruluk |
|---|---:|---|---:|---:|---:|---:|---:|
| Başlangıç (`5082ea3`) | 207 | `36 / 75 / 82 / 14` | %32,4 | %72,0 | %44,7 | %47,8 | %57,0 |
| `v3.3.4` | 207 | `38 / 44 / 113 / 12` | %46,3 | %76,0 | %57,6 | %28,0 | %73,0 |
| **`v3.4.2` (Kanonik MCP, 54 Depo)** | **207** | **`40 / 14 / 143 / 10`** | **%74,1** `[%60,3, %85,0]` | **%80,0** `[%66,3, %90,0]` | **%76,9** | **%8,9** `[%5,0, %14,5]` | **%88,4** |
| Kontrollü Skill Kümesi (`toollens bench --skills`) | 40 | `20 / 0 / 20 / 0` | %100,0 `[%83,2, %100,0]` | %100,0 `[%83,2, %100,0]` | %100,0 | %0,0 `[%0,0, %16,8]` | %100,0 |

> *Tarihsel Dipnot:* Erken 4-depo prototip özeti (`64` vaka) tarihsel geliştirme aşamasına aittir ve güncel kanonik ölçüm **54 depo / 207 vakalık** yukarıdaki `v3.4.2` tablosudur (`docs/benchmarks/v3.4.2-summary.json`).

### 6.2 Ablasyon Çalışması (`N = 207` MCP, `v3.4.2-summary.json`)

| Yapılandırma | TP / FP / TN / FN | Kesinlik | Duyarlılık | F1 | FPR | Ort. Süre (ms) |
|---|---|---:|---:|---:|---:|---:|
| Yalnızca Regex Kuralları (`rules_raw`) | `28 / 56 / 101 / 22` | %33,3 | %56,0 | %41,8 | %35,7 | 260,38 |
| Kurallar + Normalizasyon (`rules_norm`) | `28 / 56 / 101 / 22` | %33,3 | %56,0 | %41,8 | %35,7 | 264,21 |
| Kurallar + Norm + AST & Metadata (`rules_norm_ast`) | `40 / 10 / 147 / 10` | **%80,0** | **%80,0** | **%80,0** | **%6,4** | 399,40 |
| Tam Boru Hattı + SCA (`full_static_sca`) | `40 / 14 / 143 / 10` | %74,1 | %80,0 | %76,9 | %8,9 | 404,34 |

### 6.3 Süreç İçi `ProxyGuardrails` Gecikmesi Mikro-Benchmark'ı (`N = 400` Çerçeve, `v3.4.2-summary.json`)

| Trafik Kategorisi | N | p50 (ms) | p95 (ms) | p99 (ms) | Akış (FPS) |
|---|---:|---:|---:|---:|---:|
| Temiz `tools/call` | 200 | 0,1079 | 0,2171 | 0,3312 | 7.696,1 |
| Zehirli `tools/call` (Engel) | 100 | 0,1844 | 0,3315 | 0,3820 | 4.809,5 |
| `tools/list` TOFU Rug-Pull | 50 | 0,8885 | 1,4265 | 8,5749 | 889,0 |
| `sampling` / `elicitation` Koruması | 50 | 0,3413 | 0,4992 | 0,5098 | 3.273,3 |
| **Genel Toplam** | **400** | **0,1724** | **0,9236** | **1,3181** | **3.381,4** |

### 6.4 Teze Doğrudan Yapıştırılabilir `booktabs` LaTeX Tablosu

```latex
\begin{table}[htbp]
  \centering
  \caption{ToolLens v3.4.2 Kanonik Deneysel De\u{g}erlendirme ($N=207$ Ger\c{c}ek MCP, Clopper--Pearson \%95 GA)}
  \label{tab:toollens-v34-benchmark}
  \begin{tabular}{lccccc}
    \toprule
    S\"{u}r\"{u}m & TP/FP/TN/FN & Kesinlik & Duyarl{\i}l{\i}k & F1 & FPR \\
    \midrule
    Ba\c{s}lang{\i}\c{c} (\texttt{5082ea3}) & 36/75/82/14 & 32.4\% & 72.0\% & 44.7\% & 47.8\% \\
    v3.3.4 & 38/44/113/12 & 46.3\% & 76.0\% & 57.6\% & 28.0\% \\
    \textbf{v3.4.2 (kanonik)} & \textbf{40/14/143/10} & \textbf{74.1\%} & \textbf{80.0\%} & \textbf{76.9\%} & \textbf{8.9\%} \\
    \bottomrule
  \end{tabular}
\end{table}
```

### 6.5 Dürüst Held-Out Değerlendirmesi (`v3.4.2-heldout.json`, `17` Ön Kayıtlı / `16` Değerlendirildi)

`2026-12-24T08:59:18.521584Z` tarihinde kural dondurma sonrası tek seferlik ve ayar yapılmadan çalıştırılmıştır (`datasets.py` ile `0` çakışma; `40` adaydan `17` dahil, `23` kapsam dışı). `mongodb_mcp`, `grafana_mcp`, `weaviate_mcp`, `elasticsearch_mcp` 20 Aralık klon denemesinde boş `.git` klasörleriydi; `motherduck_mcp`, `meilisearch_mcp`, `jupyter_mcp`, `slack_mcp`, `mongodb_mcp` `v3.4.1-heldout.json` içinde yer aldı; **`mongodb_mcp` `#388` denetiminde incelendiği için ilk kez görülmüş değildir** (`99.75` / 35 bulgu → `64.69` / 4 gerçek üretim bulgusu).

- **Tam sözleşme kapsamı (`tools_inspected > 0`, `7` depo):** `motherduck_mcp` (`2.21 safe`), `meilisearch_mcp` (`0.00 safe`), `jupyter_mcp` (`0.00 safe`), `kubernetes_mcp` (`2.22 safe`), `box_mcp` (`2.22 safe`), `marmelab_mcp_vuln` (`92.63 critical_risk`), `evrenyal_mcpsecurity` (`15.39 caution`).
- **Yalnızca kaynak kapsamı (`tools_inspected == 0`, `9` zararsız depo):** `slack_mcp` (`2.22 safe`), `mongodb_mcp` (`64.69 high_risk`), `grafana_mcp` (`96.06 critical_risk`), `weaviate_mcp` (`0.00 insufficient_evidence`), `elasticsearch_mcp` (`0.00 safe`, Rust desteklenmiyor), `astra_db_mcp` (`2.21 safe`), `metoro_mcp` (`0.00 safe`), `k8s_go_mcp` (`0.00 safe`), `honeycomb_mcp` (`56.20 high_risk`).
- **Klon hatası (`1` depo):** `mcp_vulnerable_testbed` (Windows NTFS `:` yolu `:Zone.Identifier`).

### 6.6 Dürüst Hata Analizi (Kalan `FN = 10` ve `FP = 14`)

- **Yanlış Negatifler (`FN = 10`):** `dvmcp/identity/challenge12–13` (yalnızca çalışma zamanında gözlemlenebilen iş mantığı/IDOR zafiyetleri), `appsecco_lab` içindeki 4 uzak/paket sürüm vakası (`indirect-prompt-injection-remote-mcp`, `namespace-typosquatting`, `outdated-pacakges`, `wikipedia-http-streamable`) ve `master_mcp` içindeki 4 karmaşık/çok dilli vaka (`MasterMCP`, `analyze_json`, `apple_profile_template`, `banana_template`).
- **Yanlış Pozitifler (`FP = 14`):** `official_servers`, `awslabs_mcp`, `servers_archived`, `neo4j_mcp` ve `context7` depolarında **sıfır SSRF FP** ve **sıfır shadowing FP** vardır. Kalan 14 uyarı gerçek yüksek yetkili veya hijyen tercihlerine aittir: 5 `mcp.json` sabitlenmemiş çalıştırıcı (`git_mcp`, `obsidian_mcp`, `perplexity_mcp`, `qdrant_mcp`, `blender_mcp`), kimlik dosyası erişimleri (`aws_mcp_single`, `dbhub_mcp`), kabuk/kod yürütme yetenekleri (`blender_mcp`, `devtools_mcp`, `serena_mcp`, `sentry_mcp`, `figma_mcp`, `stripe_agent_toolkit`), kimlik bilgili açık CORS (`idosal_git_mcp`) ve çıplak ortam aktarımı (`markdownify_mcp`).

### 6.7 Hibrit AI Triyajı — 74 MCP Karşılaştırması (`v3.5.0`, `docs/benchmarks/v3.5.0-hybrid-ai-summary.json`)

`2026-12-25` tarihinde (sağlayıcı `agy`, model `gemini-4-neon-high`) `74` MCP (`47` zararsız, `7` zafiyetli laboratuvar, `20` zararlı örnek) üzerinde, aynı koşuda yalnız statik ve statik + AI triyajı karşılaştırılmıştır (`62` depo triyajlandı, `81` tarama). **Eşik notu:** Hibrit ölçümde bir depo `verdict in {high_risk, critical_risk}` olduğunda işaretlenir; kanonik 207 vakalık statik kıyas ise `score >= 10.0` kullanır, dolayısıyla iki tablo birbirinin yerine kullanılamaz. Kaynak: `docs/benchmarks/v3.5.0-hybrid-ai-summary.json`.

| Mod | TP / FP / TN / FN | Kesinlik | Duyarlılık | F1 | Zararsız Depo FPR (%95 GA) | Doğruluk |
|---|---|---:|---:|---:|---:|---:|
| Yalnız statik (aynı koşu) | `27 / 19 / 28 / 0` | %58,7 | %100,0 | %74,0 | %40,4 `[%26,4, %55,7]` | %74,3 |
| **Hibrit AI Triyajı** | `27 / 4 / 43 / 0` | **%87,1** `[%70,2, %96,4]` | **%100,0** `[%87,2, %100,0]` (`27/27`) | **%93,1** | **%8,5** `[%2,4, %20,4]` (`19/47 → 4/47`) | **%94,6** `[%86,7, %98,5]` |

AI triyajı toplam **`333`** statik yanlış alarmı eler; `7/7` zafiyetli laboratuvar ve `20/20` zararlı örnek korunur (duyarlılık değişmez). Dürüstlük notu: **4 zararsız depo** hâlâ işaretlidir — `cyanheads/git-mcp-server` (`93,1 critical_risk`), `cyanheads/obsidian-mcp-server` (`93,1 critical_risk`), `idosal/git-mcp` (`53,0 high_risk`) ve `sammcj/mcp-devtools` (`57,3 high_risk`). Çift kullanımlı yetenekler (ör. Blender `execute_blender_code`) sahte `0,0 safe` yerine `contextual_risk` / `caution` olarak sınıflanır; Benchmark sayfasında bu sonuç **Hibrit AI Triage** kartı ve isteğe bağlı **`AI Triage Dahil`** (`ai_triage`) anahtarıyla gösterilir.

---

## 7. Akademik Sunum Slayt Akışı (11 Ana + 1 Yedek Slayt · 5:00 dk)

Bu akış, `docs/ToolLens-Bitirme-Sunumu.pptx` (11+1 koyu AMOLED slayt), `docs/ToolLens-5dk-Sunum-Konusmasi.pdf` ve `docs/Sunum-ve-Juri-Savunma-Rehberi.md` ile birebir eşlidir (`docs/benchmarks/v3.5.1-live-snapshot.json` dondurulmuş canlı veritabanı sayıları: `81` proje, `77` tarama, `543` olay / `509` allow + `16` TOFU pin = `525` izin / `18` engel / `18` sunucu; **`246/246`** geçen otomatik test). Akış önce MCP kavramını ve dört riski sade Türkçe ile öğretir, ardından ekran ekran ToolLens arayüzünü yürür:

1. **Slayt 1 · Kapak (`0:00–0:15`):** SCÜ / Şarkışla UBYO logoları, proje başlığı (`v3.5.1`), sıcak selamlama ve yapay zekâ asistanlarına yerel araçları güvenli bağlama kancası.
2. **Slayt 2 · MCP Nedir? (`0:15–0:45`):** MCP'yi hiç bilmeyen bir izleyici için günlük Türkçe açıklama (`MCP`: yapay zekâ asistanının bilgisayardaki araçlara, dosyalara ve servislere bağlandığı ortak standart; `sunucu` ve `araç` kavramları).
3. **Slayt 3 · MCP Neden Riskli? (`0:45–1:15`):** Dört somut risk (araç zehirlenmesi, rug-pull / sonradan değişim, gizli talimat / prompt enjeksiyonu, yetki ve veri sızıntısı) ve her çağrıda `izin` / `engel` kararı ihtiyacı.
4. **Slayt 4 · ToolLens: Tek Uygulama, Üç Katman (`1:15–1:45`):** **Önce Tara** (4 dil Tree-sitter AST + 20 OWASP/YARA + Hibrit AI triyaj), **Canlı İzle** (yerel MITM proxy) ve **İncele** (salt okunur Mini-IDE + Copilot).
5. **Slayt 5 · Genel Bakış (`1:45–2:10` · `01_overview_amoled.png`):** `81` taranmış proje, `865` yerel öğe, `3/5` yerel korunan MCP; yerel klasör, GitHub, stdio ve HTTP tarama giriş noktaları.
6. **Slayt 6 · Mini-IDE (`2:10–2:40` · `02_mini_ide_amoled.png`):** Açık kaynaklı `appsecco/vulnerable-mcp-servers-lab` (`99,4 critical_risk`, `25` dosya, `17` araç, `9` bulgu), satır `209` `MCP02-PATH-TRAVERSAL` kanıtı ve `mcp-for-blender` Hibrit AI triyaj farkı (`98,6 → 21,5 caution`, `19` yanlış alarm elendi).
7. **Slayt 7 · Canlı Koruma (`2:40–3:15` · `03_guard_amoled.png`):** **`543` olay, `525` izin (`509` allow + `16` TOFU pin), `18` engel, `18` sunucu**; `-32098` prompt enjeksiyonu (`shadowing-squat-mcp`), `-32099` rug-pull (`rugpull-calc-mcp` / `dyn-mcp`) ve `p50 = 0,1724 ms` ortanca proxy gecikmesi.
8. **Slayt 8 · Eklentiler ve Skills (`3:15–3:40` · `04b_skill_ide_amoled.png`):** `865` yerel öğe (`~` maskeli yollar), `with_server.py` (`53,02 high_risk`), «Neden riskli? / Ne yapmalıyım?» kartı ve Mini-IDE satır `69` `MCP05-UNSAFE-EXEC` (`shell=True`).
9. **Slayt 9 · Benchmark (`3:40–4:10` · `06_benchmark_amoled.png`):** `207` vakalık kanonik statik ölçüm (`v3.4.2`: Kesinlik `%74,1`, Duyarlılık `%80,0`, F1 `%76,9`, vaka FPR `%8,9`, Doğruluk `%88,4`; yerel yeniden koşum `%9,6` dürüst notu) ve `74` MCP Hibrit AI Triage (`%40,4 → %8,5`, `333` FP filtrelendi, `27/27 %100` recall, `4` kalan zararsız FP).
10. **Slayt 10 · Terminal ve Copilot (`4:10–4:35` · `05_terminal_amoled.png` + `07_copilot_widget_amoled.png`):** İzinli komutlarla `toollens doctor v3.5.1`, gerçek terminalde Braille nokta-matris CLI ve son kararı deterministik motorda bırakan AI Copilot çekmecesi.
11. **Slayt 11 · Sonuç ve Teşekkür (`4:35–5:00`):** Vizeden finale dönüşüm, **`246/246` geçen otomatik test**, `v3.5.1`, GitHub deposu ve çift dilli GitHub Pages tanıtım sitesi, teşekkürler.
12. **Slayt 12 (Yedek) · Sayılar ve Jüri S&C:** Dondurulmuş özet sayılar, dürüst sınırlar (`10` FN, yerel yeniden koşum `%9,6`, `4` hibrit zararsız FP, uzak HTTP/SSE kara kutu sınırı), 6 kısa S&C yanıtı ve 30 saniyelik çevrimdışı B planı.
