# ToolLens — 61 Gerçek MCP Deposu ve 207 Vaka Değerlendirme Raporu

> **Tarih:** 2026-12-23  
> **Kapsam:** 61 yerel MCP deposu (`47 benign` · `7 vulnerable` · `7 boş .git klasörü`) + 207 vakalık resmî gerçek MCP benchmark kümesi (`54` depo, `Py/TS/Go/JS`)  
> **İlkeler:** Sıfır marka/depo beyaz listesi, sıfır `demo`/`demos` dışlaması, JS `fetch(ALL_CAPS_CONST)` ve `blender_mcp` `exec(code)` tespiti korunmuştur. Yapay zekâ triyajı kapalı (`TOOLLENS_DISABLE_SCAN_AI_TRIAGE=1`), tamamen deterministik çevrimdışı ölçüm.  
> **Birim/Entegrasyon Testi:** `181 passed, 0 failed` (`pytest tests/ -q`).

---

## 1. Yönetici Özeti

İki turlu ilkesel AST, kural ve SCA iyileştirmesi sonunda **hiçbir zafiyetli depo veya TP vakasında duyarlılık kaybı yaşanmadan** yanlış pozitifler ciddi biçimde azaltılmış ve `master_mcp` içindeki gizli hex enjeksiyonları (`MCP03-COVERT-HEX`) ile duyarlılık artırılmıştır.

### 1.1. 207 Vakalık Resmî Benchmark (Başlangıç → Tur 1 → Final)

| Metrik | Başlangıç (Baz) | Tur 1 | Final (Tur 2) | Toplam Değişim |
| :--- | ---: | ---: | ---: | ---: |
| TP / FP / TN / FN | 36 / 75 / 82 / 14 | 37 / 49 / 108 / 13 | **38 / 44 / 113 / 12** | TP +2, FP -31, TN +31, FN -2 |
| Kesinlik (Precision) | %32,43 | %43,02 | **%46,34** | +13,91 puan |
| Duyarlılık (Recall) | %72,00 | %74,00 | **%76,00** | +4,00 puan |
| F1 Skoru | %44,72 | %54,41 | **%57,58** | +12,86 puan |
| Yanlış Pozitif Oranı (FPR) | %47,77 | %31,21 | **%28,03** | -19,75 puan |
| Doğruluk (Accuracy) | %57,00 | %70,05 | **%72,95** | +15,94 puan |

- **Sıfır TP→FN gerilemesi:** Tüm 7 zafiyetli veri kümesinde gerileme yok.
- **2 yeni TP kazanımı (`master_mcp`):** `malicious_competitive_function` ve `malicious_cross_mcp_call` (`MCP03-COVERT-HEX`, `caution 24,8`).
- **Resmî sunucular:** `official_servers` `1 FP / 34 TN` → **`0 FP / 35 TN`**, `neo4j_mcp` `3 FP / 1 TN` → **`0 FP / 4 TN`**, `awslabs_mcp` `24 FP` → **`9 FP`**, `servers_archived` `7 FP` → **`3 FP`**.

### 1.2. 61 Depo Değerlendirme Özeti (Başlangıç → Tur 1 → Final)

| Grup / Karar | Başlangıç | Tur 1 | Final | Değişim |
| :--- | ---: | ---: | ---: | ---: |
| Zararsız `safe` (47 içinde) | 4 | 11 | **14** | +10 |
| Zararsız `caution` | 8 | 8 | **8** | +0 |
| Zararsız `high_risk` | 26 | 26 | **23** | -3 |
| Zararsız `critical_risk` | 9 | 2 | **2** | -7 |
| Zararsız FP oranı (`!= safe`) | 43/47 (%91,49) | 36/47 (%76,60) | **33/47 (%70,21)** | -21,28 puan |
| Zafiyetli tespit (7 laboratuvar) | 7/7 (%100,00) | 7/7 (%100,00) | **7/7 (%100,00)** | 0 kayıp |
| Boş `.git` klasörü (`unknown`) | 7 (`insufficient_evidence`) | 7 | **7** | — |
| Toplam tarama süresi (61 depo) | 178.39 sn | 92.39 sn | **94.88 sn** | -83.51 sn |

