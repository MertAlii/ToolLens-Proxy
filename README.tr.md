<div align="center">

<img src="site/assets/toollens-logo.png" alt="ToolLens Logosu" width="84" />

# ToolLens v3.0.0

**Yerel Öncelikli MCP Güvenlik Tarayıcısı, Çok Dilli AST Analizörü ve Gerçek Zamanlı Koruma Proxy'si**

[English](README.md) · [Türkçe](README.tr.md) · [Mimari](docs/architecture.md) · [OWASP Matrisi](docs/owasp-mcp-matrix.md) · [Benchmark](docs/benchmark-methodology.md) · [v3.0.0 Sürüm Notları](docs/releases/v3.0.0.md)

[![Lisans: MIT](https://img.shields.io/badge/Lisans-MIT-blue.svg)](LICENSE)
[![Python 3.12+](https://img.shields.io/badge/Python-3.12%2B-3776AB.svg)](pyproject.toml)
[![Sürüm v3.0.0](https://img.shields.io/badge/Sürüm-v3.0.0-111827.svg)](docs/releases/v3.0.0.md)
[![OWASP MCP Top 10:2025](https://img.shields.io/badge/OWASP-MCP%20Top%2010%3A2025-0d44e8.svg)](docs/owasp-mcp-matrix.md)
[![Benchmark Kesinlik](https://img.shields.io/badge/64--Vaka%20Benchmark-%25100%20Kesinlik%20%7C%20%250%20FPR-10b981.svg)](docs/benchmark-methodology.md)

</div>

---

ToolLens; Model Context Protocol (MCP) sunucularını, yapay zeka ajan yeteneklerini (skills), eklentilerini ve canlı JSON-RPC trafiğini **%100 yerelde** denetler — araç zehirlenmesini, rug-pull şema değişimlerini, komut enjeksiyonunu ve gizli anahtar sızıntılarını modelinize ulaşmadan durdurur.

> **Akademik Bilgi:** **Sivas Cumhuriyet Üniversitesi** bitirme projesi olarak geliştirilmiştir.

---

## 30 Saniyede Hızlı Başlangıç

### Windows Kurulum Sihirbazı (Python Gerektirmez)

GitHub Releases sayfasından [`ToolLens-Setup-3.0.0-x64.exe`](https://github.com/MertAlii/ToolLens-Proxy/releases/download/v3.0.0/ToolLens-Setup-3.0.0-x64.exe) kurulum dosyasını indirin ve özet değerini `SHA256SUMS.txt` ile doğrulayın. Kurulum paketi; bağımsız masaüstü uygulamasını (Açık ve Saf AMOLED Siyah temalar), yerel FastAPI arka ucunu ve `PATH` üzerinde küresel `toollens` CLI aracını birlikte yükler.

### Python CLI ve Web Çalışma Alanı (`uv` / `pip`)

```bash
# uv (önerilen) veya pip ile kurun
uv tool install git+https://github.com/MertAlii/ToolLens-Proxy.git
# veya: pip install git+https://github.com/MertAlii/ToolLens-Proxy.git

# Yerel MCP sunucusunu, GitHub deposunu, HTTP/SSE uç noktasını veya stdio komutunu tarayın
toollens scan ./mcp-sunucum

# CI/CD önem düzeyi kapısı uygulayın ve GitHub Code Scanning için SARIF 2.1.0 üretin
toollens scan ./mcp-sunucum --fail-on high --format sarif -o toollens.sarif

# Yerleşik OWASP MCP kurallarının yanında özel YAML kuralları yükleyin
toollens scan ./mcp-sunucum --rules ./ozel-kurallar.yaml

# Yerel Ollama veya yapılandırılmış AI sağlayıcısı ile isteğe bağlı anlamsal ikinci görüş
toollens scan ./mcp-sunucum --llm-judge

# Yerel AI istemcilerini sarın (Antigravity, Claude, Codex, Cursor, VS Code, Windsurf)
toollens wrap --client cursor --apply

# MITM koruma proxy'sini doğrudan çalıştırın (veya yerleşik canlı saldırı testini başlatın)
toollens proxy --live-test --json

# Yerel Ajan Yeteneklerini (Skills), eklentileri, hook'ları ve kural dosyalarını denetleyin
toollens skills --json

# Çapraz platform yerel Web arayüzünü başlatın
toollens ui
```

---

## Mimari

ToolLens; statik analiz, tedarik zinciri kontrolleri, etkin yoklama, yalıtılmış Docker honeypot ve satır içi JSON-RPC MITM proxy katmanlarını tek bir kanonik normalizasyon ve Noisy-OR risk puanlama hattında birleştirir:

```mermaid
flowchart LR
    subgraph Clients["AI İstemcileri (7 Desteklenen)"]
        C["Antigravity · Claude · Codex\nCursor · VS Code · Windsurf"]
    end

    subgraph Runtime["Çalışma Zamanı MITM Proxy (stdio & Streamable HTTP/SSE)"]
        P["Çerçeveleme ve Koruma Kuralları\nTOFU SHA-256 Sabitleme (-32099)\nEnjeksiyon / DLP / PII Maskeleme (-32098)"]
    end

    subgraph Servers["Yukarı Akış MCP Sunucuları"]
        S["Yerel stdio / Uzak HTTP+SSE\nMCP Araçları, Kaynaklar ve İstemler"]
    end

    subgraph Analysis["Statik, Dinamik ve Sandbox Analizi"]
        A1["Tree-sitter AST (Py / TS / JS / Go)\n+ Özel YAML Kuralları"]
        A2["OSV.dev CVE SCA\n+ Skills, Eklentiler ve Hook'lar"]
        A3["Canlı MCP Prober (2025-03-26)\n+ İsteğe Bağlı LLM Anlamsal Yargıç"]
        A4["Kök Yetkisiz Docker Honeypot\n(--read-only --network=none)"]
    end

    C <-->|"JSON-RPC"| P
    P <-->|"Doğrulanmış Trafik"| S
    A1 --> R["Kanonik Normalleştirici ve\nNoisy-OR Risk Motoru\n(SARIF / JSON / HTML / UI)"]
    A2 --> R
    A3 --> R
    A4 --> R
    P -->|"Canlı SSE Olayları"| R
```

Tam 4 katmanlı savunma modeli, çalışma zamanı sıra diyagramları ve puanlama denklemleri için [docs/architecture.md](docs/architecture.md) dosyasına bakın.

---

## OWASP MCP Top 10:2025 Kapsamı

| OWASP Kodu | Tehdit Kategorisi | Statik ve Tedarik Zinciri Tespiti | Canlı / Çalışma Zamanı Proxy Savunması |
|---|---|---|---|
| **MCP01:2025** | Belirteç Hataları ve Gizli Anahtar İfşası | Toplu `os.environ` / `process.env`, `~/.ssh`, `~/.aws`, `.env` okumaları, gömülü parolalar | DLP gizli veri taraması ve isteğe bağlı PII/anahtar maskeleme (`-32098`) |
| **MCP02:2025** | Kapsam Kaymasıyla Yetki Yükseltme | Yol geçişi (path traversal) noktaları, `chmod`/`sudo`, aşırı geniş araç izinleri, Lethal Trifecta grafiği | `tools/call` üzerinde `enforce`/`strict` politika geçidi |
| **MCP03:2025** | Araç Zehirlenmesi ve Bağlam Manipülasyonu | Belge dizilerinde ve şemalarda gizli talimatlar, ANSI/sıfır genişlikli/BiDi/Unicode Tag kanonikleştirme | Gerçek zamanlı `tools/list` ve `tools/call` yük denetimi (`-32098`) |
| **MCP04:2025** | Yazılım Tedarik Zinciri ve Bütünlük | Sürümü sabitlenmemiş `npx`/`uvx` çalıştırıcıları, `curl\|sh` hook'ları, OSV.dev CVE bağımlılık kontrolleri | Süreçler arası kilitli SHA-256 TOFU sözleşme sabitlemesi (`-32099`) |
| **MCP05:2025** | Komut Enjeksiyonu ve Çalıştırma | `subprocess`, `child_process`, `exec.Command`, `eval`, kodlanmış PowerShell için Tree-sitter AST izleme | Yalıtılmış kök yetkisiz Docker honeypot (`--cap-drop=ALL`, `--network=none`) |
| **MCP06:2025** | Bağlamsal Yüklerle İstem Enjeksiyonu | Araç açıklamaları, `SKILL.md`, `.cursorrules`, `CLAUDE.md` içindeki talimat ezme imzaları | `result`, `error`, sunucu `params` alanlarını ve JSON anahtarlarını tarar (`-32098`) |
| **MCP07:2025** | Yetersiz Kimlik Doğrulama / SSRF ve Taşıma | Dinamik URL noktaları (`fetch`, `requests`, `urllib`), TLS devre dışı bırakma bayrakları | RFC1918/metadata/IPv6-mapped adresleri adım adım engelleyen pin doğrulamalı SSRF kalkanı |
| **MCP08:2025** | Denetim İzi ve Telemetri Eksikliği | Hook ve betiklerde denetim devre dışı bırakma / geçmiş silme kalıplarını yakalar | WAL SQLite olay günlüğü, süreçler arası canlı SSE akışı ve işletim sistemi bildirimleri |
| **MCP09:2025** | Gölge MCP ve Araç Adı Çakışmaları | İstemci başına çapraz sunucu gölgeleme ve dinamik araç kaydı kontrolleri | `tools/call` araç kaçakçılığını ve çift ID yanıt sahteciliğini reddeder |
| **MCP10:2025** | Bağlam Enjeksiyonu ve Aşırı Paylaşım | Sunucular arası veri akışı grafiği (Güvenilmez Girdi + Gizli Veri Erişimi + Dışa Aktarım) | Hassas veri sızıntılarını LLM'e ulaşmadan engeller veya maskeler |

Tam kural izlenebilirliği [docs/owasp-mcp-matrix.md](docs/owasp-mcp-matrix.md) belgesinde yer almaktadır.

---

## Açık Kaynak Ekosistemi Karşılaştırması

| Yetenek | **ToolLens v3.0** | Snyk `agent-scan` | Cisco `mcp-scanner` + `skill-scanner` | Highflame `ramparts` | Lasso `mcp-gateway` | EQTY `mcp-guardian` | Docker `mcp-gateway` | `agentgateway` |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **Çok Dilli Statik AST (Py/TS/JS/Go)** | Evet | Kısmi | Evet | Kısmi | Hayır | Hayır | Hayır | Hayır |
| **Canlı MCP Uç Noktası Yoklayıcı (stdio/HTTP)** | Evet | Evet | Evet | Evet | Hayır | Hayır | Evet | Evet |
| **Çalışma Zamanı MITM Proxy (TOFU Rug-Pull)** | Evet (`-32099`) | Hayır | Hayır | Hayır | Kısmi | Evet | Kısmi | Kısmi |
| **Çalışma Zamanı İstem Enjeksiyonu / DLP / Maskeleme** | Evet (`-32098`) | Hayır | Hayır | Hayır | Evet | Kısmi | Hayır | Kısmi |
| **Ajan Skills, Eklentiler ve Hook Denetimi** | Evet | Evet | Evet | Hayır | Hayır | Hayır | Hayır | Hayır |
| **OSV.dev Bağımlılık CVE Kontrolleri** | Evet | Hayır | Hayır | Hayır | Hayır | Hayır | Kısmi | Hayır |
| **Özel YAML Kuralları (`--rules`)** | Evet | Hayır | Evet | Evet | Evet | Hayır | Hayır | Hayır |
| **Kök Yetkisiz Docker Honeypot Sandbox** | Evet | Hayır | Hayır | Hayır | Hayır | Hayır | Kapsayıcılı | Hayır |
| **İsteğe Bağlı Çevrimdışı LLM Yargıç** | Evet | Hayır | Evet | Hayır | Hayır | Hayır | Hayır | Hayır |
| **Masaüstü Uygulaması + Yerel Web Çalışma Alanı** | Evet | CLI | CLI | CLI | Proxy | Masaüstü | CLI/Docker | Proxy |
| **Yayımlanmış Gerçek Veri Benchmark'ı** | 64 vaka (GA) | — | — | — | — | — | — | — |

---

## 64 Vakalık Ampirik Gerçek Veri Benchmark'ı

Değiştirilmemiş 4 herkese açık GitHub deposundan **64 gerçek etiketli MCP sunucusu** üzerinde ölçülmüştür (`0` atlanan, pozitif eşik `verdict != safe`, `score >= 10.0`, tam %95 Clopper–Pearson güven aralıkları):

| Veri Seti | Rol | Vaka | Diller | TP | FP | TN | FN | Doğruluk |
|---|---|---:|---|---:|---:|---:|---:|---:|
| `official_servers` (`modelcontextprotocol/servers`) | Güvenli | 35 | TS, Py | 0 | 0 | 35 | 0 | **%100.0** |
| `dvmcp` (`damn-vulnerable-MCP-server`) | Zafiyetli | 15 | Py | 13 | 0 | 0 | 2 | **%86.7** |
| `vulnerable_mcp` (`integsec/VulnerableMCP`) | Zafiyetli | 4 | TS | 4 | 0 | 0 | 0 | **%100.0** |
| `bad_mcp` (`canack/bad-mcp`) | Zafiyetli | 10 | Go | 10 | 0 | 0 | 0 | **%100.0** |
| **Toplam (`N = 64`, `0` atlandı)** | **35 Güvenli / 29 Zafiyetli** | **64** | **Py, TS, Go** | **27** | **0** | **35** | **2** | **%96.9** |

| Metrik | Değer | %95 Clopper–Pearson GA |
|---|---:|---|
| **Kesinlik (Precision)** | **%100.0** | `[%87.2, %100.0]` |
| **Duyarlılık (Recall)** | **%93.1** | `[%77.2, %99.2]` |
| **F1 Skoru** | **%96.4** | — |
| **Yanlış Pozitif Oranı (FPR)** | **%0.0** | `[%0.0, %10.0]` |

Yerelde tekrarlayın ve tez için hazır LaTeX, Markdown veya CSV çıktısı alın:

```bash
toollens bench --sync
toollens bench --real --latex
```

Commit SHA özetleri, istatistiksel formüller ve `booktabs` LaTeX tabloları için [docs/benchmark-methodology.md](docs/benchmark-methodology.md) dosyasına bakın.

---

## GitHub Actions CI/CD Kapısı ve SARIF Yükleme

Yüksek/kritik bulgularda pull request'leri durdurmak ve SARIF 2.1.0 uyarılarını doğrudan GitHub Security sekmesine göndermek için yerleşik [`action.yml`](action.yml) eylemini herhangi bir depoya ekleyin:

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
        uses: MertAlii/ToolLens-Proxy@v3.0.0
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

Açık ve Saf AMOLED Siyah temalı, Türkçe/İngilizce destekli, proje kapsamlı tarama geçmişine ve isteğe bağlı yerel AI Copilot asistanına sahip çapraz platform masaüstü ve web arayüzü:

| Genel Bakış (Saf AMOLED Siyah) | Genel Bakış (Açık Tema) |
| :---: | :---: |
| ![ToolLens Genel Bakış Koyu](docs/assets/overview-v22-amoled.png) | ![ToolLens Genel Bakış Açık](docs/assets/overview-v21-light.png) |

| Eklentiler & Skills Denetimi | 64 Vakalık Gerçek Benchmark |
| :---: | :---: |
| ![ToolLens Eklentiler ve Skills](docs/assets/skills-v22-amoled.png) | ![ToolLens Benchmark](docs/assets/benchmark-v21-amoled.png) |

---

## CLI Başvuru Kılavuzu

Genel bayraklar: `--lang tr|en` (işletim sistemi dilini otomatik algılar), `--json`.

| Komut | Amaç | Örnek |
|---|---|---|
| `scan` | Klasör, GitHub deposu, HTTP/SSE URL veya stdio komutunu tara | `toollens scan ./my-mcp --fail-on high --format sarif -o out.sarif` |
| `proxy` | stdio veya Streamable HTTP/SSE MITM koruma proxy'sini çalıştır | `toollens proxy --server-name app:srv --policy auto -- npx ...` |
| `wrap` | Fark önizlemesi al veya yerel AI istemci ve eklenti MCP'lerini atomik sar | `toollens wrap --client cursor --apply` |
| `unwrap` | İstemci MCP'lerini yerinde geri aç (sonraki düzenlemeleri korur) | `toollens unwrap --client cursor --apply` |
| `pins` | SHA-256 TOFU sözleşme pinlerini listele, incele, kaldır veya temizle | `toollens pins list` |
| `skills` | Yerel Ajan Yeteneklerini (Skills), eklentileri, hook'ları ve kuralları denetle | `toollens skills --json` |
| `watch` | Yerel MCP ayarlarını ve skill dosyalarını değişikliklere karşı izle | `toollens watch --once --json` |
| `honeypot` | Docker sandbox hazırlığını denetle veya hedefi kapsayıcıda çalıştır | `toollens honeypot --json` |
| `bench` | 64 vakalık gerçek benchmark'ı eşitle/çalıştır ve LaTeX/MD/CSV dışa aktar | `toollens bench --real --latex` |
| `ai` / `chat` | Politika kontrollü araç onaylarıyla yerel TR/EN güvenlik soru-cevabı | `toollens chat --policy balanced` |
| `serve` / `ui` | Yerel FastAPI arka ucunu (`127.0.0.1`) ve Web arayüzünü başlat | `toollens ui` |
| `doctor` | Python, SQLite WAL, kurallar, pinler ve yerel MCP istemcilerini denetle | `toollens doctor --json` |

---

## Belgeler ve Lisans

- [Mimari ve 4 Katmanlı Savunma Modeli](docs/architecture.md)
- [OWASP MCP01–MCP10 İzlenebilirlik Matrisi](docs/owasp-mcp-matrix.md)
- [Benchmark Metodolojisi ve Clopper–Pearson Güven Aralıkları](docs/benchmark-methodology.md)
- [ToolLens v3.0.0 Sürüm Notları](docs/releases/v3.0.0.md)

[MIT Lisansı](LICENSE) ile lisanslanmıştır. **Sivas Cumhuriyet Üniversitesi** bitirme projesi olarak geliştirilmiştir.
