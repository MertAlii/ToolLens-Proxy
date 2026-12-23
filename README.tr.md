<div align="center">

<img src="site/assets/toollens-logo.png" alt="ToolLens Logo" width="84" />

# ToolLens v3.4.0

**Yerel Öncelikli MCP ve Ajan Eklentisi Güvenlik Tarayıcısı, YARA/AST Analizörü ve Gerçek Zamanlı Koruma Proxy'si**

[English](README.md) · [Türkçe](README.tr.md) · [Mimari](docs/architecture.md) · [OWASP Matrisi](docs/owasp-mcp-matrix.md) · [Benchmark](docs/benchmark-methodology.md) · [Tez Paketi](docs/thesis-pack.md) · [Final Tez PDF](docs/ToolLens-Bitirme-Projesi-Final-Raporu.pdf) · [v3.4.0 Sürüm Notları](docs/releases/v3.4.0.md)

[![Lisans: MIT](https://img.shields.io/badge/Lisans-MIT-blue.svg)](LICENSE)
[![Python 3.12+](https://img.shields.io/badge/Python-3.12%2B-3776AB.svg)](pyproject.toml)
[![Sürüm v3.4.0](https://img.shields.io/badge/Sürüm-v3.4.0-111827.svg)](docs/releases/v3.4.0.md)
[![OWASP MCP Top 10:2025](https://img.shields.io/badge/OWASP-MCP%20Top%2010%3A2025-0d44e8.svg)](docs/owasp-mcp-matrix.md)
[![207 Vakalık Gerçek Benchmark](https://img.shields.io/badge/207%20Vaka%20Gerçek%20MCP-%2580.0%20Duyarlılık%20%7C%20%258.9%20FPR%20%7C%2054%20Depo-10b981.svg)](docs/benchmark-methodology.md)

</div>

---

ToolLens, Model Context Protocol (MCP) sunucularını, yapay zeka ajan eklentilerini (skills, `.zip` paketleri, plugins, hooks) ve canlı JSON-RPC trafiğini **%100 yerelde** denetler. Araç zehirlenmesi, rug-pull sözleşme değişimleri, bellek zehirlenmesi, komut enjeksiyonu ve anahtar sızıntılarını modele ulaşmadan durdurur.

> **Akademik Bilgi:** ToolLens, **Sivas Cumhuriyet Üniversitesi** bitirme projesi olarak geliştirilmiştir. Tam rapor, dürüst hata analizi ve hazır LaTeX tabloları için [Final Bitirme Projesi PDF](docs/ToolLens-Bitirme-Projesi-Final-Raporu.pdf) ve [docs/thesis-pack.md](docs/thesis-pack.md) belgelerine bakın.

---

## 30 Saniyede Hızlı Başlangıç

### Çapraz Platform Kurulum Dosyaları (Python Gerektirmez)

GitHub Releases sayfasından en güncel [`ToolLens-Setup-3.4.0-x64.exe`](https://github.com/MertAlii/ToolLens-Proxy/releases/latest) (Windows), `.dmg` (macOS) veya `.AppImage` (Linux) dosyasını indirin ve `SHA256SUMS.txt` ile doğrulayın. Masaüstü paketi; bağımsız uygulamayı (Açık ve Saf AMOLED Siyah temalar), yerel FastAPI arka ucunu ve `PATH` üzerinde `toollens` CLI aracını birlikte kurar.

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

# Yerleşik imzaların yanında özel YAML veya bağımsız YARA kurallarını yükleyin
toollens scan ./mcp-sunucum --rules ./ozel-kurallar.yaml --yara ./ozel.yar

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

## Öne Çıkan Özellikler (v3.4.0)

- **Codex Tarzı Nokta Matrisli Etkileşimli CLI (`toollens` / `toollens tui`):** Etkileşimli bir terminalde `toollens` (veya `toollens tui`) çalıştırmak; ~14 FPS dönen 3B Unicode Braille nokta matrisli logo, bloklamayan canlı girdi, Tab otomatik tamamlama, Yukarı/Aşağı geçmiş, eğik çizgi komutları (`/scan`, `/doctor`, `/skills`, `/guard`, `/pins`, `/bench`, `/mcp`, `/honeypot`) ve satır içi AI Markdown yanıtları sunar; TTY olmayan / CI ortamlarında ise anında çıkıp betik güvenliğini korur.
- **Birinci Sınıf Terminal Çalışma Alanı Sayfası (`/terminal`):** Alt çekmeceden kenar çubuğundaki bağımsız sayfaya taşındı; DPR uyumlu dönen nokta matrisli canvas logosu, tıklanabilir hızlı komut çipleri, `GET /api/system/terminal/meta` kaynaklı canlı `Tab` tamamlama, çalışma dizini (`cwd`) seçici, biçimlendirilmiş çıktı kartları ve **Canlı Kayıtlar (Live Logs)** sekmesi (filtre, arama, duraklat/devam, kopyala, temizle) içerir.
- **Dondurulmuş Sidecar Terminal Düzeltmesi ve Final Tez PDF Raporu:** PyInstaller dondurulmuş sidecar'da oluşan `-m toollens.cli` çağrı hatası düzeltildi (`_resolve_terminal_argv`, `sys.frozen` durumunda doğrudan yürütür ve `cwd`'yi kurulum/`System32` dizinlerinden güvenli şekilde uzaklaştırır), `store.py` içinde deterministik `rowid DESC` sıralaması eklendi ve 12 sayfalık final bitirme raporu [`docs/ToolLens-Bitirme-Projesi-Final-Raporu.pdf`](docs/ToolLens-Bitirme-Projesi-Final-Raporu.pdf) konumunda yayımlandı.
- **Astryx Arayüz, Aura Açılış ve Salt Okunur Mini-IDE:** Figtree tipografili Açık ve Saf AMOLED Siyah (`#000000`) temalar, GPU animasyonlu Aura masaüstü açılış ekranı (`window.location.replace` geçmiş düzeltmesi), nötr keskin `Projelerim` kartları ve gizli dosya engelleme, GitHub çalışma alanı önbelleği, satır içi bulgu vurguları ve `Copilot'a Sor` içeren güvenli **Proje Detay + Mini-IDE** (`/api/projects/{id}`, `/files`, `/file`).
- **Gelişmiş Canlı Koruma ve Protokol Savunmaları:** Otomatik wrapper onarımı yapan gerçek zamanlı `stdio` ve Streamable HTTP/SSE MITM proxy, self-MCP koruması (`is_toollens_mcp_self`), `sampling/createMessage` ve `elicitation/create` korumaları, bildirimsel `~/.toollens/toollens-policy.yaml`, `pin_tofu` telemetrisi, doğru `wrappable_servers_count` hesabı, temiz `Tüm Yerel MCP'ler Korunuyor` rozeti ve yenilenen `GuardTelemetryChart` (KPI şeridi, Y ekseni, alan + yığın çubuklar, sunucu bazlı etkinlik şeridi).
- **Yüksek Hızlı AI Motoru, Skills Dışa Aktarım ve 10 Sağlayıcılı Copilot:** `Hızlı` / `Derin` modları, `Düşük` / `Orta` / `Yüksek` efor ayarları, `24000` karakterlik CLI istem sınırı, 5'li toplu inceleme ile kırpılma önbellek temizliği, `JSON`/`CSV`/`MD`/`HTML` Skills dışa aktarımı (`SkillsExportBar`), **Groq** ve canlı `POST /api/ai/models` keşfi içeren 5×2 sağlayıcı gridi ve sıkı `sandbox="allow-scripts"` iframe'lerde (`connect-src 'none'`) canlı HTML widget'ları.

---

## CLI ve Masaüstü Arayüzü

| Codex Tarzı Etkileşimli CLI (`toollens` / `toollens tui`) | CLI Tarama ve Bulgular Tablosu (`toollens scan`) |
| :---: | :---: |
| <img src="docs/assets/cli-tui-codex.png" alt="ToolLens nokta matrisli etkileşimli CLI TUI" width="460" /> | <img src="docs/assets/cli-scan-output.png" alt="ToolLens CLI başlık ve tarama bulguları çıktısı" width="460" /> |

| Masaüstü Genel Bakış (AMOLED Koyu) | Uygulama İçi Terminal Sayfası (`/terminal`) |
| :---: | :---: |
| <img src="docs/assets/app-overview-amoled.png" alt="ToolLens v3.4.0 AMOLED koyu tema genel bakış" width="460" /> | <img src="docs/assets/app-terminal-amoled.png" alt="ToolLens v3.4.0 nokta matrisli uygulama içi terminal sayfası" width="460" /> |

---

## Mimari

ToolLens; statik analiz, bağımsız YARA kuralları, AI anlamsal skill incelemesi, tedarik zinciri CVE kontrolü, zip-slip güvenli paket incelemesi, canlı yoklama, izole Docker honeypot ve satır içi JSON-RPC MITM proxy'sini tek kanonik normalizasyon ve Noisy-OR skorlama boru hattında birleştirir:

```mermaid
flowchart LR
    subgraph Clients["AI İstemcileri (7 Yerel + Uzak HTTP/SSE)"]
        C["Antigravity · Claude · Codex\nCursor · VS Code · Windsurf"]
    end

    subgraph Runtime["Çalışma Zamanı MITM Proxy (stdio & Streamable HTTP/SSE)"]
        P["Çerçeveleme, Politika YAML ve Korumalar\nTOFU SHA-256 Sabitleme (-32099)\nEnjeksiyon / DLP / PII Maskeleme (-32098)\nsampling ve elicitation Korumaları\nCanlı Lethal Trifecta & HITL Kuyruğu"]
    end

    subgraph Servers["Üst MCP Sunucuları"]
        S["Yerel stdio / Uzak HTTP+SSE\nMCP Araçları, Kaynaklar ve İstemler"]
    end

    subgraph Analysis["Statik, Dinamik ve Sandbox Analizi"]
        A1["Tree-sitter AST (Py / TS / JS / Go)\n+ YAML (--rules) & YARA (--yara)"]
        A2["OSV.dev CVE SCA + .zip Paketleri\n+ SkillSpector ve AI Skill İnceleyici"]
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
| **MCP01:2025** | Token Yönetimi ve Gizli Veri İfşası | Bağlam duyarlı `MCP01-BULK-ENV-EXFIL`, `~/.ssh`, `~/.aws`, `.env` okumaları, `MCP01-ELICITATION-PHISHING` | DLP gizli veri taraması, isteğe bağlı PII/token maskeleme ve `elicitation/create` engelleme (`-32098`) |
| **MCP02:2025** | Kapsam Genişlemesiyle Yetki Yükseltme | Yol geçişi (`path traversal`), `MCP-LP-OVERPRIVILEGE`, Lethal Trifecta grafiği | Bildirimsel `toollens-policy.yaml` (`MCP02-POLICY-DENY`) ve `enforce`/`strict`/`hitl` kuyruğu |
| **MCP03:2025** | Araç Zehirlenmesi ve Bağlam Manipülasyonu | Gizli talimatlar, ANSI/sıfır genişlikli/BiDi/Unicode Tag normalizasyonu, `MCP-TP-MISMATCH` | Gerçek zamanlı `tools/list` ve `tools/call` yük incelemesi (`-32098`) |
| **MCP04:2025** | Yazılım Tedarik Zinciri ve Bütünlük | Sabitlenmemiş `npx`/`uvx` çalıştırıcıları, `curl\|sh` hook'ları, OSV.dev CVE taraması | Süreçler arası kilitli SHA-256 TOFU sabitleme (`-32099`) ve `pin_tofu` telemetrisi |
| **MCP05:2025** | Komut Enjeksiyonu ve Kod Çalıştırma | `subprocess`, `child_process`, `exec.Command`, kodlanmış PowerShell için Tree-sitter AST | İzole kök yetkisiz Docker honeypot (`--cap-drop=ALL`, `--network=none`) |
| **MCP06:2025** | Bağlamsal Yüklerle İstem Enjeksiyonu | Açıklama, `SKILL.md`, `.cursorrules`, `CLAUDE.md` içinde kural geçersiz kılma imzaları | `result`, `error`, `sampling/createMessage` (`MCP06-SAMPLING-ABUSE`) ve sözlük anahtarları (`-32098`) |
| **MCP07:2025** | Yetersiz Doğrulama / SSRF ve Aktarım | Dinamik URL çağrıları (`fetch`, `requests`, `urllib`), `MCP07-OAUTH-WILDCARD-REDIRECT`, `MCP07-OAUTH-TOKEN-PASSTHROUGH` | RFC1918/metadata/IPv6-mapped hedefleri engelleyen adım adım SSRF kalkanı |
| **MCP08:2025** | Denetlenebilirlik ve Telemetri Eksikliği | Hook ve betiklerde denetim kapatma / geçmiş silme kalıplarını tespit eder | WAL SQLite olay kaydı, canlı SSE telemetrisi, `NotificationHub` ve Windows toast + ses |
| **MCP09:2025** | Gölge MCP ve Araç Adı Çakışmaları | İstemci başına çapraz sunucu gölgeleme ve dinamik araç kaydı denetimi | `tools/call` araç kaçakçılığı ve yinelenen ID yanıt taklidini reddeder |
| **MCP10:2025** | Bağlam Enjeksiyonu ve Lethal Trifecta | Çapraz sunucu veri akış grafiği (Güvenilmeyen Girdi + Gizli Erişim + Dış Çıkış) | `MCP10-LIVE-TRIFECTA` çalışma zamanı zincir engelleme ve karantina |
| **SkillSpector Paketi** | Ajan Skill ve Tarayıcı Saldırıları | `SKILL-MEMORY-POISONING`, `SKILL-SYSTEM-PROMPT-LEAK`, `SKILL-TRIGGER-HIJACK`, `SKILL-SCANNER-JAILBREAK`, YARA ve `.zip` | Nonce korumalı LLM Meta-Adjudicator, AI Anlamsal Skill İnceleyici ve Web UI `.zip` tarayıcısı |

Tam kural izlenebilirliği [docs/owasp-mcp-matrix.md](docs/owasp-mcp-matrix.md) dosyasında yer alır.

---

## 54 Depo / 207 Vakalık Gerçek MCP Benchmark'ı ve Skill Kümesi

`2026-12-23` tarihinde **sıfır marka beyaz listesi**, **sıfır aşırı uyum (overfitting)**, kesin %95 Clopper–Pearson güven aralıkları ve `0` `INSUFFICIENT_EVIDENCE` sonucuyla **54 gerçek açık kaynak GitHub deposu** (**207 gerçek MCP vakası**: `50` zafiyetli, `157` temiz; `Py: 112, TS: 73, Go: 13, JS: 9`) ile **40 vakalık etiketli Ajan Skill kümesi** üzerinde deterministik olarak ölçülmüştür:

| Küme | Vaka ($N$) | TP / FP / TN / FN | Kesinlik (%95 GA) | Duyarlılık (%95 GA) | F1 Skoru | Doğruluk (%95 GA) | FPR (%95 GA) |
|---|---:|---|---:|---:|---:|---:|---:|
| **Genişletilmiş Gerçek MCP (54 Depo, v3.4.0)** | 207 | `40 / 14 / 143 / 10` | **%74.1** `[%60.3, %85.0]` | **%80.0** `[%66.3, %90.0]` | **%76.9** | **%88.4** `[%83.2, %92.4]` | **%8.9** `[%5.0, %14.5]` |
| **Etiketli Ajan Skills (Kontrollü)** | 40 | `20 / 0 / 20 / 0` | **%100.0** `[%83.2, %100.0]` | **%100.0** `[%83.2, %100.0]` | **%100.0** | **%100.0** `[%91.2, %100.0]` | **%0.0** `[%0.0, %16.8]` |

**Aynı 207 vakalık kümede sürümler arası ilerleme:**
- Başlangıç (`5082ea3`): `TP=36, FP=75, TN=82, FN=14` — Kesinlik `%32.4`, Duyarlılık `%72.0`, F1 `%44.7`, FPR `%47.8`, Doğruluk `%57.0`.
- `v3.3.4`: `TP=38, FP=44, TN=113, FN=12` — Kesinlik `%46.3`, Duyarlılık `%76.0`, F1 `%57.6`, FPR `%28.0`, Doğruluk `%73.0`.
- **`v3.4.0` (kanonik):** `TP=40, FP=14, TN=143, FN=10` — **Kesinlik `%74.1`**, **Duyarlılık `%80.0`**, **F1 `%76.9`**, **FPR `%8.9`**, **Doğruluk `%88.4`** (sıfır SSRF FP, sıfır `MCP03-CROSS-TOOL-SHADOWING` FP, sıfır yaşam döngüsü dışı `MCP04-UNPINNED-RUNNER` FP).

> **Dürüst Akademik Değerlendirme (Kalan 14 Nüanslı FP ve 10 FN):**
> Sıfır marka beyaz listesi ilkesi altında kalan 14 yanlış pozitif, gerçek yüksek yetkili yetenekler veya hijyen tercihleridir: sabitlenmemiş `mcp.json` çalıştırıcıları (`git_mcp`, `obsidian_mcp`, `perplexity_mcp`, `qdrant_mcp`, `blender_mcp`), kimlik bilgisi erişimi (`aws_mcp_single`, `dbhub_mcp`), dinamik kod/kabuk çalıştırma (`blender_mcp`, `devtools_mcp`, `serena_mcp`, `sentry_mcp`, `figma_mcp`, `stripe_agent_toolkit`), kimlik bilgili açık CORS (`idosal_git_mcp`) ve çıplak `process.env` aktarımı (`markdownify_mcp`). Kalan 10 yanlış negatif (`dvmcp/identity/challenge12–13`, 4 uzak/paket tabanlı `appsecco_lab` vakası ve 4 kalan `master_mcp` vakası) ise çalışma zamanı ve çok dilli analiz sınırlarını yansıtır; ToolLens'in statik AST'yi **AI anlamsal triyajı** ve **canlı çalışma zamanı proxy korumalarıyla** birleştirmesinin temel nedeni budur.

- **207 Vakalık Ablasyon Çalışması (`toollens bench --ablation --latex`):** `rules_raw` (`28/56/101/22`, F1 `%41.8`, FPR `%35.7`) → `rules_norm` (`28/56/101/22`, F1 `%41.8`, FPR `%35.7`) → `rules_norm_ast` (`40/10/147/10`, F1 `%80.0`, FPR `%6.4`) → `full_static_sca` (`40/14/143/10`, F1 `%76.9`, FPR `%8.9`).
- **Proxy Gecikme Mikro-Benchmark'ı (`toollens bench --latency --latex`):** 400 süreç içi JSON-RPC çerçevesinde (temiz çağrılar, zehirli çağrılar, TOFU/rug-pull kontrolleri, sampling/elicitation korumaları) ek yük **p50 = 0.1848 ms**, **p95 = 1.038 ms**, **p99 = 1.331 ms** (**2,854.7 FPS**).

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
        uses: MertAlii/ToolLens-Proxy@v3.4.0
        with:
          target: "."
          fail-on: "high"
          sarif-file: "toollens.sarif"

      - name: Upload SARIF to GitHub Code Scanning
        if: always()
        uses: github/codeql-action/upload-sarif@v3
        with:
          sarif_file: toollens.sarif
```

---

## Çalışma Alanı Görünümü

Açık ve Saf AMOLED Siyah temalı, Türkçe/İngilizce destekli, yan yana 10 sağlayıcılı AI kurulumu (Groq ve canlı `/models` çekimiyle), `.zip` skill yükleme, AI anlamsal skill incelemesi, etkileşimli HITL denetimleri ve korumalı Copilot widget'ları sunan çapraz platform masaüstü ve web arayüzü:

| Genel Bakış (Saf AMOLED Siyah) | Genel Bakış (Açık Tema) |
| :---: | :---: |
| ![ToolLens Genel Bakış Koyu](docs/assets/overview-v22-amoled.png) | ![ToolLens Genel Bakış Açık](docs/assets/overview-v21-light.png) |

| Eklentiler & Skills Denetimi | Gerçek Dünya Benchmark |
| :---: | :---: |
| ![ToolLens Eklentiler](docs/assets/skills-v22-amoled.png) | ![ToolLens Benchmark](docs/assets/benchmark-v21-amoled.png) |

---

## CLI Başvuru Tablosu

Genel seçenekler: `--lang tr|en` (işletim sistemi dilini otomatik algılar), `--json`.

| Komut | Amaç | Örnek |
|---|---|---|
| `scan` | Klasör, GitHub deposu, HTTP/SSE URL, stdio komutu veya `.zip` paketi tarar | `toollens scan ./my-mcp --fail-on high --yara rules.yar --format sarif -o out.sarif` |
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
- [Sivas Cumhuriyet Üniversitesi Tez Paketi](docs/thesis-pack.md)
- [Final Bitirme Projesi PDF Raporu (TR)](docs/ToolLens-Bitirme-Projesi-Final-Raporu.pdf)
- [ToolLens v3.4.0 Sürüm Notları](docs/releases/v3.4.0.md)

[MIT Lisansı](LICENSE) ile lisanslanmıştır. **Sivas Cumhuriyet Üniversitesi** bitirme projesi olarak geliştirilmiştir.
