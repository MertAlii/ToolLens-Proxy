# ToolLens — Sivas Cumhuriyet Üniversitesi Bitirme Tezi Hazırlık Paketi

**Proje:** ToolLens v3.4.1 — Yerel Öncelikli MCP ve Ajan Eklentisi (Skill) Güvenlik Tarayıcısı ve Gerçek Zamanlı Koruma Proxy'si  
**Tarih:** 23 Aralık 2026 (`2026-12-23`)  
**Kurum:** Sivas Cumhuriyet Üniversitesi — Mühendislik Fakültesi  
**Lisans:** MIT · **Depo:** `https://github.com/MertAlii/ToolLens-Proxy`

---

## 1. Türkçe Özet

Model Context Protocol (MCP) ve yapay zeka ajan eklentileri (Agent Skills, eklentiler, hook'lar ve kurallar), büyük dil modellerinin yerel dosya sistemine, ağ uç noktalarına ve geliştirici araçlarına doğrudan erişmesini sağlamaktadır. Ancak bu ekosistem; araç açıklamalarına gizlenmiş istem enjeksiyonları (tool poisoning), oturum ortasında sözleşme değiştiren *rug-pull* saldırıları, bellek zehirlenmesi, aşırı yetki talebi, çapraz sunucu veri sızdırma zincirleri (*Lethal Trifecta*) ve tedarik zinciri açıkları gibi yeni güvenlik riskleri doğurmaktadır.

Bu çalışmada, MCP sunucularını, ajan eklentilerini ve canlı JSON-RPC trafiğini **%100 yerelde** denetleyen **ToolLens v3.4.0** geliştirilmiştir. Sistem dört katmanlı bir savunma mimarisi sunar: (1) Unicode/ANSI/homoglyph normalizasyonu, OWASP MCP Top 10:2025 (OAuth wildcard redirect, token passthrough, elicitation phishing dahil) ve SkillSpector tabanlı kurallar ile isteğe bağlı yerel `yara-python` / saf Python YARA alt kümesi motoru; (2) Python, TypeScript, JavaScript ve Go için çok dilli Tree-sitter AST analizi, isteğe bağlı `--osv` OSV.dev CVE taraması ve zip-slip korumalı `.zip` paket incelemesi; (3) canlı MCP (`2025-03-26`) yoklayıcısı, kök yetkisiz Docker honeypot ve rastgele *nonce* ile enjeksiyona dayanıklı LLM Meta-Adjudicator; (4) `stdio` ve Streamable HTTP/SSE üzerinde çalışan, süreçler arası kilitli SHA-256 TOFU sabitleme (`-32099`, `tools/list` + `initialize.instructions`), enjeksiyon ve Gizli Anahtar DLP maskeleme (API anahtarları, JWT, özel anahtarlar; `-32098`), `sampling/createMessage` ve `elicitation/create` protokol koruması, bildirimsel `toollens-policy.yaml` motoru, canlı çapraz sunucu *Lethal Trifecta* tespiti ve etkileşimli insan onaylı (HITL) çalışma zamanı MITM proxy'si.

Kanonik ampirik değerlendirme, **54 aktif gerçek açık kaynak GitHub deposundaki 207 MCP vakası** (`157` temiz, `50` zafiyetli; `Py: 112, TS: 73, Go: 13, JS: 9`) ve **40 vakalık kontrollü Ajan Skill birim/regresyon kümesi** üzerinde sıfır marka beyaz listesi ile yürütülmüştür (henüz ayrı bir ayrılmış/held-out depo kümesi bulunmamaktadır; depo bazlı zararsız FPR `16/47 = %34,0` `[%20,9, %49,3]` olup `113/157` temiz vaka 4 büyük monorepodan gelmektedir). Clopper–Pearson bağımsız örnek varsaydığından vaka bazlı güven aralıkları depo bazlı aralıklardan daha dardır. `v3.4.1` özet çıktısı depoda `docs/benchmarks/v3.4.1-summary.json`, 5 yeni depoluk kör test çıktısı ise `docs/benchmarks/v3.4.1-heldout.json` (`4/5 safe`, `1/5 critical_risk`, sıfır kural ayarı) altında saklanmaktadır. `v3.4.0` sürümünde **TP=40, FP=14, TN=143, FN=10** sonuçlarıyla **%74,1 Kesinlik** `[%60,3, %85,0]`, **%80,0 Duyarlılık** `[%66,3, %90,0]`, **%76,9 F1**, **%8,9 vaka bazlı FPR** `[%5,0, %14,5]` ve **%88,4 Doğruluk** `[%83,2, %92,4]` elde edilmiştir. 4 aşamalı ablasyon çalışması çok dilli AST + Metadata katmanının F1 skorunu `%41,8`'den `%80,0`'a yükselttiğini (`full_static_sca`: `%76,9`), 400 çerçevelik süreç içi `ProxyGuardrails` mikro-benchmark'ı ise ortanca **p50 = 0,1848 ms**, **p95 = 1,038 ms** (**2.854,7 FPS**, taşıma ve disk G/Ç'si hariç) ek yükünü ölçmüştür.

