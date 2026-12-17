<div align="center">

<img src="site/assets/toollens-logo.png" alt="ToolLens Logo" width="84" />

# ToolLens v1.0

**Yerel Öncelikli MCP Güvenlik Platformu, Çok Dilli AST Analizörü ve Gerçek Zamanlı Çalışma Zamanı Proxy'si**

[English](README.md) · [Türkçe](README.tr.md) · [Mimari](docs/architecture.md) · [OWASP Matrisi](docs/owasp-mcp-matrix.md) · [Benchmark](docs/benchmark-methodology.md) · [Jüri Demosu](docs/jury-defense-demo.md)

[![Lisans: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Python 3.11–3.13](https://img.shields.io/badge/Python-3.11--3.13-3776AB.svg)](pyproject.toml)
[![OWASP MCP01–MCP10](https://img.shields.io/badge/OWASP-MCP01--MCP10-0d44e8.svg)](docs/owasp-mcp-matrix.md)
[![Benchmark Kesinliği](https://img.shields.io/badge/Kesinlik-100.0%25%20(0%25%20FPR)-10b981.svg)](docs/benchmark-methodology.md)

</div>

---

ToolLens; Model Context Protocol (MCP) sunucularını, yapay zeka ajan yeteneklerini (`SKILL.md`, eklentiler, hook'lar) ve çalışma zamanı JSON-RPC trafiğini güvenilmeyen araçlar, gizli komutlar veya gizli anahtar sızıntıları modelinize ulaşmadan önce **%100 yerelde** denetler.

## Görsel Vitrin (Apple Liquid Glass · Paper White ve AMOLED Siyah)

| İlk Kurulum (`splash-glass.png`) | Paper White Bento Ana Ekran (`home-white.png`) |
| :---: | :---: |
| ![ToolLens Apple Glass Karşılama](docs/assets/splash-glass.png) | ![ToolLens Paper White Ana Ekran](docs/assets/home-white.png) |

| AMOLED Siyah Ana Ekran (`home-amoled.png`) | Canlı Koruma `-32099`/`-32098` (`guard-amoled.png`) |
| :---: | :---: |
| ![ToolLens AMOLED Siyah Ana Ekran](docs/assets/home-amoled.png) | ![ToolLens Canlı Çalışma Zamanı Koruması](docs/assets/guard-amoled.png) |

| Gerçek 36 Örnekli Benchmark (`benchmark-white.png`) |
| :---: |
| ![ToolLens Benchmark Sonuçları](docs/assets/benchmark-white.png) |

---

## Temel Mimari (4 Katmanlı Derinlemesine Savunma)

1. **Kanonik Normalizasyon ve OWASP MCP01–MCP10 İmzaları** (`src/toollens/core/`):
   ANSI kaçış dizilerini, sıfır genişlikli karakterleri, BiDi kontrollerini ve Unicode Tag bloğunu (`U+E0000..U+E007F`) temizler; NFKC + Kiril/Yunan homoglyph katlaması uygular ve tüm metin üzerinde `.finditer()` ile kural eşleştirir.
2. **Çok Dilli Tree-sitter AST ve Yüzey Eşitliği** (`src/toollens/analyzers/`):
   **Python, TypeScript, JavaScript ve Go** MCP sunucularını (`@mcp.tool`, `server.tool`, `server.setRequestHandler`, `mcp.NewTool`) ayrıştırır; çıkarılan tüm yüzeyleri `metadata.py` üzerinden geçirerek `Static == Live == Proxy` tutarlılığı sağlar; ajan yeteneklerini (`SKILL.md`, `.cursorrules`, `CLAUDE.md`, `AGENTS.md`) ve istemci bazlı çapraz sunucu Lethal Trifecta / gölgeleme risklerini denetler.
3. **Kara Kutu Yoklama, Korumalı Honeypot ve SSRF Korumalı Araştırma**:
   Canlı `stdio` / `HTTP+SSE` MCP uç noktalarını (`16 MiB` çerçeveleme, sayfalama döngüsü koruması) yoklar, isteğe bağlı köksüz Docker honeypot (`--rm --read-only --cap-drop=ALL --security-opt=no-new-privileges --pids-limit=64 --network=none`) çalıştırır ve dış dokümantasyonu yalnızca `core/ssrf.py` (`safe_fetch`, en fazla 3 doğrulanmış yönlendirme) üzerinden çeker.
4. **Gerçek Zamanlı MITM Çalışma Zamanı Koruması** (`src/toollens/proxy/`):
   7 yerel yapay zeka istemcisini (**Antigravity, Codex, Claude Desktop, Claude Code, Cursor, VS Code, Windsurf**) atomik yedekleme/geri yükleme ile sarar; iş parçacığı güvenli SHA-256 TOFU sabitleme (`~/.toollens/pins.json`), JSON-RPC **`-32099`** rug-pull durdurucu ve **`-32098`** istem enjeksiyonu / DLP karantinası uygular.

Mermaid diyagramları, Noisy-OR puanlama matematiği ve 22 yapısal değişmez için [docs/architecture.md](docs/architecture.md) belgesine bakın.

---

## Hızlı Başlangıç

### Python CLI ve Web Çalışma Alanı (`uv`)

```powershell
git clone https://github.com/MertAlii/ToolLens-Proxy.git
cd ToolLens-Proxy
uv sync --python 3.12 --extra dev
uv run --python 3.12 toollens ui
```

### Docker (Çok Aşamalı Kurulum)

```powershell
docker build -t toollens .
docker run --rm -p 127.0.0.1:8765:8765 toollens
```

### Tauri v2 Masaüstü Uygulaması (`desktop/src-tauri/`)

```powershell
Set-Location desktop\src-tauri
cargo check
```

Tauri v2 masaüstü kabuğu yerel Mica/Acrylic/Liquid Glass pencere saydamlığını uygular, `127.0.0.1` üzerindeki FastAPI sunucusunu geçici `X-ToolLens-Token` IPC kimlik doğrulamasıyla yönetir ve `-32099` / `-32098` SSE olaylarını anında sistem tepsisi bildirimlerine iletir.

---

## Tam CLI Komut Referansı

Genel seçenekler: `--lang tr|en` (varsayılan olarak işletim sistemi dilini algılar), `--json`.

| Komut | Amaç | Örnek |
|---|---|---|
| `scan` | Dizin, GitHub deposu, HTTP/SSE URL veya stdio komutunu tarar | `toollens scan ./my-mcp --sarif -o rapor.sarif` |
| `proxy` | Stdio veya HTTP/SSE MITM koruma proxy'sini (veya `--live-test`) çalıştırır | `toollens proxy --live-test --json` |
| `wrap` | 7 yerel istemci MCP yapılandırması için fark önizler veya atomik sarar | `toollens wrap --client cursor --apply` |
| `unwrap` | Zaman damgalı yedekten tek tıkla istemci yapılandırmasını geri yükler | `toollens unwrap --client cursor --apply` |
| `pins` | SHA-256 TOFU sözleşme pinlerini listeler, siler veya temizler | `toollens pins list` |
| `watch` | Yerel istemci MCP ve skill dosyalarındaki değişiklikleri izler | `toollens watch --once --json` |
| `skills` | Antigravity, Claude, Codex, Cursor ve özel skill/eklenti/hook dosyalarını denetler | `toollens skills --json` |
| `honeypot` | Docker korumalı alan durumunu denetler veya komutu sandbox içinde çalıştırır | `toollens honeypot --json` |
| `bench` | 36 örnekli gerçek MCP benchmark paketini senkronize eder/çalıştırır | `toollens bench --real --latex` |
| `ai` | Canlı `<thought>` izleriyle tek seferlik TR/EN güvenlik soru-cevapı | `toollens ai "MCP03 bulgularını açıkla" --target .` |
| `chat` | Değişiklik yapan araçlar için `[y/N]` onaylı etkileşimli terminal asistanı | `toollens chat --policy balanced` |
| `serve` | Yerel FastAPI sunucusunu ve SPA arayüzünü başlatır | `toollens serve --host 127.0.0.1 --port 8765` |
| `ui` | Yerel sunucuyu başlatır ve Web arayüzünü varsayılan tarayıcıda açar | `toollens ui` |
| `doctor` | Python, SQLite WAL modu, kurallar, pinler ve istemci MCP'lerini kontrol eder | `toollens doctor --json` |

---

## Gerçek Dünya Benchmark Sonuçları (`N = 36` Örnek, `0` Atlanan)

4 değiştirilmemiş harici depo (`official_servers`, `dvmcp`, `vulnerable_mcp`, `bad_mcp` Go sunucuları) üzerinde pozitif eşik `verdict != safe` (`score >= 10.0`) ile değerlendirilmiştir:

| Değerlendirme | Örnek Sayısı | TP / FP / TN / FN | Kesinlik (Precision) | Duyarlılık (Recall) | F1 | Yanlış Pozitif (FPR) |
|---|---:|---|---:|---:|---:|---:|
| ToolLens v4 Taban | 21 + 1 atlanan | `10 / 2 / 5 / 4` | %83.3 | %71.4 | %76.9 | %28.6 |
| **ToolLens v1.0 (Güncel)** | **36 (`0` atlanan)** | **`27 / 0 / 7 / 2`** | **%100.0** `[%87.2, %100.0]` | **%93.1** `[%77.2, %99.2]` | **%96.4** | **%0.0** `[%0.0, %41.0]` |

---

## Belgeler

- [Mimari, Sıralama Diyagramları ve 22 Değişmez](docs/architecture.md)
- [OWASP MCP01–MCP10 İzlenebilirlik Matrisi](docs/owasp-mcp-matrix.md)
- [Benchmark Metodolojisi, Clopper–Pearson Güven Aralıkları ve LaTeX Çıktısı](docs/benchmark-methodology.md)
- [5 Dakikalık Jüri Savunma Canlı Demo Senaryosu](docs/jury-defense-demo.md)

[MIT Lisansı](LICENSE) altında lisanslanmıştır.
