<div align="center">

<img src="site/assets/toollens-logo.png" alt="ToolLens Logo" width="84" />

# ToolLens v3.2.1

**Yerel Öncelikli MCP ve Ajan Eklentisi Güvenlik Tarayıcısı, YARA/AST Analizörü ve Gerçek Zamanlı Koruma Proxy'si**

[English](README.md) · [Türkçe](README.tr.md) · [Mimari](docs/architecture.md) · [OWASP Matrisi](docs/owasp-mcp-matrix.md) · [Benchmark](docs/benchmark-methodology.md) · [Tez Paketi](docs/thesis-pack.md) · [v3.2.1 Sürüm Notları](docs/releases/v3.2.1.md)

[![Lisans: MIT](https://img.shields.io/badge/Lisans-MIT-blue.svg)](LICENSE)
[![Python 3.12+](https://img.shields.io/badge/Python-3.12%2B-3776AB.svg)](pyproject.toml)
[![Sürüm v3.2.1](https://img.shields.io/badge/Sürüm-v3.2.1-111827.svg)](docs/releases/v3.2.1.md)
[![OWASP MCP Top 10:2025](https://img.shields.io/badge/OWASP-MCP%20Top%2010%3A2025-0d44e8.svg)](docs/owasp-mcp-matrix.md)
[![100 Vakalık Benchmark](https://img.shields.io/badge/100%20Vaka-%2592.1%20MCP%20Kesinlik%20%7C%20%25100%20Skill-10b981.svg)](docs/benchmark-methodology.md)

</div>

---

ToolLens, Model Context Protocol (MCP) sunucularını, yapay zeka ajan eklentilerini (skills, `.zip` paketleri, plugins, hooks) ve canlı JSON-RPC trafiğini **%100 yerelde** denetler. Araç zehirlenmesi, rug-pull sözleşme değişimleri, bellek zehirlenmesi, komut enjeksiyonu ve anahtar sızıntılarını modele ulaşmadan durdurur.

> **Akademik Bilgi:** ToolLens, **Sivas Cumhuriyet Üniversitesi** bitirme projesi olarak geliştirilmiştir. Tez özeti, dürüst hata analizi ve hazır LaTeX tabloları için [docs/thesis-pack.md](docs/thesis-pack.md) belgesine bakın.

---

## 30 Saniyede Hızlı Başlangıç

### Çapraz Platform Kurulum Dosyaları (Python Gerektirmez)

GitHub Releases sayfasından en güncel [`ToolLens-Setup-3.2.1-x64.exe`](https://github.com/MertAlii/ToolLens-Proxy/releases/latest) (Windows), `.dmg` (macOS) veya `.AppImage` (Linux) dosyasını indirin ve `SHA256SUMS.txt` ile doğrulayın. Masaüstü paketi; bağımsız uygulamayı (Açık ve Saf AMOLED Siyah temalar), yerel FastAPI arka ucunu ve `PATH` üzerinde `toollens` CLI aracını birlikte kurar.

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

# Çapraz platform yerel Web arayüzünü başlatın
toollens ui
```

---

## Öne Çıkan Özellikler (v3.2.1)

- **Dürüst Canlı Koruma ve Protokol Savunmaları:** Mutlak yol çözümleme ve otomatik wrapper onarımı yapan gerçek zamanlı `stdio` ve Streamable HTTP/SSE MITM proxy, self-MCP koruması (`is_toollens_mcp_self`), `sampling/createMessage` (`MCP06-SAMPLING-ABUSE`) ve `elicitation/create` (`MCP01-ELICITATION-PHISHING`) korumaları, bildirimsel `~/.toollens/toollens-policy.yaml`, `pin_tofu` + eşleşen `tools/list` `allow` telemetrisi ve **Gerçek Trafik** ile **Simülasyon Testlerini** ayrı gösteren etkileşimli `60 sn / 24 sa` grafik.
- **AI Anlamsal Skill İnceleyici ve Bağlam Duyarlı AST:** Kalıcı dosya bazlı önbellek ve canlı SSE ilerleme (`POST /api/skills/discover/stream`) ile `Tam AI | Şüpheliler | Statik` modları, sade TR/EN açıklamalar, yinelenen bulgu gruplama ve zararsız alt süreç `env` aktarımını ayırt eden bağlam duyarlı `MCP01-BULK-ENV-EXFIL` filtresi.
- **10 Sağlayıcılı Copilot, Groq ve Canlı Model Listeleme:** İlk kurulum ve Ayarlar'da yan yana 5×2 kart gridi — Antigravity CLI, Claude Code, Codex CLI, Gemini CLI, Ollama, OpenAI, Anthropic, Gemini API, **Groq** ve Custom OpenAI uyumlu uç noktalar. Satır içi API anahtarı, canlı `POST /api/ai/models` keşfi, güncel 2026 varsayılan modeller, 16 araç (gizli dosya engelli `inspect_file_snippet`, `get_guard_status`, `get_proxy_events`, `list_pins`, `get_benchmark_summary`, `wrap_all_clients`, `set_guard_policy` dahil) ve korumalı `toollens-widget` kartları.
- **Birleşik Bildirimler ve Sesli Uyarı:** Kalıcı `NotificationHub` + canlı SSE akışı, kayıtlı Windows 11 AppUserModelID (`dev.toollens.desktop`) masaüstü bildirimleri (`<audio>` XML ile), **Ayarlar → Koruma & Proxy → Bildirim Sesi** anahtarı + Test düğmeli Web Audio chime ve tam çift dilli Tauri tepsi SSE izleyicisi.
- **MCP Sunucusu Olarak ToolLens (`toollens mcp`):** 4 salt okunur aracı (`scan_skill`, `scan_mcp`, `check_local_mcps`, `get_guard_status`) CLI veya **`/guard` → AI MCP** sekmesinden 7 AI istemcisine tek tıkla kurup kaldırır.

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

## 100 Vakalık Ampirik Benchmark (80 MCP + 20 Skill), Ablasyon ve Proxy Gecikmesi

**Aşırı uyum (overfitting) yapılmadan** ve kesin %95 Clopper–Pearson güven aralıklarıyla değerlendirilmiştir: çekirdek 4 depoluk MCP kümesi (**64 vaka**), `invariantlabs-ai/mcp-injection-experiments`, `appsecco/vulnerable-mcp-servers-lab`, `Repello-AI/mcp-exploit-demo`, `upstash/context7` ve `microsoft/playwright-mcp` depolarının eklendiği **9 depoluk genişletilmiş dürüst MCP kümesi (80 vaka)** ve **20 etiketli Ajan Skill vakası** (`0` atlanan):

| Küme | Vaka ($N$) | TP / FP / TN / FN | Kesinlik (%95 GA) | Duyarlılık (%95 GA) | F1 Skoru | FPR (%95 GA) |
|---|---:|---|---:|---:|---:|---:|
| **Çekirdek Gerçek MCP (4 Depo)** | 64 | `27 / 0 / 35 / 2` | **%100.0** `[%87.2, %100.0]` | **%93.1** `[%77.2, %99.2]` | **%96.4** | **%0.0** `[%0.0, %10.0]` |
| **Genişletilmiş Gerçek MCP (9 Depo)** | 80 | `35 / 3 / 35 / 7` | **%92.1** `[%78.6, %98.3]` | **%83.3** `[%68.6, %93.0]` | **%87.5** | **%7.9** `[%1.7, %21.4]` |
| **Etiketli Ajan Skills** | 20 | `10 / 0 / 10 / 0` | **%100.0** `[%69.2, %100.0]` | **%100.0** `[%69.2, %100.0]` | **%100.0** | **%0.0** `[%0.0, %30.8]` |

- **4 Aşamalı Katman Ablasyonu (`toollens bench --ablation --latex`):** Ham regex imzalarından kanonik normalizasyona, çok dilli Tree-sitter AST + metadata ve tam statik + SCA katmanına geçiş F1 skorunu **%74.0 → %87.5 (+13.5 puan)** yükseltir.
- **Proxy Gecikme Mikro-Benchmark'ı (`toollens bench --latency --latex`):** 400 süreç içi JSON-RPC çerçevesinde (temiz çağrılar, zehirli çağrılar, TOFU/rug-pull kontrolleri, sampling/elicitation korumaları) ek yük **p50 = 0.16 ms**, **p95 = 0.84 ms**, **p99 = 0.95 ms** (**~3.953 FPS**).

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
        uses: MertAlii/ToolLens-Proxy@v3.2.1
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
| `ai` / `chat` | Politika kontrollü araç onaylarıyla yerel TR/EN güvenlik asistanı | `toollens chat --policy balanced` |
| `serve` / `ui` | Yerel FastAPI arka ucunu (`127.0.0.1`) ve Web arayüzünü başlatır | `toollens ui` |
| `doctor` | Python, SQLite WAL, kurallar, pinler ve yerel MCP istemcilerini kontrol eder | `toollens doctor --json` |

---

## Belgeler ve Lisans

- [Mimari ve 4 Katmanlı Savunma Modeli](docs/architecture.md)
- [OWASP MCP01–MCP10 İzlenebilirlik Matrisi](docs/owasp-mcp-matrix.md)
- [Benchmark Metodolojisi ve Clopper–Pearson Güven Aralıkları](docs/benchmark-methodology.md)
- [Sivas Cumhuriyet Üniversitesi Tez Paketi](docs/thesis-pack.md)
- [ToolLens v3.2.1 Sürüm Notları](docs/releases/v3.2.1.md)

[MIT Lisansı](LICENSE) ile lisanslanmıştır. **Sivas Cumhuriyet Üniversitesi** bitirme projesi olarak geliştirilmiştir.