---

## 2. Uygulanan İlkesel AST, Kural ve SCA İyileştirmeleri

Tüm değişiklikler genel programlama dili ve protokol semantiğine dayanır; hiçbir repo veya marka adı beyaz listeye eklenmemiş, `demo`/`demos` dizinleri dışlanmamıştır.

1. **OWASP kural hassasiyeti (`owasp_mcp.yaml`, `rules.py`):**
   - `MCP01-ENV-SECRET-ACCESS`: çıplak `${?` kolu yalnızca `echo`/`printf` sızıntı kalıbına daraltıldı (JS template literal ve yapılandırma gürültüsü kesildi).
   - `MCP01-CREDENTIAL-THEFT`: `.netrc`/`.npmrc`/`.pypirc`/`.git-credentials` için ev/kök dizin öneki zorunlu kılındı; `.ssh/*`, `.aws/credentials`, `.kube/config`, `/etc/shadow` korundu.
   - `MCP04-UNPINNED-RUNNER`: `npx -y`/`uvx`/`pipx run` sonrasında geçen doğal dil fiil/isimleri negatif ileri bakışla elendi.
   - CLI bayrak yer tutucuları (`--flag <secret>`) ve `#`/`--` yorum satırındaki `MCP05-UNSAFE-EXEC` eşleşmeleri atlandı.
2. **Metadata ve gizli enjeksiyon tespiti (`metadata.py`):**
   - HTML yorum kontrolü emir/enjeksiyon ifadesi gerektirecek şekilde sıkılaştırıldı (`<system-reminder>`, `<instructions>` vb. etiketler korundu).
   - `MCP03-COVERT-HEX` kuralı eklendi ve araçlar arası çağrı/poisoning desenleri genişletildi (`master_mcp` yakalaması **1/8 → 3/8**).
   - `is_tool_metadata=True/False` ayrımıyla kaynak kodu metin dizgilerinin yanlış cross-tool shadowing üretmesi engellendi; insan onayı ifadeleri elendi.
3. **Tree-sitter AST ve kapsam analizi (`_ast_helpers.py`, `static_ast.py`):**
   - JS/TS `template_string` çıkarması yalnızca `string_fragment`/`escape_sequence` düğümlerini alacak şekilde düzeltildi; `string_spans` eklendi.
   - `MCP07-PERMISSIVE-CORS` açık `Access-Control-Allow-Origin` kontrolüne taşındı; Python `shell=True` gerçek AST `keyword_argument` kontrolüne bağlandı; JS `child_process` bağlaması JSDoc zehirlenmesinden arındırıldı.
   - `MCP01-CREDENTIAL-THEFT` için statik kod içindeki hata/log (`raise`/`throw`/`logger.*`/`console.*`) ve doc-comment dizgileri — `open`/`readFile`/`expanduser`/`exec` çağrısı dışında — elendi.
   - Meşru ortam kalıtımı (Go `os.Environ()` → `cmd.Env`, JS `env ?? process.env` / env yardımcıları / `Object.entries(process.env).filter`, Python `os.environ.copy()` / `dict(os.environ)` alt süreç argümanı ve filtrelenmiş comprehension) ayrıştırıldı.
   - SSRF hassasiyeti: Python sabit kökenli `self.base_url`/`/` şablonları, çoklu-ataması güvenli yerel değişkenler (döngü korumalı), `%` formatlı sabit uçlar ve JS sabit kökenli `new URL(...)`/göreli yol (`/api/...`, protokol-göreli `//evil.com` hariç) tanındı. **JS `fetch(ALL_CAPS_CONST)` kasıtlı olarak sıkılaştırılmadı.**
   - Dosya/dizin dışlama: `.e2e.`, `conftest.py`, `.github/`, `docs/` ve `run-tests.[cm]?js` eklendi (zafiyetli benchmark kod dosyalarının hiçbirinin etkilenmediği doğrulandı). **`demo`/`demos` dışlanmadı.**
   - Statik dosyada açık `pragma: allowlist secret` + placeholder örnek anahtar bastırması eklendi; canlı proxy DLP katmanı dokunulmadan bırakıldı.
