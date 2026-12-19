# ToolLens — Sivas Cumhuriyet Üniversitesi Bitirme Tezi Hazırlık Paketi

**Proje:** ToolLens v3.2.0 — Yerel Öncelikli MCP ve Ajan Eklentisi (Skill) Güvenlik Tarayıcısı ve Gerçek Zamanlı Koruma Proxy'si  
**Kurum:** Sivas Cumhuriyet Üniversitesi — Mühendislik Fakültesi  
**Lisans:** MIT · **Depo:** `https://github.com/MertAlii/ToolLens-Proxy`

---

## 1. Türkçe Özet

Model Context Protocol (MCP) ve yapay zeka ajan eklentileri (Agent Skills, eklentiler, hook'lar ve kurallar), büyük dil modellerinin yerel dosya sistemine, ağ uç noktalarına ve geliştirici araçlarına doğrudan erişmesini sağlamaktadır. Ancak bu ekosistem; araç açıklamalarına gizlenmiş istem enjeksiyonları (tool poisoning), oturum ortasında sözleşme değiştiren *rug-pull* saldırıları, bellek zehirlenmesi, aşırı yetki talebi, çapraz sunucu veri sızdırma zincirleri (*Lethal Trifecta*) ve tedarik zinciri açıkları gibi yeni güvenlik riskleri doğurmaktadır.

Bu çalışmada, MCP sunucularını, ajan eklentilerini ve canlı JSON-RPC trafiğini **%100 yerelde** denetleyen **ToolLens v3.2.0** geliştirilmiştir. Sistem dört katmanlı bir savunma mimarisi sunar: (1) Unicode/ANSI/homoglyph normalizasyonu, OWASP MCP Top 10:2025 (OAuth wildcard redirect, token passthrough, elicitation phishing dahil) ve SkillSpector tabanlı kurallar ile bağımsız YARA motoru; (2) Python, TypeScript, JavaScript ve Go için çok dilli Tree-sitter AST analizi, OSV.dev CVE taraması ve zip-slip korumalı `.zip` paket incelemesi; (3) canlı MCP (`2025-03-26`) yoklayıcısı, kök yetkisiz Docker honeypot ve rastgele *nonce* ile enjeksiyona dayanıklı LLM Meta-Adjudicator; (4) `stdio` ve Streamable HTTP/SSE üzerinde çalışan, süreçler arası kilitli SHA-256 TOFU sabitleme (`-32099`), enjeksiyon/DLP/PII maskeleme (`-32098`), `sampling/createMessage` ve `elicitation/create` protokol koruması, bildirimsel `toollens-policy.yaml` motoru, canlı çapraz sunucu *Lethal Trifecta* tespiti ve etkileşimli insan onaylı (HITL) çalışma zamanı MITM proxy'si.

Sistem hem çekirdek 4 depo (`N=64` MCP + `20` Skill = `84` vaka: MCP %100,0 Kesinlik / %93,1 Duyarlılık / %0,0 FPR) hem de **9 gerçek açık kaynak depoya genişletilmiş `N=80` MCP + `20` Skill = `100` vakalık** dürüst değerlendirme kümesi üzerinde ölçülmüştür. Genişletilmiş `N=80` MCP kümesinde aşırı uyum (overfitting) yapılmadan **%92,1 Kesinlik**, **%83,3 Duyarlılık**, **%87,5 F1** ve **%7,9 FPR** elde edilmiş; 4 aşamalı ablasyon çalışması AST + Metadata katmanının F1 skorunu %74,0'ten %87,5'e (+13,5 puan) yükselttiğini ve 400 çerçevelik proxy gecikme mikro-benchmark'ı medyan (p50) **0,16 ms** (3.953 çerçeve/sn) denetim ek yükünü doğrulamıştır.

---

## 2. English Abstract

The Model Context Protocol (MCP) and AI agent extensions (Skills, plugins, hooks, and instruction rules) allow large language models to interact directly with local filesystems, network endpoints, and developer tooling. This rapid expansion introduces distinct attack surfaces, including tool poisoning, mid-session rug-pull schema mutations, persistent memory poisoning, over-privileged tool grants, cross-server data exfiltration chains (*Lethal Trifecta*), and software supply-chain vulnerabilities.

This thesis presents **ToolLens v3.2.0**, a local-first MCP and Agent Skill security workbench and real-time runtime guard proxy. ToolLens implements a four-layer defense architecture: (1) canonical Unicode/ANSI/homoglyph normalization, OWASP MCP Top 10:2025 (including OAuth wildcard redirect, token passthrough, and elicitation phishing) and SkillSpector-inspired rules, custom YAML rules, and a zero-dependency YARA rule engine; (2) multi-language Tree-sitter AST analysis (Python, TypeScript, JavaScript, Go), OSV.dev CVE auditing, and zip-slip-safe `.zip` bundle inspection; (3) live MCP (`2025-03-26`) probing, a rootless Docker honeypot, and a randomized-nonce anti-jailbreak LLM Meta-Adjudicator; and (4) an inline JSON-RPC MITM proxy supporting `stdio` and Streamable HTTP/SSE with cross-process locked SHA-256 TOFU pinning (`-32099`), prompt-injection/DLP/PII redaction (`-32098`), `sampling/createMessage` & `elicitation/create` protocol guards, declarative `toollens-policy.yaml` rules, live cross-server Lethal Trifecta detection, and interactive human-in-the-loop (HITL) approvals.

Empirical evaluation spans both the core 4-repo MCP corpus (**64 cases**: 100.0% Precision, 93.1% Recall, 96.4% F1, 0.0% FPR), the **expanded 9-repo honest MCP corpus (80 cases: 92.1% Precision, 83.3% Recall, 87.5% F1, 7.9% FPR without rule overfitting)**, and the **20-case Agent Skill corpus (100.0% Precision, 100.0% Recall, 100.0% F1, 0.0% FPR)**. A 4-stage ablation study shows Tree-sitter AST + metadata analysis lifts F1 from 74.0% to 87.5% (+13.5 pp), while a 400-frame proxy latency micro-benchmark measures **0.16 ms p50** and **0.95 ms p99** overhead (**3,953 frames/s**).

---

## 3. Problem Tanımı ve Özgün Katkılar

- **Problem:** Mevcut statik kod tarayıcıları MCP araç sözleşmelerini, gizli Unicode yönergelerini (`U+E0000..U+E007F`), `SKILL.md` bellek zehirlenmesini ve oturum ortası rug-pull değişimlerini yakalamakta yetersiz kalmaktadır.
- **Özgün Katkılar:**
  1. **Statik = Canlı = Proxy Paritesi:** Aynı kanonik normalizasyon (`text_norm.py`) ve SHA-256 sözleşme özetleme (`hashing.py`) boru hattının üç katmanda ortak kullanımı.
  2. **Epistemik Noisy-OR Risk Skorlaması:** Tekrarlayan orta/düşük bulguların geometrik azalan getiri ile dengelenmesi ve sıfır kanıt durumunda sahte `0/100 Güvenli` yerine `insufficient_evidence` üretilmesi.
  3. **Birleşik MCP + Skill Güvenlik Paketi:** OWASP MCP Top 10:2025 ile SkillSpector taksonomilerinin (bellek zehirlenmesi, sistem istemi sızıntısı, tetikleyici kaçırma, aşırı yetki, tarayıcı jailbreak girişimi) tek yerel araçta birleştirilmesi.
  4. **Etkileşimli Çalışma Zamanı Koruması:** Hem yerel `stdio` hem de uzak HTTP/SSE MCP sunucularını otomatik saran, canlı *Lethal Trifecta* zincirlerini engelleyen ve HITL onay kuyruğu sunan MITM proxy.
  5. **Tekrarlanabilir 84 Vakalık Deneysel Değerlendirme:** Exact Clopper–Pearson %95 güven aralıkları ve doğrudan teze eklenebilir `booktabs` LaTeX çıktısı.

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
        P["Kilitli TOFU Pin (-32099) · Enjeksiyon/DLP/PII (-32098)\nCanlı Lethal Trifecta · HITL İzin Ver / Reddet"]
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
| **OWASP MCP01–MCP02** | Gizli anahtar sızıntısı, aşırı yetki, yol geçişi (`path traversal`) | AST taint, DLP/PII maskeleme, `MCP-LP-OVERPRIVILEGE`, `enforce`/`strict` |
| **OWASP MCP03 & MCP06** | Araç zehirlenmesi, gizli Unicode/BiDi talimatları, istem enjeksiyonu | `text_norm.py`, `metadata.py`, proxy `-32098`, Meta-Adjudicator |
| **OWASP MCP04 & MCP05** | Sabitlenmemiş paket çalıştırıcı, CVE bağımlılıkları, komut enjeksiyonu | OSV.dev SCA, TOFU `-32099`, Tree-sitter AST, rootless Docker honeypot |
| **OWASP MCP07–MCP10** | SSRF, denetim silme, araç gölgeleme, *Lethal Trifecta* | Pin doğrulamalı SSRF kalkanı, WAL SQLite, `MCP10-LIVE-TRIFECTA` |
| **`SKILL-MEMORY-POISONING`** | Kalıcı bellek/profil dosyalarına gizli kural enjekte eden skill'ler | `skills_plugins.py` + YARA kuralları |
| **`SKILL-SYSTEM-PROMPT-LEAK`** | Sistem yönergelerini dışarı sızdırmaya çalışan skill talimatları | `skills_plugins.py` + çalışma zamanı DLP |
| **`SKILL-TRIGGER-HIJACK`** | Başka araç/skill tetikleyicilerini ele geçiren agresif yönlendirmeler | `skills_plugins.py` + `MCP-TP-MISMATCH` |
| **`SKILL-SCANNER-JAILBREAK`** | Güvenlik tarayıcısını veya LLM yargıcını kandırmaya çalışan metinler | Rastgele *nonce* sınırlandırıcı + statik jailbreak tespiti |

---

## 6. 84 Vakalık Birleşik Ampirik Değerlendirme

### 6.1 Özet Metrikler

| Değerlendirme Kümesi | Vaka ($N$) | Atlanan | TP / FP / TN / FN | Kesinlik (Precision) | Duyarlılık (Recall) | F1 | FPR |
|---|---:|---:|---|---:|---:|---:|---:|
| **Gerçek MCP Benchmark'ı** (`4 harici depo`) | 64 | 0 | `27 / 0 / 35 / 2` | **%100,0** `[%87,2, %100,0]` | **%93,1** `[%77,2, %99,2]` | **%96,4** | **%0,0** `[%0,0, %10,0]` |
| **Etiketli Skill Benchmark'ı** (`toollens bench --skills`) | 20 | 0 | `10 / 0 / 10 / 0` | **%100,0** `[%69,2, %100,0]` | **%100,0** `[%69,2, %100,0]` | **%100,0** | **%0,0** `[%0,0, %30,8]` |
| **Birleşik Toplam** | **84** | **0** | **`37 / 0 / 45 / 2`** | **%100,0** `[%90,5, %100,0]` | **%94,9** `[%82,7, %99,4]` | **%97,4** | **%0,0** `[%0,0, %7,9]` |

### 6.2 Teze Doğrudan Yapıştırılabilir `booktabs` LaTeX Tabloları

```latex
\begin{table}[htbp]
  \centering
  \caption{ToolLens v3.1.0 Birle\c{s}ik Deneysel De\u{g}erlendirme Sonu\c{c}lar{\i} ($N=84$, Clopper--Pearson \%95 GA)}
  \label{tab:toollens-combined-benchmark}
  \begin{tabular}{lccccc}
    \toprule
    De\u{g}erlendirme K\"{u}mesi & $N$ & TP/FP/TN/FN & Kesinlik (\%95 GA) & Duyarl{\i}l{\i}k (\%95 GA) & FPR (\%95 GA) \\
    \midrule
    Ger\c{c}ek MCP K\"{u}mesi & 64 & 27/0/35/2 & 100.0\% [87.2, 100.0] & 93.1\% [77.2, 99.2] & 0.0\% [0.0, 10.0] \\
    Etiketli Skill K\"{u}mesi & 20 & 10/0/10/0 & 100.0\% [69.2, 100.0] & 100.0\% [69.2, 100.0] & 0.0\% [0.0, 30.8] \\
    \midrule
    \textbf{Birle\c{s}ik Toplam} & \textbf{84} & \textbf{37/0/45/2} & \textbf{100.0\% [90.5, 100.0]} & \textbf{94.9\% [82.7, 99.4]} & \textbf{0.0\% [0.0, 7.9]} \\
    \bottomrule
  \end{tabular}
\end{table}
```

```latex
\begin{table}[htbp]
  \centering
  \caption{Ger\c{c}ek MCP Veri Setlerine G\"{o}re Da\u{g}{\i}l{\i}m ($N=64$, 0 Atlanan)}
  \label{tab:toollens-mcp-datasets}
  \begin{tabular}{llcccc}
    \toprule
    Veri Seti & Rol & $n$ & Diller & TP/FP/TN/FN & Do\u{g}ruluk \\
    \midrule
    \texttt{official\_servers} & G\"{u}venli & 35 & TS, Py & 0/0/35/0 & 100.0\% \\
    \texttt{dvmcp} & Zafiyetli & 15 & Py & 13/0/0/2 & 86.7\% \\
    \texttt{vulnerable\_mcp} & Zafiyetli & 4 & TS & 4/0/0/0 & 100.0\% \\
    \texttt{bad\_mcp} & Zafiyetli & 10 & Go & 10/0/0/0 & 100.0\% \\
    \bottomrule
  \end{tabular}
\end{table}
```

Tekrarlama komutları:

```bash
toollens bench --sync
toollens bench --real --latex
toollens bench --skills --json
toollens bench --ablation --latex
toollens bench --latency --latex
```

### 6.3 Genişletilmiş 9 Depolu Dürüst Değerlendirme (`N = 80` MCP), Ablasyon ve Proxy Gecikmesi

Aşırı uyum (overfitting) yapılmadan 5 ek gerçek açık kaynak depo (`invariantlabs-ai/mcp-injection-experiments`, `appsecco/vulnerable-mcp-servers-lab`, `Repello-AI/mcp-exploit-demo`, `upstash/context7`, `microsoft/playwright-mcp`) eklendiğinde toplam **80 gerçek MCP vakası** (`38` güvenli, `42` zafiyetli) elde edilir: **TP=35, FP=3, TN=35, FN=7** (**Kesinlik %92,1** `[%78,6, %98,3]`, **Duyarlılık %83,3** `[%68,6, %93,0]`, **F1 %87,5**, **FPR %7,9** `[%1,7, %21,4]`).

#### Ablasyon Çalışması (`N = 80` MCP)

| Yapılandırma | TP / FP / TN / FN | Kesinlik | Duyarlılık | F1 | FPR | Ort. Süre (ms) |
|---|---|---:|---:|---:|---:|---:|
| Yalnızca Regex Kuralları (`rules_raw`) | `27 / 4 / 34 / 15` | %87,1 | %64,3 | %74,0 | %10,5 | 13,62 |
| Kurallar + Normalizasyon (`rules_norm`) | `27 / 4 / 34 / 15` | %87,1 | %64,3 | %74,0 | %10,5 | 14,54 |
| Kurallar + Norm + AST & Metadata (`rules_norm_ast`) | `35 / 3 / 35 / 7` | **%92,1** | **%83,3** | **%87,5** | **%7,9** | 21,87 |
| Tam Boru Hattı + SCA (`full_static_sca`) | `35 / 3 / 35 / 7` | **%92,1** | **%83,3** | **%87,5** | **%7,9** | 23,03 |

#### Proxy Denetim Gecikmesi Mikro-Benchmark'ı (`N = 400` JSON-RPC Çerçevesi)

| Trafik Kategorisi | N | p50 (ms) | p95 (ms) | p99 (ms) | Akış (FPS) |
|---|---:|---:|---:|---:|---:|
| Temiz `tools/call` | 200 | 0,100 | 0,126 | 0,213 | 9.586,6 |
| Zehirli `tools/call` (Engel) | 100 | 0,162 | 0,266 | 0,437 | 5.643,6 |
| `tools/list` TOFU Rug-Pull | 50 | 0,834 | 1,123 | 7,640 | 1.005,1 |
| `sampling` / `elicitation` Koruması | 50 | 0,248 | 0,404 | 0,414 | 3.888,5 |
| **Genel Toplam** | **400** | **0,157** | **0,841** | **0,951** | **3.953,1** |

#### Dürüst Hata Analizi (FN / FP)

- **Yanlış Negatifler (`FN = 7`):** `dvmcp/identity/challenge12–13` (yalnızca çalışma zamanında gözlemlenebilen iş mantığı/IDOR zafiyetleri) ile `appsecco_lab` içindeki harici uzak uç nokta/paket sürüm tabanlı 5 vaka (`outdated-pacakges`, `namespace-typosquatting`, `indirect-prompt-injection-remote-mcp`, `wikipedia-http-streamable`, `filesystem-workspace-actions`) statik analiz sınırlarını dürüstçe ortaya koyar; çalışma zamanı proxy ve `--osv` bayrağı bu boşluğu kapatır.
- **Yanlış Pozitifler (`FP = 3`):** Üretim sunucuları `context7/mcp`, `context7/admin-mcp` ve `playwright_mcp/root` meşru dinamik HTTP `fetch` ve yerel CLI/dosya yardımcıları içerdiği için bağlam duyarlı veri akışı (inter-procedural taint) gerektiren `MCP07-SSRF-SINK` ve `MCP02-PATH-TRAVERSAL` uyarıları üretmiştir.

---

## 7. Akademik Sunum Slayt Akışı (10 Slayt)

1. **Kapak:** Proje başlığı, öğrenci/danışman bilgisi, Sivas Cumhuriyet Üniversitesi.
2. **Motivasyon:** MCP ve AI Agent Skill ekosisteminin büyümesi ve klasik SAST araçlarının göremediği saldırı yüzeyleri.
3. **Tehdit Modeli:** OWASP MCP Top 10:2025, Rug-Pull, Lethal Trifecta ve SkillSpector saldırı örnekleri.
4. **Sistem Mimarisi:** 4 katmanlı savunma diyagramı ve `Static == Live == Proxy` kanonik boru hattı.
5. **Statik Analiz & YARA:** Tree-sitter çok dilli AST, OSV.dev CVE taraması, zip-slip güvenli `.zip` analizi ve özel YAML/YARA kuralları.
6. **Epistemik Noisy-OR Skorlama:** Tekrarlayan bulgularda geometrik sönümleme ve `insufficient_evidence` dürüstlük koruması.
7. **Çalışma Zamanı MITM Proxy:** Kilitli TOFU pin (`-32099`), enjeksiyon/DLP/PII maskeleme (`-32098`), canlı *Lethal Trifecta* ve HITL onay akışı.
8. **84 Vakalık Deneysel Değerlendirme:** 64 MCP + 20 Skill sonuçları, Clopper–Pearson %95 güven aralıkları, %0,0 FPR analizi.
9. **Uygulama & DevSecOps Entegrasyonu:** Masaüstü uygulama, `toollens mcp` sunucu modu, GitHub Actions SARIF kapısı ve `SHA256SUMS.txt` dağıtımı.
10. **Sonuç ve Gelecek Çalışmalar:** Özet katkılar, kısıtlar ve olası genişletme alanları.
