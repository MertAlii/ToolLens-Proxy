"""Reproducible generator for the ToolLens 5-minute illustrated whiteboard speech PDF.

Produces a printable 8-page A4 Turkish speaker script for a 5-minute live defense:
11 individual timed slide cards synced 1:1 with the dark AMOLED 11+1 slide deck
(Slayt 1..Slayt 11) plus a Slayt 12 (Yedek) jury Q&A pocket card on Page 8.
Also exports pure spoken Turkish presenter notes (no bullets, cues, or durations)
in ppt-master format (`# 01_cover` .. `# 12_backup_qa` separated by `---`).

Usage:
    python scripts/build_presentation_speech_pdf.py --shots-dir docs/assets/thesis-shots
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import html
import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any

from pypdf import PdfReader

REPO_ROOT = Path(__file__).resolve().parents[1]
SCU_LOGO_HD = REPO_ROOT / "docs" / "assets" / "scu_logo_hd.png"
SUBYO_LOGO_HD = REPO_ROOT / "docs" / "assets" / "subyo_logo_hd.png"
TOOLLENS_LOGO = REPO_ROOT / "frontend" / "public" / "toollens-logo.png"
LIVE_SNAPSHOT_JSON = REPO_ROOT / "docs" / "benchmarks" / "v3.5.1-live-snapshot.json"

OUT_DOCS_PDF = REPO_ROOT / "docs" / "ToolLens-5dk-Sunum-Konusmasi.pdf"
DEFAULT_SHOTS_DIR = REPO_ROOT / "docs" / "assets" / "thesis-shots"
DEFAULT_BUILD_DIR = Path(tempfile.gettempdir()) / "toollens_speech_pdf"

SPEECH_VERSION = "v3.5.1"
SPEECH_TEST_COUNT = 246
TOTAL_PAGES = 8
WORDS_PER_MIN = 150.0
MIN_SPOKEN_WORDS = 680
MAX_SPOKEN_WORDS = 730

BANNED_TERMS = (
    "Apple",
    "Apple Liquid Glass",
    "Liquid Glass",
    "cam efekti",
    "macOS 27",
    "jury-defense-demo",
    "strictly monotonic",
    "kesin monoton",
)

HUMANIZER_WATCH = (
    "sadece bununla kalmayıp",
    "sadece değil aynı zamanda",
    "temelinde",
    "özünde",
    "çığır açıcı",
    "güçlü ekosistem",
    "kusursuz",
    "mükemmel",
    "bütüncül",
    "hayati önem",
)

PERSONAL_PATH_PATTERNS = (
    r"C:\\Users",
    r"C:/Users",
    r"\bmerta\b",
    r"\\\.gemini",
    r"/\.gemini",
)

STALE_PATTERNS = (
    r"\bv3\.5\.0\b",
    r"\b533\b",
    r"\b518\b",
    r"15\s+engellenen",
    r"13_tool_shadowing_squatting",
    r"Yol bilerek kısaltılmış",
    r"Şekil A",
    r"Şekil B",
    r"Slayt 3 & 4",
    r"Slayt 5 & 6",
    r"Slayt 9 & 10",
)


def _file_to_data_uri(path: Path, mime: str = "image/png") -> str:
    data = path.read_bytes()
    return f"data:{mime};base64,{base64.b64encode(data).decode('ascii')}"


def _load_official_hd_logos() -> tuple[Path, Path]:
    for logo in (SCU_LOGO_HD, SUBYO_LOGO_HD):
        if not logo.is_file():
            raise FileNotFoundError(f"Missing official logo: {logo}")
    return SCU_LOGO_HD, SUBYO_LOGO_HD


def _find_browser_exe() -> Path:
    for name in ("msedge", "chrome", "chromium", "google-chrome"):
        found = shutil.which(name)
        if found:
            return Path(found)
    candidates = [
        Path(os.environ.get("PROGRAMFILES(X86)", r"C:\Program Files (x86)"))
        / "Microsoft" / "Edge" / "Application" / "msedge.exe",
        Path(os.environ.get("PROGRAMFILES", r"C:\Program Files"))
        / "Microsoft" / "Edge" / "Application" / "msedge.exe",
        Path(os.environ.get("PROGRAMFILES", r"C:\Program Files"))
        / "Google" / "Chrome" / "Application" / "chrome.exe",
        Path(os.environ.get("LOCALAPPDATA", ""))
        / "Google" / "Chrome" / "Application" / "chrome.exe",
    ]
    for path in candidates:
        if path.is_file():
            return path
    raise FileNotFoundError(
        "No headless Chromium-based browser found (tried Edge, Chrome, Chromium)."
    )


def _render_pdf(html_path: Path, pdf_path: Path) -> None:
    browser_exe = _find_browser_exe()
    cmd = [
        str(browser_exe),
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--no-pdf-header-footer",
        f"--print-to-pdf={pdf_path}",
        html_path.resolve().as_uri(),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=90)
    if res.returncode != 0 or not pdf_path.is_file():
        raise RuntimeError(f"Browser PDF print failed ({res.returncode}): {res.stderr}")


def _load_live_snapshot(path: Path = LIVE_SNAPSHOT_JSON) -> dict[str, Any]:
    if not path.is_file():
        raise FileNotFoundError(f"Missing frozen live snapshot: {path}")
    data = json.loads(path.read_text(encoding="utf-8"))
    by_action = data["proxy_by_action"]
    allow = int(by_action["allow"])
    block = int(by_action["block"])
    pin_tofu = int(by_action["pin_tofu"])
    total = int(data["proxy_total"])
    if allow + block + pin_tofu != total:
        raise RuntimeError(
            f"Snapshot action sum mismatch: {allow}+{block}+{pin_tofu} != {total}"
        )

    lab = next(
        (m for m in data["neutral_lab_mcps"] if m["name"] == "appsecco/vulnerable-mcp-servers-lab"),
        None,
    )
    if lab is None:
        raise RuntimeError("Missing appsecco/vulnerable-mcp-servers-lab in live snapshot.")
    pt_finding = next(
        (f for f in lab["top_findings"] if f["rule_id"] == "MCP02-PATH-TRAVERSAL" and f["line"] == 209),
        None,
    )
    if pt_finding is None:
        raise RuntimeError("Missing line 209 MCP02-PATH-TRAVERSAL finding in appsecco lab.")

    events = data["top_blocked_events"]
    ev_shadow = next(
        (e for e in events if e["server_name"] == "shadowing-squat-mcp" and e["rule_id"] == "MCP06-PROMPT-INJECTION"),
        None,
    )
    ev_rugpull = next(
        (e for e in events if e["server_name"] == "rugpull-calc-mcp" and e["rule_id"] == "MCP03-RUG-PULL"),
        None,
    )
    ev_dyn = next(
        (e for e in events if e["server_name"] == "dyn-mcp" and e["rule_id"] == "MCP03-RUG-PULL"),
        None,
    )
    if not (ev_shadow and ev_rugpull and ev_dyn):
        raise RuntimeError("Expected blocked events (shadowing-squat-mcp, rugpull-calc-mcp, dyn-mcp) not found.")

    return {
        "projects_total": int(data["projects_total"]),
        "scans_total": int(data["scans_total"]),
        "proxy_total": total,
        "allow": allow,
        "block": block,
        "pin_tofu": pin_tofu,
        "allowed_plus_pin": allow + pin_tofu,
        "proxy_servers": int(data["proxy_servers"]),
        "lab": lab,
        "lab_score_tr": f"{float(lab['score']):.1f}".replace(".", ","),
        "lab_line": int(pt_finding["line"]),
        "lab_file": Path(pt_finding["location"]).name,
        "ev_shadow": ev_shadow,
        "ev_rugpull": ev_rugpull,
        "ev_dyn": ev_dyn,
    }


def _svg_mcp_three_layers_diagram() -> str:
    """Slayt 2–4 visual overview: MCP connection + ToolLens three-layer local defense."""
    return """
    <svg viewBox="0 0 740 142" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="MCP bağlantısı ve ToolLens üç koruma katmanı">
      <defs>
        <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569"/>
        </marker>
      </defs>
      <rect x="0" y="0" width="740" height="142" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>

      <rect x="14" y="24" width="122" height="72" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.2"/>
      <text x="75" y="45" text-anchor="middle" font-size="9.6" font-weight="700" fill="#0f172a">AI Asistanı</text>
      <text x="75" y="61" text-anchor="middle" font-size="7.9" fill="#475569">Cursor · Claude</text>
      <text x="75" y="74" text-anchor="middle" font-size="7.9" fill="#475569">VS Code · Codex</text>
      <text x="75" y="87" text-anchor="middle" font-size="7.6" fill="#64748b">7 yerel istemci</text>

      <line x1="136" y1="60" x2="158" y2="60" stroke="#475569" stroke-width="1.3" marker-end="url(#arr)" marker-start="url(#arr)"/>

      <rect x="160" y="12" width="420" height="96" rx="7" fill="#eff6ff" stroke="#1d4ed8" stroke-width="1.2"/>
      <text x="370" y="27" text-anchor="middle" font-size="8.6" font-weight="700" fill="#1e3a8a">TOOLLENS · TEK YEREL UYGULAMA (127.0.0.1 · ÜÇ KATMAN)</text>

      <rect x="172" y="35" width="126" height="63" rx="5" fill="#ffffff" stroke="#0f766e" stroke-width="1"/>
      <text x="235" y="51" text-anchor="middle" font-size="8.8" font-weight="700" fill="#134e4a">1. Önce Tara</text>
      <text x="235" y="65" text-anchor="middle" font-size="7.6" fill="#334155">4 dil Tree-sitter AST</text>
      <text x="235" y="77" text-anchor="middle" font-size="7.6" fill="#334155">20 OWASP &amp; YARA</text>
      <text x="235" y="89" text-anchor="middle" font-size="7.6" fill="#475569">Noisy-OR + Hibrit AI</text>

      <rect x="307" y="35" width="126" height="63" rx="5" fill="#ffffff" stroke="#b91c1c" stroke-width="1"/>
      <text x="370" y="51" text-anchor="middle" font-size="8.8" font-weight="700" fill="#7f1d1d">2. Canlı İzle</text>
      <text x="370" y="65" text-anchor="middle" font-size="7.6" fill="#334155">Yerel MITM Proxy</text>
      <text x="370" y="77" text-anchor="middle" font-size="7.6" fill="#334155">TOFU Pin (-32099)</text>
      <text x="370" y="89" text-anchor="middle" font-size="7.6" fill="#475569">Enjeksiyon / DLP (-32098)</text>

      <rect x="442" y="35" width="126" height="63" rx="5" fill="#ffffff" stroke="#b45309" stroke-width="1"/>
      <text x="505" y="51" text-anchor="middle" font-size="8.8" font-weight="700" fill="#78350f">3. İncele</text>
      <text x="505" y="65" text-anchor="middle" font-size="7.6" fill="#334155">Salt okunur Mini-IDE</text>
      <text x="505" y="77" text-anchor="middle" font-size="7.6" fill="#334155">Satır bazlı kod kanıtı</text>
      <text x="505" y="89" text-anchor="middle" font-size="7.6" fill="#475569">Copilot açıklama katmanı</text>

      <line x1="580" y1="60" x2="602" y2="60" stroke="#475569" stroke-width="1.3" marker-end="url(#arr)" marker-start="url(#arr)"/>

      <rect x="604" y="24" width="122" height="72" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.2"/>
      <text x="665" y="45" text-anchor="middle" font-size="9.6" font-weight="700" fill="#0f172a">MCP Sunucuları</text>
      <text x="665" y="61" text-anchor="middle" font-size="7.9" fill="#475569">Araçlar: dosya, kabuk,</text>
      <text x="665" y="74" text-anchor="middle" font-size="7.9" fill="#475569">veritabanı, web API</text>
      <text x="665" y="87" text-anchor="middle" font-size="7.6" fill="#64748b">+ Skills &amp; Hooks</text>

      <rect x="14" y="114" width="712" height="20" rx="4" fill="#e2e8f0" stroke="#94a3b8" stroke-width="0.8"/>
      <text x="370" y="127" text-anchor="middle" font-size="8.0" font-weight="600" fill="#1e293b">4 Risk: Araç Zehirlenmesi · Rug-Pull (Sonradan Değişim) · Gizli Talimat (Prompt Enjeksiyonu) · Yetki ve Veri Sızıntısı  →  İzin / Engel Kararı</text>
    </svg>
    """


def _build_sections(snap: dict[str, Any]) -> list[dict[str, Any]]:
    lab = snap["lab"]
    return [
        {
            "id": "s1",
            "note_id": "01_cover",
            "slide_header": "Slayt 1 · Kapak",
            "time": "0:00 – 0:15",
            "cue": "Slayt 1 (Kapak) açık dursun, jüriye bak. Uygulama arka planda koyu AMOLED temada hazır beklesin.",
            "speech": [
                "Merhaba hocam, hoş geldiniz. Bugün size bitirme projem ToolLens'i anlatacağım. Yapay zekâ asistanlarına bilgisayarımızdaki araçları güvenli biçimde nasıl bağlarız, bu soruya odaklandım. Beş dakikada önce MCP kavramını ve risklerini, ardından ToolLens'in ekranlarını ve gerçek ölçümlerini göstereceğim.",
            ],
        },
        {
            "id": "s2",
            "note_id": "02_mcp_nedir",
            "slide_header": "Slayt 2 · MCP Nedir?",
            "time": "0:15 – 0:45",
            "cue": "Slayt 2'deki üç kavram kartını (MCP, Sunucu, Araç) sırayla göstererek günlük Türkçe ile açıkla.",
            "speech": [
                "Kısaca MCP'den başlayayım. MCP, bir yapay zekâ asistanının bilgisayarımızdaki araçlara, dosyalara ve servislere bağlandığı ortak standarttır. Eskiden her uygulama için ayrı bir eklenti yazılırdı; MCP bunu tek bir priz gibi standart hale getirdi. Buradaki sunucu, asistanın konuştuğu ve işi arka planda yapan küçük yerel ya da uzak programdır. Araç ise bu sunucunun asistana sunduğu tek bir eylemdir; örneğin dosya okuma, komut çalıştırma ya da veritabanı sorgulama gibi.",
            ],
        },
        {
            "id": "s3",
            "note_id": "03_mcp_riskler",
            "slide_header": "Slayt 3 · MCP Neden Riskli?",
            "time": "0:45 – 1:15",
            "cue": "Slayt 3'teki dört risk kutusunu say; son cümlede izin ve engel kararını vurgula.",
            "speech": [
                "Bu bağlantı kolaylığı dört somut güvenlik riski getiriyor. Birincisi araç zehirlenmesi: aracın görünen açıklaması masum dururken arka plandaki kod zararlı işlem yapabilir. İkincisi rug-pull, yani sonradan değişim: ilk gün temiz olan sunucu ertesi gün tanımını sessizce değiştirebilir. Üçüncüsü gizli talimat, teknik adıyla prompt enjeksiyonu: dönen yanıtın içine gizlenen metin asistanı yönlendirebilir. Dördüncüsü yetki ve veri sızıntısı: gereksiz dosya veya gizli anahtar erişimi dışarı sızabilir. Bu yüzden her çağrıda net bir izin ya da engel kararı gerekiyor.",
            ],
        },
        {
            "id": "s4",
            "note_id": "04_toollens_cozum",
            "slide_header": "Slayt 4 · ToolLens: Tek Uygulama, Üç Katman",
            "time": "1:15 – 1:45",
            "cue": "Slayt 4'teki üç katman sütununu soldan sağa göster: Önce Tara, Canlı İzle, İncele.",
            "speech": [
                "ToolLens bu riskleri doğrudan kendi bilgisayarınızda kapatıyor; veriyi dışarı göndermeyen tek bir yerel masaüstü uygulaması ve komut satırı aracı. Çalışma mantığı üç katmana ayrılıyor. İlk katman Önce Tara: sunucuyu kurmadan kaynak kodunu dört dilde Tree-sitter AST, yirmi OWASP ve YARA kuralı ile Hibrit AI triyajından geçiriyor. İkinci katman Canlı İzle: asistanla sunucu arasına yerel bir proxy girip her mesajı anlık denetliyor. Üçüncü katman İncele: salt okunur Mini-IDE ve Copilot ile bulguyu satırında gösteriyor.",
            ],
        },
        {
            "id": "s5",
            "note_id": "05_overview",
            "slide_header": "Slayt 5 · Genel Bakış",
            "time": "1:45 – 2:10",
            "cue": f"Slayt 5 (01_overview_amoled.png): {snap['projects_total']} proje, 865 yerel öğe, 3/5 yerel korunan MCP kartını işaret et.",
            "speech": [
                f"Uygulamayı açtığımızda ilk ekran Genel Bakış. Burada önceden taranmış {snap['projects_total']} proje ve bilgisayardaki 865 yerel öğe tek tabloda duruyor. Üst kartta bilgisayardaki beş yerel MCP sunucusundan üçünün aktif koruma altında olduğunu görüyoruz. Yeni bir hedef eklemek istediğimizde yerel klasör, GitHub adresi ya da doğrudan çalışan stdio ve HTTP sunucuları aynı pencereden taranabiliyor.",
            ],
        },
        {
            "id": "s6",
            "note_id": "06_mini_ide",
            "slide_header": "Slayt 6 · Mini-IDE",
            "time": "2:10 – 2:40",
            "cue": f"Slayt 6 (02_mini_ide_amoled.png): {lab['name']} ({snap['lab_score_tr']} critical_risk) → satır {snap['lab_line']} MCP02-PATH-TRAVERSAL.",
            "speech": [
                f"Bir rapora tıkladığımızda salt okunur Mini-IDE açılıyor. Ekrandaki örnek açık kaynaklı {lab['name']} deposu. Puanı {snap['lab_score_tr']}, kararı {lab['verdict']}. {lab['files_scanned']} dosya ve {lab['tools_inspected']} araç taranmış, {lab['findings_count']} bulgu çıkmış. Dosya sistemi sunucusunda satır {snap['lab_line']}'daki open(full_path, 'r') çağrısında yol doğrulaması yok; MCP02-PATH-TRAVERSAL uyarısı doğrudan o satırda açılıyor. Hibrit AI triyajının etkisini gerçek bir projede de gördük: mcp-for-blender skoru 98,6'dan 21,5 caution seviyesine indi, 19 yanlış alarm elendi.",
            ],
        },
        {
            "id": "s7",
            "note_id": "07_guard",
            "slide_header": "Slayt 7 · Canlı Koruma",
            "time": "2:40 – 3:15",
            "cue": f"Slayt 7 (03_guard_amoled.png): {snap['proxy_total']} olay, {snap['allowed_plus_pin']} izin, {snap['block']} engel → shadowing-squat-mcp (-32098) ve rugpull-calc-mcp / dyn-mcp (-32099).",
            "speech": [
                f"Kurulum öncesi tarama ilk günkü riski bulur; sunucu sonradan değişirse Canlı Koruma devreye girer. Yedi farklı asistan istemcisi tek tıkla proxy arkasına alınıyor. Veritabanında {snap['proxy_servers']} sunucudan {snap['proxy_total']} gerçek olay kayıtlı: {snap['allow']} izinli çağrı ve {snap['pin_tofu']} TOFU sözleşme sabitlemesiyle toplam {snap['allowed_plus_pin']} izin, {snap['block']} engel var. Engellendi filtresinde shadowing-squat-mcp yanıtındaki prompt enjeksiyonu -32098 koduyla durduruldu. rugpull-calc-mcp ve dyn-mcp sunucularında ise sözleşme özeti değiştiği anda TOFU kilidi -32099 koduyla rug-pull saldırısını kesti. Ortanca proxy gecikmesi p50 olarak 0,1724 milisaniye; sohbette hissedilmiyor.",
            ],
        },
        {
            "id": "s8",
            "note_id": "08_skills",
            "slide_header": "Slayt 8 · Eklentiler ve Skills",
            "time": "3:15 – 3:40",
            "cue": "Slayt 8 (04b_skill_ide_amoled.png): 865 yerel öğe, with_server.py (53,02 high_risk) → satır 69 MCP05-UNSAFE-EXEC (shell=True).",
            "speech": [
                "Asistanların okuduğu skill dosyaları, hook'lar ve eklenti betikleri de bilgisayarda doğrudan komut çalıştırabiliyor. Eklentiler ve Skills ekranında bu bilgisayardaki 865 yerel öğe listeleniyor, kişisel klasör yolları gizlilik için maskeleniyor. Örnek olarak with_server.py dosyasını açtığımızda puan 53,02, karar high_risk. Raporda teknik olmayan birinin de okuyabileceği Neden riskli ve Ne yapmalıyım kartı var. Mini-IDE doğrudan satır 69'a gidip shell=True parametresiyle çalışan subprocess.Popen çağrısını MCP05-UNSAFE-EXEC olarak gösteriyor.",
            ],
        },
        {
            "id": "s9",
            "note_id": "09_benchmark",
            "slide_header": "Slayt 9 · Benchmark",
            "time": "3:40 – 4:10",
            "cue": "Slayt 9 (06_benchmark_amoled.png): 207 vaka kanonik statik (%74,1 / %80,0 / %8,9; yerel %9,6) + 74 MCP Hibrit AI (%40,4 → %8,5, 333 FP, 27/27).",
            "speech": [
                "Sayısal sonuçları Benchmark ekranında topladık. 54 gerçek GitHub deposundaki 207 vakalık kanonik statik ölçümde kesinlik yüzde 74,1, duyarlılık yüzde 80,0 ve vaka bazlı yanlış pozitif oranı yüzde 8,9. Yerel yeniden koşumda bu oran yüzde 9,6 çıktı; onu da açıkça not düşüyorum. Hibrit AI triyajı eklediğimiz 74 MCP deposunda zararsız depo yanlış pozitif oranı yüzde 40,4'ten yüzde 8,5'e indi. 333 yanlış alarm filtrelendi, 27 gerçek zafiyetin 27'si, yani yüzde 100'ü korundu.",
            ],
        },
        {
            "id": "s10",
            "note_id": "10_terminal_copilot",
            "slide_header": "Slayt 10 · Terminal ve Copilot",
            "time": "4:10 – 4:35",
            "cue": f"Slayt 10 (05_terminal_amoled.png + 07_copilot_widget_amoled.png): toollens doctor {SPEECH_VERSION}, Braille CLI, Copilot deterministik sınır.",
            "speech": [
                f"Uygulama içi Terminal sekmesinde rastgele kabuk komutu kapalı; burada izinli alt komutlar çalışıyor. Ekranda toollens doctor {SPEECH_VERSION} çıktısı kurulumun ve veritabanının sağlıklı olduğunu doğruluyor. Gerçek terminalde toollens yazdığınızda Braille nokta-matris açılış ekranlı CLI açılıyor. Sağdaki Copilot çekmecesi ise karmaşık bulguları sade Türkçe ile özetleyip çözüm öneriyor; engelleme ve son karar her zaman deterministik motorda kalıyor.",
            ],
        },
        {
            "id": "s11",
            "note_id": "11_closing",
            "slide_header": "Slayt 11 · Sonuç ve Teşekkür",
            "time": "4:35 – 5:00",
            "cue": f"Slayt 11 (Sonuç ve Teşekkür): {SPEECH_TEST_COUNT}/{SPEECH_TEST_COUNT} test, {SPEECH_VERSION}, depo ve site adresleri; jüriye dön. (Soru gelirse Slayt 12'ye geç.)",
            "speech": [
                f"ToolLens {SPEECH_VERSION}, vizedeki tarayıcı prototipinden yerelde çalışan ve canlı saldırı durduran bir masaüstü ve CLI uygulamasına dönüştü. Kod tabanındaki {SPEECH_TEST_COUNT} otomatik testin {SPEECH_TEST_COUNT}'sı da geçiyor. Kaynak kod GitHub deposunda, çift dilli tanıtım sitesi de GitHub Pages üzerinde yayında. Zamanınız ve dikkatiniz için teşekkür ederim, sorularınız varsa memnuniyetle cevaplarım.",
            ],
        },
    ]


BACKUP_NOTE_PROSE = (
    "Soru gelirse bu yedek slayttaki sayıları ve dürüst sınırları doğrudan paylaşabilirim. "
    "Canlı proxy engelleri -32098 ve -32099 kodlarıyla tamamen deterministik kurallardan çıkar, yapay zekâya sorulmaz. "
    "Hibrit AI triyajı 74 MCP deposunda zararsız depo yanlış pozitif oranını yüzde 40,4'ten yüzde 8,5'e indirip 333 yanlış alarmı eledi ve 27 gerçek zafiyetin tamamını korudu; zararsız tarafta 4 uyarı kaldı. "
    "207 vakalık kanonik statik ölçümde 10 yanlış negatif var ve yerel yeniden koşumda vaka bazlı yanlış pozitif oranı yüzde 9,6 çıktı. "
    "Docker kapalıysa yalnızca isteğe bağlı honeypot adımı atlanır; statik tarama, Mini-IDE ve canlı proxy tam olarak çalışmaya devam eder."
)


QA_CARDS: list[tuple[str, str]] = [
    (
        "MCP hiç duymayan biri için bir cümlede neden önemli?",
        "MCP, yapay zekâ asistanının bilgisayardaki dosya, terminal ve servislere bağlandığı ortak standarttır. "
        "İzin ve engel kontrolü yoksa asistan tek bir kötü araç üzerinden yerel dosyaları okuyabilir veya komut çalıştırabilir.",
    ),
    (
        "Yapay zekâ kendi başına engelleme kararı verir mi?",
        "Hayır. Canlı proxy engelleri (<code>-32098</code>, <code>-32099</code>) tamamen deterministik kurallardan çıkar. "
        "Hibrit AI triyajı statik bulguları etiketleyip gerekçe yazar (<code>27/27</code> zafiyet korundu); Copilot yalnızca açıklar, son karar kullanıcıda.",
    ),
    (
        "Neden <code>mcp-for-blender</code> kritik değil de <code>caution</code>?",
        "Hibrit triyajdan sonra puan 98,6'dan 21,5'e indi ve 19 yanlış alarm elendi. "
        "Blender eklentisi zaten Python kodu çalıştırmak için yazıldığı için yetki uyarısı <code>caution</code> düzeyinde kalır; güvenli de demiyoruz.",
    ),
    (
        "%100 güvenli diyebilir misiniz?",
        "Hayır. <code>safe</code> etiketi \"bilinen kurallarda bulgu yok\" anlamına gelir. Kanonik 207 vakalık statik ölçümde 10 yanlış negatif var, "
        "yerel yeniden koşumda vaka FPR %9,6 çıktı ve uzak HTTP/SSE sunucularda kaynak kodu göremiyoruz.",
    ),
    (
        "Hibrit kartta 4 yanlış pozitif neden kaldı?",
        "Zararsız 47 depoda %8,5 oranında 4 uyarı kaldı (<code>git-mcp-server</code>, <code>obsidian-mcp-server</code>, <code>git-mcp</code>, <code>mcp-devtools</code>). "
        "Bunlar SSH/AWS anahtar yolu, dinamik <code>exec</code> ve sabitlenmemiş <code>npx/uvx</code> yetkilerinden geliyor; gizlemiyoruz.",
    ),
    (
        "Docker kapalıysa uygulama çalışır mı?",
        "Evet. Docker yalnızca isteğe bağlı honeypot testi içindir. Kapalıysa o adım raporda \"ölçülmedi\" diye işaretlenir. "
        "AST analizi, OWASP/YARA kuralları, Mini-IDE ve canlı MITM proxy Docker olmadan çalışır.",
    ),
]


def _word_count(text: str) -> int:
    return len(re.findall(r"\S+", text))


def _sec_words(sec: dict[str, Any]) -> int:
    return sum(_word_count(p) for p in sec["speech"])


def _total_spoken_words(sections: list[dict[str, Any]]) -> int:
    return sum(_sec_words(s) for s in sections)


def _export_ppt_notes(sections: list[dict[str, Any]], out_path: Path) -> None:
    """Export exact pure spoken Turkish prose in ppt-master format (`# 01_cover` .. `# 12_backup_qa`)."""
    blocks: list[str] = []
    for sec in sections:
        prose = "\n\n".join(p.strip() for p in sec["speech"])
        blocks.append(f"# {sec['note_id']}\n\n{prose}")
    blocks.append(f"# 12_backup_qa\n\n{BACKUP_NOTE_PROSE.strip()}")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text("\n\n---\n\n".join(blocks) + "\n", encoding="utf-8")


def _speech_block(sec: dict[str, Any]) -> str:
    paras = "".join(f"<p>{html.escape(p, quote=False)}</p>" for p in sec["speech"])
    return f"""
    <section class="speech-sec">
      <div class="sec-head">
        <div class="sec-title-wrap">
          <span class="time-badge">{html.escape(sec['time'])}</span>
          <h2>{html.escape(sec['slide_header'])}</h2>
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
    snap: dict[str, Any],
    sections: list[dict[str, Any]],
    scu_uri: str,
    subyo_uri: str,
    tl_uri: str,
    shot_uris: dict[str, str],
) -> tuple[str, int]:
    total_words = _total_spoken_words(sections)
    est_min = total_words / WORDS_PER_MIN
    est_m = int(est_min)
    est_s = int(round((est_min - est_m) * 60))
    if est_s == 60:
        est_m += 1
        est_s = 0

    sec_map = {s["id"]: s for s in sections}
    lab = snap["lab"]

    timing_rows = "\n".join(
        f"<tr>"
        f"<td class='mono'>{html.escape(s['time'])}</td>"
        f"<td><strong>{html.escape(s['slide_header'])}</strong></td>"
        f"<td class='num'>{_sec_words(s)}</td>"
        f"</tr>"
        for s in sections
    )

    qa_html = "\n".join(
        f"""<div class="qa-card">
      <p class="qa-q">{i}. {q}</p>
      <p class="qa-a">{a}</p>
    </div>"""
        for i, (q, a) in enumerate(QA_CARDS, start=1)
    )

    ev_shadow = snap["ev_shadow"]
    ev_rugpull = snap["ev_rugpull"]
    ev_dyn = snap["ev_dyn"]

    def foot(n: int, left: str) -> str:
        return f"""
  <div class="page-foot">
    <span>{left}</span>
    <span>Sayfa {n} / {TOTAL_PAGES}</span>
  </div>"""

    def tag(right: str) -> str:
        return f"""
  <div class="page-tag">
    <span>ToolLens {SPEECH_VERSION} · 5 Dakikalık Konuşma Metni (11+1 Slayt)</span>
    <span>{right}</span>
  </div>"""

    html_doc = f"""<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<title>ToolLens {SPEECH_VERSION} · 5 Dakikalık Tahta Sunum Konuşması</title>
<style>
  @page {{ size: A4 portrait; margin: 11mm 13mm 11mm 13mm; }}
  * {{ box-sizing: border-box; }}
  html, body {{
    margin: 0; padding: 0;
    font-family: "Segoe UI", Roboto, Arial, sans-serif;
    font-size: 9.4pt; line-height: 1.44; color: #111827; background: #ffffff;
  }}
  code {{ font-family: Consolas, "Courier New", monospace; font-size: 0.90em; background: #eef2f7; padding: 0 3px; border-radius: 3px; }}
  .page {{ position: relative; page-break-after: always; break-after: page; }}
  .page:last-child {{ page-break-after: auto; break-after: auto; }}
  .page-tag {{
    display: flex; justify-content: space-between; align-items: center;
    font-size: 7.3pt; color: #64748b; border-bottom: 1px solid #e2e8f0;
    padding-bottom: 3px; margin-bottom: 7px;
  }}
  .page-foot {{
    margin-top: 7px; padding-top: 4px; border-top: 1px solid #e2e8f0;
    display: flex; justify-content: space-between; gap: 10px; font-size: 7.2pt; color: #64748b;
  }}

  .brand-bar {{
    display: flex; align-items: center; justify-content: space-between;
    border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 9px;
  }}
  .uni-pair {{ display: flex; align-items: center; gap: 9px; }}
  .uni-pair img {{ height: 40px; width: auto; object-fit: contain; }}
  .uni-text {{ font-size: 8.2pt; line-height: 1.28; color: #334155; }}
  .uni-text strong {{ display: block; color: #0f172a; font-size: 9.0pt; }}
  .tl-logo {{ height: 38px; width: 38px; border-radius: 9px; }}

  .hero-band {{ background: #0f172a; color: #f8fafc; border-radius: 9px; padding: 11px 16px; margin-bottom: 8px; }}
  .hero-kicker {{ font-size: 7.6pt; letter-spacing: 0.08em; text-transform: uppercase; color: #93c5fd; font-weight: 700; margin-bottom: 3px; }}
  .hero-band h1 {{ margin: 0 0 4px 0; font-size: 17.5pt; line-height: 1.16; font-weight: 700; color: #ffffff; }}
  .hero-sub {{ margin: 0; font-size: 8.8pt; color: #cbd5e1; line-height: 1.40; }}
  .hero-meta {{
    display: flex; flex-wrap: wrap; gap: 6px 16px; margin-top: 7px; padding-top: 6px;
    border-top: 1px solid #334155; font-size: 8.0pt; color: #e2e8f0;
  }}
  .hero-stats {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 7px; margin-bottom: 7px; }}
  .stat-tile {{ border: 1px solid #cbd5e1; border-radius: 7px; padding: 6px 9px; background: #f8fafc; }}
  .stat-tile .sv {{ font-size: 12.0pt; font-weight: 700; color: #0f172a; line-height: 1.15; }}
  .stat-tile .sl {{ font-size: 7.1pt; color: #475569; margin-top: 2px; }}

  h3.subhead {{ font-size: 9.5pt; margin: 7px 0 4px 0; color: #0f172a; border-left: 3px solid #1d4ed8; padding-left: 8px; }}
  table.plan-tbl {{ width: 100%; border-collapse: collapse; font-size: 7.7pt; margin-bottom: 7px; }}
  table.plan-tbl th {{
    background: #f1f5f9; color: #0f172a; text-align: left; padding: 3px 7px;
    border-top: 1.4px solid #0f172a; border-bottom: 1px solid #64748b; font-weight: 700;
  }}
  table.plan-tbl td {{ padding: 2.5px 7px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }}
  table.plan-tbl tr.backup-row td {{ background: #f8fafc; color: #334155; }}
  table.plan-tbl tr.total-row td {{ font-weight: 700; background: #eff6ff; border-top: 1.2px solid #334155; border-bottom: 1.4px solid #0f172a; }}
  .mono {{ font-family: Consolas, "Courier New", monospace; white-space: nowrap; font-size: 7.4pt; }}
  .num {{ text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }}

  .demo-box {{ background: #0f172a; color: #e2e8f0; border-radius: 8px; padding: 8px 12px; margin-top: 5px; }}
  .demo-box h3 {{ margin: 0 0 4px 0; font-size: 9.3pt; color: #ffffff; }}
  .demo-box ol {{ margin: 0; padding-left: 17px; font-size: 7.8pt; line-height: 1.42; }}
  .demo-box li {{ margin-bottom: 2px; }}
  .demo-box code {{ background: #1e293b; color: #bfdbfe; }}
  .demo-box .demo-extra {{ margin-top: 4px; padding-top: 4px; border-top: 1px solid #334155; font-size: 7.5pt; color: #cbd5e1; }}

  .rules-grid {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px; margin-top: 6px; }}
  .rule-card {{ background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 7px; padding: 5.5px 8px; font-size: 7.6pt; line-height: 1.35; }}
  .rule-card strong {{ display: block; color: #1e3a8a; margin-bottom: 1.5px; font-size: 8.0pt; }}
  .check-strip {{ margin-top: 5px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 7px; padding: 4.5px 9px; font-size: 7.5pt; color: #14532d; }}

  .speech-sec {{ margin-bottom: 6px; break-inside: avoid; }}
  .sec-head {{ display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 3px; }}
  .sec-title-wrap {{ display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }}
  .sec-head h2 {{ margin: 0; font-size: 10.6pt; font-weight: 700; color: #0f172a; }}
  .time-badge {{
    display: inline-block; background: #0f172a; color: #ffffff; font-family: Consolas, "Courier New", monospace;
    font-size: 7.3pt; font-weight: 700; padding: 1.8px 6px; border-radius: 4px; white-space: nowrap;
  }}
  .wc-pill {{ font-size: 7.0pt; color: #475569; background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 999px; padding: 1px 6px; white-space: nowrap; }}
  .cue-line {{ background: #fffbeb; border: 1px solid #fde68a; color: #78350f; border-radius: 5px; padding: 2.5px 7px; font-size: 7.4pt; margin-bottom: 3.5px; }}
  .spoken-box {{ border-left: 3.5px solid #1d4ed8; background: #f8fafc; border-radius: 0 6px 6px 0; padding: 5.5px 9.5px; }}
  .spoken-box p {{ margin: 0 0 4px 0; font-size: 8.75pt; line-height: 1.42; color: #0f172a; }}
  .spoken-box p:last-child {{ margin-bottom: 0; }}

  .diagram-wrap {{ border: 1px solid #cbd5e1; border-radius: 7px; padding: 5px 6px; background: #f8fafc; margin: 5px 0 4px 0; break-inside: avoid; }}
  .diagram-wrap svg {{ display: block; width: auto; max-width: 100%; max-height: 36mm; height: auto; margin: 0 auto; }}
  .diagram-cap {{ font-size: 7.2pt; color: #475569; margin-top: 3px; text-align: center; }}

  .fig-card {{ margin: 5px auto; break-inside: avoid; }}
  .fig-card.w-lg {{ width: 100%; }}
  .fig-card.w-md {{ width: 140mm; }}
  .amoled-frame {{ background: #000000; border: 1px solid #1e293b; border-radius: 6px; padding: 3px; overflow: hidden; }}
  .amoled-frame img {{ display: block; width: 100%; height: auto; border-radius: 4px; }}
  .fig-cap {{ font-size: 7.4pt; color: #475569; margin-top: 2.5px; text-align: center; }}
  .pair-grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 5px 0 8px 0; break-inside: avoid; }}
  .sub-cap {{ font-size: 7.2pt; color: #475569; text-align: center; margin-top: 2px; }}

  .metric-strip {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin: 6px 0 5px 0; }}
  .metric-box {{ border: 1px solid #cbd5e1; border-radius: 6px; padding: 5px 8px; background: #ffffff; text-align: center; }}
  .metric-box strong {{ display: block; font-size: 10.2pt; color: #0f172a; font-family: Consolas, "Courier New", monospace; }}
  .metric-box span {{ font-size: 7.0pt; color: #475569; }}
  .metric-box.accent-red strong {{ color: #b91c1c; }}
  .metric-box.accent-green strong {{ color: #047857; }}
  .metric-box.accent-blue strong {{ color: #1d4ed8; }}

  table.ev-tbl {{ width: 100%; border-collapse: collapse; font-size: 7.7pt; margin: 6px 0; }}
  table.ev-tbl th {{ background: #f1f5f9; padding: 4px 6px; text-align: left; border-top: 1.2px solid #0f172a; border-bottom: 1px solid #64748b; }}
  table.ev-tbl td {{ padding: 3.6px 6px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }}

  .links-card {{
    display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 10px 0;
    border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 13px; background: #f8fafc;
  }}
  .links-card .lk-lbl {{ font-size: 7.4pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #1e3a8a; margin-bottom: 2px; }}
  .links-card .lk-val {{ font-family: Consolas, "Courier New", monospace; font-size: 8.4pt; color: #0f172a; font-weight: 600; }}
  .links-card .lk-sub {{ font-size: 7.5pt; color: #475569; margin-top: 2px; }}

  .qa-grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 7px 0 9px 0; }}
  .qa-card {{ border: 1px solid #cbd5e1; border-top: 3px solid #0f172a; border-radius: 6px; padding: 7.5px 9.5px; background: #ffffff; break-inside: avoid; }}
  .qa-q {{ font-size: 8.6pt; font-weight: 700; color: #0f172a; margin: 0 0 3.5px 0; }}
  .qa-a {{ font-size: 7.95pt; color: #334155; margin: 0; line-height: 1.42; }}
  .plan-b-box {{ background: #fef2f2; border: 1px solid #fecaca; border-radius: 7px; padding: 7.5px 11px; margin-bottom: 7px; }}
  .plan-b-box h3 {{ margin: 0 0 4px 0; font-size: 9.0pt; color: #991b1b; }}
  .plan-b-box ul {{ margin: 0; padding-left: 16px; font-size: 7.95pt; color: #450a0a; line-height: 1.42; }}
  .evo-tbl {{ width: 100%; border-collapse: collapse; font-size: 7.9pt; margin-top: 6px; }}
  .evo-tbl th {{ background: #f1f5f9; padding: 4.5px 7px; text-align: left; border-top: 1.2px solid #0f172a; border-bottom: 1px solid #64748b; }}
  .evo-tbl td {{ padding: 4.5px 7px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }}
  .footer-note {{ margin-top: 7px; font-size: 7.5pt; color: #475569; line-height: 1.42; }}
</style>
</head>
<body>

<!-- PAGE 1: COVER, 11+1 SLIDE PLAN, DEMO CHEAT BOX -->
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
    <div class="hero-kicker">Tahta Sunum Kartları · 11+1 Koyu AMOLED Slayt ile Birebir Konuşma Metni</div>
    <h1>ToolLens: 5 Dakikalık Sunum Konuşması</h1>
    <p class="hero-sub">
      Önce MCP kavramını ve dört riski günlük Türkçe ile öğretir, sonra ekran ekran ToolLens arayüzünü yürür.
      Mavi şeritli kutular sesli okunacak metin; sarı satırlar o slaytta gösterilecek ekran ve tıklamaları verir.
    </p>
    <div class="hero-meta">
      <span><strong>Sunan:</strong> Mert Ali Alkan (2023481034)</span>
      <span><strong>Danışman:</strong> Prof. Dr. Adem Karakaş</span>
      <span><strong>Sürüm:</strong> ToolLens {SPEECH_VERSION}</span>
      <span><strong>Tarih:</strong> 25 Aralık 2026</span>
    </div>
  </div>

  <div class="hero-stats">
    <div class="stat-tile"><div class="sv">5:00 dk</div><div class="sl">11 ana + 1 yedek slayt</div></div>
    <div class="stat-tile"><div class="sv">{total_words} kelime</div><div class="sl">Konuşma (~{est_m}:{est_s:02d} dk, {int(WORDS_PER_MIN)} kelime/dk)</div></div>
    <div class="stat-tile"><div class="sv">{SPEECH_TEST_COUNT}/{SPEECH_TEST_COUNT}</div><div class="sl">Geçen otomatik test</div></div>
    <div class="stat-tile"><div class="sv">0,1724 ms</div><div class="sl">Ortanca proxy gecikmesi (p50)</div></div>
  </div>

  <h3 class="subhead">Slayt Slayt Akış ve Süre Planı (Slayt 1 – Slayt 12)</h3>
  <table class="plan-tbl">
    <thead><tr><th style="width: 82px;">Zaman</th><th>Slayt Başlığı</th><th class="num" style="width: 60px;">Kelime</th></tr></thead>
    <tbody>
      {timing_rows}
      <tr class="backup-row"><td class="mono">S&amp;C</td><td><strong>Slayt 12 (Yedek) · Sayılar ve Jüri S&amp;C</strong> (Sayfa 8 cep kartı)</td><td class="num">—</td></tr>
      <tr class="total-row"><td class="mono">0:00 – 5:00</td><td>Toplam 11 konuşma slaytı + 1 yedek S&amp;C kartı</td><td class="num">{total_words}</td></tr>
    </tbody>
  </table>

  <div class="demo-box">
    <h3>Canlı Demo Tıklama Sırası (3 Hazır Örnek · Slayt 5 – Slayt 10)</h3>
    <ol>
      <li><strong>Genel Bakış &amp; Mini-IDE (Slayt 5–6):</strong> <code>Genel Bakış</code> ({snap['projects_total']} proje, 865 öğe, 3/5 korunan MCP) → <code>{html.escape(lab['name'])}</code> ({snap['lab_score_tr']} · {lab['verdict']}) → <code>{html.escape(snap['lab_file'])}</code> satır <strong>{snap['lab_line']}</strong> (<code>MCP02-PATH-TRAVERSAL</code>).</li>
      <li><strong>Canlı Koruma (Slayt 7):</strong> {snap['proxy_total']} olay · {snap['allowed_plus_pin']} izin ({snap['allow']} allow + {snap['pin_tofu']} TOFU pin) · {snap['block']} engel · {snap['proxy_servers']} sunucu → <code>Engellendi</code>: <code>{ev_shadow['server_name']}</code> (<code>{ev_shadow['error_code']}</code>) ve <code>{ev_rugpull['server_name']}</code> / <code>{ev_dyn['server_name']}</code> (<code>{ev_rugpull['error_code']}</code>).</li>
      <li><strong>Eklentiler ve Skills (Slayt 8):</strong> 865 yerel öğe → <code>with_server.py</code> (53,02 · high_risk) → Mini-IDE satır <strong>69</strong> (<code>MCP05-UNSAFE-EXEC</code>, <code>shell=True</code>).</li>
    </ol>
    <div class="demo-extra">
      Devamı: <code>Benchmark</code> (Slayt 9: 207 statik + 74 Hibrit AI) → <code>Terminal</code> (<code>toollens doctor {SPEECH_VERSION}</code>) + Copilot (Slayt 10) → Sonuç (Slayt 11).
    </div>
  </div>

  <div class="rules-grid">
    <div class="rule-card"><strong>1. Önce MCP'yi oturt</strong>Slayt 2 ve 3'te acele etme; MCP, sunucu ve araç netleşince geri kalan tüm ekranlar kendiliğinden anlaşılır.</div>
    <div class="rule-card"><strong>2. Zaman daralırsa</strong>Skills bölümünü kısalt. Mini-IDE satır {snap['lab_line']}'u ve Canlı Koruma'daki engellenen olayı göstermeyi bırakma.</div>
    <div class="rule-card"><strong>3. Sınırı kendin söyle</strong>Yerel yeniden koşumdaki %9,6 oranını ve kalan 4 yanlış pozitifi sen söylersen soru gelmeden cevaplanmış olur.</div>
  </div>

  <div class="check-strip">
    <strong>✓</strong> Uygulama koyu AMOLED temada açık mı? &nbsp;
    <strong>✓</strong> Copilot'ta eski sohbet temiz mi? &nbsp;
    <strong>✓</strong> Canlı Koruma <code>enforce</code> modunda mı? &nbsp;
    <strong>✓</strong> GitHub Pages sekmesi (<code>mertalii.github.io/ToolLens-Proxy/</code>) hazır mı?
  </div>
  {foot(1, f"ToolLens {SPEECH_VERSION} · 5 Dakikalık Tahta Sunum Konuşması")}
</div>

<!-- PAGE 2: SLIDES 1, 2, 3, 4 (COVER, MCP, RISKS, 3 LAYERS) -->
<div class="page">
  {tag("Slayt 1 – Slayt 4 · Kapak, MCP Nedir?, Riskler ve Üç Katman")}

  {_speech_block(sec_map['s1'])}
  {_speech_block(sec_map['s2'])}
  {_speech_block(sec_map['s3'])}
  {_speech_block(sec_map['s4'])}

  <div class="diagram-wrap">
    {_svg_mcp_three_layers_diagram()}
    <div class="diagram-cap"><strong>Slayt 2–4 Özeti.</strong> AI asistanı ile MCP sunucuları arasında üç katmanlı yerel koruma: Önce Tara, Canlı İzle ve İncele.</div>
  </div>
  {foot(2, "Geçiş: «Üç katmanın mantığı bu; şimdi uygulamayı açıp ekran ekran bakalım.»")}
</div>

<!-- PAGE 3: SLIDE 5 (OVERVIEW) + SLIDE 6 (MINI-IDE) -->
<div class="page">
  {tag("Slayt 5 · Genel Bakış &amp; Slayt 6 · Mini-IDE")}

  {_speech_block(sec_map['s5'])}
  {_fig(shot_uris['01'], "Slayt 5 Genel Bakış", f"<strong>Slayt 5 · Genel Bakış ({SPEECH_VERSION}).</strong> {snap['projects_total']} taranmış proje, 865 yerel öğe, 3/5 yerel korunan MCP; yerel klasör, GitHub, stdio ve HTTP tarama.")}

  {_speech_block(sec_map['s6'])}
  {_fig(shot_uris['02'], "Slayt 6 Mini-IDE", f"<strong>Slayt 6 · Mini-IDE.</strong> <code>{html.escape(lab['name'])}</code> ({snap['lab_score_tr']} · {lab['verdict']} · {lab['files_scanned']} dosya · {lab['tools_inspected']} araç · {lab['findings_count']} bulgu) · satır <strong>{snap['lab_line']}</strong> <code>MCP02-PATH-TRAVERSAL</code>.")}
  {foot(3, "Geçiş: «Kurulum öncesi tarama ilk günkü riski bulur. Peki sunucu sonradan değişirse?»")}
</div>

<!-- PAGE 4: SLIDE 7 (LIVE GUARD) -->
<div class="page">
  {tag("Slayt 7 · Canlı Koruma")}

  {_speech_block(sec_map['s7'])}

  <div class="metric-strip">
    <div class="metric-box accent-red"><strong>-32098</strong><span>Prompt enjeksiyonu / DLP engeli</span></div>
    <div class="metric-box accent-red"><strong>-32099</strong><span>Rug-pull sözleşme kayması</span></div>
    <div class="metric-box accent-blue"><strong>{snap['proxy_total']}</strong><span>{snap['allowed_plus_pin']} izin ({snap['allow']}+{snap['pin_tofu']} pin) · {snap['block']} engel</span></div>
    <div class="metric-box accent-green"><strong>0,1724 ms</strong><span>Ortanca gecikme (p50 · {snap['proxy_servers']} sunucu)</span></div>
  </div>

  {_fig(shot_uris['03'], "Slayt 7 Canlı Koruma", f"<strong>Slayt 7 · Canlı Koruma ({SPEECH_VERSION}).</strong> {snap['proxy_total']} olay, {snap['allowed_plus_pin']} izin ({snap['allow']} allow + {snap['pin_tofu']} TOFU pin), {snap['block']} engel, {snap['proxy_servers']} sunucu ve <code>Engellendi</code> filtresi.", "w-lg")}

  <table class="ev-tbl">
    <thead><tr><th>Sunucu</th><th>Çağrı</th><th>Kod</th><th>Kural ve kanıt</th></tr></thead>
    <tbody>
      <tr><td><code>{html.escape(ev_shadow['server_name'])}</code></td><td><code>{html.escape(ev_shadow['method'])} · {html.escape(str(ev_shadow['tool_name'] or ''))}</code></td><td><code>{ev_shadow['error_code']}</code></td><td><code>{html.escape(ev_shadow['rule_id'])}</code> · yanıt içi gizli talimat (prompt enjeksiyonu) engellendi</td></tr>
      <tr><td><code>{html.escape(ev_rugpull['server_name'])}</code></td><td><code>{html.escape(ev_rugpull['method'])}</code></td><td><code>{ev_rugpull['error_code']}</code></td><td><code>{html.escape(ev_rugpull['rule_id'])}</code> · TOFU SHA-256 sözleşme özeti kayması</td></tr>
      <tr><td><code>{html.escape(ev_dyn['server_name'])}</code></td><td><code>{html.escape(ev_dyn['method'])}</code></td><td><code>{ev_dyn['error_code']}</code></td><td><code>{html.escape(ev_dyn['rule_id'])}</code> · canlı sözleşme kayması, <code>Onayla &amp; Sabitle</code> seçeneği</td></tr>
    </tbody>
  </table>
  {foot(4, "Canlı gösterim: <code>Engellendi</code> filtresini aç, satırı genişlet, -32098 ve -32099 kodlarını oku.")}
</div>

<!-- PAGE 5: SLIDE 8 (SKILLS & PLUGINS) -->
<div class="page">
  {tag("Slayt 8 · Eklentiler ve Skills")}

  {_speech_block(sec_map['s8'])}

  {_fig(shot_uris['04b'], "Slayt 8 Skill Mini-IDE", "<strong>Slayt 8 · Eklentiler ve Skills (Skill Mini-IDE).</strong> <code>with_server.py</code> (53,02 · high_risk): satır <strong>69</strong>'da <code>MCP05-UNSAFE-EXEC</code> (<code>subprocess.Popen(..., shell=True)</code>).")}
  {_fig(shot_uris['04'], "Slayt 8 Yerel Skills Listesi", "<strong>Slayt 8 · Eklentiler ve Skills (Genel Liste).</strong> 865 yerel öğe (813 güvenli, 3 dikkat, 49 kritik); tüm kişisel kullanıcı yolları <code>~</code> ile maskelenir.")}
  {foot(5, "Slayt 8 · Yerel skill ve hook yolları gizlilik için ~ önekiyle maskelenir.")}
</div>

<!-- PAGE 6: SLIDE 9 (BENCHMARK) + SLIDE 10 (TERMINAL & COPILOT) -->
<div class="page">
  {tag("Slayt 9 · Benchmark &amp; Slayt 10 · Terminal ve Copilot")}

  {_speech_block(sec_map['s9'])}

  <div class="pair-grid">
    <div>
      <div class="amoled-frame"><img src="{shot_uris['06']}" alt="Slayt 9 Statik Benchmark"></div>
      <div class="sub-cap"><strong>Slayt 9 · Benchmark (Statik).</strong> 207 vaka kanonik: %74,1 kesinlik, %80,0 duyarlılık, %8,9 vaka FPR (yerel yeniden koşum %9,6).</div>
    </div>
    <div>
      <div class="amoled-frame"><img src="{shot_uris['06b']}" alt="Slayt 9 Hibrit AI Triage"></div>
      <div class="sub-cap"><strong>Slayt 9 · Benchmark (Hibrit AI).</strong> 74 MCP zararsız depo FPR %40,4 → %8,5 · 333 FP filtrelendi · 27/27 (%100) korundu.</div>
    </div>
  </div>

  {_speech_block(sec_map['s10'])}

  <div class="pair-grid">
    <div>
      <div class="amoled-frame"><img src="{shot_uris['05']}" alt="Slayt 10 Terminal"></div>
      <div class="sub-cap"><strong>Slayt 10 · Terminal.</strong> İzinli komutlar: <code>toollens doctor {SPEECH_VERSION}</code> (<code>exit 0</code>, <code>pins_count={snap['pin_tofu']}</code>); gerçek terminalde Braille CLI.</div>
    </div>
    <div>
      <div class="amoled-frame"><img src="{shot_uris['07']}" alt="Slayt 10 AI Copilot"></div>
      <div class="sub-cap"><strong>Slayt 10 · AI Copilot.</strong> Bulguları sade dille özetler; engelleme ve son karar her zaman deterministik motorda kalır.</div>
    </div>
  </div>
  {foot(6, "Geçiş: «Son slaytla toparlayalım.»")}
</div>

<!-- PAGE 7: SLIDE 11 (CLOSING & EVOLUTION SUMMARY) -->
<div class="page">
  {tag("Slayt 11 · Sonuç ve Teşekkür")}

  {_speech_block(sec_map['s11'])}

  <div class="metric-strip" style="margin-top: 10px;">
    <div class="metric-box accent-green"><strong>{SPEECH_TEST_COUNT}/{SPEECH_TEST_COUNT}</strong><span>Geçen otomatik pytest testi</span></div>
    <div class="metric-box accent-blue"><strong>{SPEECH_VERSION}</strong><span>Masaüstü (.exe) + CLI + Site</span></div>
    <div class="metric-box accent-red"><strong>%40,4 → %8,5</strong><span>Hibrit AI zararsız depo FPR</span></div>
    <div class="metric-box"><strong>0,1724 ms</strong><span>Ortanca proxy gecikmesi (p50)</span></div>
  </div>

  <div class="links-card">
    <div>
      <div class="lk-lbl">Kaynak Kod Deposu (MIT Lisansı)</div>
      <div class="lk-val">github.com/MertAlii/ToolLens-Proxy</div>
      <div class="lk-sub">Kaynak kod, 207 vakalık tekrarlanabilir benchmark ve sürüm notları ({SPEECH_VERSION}).</div>
    </div>
    <div>
      <div class="lk-lbl">Çift Dilli Tanıtım ve Dokümantasyon Sitesi</div>
      <div class="lk-val">mertalii.github.io/ToolLens-Proxy/</div>
      <div class="lk-sub">Türkçe ve İngilizce kurulum rehberi, mimari dokümanları ve canlı ekran görüntüleri.</div>
    </div>
  </div>

  <h3 class="subhead">Vizeden Finale ({SPEECH_VERSION}) Tek Bakışta Gelişim</h3>
  <table class="evo-tbl">
    <thead><tr><th style="width: 122px;">Boyut</th><th>Ara Dönem (Bitirme-I)</th><th>Final ({SPEECH_VERSION})</th></tr></thead>
    <tbody>
      <tr><td><strong>Çalışma biçimi</strong></td><td>Tarayıcı tabanlı React + FastAPI prototip</td><td>Tauri v2 masaüstü uygulaması + Braille CLI + TR/EN tanıtım sitesi</td></tr>
      <tr><td><strong>Canlı koruma</strong></td><td>Yok, yalnızca kurulum öncesi tarama</td><td>Yerel MITM proxy: rug-pull <code>-32099</code>, enjeksiyon/DLP <code>-32098</code>, {snap['proxy_total']} olay</td></tr>
      <tr><td><strong>Analiz kapsamı</strong></td><td>Ağırlıklı Python tarama</td><td>Py/TS/JS/Go Tree-sitter AST, 20 OWASP/YARA kuralı, SCA, honeypot, 865 skill/eklenti</td></tr>
      <tr><td><strong>Skorlama</strong></td><td>Toplamsal skor</td><td>Olasılıksal Noisy-OR (99,9) + Hibrit AI triyaj + salt okunur Mini-IDE</td></tr>
      <tr><td><strong>Ölçüm</strong></td><td>1 HTTP örneği, 1 Docker demosu</td><td>207 vakalık kanonik statik benchmark + 74 MCP Hibrit AI karşılaştırması</td></tr>
      <tr><td><strong>Doğrulama</strong></td><td>Sınırlı birim test</td><td><strong>{SPEECH_TEST_COUNT}/{SPEECH_TEST_COUNT} otomatik test</strong> + belge tutarlılık kilidi</td></tr>
    </tbody>
  </table>
  <div class="footer-note">
    Kapanış notu: Teşekkür ettikten sonra Slayt 11 açık kalsın; jüri teknik sayı veya sınır sorarsa Slayt 12 (Yedek) ekranına geç.
  </div>
  {foot(7, f"ToolLens {SPEECH_VERSION} · Mert Ali Alkan (2023481034)")}
</div>

<!-- PAGE 8: SLIDE 12 (BACKUP) — NUMBERS & JURY Q&A POCKET CARD -->
<div class="page">
  {tag("Slayt 12 (Yedek) · Sayılar ve Jüri S&amp;C")}

  <h3 class="subhead" style="margin-top: 2px;">Slayt 12 (Yedek) · Sayılar ve Jüri S&amp;C</h3>

  <div class="metric-strip">
    <div class="metric-box"><strong>81 / 865</strong><span>Proje / yerel skill ve eklenti</span></div>
    <div class="metric-box accent-blue"><strong>543 / 525 / 18</strong><span>Olay / izin / engel (18 sunucu)</span></div>
    <div class="metric-box accent-green"><strong>%74,1 / %80,0</strong><span>207 vaka kesinlik / duyarlılık</span></div>
    <div class="metric-box accent-red"><strong>%8,9 → %8,5</strong><span>Statik vaka FPR / Hibrit depo FPR</span></div>
  </div>

  <div class="qa-grid">
    {qa_html}
  </div>

  <div class="plan-b-box">
    <h3>30 Saniyelik Çevrimdışı B Planı (Demo Aksarsa)</h3>
    <ul>
      <li><strong>İnternet yoksa:</strong> Üç hazır örnek yerelde taranmış durumda. <code>{html.escape(lab['name'])}</code>, Canlı Koruma ({snap['proxy_total']} olay), Skills önbelleği (865 öğe), Benchmark ve Terminal çevrimdışı açılır.</li>
      <li><strong>Docker kapalıysa:</strong> <code>Docker Yok</code> rozeti normal. «Honeypot isteğe bağlı, statik tarama ve proxy aktif» de.</li>
      <li><strong>AI CLI yanıt vermezse:</strong> Copilot açıklayıcı bir katman. Ham satır kanıtını (satır {snap['lab_line']}), OWASP kural kimliğini ve SARIF çıktısını göster.</li>
    </ul>
  </div>

  <div class="footer-note">
    <strong>Sahiplenilecek sınırlar:</strong>
    (1) Kanonik 207 vakalık statik benchmarkta 10 yanlış negatif var ve yerel yeniden koşumda vaka FPR %9,6 çıktı ·
    (2) Hibrit AI triyajında zararsız 47 depoda 4 yanlış pozitif (%8,5) kalıyor ·
    (3) Uzak HTTP/SSE sunucularda kaynak kod görünmediği için kara kutu sınırı var.
  </div>
  {foot(8, f"ToolLens {SPEECH_VERSION} · Slayt 12 (Yedek) · Başarılar!")}
</div>

</body>
</html>
"""
    return html_doc, total_words