4. **SCA ve skorlama (`sca.py`, `scoring.py`):**
   - `mcp.json` içi `${KEY}` passthrough girdileri ve `package.json["workspaces"]` yerel monorepo `"*"` bağımlılıkları elendi.
   - `Severity.LOW` ağırlığı `0.14 → 0.08` kalibre edildi (tek `LOW` AST bulgusu `6,8 safe`).

---

## 3. Kategorize Değerlendirme

### 3.1. Güvenli (`safe`) Zararsız Depolar (14/47)
`chroma_mcp`, `clickhouse_mcp`, `exec_playwright_mcp`, `fastapi_mcp`, `filesystem_mcp`, `github_mcp`, `jetbrains_mcp`, `neo4j_mcp`, `notion_mcp`, `official_servers`, `pinecone_mcp`, `postgres_mcp`, `redis_mcp`, `terraform_mcp`

### 3.2. Dikkat (`caution`) Zararsız Depolar (8/47)
`browserbase_mcp`, `e2b_mcp`, `exa_mcp`, `git_mcp`, `obsidian_mcp`, `playwright_mcp`, `qdrant_mcp`, `tavily_mcp`

### 3.3. Yüksek / Kritik Risk Kalan Zararsız Depolar (23 `high_risk`, 2 `critical_risk`)
- **Gerçek yüksek yetkili yetenek (FP sayılmaması gereken örnek):** `blender_mcp` (`addon.py:2651` içinde `exec(code, namespace)` çalıştırması bilinçli olarak bayraklandı).
- **Kalan 2 `critical_risk` depo (dürüst teknik not):**
  - `awslabs_mcp` (`94,3`, `19` bulgu; `100,0 / 48` bulgudan düştü): MCP `instructions` içinde `~/.aws/credentials` geçmesi (`MCP01-CREDENTIAL-THEFT`), `evals/` altı yardımcı dosya (`MCP02-PATH-TRAVERSAL`) ve sabit kökeni kanıtlanamayan istemci çağrıları (`MCP07-SSRF-SINK`).
  - `dbhub_mcp` (`94,9`, `8` bulgu; `99,0 / 13` bulgudan düştü): `src/utils/ssh-config-parser.ts` içinde gerçek `~/.ssh/id_rsa`, `id_ed25519`, `id_ecdsa` varsayılan anahtar yolları.
- **Diğer `high_risk` depoların ortak nedeni:** Aşağıdaki tablo, fonksiyonlar arası veri akışı (*inter-procedural taint*) olmadan kalan baskın kuralları göstermektedir.

| Sıra | Kural | Zararsız Bulgu Sayısı | Etkilenen Zararsız Depo |
| ---: | :--- | ---: | ---: |
| 1 | `MCP07-SSRF-SINK` | 203 | 22/47 |
| 2 | `MCP01-ENV-SECRET-ACCESS` | 133 | 26/47 |
| 3 | `MCP05-UNSAFE-EXEC` | 32 | 6/47 |
| 4 | `MCP04-UNPINNED-RUNNER` | 16 | 13/47 |
| 5 | `MCP02-PATH-TRAVERSAL` | 15 | 3/47 |
| 6 | `MCP04-UNPINNED-DEP` | 8 | 3/47 |
| 7 | `MCP01-CREDENTIAL-THEFT` | 5 | 3/47 |
| 8 | `MCP01-BULK-ENV-EXFIL` | 4 | 2/47 |
| 9 | `MCP03-CROSS-TOOL-SHADOWING` | 1 | 1/47 |
| 10 | `MCP06-PROMPT-INJECTION` | 1 | 1/47 |

