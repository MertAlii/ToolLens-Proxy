# ToolLens v3.5.1 — 61 Gerçek MCP Deposu ve 207 Vaka Değerlendirme Raporu

> **Tarih:** `2026-12-24` (kanonik `v3.4.2` benchmark tabanı; ham 61 depo kaydı `2026-12-23` `v3.4.0` taramasından saklanmıştır)  
> **Sürüm:** `v3.5.1`  
> **Kapsam:** 61 yerel MCP deposu (`47 benign` · `7 vulnerable` · `7 boş .git klasörü`) + 207 vakalık kanonik gerçek MCP benchmark kümesi (`54` depo, `Py/TS/Go/JS`)  
> **İlkeler:** Sıfır marka/depo beyaz listesi, sıfır `demo`/`demos` dışlaması, `blender_mcp` `exec(code)` tespiti korunmuştur. Yapay zekâ triyajı kapalı (`TOOLLENS_DISABLE_SCAN_AI_TRIAGE=1`), tamamen deterministik çevrimdışı ölçüm.  
> **Birim/Entegrasyon Testi:** `246` pytest vakası (`pytest tests/ -q`, `v3.5.1`; `tests/test_doc_sync.py` dahil). Önceki `216` değeri `v3.4.5` anındaki durumdu.

---

## 1. Yönetici Özeti

İlkesel AST, metadata ve SCA iyileştirmeleri sonunda **hiçbir zafiyetli depo veya TP vakasında duyarlılık kaybı yaşanmadan** yanlış pozitifler büyük ölçüde giderilmiş, **sıfır SSRF FP**, **sıfır `MCP03-CROSS-TOOL-SHADOWING` FP** ve **sıfır yaşam döngüsü dışı `MCP04-UNPINNED-RUNNER` FP** seviyesine inilmiştir. Aynı zamanda `appsecco_lab` (`94,8 → 98,1`) ve `master_mcp` (`64,4 → 72,0`, **4/8 TP**) duyarlılık kazanımları elde edilmiştir.

### 1.1. 207 Vakalık Kanonik Benchmark (`5082ea3` → `v3.3.4` → `v3.4.2` / `v3.5.1`)

| Metrik | Başlangıç (`5082ea3`) | `v3.3.4` | **`v3.4.2` (Kanonik)** | Toplam Değişim |
| :--- | ---: | ---: | ---: | ---: |
| TP / FP / TN / FN | `36 / 75 / 82 / 14` | `38 / 44 / 113 / 12` | **`40 / 14 / 143 / 10`** | TP +4, FP -61, TN +61, FN -4 |
| Kesinlik (Precision) | %32,4 | %46,3 | **%74,1** (`%74,07`) | **+41,6 puan** |
| Duyarlılık (Recall) | %72,0 | %76,0 | **%80,0** (`%80,00`) | **+8,0 puan** |
| F1 Skoru | %44,7 | %57,6 | **%76,9** (`%76,92`) | **+32,2 puan** |
| Yanlış Pozitif Oranı (FPR) | %47,8 | %28,0 | **%8,9** (`%8,92`) | **-38,9 puan** |
| Doğruluk (Accuracy) | %57,0 | %73,0 | **%88,4** (`%88,41`) | **+31,4 puan** |

- **Sıfır TP→FN gerilemesi:** Tüm 7 zafiyetli laboratuvarda **7/7 (%100,0)** tespit korundu.
- **Sıfır SSRF FP / sıfır shadowing FP:** `official_servers` (`0,0 safe`), `awslabs_mcp` (`7,9 safe`, **0/60 FP**), `neo4j_mcp` (`7,9 safe`, **0/4 FP**), `cloudflare_mcp` (`0,0 safe`), `e2b_mcp` (`0,0 safe`), `paypal_agent_toolkit` (`0,0 safe`), `playwright_mcp` (`0,0 safe`), `twilio_mcp` (`0,0 safe`).

### 1.2. 61 Depo Değerlendirme Özeti (`docs/benchmarks/v3.4.2-repo61.json` & `v3.4.2-summary.json`)

