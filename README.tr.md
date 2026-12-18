<div align="center">

<img src="site/assets/toollens-logo.png" alt="ToolLens Logo" width="84" />

# ToolLens v3.0.0

**Yerel Öncelikli MCP Güvenlik Tarayıcısı, Çok Dilli AST Analizörü ve Gerçek Zamanlı Koruma Proxy'si**

[English](README.md) · [Türkçe](README.tr.md) · [Mimari](docs/architecture.md) · [OWASP Matrisi](docs/owasp-mcp-matrix.md) · [Benchmark](docs/benchmark-methodology.md) · [v3.0.0 Sürüm Notları](docs/releases/v3.0.0.md)

[![Lisans: MIT](https://img.shields.io/badge/Lisans-MIT-blue.svg)](LICENSE)
[![Python 3.12+](https://img.shields.io/badge/Python-3.12%2B-3776AB.svg)](pyproject.toml)
[![Sürüm v3.0.0](https://img.shields.io/badge/Sürüm-v3.0.0-111827.svg)](docs/releases/v3.0.0.md)
[![OWASP MCP Top 10:2025](https://img.shields.io/badge/OWASP-MCP%20Top%2010%3A2025-0d44e8.svg)](docs/owasp-mcp-matrix.md)
[![64 Vakalık Benchmark](https://img.shields.io/badge/64%20Vaka-%25100%20Kesinlik%20%7C%20%250%20FPR-10b981.svg)](docs/benchmark-methodology.md)

</div>

---

ToolLens, Model Context Protocol (MCP) sunucularını, yapay zeka ajan eklentilerini (skills, plugins, hooks) ve canlı JSON-RPC trafiğini **%100 yerelde** denetler. Araç zehirlenmesi, rug-pull sözleşme değişimleri, komut enjeksiyonu ve anahtar sızıntılarını modele ulaşmadan durdurur.

> **Akademik Bilgi:** ToolLens, **Sivas Cumhuriyet Üniversitesi** bitirme projesi olarak geliştirilmiştir.

---

## 30 Saniyede Hızlı Başlangıç

### Windows Kurulum Sihirbazı (Python Gerektirmez)

GitHub Releases sayfasından [`ToolLens-Setup-3.0.0-x64.exe`](https://github.com/MertAlii/ToolLens-Proxy/releases/download/v3.0.0/ToolLens-Setup-3.0.0-x64.exe) dosyasını indirin ve `SHA256SUMS.txt` ile doğrulayın. Kurulum; çapraz platform masaüstü uygulamasını (Açık ve Saf AMOLED Siyah temalar), yerel FastAPI arka ucunu ve `PATH` üzerinde `toollens` CLI aracını birlikte kurar.

### Python CLI ve Yerel Web Arayüzü (`uv` / `pip`)

```bash
# uv (önerilen) veya pip ile kurun
uv tool install git+https://github.com/MertAlii/ToolLens-Proxy.git

# Yerel klasör, GitHub deposu, HTTP/SSE uç noktası veya stdio komutunu tarayın
toollens scan ./mcp-sunucum

# CI/CD güvenlik kapısı ve GitHub Code Scanning için SARIF 2.1.0 çıktısı üretin
toollens scan ./mcp-sunucum --fail-on high --format sarif -o toollens.sarif

# Yerleşik kuralların yanında özel YAML kurallarını yükleyin
toollens scan ./mcp-sunucum --rules ./ozel-kurallar.yaml

# İsteğe bağlı yerel Ollama veya AI sağlayıcısı ile anlamsal ikinci görüş
toollens scan ./mcp-sunucum --llm-judge

# Yerel AI istemcilerini (Antigravity, Claude, Codex, Cursor, VS Code, Windsurf) koruyun
toollens wrap --client cursor --apply

# Yerel eklenti, skill, hook ve kuralları tarayın
toollens skills --json

# Yerel Web arayüzünü başlatın
toollens ui
```

---

## Mimari ve 4 Katmanlı Savunma

1. **Kanonik Normalizasyon ve OWASP MCP Top 10:2025 Kuralları (`src/toollens/core/`):** ANSI kaçış dizileri, sıfır genişlikli karakterler, BiDi kontrolleri ve Unicode Tag bloklarını (`U+E0000..U+E007F`) temizler; NFKC ve homoglyph katlaması uygular; yerleşik kurallara ek olarak `--rules` ile özel YAML kurallarını çalıştırır.
2. **Çok Dilli Tree-sitter AST, OSV.dev CVE ve Eklenti Analizi (`src/toollens/analyzers/`):** Python, TypeScript, JavaScript ve Go MCP sunucularını ayrıştırır; `requirements.txt`, `pyproject.toml`, `package.json`, `go.mod` ve `Cargo.toml` bağımlılıklarını OSV.dev üzerinden kontrol eder; `SKILL.md`, eklenti, hook ve kuralları tarar.
3. **Canlı MCP Prober (`2025-03-26`), Kök Yetkisiz Docker Honeypot ve İsteğe Bağlı LLM Judge:** Canlı `stdio` / `HTTP+SSE` uç noktalarını dener, güvenilmeyen `stdio` hedeflerini `--read-only --cap-drop=ALL --network=none` Docker kapsayıcısında izler ve isteğe bağlı anlamsal ikinci görüş üretir.
4. **Gerçek Zamanlı MITM Koruma Proxy'si (`src/toollens/proxy/`):** 7 yerel AI istemcisini ve eklenti MCP'lerini sarar; süreçler arası kilitli SHA-256 TOFU sabitleme (`-32099` rug-pull engelleme), istem enjeksiyonu / DLP / PII maskeleme (`-32098`) ve Streamable HTTP `GET`/`DELETE` desteği sunar.

Ayrıntılı diyagramlar için [docs/architecture.md](docs/architecture.md) dosyasına bakın.

---

## 64 Vakalık Gerçek Dünya Benchmark Sonuçları

4 değiştirilmemiş harici GitHub deposundan (`official_servers`, `dvmcp`, `vulnerable_mcp`, `bad_mcp`) toplam **64 gerçek MCP sunucusu** (`0` atlandı, pozitif eşik `score >= 10.0`):

| Veri Seti | Rol | Vaka | Diller | TP | FP | TN | FN | Doğruluk |
|---|---|---:|---|---:|---:|---:|---:|---:|
| `official_servers` | Güvenli | 35 | TS, Py | 0 | 0 | 35 | 0 | **%100.0** |
| `dvmcp` | Zafiyetli | 15 | Py | 13 | 0 | 0 | 2 | **%86.7** |
| `vulnerable_mcp` | Zafiyetli | 4 | TS | 4 | 0 | 0 | 0 | **%100.0** |
| `bad_mcp` | Zafiyetli | 10 | Go | 10 | 0 | 0 | 0 | **%100.0** |
| **Toplam (`N = 64`)** | **35 Güvenli / 29 Zafiyetli** | **64** | **Py, TS, Go** | **27** | **0** | **35** | **2** | **%96.9** |

- **Kesinlik (Precision):** `%100.0` (95% Clopper–Pearson CI `[%87.2, %100.0]`)
- **Duyarlılık (Recall):** `%93.1` (95% CI `[%77.2, %99.2]`)
- **F1 Skoru:** `%96.4`
- **Yanlış Pozitif Oranı (FPR):** `%0.0` (95% CI `[%0.0, %10.0]`)

---

## Çalışma Alanı Görünümü

Açık ve Saf AMOLED Siyah temalı, Türkçe/İngilizce destekli masaüstü ve yerel web arayüzü:

| Genel Bakış (Saf AMOLED Siyah) | Genel Bakış (Açık Tema) |
| :---: | :---: |
| ![ToolLens Genel Bakış Koyu](docs/assets/overview-v22-amoled.png) | ![ToolLens Genel Bakış Açık](docs/assets/overview-v21-light.png) |

| Eklentiler & Skills Denetimi | 64 Vakalık Benchmark |
| :---: | :---: |
| ![ToolLens Eklentiler](docs/assets/skills-v22-amoled.png) | ![ToolLens Benchmark](docs/assets/benchmark-v21-amoled.png) |

---

## Belgeler ve Lisans

- [Mimari ve 4 Katmanlı Savunma Modeli](docs/architecture.md)
- [OWASP MCP01–MCP10 İzlenebilirlik Matrisi](docs/owasp-mcp-matrix.md)
- [Benchmark Metodolojisi ve Clopper–Pearson Güven Aralıkları](docs/benchmark-methodology.md)
- [ToolLens v3.0.0 Sürüm Notları](docs/releases/v3.0.0.md)

[MIT Lisansı](LICENSE) ile lisanslanmıştır. **Sivas Cumhuriyet Üniversitesi** bitirme projesi olarak geliştirilmiştir.
