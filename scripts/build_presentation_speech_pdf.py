"""Reproducible generator for ToolLens 5-minute illustrated whiteboard speech PDF.

Produces a clean, printable 7-page A4 Turkish speaker script PDF designed for a
5-minute live defense at the board: covers problem statement, 3-layer architecture,
every application screen, CLI/TUI, empirical benchmarks, website, and a quick
Q&A pocket card for the final page.
"""

from __future__ import annotations

import argparse
import hashlib
import html
import re
import shutil
import sys
import tempfile
from pathlib import Path
from typing import Any

from pypdf import PdfReader

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT / "scripts"))

import build_thesis_pdf as thesis  # noqa: E402

OUT_DOCS_PDF = REPO_ROOT / "docs" / "ToolLens-5dk-Sunum-Konusmasi.pdf"
DEFAULT_SHOTS_DIR = REPO_ROOT / "docs" / "assets" / "thesis-shots"
DEFAULT_BUILD_DIR = Path(tempfile.gettempdir()) / "toollens_speech_pdf"
SPEECH_VERSION = thesis.THESIS_VERSION
CANONICAL_BENCH_VERSION = thesis.CANONICAL_BENCH_VERSION

# Spoken Turkish script blocks (timed for ~145–155 words/min = ~4:45–5:00 calm speech).
SECTIONS: list[dict[str, Any]] = [
    {
        "id": "b1",
        "num": "1",
        "time": "0:00 – 0:35",
        "title": "Giriş ve Problem",
        "cue": "Başlarken sadece başlık ekranında dur, jüriye bak.",
        "speech": [
            "Merhaba hocam, hoş geldiniz. Bugün size ToolLens projesini anlatacağım. Sorun aslında çok tanıdık: yapay zekâ asistanları artık MCP üzerinden bilgisayarımızdaki dosyalara, terminale ve internete doğrudan erişiyor. Ama bir aracın mağazada yazdığı açıklamayla arka planda yaptığı iş her zaman aynı değil. Ara dönem raporunda da belirttiğimiz gibi bu bir bilgi asimetrisi problemi.",
            "Bir de rug-pull riski var: bir araç ilk gün temiz görünüyor, ertesi gün tanımını değiştirip gizli komut enjekte edebiliyor. Vize sürümümüzde sadece tarayıcıda çalışan bir tarama prototipimiz vardı. Finalde ise bunu tamamen yerelde çalışan bir masaüstü uygulaması, CLI aracı ve canlı koruma proxy'sine dönüştürdük.",
        ],
    },
    {
        "id": "b2",
        "num": "2",
        "time": "0:35 – 1:25",
        "title": "Üç Katmanlı Mimari ve Ortak Boru Hattı",
        "cue": "Mimari şemadaki üç katmanı yukarıdan aşağıya parmağınla göster.",
        "speech": [
            "Mimarimiz üç katmandan oluşuyor ve tamamı bilgisayarda, yani 127.0.0.1 üzerinde çalışıyor. En üstte sunum katmanı var: Tauri v2 masaüstü kabuğu, React ve Astryx ile yazılmış beş ekranlık arayüz ve aynı motoru kullanan terminal aracı.",
            "Ortada yerel FastAPI servisi ve SQLite WAL veritabanı bulunuyor. Dışarıdan yetkisiz erişimi engellemek için her API çağrısı rastgele üretilen X-ToolLens-Token başlığını doğruluyor.",
            "Altta ise güvenlik motorları var: Python, TypeScript, JavaScript ve Go için Tree-sitter AST analizi, OWASP MCP Top 10 kuralları, YARA, OSV.dev bağımlılık kontrolü, canlı protokol yoklayıcısı, isteğe bağlı Docker honeypot ve çalışma zamanı MITM proxy. Burada önemli bir tasarım kuralımız var: statik tarama, canlı yoklama ve proxy aynı normalizasyon boru hattını kullanır. Görünmez Unicode, BiDi ve homoglyph karakterleri temizlenir, araç sözleşmesinin SHA-256 özeti çıkarılır.",
        ],
    },
    {
        "id": "b3",
        "num": "3",
        "time": "1:25 – 2:05",
        "title": "Genel Bakış, Projeler ve Salt Okunur Mini-IDE",
        "cue": "Genel bakış ekranını göster, ardından bir proje açıp Mini-IDE sekmesine geç.",
        "speech": [
            "Uygulama Genel Bakış ekranıyla açılıyor. Buradan yerel klasör, GitHub deposu, HTTP ya da stdio MCP sunucusu ve .zip eklenti paketi taranabiliyor. Bilgisayarda kurulu istemcilerin MCP'leri de otomatik bulunuyor.",
            "Vizede risk puanını toplamsal hesaplıyorduk, o yüzden on küçük uyarı tek kritik açıkla aynı skoru üretebiliyordu. Artık olasılıksal Noisy-OR modeli kullanıyoruz; kritik bulgu puanı anında yukarı çekiyor. Yeterli kanıt yoksa sistem tahmin yürütmek yerine yetersiz kanıt uyarısı veriyor.",
            "Bir projeyi açtığımızda salt okunur Mini-IDE karşımıza çıkıyor. Bulgulu dosya ve satır doğrudan vurgulanıyor. Güvenlik için dizin çıkışı, dışarı sarkan sembolik bağlar ve .env, .pem, .key gibi gizli dosyalar engelli. Sonuçlar SARIF, JSON, Markdown ve LaTeX olarak dışa aktarılıyor.",
        ],
    },
    {
        "id": "b4",
        "num": "4",
        "time": "2:05 – 2:55",
        "title": "Canlı Proxy Koruması (En Kritik An)",
        "cue": "Burada 'Canlı Test' düğmesine bas ve -32099 / -32098 engellerini göster.",
        "speech": [
            "Sunumun asıl kalbi Canlı Koruma ekranı. Yedi farklı yapay zekâ istemcisindeki MCP yapılandırmasını yedek alarak tek tıkla ToolLens proxy'sinin arkasına alabiliyoruz. Politika modları da burada: denetle, zorla, sıkı ve insan onayı isteyen HITL modu.",
            "Şimdi Canlı Test'e basıyorum. Bu izole test gerçek bir saldırı zincirini taklit ediyor. Önce araç sözleşmesi değiştiğinde TOFU SHA-256 kilidi -32099 koduyla rug-pull'ı durduruyor. Ardından gizli prompt enjeksiyonu ve DLP yani gizli veri sızıntısı -32098 ile engelleniyor. Proxy ayrıca sampling ve elicitation çağrılarını izliyor, birden fazla sunucunun aynı oturumda veri kaçırmaya çalıştığı Trifecta zincirini yakalıyor.",
            "Hız tarafında 400 JSON-RPC çerçevesinde süreç içi ortanca gecikme 0,1724 milisaniye, yani saniyede yaklaşık 3.381 çerçeve. Arka uç beklenmedik şekilde kapanırsa masaüstü watchdog'u onu aynı port ve token ile iki saniyede bir kontrol edip yeniden başlatıyor.",
        ],
    },
    {
        "id": "b5",
        "num": "5",
        "time": "2:55 – 3:25",
        "title": "Eklentiler, Skills ve Hooks",
        "cue": "Listeden bir öğeyi açıp 'Neden riskli? / Ne yapmalıyım?' kartını göster.",
        "speech": [
            "Risk sadece MCP sunucularında bitmiyor. Ajanların okuduğu SKILL.md dosyaları, hooks.json kancaları ve eklenti betikleri de doğrudan komut çalıştırabiliyor. Bu ekranda bilgisayardaki tüm skill, hook ve eklentiler uygulama bazında listeleniyor.",
            "Hızlı kalmak için değişmeyen dosyaları önbellekten okuyoruz; yalnızca yeni veya değişen dosyalar tekrar taranıyor. Her uyarıda teknik kodu bilmeyen birinin de okuyabileceği 'Neden riskli?' ve 'Ne yapmalıyım?' açıklaması yer alıyor.",
        ],
    },
    {
        "id": "b6",
        "num": "6",
        "time": "3:25 – 3:55",
        "title": "Uygulama İçi Terminal ve Nokta-Matris CLI TUI",
        "cue": "'doctor' veya 'proxy status' yongasına tıkla, çıktıyı göster.",
        "speech": [
            "Terminal sayfasını alt çekmeceden çıkarıp bağımsız bir ekran yaptık. Kullanıcı dışarıda siyah komut penceresi açmadan klasör seçip toollens doctor ya da proxy status gibi komutları burada çalıştırabiliyor. Güvenlik gereği rastgele kabuk komutları kapalı; yalnızca izinli alt komutlar çalışıyor.",
            "Aynı motor Python kurulu olmayan Windows makinelerde bile paketlenmiş sidecar olarak çalışıyor. Gerçek terminalde toollens yazdığınızda ise 2x4 Braille karakterleriyle dönen nokta-matris açılış arayüzü açılıyor.",
        ],
    },
    {
        "id": "b7",
        "num": "7",
        "time": "3:55 – 4:30",
        "title": "Ampirik Benchmark ve AI Copilot",
        "cue": "Önce Benchmark tablolarına, sonra sağdaki Copilot çekmecesine işaret et.",
        "speech": [
            "İddialarımızı gerçek verilerle ölçtük. 54 gerçek GitHub deposundaki 207 MCP vakasında başlangıçta yanlış pozitif oranı yüzde 47,8, kesinlik yüzde 32,4'tü. Sıfır marka beyaz listesiyle yaptığımız kanonik v3.4.2 ölçümünde duyarlılık yüzde 80'e, kesinlik yüzde 74,1'e, F1 yüzde 76,9'a, doğruluk yüzde 88,4'e çıktı; vaka bazlı yanlış pozitif oranı yüzde 8,9'a indi. 40 vakalık kontrollü skill testimiz ise birim regresyon suite'i olarak çalışıyor.",
            "Kalan 14 yanlış pozitifin hepsi gerçek yetenek veya hijyen uyarıları: ssh/aws anahtar yolları, exec kullanımı ve sabitlenmemiş npx/uvx çalıştırıcıları. Kalan 10 yanlış negatif ise çalışma zamanı ve çok dilli sınırlarımızdır. Ayrıca 207 vakalık ablasyonda çok dilli AST eklemek F1'i yüzde 41,8'den yüzde 80'e taşıdı.",
            "Sağdaki Copilot çekmecesi tam burada işe yarıyor: nonce sınırıyla korunmuş bağlamda ham kanıtı sade dille açıklıyor ve özel görsel bloklar üretiyor. Ama engelleme kararını asla yapay zekâya bırakmıyoruz; son karar her zaman deterministik motorda ve kullanıcıda.",
        ],
    },
    {
        "id": "b8",
        "num": "8",
        "time": "4:30 – 5:00",
        "title": "Ayarlar, Web Sitesi ve Kapanış",
        "cue": "Ayarlar penceresini kısaca hatırlat ve son cümleyle jüriye dön.",
        "speech": [
            "Ayarlar ekranından tema, dil, otomatik güncelleme, Docker ve koruma politikaları tek yerden yönetiliyor. Ayrıca projenin Türkçe ve İngilizce tanıtım sitesini GitHub Pages üzerinde yayınladık.",
            f"Özetle {thesis.PYTEST_PASS_COUNT} otomatik testin tamamı geçti; tüm ölçümler ve belge senkronu otomatik betiklerle doğrulanıyor. Ara dönemdeki tarayıcı prototipinden, bugün tahtada çalışan, canlı saldırı engelleyen yerel bir MCP güvenlik aracına ulaştık. Dinlediğiniz için teşekkür ederim, sorularınızı alabilirim.",
        ],
    },
]


