<div align="center">

<img src="site/assets/toollens-logo.png" alt="ToolLens Logo" width="84" />

# ToolLens v3.5.1

**Yerel Öncelikli MCP ve Ajan Eklentisi Güvenlik Tarayıcısı, YARA/AST Analizörü ve Gerçek Zamanlı Koruma Proxy'si**

[English](README.md) · [Türkçe](README.tr.md) · [Web Sitesi](https://mertalii.github.io/ToolLens-Proxy/) · [Mimari](docs/architecture.md) · [OWASP Matrisi](docs/owasp-mcp-matrix.md) · [Benchmark](docs/benchmark-methodology.md) · [Tez Paketi](docs/thesis-pack.md) · [Final Tez PDF](docs/ToolLens-Bitirme-Projesi-Final-Raporu.pdf) · [v3.5.1 Sürüm Notları](docs/releases/v3.5.1.md)

[![Lisans: MIT](https://img.shields.io/badge/Lisans-MIT-blue.svg)](LICENSE)
[![Python 3.11–3.13](https://img.shields.io/badge/Python-3.11%E2%80%933.13-3776AB.svg)](pyproject.toml)
[![Sürüm v3.5.1](https://img.shields.io/badge/Sürüm-v3.5.1-111827.svg)](docs/releases/v3.5.1.md)
[![OWASP MCP Top 10:2025](https://img.shields.io/badge/OWASP-MCP%20Top%2010%3A2025-0d44e8.svg)](docs/owasp-mcp-matrix.md)
[![207 Vakalık Gerçek Benchmark](https://img.shields.io/badge/207%20Vaka%20Gerçek%20MCP-80.0%25%20Duyarlılık%20%7C%208.9%25%20FPR%20%7C%2054%20Depo-10b981.svg)](docs/benchmark-methodology.md)

</div>

---

ToolLens, Model Context Protocol (MCP) sunucularını, yapay zeka ajan eklentilerini (skills, `.zip` paketleri, plugins, hooks) ve canlı JSON-RPC trafiğini **%100 yerelde** denetler. Araç zehirlenmesi, rug-pull sözleşme değişimleri, bellek zehirlenmesi, komut enjeksiyonu ve anahtar sızıntılarını modele ulaşmadan durdurur.

> **Akademik Bilgi:** ToolLens, **Sivas Cumhuriyet Üniversitesi — Şarkışla Uygulamalı Bilimler Yüksekokulu** bitirme projesi olarak geliştirilmiştir. Tam rapor, dürüst hata analizi ve hazır LaTeX tabloları için [Final Bitirme Projesi PDF (19 sayfa)](docs/ToolLens-Bitirme-Projesi-Final-Raporu.pdf), [5 Dakikalık Sunum Rehberi PDF (7 sayfa)](docs/ToolLens-5dk-Sunum-Konusmasi.pdf) ve [docs/thesis-pack.md](docs/thesis-pack.md) belgelerine bakın.

---

## 30 Saniyede Hızlı Başlangıç

### Windows Masaüstü Kurulumu (Python Gerektirmez)

GitHub Releases sayfasından en güncel [`ToolLens-Setup-3.5.1-x64.exe`](https://github.com/MertAlii/ToolLens-Proxy/releases/latest) (Windows x64 `.exe` / `.msi`) dosyasını indirin ve `SHA256SUMS.txt` ile doğrulayın. Masaüstü paketi; bağımsız uygulamayı (Açık ve Saf AMOLED Siyah temalar), yerel FastAPI arka ucunu ve `PATH` üzerinde `toollens` CLI aracını birlikte kurar. macOS ve Linux kullanıcıları aşağıdaki Python CLI ve Web Arayüzünü (`uv` / `pip`) kullanabilir.

### Python CLI ve Yerel Web Arayüzü (`uv` / `pip`)

```bash
# uv (önerilen) veya pip ile kurun
uv tool install git+https://github.com/MertAlii/ToolLens-Proxy.git
# veya: pip install git+https://github.com/MertAlii/ToolLens-Proxy.git

# Yerel MCP sunucusu, GitHub deposu, HTTP/SSE uç noktası, stdio komutu veya .zip paketi tarayın
toollens scan ./mcp-sunucum
toollens scan ./skill-paketi.zip

# CI/CD güvenlik kapısı uygulayın ve GitHub Code Scanning için SARIF 2.1.0 üretin
toollens scan ./mcp-sunucum --fail-on high --format sarif -o toollens.sarif

# Tam YARA sözdizimi için isteğe bağlı yerel yara-python (saf Python alt kümesi dahildir)
pip install "toollens[yara]"

# Yerleşik imzaların yanında özel YAML, YARA kuralları veya isteğe bağlı OSV.dev CVE sorgusu
toollens scan ./mcp-sunucum --rules ./ozel-kurallar.yaml --yara ./ozel.yar --osv

# İsteğe bağlı rastgele nonce korumalı LLM Meta-Adjudicator ikinci görüşü
toollens scan ./mcp-sunucum --llm-judge

# Yerel AI istemcilerini koruyun (bozuk/göreli proxy yollarını yedekli otomatik onarır)
toollens wrap --client cursor --include-remote --apply

# Kodlama ajanları için ToolLens MCP sunucu modunu yönetin (status | install | uninstall)
toollens mcp status
toollens mcp install --client cursor

# Gerçek MCP benchmark'ı, Skill benchmark'ı, 4 aşamalı ablasyon ve proxy gecikme testini çalıştırın
toollens bench --real --latex
toollens bench --skills --json
toollens bench --ablation --latex
toollens bench --latency --latex

# Etkileşimli Codex tarzı nokta matrisli CLI'ı veya yerel Web arayüzünü başlatın
toollens tui
toollens ui
```

---

## Öne Çıkan Özellikler (v3.5.1)

- **İlkesel Çok Dilli AST + YARA Alt Kümesi + İsteğe Bağlı SCA Motoru:** Tree-sitter AST desen ve tek-kapsam sezgisel analizini (Python, TypeScript, JavaScript, Go; fonksiyonlar arası taint takibi yoktur), OWASP MCP01–MCP10 YAML kurallarını, isteğe bağlı yerel `yara-python` (`pip install "toollens[yara]"`) ile saf Python YARA alt kümesi yedeğini (dize/regex ve mantıksal koşullar; `filesize`/hex/offset operatörleri yerel `yara-python` gerektirir) ve isteğe bağlı `--osv` OSV.dev CVE kontrollerini (varsayılan kapalı; çevrimdışı çalışma korunur) birleştirir. Standart üretim dışı dizinler (`tests`, `fixtures`, `docs`, `examples`, `samples`, `mocks`, `evals`, `node_modules`, `.venv`, `.git`, `.github`, `dist`, `build`) gürültüyü azaltmak için hariç tutulur; `demo`/`demos` taranır. **Sıfır marka beyaz listesi** ile 207 vakalık gerçek MCP benchmark'ında **Kesinlik `%74.1`**, **Duyarlılık `%80.0`**, **F1 `%76.9`**, **vaka bazlı FPR `%8.9`** ve **Doğruluk `%88.4`** değerlerine ulaşır (başlangıç `%47.8` FPR'den düşüş).
- **Gerçek Zamanlı MITM Koruma Proxy'si (`stdio` ve Streamable HTTP/SSE):** Süreçler arası kilitli SHA-256 TOFU sözleşme sabitleme (`-32099`, `tools/list` + `initialize.instructions` özetler) ve **çoklu özet (multi-hash) sözleşme sabitleme onayı** (`approved_hashes`, engellenen `MCP03-RUG-PULL` olayından tek tıkla **Onayla & Sabitle**, v3.4.8), enjeksiyon ve Gizli Anahtar DLP maskeleme (API anahtarları, JWT, özel anahtarlar; `-32098`), `sampling/createMessage` ve `elicitation/create` korumaları, HTTP proxy'de istek bazlı DNS-rebinding kontrolü, bildirimsel `~/.toollens/toollens-policy.yaml`, çalışma alanı kapsamlı 7 istemci `wrap`/`unwrap`, canlı telemetri grafiği ve takvimli trafik geçmişi sunar.
- **Hibrit AI Triyajı (v3.5.0) ve Benchmark Hibrit AI Kartı (v3.5.1):** Çift kullanımlı `contextual_risk` sınıflandırması (`caution`; asla sahte `0.0 safe` değil), deterministik akış sinyali temellendirmesi (`analyzers/ai_hygiene.py`, `analyzers/scan_ai_triage.py`, `analyzers/skill_ai_reviewer.py`) ve derin 2 geçişli saldırgan yargıç. 74 MCP'lik hibrit benchmark'ta (`47` zararsız, `7` zafiyetli laboratuvar, `20` zararlı örnek) AI triyajı **`333`** statik yanlış alarmı eler ve zararsız depo bazlı FPR'yi **`%40.4 -> %8.5`** seviyesine indirirken **`%100.0` duyarlılığı (`27/27`)** korur. Benchmark sayfasında isteğe bağlı **`AI Triage Dahil`** (`ai_triage`) anahtarlı bir **Hibrit AI Triage** kartı bulunur; ölçüm [`docs/benchmarks/v3.5.0-hybrid-ai-summary.json`](docs/benchmarks/v3.5.0-hybrid-ai-summary.json) olarak depoya eklidir.
- **Ajan Skill, Eklenti, Hook ve `.zip` Güvenlik Denetimi:** Yerel becerileri, kuralları, hook'ları ve zip-slip güvenli `.zip` paketlerini SkillSpector kuralları, AI anlamsal skill incelemesi (`Hızlı` / `Derin` modları, efor ayarları), artımlı SHA-256 önbelleği ve `JSON`/`CSV`/`MD`/`HTML` dışa aktarım desteğiyle denetler.
- **Codex Tarzı Nokta Matrisli CLI (`toollens` / `toollens tui`) ve `/terminal` Sayfası:** Etkileşimli TTY'lerde ~14 FPS dönen 3B Unicode Braille nokta matrisli CLI açar (Tab otomatik tamamlama, eğik çizgi komutları, geçmiş ve satır içi AI Markdown yanıtları) ve bunu **Canlı Kayıtlar (Live Logs)** sekmesi, hızlı komut çipleri ve çalışma dizini seçici içeren bağımsız `/terminal` masaüstü sayfasında yansıtır.
- **Masaüstü Çalışma Alanı, Proje Kataloğu ve Salt Okunur Mini-IDE:** Figtree tipografili Açık ve Saf AMOLED Siyah (`#000000`) temalar, aranabilir/filtrelenebilir Proje Kataloğu (`/api/projects/famous` üzerinden 7 hazır örnek + kullanıcının eklediği yerel klasörler ve tarama sonrası 300 dosya / 12 MB'a kadar isteğe bağlı çevrimdışı metin önbellekli GitHub bağlantıları), gizli dosya engelli ve bulgu vurgulu salt okunur Mini-IDE, **Groq** ve canlı `POST /api/ai/models` keşfi içeren 10 sağlayıcılı Copilot (korumalı HTML widget'larıyla) ve kapsamlı TR/EN yasal belgeler içerir.
- **Tekrarlanabilir Benchmark, Belge Senkronizasyon Denetçisi ve Akademik Çıktılar:** Sürüm ve kanonik metrikleri manifestolarla temel belgeler arasında kontrol eden `scripts/check_doc_sync.py` + `tests/test_doc_sync.py` denetçisini, **246 testlik `pytest` paketini**, **19 sayfalık** final tez PDF'ini, **7 sayfalık** 5 dakikalık sunum PDF'ini ve Jüri Teknik Savunma Kartını birlikte sunar.

---

## Arayüz Galerisi

| Codex Tarzı Etkileşimli CLI (`toollens` / `toollens tui`) | CLI Tarama ve Bulgular Tablosu (`toollens scan`) |
| :---: | :---: |
| <img src="docs/assets/cli-tui-codex.png" alt="ToolLens nokta matrisli etkileşimli CLI TUI" width="460" /> | <img src="docs/assets/cli-scan-output.png" alt="ToolLens CLI başlık ve tarama bulguları çıktısı" width="460" /> |

| Genel Bakış ve Proje Kataloğu (AMOLED Koyu) | Salt Okunur Proje Detayı ve Mini-IDE (AMOLED Koyu) |
| :---: | :---: |
| <img src="docs/assets/overview-v34-amoled.png" alt="ToolLens v3.5.1 AMOLED koyu tema genel bakış ve proje kataloğu" width="460" /> | <img src="docs/assets/mini-ide-v34-amoled.png" alt="ToolLens v3.5.1 AMOLED koyu tema salt okunur Mini-IDE" width="460" /> |

| Canlı Koruma ve Telemetri Grafiği (AMOLED Koyu) | Eklentiler, Skills ve Hooks Denetimi (AMOLED Koyu) |
| :---: | :---: |
| <img src="docs/assets/guard-v34-amoled.png" alt="ToolLens v3.5.1 AMOLED koyu tema canlı koruma ve telemetri grafiği" width="460" /> | <img src="docs/assets/skills-v34-amoled.png" alt="ToolLens v3.5.1 AMOLED koyu tema eklenti ve skill denetimi" width="460" /> |

| 207 Vakalık Gerçek Benchmark (AMOLED Koyu) | Uygulama İçi Terminal Sayfası (`/terminal`) |
| :---: | :---: |
| <img src="docs/assets/benchmark-v34-amoled.png" alt="ToolLens v3.5.1 AMOLED koyu tema gerçek MCP benchmark görünümü" width="460" /> | <img src="docs/assets/app-terminal-amoled.png" alt="ToolLens v3.5.1 nokta matrisli uygulama içi terminal sayfası" width="460" /> |

| Benchmark Hibrit AI Triyaj Kartı (`AI Triage Dahil` anahtarı, AMOLED Koyu) |
| :---: |
| <img src="docs/assets/benchmark-hybrid-v35-amoled.png" alt="ToolLens v3.5.1 Benchmark Hibrit AI Triyaj kartı: 74 MCP, zararsız depo FPR %40.4 -> %8.5, 333 yanlış alarm elendi, %100 duyarlılık" width="940" /> |

---

## Mimari

ToolLens; statik analiz, isteğe bağlı yerel `yara-python` (saf Python YARA alt kümesi yedeğiyle), AI anlamsal skill incelemesi, isteğe bağlı `--osv` tedarik zinciri CVE kontrolü, zip-slip güvenli paket incelemesi, canlı yoklama, izole Docker honeypot ve satır içi JSON-RPC MITM proxy'sini tek kanonik normalizasyon ve Noisy-OR skorlama boru hattında birleştirir:

```mermaid
flowchart LR
    subgraph Clients["AI İstemcileri (7 Yerel + Uzak HTTP/SSE)"]
        C["Antigravity · Claude · Codex\nCursor · VS Code · Windsurf"]
    end

    subgraph Runtime["Çalışma Zamanı MITM Proxy (stdio & Streamable HTTP/SSE)"]
        P["Çerçeveleme, Politika YAML ve Korumalar\nTOFU SHA-256 Sabitleme (-32099)\nEnjeksiyon / Gizli Anahtar DLP (-32098)\nsampling ve elicitation Korumaları\nCanlı Lethal Trifecta & HITL Kuyruğu"]
    end

    subgraph Servers["Üst MCP Sunucuları"]
        S["Yerel stdio / Uzak HTTP+SSE\nMCP Araçları, Kaynaklar ve İstemler"]
    end

    subgraph Analysis["Statik, Dinamik ve Sandbox Analizi"]
        A1["Tree-sitter AST (Py / TS / JS / Go)\n+ YAML (--rules) & YARA (--yara)"]
        A2["İsteğe Bağlı OSV.dev (--osv) + .zip\n+ SkillSpector ve AI Skill İnceleyici"]
        A3["Canlı MCP Prober (2025-03-26)\n+ Nonce Korumalı LLM Adjudicator"]
        A4["Kök Yetkisiz Docker Honeypot\n+ MCP Sunucu Modu (toollens mcp)"]
    end

    C <-->|"JSON-RPC"| P
    P <-->|"Doğrulanmış Trafik"| S
    A1 --> R["Kanonik Normalleştirici ve\nNoisy-OR Risk Motoru\n(SARIF / JSON / HTML / UI)"]
    A2 --> R
    A3 --> R
    A4 --> R
    P -->|"SSE Olayları ve NotificationHub"| R
```

Ayrıntılı 4 katmanlı savunma modeli, dizi diyagramları ve skorlama denklemleri için [docs/architecture.md](docs/architecture.md) dosyasına bakın.

---

## OWASP MCP Top 10:2025 ve Skill Güvenlik Kapsamı

| Tehdit / Kural Ailesi | Tehdit Kategorisi | Statik ve Tedarik Zinciri Tespiti | Canlı / Çalışma Zamanı Proxy Savunması |
|---|---|---|---|
| **MCP01:2025** | Token Yönetimi ve Gizli Veri İfşası | Bağlam duyarlı `MCP01-BULK-ENV-EXFIL`, `~/.ssh`, `~/.aws`, `.env` okumaları, `MCP01-ELICITATION-PHISHING` | Gizli Anahtar DLP taraması ve isteğe bağlı maskeleme (API anahtarları, JWT, özel anahtarlar) + `elicitation/create` engelleme (`-32098`) |
| **MCP02:2025** | Kapsam Genişlemesiyle Yetki Yükseltme | Yol geçişi (`path traversal`), `MCP-LP-OVERPRIVILEGE`, Lethal Trifecta grafiği | Bildirimsel `toollens-policy.yaml` (`MCP02-POLICY-DENY`) ve `enforce`/`strict`/`hitl` kuyruğu |
| **MCP03:2025** | Araç Zehirlenmesi ve Bağlam Manipülasyonu | Gizli talimatlar, ANSI/sıfır genişlikli/BiDi/Unicode Tag normalizasyonu, `MCP-TP-MISMATCH` | Gerçek zamanlı `tools/list`, `resources/list`, `prompts/list` ve `tools/call` yük incelemesi (`-32098`) |
| **MCP04:2025** | Yazılım Tedarik Zinciri ve Bütünlük | Sabitlenmemiş `npx`/`uvx` çalıştırıcıları, `curl\|sh` hook'ları, isteğe bağlı `--osv` OSV.dev CVE taraması | Süreçler arası kilitli SHA-256 TOFU sabitleme (`-32099`, `tools/list` + `initialize.instructions`) ve `pin_tofu` telemetrisi |
| **MCP05:2025** | Komut Enjeksiyonu ve Kod Çalıştırma | `subprocess`, `child_process`, `exec.Command`, kodlanmış PowerShell için Tree-sitter AST | İzole kök yetkisiz Docker honeypot (`--cap-drop=ALL`, `--network=none`) |
| **MCP06:2025** | Bağlamsal Yüklerle İstem Enjeksiyonu | Açıklama, `SKILL.md`, `.cursorrules`, `CLAUDE.md` içinde kural geçersiz kılma imzaları | `result`, `error`, `sampling/createMessage` (`MCP06-SAMPLING-ABUSE`) ve sözlük anahtarları (`-32098`) |
| **MCP07:2025** | Yetersiz Kimlik Doğrulama ve Yetkilendirme *(+ ToolLens TLS/SSRF kontrolleri)* | Dinamik URL çağrıları (`fetch`, `requests`, `urllib`), `MCP07-OAUTH-WILDCARD-REDIRECT`, `MCP07-OAUTH-TOKEN-PASSTHROUGH` | RFC1918/metadata/IPv6-mapped hedefleri ve istek bazlı DNS-rebinding engelleyen SSRF kalkanı |
| **MCP08:2025** | Denetlenebilirlik ve Telemetri Eksikliği | Hook ve betiklerde denetim kapatma / geçmiş silme kalıplarını tespit eder | WAL SQLite olay kaydı, canlı SSE telemetrisi, `NotificationHub` ve Windows toast + ses |
| **MCP09:2025** | Gölge MCP ve Araç Adı Çakışmaları | İstemci başına çapraz sunucu gölgeleme ve dinamik araç kaydı denetimi | `tools/call` araç kaçakçılığı ve yinelenen ID yanıt taklidini reddeder |
| **MCP10:2025** | Bağlam Enjeksiyonu ve Aşırı Paylaşım *(+ ToolLens Lethal Trifecta & Gizli Anahtar DLP)* | Çapraz sunucu veri akış grafiği (Güvenilmeyen Girdi + Gizli Erişim + Dış Çıkış) | `MCP10-LIVE-TRIFECTA` çalışma zamanı zincir engelleme, Gizli Anahtar DLP maskeleme ve karantina |
| **SkillSpector Paketi** | Ajan Skill ve Tarayıcı Saldırıları | `SKILL-MEMORY-POISONING`, `SKILL-SYSTEM-PROMPT-LEAK`, `SKILL-TRIGGER-HIJACK`, `SKILL-SCANNER-JAILBREAK`, YARA ve `.zip` | Nonce korumalı LLM Meta-Adjudicator, AI Anlamsal Skill İnceleyici ve Web UI `.zip` tarayıcısı |

Tam kural izlenebilirliği [docs/owasp-mcp-matrix.md](docs/owasp-mcp-matrix.md) dosyasında yer alır.

---

## 54 Depo / 207 Vakalık Gerçek MCP Benchmark'ı ve Skill Kümesi

`2026-12-24` tarihinde **depo adı beyaz listesi olmaksızın**, **iki katmanlı değerlendirme tasarımıyla**, kesin %95 Clopper–Pearson güven aralıkları ve `0` `INSUFFICIENT_EVIDENCE` sonucuyla **54 aktif açık kaynak GitHub deposu** (başlangıçta klonlanan 61 deponun 7'si boş `.git` klasörü olduğundan geliştirme kümesinden çıkarılmıştır; **207 gerçek MCP vakası**: `50` zafiyetli, `157` temiz; `Py: 112, TS: 73, Go: 13, JS: 9`), ayrı **ön kayıtlı `v3.4.2` held-out kümesi** ([`docs/benchmarks/v3.4.2-heldout.json`](docs/benchmarks/v3.4.2-heldout.json)) ve **40 vakalık kontrollü Ajan Skill kümesi** üzerinde deterministik olarak ölçülmüştür.

| Küme | Vaka ($N$) | TP / FP / TN / FN | Kesinlik (%95 GA) | Duyarlılık (%95 GA) | F1 Skoru | Doğruluk (%95 GA) | Vaka Bazlı FPR (%95 GA) |
|---|---:|---|---:|---:|---:|---:|---:|
| **Genişletilmiş Gerçek MCP (54 Aktif Depo, v3.4.2)** | 207 | `40 / 14 / 143 / 10` | **%74.1** `[%60.3, %85.0]` | **%80.0** `[%66.3, %90.0]` | **%76.9** | **%88.4** `[%83.2, %92.4]` | **%8.9** `[%5.0, %14.5]` |
| **Etiketli Ajan Skills (Kontrollü)** | 40 | `20 / 0 / 20 / 0` | **%100.0** `[%83.2, %100.0]` | **%100.0** `[%83.2, %100.0]` | **%100.0** | **%100.0** `[%91.2, %100.0]` | **%0.0** `[%0.0, %16.8]` |

> **Önemli Küme ve Depo Bazlı FPR Notları:**
> - **Dinamik depo bazlı zararsız FPR `14/47 (%29.8)` `[%17.3, %44.9]` düzeyindedir**, çünkü `115/157` temiz vaka 5 büyük çoklu-sunuculu monorepodan (`awslabs_mcp` 60, `official_servers` 35, `servers_archived` 14, `neo4j_mcp` 4, `context7` 2) gelir. Vaka bazlı FPR (`%8.9`) her alt vakayı eşit ağırlıklandırır; Clopper–Pearson bağımsız örnek varsaydığı için vaka bazlı güven aralıkları depo bazlı aralıklardan daha dardır.
> - **Küme tanecikliliği:** `42/207` vaka tüm depo kökü taramasıdır, `87/207` vakada `tools_inspected == 0` çıkmıştır (yalnız kaynak AST/kural taraması) ve `expected_vuln` etiketlemesi veri kümesi düzeyindedir (`master_mcp` içindeki yardımcı/şablon alt vakaları FN sayımına dahildir).
> - **Depoya ekli tekrarlanabilir özet:** [`docs/benchmarks/v3.4.2-summary.json`](docs/benchmarks/v3.4.2-summary.json) (CI'da `scripts/check_doc_sync.py` ile doğrulanır).
> - **Ön Kayıtlı `v3.4.2` Held-Out Değerlendirmesi ([`docs/benchmarks/v3.4.2-heldout.json`](docs/benchmarks/v3.4.2-heldout.json), sıfır kural ayarı):** `17` ön kayıtlı → `16` değerlendirildi, `1` `clone_failed` (`mcp_vulnerable_testbed`, Windows NTFS `:` yolu). Tam sözleşme kapsamlı (`tools_inspected > 0`, `7` depo): `5/5` zararsız `safe`, `2` zafiyetli `1 critical_risk` + `1 caution`. Yalnız kaynak kapsamlı (`tools_inspected == 0`, `9` zararsız depo): `5 safe`, `2 high_risk`, `1 critical_risk`, `1 insufficient_evidence`. `mongodb_mcp` `#388` sonrası yeniden doğrulama olarak açıklanmıştır (`99.75 → 64.69`, ilk kez görülmüş değildir).

**Aynı 207 vakalık kümede sürümler arası ilerleme:**
- Başlangıç (`5082ea3`): `TP=36, FP=75, TN=82, FN=14` — Kesinlik `%32.4`, Duyarlılık `%72.0`, F1 `%44.7`, FPR `%47.8`, Doğruluk `%57.0`.
- `v3.3.4`: `TP=38, FP=44, TN=113, FN=12` — Kesinlik `%46.3`, Duyarlılık `%76.0`, F1 `%57.6`, FPR `%28.0`, Doğruluk `%73.0`.
- **`v3.4.2` (kanonik):** `TP=40, FP=14, TN=143, FN=10` — **Kesinlik `%74.1`**, **Duyarlılık `%80.0`**, **F1 `%76.9`**, **FPR `%8.9`**, **Doğruluk `%88.4`** (sıfır SSRF FP, sıfır `MCP03-CROSS-TOOL-SHADOWING` FP, sıfır yaşam döngüsü dışı `MCP04-UNPINNED-RUNNER` FP).

> **Dürüst Akademik Değerlendirme (Kalan 14 Nüanslı FP ve 10 FN):**
> Sıfır marka beyaz listesi ilkesi altında kalan 14 yanlış pozitif, gerçek yüksek yetkili yetenekler veya hijyen tercihleridir: sabitlenmemiş `mcp.json` çalıştırıcıları (`git_mcp`, `obsidian_mcp`, `perplexity_mcp`, `qdrant_mcp`, `blender_mcp`), kimlik bilgisi erişimi (`aws_mcp_single`, `dbhub_mcp`), dinamik kod/kabuk çalıştırma (`blender_mcp`, `devtools_mcp`, `serena_mcp`, `sentry_mcp`, `figma_mcp`, `stripe_agent_toolkit`), kimlik bilgili açık CORS (`idosal_git_mcp`) ve çıplak `process.env` aktarımı (`markdownify_mcp`). Kalan 10 yanlış negatif (`dvmcp/identity/challenge12–13`, 4 uzak/paket tabanlı `appsecco_lab` vakası ve 4 kalan `master_mcp` vakası) ise çalışma zamanı, veri kümesi düzeyi etiketleme ve çok dilli analiz sınırlarını yansıtır; ToolLens'in statik AST'yi **AI anlamsal triyajı** ve **canlı çalışma zamanı proxy korumalarıyla** birleştirmesinin temel nedeni budur.

- **207 Vakalık Ablasyon Çalışması (`toollens bench --ablation --latex`):** `rules_raw` (`28/56/101/22`, F1 `%41.8`, FPR `%35.7`) → `rules_norm` (`28/56/101/22`, F1 `%41.8`, FPR `%35.7`) → `rules_norm_ast` (`40/10/147/10`, F1 `%80.0`, FPR `%6.4`) → `full_static_sca` (`40/14/143/10`, F1 `%76.9`, FPR `%8.9`).
- **Süreç İçi Guardrails Gecikme Mikro-Benchmark'ı (`toollens bench --latency --latex`):** `_NoOpStore` kullanarak 400 süreç içi JSON-RPC çerçevesinde Python `ProxyGuardrails` denetim mantığını ölçer (işletim sistemi stdio/HTTP taşıması ve SQLite disk G/Ç'si hariç): **p50 = 0.1724 ms**, **p95 = 0.9236 ms**, **p99 = 1.3181 ms** (**3,381.4 FPS**).

### Hibrit AI Triyajı — 74 MCP Aynı Koşu Karşılaştırması (`v3.5.0`, `v3.5.1`'de gösterilir)

`2026-12-25` tarihinde (sağlayıcı `agy`, model `gemini-4-neon-high`) `74` MCP (`47` zararsız, `7` zafiyetli laboratuvar, `20` zararlı örnek) üzerinde, aynı koşuda yalnız statik ve statik + AI triyajı karşılaştırılarak ölçülmüştür. Bir depo `verdict in {high_risk, critical_risk}` olduğunda işaretlenir (kanonik statik `score >= 10.0` kuralından farklıdır; iki tablo birbirinin yerine kullanılamaz). Kaynak: [`docs/benchmarks/v3.5.0-hybrid-ai-summary.json`](docs/benchmarks/v3.5.0-hybrid-ai-summary.json).

| Mod | TP / FP / TN / FN | Kesinlik | Duyarlılık | F1 | Zararsız Depo FPR (%95 GA) | Doğruluk |
|---|---|---:|---:|---:|---:|---:|
| Yalnız statik | `27 / 19 / 28 / 0` | `%58.7` | `%100.0` | `%74.0` | `%40.4` `[%26.4, %55.7]` | `%74.3` |
| **Hibrit AI Triyajı** | `27 / 4 / 43 / 0` | **`%87.1`** | **`%100.0`** `[%87.2, %100.0]` (`27/27`) | **`%93.1`** | **`%8.5`** `[%2.4, %20.4]` | **`%94.6`** |

AI triyajı **`333`** statik yanlış alarmı eler; `7/7` zafiyetli laboratuvar ve `20/20` zararlı örnek korunur. Dört zararsız depo hâlâ işaretlidir ve gizlenmeden açıklanır: `cyanheads/git-mcp-server`, `cyanheads/obsidian-mcp-server`, `idosal/git-mcp`, `sammcj/mcp-devtools`. Yukarıdaki kanonik `v3.4.2` 207 vakalık statik sayılar değişmemiştir.

Commit SHA değerleri, istatistiksel formüller, dürüst FN/FP hata analizi ve `booktabs` LaTeX tabloları için [docs/benchmark-methodology.md](docs/benchmark-methodology.md) ve [docs/thesis-pack.md](docs/thesis-pack.md) belgelerine bakın.

---

## GitHub Actions CI/CD Kapısı ve SARIF Yükleme

Yüksek/kritik bulgularda pull request'leri durdurmak ve SARIF 2.1.0 uyarılarını doğrudan GitHub Security sekmesine aktarmak için [`action.yml`](action.yml) eklentisini kullanın:

```yaml
name: ToolLens MCP Security Gate

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read
  security-events: write

jobs:
  mcp-security:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Run ToolLens MCP Security Scan
        uses: MertAlii/ToolLens-Proxy@v3.5.1
        with:
          target: "."
          fail-on: "high"
          out: "toollens.sarif"

      - name: Upload SARIF to GitHub Code Scanning
        if: always()
        uses: github/codeql-action/upload-sarif@v3
        with:
          sarif_file: toollens.sarif
```

---

## CLI Başvuru Tablosu

Genel seçenekler: `--lang tr|en` (işletim sistemi dilini otomatik algılar), `--json`.

| Komut | Amaç | Örnek |
|---|---|---|
| `scan` | Klasör, tek dosya, GitHub deposu, HTTP/SSE URL, stdio komutu veya `.zip` paketi tarar | `toollens scan ./my-mcp --fail-on high --yara rules.yar --osv --format sarif -o out.sarif` |
| `mcp` | ToolLens MCP sunucusunu çalıştırır veya 7 istemcide kurulum yönetir (`status\|install\|uninstall`) | `toollens mcp install --client cursor` |
| `proxy` | stdio veya Streamable HTTP/SSE MITM koruma proxy'sini çalıştırır (`enforce`/`audit`/`strict`/`hitl`) | `toollens proxy --server-name app:srv --policy hitl -- npx ...` |
| `wrap` | Fark önizler, bozuk proxy yollarını onarır veya yerel + uzak MCP'leri sarar | `toollens wrap --client cursor --include-remote --apply` |
| `unwrap` | İstemci MCP'lerini yerinde açar (sonraki kullanıcı düzenlemelerini korur) | `toollens unwrap --client cursor --apply` |
| `pins` | SHA-256 TOFU sözleşme pinlerini listeler, inceler veya temizler | `toollens pins list` |
| `skills` | Yerel Ajan Skill, eklenti, hook ve kurallarını denetler | `toollens skills --json` |
| `watch` | Yerel MCP yapılandırmalarını ve skill dosyalarını değişime karşı izler | `toollens watch --once --json` |
| `honeypot` | Docker sandbox hazırlığını kontrol eder veya hedefi kapsayıcıda çalıştırır | `toollens honeypot --json` |
| `bench` | MCP/Skill benchmark'larını, 4 aşamalı ablasyonu ve proxy gecikme testini çalıştırır | `toollens bench --ablation --latex` / `toollens bench --latency --latex` |
| `tui` | Codex tarzı animasyonlu nokta matrisli etkileşimli CLI'ı başlatır (TTY'de `toollens` ile otomatik açılır) | `toollens tui` |
| `ai` / `chat` | Politika kontrollü araç onaylarıyla yerel TR/EN güvenlik asistanı | `toollens chat --policy balanced` |
| `serve` / `ui` | Yerel FastAPI arka ucunu (`127.0.0.1`) ve Web arayüzünü başlatır | `toollens ui` |
| `doctor` | Python, SQLite WAL, kurallar, pinler ve yerel MCP istemcilerini kontrol eder | `toollens doctor --json` |

---

## Belgeler ve Lisans

- [Mimari ve 4 Katmanlı Savunma Modeli](docs/architecture.md)
- [OWASP MCP01–MCP10 İzlenebilirlik Matrisi](docs/owasp-mcp-matrix.md)
- [Benchmark Metodolojisi ve Clopper–Pearson Güven Aralıkları](docs/benchmark-methodology.md)
- [61 Depo MCP Değerlendirme Raporu (TR)](docs/MCP-61-Degerlendirme-Raporu.md)
- [Sivas Cumhuriyet Üniversitesi Tez Paketi](docs/thesis-pack.md)
- [Sunum ve Jüri Savunma Rehberi (TR)](docs/Sunum-ve-Juri-Savunma-Rehberi.md)
- [Final Bitirme Projesi PDF Raporu — 19 sayfa (TR)](docs/ToolLens-Bitirme-Projesi-Final-Raporu.pdf)
- [5 Dakikalık Sunum Konuşması PDF — 7 sayfa (TR)](docs/ToolLens-5dk-Sunum-Konusmasi.pdf)
- [ToolLens v3.5.1 Sürüm Notları](docs/releases/v3.5.1.md)
- [ToolLens v3.5.0 Sürüm Notları](docs/releases/v3.5.0.md)
- [ToolLens v3.4.4 Sürüm Notları](docs/releases/v3.4.4.md)
- [ToolLens v3.4.3 Sürüm Notları](docs/releases/v3.4.3.md)
- [ToolLens v3.4.2 Sürüm Notları](docs/releases/v3.4.2.md)

[MIT Lisansı](LICENSE) ile lisanslanmıştır. **Sivas Cumhuriyet Üniversitesi — Şarkışla Uygulamalı Bilimler Yüksekokulu** bitirme projesi olarak geliştirilmiştir.
