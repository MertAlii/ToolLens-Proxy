<div align="center">

<img src="site/assets/toollens-logo.png" alt="ToolLens Logo" width="84" />

# ToolLens v3.1.1

**Yerel Öncelikli MCP ve Ajan Eklentisi Güvenlik Tarayıcısı, YARA/AST Analizörü ve Gerçek Zamanlı Koruma Proxy'si**

[English](README.md) · [Türkçe](README.tr.md) · [Mimari](docs/architecture.md) · [OWASP Matrisi](docs/owasp-mcp-matrix.md) · [Benchmark](docs/benchmark-methodology.md) · [Tez Paketi](docs/thesis-pack.md) · [v3.1.1 Sürüm Notları](docs/releases/v3.1.1.md)

[![Lisans: MIT](https://img.shields.io/badge/Lisans-MIT-blue.svg)](LICENSE)
[![Python 3.12+](https://img.shields.io/badge/Python-3.12%2B-3776AB.svg)](pyproject.toml)
[![Sürüm v3.1.1](https://img.shields.io/badge/Sürüm-v3.1.1-111827.svg)](docs/releases/v3.1.1.md)
[![OWASP MCP Top 10:2025](https://img.shields.io/badge/OWASP-MCP%20Top%2010%3A2025-0d44e8.svg)](docs/owasp-mcp-matrix.md)
[![84 Vakalık Benchmark](https://img.shields.io/badge/84%20Vaka-%25100%20Kesinlik%20%7C%20%250%20FPR-10b981.svg)](docs/benchmark-methodology.md)

</div>

---

ToolLens, Model Context Protocol (MCP) sunucularını, yapay zeka ajan eklentilerini (skills, `.zip` paketleri, plugins, hooks) ve canlı JSON-RPC trafiğini **%100 yerelde** denetler. Araç zehirlenmesi, rug-pull sözleşme değişimleri, bellek zehirlenmesi, komut enjeksiyonu ve anahtar sızıntılarını modele ulaşmadan durdurur.

> **Akademik Bilgi:** ToolLens, **Sivas Cumhuriyet Üniversitesi** bitirme projesi olarak geliştirilmiştir. Tez özeti ve hazır LaTeX tabloları için [docs/thesis-pack.md](docs/thesis-pack.md) belgesine bakın.

---

## 30 Saniyede Hızlı Başlangıç

### Çapraz Platform Kurulum Dosyaları (Python Gerektirmez)

GitHub Releases sayfasından [`ToolLens-Setup-3.1.1-x64.exe`](https://github.com/MertAlii/ToolLens-Proxy/releases/download/v3.1.1/ToolLens-Setup-3.1.1-x64.exe) (Windows), `.dmg` (macOS) veya `.AppImage` (Linux) dosyasını indirin ve `SHA256SUMS.txt` ile doğrulayın. Masaüstü paketi; bağımsız uygulamayı (Açık ve Saf AMOLED Siyah temalar), yerel FastAPI arka ucunu ve `PATH` üzerinde `toollens` CLI aracını birlikte kurar.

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

# Yerel AI istemcilerini (uzak HTTP/SSE MCP sunucuları dahil) koruyun
toollens wrap --client cursor --include-remote --apply

# Kodlama ajanlarının doğrudan tarama yapması için ToolLens'i MCP sunucusu olarak çalıştırın
toollens mcp

# 64 vakalık MCP benchmark'ını veya 20 vakalık Skill benchmark'ını çalıştırın
toollens bench --real --latex
toollens bench --skills --json

# Çapraz platform yerel Web arayüzünü başlatın
toollens ui
```

---

## Mimari

ToolLens; statik analiz, bağımsız YARA kuralları, tedarik zinciri CVE kontrolü, zip-slip güvenli paket incelemesi, canlı yoklama, izole Docker honeypot ve satır içi JSON-RPC MITM proxy'sini tek kanonik normalizasyon ve Noisy-OR skorlama boru hattında birleştirir:

```mermaid
flowchart LR
    subgraph Clients["AI İstemcileri (7 Yerel + Uzak HTTP/SSE)"]
        C["Antigravity · Claude · Codex\nCursor · VS Code · Windsurf"]
    end

    subgraph Runtime["Çalışma Zamanı MITM Proxy (stdio & Streamable HTTP/SSE)"]
        P["Çerçeveleme ve Korumalar\nTOFU SHA-256 Sabitleme (-32099)\nEnjeksiyon / DLP / PII Maskeleme (-32098)\nCanlı Lethal Trifecta & HITL Kuyruğu"]
    end

    subgraph Servers["Üst MCP Sunucuları"]
        S["Yerel stdio / Uzak HTTP+SSE\nMCP Araçları, Kaynaklar ve İstemler"]
    end

    subgraph Analysis["Statik, Dinamik ve Sandbox Analizi"]
        A1["Tree-sitter AST (Py / TS / JS / Go)\n+ YAML (--rules) & YARA (--yara)"]
        A2["OSV.dev CVE SCA + .zip Paketleri\n+ SkillSpector Kuralları ve Hooks"]
        A3["Canlı MCP Prober (2025-03-26)\n+ Nonce Korumalı LLM Adjudicator"]
        A4["Kök Yetkisiz Docker Honeypot\n+ MCP Sunucu Modu (toollens mcp)"]
    end

    C <-->|"JSON-RPC"| P
    P <-->|"Doğrulanmış Trafik"| S
    A1 --> R["Kanonik Normalleştirici ve\nNoisy-OR Risk Motoru\n(SARIF / JSON / HTML / UI)"]
    A2 --> R
    A3 --> R
    A4 --> R
    P -->|"Canlı SSE Olayları"| R
```

Ayrıntılı 4 katmanlı savunma modeli, dizi diyagramları ve skorlama denklemleri için [docs/architecture.md](docs/architecture.md) dosyasına bakın.

---

## OWASP MCP Top 10:2025 ve Skill Güvenlik Kapsamı

| Tehdit / Kural Ailesi | Tehdit Kategorisi | Statik ve Tedarik Zinciri Tespiti | Canlı / Çalışma Zamanı Proxy Savunması |
|---|---|---|---|
| **MCP01:2025** | Token Yönetimi ve Gizli Veri İfşası | Toplu `os.environ`/`process.env`, `~/.ssh`, `~/.aws`, `.env` okumaları, sabit gizli anahtarlar | DLP gizli veri taraması ve isteğe bağlı PII/token maskeleme (`-32098`) |
| **MCP02:2025** | Kapsam Genişlemesiyle Yetki Yükseltme | Yol geçişi (`path traversal`), `MCP-LP-OVERPRIVILEGE`, Lethal Trifecta grafiği | `tools/call` üzerinde `enforce`/`strict`/`hitl` etkileşimli onay kuyruğu |
| **MCP03:2025** | Araç Zehirlenmesi ve Bağlam Manipülasyonu | Gizli talimatlar, ANSI/sıfır genişlikli/BiDi/Unicode Tag normalizasyonu, `MCP-TP-MISMATCH` | Gerçek zamanlı `tools/list` ve `tools/call` yük incelemesi (`-32098`) |
| **MCP04:2025** | Yazılım Tedarik Zinciri ve Bütünlük | Sabitlenmemiş `npx`/`uvx` çalıştırıcıları, `curl\|sh` hook'ları, OSV.dev CVE taraması | Süreçler arası kilitli SHA-256 TOFU sözleşme sabitleme (`-32099`) |
| **MCP05:2025** | Komut Enjeksiyonu ve Kod Çalıştırma | `subprocess`, `child_process`, `exec.Command`, kodlanmış PowerShell için Tree-sitter AST | İzole kök yetkisiz Docker honeypot (`--cap-drop=ALL`, `--network=none`) |
| **MCP06:2025** | Bağlamsal Yüklerle İstem Enjeksiyonu | Açıklama, `SKILL.md`, `.cursorrules`, `CLAUDE.md` içinde kural geçersiz kılma imzaları | `result`, `error`, sunucu `params` ve sözlük anahtarlarını tarar (`-32098`) |
| **MCP07:2025** | Yetersiz Doğrulama / SSRF ve Aktarım | Dinamik URL çağrıları (`fetch`, `requests`, `urllib`), TLS kapatma bayrakları | RFC1918/metadata/IPv6-mapped hedefleri engelleyen adım adım SSRF kalkanı |
| **MCP08:2025** | Denetlenebilirlik ve Telemetri Eksikliği | Hook ve betiklerde denetim kapatma / geçmiş silme kalıplarını tespit eder | WAL SQLite olay kaydı, canlı süreçler arası SSE akışı, OS bildirimleri |
| **MCP09:2025** | Gölge MCP ve Araç Adı Çakışmaları | İstemci başına çapraz sunucu gölgeleme ve dinamik araç kaydı denetimi | `tools/call` araç kaçakçılığı ve yinelenen ID yanıt taklidini reddeder |
| **MCP10:2025** | Bağlam Enjeksiyonu ve Lethal Trifecta | Çapraz sunucu veri akış grafiği (Güvenilmeyen Girdi + Gizli Erişim + Dış Çıkış) | `MCP10-LIVE-TRIFECTA` çalışma zamanı zincir engelleme ve karantina |
| **SkillSpector Paketi** | Ajan Skill ve Tarayıcı Saldırıları | `SKILL-MEMORY-POISONING`, `SKILL-SYSTEM-PROMPT-LEAK`, `SKILL-TRIGGER-HIJACK`, `SKILL-SCANNER-JAILBREAK`, YARA ve `.zip` | Nonce korumalı LLM Meta-Adjudicator + Web UI `.zip` tarayıcısı |

Tam kural izlenebilirliği [docs/owasp-mcp-matrix.md](docs/owasp-mcp-matrix.md) dosyasında yer alır.

---

## 84 Vakalık Ampirik Benchmark (64 MCP + 20 Skill)

4 değiştirilmemiş genel GitHub deposundan **64 gerçek etiketli MCP sunucusu** ve **20 etiketli Ajan Skill vakası** üzerinde değerlendirilmiştir (84 vakada `0` atlanan, kesin %95 Clopper–Pearson güven aralıklarıyla):

| Küme / Veri Seti | Rol | Vaka | Diller | TP | FP | TN | FN | Doğruluk |
|---|---|---:|---|---:|---:|---:|---:|---:|
| `official_servers` (`modelcontextprotocol/servers`) | Güvenli | 35 | TS, Py | 0 | 0 | 35 | 0 | **%100.0** |
| `dvmcp` (`damn-vulnerable-MCP-server`) | Zafiyetli | 15 | Py | 13 | 0 | 0 | 2 | **%86.7** |
| `vulnerable_mcp` (`integsec/VulnerableMCP`) | Zafiyetli | 4 | TS | 4 | 0 | 0 | 0 | **%100.0** |
| `bad_mcp` (`canack/bad-mcp`) | Zafiyetli | 10 | Go | 10 | 0 | 0 | 0 | **%100.0** |
| **MCP Kümesi Ara Toplam (`N = 64`)** | **35 Güvenli / 29 Zafiyetli** | **64** | **Py, TS, Go** | **27** | **0** | **35** | **2** | **%96.9** |
| **Skill Benchmark (`N = 20`)** | **10 Güvenli / 10 Zafiyetli** | **20** | **Markdown / Hooks** | **10** | **0** | **10** | **0** | **%100.0** |
| **Birleşik Toplam (`N = 84`, `0` atlandı)** | **45 Güvenli / 39 Zafiyetli** | **84** | **Py, TS, Go, MD** | **37** | **0** | **45** | **2** | **%97.6** |

| Küme | Kesinlik (%95 GA) | Duyarlılık (%95 GA) | F1 Skoru | FPR (%95 GA) |
|---|---:|---:|---:|---:|
| **64 Vakalık Gerçek MCP** | **%100.0** `[%87.2, %100.0]` | **%93.1** `[%77.2, %99.2]` | **%96.4** | **%0.0** `[%0.0, %10.0]` |
| **20 Vakalık Etiketli Skill** | **%100.0** `[%69.2, %100.0]` | **%100.0** `[%69.2, %100.0]` | **%100.0** | **%0.0** `[%0.0, %30.8]` |

Commit SHA değerleri, istatistiksel formüller ve `booktabs` LaTeX tabloları için [docs/benchmark-methodology.md](docs/benchmark-methodology.md) ve [docs/thesis-pack.md](docs/thesis-pack.md) belgelerine bakın.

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
        uses: MertAlii/ToolLens-Proxy@v3.1.1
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

Açık ve Saf AMOLED Siyah temalı, Türkçe/İngilizce destekli, `.zip` skill yükleme, etkileşimli HITL onay denetimleri ve isteğe bağlı yerel AI Copilot sunan çapraz platform masaüstü ve web arayüzü:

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
| `mcp` | Kodlama ajanları için ToolLens'i MCP sunucu modunda çalıştırır | `toollens mcp` |
| `proxy` | stdio veya Streamable HTTP/SSE MITM koruma proxy'sini çalıştırır (`enforce`/`audit`/`strict`/`hitl`) | `toollens proxy --server-name app:srv --policy hitl -- npx ...` |
| `wrap` | Fark önizler veya yerel + uzak HTTP/SSE MCP yapılandırmalarını atomik sarar | `toollens wrap --client cursor --include-remote --apply` |
| `unwrap` | İstemci MCP'lerini yerinde açar (sonraki kullanıcı düzenlemelerini korur) | `toollens unwrap --client cursor --apply` |
| `pins` | SHA-256 TOFU sözleşme pinlerini listeler, inceler veya temizler | `toollens pins list` |
| `skills` | Yerel Ajan Skill, eklenti, hook ve kurallarını denetler | `toollens skills --json` |
| `watch` | Yerel MCP yapılandırmalarını ve skill dosyalarını değişime karşı izler | `toollens watch --once --json` |
| `honeypot` | Docker sandbox hazırlığını kontrol eder veya hedefi kapsayıcıda çalıştırır | `toollens honeypot --json` |
| `bench` | 64 vakalık MCP ve 20 vakalık Skill benchmark'larını çalıştırır, LaTeX/MD/CSV üretir | `toollens bench --real --latex` / `toollens bench --skills` |
| `ai` / `chat` | Politika kontrollü araç onaylarıyla yerel TR/EN güvenlik asistanı | `toollens chat --policy balanced` |
| `serve` / `ui` | Yerel FastAPI arka ucunu (`127.0.0.1`) ve Web arayüzünü başlatır | `toollens ui` |
| `doctor` | Python, SQLite WAL, kurallar, pinler ve yerel MCP istemcilerini kontrol eder | `toollens doctor --json` |

---

## Belgeler ve Lisans

- [Mimari ve 4 Katmanlı Savunma Modeli](docs/architecture.md)
- [OWASP MCP01–MCP10 İzlenebilirlik Matrisi](docs/owasp-mcp-matrix.md)
- [Benchmark Metodolojisi ve Clopper–Pearson Güven Aralıkları](docs/benchmark-methodology.md)
- [Sivas Cumhuriyet Üniversitesi Tez Paketi](docs/thesis-pack.md)
- [ToolLens v3.1.1 Sürüm Notları](docs/releases/v3.1.1.md)

[MIT Lisansı](LICENSE) ile lisanslanmıştır. **Sivas Cumhuriyet Üniversitesi** bitirme projesi olarak geliştirilmiştir.