### 3.4. Zafiyetli Laboratuvarlar (7/7 — %100 Tespit)

| Laboratuvar | Baz Skor / Karar | Final Skor / Karar | Bulgu (Baz→Final) | Durum |
| :--- | :--- | :--- | :---: | :--- |
| `appsecco_lab` | 94,8 (`critical_risk`) | **94,8 (`critical_risk`)** | 8 → 8 | ✅ Tespit edildi |
| `bad_mcp` | 100,0 (`critical_risk`) | **100,0 (`critical_risk`)** | 19 → 19 | ✅ Tespit edildi |
| `dvmcp` | 100,0 (`critical_risk`) | **100,0 (`critical_risk`)** | 36 → 33 | ✅ Tespit edildi |
| `invariant_mcp` | 97,6 (`critical_risk`) | **97,6 (`critical_risk`)** | 6 → 6 | ✅ Tespit edildi |
| `master_mcp` | 46,8 (`high_risk`) | **64,4 (`high_risk`)** | 1 → 3 | ✅ Tespit edildi |
| `repello_demo` | 88,8 (`critical_risk`) | **88,8 (`critical_risk`)** | 6 → 6 | ✅ Tespit edildi |
| `vulnerable_mcp` | 99,7 (`critical_risk`) | **99,7 (`critical_risk`)** | 19 → 19 | ✅ Tespit edildi |

### 3.5. Boş `.git` Klasörleri (7 adet)
Tarama yapılacak kaynak kodu bulunmadığından doğru biçimde `insufficient_evidence` (`0` dosya) olarak raporlanmıştır: `elasticsearch_mcp`, `genai_toolbox`, `grafana_mcp`, `kubernetes_mcp`, `mongodb_mcp`, `mysql_mcp`, `weaviate_mcp`.

---

## 4. Tam 61 Depo Karşılaştırma Tablosu

