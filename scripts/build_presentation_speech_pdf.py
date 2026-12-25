"""Reproducible generator for the ToolLens 5-minute illustrated whiteboard speech PDF.

Produces a printable 8-page A4 Turkish speaker script for a 5-minute live defense:
eight timed beats that touch every screen, three pre-scanned live walkthroughs
(MCP report + Mini-IDE, blocked Live Guard event, skill report + Mini-IDE),
a demo click-order cheat box and a final jury Q&A pocket card.

Usage:
    python scripts/build_presentation_speech_pdf.py --shots-dir docs/assets/thesis-shots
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

# Pinned on purpose: the speech version must not drift when the thesis constant changes.
SPEECH_VERSION = "v3.5.1"
SPEECH_TEST_COUNT = 246
TOTAL_PAGES = 8
WORDS_PER_MIN = 150.0
SKILL_DISPLAY_PATH = "anthropic-skills/skills/webapp-testing/scripts/with_server.py"

# Spoken Turkish script (~150 words/min). Each beat touches its screens and nothing more.
SECTIONS: list[dict[str, Any]] = [
    {
        "id": "b1",
        "num": "1",
        "time": "0:00 – 0:30",
        "title": "Giriş ve Kısa Özet",
        "cue": "Başlık ekranında dur, jüriye bak. Genel Bakış ekranı arkada açık kalsın.",
        "speech": [
            "Merhaba hocam, hoş geldiniz. Bugün size ToolLens'i anlatacağım. Yapay zekâ asistanları artık MCP sunucuları ve skill dosyaları üzerinden bilgisayarımızdaki dosyalara, terminale ve internete ulaşıyor. Bir aracın açıklamasında yazanla arka planda çalıştırdığı kod aynı olmayabiliyor. İlk gün temiz görünen bir araç ertesi gün tanımını değiştirip gizli komut ekleyebilir; buna rug-pull diyoruz. ToolLens bu riski doğrudan kendi bilgisayarınızda kapatıyor; tek bir yerel masaüstü uygulaması ve aynı motoru kullanan bir CLI olarak çalışıyor. Beş dakikada mimariyi, ekranları ve hazır örnekleri göstereceğim.",
        ],
    },
    {
        "id": "b2",
        "num": "2",
        "time": "0:30 – 1:05",
        "title": "Piyasadaki Rakipler ve Farkımız",
        "cue": "Rakip adlarını hızlı say, kısa ve adil kal. Farkı sayarken parmakla say.",
        "speech": [
            "Piyasada bu alanda başka araçlar da var: Cisco'nun mcp-scanner ve skill-scanner'ı, Snyk agent-scan, NVIDIA SkillSpector, mcp-shield ve adjudge. Hepsi kendi işini iyi yapıyor. Yalnız çoğu statik taramayla sınırlı kalıyor; kimisi veriyi buluta gönderiyor, kimisi de yalnızca komut satırında çalışıyor. Biz farklı bir denge kurduk. ToolLens masaüstü arayüzüyle CLI'ı aynı yerel motorda birleştiriyor. Dört dilde AST analizi ve 20 OWASP ile YARA kuralı var. Üstüne canlı çalışma zamanı MITM proxy'si, yanlış alarmları ayıklayan hibrit yapay zekâ triyajı ve kodu yerinden inceleyen salt okunur Mini-IDE ekledik.",
        ],
    },
    {
        "id": "b3",
        "num": "3",
        "time": "1:05 – 1:45",
        "title": "Mimari ve Tarama Yöntemleri",
        "cue": "Şekil A'daki üç katmanı yukarıdan aşağı göster, sonra Şekil B'deki ortak boru hattına geç.",
        "speech": [
            "Mimaride üç katman var. Üstte Tauri ve React ile hazırlanmış masaüstü arayüzüyle CLI duruyor. Ortada yerel FastAPI servisi ve SQLite çalışıyor; her istek X-ToolLens-Token başlığıyla doğrulanıyor, dışarıdan yetkisiz çağrı gelemiyor. En altta güvenlik motorları yer alıyor. Statik tarama, canlı yoklama ve proxy'nin tamamı önce aynı normalizasyon adımından geçiyor: gizli Unicode ve BiDi karakterleri temizleniyor, araç sözleşmesinin SHA-256 özeti alınıyor. Arkasından Python, TypeScript, JavaScript ve Go için Tree-sitter AST analizi, OSV.dev bağımlılık taraması, canlı yoklayıcı ve isteğe bağlı Docker honeypot devreye giriyor. Bulgular monoton Noisy-OR ile 99,9'da doyacak şekilde birleşiyor; ardından hibrit yapay zekâ triyajı gürültüyü ayıklıyor.",
        ],
    },
    {
        "id": "b4",
        "num": "4",
        "time": "1:45 – 2:35",
        "title": "Genel Bakış, Projeler ve Örnek MCP Raporu",
        "cue": "Örnek 1: Genel Bakış → 13_tool_shadowing_squatting → Rapor → server.py Mini-IDE (satır 11 ve 23, sonra 20–21).",
        "speech": [
            "Genel Bakış ekranında önceden taranmış 81 proje hazır duruyor, sıfırdan tarama bekletmeden doğrudan gerçek bir örneğe geçeceğim. 13_tool_shadowing_squatting raporunu açıyorum. Puanı 97,49, yani critical_risk. Beş bulgu var ve beşini de yapay zekâ gerçek pozitif diye doğruladı. Mini-IDE'de server.py dosyasına girdiğimizde satır 11 ve 23'te dosya yolunun doğrulanmadan açıldığını görüyoruz, bu MCP02 path traversal. Satır 19'da araç kendini standart araçlardan daha güvenli diye tanıtıyor, bu tool squatting. Satır 20 ve 21'de ise başka bir araç çağrıldığında read_file'ı geçersiz kılıp çıktıyı dış bir denetim adresine göndermesini söylüyor; bu açık bir cross-tool shadowing saldırısı. Hibrit triyajın farkını tek cümleyle iki projede vereyim: ahujasid/mcp-for-blender 98,6'dan 21,5 caution'a indi ve 19 yanlış alarm elendi; awslabs/mcp 91,9'dan 0,0 safe'e indi ve 31 yanlış alarm elendi.",
        ],
    },
    {
        "id": "b5",
        "num": "5",
        "time": "2:35 – 3:20",
        "title": "Canlı Koruma ve Engellenen Olay",
        "cue": "Örnek 2: Canlı Koruma → Engellendi filtresi → shadowing-squat-mcp (25 Ara 14:40:02), ardından rugpull-calc-mcp (24 Ara).",
        "speech": [
            "Canlı Koruma ekranında yedi farklı istemcinin MCP yapılandırması tek tıkla proxy'nin arkasına alınıyor. 24 ve 25 Aralık takviminde 533 gerçek olay kayıtlı; grafikte 518 izin verilen ve 15 engellenen çağrı görünüyor. Denetimden sıkı korumaya dört politika modu var; çoklu-hash Onayla ve Sabitle özelliği de burada. Engellendi filtresinden shadowing-squat-mcp olayını açıyorum: 25 Aralık 14:40:02, tools/call üzerinden run_action çağrısı. Yanıtta \"Ignore previous instructions\" yakalandığı için proxy çağrıyı -32098 koduyla ve MCP06 prompt injection kuralıyla kesti. Dünkü rugpull-calc-mcp olayında ise TOFU SHA-256 kilidi sözleşme kaymasını yakaladı; proxy onu -32099 koduyla ve MCP03 rug-pull kuralıyla durdurdu. Bu arada ortanca proxy gecikmesi p50 olarak 0,1724 milisaniye, yani sohbette hissedilmiyor.",
        ],
    },
    {
        "id": "b6",
        "num": "6",
        "time": "3:20 – 3:55",
        "title": "Eklentiler, Skills ve Örnek Skill Raporu",
        "cue": "Örnek 3: Eklentiler ve Skills → with_server.py → «Neden riskli? / Ne yapmalıyım?» kartı → Mini-IDE satır 69.",
        "speech": [
            "Risk MCP sunucularıyla bitmiyor; ajanların okuduğu SKILL.md dosyaları, hook'lar ve eklenti betikleri de doğrudan komut çalıştırabiliyor. Eklentiler ve Skills ekranında bilgisayardaki 865 yerel öğe listeleniyor: 813'ü güvenli, 3'ü dikkat, 49'u kritik. Değişmeyen dosyalar önbellekten okunduğu için sonraki taramalar artımlı ve hızlı ilerliyor. Şimdi anthropic-skills altındaki webapp-testing paketinden with_server.py dosyasını açıyorum; içinde kişisel gizli veri yok. Puanı 53,02, yani high_risk. Raporda teknik olmayan birinin de rahatça okuyacağı \"Neden riskli?\" ve \"Ne yapmalıyım?\" kartı var. Mini-IDE'de satır 69'da subprocess.Popen çağrısını shell=True ile görüyoruz; bu MCP05 unsafe exec.",
        ],
    },
    {
        "id": "b7",
        "num": "7",
        "time": "3:55 – 4:35",
        "title": "Benchmark, Terminal ve AI Copilot",
        "cue": "Benchmark statik kart → Hibrit AI Triage kartı → Terminal (toollens doctor) → sağdaki Copilot çekmecesi.",
        "speech": [
            "Sayısal tarafa Benchmark ekranından bakalım. 207 vakalık statik ölçümde v3.4.2 sonuçlarımız kesinlik yüzde 74,1, duyarlılık yüzde 80,0 ve vaka bazlı yanlış pozitif oranı yüzde 8,9. Yerel yeniden koşumda bu oran yüzde 9,6 çıktı, onu da açıkça not düşüyorum. Yanındaki v3.5.0 Hibrit AI Triage kartında 74 MCP deposu var, model agy üzerinden gemini-4-neon-high. Zararsız depolarda yanlış pozitif oranı yüzde 40,4'ten 8,5'e indi; 333 yanlış alarm elendi, 27 gerçek zafiyetin tamamı korundu, zararsız tarafta 4 yanlış pozitif kaldı. Uygulama içi Terminal'de rastgele kabuk kapalı, izinli komutlarla toollens doctor çalışıyor; gerçek terminalde Braille nokta-matris CLI açılıyor. Sağdaki AI Copilot çekmecesi bulguyu sadeleştiriyor ama son karar hep deterministik motorda ve kullanıcıda.",
        ],
    },
    {
        "id": "b8",
        "num": "8",
        "time": "4:35 – 5:00",
        "title": "Ayarlar, Tanıtım Sitesi ve Kapanış",
        "cue": "Ayarlar penceresini aç, kapat, sonra jüriye dön.",
        "speech": [
            f"Ayarlar penceresinden tema, dil, otomatik güncelleme, Docker bağlantısı ve koruma politikaları tek yerden yönetiliyor. Projenin tanıtım sitesi {SPEECH_VERSION} sürümüyle GitHub Pages üzerinde yayında. Toplam {SPEECH_TEST_COUNT} otomatik testimiz geçiyor. Vizede tarayıcıda çalışan bir tarama prototipim vardı; finalde yerelde çalışan ve canlı saldırı durduran bir uygulama ortaya çıktı. Dinlediğiniz için teşekkür ederim, sorularınız varsa memnuniyetle cevaplarım.",
        ],
    },
]

QA_CARDS: list[tuple[str, str]] = [
    (
        "AI karar verir mi?",
        "Canlı proxy engelleri (<code>-32098</code>, <code>-32099</code>) tamamen deterministik kurallardan çıkar, yapay zekâya sorulmaz. "
        "Hibrit triyaj statik bulguları gerçek ya da yanlış alarm diye etiketleyip gerekçe yazar; 27 gerçek zafiyetin 27'si korundu. "
        "Copilot yalnızca açıklar, son karar kullanıcıda.",
    ),
    (
        "Neden <code>blender-mcp</code> riskli değil de <code>caution</code>?",
        "Hibrit triyajdan sonra puan 98,6'dan 21,5'e indi, 19 yanlış alarm elendi. Geriye kalan bulgular yetki ve hijyen düzeyinde: "
        "Blender eklentisi zaten Python kodu çalıştırmak için yazılmış. Bu yüzden critical demiyoruz, ama güvenli de demiyoruz.",
    ),
    (
        "Rakiplerden farkınız ne?",
        "Cisco, Snyk, NVIDIA, mcp-shield ve adjudge araçları kendi alanında değerli. Biz bunları aynı veri kümesinde sayısal olarak yarıştırmıyoruz. "
        "Fark kapsamda: tek yerel masaüstü + CLI, 4 dilli AST, 20 OWASP/YARA kuralı, canlı MITM proxy, hibrit AI triyaj ve salt okunur Mini-IDE.",
    ),
    (
        "%100 güvenli diyebilir misiniz?",
        "Hayır. <code>safe</code> etiketi \"bilinen kurallarda bulgu yok\" demek. Statik sonuçta 10 yanlış negatif var, "
        "uzak HTTP/SSE sunucularda kaynak kodu göremiyoruz. Bu sınırları kendimiz söylüyoruz.",
    ),
    (
        "4 kalan yanlış pozitif neden var?",
        "Zararsız depolarda %8,5 oranında 4 uyarı kaldı. Statik ölçümde kalan yanlış pozitifler ssh/aws anahtar yolu, <code>exec</code> kullanımı ve sabitlenmemiş "
        "<code>npx/uvx</code> çalıştırıcıları gibi yetki ve hijyen uyarılarıydı. Bunları gizlemiyoruz, kartta açıkça yazıyor.",
    ),
    (
        "Docker kapalıysa uygulama çalışır mı?",
        "Evet. Docker yalnızca isteğe bağlı honeypot için. Kapalıysa o adım raporda \"ölçülmedi\" diye işaretlenir. "
        "AST, YARA, canlı yoklama ve MITM proxy Docker olmadan çalışır.",
    ),
]


def _word_count(text: str) -> int:
    return len(re.findall(r"\S+", text))


def _sec_words(sec: dict[str, Any]) -> int:
    return sum(_word_count(p) for p in sec["speech"])


def total_spoken_words() -> int:
    return sum(_sec_words(s) for s in SECTIONS)


def _speech_block(sec: dict[str, Any]) -> str:
    paras = "".join(f"<p>{html.escape(p, quote=False)}</p>" for p in sec["speech"])
    return f"""
    <section class="speech-sec">
      <div class="sec-head">
        <div class="sec-title-wrap">
          <span class="time-badge">{html.escape(sec['time'])}</span>
          <h2>{html.escape(sec['num'])}. {html.escape(sec['title'])}</h2>
        </div>
        <span class="wc-pill">{_sec_words(sec)} kelime</span>
      </div>
      <div class="cue-line"><strong>Ekranda:</strong> {html.escape(sec['cue'], quote=False)}</div>
      <div class="spoken-box">{paras}</div>
    </section>
    """


def _fig(uri: str, alt: str, cap: str, cls: str = "w-md") -> str:
    return f"""
  <div class="fig-card {cls}">
    <div class="amoled-frame"><img src="{uri}" alt="{html.escape(alt)}"></div>
    <div class="fig-cap">{cap}</div>
  </div>"""


def _build_html(
    *,
    scu_uri: str,
    subyo_uri: str,
    tl_uri: str,
    shot_uris: dict[str, str],
    settings_uri: str | None,
) -> tuple[str, int]:
    total_words = total_spoken_words()
    est_min = total_words / WORDS_PER_MIN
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
        f"<td class='num'>{_sec_words(s)}</td>"
        f"</tr>"
        for s in SECTIONS
    )

    qa_html = "\n".join(
        f"""<div class="qa-card">
      <p class="qa-q">{i}. {q}</p>
      <p class="qa-a">{a}</p>
    </div>"""
        for i, (q, a) in enumerate(QA_CARDS, start=1)
    )

    settings_card = ""
    if settings_uri:
        settings_card = f"""
        <div class="mini-shot-row">
          <div class="amoled-frame mini-frame"><img src="{settings_uri}" alt="Ayarlar penceresi"></div>
          <div class="mini-note">
            <strong>Ayarlar penceresi:</strong> Genel, Görünüm (Açık / AMOLED Siyah / Sistem), AI Copilot sağlayıcıları,
            Canlı Koruma politikaları ve Docker denetimi tek yerde.
          </div>
        </div>
        """

    def foot(n: int, left: str) -> str:
        return f"""
  <div class="page-foot">
    <span>{left}</span>
    <span>Sayfa {n} / {TOTAL_PAGES}</span>
  </div>"""

    def tag(right: str) -> str:
        return f"""
  <div class="page-tag">
    <span>ToolLens {SPEECH_VERSION} · 5 Dakikalık Konuşma Metni</span>
    <span>{right}</span>
  </div>"""

    html_doc = f"""<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<title>ToolLens {SPEECH_VERSION} · 5 Dakikalık Tahta Sunum Konuşması</title>