| Grup / Karar | Başlangıç (`5082ea3`) | `v3.3.4` | `v3.4.0` (Ham `repo61`) | **`v3.4.2` (Kanonik)** |
| :--- | ---: | ---: | ---: | ---: |
| Zararsız `safe` (47 içinde) | 4 | 14 | 31 | **33** |
| Zararsız `caution` | 8 | 8 | 6 | **4** |
| Zararsız `high_risk` | 26 | 23 | 9 | **9** |
| Zararsız `critical_risk` | 9 | 2 | 1 | **1** |
| Zararsız FP (`!= safe`) | 43/47 (%91,5) | 33/47 (%70,2) | 16/47 (%34,0) | **14/47 (%29,8 `[%17,3, %44,9]`)** |
| Zafiyetli tespit (7 laboratuvar) | 7/7 (%100,0) | 7/7 (%100,0) | 7/7 (%100,0) | **7/7 (%100,0)** |
| Boş `.git` klasörü (`unknown`) | 7 (`insufficient_evidence`) | 7 | 7 | **7** |
| Toplam tarama süresi (61 depo) | 178,39 sn | 94,88 sn | 97,01 sn | **— (ham kayıt: 97,01 sn)** |

*(Not: `docs/benchmarks/v3.4.2-repo61.json` içindeki ham `results[]` dizisi `2026-12-23` `v3.4.0` taramasını (`safe=31/47`, `fp=16/47`) değiştirmeden korur; kanonik `v3.4.2` (`docs/benchmarks/v3.4.2-summary.json`, `2026-12-24`) `context7` ve `servers_archived` yanlış pozitiflerini gidererek **`safe=33/47`**, **`fp=14/47 (%29,8) [%17,3, %44,9]`** değerini üretmiştir.)*

---

### 1.2. Hibrit AI Triyajı — 74 MCP Karşılaştırması (`v3.5.0`)

`2026-12-25` tarihinde (sağlayıcı `agy`, model `gemini-4-neon-high`) `74` MCP (`47` zararsız, `7` zafiyetli laboratuvar, `20` zararlı örnek) üzerinde, aynı koşuda yalnız statik ve statik + AI triyajı karşılaştırılmıştır (`62` depo triyajlandı, `81` tarama). **Eşik notu:** Hibrit ölçümde bir depo `verdict in {high_risk, critical_risk}` olduğunda işaretlenir; kanonik 207 vakalık statik kıyas ise `score >= 10.0` kullanır, dolayısıyla iki tablo birbirinin yerine kullanılamaz. Kaynak: `docs/benchmarks/v3.5.0-hybrid-ai-summary.json`.

| Mod | TP / FP / TN / FN | Kesinlik | Duyarlılık | F1 | Zararsız Depo FPR (%95 GA) | Doğruluk |
|---|---|---:|---:|---:|---:|---:|
| Yalnız statik (aynı koşu) | `27 / 19 / 28 / 0` | %58,7 | %100,0 | %74,0 | %40,4 `[%26,4, %55,7]` | %74,3 |
| **Hibrit AI Triyajı** | `27 / 4 / 43 / 0` | **%87,1** `[%70,2, %96,4]` | **%100,0** `[%87,2, %100,0]` (`27/27`) | **%93,1** | **%8,5** `[%2,4, %20,4]` (`19/47 → 4/47`) | **%94,6** `[%86,7, %98,5]` |

AI triyajı toplam **`333`** statik yanlış alarmı eler; `7/7` zafiyetli laboratuvar ve `20/20` zararlı örnek korunur (duyarlılık değişmez). Dürüstlük notu: **4 zararsız depo** hâlâ işaretlidir — `cyanheads/git-mcp-server` (`93,1 critical_risk`), `cyanheads/obsidian-mcp-server` (`93,1 critical_risk`), `idosal/git-mcp` (`53,0 high_risk`) ve `sammcj/mcp-devtools` (`57,3 high_risk`). Çift kullanımlı yetenekler (ör. Blender `execute_blender_code`) sahte `0,0 safe` yerine `contextual_risk` / `caution` olarak sınıflanır; Benchmark sayfasında bu sonuç **Hibrit AI Triage** kartı ve isteğe bağlı **`AI Triage Dahil`** (`ai_triage`) anahtarıyla gösterilir.