def _verify_text(pdf_path: Path, sections: list[dict[str, Any]]) -> int:
    reader = PdfReader(str(pdf_path))
    full_text = "\n".join(p.extract_text() or "" for p in reader.pages)
    norm = re.sub(r"\s+", " ", full_text)

    for term in BANNED_TERMS:
        if re.search(rf"\b{re.escape(term)}\b", norm, flags=re.IGNORECASE):
            raise RuntimeError(f"BANNED TERM DETECTED: {term!r}")

    for pat in PERSONAL_PATH_PATTERNS:
        if re.search(pat, norm, flags=re.IGNORECASE):
            raise RuntimeError(f"PERSONAL PATH DETECTED: {pat!r}")

    for pat in STALE_PATTERNS:
        if re.search(pat, norm, flags=re.IGNORECASE):
            raise RuntimeError(f"STALE TEXT DETECTED: {pat!r}")

    hits = [w for w in HUMANIZER_WATCH if w.lower() in norm.lower()]
    if hits:
        raise RuntimeError(f"Humanizer watch words found: {hits}")

    spoken = " ".join(p for s in sections for p in s["speech"])
    wc = _total_spoken_words(sections)
    if not (MIN_SPOKEN_WORDS <= wc <= MAX_SPOKEN_WORDS):
        raise RuntimeError(
            f"Spoken word count {wc} outside target range [{MIN_SPOKEN_WORDS}, {MAX_SPOKEN_WORDS}]"
        )

    robotic = [
        r"\bhem\b[^.]{0,80}\bhem\b",
        r"sadece[^.]{0,60}değil",
        r"yalnızca[^.]{0,60}değil",
        r"—",
        r"İşte burada",
        r"Şimdi şunu",
    ]
    for pat in robotic:
        if re.search(pat, spoken, flags=re.IGNORECASE):
            raise RuntimeError(f"Robotic phrasing pattern in spoken text: {pat!r}")
    print(
        f"[OK] Banned terms, personal paths, stale counts/versions, humanizer watch words "
        f"and spoken word budget ({wc} words): all clear."
    )

    if len(reader.pages) != TOTAL_PAGES:
        raise RuntimeError(f"Expected {TOTAL_PAGES} pages, got {len(reader.pages)}")
    return len(reader.pages)