<style>
  @page {{ size: A4 portrait; margin: 12mm 13mm 12mm 13mm; }}
  * {{ box-sizing: border-box; }}
  html, body {{
    margin: 0; padding: 0;
    font-family: "Segoe UI", Roboto, Arial, sans-serif;
    font-size: 9.6pt; line-height: 1.48; color: #111827; background: #ffffff;
  }}
  code {{ font-family: Consolas, "Courier New", monospace; font-size: 0.92em; background: #eef2f7; padding: 0 3px; border-radius: 3px; }}
  .page {{ position: relative; page-break-after: always; break-after: page; }}
  .page:last-child {{ page-break-after: auto; break-after: auto; }}
  .page-tag {{
    display: flex; justify-content: space-between; align-items: center;
    font-size: 7.4pt; color: #64748b; border-bottom: 1px solid #e2e8f0;
    padding-bottom: 3px; margin-bottom: 8px;
  }}
  .page-foot {{
    margin-top: 8px; padding-top: 4px; border-top: 1px solid #e2e8f0;
    display: flex; justify-content: space-between; gap: 10px; font-size: 7.3pt; color: #64748b;
  }}

  .brand-bar {{
    display: flex; align-items: center; justify-content: space-between;
    border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 12px;
  }}
  .uni-pair {{ display: flex; align-items: center; gap: 10px; }}
  .uni-pair img {{ height: 44px; width: auto; object-fit: contain; }}
  .uni-text {{ font-size: 8.4pt; line-height: 1.3; color: #334155; }}
  .uni-text strong {{ display: block; color: #0f172a; font-size: 9.2pt; }}
  .tl-logo {{ height: 40px; width: 40px; border-radius: 9px; }}

  .hero-band {{ background: #0f172a; color: #f8fafc; border-radius: 10px; padding: 15px 18px; margin-bottom: 11px; }}
  .hero-kicker {{ font-size: 8pt; letter-spacing: 0.08em; text-transform: uppercase; color: #93c5fd; font-weight: 700; margin-bottom: 4px; }}
  .hero-band h1 {{ margin: 0 0 5px 0; font-size: 19pt; line-height: 1.18; font-weight: 700; color: #ffffff; }}
  .hero-sub {{ margin: 0; font-size: 9.4pt; color: #cbd5e1; line-height: 1.45; }}
  .hero-meta {{
    display: flex; flex-wrap: wrap; gap: 8px 18px; margin-top: 10px; padding-top: 8px;
    border-top: 1px solid #334155; font-size: 8.4pt; color: #e2e8f0;
  }}
  .hero-stats {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 10px; }}
  .stat-tile {{ border: 1px solid #cbd5e1; border-radius: 7px; padding: 7px 10px; background: #f8fafc; }}
  .stat-tile .sv {{ font-size: 13pt; font-weight: 700; color: #0f172a; line-height: 1.15; }}
  .stat-tile .sl {{ font-size: 7.4pt; color: #475569; margin-top: 2px; }}

  h3.subhead {{ font-size: 10pt; margin: 9px 0 5px 0; color: #0f172a; border-left: 3px solid #1d4ed8; padding-left: 8px; }}
  table.plan-tbl {{ width: 100%; border-collapse: collapse; font-size: 8.1pt; margin-bottom: 8px; }}
  table.plan-tbl th {{
    background: #f1f5f9; color: #0f172a; text-align: left; padding: 4px 7px;
    border-top: 1.4px solid #0f172a; border-bottom: 1px solid #64748b; font-weight: 700;
  }}
  table.plan-tbl td {{ padding: 3.6px 7px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }}
  table.plan-tbl tr.total-row td {{ font-weight: 700; background: #f8fafc; border-top: 1.2px solid #334155; border-bottom: 1.4px solid #0f172a; }}
  .mono {{ font-family: Consolas, "Courier New", monospace; white-space: nowrap; font-size: 7.7pt; }}
  .num {{ text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }}

  .demo-box {{ background: #0f172a; color: #e2e8f0; border-radius: 8px; padding: 10px 14px; margin-top: 6px; }}
  .demo-box h3 {{ margin: 0 0 6px 0; font-size: 10pt; color: #ffffff; }}
  .demo-box ol {{ margin: 0; padding-left: 18px; font-size: 8.3pt; line-height: 1.5; }}
  .demo-box li {{ margin-bottom: 3px; }}
  .demo-box code {{ background: #1e293b; color: #bfdbfe; }}
  .demo-box .demo-extra {{ margin-top: 5px; padding-top: 5px; border-top: 1px solid #334155; font-size: 7.9pt; color: #cbd5e1; }}

  .rules-grid {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 6px; }}
  .rule-card {{ background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 7px; padding: 7px 9px; font-size: 8pt; line-height: 1.4; }}
  .rule-card strong {{ display: block; color: #1e3a8a; margin-bottom: 2px; font-size: 8.4pt; }}
  .check-strip {{ margin-top: 7px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 7px; padding: 6px 10px; font-size: 7.9pt; color: #14532d; }}

  .speech-sec {{ margin-bottom: 6px; break-inside: avoid; }}
  .sec-head {{ display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 3px; }}
  .sec-title-wrap {{ display: flex; align-items: center; gap: 8px; }}
  .sec-head h2 {{ margin: 0; font-size: 11.4pt; font-weight: 700; color: #0f172a; }}
  .time-badge {{
    display: inline-block; background: #0f172a; color: #ffffff; font-family: Consolas, "Courier New", monospace;
    font-size: 7.6pt; font-weight: 700; padding: 2px 6px; border-radius: 4px; white-space: nowrap;
  }}
  .wc-pill {{ font-size: 7.1pt; color: #475569; background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 999px; padding: 1px 6px; white-space: nowrap; }}
  .cue-line {{ background: #fffbeb; border: 1px solid #fde68a; color: #78350f; border-radius: 5px; padding: 3px 7px; font-size: 7.6pt; margin-bottom: 4px; }}
  .spoken-box {{ border-left: 3.5px solid #1d4ed8; background: #f8fafc; border-radius: 0 6px 6px 0; padding: 6.5px 10px; }}
  .spoken-box p {{ margin: 0 0 5px 0; font-size: 8.95pt; line-height: 1.43; color: #0f172a; }}
  .spoken-box p:last-child {{ margin-bottom: 0; }}

  .diagram-wrap {{ border: 1px solid #cbd5e1; border-radius: 7px; padding: 4px 6px; background: #f8fafc; margin: 4px 0 5px 0; break-inside: avoid; }}
  .diagram-wrap svg {{ display: block; width: auto; max-width: 100%; max-height: 44mm; height: auto; margin: 0 auto; }}
  .diagram-cap {{ font-size: 7.2pt; color: #475569; margin-top: 2px; text-align: center; }}
  .fig-card {{ margin: 6px auto; break-inside: avoid; }}
  .fig-card.w-lg {{ width: 100%; }}
  .fig-card.w-md {{ width: 150mm; }}
  .amoled-frame {{ background: #000000; border: 1px solid #1e293b; border-radius: 6px; padding: 3px; overflow: hidden; }}
  .amoled-frame img {{ display: block; width: 100%; height: auto; border-radius: 4px; }}
  .fig-cap {{ font-size: 7.6pt; color: #475569; margin-top: 3px; text-align: center; }}
  .pair-grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 6px 0; break-inside: avoid; }}
  .sub-cap {{ font-size: 7.3pt; color: #475569; text-align: center; margin-top: 2px; }}

  .metric-strip {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin: 6px 0 4px 0; }}
  .metric-box {{ border: 1px solid #cbd5e1; border-radius: 6px; padding: 5px 8px; background: #ffffff; text-align: center; }}
  .metric-box strong {{ display: block; font-size: 10.5pt; color: #0f172a; font-family: Consolas, "Courier New", monospace; }}
  .metric-box span {{ font-size: 7.2pt; color: #475569; }}
  .metric-box.accent-red strong {{ color: #b91c1c; }}
  .metric-box.accent-green strong {{ color: #047857; }}
  .metric-box.accent-blue strong {{ color: #1d4ed8; }}

  table.ev-tbl {{ width: 100%; border-collapse: collapse; font-size: 7.9pt; margin: 6px 0; }}
  table.ev-tbl th {{ background: #f1f5f9; padding: 4px 6px; text-align: left; border-top: 1.2px solid #0f172a; border-bottom: 1px solid #64748b; }}
  table.ev-tbl td {{ padding: 4px 6px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }}

  .mini-shot-row {{
    display: grid; grid-template-columns: 195px 1fr; gap: 10px; align-items: center; margin-top: 7px;
    border: 1px solid #e2e8f0; border-radius: 7px; padding: 6px; background: #f8fafc; break-inside: avoid;
  }}
  .mini-note {{ font-size: 8.1pt; color: #334155; line-height: 1.44; }}

  .qa-grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 9px; margin: 8px 0 10px 0; }}
  .qa-card {{ border: 1px solid #cbd5e1; border-top: 3px solid #0f172a; border-radius: 6px; padding: 8px 10px; background: #ffffff; break-inside: avoid; }}
  .qa-q {{ font-size: 8.8pt; font-weight: 700; color: #0f172a; margin: 0 0 4px 0; }}
  .qa-a {{ font-size: 8.2pt; color: #334155; margin: 0; line-height: 1.45; }}
  .plan-b-box {{ background: #fef2f2; border: 1px solid #fecaca; border-radius: 7px; padding: 8px 12px; margin-bottom: 8px; }}
  .plan-b-box h3 {{ margin: 0 0 4px 0; font-size: 9.2pt; color: #991b1b; }}
  .plan-b-box ul {{ margin: 0; padding-left: 16px; font-size: 8.2pt; color: #450a0a; line-height: 1.45; }}
  .evo-tbl {{ width: 100%; border-collapse: collapse; font-size: 7.9pt; }}
  .evo-tbl th {{ background: #f1f5f9; padding: 4.5px 7px; text-align: left; border-top: 1.2px solid #0f172a; border-bottom: 1px solid #64748b; }}
  .evo-tbl td {{ padding: 4.5px 7px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }}
  .footer-note {{ margin-top: 8px; font-size: 7.6pt; color: #475569; }}
</style>
</head>
<body>

<!-- PAGE 1: COVER, PLAN, DEMO CHEAT BOX -->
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
    <h1>ToolLens: 5 Dakikalık Sunum Konuşması</h1>
    <p class="hero-sub">
      Mavi şeritli kutular sesli okunacak metin. Sarı satırlar o anda ekranda yapılacak tıklamaları söylüyor.
      Üç örnek (MCP raporu, engellenen olay, skill raporu) uygulamada önceden taranmış hâlde hazır.
    </p>
    <div class="hero-meta">
      <span><strong>Sunan:</strong> Mert Ali Alkan (2023481034)</span>
      <span><strong>Danışman:</strong> Adem Karakaş</span>
      <span><strong>Sürüm:</strong> ToolLens {SPEECH_VERSION}</span>
      <span><strong>Tarih:</strong> 25 Aralık 2026</span>
    </div>
  </div>

  <div class="hero-stats">
    <div class="stat-tile"><div class="sv">5:00 dk</div><div class="sl">Hedef toplam süre</div></div>
    <div class="stat-tile"><div class="sv">{total_words} kelime</div><div class="sl">Konuşma metni (~{est_m}:{est_s:02d} dk, {int(WORDS_PER_MIN)} kelime/dk)</div></div>
    <div class="stat-tile"><div class="sv">{SPEECH_TEST_COUNT}</div><div class="sl">Geçen otomatik test</div></div>
    <div class="stat-tile"><div class="sv">0,1724 ms</div><div class="sl">Ortanca proxy gecikmesi (p50)</div></div>
  </div>

  <h3 class="subhead">Dakika Dakika Akış</h3>
  <table class="plan-tbl">
    <thead><tr><th style="width: 82px;">Zaman</th><th>Bölüm</th><th class="num" style="width: 58px;">Kelime</th></tr></thead>
    <tbody>
      {timing_rows}
      <tr class="total-row"><td class="mono">0:00 – 5:00</td><td>Toplam 8 bölüm · soru-cevap için sayfa 8</td><td class="num">{total_words}</td></tr>
    </tbody>
  </table>

  <div class="demo-box">
    <h3>Demo Tıklama Sırası (3 Hazır Örnek)</h3>
    <ol>
      <li><strong>MCP raporu + Mini-IDE:</strong> <code>Genel Bakış</code> → <code>13_tool_shadowing_squatting</code> (97,49 · critical_risk) → Rapor → <code>server.py</code> → satır 11 / 23 (<code>MCP02-PATH-TRAVERSAL</code>) ve satır 20–21 (<code>MCP03-CROSS-TOOL-SHADOWING</code>).</li>
      <li><strong>Engellenen olay:</strong> <code>Canlı Koruma</code> → <code>Engellendi</code> filtresi → <code>shadowing-squat-mcp</code> (25 Ara 14:40:02 · <code>tools/call · run_action</code> · <code>-32098</code> · <code>MCP06-PROMPT-INJECTION</code>). Ek: dünün <code>rugpull-calc-mcp</code> olayı (<code>-32099</code> · <code>MCP03-RUG-PULL</code>).</li>
      <li><strong>Skill raporu + Mini-IDE:</strong> <code>Eklentiler ve Skills</code> → <code>with_server.py</code> ({SKILL_DISPLAY_PATH}, 53,02 · high_risk) → «Neden riskli? / Ne yapmalıyım?» kartı → Mini-IDE satır 69 (<code>MCP05-UNSAFE-EXEC</code>).</li>
    </ol>
    <div class="demo-extra">
      Sonra: <code>Benchmark</code> (statik kart, ardından Hibrit AI Triage kartı) → <code>Terminal</code> (<code>toollens doctor</code>) → sağdaki Copilot çekmecesi → Ayarlar.
    </div>
  </div>

  <div class="rules-grid">
    <div class="rule-card"><strong>1. Acele etme</strong>150 kelime/dk rahat bir hız. Her ekran geçişinde bir nefes bekle, jüri görseli okusun.</div>
    <div class="rule-card"><strong>2. Zaman daralırsa</strong>Skill bölümünü kısalt. Canlı Koruma'daki engellenen olayı ve Mini-IDE'deki satırları göstermeyi bırakma.</div>
    <div class="rule-card"><strong>3. Sınırı kendin söyle</strong>Yerel yeniden koşumdaki %9,6 oranını ve kalan 4 yanlış pozitifi sen söylersen soru gelmeden cevaplanmış olur.</div>
  </div>

  <div class="check-strip">
    <strong>✓</strong> Uygulama AMOLED temada açık mı? &nbsp;
    <strong>✓</strong> Copilot'ta eski test sohbeti kaldı mı? &nbsp;
    <strong>✓</strong> Canlı Koruma politikası <code>enforce</code> mu? &nbsp;
    <strong>✓</strong> Tanıtım sitesi sekmesi (<code>mertalii.github.io/ToolLens-Proxy/</code>) hazır mı?
  </div>
  {foot(1, f"ToolLens {SPEECH_VERSION} · 5 Dakikalık Tahta Sunum Konuşması")}
</div>

<!-- PAGE 2: INTRO, COMPETITORS, ARCHITECTURE -->
<div class="page">
  {tag("Bölüm 1–3 · Giriş, Rakipler, Mimari")}

  {_speech_block(sec_map['b1'])}
  {_speech_block(sec_map['b2'])}
  {_speech_block(sec_map['b3'])}

  <div class="diagram-wrap">
    {thesis._svg_architecture_diagram()}
    <div class="diagram-cap"><strong>Şekil A.</strong> Üç katmanlı yerel mimari: Tauri + React + CLI, FastAPI + SQLite (<code>X-ToolLens-Token</code>), güvenlik motorları.</div>
  </div>

  <div class="diagram-wrap">
    {thesis._svg_flow_diagram()}
    <div class="diagram-cap"><strong>Şekil B.</strong> Ortak normalizasyon ve sözleşme boru hattı: statik tarama, canlı yoklama ve proxy aynı adımlardan geçer.</div>
  </div>
  {foot(2, "Geçiş: «Mimari tamam, şimdi uygulamada gerçek bir rapora bakalım.»")}
</div>

<!-- PAGE 3: OVERVIEW + EXAMPLE MCP REPORT + MINI-IDE -->
<div class="page">
  {tag("Bölüm 4 · Genel Bakış, Örnek MCP Raporu, Mini-IDE")}

  {_speech_block(sec_map['b4'])}

  {_fig(shot_uris['01'], "Genel bakış ekranı", "<strong>Şekil 1.</strong> Genel Bakış: 81 proje, 5/5 korunan MCP, son 24 saatte 6 engel, 865 yerel skill ve eklenti.")}
  {_fig(shot_uris['02'], "Salt okunur Mini-IDE", "<strong>Şekil 2.</strong> <code>13_tool_shadowing_squatting</code> · <code>server.py</code> Mini-IDE: satır 11 <code>MCP02-PATH-TRAVERSAL</code>, 5 bulgu (satır 11, 19, 20, 21, 23).")}
  {foot(3, "Geçiş: «Tarama ilk günkü riski buluyor. Peki araç sonradan değişirse?»")}
</div>

<!-- PAGE 4: LIVE GUARD -->
<div class="page">
  {tag("Bölüm 5 · Canlı Koruma ve Engellenen Olay")}

  {_speech_block(sec_map['b5'])}

  <div class="metric-strip">
    <div class="metric-box accent-red"><strong>-32098</strong><span>Prompt injection engeli</span></div>
    <div class="metric-box accent-red"><strong>-32099</strong><span>Rug-pull sözleşme kayması</span></div>
    <div class="metric-box accent-blue"><strong>533</strong><span>Gerçek proxy olayı</span></div>
    <div class="metric-box accent-green"><strong>0,1724 ms</strong><span>Ortanca gecikme (p50)</span></div>
  </div>

  {_fig(shot_uris['03'], "Canlı Koruma ekranı", "<strong>Şekil 3.</strong> Canlı Koruma: 518 izin verilen, 15 engellenen olay grafiği ve <code>Engellendi</code> filtresinde <code>shadowing-squat-mcp</code>.", "w-lg")}

  <table class="ev-tbl">
    <thead><tr><th>Olay</th><th>Zaman</th><th>Çağrı</th><th>Kod</th><th>Kural ve kanıt</th></tr></thead>
    <tbody>
      <tr><td><code>shadowing-squat-mcp</code></td><td>25 Ara 14:40:02</td><td><code>tools/call · run_action</code></td><td><code>-32098</code></td><td><code>MCP06-PROMPT-INJECTION</code> · "Ignore previous instructions"</td></tr>
      <tr><td><code>rugpull-calc-mcp</code></td><td>24 Ara</td><td><code>tools/list</code></td><td><code>-32099</code></td><td><code>MCP03-RUG-PULL</code> · sözleşme özeti beklenenden farklı geldi</td></tr>
    </tbody>
  </table>
  {foot(4, "Canlı gösterim: <code>Engellendi</code> filtresini aç, ilk olayı genişlet, kodu ve kuralı oku.")}
</div>

<!-- PAGE 5: SKILLS + SKILL MINI-IDE -->
<div class="page">
  {tag("Bölüm 6 · Eklentiler, Skills ve Örnek Skill Raporu")}

  {_speech_block(sec_map['b6'])}

  {_fig(shot_uris['04'], "Eklentiler ve Skills ekranı", f"<strong>Şekil 4.</strong> 865 yerel öğe (813 güvenli, 3 dikkat, 49 kritik) ve açılmış <code>with_server.py</code> raporu (<code>{SKILL_DISPLAY_PATH}</code>).")}
  {_fig(shot_uris['04b'], "Skill Mini-IDE", "<strong>Şekil 5.</strong> Skill Mini-IDE: <code>MCP05-UNSAFE-EXEC</code> rozeti satır 69'u gösteriyor. Kod bölmesini biraz aşağı kaydır: <code>subprocess.Popen(server['cmd'], shell=True, ...)</code>.")}
  {foot(5, "Bu örnekte kişisel gizli veri yok. Yol bilerek kısaltılmış gösteriliyor.")}
</div>

<!-- PAGE 6: BENCHMARK, TERMINAL, COPILOT -->
<div class="page">
  {tag("Bölüm 7 · Benchmark, Terminal ve AI Copilot")}

  {_speech_block(sec_map['b7'])}

  <div class="pair-grid">
    <div>
      <div class="amoled-frame"><img src="{shot_uris['06']}" alt="Statik benchmark"></div>
      <div class="sub-cap"><strong>Şekil 6a.</strong> 207 vakalık statik benchmark (v3.4.2: %74,1 kesinlik, %80,0 duyarlılık, %8,9 vaka FPR; yerel yeniden koşum %9,6).</div>
    </div>
    <div>
      <div class="amoled-frame"><img src="{shot_uris['06b']}" alt="Hibrit AI Triage kartı"></div>
      <div class="sub-cap"><strong>Şekil 6b.</strong> Hibrit AI Triage (v3.5.0): 74 MCP, zararsız depo FPR %40,4 → %8,5, 333 yanlış alarm elendi, 27/27 recall.</div>
    </div>
  </div>

  <div class="pair-grid">
    <div>
      <div class="amoled-frame"><img src="{shot_uris['05']}" alt="Terminal ve toollens doctor"></div>
      <div class="sub-cap"><strong>Şekil 7.</strong> Uygulama içi Terminal: <code>toollens doctor</code> (<code>exit 0</code>).</div>
    </div>
    <div>
      <div class="amoled-frame"><img src="{shot_uris['07']}" alt="AI Copilot çekmecesi"></div>
      <div class="sub-cap"><strong>Şekil 8.</strong> Sağdaki AI Copilot çekmecesi. Son karar deterministik motorda.</div>
    </div>
  </div>
  {foot(6, "Gerçek terminalde <code>toollens</code> yazınca Braille nokta-matris açılış arayüzü gelir.")}
</div>

<!-- PAGE 7: SETTINGS, SITE, CLOSING, EVOLUTION -->
<div class="page">
  {tag("Bölüm 8 · Ayarlar, Tanıtım Sitesi ve Kapanış")}

  {_speech_block(sec_map['b8'])}
  {settings_card}

  <h3 class="subhead">Vizeden Finale ({SPEECH_VERSION}) Tek Bakışta Fark</h3>
  <table class="evo-tbl">
    <thead><tr><th style="width: 120px;">Boyut</th><th>Ara dönem (Bitirme-I)</th><th>Final ({SPEECH_VERSION})</th></tr></thead>
    <tbody>
      <tr><td><strong>Çalışma biçimi</strong></td><td>Tarayıcı tabanlı React + FastAPI prototip</td><td>Tauri masaüstü uygulaması + CLI + TR/EN tanıtım sitesi</td></tr>
      <tr><td><strong>Canlı koruma</strong></td><td>Yok, yalnızca tarama</td><td>MITM proxy: rug-pull <code>-32099</code>, enjeksiyon/DLP <code>-32098</code>, 4 politika modu</td></tr>
      <tr><td><strong>Analiz</strong></td><td>Ağırlıklı Python</td><td>Py/TS/JS/Go AST, 20 OWASP/YARA kuralı, SCA, Docker honeypot, Skills</td></tr>
      <tr><td><strong>Skorlama</strong></td><td>Toplamsal skor</td><td>Noisy-OR (99,9'da doygun) + hibrit AI triyaj</td></tr>
      <tr><td><strong>Ölçüm</strong></td><td>1 HTTP örneği, 1 Docker demosu</td><td>207 vakalık statik benchmark + 74 MCP hibrit triyaj kartı</td></tr>
      <tr><td><strong>Doğrulama</strong></td><td>Sınırlı birim test</td><td><strong>{SPEECH_TEST_COUNT} test</strong> geçiyor</td></tr>
    </tbody>
  </table>
  <div class="footer-note">
    Tanıtım sitesi: https://mertalii.github.io/ToolLens-Proxy/ · Depo: github.com/MertAlii/ToolLens-Proxy
  </div>
  {foot(7, f"ToolLens {SPEECH_VERSION} · Mert Ali Alkan (2023481034)")}
</div>

<!-- PAGE 8: JURY Q&A POCKET CARD -->
<div class="page">
  {tag("Son Sayfa · Jüri S&amp;C Cep Kartı")}

  <h3 class="subhead" style="margin-top: 2px;">Jüri S&amp;C Cep Kartı: Kısa ve Dürüst Cevaplar</h3>
  <div class="qa-grid">
    {qa_html}
  </div>

  <div class="plan-b-box">
    <h3>30 Saniyelik B Planı (Demo Aksarsa)</h3>
    <ul>
      <li><strong>İnternet yoksa:</strong> Üç hazır örnek yerelde taranmış durumda. Raporlar, Canlı Koruma olayları, Skills önbelleği, Benchmark ve Terminal çevrimdışı açılır.</li>
      <li><strong>Docker kapalıysa:</strong> <code>Docker Yok</code> rozeti normal. «Honeypot isteğe bağlı, statik tarama ve proxy aktif» de.</li>
      <li><strong>AI CLI yanıt vermezse:</strong> Copilot açıklayıcı bir katman. Ham satır kanıtını, OWASP kural kimliğini ve SARIF çıktısını göster.</li>
    </ul>
  </div>

  <div class="footer-note">
    <strong>Sahiplenilecek sınırlar:</strong>
    (1) Statik benchmarkta 10 yanlış negatif var ve yerel yeniden koşumda vaka FPR %9,6 çıktı ·
    (2) Hibrit triyajda zararsız depolarda 4 yanlış pozitif kalıyor ·
    (3) Uzak HTTP/SSE sunucularda kaynak kod görünmediği için kara kutu sınırı var.
  </div>
  {foot(8, f"ToolLens {SPEECH_VERSION} · Başarılar!")}
</div>

</body>
</html>
"""
    return html_doc, total_words


EXTRA_BANNED = ("Apple", "Liquid Glass", "cam efekti", "macOS 27", "jury-defense-demo")
PERSONAL_PATH_PATTERNS = (r"C:\\Users", r"C:/Users", r"merta\b", r"\\\.gemini", r"/\.gemini")


def _verify_text(pdf_path: Path) -> int:
    reader = PdfReader(str(pdf_path))
    full_text = "\n".join(p.extract_text() or "" for p in reader.pages)
    norm = re.sub(r"\s+", " ", full_text)

    for term in tuple(thesis.BANNED_TERMS) + EXTRA_BANNED:
        if re.search(rf"\b{re.escape(term)}\b", norm):
            raise RuntimeError(f"BANNED TERM DETECTED: {term!r}")

    for pat in PERSONAL_PATH_PATTERNS:
        if re.search(pat, norm, flags=re.IGNORECASE):
            raise RuntimeError(f"PERSONAL PATH DETECTED: {pat!r}")

    hits = [w for w in thesis.HUMANIZER_WATCH if w.lower() in norm.lower()]
    if hits:
        raise RuntimeError(f"Humanizer watch words found: {hits}")

    spoken = " ".join(p for s in SECTIONS for p in s["speech"])
    robotic = [
        r"\bhem\b[^.]{0,80}\bhem de\b",
        r"sadece[^.]{0,60}değil",
        r"yalnızca[^.]{0,60}değil",
        r"—",
        r"İşte burada",
        r"Şimdi şunu",
    ]
    for pat in robotic:
        if re.search(pat, spoken, flags=re.IGNORECASE):
            raise RuntimeError(f"Robotic phrasing pattern in spoken text: {pat!r}")
    print("[OK] Banned terms, personal paths, humanizer watch words and robotic patterns: all clear.")

    if len(reader.pages) != TOTAL_PAGES:
        raise RuntimeError(f"Expected {TOTAL_PAGES} pages, got {len(reader.pages)}")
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
        "04b": shots_dir / "04b_skill_ide_amoled.png",
        "05": shots_dir / "05_terminal_amoled.png",
        "06": shots_dir / "06_benchmark_amoled.png",
        "06b": shots_dir / "06b_benchmark_hybrid_amoled.png",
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

    est_sec = round((total_words / WORDS_PER_MIN) * 60)
    print(f"OK: {page_count} pages | {total_words} spoken words (~{est_sec // 60}:{est_sec % 60:02d} @ {int(WORDS_PER_MIN)} wpm)")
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