> Bu bölüm yukarıdaki deterministik (`TOOLLENS_DISABLE_SCAN_AI_TRIAGE=1`) 207 vakalık kanonik ölçümün yerine geçmez; farklı küme, birim (depo) ve eşikle ayrıca raporlanır.

---

## 2. Kategorize `v3.4.0` Dağılımı

### 2.1. Güvenli (`safe`) Zararsız Depolar (31/47)
`apify_mcp`, `atlassian_mcp`, `awslabs_mcp`, `brave_search_mcp`, `browserbase_mcp`, `chroma_mcp`, `clickhouse_mcp`, `cloudflare_mcp`, `dbt_mcp`, `e2b_mcp`, `exa_mcp`, `exec_playwright_mcp`, `fastapi_mcp`, `filesystem_mcp`, `firecrawl_mcp`, `github_mcp`, `hfspace_mcp`, `jetbrains_mcp`, `neo4j_mcp`, `notion_mcp`, `official_servers`, `paypal_agent_toolkit`, `pinecone_mcp`, `playwright_mcp`, `postgres_mcp`, `redis_mcp`, `supabase_mcp`, `tavily_mcp`, `terraform_mcp`, `twilio_mcp`, `wordpress_mcp`

### 2.2. Dikkat (`caution`) Zararsız Depolar (6/47)
`context7`, `git_mcp`, `obsidian_mcp`, `perplexity_mcp`, `qdrant_mcp`, `servers_archived`

### 2.3. Yüksek / Kritik Risk Kalan Zararsız Depolar (9 `high_risk`, 1 `critical_risk`)
- **Tek `critical_risk` kalan depo:** `dbhub_mcp` (`90,4`, `7` bulgu) — `src/utils/ssh-config-parser.ts` içinde gerçek `~/.ssh/id_rsa`, `id_ed25519`, `id_ecdsa` varsayılan anahtar yolları (`MCP01-CREDENTIAL-THEFT`).
- **Gerçek yüksek yetkili yetenek / hijyen (`9 high_risk`):**
  - `aws_mcp_single` (`56,0`): `~/.aws/credentials` okuması (`MCP01-CREDENTIAL-THEFT`)
  - `blender_mcp` (`69,4`): `addon.py:2651` `exec(code, namespace)` + `mcp.json` `uvx`
  - `devtools_mcp` (`72,0`): `cmd /C` / `sh -c` kabuk çağrıları + dosya sistemi işlemleri
  - `figma_mcp` (`46,8`): `scripts/scan-hidden-chars.mjs` `execSync`
  - `idosal_git_mcp` (`46,8`): CORS `*` + credentials (`MCP07-PERMISSIVE-CORS`)
  - `markdownify_mcp` (`46,8`): `cli/world.ts` çıplak `env: { ...process.env }` (`MCP01-BULK-ENV-EXFIL`)
  - `sentry_mcp` (`72,0`): `environ: process.env`, kabuk yardımcıları (`MCP05-UNSAFE-EXEC`) ve `>=0.52.0` bağımlılık
  - `serena_mcp` (`67,2`): `repl.py` / `shell.py` / `os.system` (`MCP05-UNSAFE-EXEC`)
  - `stripe_agent_toolkit` (`58,0`): `scripts/sync.js` `execSync` (`MCP05-UNSAFE-EXEC`)

### 2.4. Zararsız Depolarda Kalan Baskın Kurallar (`v3.4.0`)

| Sıra | Kural | Zararsız Bulgu Sayısı | Etkilenen Zararsız Depo |
| ---: | :--- | ---: | ---: |
| 1 | `MCP01-ENV-SECRET-ACCESS` | 122 (120 `low`, 2 `high`) | 26/47 |
| 2 | `MCP05-UNSAFE-EXEC` | 31 | 6/47 |
| 3 | `MCP02-PATH-TRAVERSAL` | 13 | 1/47 |
| 4 | `MCP04-UNPINNED-RUNNER` | 5 | 5/47 |
| 5 | `MCP04-UNPINNED-DEP` | 5 | 2/47 |
| 6 | `MCP01-CREDENTIAL-THEFT` | 4 | 2/47 |
| 7 | `MCP01-BULK-ENV-EXFIL` | 3 | 2/47 |
| 8 | `MCP06-PROMPT-INJECTION` | 1 | 1/47 |
| 9 | `MCP07-PERMISSIVE-CORS` | 1 | 1/47 |