def _word_count(text: str) -> int:
    return len(re.findall(r"\S+", text))


def _speech_block(sec: dict[str, Any]) -> str:
    paras = "".join(f"<p>{html.escape(p)}</p>" for p in sec["speech"])
    wc = sum(_word_count(p) for p in sec["speech"])
    return f"""
    <section class="speech-sec">
      <div class="sec-head">
        <div class="sec-title-wrap">
          <span class="time-badge">{html.escape(sec['time'])}</span>
          <h2>{html.escape(sec['num'])}. {html.escape(sec['title'])}</h2>
        </div>
        <span class="wc-pill">{wc} kelime</span>
      </div>
      <div class="cue-line"><strong>Sahne notu:</strong> {html.escape(sec['cue'])}</div>
      <div class="spoken-box">
        {paras}
      </div>
    </section>
    """


def _build_html(
    *,
    scu_uri: str,
    subyo_uri: str,
    tl_uri: str,
    shot_uris: dict[str, str],
    settings_uri: str | None,
) -> tuple[str, int]:
    total_words = sum(_word_count(p) for s in SECTIONS for p in s["speech"])
    est_min = total_words / 150.0
    est_m = int(est_min)
    est_s = int(round((est_min - est_m) * 60))
    if est_s == 60:
        est_m += 1
        est_s = 0

    sec_map = {s["id"]: s for s in SECTIONS}
    timing_rows = "\n".join(
        f"<tr>"
        f"<td class='mono'>{html.escape(s['time'])}</td>"
        f"<td><strong>{html.escape(s['num'])}. {html.escape(s['title'])}</strong></td>"
        f"<td>{html.escape(s['cue'])}</td>"
        f"<td class='num'>{sum(_word_count(p) for p in s['speech'])}</td>"
        f"</tr>"
        for s in SECTIONS
    )

    settings_card = ""
    if settings_uri:
        settings_card = f"""
        <div class="mini-shot-row">
          <div class="amoled-frame mini-frame"><img src="{settings_uri}" alt="Ayarlar modalı"></div>
          <div class="mini-note">
            <strong>Ayarlar Modalı:</strong> Genel, Görünüm (Açık / AMOLED Siyah / Sistem), AI Copilot (CLI + API sağlayıcıları),
            Canlı Koruma politikaları ve Ortam/Docker denetimi tek pencerede.
          </div>
        </div>
        """

    html_doc = f"""<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<title>ToolLens — 5 Dakikalık Tahta Sunum Konuşması</title>
<style>
  @page {{
    size: A4 portrait;
    margin: 12mm 13mm 12mm 13mm;
  }}
  * {{ box-sizing: border-box; }}
  html, body {{
    margin: 0;
    padding: 0;
    font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
    font-size: 9.6pt;
    line-height: 1.48;
    color: #111827;
    background: #ffffff;
  }}
  .page {{
    position: relative;
    page-break-after: always;
    break-after: page;
  }}
  .page:last-child {{
    page-break-after: auto;
    break-after: auto;
  }}
  .page-tag {{
    position: running(ptag);
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 7.4pt;
    color: #64748b;
    border-bottom: 1px solid #e2e8f0;
    padding-bottom: 3px;
    margin-bottom: 8px;
  }}
  .page-foot {{
    margin-top: 8px;
    padding-top: 4px;
    border-top: 1px solid #e2e8f0;
    display: flex;
    justify-content: space-between;
    font-size: 7.3pt;
    color: #64748b;
  }}

  /* Cover / Page 1 */
  .brand-bar {{
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 2px solid #0f172a;
    padding-bottom: 10px;
    margin-bottom: 14px;
  }}
  .uni-pair {{
    display: flex;
    align-items: center;
    gap: 10px;
  }}
  .uni-pair img {{
    height: 44px;
    width: auto;
    object-fit: contain;
  }}
  .uni-text {{
    font-size: 8.4pt;
    line-height: 1.3;
    color: #334155;
  }}
  .uni-text strong {{
    display: block;
    color: #0f172a;
    font-size: 9.2pt;
  }}
  .tl-logo {{
    height: 40px;
    width: 40px;
    border-radius: 9px;
  }}

  .hero-band {{
    background: #0f172a;
    color: #f8fafc;
    border-radius: 10px;
    padding: 18px 20px;
    margin-bottom: 14px;
  }}
  .hero-kicker {{
    font-size: 8pt;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #93c5fd;
    font-weight: 700;
    margin-bottom: 5px;
  }}
  .hero-band h1 {{
    margin: 0 0 6px 0;
    font-size: 20pt;
    line-height: 1.18;
    font-weight: 700;
    color: #ffffff;
  }}
  .hero-sub {{
    margin: 0;
    font-size: 9.8pt;
    color: #cbd5e1;
    line-height: 1.45;
  }}
  .hero-meta {{
    display: flex;
    flex-wrap: wrap;
    gap: 10px 18px;
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px solid #334155;
    font-size: 8.4pt;
    color: #e2e8f0;
  }}
  .hero-stats {{
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    margin-bottom: 14px;
  }}
  .stat-tile {{
    border: 1px solid #cbd5e1;
    border-radius: 7px;
    padding: 9px 10px;
    background: #f8fafc;
  }}
  .stat-tile .sv {{
    font-size: 13.5pt;
    font-weight: 700;
    color: #0f172a;
    line-height: 1.15;
  }}
  .stat-tile .sl {{
    font-size: 7.4pt;
    color: #475569;
    margin-top: 2px;
  }}

  /* Timing table */
  h3.subhead {{
    font-size: 10.2pt;
    margin: 10px 0 6px 0;
    color: #0f172a;
    border-left: 3px solid #1d4ed8;
    padding-left: 8px;
  }}
  table.plan-tbl {{
    width: 100%;
    border-collapse: collapse;
    font-size: 8.1pt;
    margin-bottom: 12px;
  }}
  table.plan-tbl th {{
    background: #f1f5f9;
    color: #0f172a;
    text-align: left;
    padding: 5px 7px;
    border-top: 1.4px solid #0f172a;
    border-bottom: 1px solid #64748b;
    font-weight: 700;
  }}
  table.plan-tbl td {{
    padding: 5.5px 7px;
    border-bottom: 1px solid #e2e8f0;
    vertical-align: top;
  }}
  table.plan-tbl tr.total-row td {{
    font-weight: 700;
    background: #f8fafc;
    border-top: 1.2px solid #334155;
    border-bottom: 1.4px solid #0f172a;
  }}
  .mono {{ font-family: Consolas, "Courier New", monospace; white-space: nowrap; font-size: 7.7pt; }}
  .num {{ text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }}

  .rules-grid {{
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    margin-top: 10px;
  }}
  .rule-card {{
    background: #eff6ff;
    border: 1px solid #bfdbfe;
    border-radius: 7px;
    padding: 9px 10px;
    font-size: 8.2pt;
    line-height: 1.4;
  }}
  .rule-card strong {{
    display: block;
    color: #1e3a8a;
    margin-bottom: 2px;
    font-size: 8.5pt;
  }}

  /* Spoken sections */
  .speech-sec {{
    margin-bottom: 10px;
    break-inside: avoid;
  }}
  .sec-head {{
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-bottom: 4px;
  }}
  .sec-title-wrap {{
    display: flex;
    align-items: center;
    gap: 8px;
  }}
  .sec-head h2 {{
    margin: 0;
    font-size: 12.2pt;
    font-weight: 700;
    color: #0f172a;
  }}
  .time-badge {{
    display: inline-block;
    background: #0f172a;
    color: #ffffff;
    font-family: Consolas, "Courier New", monospace;
    font-size: 7.8pt;
    font-weight: 700;
    padding: 2.5px 7px;
    border-radius: 4px;
    white-space: nowrap;
  }}
  .wc-pill {{
    font-size: 7.3pt;
    color: #475569;
    background: #f1f5f9;
    border: 1px solid #cbd5e1;
    border-radius: 999px;
    padding: 1.5px 7px;
    white-space: nowrap;
  }}
  .cue-line {{
    background: #fffbeb;
    border: 1px solid #fde68a;
    color: #78350f;
    border-radius: 5px;
    padding: 4px 8px;
    font-size: 7.9pt;
    margin-bottom: 6px;
  }}
  .spoken-box {{
    border-left: 3.5px solid #1d4ed8;
    background: #f8fafc;
    border-radius: 0 6px 6px 0;
    padding: 8px 11px;
  }}
  .spoken-box p {{
    margin: 0 0 6px 0;
    font-size: 9.2pt;
    line-height: 1.48;
    color: #0f172a;
  }}
  .spoken-box p:last-child {{
    margin-bottom: 0;
  }}

  /* Figures & diagrams */
  .diagram-wrap {{
    border: 1px solid #cbd5e1;
    border-radius: 7px;
    padding: 6px;
    background: #f8fafc;
    margin: 6px 0 8px 0;
    break-inside: avoid;
  }}
  .diagram-cap {{
    font-size: 7.5pt;
    color: #475569;
    margin-top: 3px;
    text-align: center;
  }}
  .fig-card {{
    margin: 7px 0;
    break-inside: avoid;
  }}
  .amoled-frame {{
    background: #000000;
    border: 1px solid #1e293b;
    border-radius: 6px;
    padding: 3px;
    overflow: hidden;
  }}
  .amoled-frame img {{
    display: block;
    width: 100%;
    height: auto;
    border-radius: 4px;
    object-fit: contain;
  }}
  .img-limit-lg img {{ max-height: 145mm; }}
  .img-limit-md img {{ max-height: 82mm; }}
  .img-limit-sm img {{ max-height: 70mm; }}
  .fig-cap {{
    font-size: 7.6pt;
    color: #475569;
    margin-top: 3px;
    text-align: center;
  }}
  .pair-grid {{
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin: 6px 0;
    break-inside: avoid;
  }}
  .sub-cap {{
    font-size: 7.3pt;
    color: #475569;
    text-align: center;
    margin-top: 2px;
  }}

  .metric-strip {{
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
    margin: 7px 0 4px 0;
  }}
  .metric-box {{
    border: 1px solid #cbd5e1;
    border-radius: 6px;
    padding: 6px 8px;
    background: #ffffff;
    text-align: center;
  }}
  .metric-box strong {{
    display: block;
    font-size: 11pt;
    color: #0f172a;
    font-family: Consolas, "Courier New", monospace;
  }}
  .metric-box span {{
    font-size: 7.2pt;
    color: #475569;
  }}
  .metric-box.accent-red strong {{ color: #b91c1c; }}
  .metric-box.accent-green strong {{ color: #047857; }}
  .metric-box.accent-blue strong {{ color: #1d4ed8; }}

  .mini-shot-row {{
    display: grid;
    grid-template-columns: 195px 1fr;
    gap: 10px;
    align-items: center;
    margin-top: 7px;
    border: 1px solid #e2e8f0;
    border-radius: 7px;
    padding: 6px;
    background: #f8fafc;
    break-inside: avoid;
  }}
  .mini-frame img {{ max-height: 44mm; }}
  .mini-note {{
    font-size: 8.1pt;
    color: #334155;
    line-height: 1.44;
  }}

  .check-strip {{
    margin-top: 8px;
    background: #f0fdf4;
    border: 1px solid #bbf7d0;
    border-radius: 7px;
    padding: 8px 11px;
    font-size: 8.2pt;
    color: #14532d;
  }}

  /* Page 7: Q&A Pocket Card */
  .qa-grid {{
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 9px;
    margin: 8px 0 12px 0;
  }}
  .qa-card {{
    border: 1px solid #cbd5e1;
    border-top: 3px solid #0f172a;
    border-radius: 6px;
    padding: 9px 10px;
    background: #ffffff;
    break-inside: avoid;
  }}
  .qa-q {{
    font-size: 8.6pt;
    font-weight: 700;
    color: #0f172a;
    margin: 0 0 4px 0;
  }}
  .qa-a {{
    font-size: 8.1pt;
    color: #334155;
    margin: 0;
    line-height: 1.44;
  }}
  .plan-b-box {{
    background: #fef2f2;
    border: 1px solid #fecaca;
    border-radius: 7px;
    padding: 9px 12px;
    margin-bottom: 10px;
  }}
  .plan-b-box h3 {{
    margin: 0 0 4px 0;
    font-size: 9.2pt;
    color: #991b1b;
  }}
  .plan-b-box ul {{
    margin: 0;
    padding-left: 16px;
    font-size: 8.2pt;
    color: #450a0a;
    line-height: 1.45;
  }}
  .evo-tbl {{
    width: 100%;
    border-collapse: collapse;
    font-size: 7.9pt;
  }}
  .evo-tbl th {{
    background: #f1f5f9;
    padding: 4.5px 7px;
    text-align: left;
    border-top: 1.2px solid #0f172a;
    border-bottom: 1px solid #64748b;
  }}
  .evo-tbl td {{
    padding: 4.5px 7px;
    border-bottom: 1px solid #e2e8f0;
  }}
  .footer-note {{
    margin-top: 10px;
    font-size: 7.5pt;
    color: #64748b;
    text-align: center;
  }}
</style>
</head>
<body>

<!-- PAGE 1: COVER & 5-MIN PLAN -->
<div class="page">
  <div class="brand-bar">
    <div class="uni-pair">
      <img src="{scu_uri}" alt="Sivas Cumhuriyet Üniversitesi">
      <img src="{subyo_uri}" alt="Şarkışla Uygulamalı Bilimler Yüksekokulu">
      <div class="uni-text">
        <strong>Sivas Cumhuriyet Üniversitesi</strong>
        Şarkışla Uygulamalı Bilimler Yüksekokulu · Bitirme Projesi Savunması
      </div>
    </div>
    <img class="tl-logo" src="{tl_uri}" alt="ToolLens">
  </div>

  <div class="hero-band">
    <div class="hero-kicker">Tahta Sunum Kartları · Resimli Konuşma Metni</div>
    <h1>ToolLens — 5 Dakikalık Sunum Konuşması</h1>
    <p class="hero-sub">
      Tüm ekranları, canlı korumayı, CLI/TUI arayüzünü ve üç katmanlı mimariyi beş dakikada
      sade ve akıcı bir dille anlatmak için hazırlandı. Mavi şeritli kutuları tahtada doğrudan
      sesli okuyabilir, sarı satırlardaki ekran adımlarını takip edebilirsin.
    </p>
    <div class="hero-meta">
      <span><strong>Sunan:</strong> Mert Ali Alkan (2023481034)</span>
      <span><strong>Danışman:</strong> Adem Karakaş</span>
      <span><strong>Sürüm:</strong> ToolLens {SPEECH_VERSION}</span>
      <span><strong>Tarih:</strong> 25 Aralık 2026</span>
    </div>
  </div>

  <div class="hero-stats">
    <div class="stat-tile">
      <div class="sv">5:00 dk</div>
      <div class="sl">Hedef toplam sunum süresi</div>
    </div>
    <div class="stat-tile">
      <div class="sv">{total_words} kelime</div>
      <div class="sl">Konuşma metni (~{est_m}:{est_s:02d} okuma)</div>
    </div>
    <div class="stat-tile">
      <div class="sv">{thesis.PYTEST_PASS_COUNT}</div>
      <div class="sl">Geçen otomatik test</div>
    </div>
    <div class="stat-tile">
      <div class="sv">0,1724 ms</div>
      <div class="sl">Ortanca proxy gecikmesi (p50)</div>
    </div>
  </div>

  <h3 class="subhead">Dakika-Dakika Akış ve Sayfa Haritası</h3>
  <table class="plan-tbl">
    <thead>
      <tr>
        <th style="width: 78px;">Zaman</th>
        <th style="width: 195px;">Bölüm</th>
        <th>Tahtada Yapılacak Hareket</th>
        <th class="num" style="width: 58px;">Kelime</th>
      </tr>
    </thead>
    <tbody>
      {timing_rows}
      <tr class="total-row">
        <td class="mono">0:00 – 5:00</td>
        <td>Toplam 8 Bölüm</td>
        <td>Soru-cevap için sayfa 7'deki cep kartına geç</td>
        <td class="num">{total_words}</td>
      </tr>
    </tbody>
  </table>

  <h3 class="subhead">Tahtaya Çıkmadan Önce 3 Pratik Kural</h3>
  <div class="rules-grid">
    <div class="rule-card">
      <strong>1. Acele etme</strong>
      150 kelime/dakika gayet doğal bir hız. Her bölüm geçişinde bir saniye durup nefes almak
      jürinin ekrandaki görseli okumasını sağlar.
    </div>
    <div class="rule-card">
      <strong>2. Zirve an: Canlı Test</strong>
      Zamanın daralırsa Skills bölümünü kısalt ama Canlı Koruma sayfasındaki <code>Canlı Test</code>
      düğmesine mutlaka bas; <code>-32099</code> ve <code>-32098</code> jüriye en net kanıttır.
    </div>
    <div class="rule-card">
      <strong>3. Kusursuz deme</strong>
      Kalan <code>14 FP</code> (SSH/AWS anahtarı, <code>exec</code>, <code>npx/uvx</code>) ve <code>10 FN</code>
      sınırını kendin söyle. Dürüst hata analizi, jüri sorularının yarısını başlamadan bitirir.
    </div>
  </div>

  <h3 class="subhead">Hızlı Sahne Öncesi Kontrol</h3>
  <div class="check-strip">
    <strong>✓</strong> Masaüstü uygulaması (<code>ToolLens.exe</code>) açık ve AMOLED temada mı? &nbsp;
    <strong>✓</strong> Test Copilot sohbeti (<code>asdasd</code>) silindi/temizlendi mi? &nbsp;
    <strong>✓</strong> <code>Canlı koruma</code> sayfasında politika <code>enforce</code> seçili mi? &nbsp;
    <strong>✓</strong> Final Raporu PDF'i ve GitHub Pages (<code>mertalii.github.io/ToolLens-Proxy/</code>) sekmesi hazır mı?
  </div>

  <div class="page-foot">
    <span>ToolLens {SPEECH_VERSION} · 5 Dakikalık Tahta Sunum Konuşması</span>
    <span>Sayfa 1 / 7</span>
  </div>
</div>

<!-- PAGE 2: PROBLEM + ARCHITECTURE -->
<div class="page">
  <div class="page-tag">
    <span>ToolLens — 5 Dakikalık Konuşma Metni</span>
    <span>Bölüm 1–2 · Problem ve Mimari</span>
  </div>

  {_speech_block(sec_map['b1'])}
  {_speech_block(sec_map['b2'])}

  <div class="diagram-wrap">
    {thesis._svg_architecture_diagram()}
    <div class="diagram-cap"><strong>Şekil A.</strong> ToolLens üç katmanlı yerel sistem mimarisi (Tauri v2 + React/Astryx + FastAPI/SQLite WAL + Analiz ve Proxy motorları).</div>
  </div>

  <div class="diagram-wrap">
    {thesis._svg_flow_diagram()}
    <div class="diagram-cap"><strong>Şekil B.</strong> Ortak normalizasyon ve sözleşme boru hattı: Statik Tarama = Canlı Yoklama = Çalışma Zamanı Proxy.</div>
  </div>

  <div class="page-foot">
    <span>Tahtada ipucu: Üç katmanı ve ortadaki "Statik = Canlı = Proxy" eşitliğini tek cümleyle bağla.</span>
    <span>Sayfa 2 / 7</span>
  </div>
</div>

<!-- PAGE 3: OVERVIEW + MINI-IDE -->
<div class="page">
  <div class="page-tag">
    <span>ToolLens — 5 Dakikalık Konuşma Metni</span>
    <span>Bölüm 3 · Genel Bakış ve Mini-IDE</span>
  </div>

  {_speech_block(sec_map['b3'])}

  <div class="fig-card">
    <div class="amoled-frame img-limit-md"><img src="{shot_uris['01']}" alt="Genel bakış ekranı"></div>
    <div class="fig-cap"><strong>Şekil 1.</strong> Genel Bakış ve Proje Yönetimi: yerel/GitHub/HTTP/stdio tarama, kurulu MCP keşfi ve Noisy-OR risk özeti.</div>
  </div>

  <div class="fig-card">
    <div class="amoled-frame img-limit-md"><img src="{shot_uris['02']}" alt="Salt okunur Mini-IDE ekranı"></div>
    <div class="fig-cap"><strong>Şekil 2.</strong> Salt okunur Mini-IDE: <code>calculator-mcp/server.py</code> içinde <code>MCP05-UNSAFE-EXEC</code> satır kanıtı (gizli dosya ve symlink engelli).</div>
  </div>

  <div class="page-foot">
    <span>Geçiş cümlesi: "Tarama ilk günkü riski buluyor; peki araç sonradan değişirse?" → Canlı Koruma</span>
    <span>Sayfa 3 / 7</span>
  </div>
</div>

<!-- PAGE 4: LIVE PROXY GUARD -->
<div class="page">
  <div class="page-tag">
    <span>ToolLens — 5 Dakikalık Konuşma Metni</span>
    <span>Bölüm 4 · Canlı Proxy Koruması</span>
  </div>

  {_speech_block(sec_map['b4'])}

  <div class="metric-strip">
    <div class="metric-box accent-red">
      <strong>-32099</strong>
      <span>TOFU rug-pull bloğu</span>
    </div>
    <div class="metric-box accent-red">
      <strong>-32098</strong>
      <span>Enjeksiyon ve DLP bloğu</span>
    </div>
    <div class="metric-box accent-blue">
      <strong>0,1724 ms</strong>
      <span>Ortanca gecikme (p50)</span>
    </div>
    <div class="metric-box accent-green">
      <strong>3.381,4 / sn</strong>
      <span>Ölçülen çerçeve akışı</span>
    </div>
  </div>

  <div class="fig-card">
    <div class="amoled-frame img-limit-lg"><img src="{shot_uris['03']}" alt="Canlı Proxy Koruması ekranı"></div>
    <div class="fig-cap"><strong>Şekil 3.</strong> Canlı Proxy Koruması: 7 istemci sarma, politika seçici, zaman serisi telemetrisi, sunucu şeridi ve anlık engel akışı.</div>
  </div>

  <div class="page-foot">
    <span>Canlı aksiyon: Bu sayfadayken <code>Canlı Test</code> düğmesine basıp gerçek <code>-32099</code> ve <code>-32098</code> satırlarını okut.</span>
    <span>Sayfa 4 / 7</span>
  </div>
</div>

<!-- PAGE 5: SKILLS + TERMINAL/TUI -->
<div class="page">
  <div class="page-tag">
    <span>ToolLens — 5 Dakikalık Konuşma Metni</span>
    <span>Bölüm 5–6 · Skills/Hooks ve Terminal/TUI</span>
  </div>

  {_speech_block(sec_map['b5'])}

  <div class="fig-card">
    <div class="amoled-frame img-limit-sm"><img src="{shot_uris['04']}" alt="Eklentiler, Skills ve Hooks ekranı"></div>
    <div class="fig-cap"><strong>Şekil 4.</strong> Eklentiler, Skills &amp; Hooks: önbellekli artımlı tarama, istemci filtreleri ve sade Türkçe risk açıklamaları.</div>
  </div>

  {_speech_block(sec_map['b6'])}

  <div class="pair-grid">
    <div>
      <div class="amoled-frame img-limit-sm"><img src="{shot_uris['05a']}" alt="Terminal açılış ekranı"></div>
      <div class="sub-cap">(a) Nokta-matris ToolLens simgesi ve hızlı komut yongaları</div>
    </div>
    <div>
      <div class="amoled-frame img-limit-sm"><img src="{shot_uris['05']}" alt="toollens doctor çıktısı"></div>
      <div class="sub-cap">(b) Çalışan <code>toollens doctor</code> çıktısı (<code>exit 0</code>)</div>
    </div>
  </div>

  <div class="page-foot">
    <span>Not: <code>proxy status</code> artık hem CLI'da hem uygulama içi Terminal'de doğrudan çalışır.</span>
    <span>Sayfa 5 / 7</span>
  </div>
</div>

<!-- PAGE 6: BENCHMARK + COPILOT + SETTINGS/CLOSE -->
<div class="page">
  <div class="page-tag">
    <span>ToolLens — 5 Dakikalık Konuşma Metni</span>
    <span>Bölüm 7–8 · Benchmark, Copilot ve Kapanış</span>
  </div>

  {_speech_block(sec_map['b7'])}

  <div class="pair-grid">
    <div>
      <div class="amoled-frame img-limit-sm"><img src="{shot_uris['06']}" alt="Benchmark ekranı"></div>
      <div class="sub-cap"><strong>Şekil 6.</strong> 54 gerçek GitHub deposu / 207 MCP vakası ve ablasyon ölçümü</div>
    </div>
    <div>
      <div class="amoled-frame img-limit-sm"><img src="{shot_uris['07']}" alt="Copilot ve canlı widget önizlemesi"></div>
      <div class="sub-cap"><strong>Şekil 7.</strong> Copilot çekmecesi ve nonce korumalı canlı widget bloğu</div>
    </div>
  </div>

  {_speech_block(sec_map['b8'])}
  {settings_card}

  <div class="page-foot">
    <span>Web sitesi: https://mertalii.github.io/ToolLens-Proxy/ · Depo: github.com/MertAlii/ToolLens-Proxy</span>
    <span>Sayfa 6 / 7</span>
  </div>
</div>

<!-- PAGE 7: Q&A POCKET CARD & PLAN B -->
<div class="page">
  <div class="page-tag">
    <span>ToolLens — Jüri Soru-Cevap Cep Kartı</span>
    <span>Sayfa 7 · Hızlı Cevaplar ve B Planı</span>
  </div>

  <h3 class="subhead" style="margin-top: 2px;">Ek Jüri Hocası Sorarsa — 6 Kısa ve Net Cevap</h3>
  <div class="qa-grid">
    <div class="qa-card">
      <p class="qa-q">1. "Precision %74,1 ve FPR %8,9 — kalan 14 FP ne?"</p>
      <p class="qa-a">Sıfır marka beyaz listesiyle 54 gerçek üretim deposunda ölçtük. FPR <code>%47,8 → %28,0 → %8,9</code>'a indi; SSRF FP sayısı <strong>0</strong>. Kalan 14 uyarı gerçek yüksek yetkili/hijyen tercihleri: <code>dbhub_mcp</code> SSH anahtarı, <code>blender_mcp</code> <code>exec</code>, 5 <code>mcp.json</code> sabitlenmemiş çalıştırıcı.</p>
    </div>
    <div class="qa-card">
      <p class="qa-q">2. "Skill testinde %100 çıkmış, ezber yok mu?"</p>
      <p class="qa-a">Evet, 40 vakalık skill kümesi kontrollü birim/regresyon testi niteliğinde. Genelleme iddiamızı bu sete değil, 54 gerçek GitHub deposundaki <strong>207 vakaya</strong> ve 207 vakalık ablasyon çalışmasına dayandırıyoruz.</p>
    </div>
    <div class="qa-card">
      <p class="qa-q">3. "TOFU'da sunucu ilk gün zaten zehirliyse?"</p>
      <p class="qa-a">TOFU tek başına ilk günkü zehirlenmeyi yakalamaz; görevi sonradan oluşan rug-pull değişimini (<code>-32099</code>) durdurmaktır. İlk günkü riski statik AST, canlı yoklama ve isteğe bağlı Docker honeypot ile önceden azaltıyoruz.</p>
    </div>
    <div class="qa-card">
      <p class="qa-q">4. "Neden vizedeki toplamsal skor yerine Noisy-OR?"</p>
      <p class="qa-a">Toplamsal skorda 10 düşük uyarı bir kritik açıkla aynı puanı verebiliyordu. Noisy-OR olasılıksal birleştirme (<code>P = 1 - ∏(1-wᵢ)</code>) kritik bulguyu öne çıkarıp küçük gürültüyü bastırır.</p>
    </div>
    <div class="qa-card">
      <p class="qa-q">5. "AI Copilot halüsinasyon yaparsa sistem yanılır mı?"</p>
      <p class="qa-a">Hayır. Engelleme kararlarını (<code>-32099</code>, <code>-32098</code>) deterministik motor verir. Copilot yalnızca ham satır kanıtını sadeleştirir; son karar kullanıcıdadır.</p>
    </div>
    <div class="qa-card">
      <p class="qa-q">6. "Docker kapalıysa uygulama çalışıyor mu?"</p>
      <p class="qa-a">Evet. Docker yalnızca isteğe bağlı honeypot içindir; kapalıysa o adım raporda "ölçülmedi" diye işaretlenir. AST, YARA, canlı yoklama ve MITM proxy Docker olmadan çalışır.</p>
    </div>
  </div>

  <div class="plan-b-box">
    <h3>30 Saniyelik Acil B Planı (Canlı Demo Aksarsa)</h3>
    <ul>
      <li><strong>İnternet kesikse:</strong> GitHub linki yerine önceden taranmış yerel proje / <code>calculator-mcp</code> aç. <code>Canlı Test</code>, <code>Terminal (doctor / proxy status)</code>, <code>Skills</code> önbelleği ve <code>Benchmark</code> tamamen çevrimdışı çalışır.</li>
      <li><strong>Docker kapalıysa:</strong> Üstteki <code>Docker Yok</code> rozeti normaldir; "Honeypot isteğe bağlı katman, statik + proxy koruması aktif" de.</li>
      <li><strong>AI CLI yanıt vermezse:</strong> "Copilot opsiyonel açıklama katmanı" diyerek doğrudan ham satır kanıtı, OWASP kural kimliği ve <code>SARIF</code> çıktısını göster.</li>
    </ul>
  </div>

  <h3 class="subhead">Vize (02.11.2026) → Final ({SPEECH_VERSION}) Tek Bakışta Fark</h3>
  <table class="evo-tbl">
    <thead>
      <tr>
        <th style="width: 130px;">Boyut</th>
        <th>Ara Dönem (Bitirme-I)</th>
        <th>Final ({SPEECH_VERSION})</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Çalışma Biçimi</strong></td>
        <td>Tarayıcı tabanlı React + FastAPI prototip</td>
        <td>Tauri v2 masaüstü (<code>.exe</code>) + sidecar + CLI/TUI + TR/EN site</td>
      </tr>
      <tr>
        <td><strong>Canlı Koruma</strong></td>
        <td>Yok (yalnızca tarama)</td>
        <td>MITM Proxy: TOFU <code>-32099</code>, Enj./DLP <code>-32098</code>, Trifecta, HITL, watchdog</td>
      </tr>
      <tr>
        <td><strong>Analiz Kapsamı</strong></td>
        <td>Ağırlıklı Python (Semgrep / MCP-Sentinel)</td>
        <td>Py/TS/JS/Go Tree-sitter AST + OWASP MCP + YARA + OSV.dev + Skills/Hooks</td>
      </tr>
      <tr>
        <td><strong>Skorlama</strong></td>
        <td>Toplamsal skor</td>
        <td>Noisy-OR olasılıksal model + <code>insufficient_evidence</code></td>
      </tr>
      <tr>
        <td><strong>Ölçüm</strong></td>
        <td>1 HTTP örneği + 1 Docker demosu</td>
        <td>54 repo / 207 vaka (<code>P %74,1 · R %80,0 · F1 %76,9 · FPR %8,9</code>) + 40 skill + 207 ablasyon + 400 çerçeve</td>
      </tr>
      <tr>
        <td><strong>Doğrulama</strong></td>
        <td>Sınırlı birim test</td>
        <td><strong>{thesis.PYTEST_PASS_COUNT} pytest</strong>, <code>check_doc_sync.py</code> otomatik kilit, 0 hata <code>vite build</code>, 19 sf Final PDF</td>
      </tr>
    </tbody>
  </table>

  <div class="footer-note">
    <strong>Sahiplenilecek 3 dürüst sınır:</strong>
    (1) Kalan 14 yüksek yetkili/hijyen FP (SSH/AWS anahtarı, <code>exec</code>, <code>mcp.json</code>) ·
    (2) Kalan 10 FN (<code>dvmcp</code> IDOR, 4 <code>appsecco_lab</code>, 4 <code>master_mcp</code>) ·
    (3) Uzak HTTP/SSE sunucularda kaynak kod görülemediği için kara kutu sınırı.
  </div>

  <div class="page-foot">
    <span>ToolLens {SPEECH_VERSION} · Mert Ali Alkan (2023481034) · Başarılar!</span>
    <span>Sayfa 7 / 7</span>
  </div>
</div>

</body>
</html>
"""
    return html_doc, total_words