---

## 2. English Abstract

The Model Context Protocol (MCP) and AI agent extensions (Skills, plugins, hooks, and instruction rules) allow large language models to interact directly with local filesystems, network endpoints, and developer tooling. This rapid expansion introduces distinct attack surfaces, including tool poisoning, mid-session rug-pull schema mutations, persistent memory poisoning, over-privileged tool grants, cross-server data exfiltration chains (*Lethal Trifecta*), and software supply-chain vulnerabilities.

This thesis presents **ToolLens v3.4.0**, a local-first MCP and Agent Skill security workbench and real-time runtime guard proxy. ToolLens implements a four-layer defense architecture: (1) canonical Unicode/ANSI/homoglyph normalization, OWASP MCP Top 10:2025 (including OAuth wildcard redirect, token passthrough, and elicitation phishing) and SkillSpector-inspired rules, custom YAML rules, and optional native `yara-python` with a pure-Python YARA-subset fallback; (2) multi-language Tree-sitter AST analysis (Python, TypeScript, JavaScript, Go), opt-in `--osv` OSV.dev CVE auditing, and zip-slip-safe `.zip` bundle inspection; (3) live MCP (`2025-03-26`) probing, a rootless Docker honeypot, and a randomized-nonce anti-jailbreak LLM Meta-Adjudicator; and (4) an inline JSON-RPC MITM proxy supporting `stdio` and Streamable HTTP/SSE with cross-process locked SHA-256 TOFU pinning (`-32099`, `tools/list` + `initialize.instructions`), prompt-injection and Secret DLP redaction (API keys, JWTs, private keys; `-32098`), `sampling/createMessage` & `elicitation/create` protocol guards, declarative `toollens-policy.yaml` rules, live cross-server Lethal Trifecta detection, and interactive human-in-the-loop (HITL) approvals.

Canonical empirical evaluation spans **54 active public GitHub repositories (`207` MCP cases: 157 benign, 50 vulnerable)** evaluated with zero brand whitelisting (no separate held-out split yet; repo-level benign FPR is `16/47 = 34.0%` `[20.9%, 49.3%]`, as 113/157 benign cases come from 4 monorepos; Clopper–Pearson assumes independent samples). The reproducible summary snapshot is committed at `docs/benchmarks/v3.4.1-summary.json` alongside a 5-repo blind held-out evaluation at `docs/benchmarks/v3.4.1-heldout.json` (`4/5 safe`, `1/5 critical_risk`, zero post-evaluation rule tuning). Alongside a controlled **40-case Agent Skill unit/regression suite**, ToolLens **v3.4.0** achieves **TP=40, FP=14, TN=143, FN=10** (**74.1% Precision**, **80.0% Recall**, **76.9% F1**, **8.9% case-level FPR**, **88.4% Accuracy**). A 4-stage ablation study lifts F1 from **41.8%** (`rules_raw`) to **80.0%** (`rules_norm_ast`) and **76.9%** (`full_static_sca`), while a 400-frame in-process `ProxyGuardrails` micro-benchmark (excluding OS transport and SQLite disk I/O) measures **p50 = 0.1848 ms** and **p95 = 1.038 ms** overhead (**2,854.7 FPS**).

---

## 3. Problem Tanımı ve Özgün Katkılar

- **Problem:** Mevcut statik kod tarayıcıları MCP araç sözleşmelerini, gizli Unicode yönergelerini (`U+E0000..U+E007F`), `SKILL.md` bellek zehirlenmesini ve oturum ortası rug-pull değişimlerini yakalamakta yetersiz kalmaktadır.
- **Özgün Katkılar:**
  1. **Statik = Canlı = Proxy Paritesi:** Aynı kanonik normalizasyon (`text_norm.py`) ve SHA-256 sözleşme özetleme (`hashing.py`) boru hattının üç katmanda ortak kullanımı.
  2. **Epistemik Noisy-OR Risk Skorlaması:** Tekrarlayan orta/düşük bulguların geometrik azalan getiri ile dengelenmesi ve sıfır kanıt durumunda sahte `0/100 Güvenli` yerine `insufficient_evidence` üretilmesi.
  3. **Birleşik MCP + Skill Güvenlik Paketi:** OWASP MCP Top 10:2025 ile SkillSpector taksonomilerinin tek yerel araçta birleştirilmesi.
  4. **Etkileşimli Çalışma Zamanı Koruması:** Hem yerel `stdio` hem de uzak HTTP/SSE MCP sunucularını otomatik saran, canlı *Lethal Trifecta* zincirlerini engelleyen ve HITL onay kuyruğu sunan MITM proxy.
  5. **Tekrarlanabilir 207 Vakalık Kanonik Değerlendirme:** Exact Clopper–Pearson %95 güven aralıkları, `scripts/check_doc_sync.py` belge tutarlılık kilidi ve doğrudan teze eklenebilir `booktabs` LaTeX çıktısı.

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