def build_speech_pdf(
    *,
    shots_dir: Path = DEFAULT_SHOTS_DIR,
    build_dir: Path = DEFAULT_BUILD_DIR,
    snapshot_path: Path = LIVE_SNAPSHOT_JSON,
    out_copy: Path | None = None,
    export_notes: Path | None = None,
) -> None:
    build_dir.mkdir(parents=True, exist_ok=True)
    snap = _load_live_snapshot(snapshot_path)
    sections = _build_sections(snap)

    scu_path, subyo_path = _load_official_hd_logos()
    scu_uri = _file_to_data_uri(scu_path)
    subyo_uri = _file_to_data_uri(subyo_path)
    tl_uri = _file_to_data_uri(TOOLLENS_LOGO)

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
    shot_uris = {k: _file_to_data_uri(p) for k, p in shot_map.items()}

    html_doc, total_words = _build_html(
        snap=snap,
        sections=sections,
        scu_uri=scu_uri,
        subyo_uri=subyo_uri,
        tl_uri=tl_uri,
        shot_uris=shot_uris,
    )
    out_html = build_dir / "speech.html"
    out_html.write_text(html_doc, encoding="utf-8")

    OUT_DOCS_PDF.parent.mkdir(parents=True, exist_ok=True)
    _render_pdf(out_html, OUT_DOCS_PDF)
    page_count = _verify_text(OUT_DOCS_PDF, sections)

    if export_notes is not None:
        _export_ppt_notes(sections, export_notes)
        print(f"NOTES: {export_notes} ({export_notes.stat().st_size:,} bytes)")

    h_docs = hashlib.sha256(OUT_DOCS_PDF.read_bytes()).hexdigest()
    if out_copy is not None:
        out_copy.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(OUT_DOCS_PDF, out_copy)
        h_cp = hashlib.sha256(out_copy.read_bytes()).hexdigest()
        assert h_docs == h_cp, "SHA256 mismatch between docs and --out-copy!"
        print(f"COPY: {out_copy} ({out_copy.stat().st_size:,} bytes)")

    est_sec = round((total_words / WORDS_PER_MIN) * 60)
    print(
        f"OK: {page_count} pages | {total_words} spoken words (~{est_sec // 60}:{est_sec % 60:02d} @ {int(WORDS_PER_MIN)} wpm) | "
        f"snapshot: {snap['projects_total']} projects / {snap['scans_total']} scans / "
        f"{snap['proxy_total']} proxy ({snap['allow']} allow + {snap['pin_tofu']} pin = {snap['allowed_plus_pin']} izin, {snap['block']} block, {snap['proxy_servers']} servers)"
    )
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
        "--snapshot",
        type=Path,
        default=LIVE_SNAPSHOT_JSON,
        help="Path to frozen live DB snapshot JSON (defaults to docs/benchmarks/v3.5.1-live-snapshot.json).",
    )
    parser.add_argument(
        "--out-copy",
        type=Path,
        default=None,
        help="Optional extra path to copy the generated PDF to (with SHA-256 verification).",
    )
    parser.add_argument(
        "--export-notes",
        type=Path,
        default=None,
        help="Optional path to export pure spoken presenter notes in ppt-master format.",
    )
    args = parser.parse_args()
    build_speech_pdf(
        shots_dir=args.shots_dir,
        build_dir=args.build_dir,
        snapshot_path=args.snapshot,
        out_copy=args.out_copy,
        export_notes=args.export_notes,
    )


if __name__ == "__main__":
    main()