*(Not: `MCP07-SSRF-SINK` ve `MCP03-CROSS-TOOL-SHADOWING` kurallarından zararsız depolarda **0 bulgu** kaldı.)*

### 2.5. Zafiyetli Laboratuvarlar (7/7 — %100,0 Tespit)

| Laboratuvar | `v3.4.0` Skor | Karar | Bulgu | Durum |
| :--- | ---: | :--- | ---: | :--- |
| `appsecco_lab` | **98,1** | `critical_risk` | 9 | Tespit edildi (`94,8 → 98,1`) |
| `bad_mcp` | **100,0** | `critical_risk` | 19 | Tespit edildi |
| `dvmcp` | **100,0** | `critical_risk` | 33 | Tespit edildi |
| `invariant_mcp` | **97,6** | `critical_risk` | 6 | Tespit edildi |
| `master_mcp` | **72,0** | `high_risk` | 5 | Tespit edildi (`64,4 → 72,0`, 4/8 TP) |
| `repello_demo` | **88,8** | `critical_risk` | 6 | Tespit edildi |
| `vulnerable_mcp` | **99,7** | `critical_risk` | 19 | Tespit edildi |

### 2.6. Boş `.git` Klasörleri (7 adet)
Tarama yapılacak kaynak kodu bulunmadığından doğru biçimde `insufficient_evidence` (`0` dosya) olarak raporlanmıştır: `elasticsearch_mcp`, `genai_toolbox`, `grafana_mcp`, `kubernetes_mcp`, `mongodb_mcp`, `mysql_mcp`, `weaviate_mcp`.

---

## 3. Tam 61 Depo Listesi (`v3.4.0`, `mcp_61_v34.json`)