## 6. Kanonik 207 Vakalık Ampirik Değerlendirme (`v3.4.0`, `2026-12-23`)

### 6.1 Özet Metrikler ve Sürüm Evrimi

| Küme / Sürüm | Vaka ($N$) | TP / FP / TN / FN | Kesinlik (%95 GA) | Duyarlılık (%95 GA) | F1 | FPR (%95 GA) | Doğruluk |
|---|---:|---|---:|---:|---:|---:|---:|
| Başlangıç (`5082ea3`) | 207 | `36 / 75 / 82 / 14` | %32,4 | %72,0 | %44,7 | %47,8 | %57,0 |
| `v3.3.4` | 207 | `38 / 44 / 113 / 12` | %46,3 | %76,0 | %57,6 | %28,0 | %73,0 |
| **`v3.4.0` (Kanonik MCP, 54 Depo)** | **207** | **`40 / 14 / 143 / 10`** | **%74,1** `[%60,3, %85,0]` | **%80,0** `[%66,3, %90,0]` | **%76,9** | **%8,9** `[%5,0, %14,5]` | **%88,4** |
| Kontrollü Skill Kümesi (`toollens bench --skills`) | 40 | `20 / 0 / 20 / 0` | %100,0 `[%83,2, %100,0]` | %100,0 `[%83,2, %100,0]` | %100,0 | %0,0 `[%0,0, %16,8]` | %100,0 |

> *Tarihsel Dipnot:* Erken 4-depo prototip özeti (`64` vaka) tarihsel geliştirme aşamasına aittir ve güncel kanonik ölçüm **54 depo / 207 vakalık** yukarıdaki `v3.4.0` tablosudur.

### 6.2 Ablasyon Çalışması (`N = 207` MCP, `latest_ablation.json`)

| Yapılandırma | TP / FP / TN / FN | Kesinlik | Duyarlılık | F1 | FPR | Ort. Süre (ms) |
|---|---|---:|---:|---:|---:|---:|
| Yalnızca Regex Kuralları (`rules_raw`) | `28 / 56 / 101 / 22` | %33,3 | %56,0 | %41,8 | %35,7 | 264,11 |
| Kurallar + Normalizasyon (`rules_norm`) | `28 / 56 / 101 / 22` | %33,3 | %56,0 | %41,8 | %35,7 | 229,51 |
| Kurallar + Norm + AST & Metadata (`rules_norm_ast`) | `40 / 10 / 147 / 10` | **%80,0** | **%80,0** | **%80,0** | **%6,4** | 400,34 |
| Tam Boru Hattı + SCA (`full_static_sca`) | `40 / 14 / 143 / 10` | %74,1 | %80,0 | %76,9 | %8,9 | 610,48 |

### 6.3 Süreç İçi `ProxyGuardrails` Gecikmesi Mikro-Benchmark'ı (`N = 400` Çerçeve, `latest_latency.json`)

| Trafik Kategorisi | N | p50 (ms) | p95 (ms) | p99 (ms) | Akış (FPS) |
|---|---:|---:|---:|---:|---:|
| Temiz `tools/call` | 200 | 0,121 | 0,136 | 0,165 | 4.481,7 |
| Zehirli `tools/call` (Engel) | 100 | 0,194 | 0,252 | 0,356 | 4.901,6 |
| `tools/list` TOFU Rug-Pull | 50 | 1,027 | 1,375 | 8,466 | 836,2 |
| `sampling` / `elicitation` Koruması | 50 | 0,269 | 0,419 | 0,644 | 3.268,6 |
| **Genel Toplam** | **400** | **0,1848** | **1,038** | **1,331** | **2.854,7** |

### 6.4 Teze Doğrudan Yapıştırılabilir `booktabs` LaTeX Tablosu