def _verify_text(pdf_path: Path) -> int:
    reader = PdfReader(str(pdf_path))
    full_text = "\n".join(p.extract_text() or "" for p in reader.pages)
    norm = re.sub(r"\s+", " ", full_text)

    for term in thesis.BANNED_TERMS:
        if re.search(rf"\b{re.escape(term)}\b", norm):
            raise RuntimeError(f"BANNED TERM DETECTED: {term!r}")

    hits = [w for w in thesis.HUMANIZER_WATCH if w.lower() in norm.lower()]
    if hits:
        print(f"[WARN] Humanizer watch words found: {hits}")
    else:
        print("[OK] Zero humanizer watch words detected.")

    return len(reader.pages)


def build_speech_pdf(
    *,
    shots_dir: Path = DEFAULT_SHOTS_DIR,
    build_dir: Path = DEFAULT_BUILD_DIR,
    out_copy: Path | None = None,
) -> None:
    build_dir.mkdir(parents=True, exist_ok=True)

    scu_path, subyo_path = thesis.load_official_hd_logos()
    scu_uri = thesis._file_to_data_uri(scu_path)
    subyo_uri = thesis._file_to_data_uri(subyo_path)
    tl_uri = thesis._file_to_data_uri(thesis.TOOLLENS_LOGO)

    shot_map = {
        "01": shots_dir / "01_overview_amoled.png",
        "02": shots_dir / "02_mini_ide_amoled.png",
        "03": shots_dir / "03_guard_amoled.png",
        "04": shots_dir / "04_skills_amoled.png",
        "05a": shots_dir / "05_terminal_hero_amoled.png",
        "05": shots_dir / "05_terminal_amoled.png",
        "06": shots_dir / "06_benchmark_amoled.png",
        "07": shots_dir / "07_copilot_widget_amoled.png",
    }
    for k, p in shot_map.items():
        if not p.is_file():
            raise FileNotFoundError(f"Missing screenshot {k}: {p}")
    shot_uris = {k: thesis._file_to_data_uri(p) for k, p in shot_map.items()}

    settings_shot = shots_dir / "08_settings.png"
    settings_uri = thesis._file_to_data_uri(settings_shot) if settings_shot.is_file() else None

    html_doc, total_words = _build_html(
        scu_uri=scu_uri,
        subyo_uri=subyo_uri,
        tl_uri=tl_uri,
        shot_uris=shot_uris,
        settings_uri=settings_uri,
    )
    out_html = build_dir / "speech.html"
    out_html.write_text(html_doc, encoding="utf-8")

    OUT_DOCS_PDF.parent.mkdir(parents=True, exist_ok=True)
    thesis._render_pdf(out_html, OUT_DOCS_PDF)
    page_count = _verify_text(OUT_DOCS_PDF)

    h_docs = hashlib.sha256(OUT_DOCS_PDF.read_bytes()).hexdigest()
    if out_copy is not None:
        out_copy.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(OUT_DOCS_PDF, out_copy)
        h_cp = hashlib.sha256(out_copy.read_bytes()).hexdigest()
        assert h_docs == h_cp, "SHA256 mismatch between docs and --out-copy!"
        print(f"COPY: {out_copy} ({out_copy.stat().st_size:,} bytes)")

    est_sec = round((total_words / 150.0) * 60)
    print(f"OK: {page_count} pages | {total_words} spoken words (~{est_sec // 60}:{est_sec % 60:02d} @ 150 wpm)")
    print(f"HTML: {out_html}")
    print(f"DOCS: {OUT_DOCS_PDF} ({OUT_DOCS_PDF.stat().st_size:,} bytes)")
    print(f"SHA256: {h_docs}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build ToolLens 5-minute presentation speech PDF.")
    parser.add_argument(
        "--shots-dir",
        type=Path,
        default=DEFAULT_SHOTS_DIR,
        help="Directory containing AMOLED PNG screenshots (defaults to docs/assets/thesis-shots/).",
    )
    parser.add_argument(
        "--build-dir",
        type=Path,
        default=DEFAULT_BUILD_DIR,
        help="Directory for intermediate HTML build files (defaults to system temp dir).",
    )
    parser.add_argument(
        "--out-copy",
        type=Path,
        default=None,
        help="Optional extra path to copy the generated PDF to (with SHA-256 verification).",
    )
    args = parser.parse_args()
    build_speech_pdf(shots_dir=args.shots_dir, build_dir=args.build_dir, out_copy=args.out_copy)


if __name__ == "__main__":
    main()