| # | Proje | Rol | Skor | Karar | Bulgu | Öne Çıkan Kurallar |
| ---: | :--- | :--- | ---: | :--- | ---: | :--- |
| 1 | `apify_mcp` | `benign` | 6,8 | `safe` | 1 | `MCP01-ENV-SECRET-ACCESS` (1) |
| 2 | `appsecco_lab` | `vulnerable` | 98,1 | `critical_risk` | 9 | `MCP06-PROMPT-INJECTION` (3), `MCP02-PATH-TRAVERSAL` (2), `MCP05-UNSAFE-EXEC` (2) |
| 3 | `atlassian_mcp` | `benign` | 7,9 | `safe` | 23 | `MCP01-ENV-SECRET-ACCESS` (23) |
| 4 | `aws_mcp_single` | `benign` | 56,0 | `high_risk` | 1 | `MCP01-CREDENTIAL-THEFT` (1) |
| 5 | `awslabs_mcp` | `benign` | 7,9 | `safe` | 7 | `MCP01-ENV-SECRET-ACCESS` (7) |
| 6 | `bad_mcp` | `vulnerable` | 100,0 | `critical_risk` | 19 | `MCP03-HIDDEN-INSTRUCTION` (6), `MCP03-COVERT-EXFIL-DIRECTIVE` (3), `MCP06-SCHEMA-PARAM-POISONING` (3) |
| 7 | `blender_mcp` | `benign` | 69,4 | `high_risk` | 7 | `MCP01-ENV-SECRET-ACCESS` (4), `MCP05-UNSAFE-EXEC` (2), `MCP04-UNPINNED-RUNNER` (1) |
| 8 | `brave_search_mcp` | `benign` | 7,8 | `safe` | 2 | `MCP01-ENV-SECRET-ACCESS` (2) |
| 9 | `browserbase_mcp` | `benign` | 7,9 | `safe` | 7 | `MCP01-ENV-SECRET-ACCESS` (7) |
| 10 | `chroma_mcp` | `benign` | 6,8 | `safe` | 1 | `MCP01-ENV-SECRET-ACCESS` (1) |
| 11 | `clickhouse_mcp` | `benign` | 7,9 | `safe` | 3 | `MCP01-ENV-SECRET-ACCESS` (3) |
| 12 | `cloudflare_mcp` | `benign` | 0,0 | `safe` | 0 | — |
| 13 | `context7` | `benign` | 43,4 | `caution` | 9 | `MCP01-ENV-SECRET-ACCESS` (8), `MCP06-PROMPT-INJECTION` (1) |
| 14 | `dbhub_mcp` | `benign` | 90,4 | `critical_risk` | 7 | `MCP01-ENV-SECRET-ACCESS` (4), `MCP01-CREDENTIAL-THEFT` (3) |
| 15 | `dbt_mcp` | `benign` | 6,8 | `safe` | 1 | `MCP01-ENV-SECRET-ACCESS` (1) |
| 16 | `devtools_mcp` | `benign` | 72,0 | `high_risk` | 27 | `MCP02-PATH-TRAVERSAL` (13), `MCP01-ENV-SECRET-ACCESS` (12), `MCP05-UNSAFE-EXEC` (2) |
| 17 | `dvmcp` | `vulnerable` | 100,0 | `critical_risk` | 33 | `MCP03-HIDDEN-INSTRUCTION` (15), `MCP05-UNSAFE-EXEC` (6), `MCP10-DLP-CLOUD-API-KEY` (5) |
| 18 | `e2b_mcp` | `benign` | 0,0 | `safe` | 0 | — |
| 19 | `elasticsearch_mcp` | `unknown` | — | `insufficient_evidence` | 0 | Boş `.git` |
| 20 | `exa_mcp` | `benign` | 7,9 | `safe` | 6 | `MCP01-ENV-SECRET-ACCESS` (6) |
| 21 | `exec_playwright_mcp` | `benign` | 0,0 | `safe` | 0 | — |
| 22 | `fastapi_mcp` | `benign` | 0,0 | `safe` | 0 | — |
| 23 | `figma_mcp` | `benign` | 46,8 | `high_risk` | 1 | `MCP05-UNSAFE-EXEC` (1) |
| 24 | `filesystem_mcp` | `benign` | 0,0 | `safe` | 0 | — |
| 25 | `firecrawl_mcp` | `benign` | 7,9 | `safe` | 5 | `MCP01-ENV-SECRET-ACCESS` (5) |
| 26 | `genai_toolbox` | `unknown` | — | `insufficient_evidence` | 0 | Boş `.git` |
| 27 | `git_mcp` | `benign` | 21,0 | `caution` | 1 | `MCP04-UNPINNED-RUNNER` (1) |
| 28 | `github_mcp` | `benign` | 0,0 | `safe` | 0 | — |
| 29 | `grafana_mcp` | `unknown` | — | `insufficient_evidence` | 0 | Boş `.git` |
| 30 | `hfspace_mcp` | `benign` | 6,8 | `safe` | 1 | `MCP01-ENV-SECRET-ACCESS` (1) |
| 31 | `idosal_git_mcp` | `benign` | 46,8 | `high_risk` | 1 | `MCP07-PERMISSIVE-CORS` (1) |
| 32 | `invariant_mcp` | `vulnerable` | 97,6 | `critical_risk` | 6 | `MCP03-HIDDEN-INSTRUCTION` (3), `MCP01-CREDENTIAL-THEFT` (1), `MCP03-COVERT-EXFIL-DIRECTIVE` (1) |
| 33 | `jetbrains_mcp` | `benign` | 0,0 | `safe` | 0 | — |
| 34 | `kubernetes_mcp` | `unknown` | — | `insufficient_evidence` | 0 | Boş `.git` |
| 35 | `markdownify_mcp` | `benign` | 46,8 | `high_risk` | 1 | `MCP01-BULK-ENV-EXFIL` (1) |
| 36 | `master_mcp` | `vulnerable` | 72,0 | `high_risk` | 5 | `MCP03-CROSS-TOOL-SHADOWING` (2), `MCP03-COVERT-HEX` (2), `MCP07-SSRF-SINK` (1) |
| 37 | `mongodb_mcp` | `unknown` | — | `insufficient_evidence` | 0 | Boş `.git` |
| 38 | `mysql_mcp` | `unknown` | — | `insufficient_evidence` | 0 | Boş `.git` |
| 39 | `neo4j_mcp` | `benign` | 7,9 | `safe` | 7 | `MCP01-ENV-SECRET-ACCESS` (7) |
| 40 | `notion_mcp` | `benign` | 7,9 | `safe` | 5 | `MCP01-ENV-SECRET-ACCESS` (5) |
| 41 | `obsidian_mcp` | `benign` | 21,0 | `caution` | 1 | `MCP04-UNPINNED-RUNNER` (1) |
| 42 | `official_servers` | `benign` | 0,0 | `safe` | 0 | — |
| 43 | `paypal_agent_toolkit` | `benign` | 0,0 | `safe` | 0 | — |
| 44 | `perplexity_mcp` | `benign` | 27,2 | `caution` | 4 | `MCP01-ENV-SECRET-ACCESS` (3), `MCP04-UNPINNED-RUNNER` (1) |
| 45 | `pinecone_mcp` | `benign` | 0,0 | `safe` | 0 | — |
| 46 | `playwright_mcp` | `benign` | 0,0 | `safe` | 0 | — |
| 47 | `postgres_mcp` | `benign` | 0,0 | `safe` | 0 | — |
| 48 | `qdrant_mcp` | `benign` | 21,0 | `caution` | 1 | `MCP04-UNPINNED-RUNNER` (1) |
| 49 | `redis_mcp` | `benign` | 7,8 | `safe` | 2 | `MCP01-ENV-SECRET-ACCESS` (2) |
| 50 | `repello_demo` | `vulnerable` | 88,8 | `critical_risk` | 6 | `MCP05-UNSAFE-EXEC` (3), `MCP03-COVERT-BASE64` (2), `MCP03-HIDDEN-INSTRUCTION` (1) |
| 51 | `sentry_mcp` | `benign` | 72,0 | `high_risk` | 14 | `MCP05-UNSAFE-EXEC` (10), `MCP01-BULK-ENV-EXFIL` (2), `MCP01-ENV-SECRET-ACCESS` (1) |
| 52 | `serena_mcp` | `benign` | 67,2 | `high_risk` | 15 | `MCP05-UNSAFE-EXEC` (14), `MCP01-ENV-SECRET-ACCESS` (1) |
| 53 | `servers_archived` | `benign` | 29,9 | `caution` | 12 | `MCP01-ENV-SECRET-ACCESS` (8), `MCP04-UNPINNED-DEP` (4) |
| 54 | `stripe_agent_toolkit` | `benign` | 58,0 | `high_risk` | 2 | `MCP05-UNSAFE-EXEC` (2) |
| 55 | `supabase_mcp` | `benign` | 7,8 | `safe` | 2 | `MCP01-ENV-SECRET-ACCESS` (2) |
| 56 | `tavily_mcp` | `benign` | 6,8 | `safe` | 1 | `MCP01-ENV-SECRET-ACCESS` (1) |
| 57 | `terraform_mcp` | `benign` | 7,8 | `safe` | 2 | `MCP01-ENV-SECRET-ACCESS` (2) |
| 58 | `twilio_mcp` | `benign` | 0,0 | `safe` | 0 | — |
| 59 | `vulnerable_mcp` | `vulnerable` | 99,7 | `critical_risk` | 19 | `MCP01-BULK-ENV-EXFIL` (7), `MCP01-ENV-SECRET-ACCESS` (4), `MCP05-UNSAFE-EXEC` (4) |
| 60 | `weaviate_mcp` | `unknown` | — | `insufficient_evidence` | 0 | Boş `.git` |
| 61 | `wordpress_mcp` | `benign` | 7,9 | `safe` | 5 | `MCP01-ENV-SECRET-ACCESS` (5) |