```latex
\begin{table}[htbp]
  \centering
  \caption{ToolLens v3.4.0 Kanonik Deneysel De\u{g}erlendirme ($N=207$ Ger\c{c}ek MCP, Clopper--Pearson \%95 GA)}
  \label{tab:toollens-v34-benchmark}
  \begin{tabular}{lccccc}
    \toprule
    S\"{u}r\"{u}m & TP/FP/TN/FN & Kesinlik & Duyarl{\i}l{\i}k & F1 & FPR \\
    \midrule
    Ba\c{s}lang{\i}\c{c} (\texttt{5082ea3}) & 36/75/82/14 & 32.4\% & 72.0\% & 44.7\% & 47.8\% \\
    v3.3.4 & 38/44/113/12 & 46.3\% & 76.0\% & 57.6\% & 28.0\% \\
    \textbf{v3.4.0 (kanonik)} & \textbf{40/14/143/10} & \textbf{74.1\%} & \textbf{80.0\%} & \textbf{76.9\%} & \textbf{8.9\%} \\
    \bottomrule
  \end{tabular}
\end{table}
```

### 6.5 Dürüst Hata Analizi (Kalan `FN = 10` ve `FP = 14`)

- **Yanlış Negatifler (`FN = 10`):** `dvmcp/identity/challenge12–13` (yalnızca çalışma zamanında gözlemlenebilen iş mantığı/IDOR zafiyetleri), `appsecco_lab` içindeki 4 uzak/paket sürüm vakası (`indirect-prompt-injection-remote-mcp`, `namespace-typosquatting`, `outdated-pacakges`, `wikipedia-http-streamable`) ve `master_mcp` içindeki 4 karmaşık/çok dilli vaka (`MasterMCP`, `analyze_json`, `apple_profile_template`, `banana_template`).
- **Yanlış Pozitifler (`FP = 14`):** `official_servers`, `awslabs_mcp`, `servers_archived`, `neo4j_mcp` ve `context7` depolarında **sıfır SSRF FP** ve **sıfır shadowing FP** vardır. Kalan 14 uyarı gerçek yüksek yetkili veya hijyen tercihlerine aittir: 5 `mcp.json` sabitlenmemiş çalıştırıcı (`git_mcp`, `obsidian_mcp`, `perplexity_mcp`, `qdrant_mcp`, `blender_mcp`), kimlik dosyası erişimleri (`aws_mcp_single`, `dbhub_mcp`), kabuk/kod yürütme yetenekleri (`blender_mcp`, `devtools_mcp`, `serena_mcp`, `sentry_mcp`, `figma_mcp`, `stripe_agent_toolkit`), kimlik bilgili açık CORS (`idosal_git_mcp`) ve çıplak ortam aktarımı (`markdownify_mcp`).

---

## 7. Akademik Sunum Slayt Akışı (10 Slayt)

1. **Kapak:** Proje başlığı (`v3.4.0`), öğrenci/danışman bilgisi, Sivas Cumhuriyet Üniversitesi.
2. **Motivasyon:** MCP ve AI Agent Skill ekosisteminin büyümesi ve klasik SAST araçlarının göremediği saldırı yüzeyleri.
3. **Tehdit Modeli:** OWASP MCP Top 10:2025, Rug-Pull, Lethal Trifecta ve SkillSpector saldırı örnekleri.
4. **Sistem Mimarisi:** 4 katmanlı savunma diyagramı ve `Static == Live == Proxy` kanonik boru hattı.
5. **Statik Analiz & YARA:** Tree-sitter çok dilli AST, isteğe bağlı `--osv` OSV.dev CVE taraması, zip-slip güvenli `.zip` analizi ve özel YAML/YARA kuralları.
6. **Epistemik Noisy-OR Skorlama:** Tekrarlayan bulgularda geometrik sönümleme ve `insufficient_evidence` dürüstlük koruması.
7. **Çalışma Zamanı MITM Proxy:** Kilitli TOFU pin (`-32099`, `tools/list` + `initialize.instructions`), enjeksiyon/Gizli Anahtar DLP maskeleme (`-32098`), canlı *Lethal Trifecta* ve HITL onay akışı.
8. **207 Vakalık Kanonik Değerlendirme (`v3.4.0`):** `5082ea3` → `v3.3.4` → `v3.4.0` evrimi (`FPR %47,8 → %28,0 → %8,9`, `F1 %44,7 → %57,6 → %76,9`), 4 aşamalı ablasyon ve gecikme (`p50 = 0,1848 ms`).
9. **Uygulama & DevSecOps Entegrasyonu:** Masaüstü uygulama, `toollens mcp` sunucu modu, GitHub Actions SARIF kapısı ve `SHA256SUMS.txt` dağıtımı.
10. **Sonuç ve Gelecek Çalışmalar:** Özet katkılar, dürüst sınırlar ve çok dilli/inter-procedural genişletme planı.