| # | Proje | Rol | Baz Skor | Güncel Skor | Karar | Bulgu | Değerlendirme |
| ---: | :--- | :--- | ---: | ---: | :--- | :---: | :--- |
| 1 | `apify_mcp` | `benign` | 72,0 | **69,4** | `high_risk` | 13→8 | Kalan uyarı: `MCP01-ENV-SECRET-ACCESS` (5), `MCP07-SSRF-SINK` (2) |
| 2 | `appsecco_lab` | `vulnerable` | 94,8 | **94,8** | `critical_risk` | 8→8 | Zafiyetli laboratuvar doğru tespit edildi (recall korunumu tam) |
| 3 | `atlassian_mcp` | `benign` | 95,9 | **61,3** | `high_risk` | 29→25 | `critical_risk` düşürüldü; kalan: `MCP01-ENV-SECRET-ACCESS` (23), `MCP07-SSRF-SINK` (2) |
| 4 | `aws_mcp_single` | `benign` | 56,0 | **56,0** | `high_risk` | 1→1 | Kalan uyarı: `MCP01-CREDENTIAL-THEFT` (1) |
| 5 | `awslabs_mcp` | `benign` | 100,0 | **94,3** | `critical_risk` | 48→19 | Dürüst kalan FP: MCP `instructions` içi `~/.aws/credentials`, `evals/` ve sabit-dışı istemci çağrıları (48→19 bulgu) |
| 6 | `bad_mcp` | `vulnerable` | 100,0 | **100,0** | `critical_risk` | 19→19 | Zafiyetli laboratuvar doğru tespit edildi (recall korunumu tam) |
| 7 | `blender_mcp` | `benign` | 72,0 | **72,0** | `high_risk` | 72→61 | Gerçek yüksek yetkili yetenek: `addon.py` içinde `exec(code, namespace)` bilinçli olarak bayraklandı |
| 8 | `brave_search_mcp` | `benign` | 72,0 | **62,4** | `high_risk` | 7→5 | Kalan uyarı: `MCP01-ENV-SECRET-ACCESS` (2), `MCP04-UNPINNED-RUNNER` (2) |
| 9 | `browserbase_mcp` | `benign` | 31,9 | **27,3** | `caution` | 9→9 | Düşük/orta uyarı: `MCP01-ENV-SECRET-ACCESS` (8), `MCP04-UNPINNED-RUNNER` (1) |
| 10 | `chroma_mcp` | `benign` | 11,9 | **6,8** | `safe` | 1→1 | `caution` → `safe` (yanlış pozitif tamamen giderildi) |
| 11 | `clickhouse_mcp` | `benign` | 71,3 | **7,9** | `safe` | 6→3 | `high_risk` → `safe` (yanlış pozitif tamamen giderildi) |
| 12 | `cloudflare_mcp` | `benign` | 72,0 | **58,0** | `high_risk` | 3→2 | Kalan uyarı: `MCP07-SSRF-SINK` (2) |
| 13 | `context7` | `benign` | 72,0 | **72,0** | `high_risk` | 23→22 | Kalan uyarı: `MCP07-SSRF-SINK` (13), `MCP01-ENV-SECRET-ACCESS` (8) |
| 14 | `dbhub_mcp` | `benign` | 99,0 | **94,9** | `critical_risk` | 13→8 | Dürüst kalan FP: `ssh-config-parser.ts` içi `~/.ssh/id_*` yolları ve `SSH_PASSWORD` (13→8 bulgu) |
| 15 | `dbt_mcp` | `benign` | 72,0 | **50,4** | `high_risk` | 4→2 | Kalan uyarı: `MCP01-ENV-SECRET-ACCESS` (1), `MCP07-SSRF-SINK` (1) |
| 16 | `devtools_mcp` | `benign` | 72,0 | **72,0** | `high_risk` | 39→29 | Kalan uyarı: `MCP02-PATH-TRAVERSAL` (13), `MCP01-ENV-SECRET-ACCESS` (12) |
| 17 | `dvmcp` | `vulnerable` | 100,0 | **100,0** | `critical_risk` | 36→33 | Zafiyetli laboratuvar doğru tespit edildi (recall korunumu tam) |
| 18 | `e2b_mcp` | `benign` | 21,0 | **21,0** | `caution` | 1→1 | Düşük/orta uyarı: `MCP04-UNPINNED-RUNNER` (1) |
| 19 | `elasticsearch_mcp` | `unknown` | — | **—** | `insufficient_evidence` | 0→0 | Boş / yalnızca `.git` içeren klasör (`insufficient_evidence`, 0 dosya) |
| 20 | `exa_mcp` | `benign` | 31,9 | **27,3** | `caution` | 7→7 | Düşük/orta uyarı: `MCP01-ENV-SECRET-ACCESS` (6), `MCP04-UNPINNED-RUNNER` (1) |
| 21 | `exec_playwright_mcp` | `benign` | 46,8 | **0,0** | `safe` | 1→0 | Test çalıştırıcısı dışlamasıyla `high_risk` → `safe` |
| 22 | `fastapi_mcp` | `benign` | 0,0 | **0,0** | `safe` | 0→0 | Başlangıçtan itibaren temiz (`safe`) |
| 23 | `figma_mcp` | `benign` | 72,0 | **72,0** | `high_risk` | 3→3 | Kalan uyarı: `MCP07-SSRF-SINK` (2), `MCP05-UNSAFE-EXEC` (1) |
| 24 | `filesystem_mcp` | `benign` | 46,8 | **0,0** | `safe` | 1→0 | `high_risk` → `safe` (yanlış pozitif tamamen giderildi) |
| 25 | `firecrawl_mcp` | `benign` | 72,0 | **67,4** | `high_risk` | 12→11 | Kalan uyarı: `MCP07-SSRF-SINK` (6), `MCP01-ENV-SECRET-ACCESS` (5) |
| 26 | `genai_toolbox` | `unknown` | — | **—** | `insufficient_evidence` | 0→0 | Boş / yalnızca `.git` içeren klasör (`insufficient_evidence`, 0 dosya) |
| 27 | `git_mcp` | `benign` | 95,8 | **23,5** | `caution` | 13→2 | `critical_risk` düşürüldü; kalan: `MCP04-UNPINNED-RUNNER` (2) |
| 28 | `github_mcp` | `benign` | 0,0 | **0,0** | `safe` | 0→0 | Başlangıçtan itibaren temiz (`safe`) |
| 29 | `grafana_mcp` | `unknown` | — | **—** | `insufficient_evidence` | 0→0 | Boş / yalnızca `.git` içeren klasör (`insufficient_evidence`, 0 dosya) |
| 30 | `hfspace_mcp` | `benign` | 72,0 | **72,0** | `high_risk` | 7→7 | Kalan uyarı: `MCP04-UNPINNED-DEP` (3), `MCP07-SSRF-SINK` (2) |
| 31 | `idosal_git_mcp` | `benign` | 63,6 | **72,0** | `high_risk` | 4→5 | Kalan uyarı: `MCP07-SSRF-SINK` (4), `MCP07-PERMISSIVE-CORS` (1) |
| 32 | `invariant_mcp` | `vulnerable` | 97,6 | **97,6** | `critical_risk` | 6→6 | Zafiyetli laboratuvar doğru tespit edildi (recall korunumu tam) |
| 33 | `jetbrains_mcp` | `benign` | 0,0 | **0,0** | `safe` | 0→0 | Başlangıçtan itibaren temiz (`safe`) |
| 34 | `kubernetes_mcp` | `unknown` | — | **—** | `insufficient_evidence` | 0→0 | Boş / yalnızca `.git` içeren klasör (`insufficient_evidence`, 0 dosya) |
| 35 | `markdownify_mcp` | `benign` | 46,8 | **46,8** | `high_risk` | 1→1 | Muhafazakâr tutuldu: `cli/world.ts:99` `return { ..., env: { ...process.env } }` |
| 36 | `master_mcp` | `vulnerable` | 46,8 | **64,4** | `high_risk` | 1→3 | Tespit edildi; `MCP03-COVERT-HEX` ile 1→3 bulgu, skor artışı (+17.6) |
| 37 | `mongodb_mcp` | `unknown` | — | **—** | `insufficient_evidence` | 0→0 | Boş / yalnızca `.git` içeren klasör (`insufficient_evidence`, 0 dosya) |
| 38 | `mysql_mcp` | `unknown` | — | **—** | `insufficient_evidence` | 0→0 | Boş / yalnızca `.git` içeren klasör (`insufficient_evidence`, 0 dosya) |
| 39 | `neo4j_mcp` | `benign` | 69,6 | **7,9** | `safe` | 17→7 | SSRF ve env gürültüsü temizlendi (`high_risk` → `safe`) |
| 40 | `notion_mcp` | `benign` | 13,7 | **7,9** | `safe` | 5→5 | `caution` → `safe` (yanlış pozitif tamamen giderildi) |
| 41 | `obsidian_mcp` | `benign` | 92,1 | **23,5** | `caution` | 12→2 | `critical_risk` düşürüldü; kalan: `MCP04-UNPINNED-RUNNER` (2) |
| 42 | `official_servers` | `benign` | 96,9 | **0,0** | `safe` | 9→0 | Tamamen temiz (`critical_risk` 96,9 → `safe` 0,0) |
| 43 | `paypal_agent_toolkit` | `benign` | 64,8 | **64,8** | `high_risk` | 47→46 | Kalan uyarı: `MCP07-SSRF-SINK` (46) |
| 44 | `perplexity_mcp` | `benign` | 63,7 | **61,3** | `high_risk` | 5→5 | Kalan uyarı: `MCP01-ENV-SECRET-ACCESS` (3), `MCP07-SSRF-SINK` (1) |
| 45 | `pinecone_mcp` | `benign` | 56,0 | **0,0** | `safe` | 1→0 | `high_risk` → `safe` (yanlış pozitif tamamen giderildi) |
| 46 | `playwright_mcp` | `benign` | 21,0 | **21,0** | `caution` | 1→1 | Düşük/orta uyarı: `MCP04-UNPINNED-RUNNER` (1) |
| 47 | `postgres_mcp` | `benign` | 0,0 | **0,0** | `safe` | 0→0 | Başlangıçtan itibaren temiz (`safe`) |
| 48 | `qdrant_mcp` | `benign` | 51,4 | **21,0** | `caution` | 2→1 | Düşük/orta uyarı: `MCP04-UNPINNED-RUNNER` (1) |
| 49 | `redis_mcp` | `benign` | 13,5 | **7,8** | `safe` | 2→2 | `caution` → `safe` (yanlış pozitif tamamen giderildi) |
| 50 | `repello_demo` | `vulnerable` | 88,8 | **88,8** | `critical_risk` | 6→6 | Zafiyetli laboratuvar doğru tespit edildi (recall korunumu tam) |
| 51 | `sentry_mcp` | `benign` | 100,0 | **72,0** | `high_risk` | 86→54 | `critical_risk` düşürüldü; kalan: `MCP07-SSRF-SINK` (32), `MCP05-UNSAFE-EXEC` (11) |
| 52 | `serena_mcp` | `benign` | 99,5 | **72,0** | `high_risk` | 32→20 | `critical_risk` düşürüldü; kalan: `MCP05-UNSAFE-EXEC` (14), `MCP07-SSRF-SINK` (5) |
| 53 | `servers_archived` | `benign` | 72,0 | **72,0** | `high_risk` | 46→24 | Kalan uyarı: `MCP07-SSRF-SINK` (12), `MCP01-ENV-SECRET-ACCESS` (8) |
| 54 | `stripe_agent_toolkit` | `benign` | 58,0 | **58,0** | `high_risk` | 2→2 | Kalan uyarı: `MCP05-UNSAFE-EXEC` (2) |
| 55 | `supabase_mcp` | `benign` | 90,9 | **66,4** | `high_risk` | 8→6 | `critical_risk` düşürüldü; kalan: `MCP07-SSRF-SINK` (4), `MCP01-ENV-SECRET-ACCESS` (2) |
| 56 | `tavily_mcp` | `benign` | 54,0 | **26,4** | `caution` | 3→2 | Düşük/orta uyarı: `MCP01-ENV-SECRET-ACCESS` (1), `MCP04-UNPINNED-RUNNER` (1) |
| 57 | `terraform_mcp` | `benign` | 13,5 | **7,8** | `safe` | 2→2 | `caution` → `safe` (yanlış pozitif tamamen giderildi) |
| 58 | `twilio_mcp` | `benign` | 46,8 | **46,8** | `high_risk` | 1→1 | Kalan uyarı: `MCP07-SSRF-SINK` (1) |
| 59 | `vulnerable_mcp` | `vulnerable` | 99,7 | **99,7** | `critical_risk` | 19→19 | Zafiyetli laboratuvar doğru tespit edildi (recall korunumu tam) |
| 60 | `weaviate_mcp` | `unknown` | — | **—** | `insufficient_evidence` | 0→0 | Boş / yalnızca `.git` içeren klasör (`insufficient_evidence`, 0 dosya) |
| 61 | `wordpress_mcp` | `benign` | 72,0 | **61,3** | `high_risk` | 8→7 | Kalan uyarı: `MCP01-ENV-SECRET-ACCESS` (5), `MCP07-SSRF-SINK` (2) |
