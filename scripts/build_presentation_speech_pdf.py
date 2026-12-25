"""Reproducible generator for the ToolLens 5-minute illustrated whiteboard speech PDF.

Produces a printable 8-page A4 Turkish speaker script for a 5-minute live defense:
eight timed beats synced 1:1 with the 11+1 slide deck (Slayt 1..12) and figures
(Şekil A, Şekil B, Şekil 1..8), three pre-scanned live walkthroughs
(appsecco/vulnerable-mcp-servers-lab + Mini-IDE, blocked Live Guard events from
docs/benchmarks/v3.5.1-live-snapshot.json, with_server.py skill + Mini-IDE),
a demo click-order cheat box and a final Slayt 12 jury Q&A pocket card.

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
MIN_SPOKEN_WORDS = 650
MAX_SPOKEN_WORDS = 700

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


def _svg_architecture_diagram() -> str:
    """Şekil A — Three-layer local architecture diagram."""
    return """
    <svg viewBox="0 0 740 248" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ToolLens üç katmanlı yerel mimari">
      <defs>
        <marker id="arr2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569"/>
        </marker>
      </defs>
      <rect x="0" y="0" width="740" height="248" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
      <rect x="18" y="16" width="704" height="54" rx="6" fill="#eff6ff" stroke="#93c5fd" stroke-width="1"/>
      <text x="30" y="32" font-size="8.4" font-weight="700" fill="#1e3a8a">SUNUM VE KULLANICI KATMANI</text>
      <rect x="30" y="38" width="212" height="24" rx="4" fill="#ffffff" stroke="#60a5fa" stroke-width="0.9"/>
      <text x="136" y="53.5" text-anchor="middle" font-size="8.8" font-weight="600" fill="#0f172a">Tauri v2 Masaüstü Kabuğu (WebView2)</text>
      <rect x="256" y="38" width="232" height="24" rx="4" fill="#ffffff" stroke="#60a5fa" stroke-width="0.9"/>
      <text x="372" y="53.5" text-anchor="middle" font-size="8.8" font-weight="600" fill="#0f172a">React + Astryx Arayüz (5 Çalışma Sayfası)</text>
      <rect x="502" y="38" width="206" height="24" rx="4" fill="#ffffff" stroke="#60a5fa" stroke-width="0.9"/>
      <text x="605" y="53.5" text-anchor="middle" font-size="8.8" font-weight="600" fill="#0f172a">CLI ve Nokta-Matris TUI (toollens)</text>

      <line x1="200" y1="70" x2="200" y2="88" stroke="#475569" stroke-width="1.2" marker-end="url(#arr2)" marker-start="url(#arr2)"/>
      <line x1="372" y1="70" x2="372" y2="88" stroke="#475569" stroke-width="1.2" marker-end="url(#arr2)" marker-start="url(#arr2)"/>
      <line x1="590" y1="70" x2="590" y2="88" stroke="#475569" stroke-width="1.2" marker-end="url(#arr2)" marker-start="url(#arr2)"/>
      <text x="415" y="82.5" font-size="7.6" fill="#475569">REST / SSE · X-ToolLens-Token</text>

      <rect x="18" y="90" width="704" height="52" rx="6" fill="#f1f5f9" stroke="#94a3b8" stroke-width="1"/>
      <text x="30" y="106" font-size="8.4" font-weight="700" fill="#334155">UYGULAMA SERVİSİ VE KALICILIK KATMANI</text>
      <rect x="30" y="112" width="265" height="23" rx="4" fill="#ffffff" stroke="#64748b" stroke-width="0.9"/>
      <text x="162" y="127" text-anchor="middle" font-size="8.6" font-weight="600" fill="#0f172a">FastAPI Yerel Sunucu (8 Yönlendirici Modülü)</text>
      <rect x="309" y="112" width="194" height="23" rx="4" fill="#ffffff" stroke="#64748b" stroke-width="0.9"/>
      <text x="406" y="127" text-anchor="middle" font-size="8.6" font-weight="600" fill="#0f172a">SQLite WAL (Projeler, Olaylar, Pin)</text>
      <rect x="517" y="112" width="191" height="23" rx="4" fill="#ffffff" stroke="#64748b" stroke-width="0.9"/>
      <text x="612" y="127" text-anchor="middle" font-size="8.6" font-weight="600" fill="#0f172a">Salt Okunur Mini-IDE &amp; Önbellek</text>

      <line x1="90" y1="142" x2="90" y2="162" stroke="#475569" stroke-width="1.2" marker-end="url(#arr2)"/>
      <line x1="226" y1="142" x2="226" y2="162" stroke="#475569" stroke-width="1.2" marker-end="url(#arr2)"/>
      <line x1="364" y1="142" x2="364" y2="162" stroke="#475569" stroke-width="1.2" marker-end="url(#arr2)"/>
      <line x1="504" y1="142" x2="504" y2="162" stroke="#475569" stroke-width="1.2" marker-end="url(#arr2)"/>
      <line x1="642" y1="142" x2="642" y2="162" stroke="#475569" stroke-width="1.2" marker-end="url(#arr2)"/>

      <rect x="18" y="164" width="704" height="68" rx="6" fill="#f0fdfa" stroke="#5eead4" stroke-width="1"/>
      <text x="30" y="180" font-size="8.4" font-weight="700" fill="#115e59">ANALİZ, İZOLASYON VE ÇALIŞMA ZAMANI KORUMA MOTORLARI</text>

      <rect x="30" y="187" width="124" height="36" rx="4" fill="#ffffff" stroke="#0d9488" stroke-width="0.9"/>
      <text x="92" y="202" text-anchor="middle" font-size="8.4" font-weight="700" fill="#0f172a">Tree-sitter AST</text>
      <text x="92" y="215" text-anchor="middle" font-size="7.6" fill="#475569">Py · TS · JS · Go + YARA</text>

      <rect x="165" y="187" width="122" height="36" rx="4" fill="#ffffff" stroke="#0d9488" stroke-width="0.9"/>
      <text x="226" y="202" text-anchor="middle" font-size="8.4" font-weight="700" fill="#0f172a">Canlı MCP Yoklayıcı</text>
      <text x="226" y="215" text-anchor="middle" font-size="7.6" fill="#475569">stdio · HTTP/SSE · OAuth</text>

      <rect x="298" y="187" width="132" height="36" rx="4" fill="#ffffff" stroke="#0d9488" stroke-width="0.9"/>
      <text x="364" y="202" text-anchor="middle" font-size="8.4" font-weight="700" fill="#0f172a">Docker Honeypot</text>
      <text x="364" y="215" text-anchor="middle" font-size="7.6" fill="#475569">İzole çalışma testi</text>

      <rect x="441" y="187" width="128" height="36" rx="4" fill="#ffffff" stroke="#b91c1c" stroke-width="1"/>
      <text x="505" y="202" text-anchor="middle" font-size="8.4" font-weight="700" fill="#7f1d1d">MITM Guard Proxy</text>
      <text x="505" y="215" text-anchor="middle" font-size="7.6" fill="#475569">TOFU · DLP · HITL · Trifecta</text>

      <rect x="580" y="187" width="128" height="36" rx="4" fill="#ffffff" stroke="#b45309" stroke-width="0.9"/>
      <text x="644" y="202" text-anchor="middle" font-size="8.4" font-weight="700" fill="#78350f">AI Triyaj &amp; Copilot</text>
      <text x="644" y="215" text-anchor="middle" font-size="7.6" fill="#475569">Nonce sınırı · Widget</text>
    </svg>
    """


def _svg_flow_diagram() -> str:
    """Şekil B — Shared static = live = proxy normalization pipeline."""
    return """
    <svg viewBox="0 0 740 164" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ToolLens ortak normalizasyon ve tarama boru hattı">
      <defs>
        <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569"/>
        </marker>
      </defs>
      <rect x="0" y="0" width="740" height="164" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
      <rect x="18" y="34" width="118" height="72" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.2"/>
      <text x="77" y="57" text-anchor="middle" font-size="10.2" font-weight="700" fill="#0f172a">1. Hedef ve Girdi</text>
      <text x="77" y="74" text-anchor="middle" font-size="8.4" fill="#475569">Klasör / GitHub</text>
      <text x="77" y="87" text-anchor="middle" font-size="8.4" fill="#475569">HTTP / stdio MCP</text>
      <text x="77" y="100" text-anchor="middle" font-size="8.0" fill="#64748b">Skill / Hook / .zip</text>

      <line x1="136" y1="70" x2="160" y2="70" stroke="#475569" stroke-width="1.3" marker-end="url(#arr)"/>
      <rect x="162" y="34" width="128" height="72" rx="6" fill="#eff6ff" stroke="#1d4ed8" stroke-width="1.2"/>
      <text x="226" y="57" text-anchor="middle" font-size="10.2" font-weight="700" fill="#1e3a8a">2. Normalizasyon</text>
      <text x="226" y="74" text-anchor="middle" font-size="8.4" fill="#334155">ANSI, BiDi, Tag</text>
      <text x="226" y="87" text-anchor="middle" font-size="8.4" fill="#334155">NFKC &amp; Homoglyph</text>
      <text x="226" y="100" text-anchor="middle" font-size="8.0" fill="#475569">SHA-256 Sözleşme</text>

      <line x1="290" y1="70" x2="314" y2="70" stroke="#475569" stroke-width="1.3" marker-end="url(#arr)"/>
      <rect x="316" y="34" width="136" height="72" rx="6" fill="#f0fdfa" stroke="#0f766e" stroke-width="1.2"/>
      <text x="384" y="57" text-anchor="middle" font-size="10.2" font-weight="700" fill="#134e4a">3. Analiz Motorları</text>
      <text x="384" y="74" text-anchor="middle" font-size="8.4" fill="#334155">Tree-sitter AST (4 dil)</text>
      <text x="384" y="87" text-anchor="middle" font-size="8.4" fill="#334155">OWASP MCP &amp; YARA</text>
      <text x="384" y="100" text-anchor="middle" font-size="8.0" fill="#475569">OSV.dev &amp; Honeypot</text>

      <line x1="452" y1="70" x2="476" y2="70" stroke="#475569" stroke-width="1.3" marker-end="url(#arr)"/>
      <rect x="478" y="34" width="114" height="72" rx="6" fill="#fffbeb" stroke="#b45309" stroke-width="1.2"/>
      <text x="535" y="57" text-anchor="middle" font-size="10.2" font-weight="700" fill="#78350f">4. Skor ve Kanıt</text>
      <text x="535" y="74" text-anchor="middle" font-size="8.4" fill="#334155">Noisy-OR (99,9)</text>
      <text x="535" y="87" text-anchor="middle" font-size="8.4" fill="#334155">Yetersiz Kanıt Uyarı</text>
      <text x="535" y="100" text-anchor="middle" font-size="8.0" fill="#475569">Hibrit AI Triyaj</text>

      <line x1="592" y1="70" x2="614" y2="70" stroke="#475569" stroke-width="1.3" marker-end="url(#arr)"/>
      <rect x="616" y="34" width="106" height="72" rx="6" fill="#fef2f2" stroke="#b91c1c" stroke-width="1.2"/>
      <text x="669" y="57" text-anchor="middle" font-size="10.2" font-weight="700" fill="#7f1d1d">5. Koruma &amp; Çıktı</text>
      <text x="669" y="74" text-anchor="middle" font-size="8.4" fill="#334155">TOFU Pin (-32099)</text>
      <text x="669" y="87" text-anchor="middle" font-size="8.4" fill="#334155">Enj./DLP (-32098)</text>
      <text x="669" y="100" text-anchor="middle" font-size="8.0" fill="#475569">SARIF · MD · LaTeX</text>

      <line x1="226" y1="106" x2="226" y2="128" stroke="#64748b" stroke-width="1" stroke-dasharray="3,2"/>
      <line x1="384" y1="106" x2="384" y2="128" stroke="#64748b" stroke-width="1" stroke-dasharray="3,2"/>
      <line x1="669" y1="106" x2="669" y2="128" stroke="#64748b" stroke-width="1" stroke-dasharray="3,2"/>
      <rect x="190" y="128" width="510" height="22" rx="4" fill="#e2e8f0" stroke="#94a3b8" stroke-width="0.9"/>
      <text x="445" y="142.5" text-anchor="middle" font-size="8.6" font-weight="600" fill="#1e293b">Ortak Sözleşme ve Normalizasyon Değişmezi:  Statik Tarama  =  Canlı Yoklama  =  Çalışma Zamanı Proxy</text>
    </svg>
    """


def _build_sections(snap: dict[str, Any]) -> list[dict[str, Any]]:
    lab = snap["lab"]
    return [
        {
            "id": "b1",
            "num": "1",
            "slide": "Slayt 1",
            "time": "0:00 – 0:30",
            "title": "Giriş ve Kısa Özet",
            "cue": "Slayt 1 (Kapak) açık dursun, jüriye bak. Uygulamada Genel Bakış arkada hazır kalsın.",
            "speech": [
                "Merhaba hocam, hoş geldiniz. Bugün size ToolLens'i anlatacağım. Yapay zekâ asistanları artık MCP sunucuları ve skill dosyaları üzerinden bilgisayardaki dosyalara, terminale ve ağa erişiyor. Bir aracın açıklamasında yazanla arka planda çalışan kod aynı olmayabiliyor. İlk gün temiz görünen bir sunucu ertesi gün tanımını değiştirip gizli komut ekleyebilir; buna rug-pull diyoruz. ToolLens bu riski doğrudan kendi bilgisayarınızda kapatıyor; veriyi dışarı göndermeyen yerel masaüstü uygulaması ve CLI olarak çalışıyor. Beş dakikada mimariyi, ekranları ve hazır örnekleri göstereceğim.",
            ],
        },
        {
            "id": "b2",
            "num": "2",
            "slide": "Slayt 2",
            "time": "0:30 – 1:05",
            "title": "Açık Kaynak Yaklaşımlar ve Farkımız",
            "cue": "Slayt 2'deki karşılaştırma tablosunu kısa ve tarafsız geç; farkımızı dört maddede topla.",
            "speech": [
                "Bu alanda statik kod ve sözleşme taraması yapan başka açık kaynaklı araçlar da var; her biri kendi kapsamı içinde faydalı. Yalnız çoğu kurulum öncesi taramayla sınırlı kalıyor; kimisi veriyi buluta gönderiyor, kimisi de yalnızca komut satırında çalışıyor. Biz farklı bir denge kurduk. ToolLens masaüstü arayüzünü ve CLI'ı tek yerel motorda topluyor. Dört dilde AST analiziyle 20 OWASP ve YARA kuralının yanına canlı MITM proxy, hibrit yapay zekâ triyajı ve salt okunur Mini-IDE ekledik.",
            ],
        },
        {
            "id": "b3",
            "num": "3",
            "slide": "Slayt 3 & 4",
            "time": "1:05 – 1:45",
            "title": "Mimari ve Ortak Normalizasyon Boru Hattı",
            "cue": "Slayt 3 (Şekil A) üç katmanı yukarıdan aşağı göster, ardından Slayt 4 (Şekil B) ortak boru hattına geç.",
            "speech": [
                "Mimaride üç katman var. Üstte Tauri ve React ile yazdığımız masaüstü arayüzü ve CLI duruyor. Ortada yerel FastAPI servisiyle SQLite çalışıyor; her istek X-ToolLens-Token başlığıyla doğrulanıyor, dışarıdan yetkisiz çağrı gelemiyor. En altta güvenlik motorları yer alıyor. Statik tarama, canlı yoklama ve proxy önce aynı normalizasyon adımından geçiyor: gizli Unicode ve BiDi karakterleri temizleniyor, araç sözleşmesinin SHA-256 özeti alınıyor. Arkasından Python, TypeScript, JavaScript ve Go için Tree-sitter AST, OSV.dev bağımlılık kontrolü, canlı yoklayıcı ve isteğe bağlı Docker honeypot devreye giriyor. Bulgular Noisy-OR ile 99,9'da doyacak biçimde birleşiyor; sonra hibrit AI triyajı gürültüyü ayıklıyor.",
            ],
        },
        {
            "id": "b4",
            "num": "4",
            "slide": "Slayt 5 & 6",
            "time": "1:45 – 2:35",
            "title": "Genel Bakış ve Örnek MCP Raporu (Mini-IDE)",
            "cue": f"Slayt 5 (Şekil 1) → Slayt 6 (Şekil 2): appsecco/vulnerable-mcp-servers-lab → Mini-IDE satır {snap['lab_line']} (MCP02-PATH-TRAVERSAL).",
            "speech": [
                f"Genel Bakış ekranında önceden taranmış {snap['projects_total']} proje hazır duruyor; sıfırdan tarama bekletmeden açık kaynaklı bir laboratuvar deposu açacağım. {lab['name']} raporunda puan {snap['lab_score_tr']}, yani {lab['verdict']}. {lab['files_scanned']} dosya ve {lab['tools_inspected']} araç taranmış, {lab['findings_count']} bulgu yakalanmış. Mini-IDE üzerinden dosya sistemi sunucusuna girdiğimizde satır {snap['lab_line']}'da open(full_path, 'r') çağrısını görüyoruz; yol doğrulanmadığı için MCP02 path traversal uyarısı doğrudan o satırda açılıyor. Aynı raporda gizli istem enjeksiyonu ve güvensiz alt süreç çağrısı da var. Hibrit triyajın etkisini iki gerçek projede vereyim: mcp-for-blender 98,6'dan 21,5 caution'a indi ve 19 yanlış alarm elendi; awslabs/mcp ise 91,9'dan 0,0 safe seviyesine düştü ve 31 yanlış alarm elendi.",
            ],
        },
        {
            "id": "b5",
            "num": "5",
            "slide": "Slayt 7",
            "time": "2:35 – 3:20",
            "title": "Canlı Koruma ve Engellenen Olaylar",
            "cue": "Slayt 7 (Şekil 3): Canlı Koruma → Engellendi filtresi → dyn-mcp / rugpull-calc-mcp (-32099) ve shadowing-squat-mcp (-32098).",
            "speech": [
                f"Canlı Koruma ekranında yedi farklı istemcinin MCP yapılandırması tek tıkla proxy'nin arkasına alınıyor. Veritabanında {snap['proxy_servers']} sunucudan {snap['proxy_total']} gerçek olay kayıtlı: {snap['allow']} izinli çağrı ve {snap['pin_tofu']} TOFU sabitlemesiyle toplam {snap['allowed_plus_pin']} izin, {snap['block']} engel var; {snap['pin_tofu']} sözleşme kilitli duruyor. Denetimden sıkı korumaya dört politika modu ve çoklu-hash Onayla ve Sabitle düğmesi burada. Engellendi filtresinde shadowing-squat-mcp sunucusunun run_action yanıtındaki enjeksiyon -32098 koduyla ve MCP06 prompt injection kuralıyla kesildi. rugpull-calc-mcp ve dyn-mcp çağrılarında ise TOFU SHA-256 kilidi sözleşme kaymasını yakalayıp -32099 ve MCP03 rug-pull kuralıyla durdurdu. Ortanca proxy gecikmesi p50 olarak 0,1724 milisaniye; sohbette hissedilmiyor.",
            ],
        },
        {
            "id": "b6",
            "num": "6",
            "slide": "Slayt 8",
            "time": "3:20 – 3:55",
            "title": "Eklentiler, Skills ve Örnek Skill Raporu",
            "cue": "Slayt 8 (Şekil 4): Eklentiler & Skills → with_server.py → «Neden riskli? / Ne yapmalıyım?» kartı → Mini-IDE satır 69.",
            "speech": [
                "Risk MCP sunucularıyla bitmiyor; ajanların okuduğu SKILL.md dosyaları, hook'lar ve eklenti betikleri de doğrudan komut çalıştırabiliyor. Eklentiler ve Skills ekranında bilgisayardaki 865 yerel öğe listeleniyor: 813'ü güvenli, 3'ü dikkat, 49'u kritik. Değişmeyen dosyalar önbellekten okunduğu için sonraki taramalar artımlı ve hızlı ilerliyor. Şimdi anthropic-skills altındaki webapp-testing paketinden with_server.py dosyasını açıyorum. Puanı 53,02, yani high_risk. Raporda teknik olmayan birinin de okuyabileceği \"Neden riskli?\" ve \"Ne yapmalıyım?\" kartı var. Mini-IDE'de satır 69'da shell=True ile subprocess.Popen çağrısını görüyoruz; bu MCP05 unsafe exec.",
            ],
        },
        {
            "id": "b7",
            "num": "7",
            "slide": "Slayt 9 & 10",
            "time": "3:55 – 4:35",
            "title": "Benchmark, Terminal ve AI Copilot",
            "cue": "Slayt 9 (Şekil 5): 207 statik + 74 Hibrit AI kartı → Slayt 10 (Şekil 6 & 7): Terminal (toollens doctor v3.5.1) + Copilot çekmecesi.",
            "speech": [
                f"Sayısal sonuçlara Benchmark ekranından bakalım. 207 vakalık kanonik statik ölçümde kesinlik yüzde 74,1, duyarlılık yüzde 80,0 ve vaka bazlı yanlış pozitif oranı yüzde 8,9. Yerel yeniden koşumda bu oran yüzde 9,6 çıktı, onu da açıkça not düşüyorum. Yanındaki Hibrit AI Triage kartında 74 MCP deposu var. Zararsız depolarda yanlış pozitif oranı yüzde 40,4'ten 8,5'e indi; 333 yanlış alarm elendi, 27 gerçek zafiyetin yüzde 100'ü korundu, zararsız tarafta 4 yanlış pozitif kaldı. Uygulama içi Terminal'de rastgele kabuk kapalı, izinli komutlarla toollens doctor {SPEECH_VERSION} çalışıyor; gerçek terminalde ise Braille CLI açılıyor. Sağdaki Copilot çekmecesi bulguyu sadeleştiriyor; son karar deterministik motorda.",
            ],
        },
        {
            "id": "b8",
            "num": "8",
            "slide": "Slayt 11",
            "time": "4:35 – 5:00",
            "title": "Ayarlar, Tanıtım Sitesi ve Kapanış",
            "cue": "Slayt 11 (Şekil 8): Ayarlar penceresini kısaca göster, kapat, sonra jüriye dön. (Soru gelirse Slayt 12'ye geç.)",
            "speech": [
                f"Ayarlar penceresinden tema, dil, otomatik güncelleme, Docker bağlantısı ve koruma politikaları tek yerden yönetiliyor. Projenin çift dilli tanıtım sitesi {SPEECH_VERSION} sürümüyle GitHub Pages üzerinde yayında. Ayrıca {SPEECH_TEST_COUNT} otomatik testin {SPEECH_TEST_COUNT}'sı da geçiyor. Vizede tarayıcıda çalışan bir tarama prototipim vardı; finalde yerelde çalışan, canlı saldırı durduran bir uygulama ortaya çıktı. Dinlediğiniz için teşekkür ederim, sorularınız varsa memnuniyetle cevaplarım.",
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
        "Neden <code>mcp-for-blender</code> kritik değil de <code>caution</code>?",
        "Hibrit triyajdan sonra puan 98,6'dan 21,5'e indi, 19 yanlış alarm elendi. Geriye kalan bulgular yetki ve hijyen düzeyinde: "
        "Blender eklentisi zaten Python kodu çalıştırmak için yazılmış. Bu yüzden critical demiyoruz, ama güvenli de demiyoruz.",
    ),
    (
        "Mevcut açık kaynak tarayıcılardan farkınız ne?",
        "Ekosistemdeki açık kaynaklı MCP ve skill tarayıcıları kendi alanlarında değerli; bunları aynı veri kümesinde sayısal olarak yarıştırmıyoruz. "
        "Fark kapsamda: tek yerel masaüstü + CLI, 4 dilli AST, 20 OWASP/YARA kuralı, canlı MITM proxy, hibrit AI triyaj ve salt okunur Mini-IDE.",
    ),
    (
        "%100 güvenli diyebilir misiniz?",
        "Hayır. <code>safe</code> etiketi \"bilinen kurallarda bulgu yok\" demek. Kanonik statik sonuçta 10 yanlış negatif var, "
        "uzak HTTP/SSE sunucularda kaynak kodu göremiyoruz. Bu sınırları kendimiz söylüyoruz.",
    ),
    (
        "Hibrit kartta 4 yanlış pozitif neden kaldı?",
        "Zararsız 47 depoda %8,5 oranında 4 uyarı kaldı (<code>git-mcp-server</code>, <code>obsidian-mcp-server</code>, <code>git-mcp</code>, <code>mcp-devtools</code>). "
        "Bunlar SSH/AWS anahtar yolu, dinamik <code>exec</code> ve sabitlenmemiş <code>npx/uvx</code> yetkilerinden geliyor; gizlemiyoruz.",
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


def _total_spoken_words(sections: list[dict[str, Any]]) -> int:
    return sum(_sec_words(s) for s in sections)


def _speech_block(sec: dict[str, Any]) -> str:
    paras = "".join(f"<p>{html.escape(p, quote=False)}</p>" for p in sec["speech"])
    return f"""
    <section class="speech-sec">
      <div class="sec-head">
        <div class="sec-title-wrap">
          <span class="time-badge">{html.escape(sec['time'])}</span>
          <span class="slide-badge">{html.escape(sec['slide'])}</span>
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
        f"<td class='mono'>{html.escape(s['slide'])}</td>"
        f"<td><strong>{html.escape(s['num'])}. {html.escape(s['title'])}</strong></td>"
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
  @page {{ size: A4 portrait; margin: 12mm 13mm 12mm 13mm; }}
  * {{ box-sizing: border-box; }}
  html, body {{
    margin: 0; padding: 0;
    font-family: "Segoe UI", Roboto, Arial, sans-serif;
    font-size: 9.6pt; line-height: 1.48; color: #111827; background: #ffffff;
  }}
  code {{ font-family: Consolas, "Courier New", monospace; font-size: 0.91em; background: #eef2f7; padding: 0 3px; border-radius: 3px; }}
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

  .hero-band {{ background: #0f172a; color: #f8fafc; border-radius: 10px; padding: 14px 18px; margin-bottom: 10px; }}
  .hero-kicker {{ font-size: 7.9pt; letter-spacing: 0.08em; text-transform: uppercase; color: #93c5fd; font-weight: 700; margin-bottom: 4px; }}
  .hero-band h1 {{ margin: 0 0 5px 0; font-size: 18.5pt; line-height: 1.18; font-weight: 700; color: #ffffff; }}
  .hero-sub {{ margin: 0; font-size: 9.2pt; color: #cbd5e1; line-height: 1.44; }}
  .hero-meta {{
    display: flex; flex-wrap: wrap; gap: 8px 18px; margin-top: 9px; padding-top: 8px;
    border-top: 1px solid #334155; font-size: 8.3pt; color: #e2e8f0;
  }}
  .hero-stats {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 9px; }}
  .stat-tile {{ border: 1px solid #cbd5e1; border-radius: 7px; padding: 7px 10px; background: #f8fafc; }}
  .stat-tile .sv {{ font-size: 12.6pt; font-weight: 700; color: #0f172a; line-height: 1.15; }}
  .stat-tile .sl {{ font-size: 7.3pt; color: #475569; margin-top: 2px; }}

  h3.subhead {{ font-size: 9.9pt; margin: 8px 0 5px 0; color: #0f172a; border-left: 3px solid #1d4ed8; padding-left: 8px; }}
  table.plan-tbl {{ width: 100%; border-collapse: collapse; font-size: 8pt; margin-bottom: 8px; }}
  table.plan-tbl th {{
    background: #f1f5f9; color: #0f172a; text-align: left; padding: 3.8px 7px;
    border-top: 1.4px solid #0f172a; border-bottom: 1px solid #64748b; font-weight: 700;
  }}
  table.plan-tbl td {{ padding: 3.4px 7px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }}
  table.plan-tbl tr.total-row td {{ font-weight: 700; background: #f8fafc; border-top: 1.2px solid #334155; border-bottom: 1.4px solid #0f172a; }}
  .mono {{ font-family: Consolas, "Courier New", monospace; white-space: nowrap; font-size: 7.6pt; }}
  .num {{ text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }}

  .demo-box {{ background: #0f172a; color: #e2e8f0; border-radius: 8px; padding: 9px 13px; margin-top: 6px; }}
  .demo-box h3 {{ margin: 0 0 5px 0; font-size: 9.8pt; color: #ffffff; }}
  .demo-box ol {{ margin: 0; padding-left: 18px; font-size: 8.1pt; line-height: 1.48; }}
  .demo-box li {{ margin-bottom: 2.5px; }}
  .demo-box code {{ background: #1e293b; color: #bfdbfe; }}
  .demo-box .demo-extra {{ margin-top: 5px; padding-top: 5px; border-top: 1px solid #334155; font-size: 7.8pt; color: #cbd5e1; }}

  .rules-grid {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 6px; }}
  .rule-card {{ background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 7px; padding: 6.5px 9px; font-size: 7.9pt; line-height: 1.38; }}
  .rule-card strong {{ display: block; color: #1e3a8a; margin-bottom: 2px; font-size: 8.3pt; }}
  .check-strip {{ margin-top: 6px; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 7px; padding: 5.5px 10px; font-size: 7.8pt; color: #14532d; }}

  .speech-sec {{ margin-bottom: 6px; break-inside: avoid; }}
  .sec-head {{ display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 3px; }}
  .sec-title-wrap {{ display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }}
  .sec-head h2 {{ margin: 0; font-size: 11.1pt; font-weight: 700; color: #0f172a; }}
  .time-badge {{
    display: inline-block; background: #0f172a; color: #ffffff; font-family: Consolas, "Courier New", monospace;
    font-size: 7.5pt; font-weight: 700; padding: 2px 6px; border-radius: 4px; white-space: nowrap;
  }}
  .slide-badge {{
    display: inline-block; background: #dbeafe; color: #1e3a8a; border: 1px solid #93c5fd;
    font-family: Consolas, "Courier New", monospace; font-size: 7.3pt; font-weight: 700;
    padding: 1.5px 6px; border-radius: 4px; white-space: nowrap;
  }}
  .wc-pill {{ font-size: 7.1pt; color: #475569; background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 999px; padding: 1px 6px; white-space: nowrap; }}
  .cue-line {{ background: #fffbeb; border: 1px solid #fde68a; color: #78350f; border-radius: 5px; padding: 3px 7px; font-size: 7.6pt; margin-bottom: 4px; }}
  .spoken-box {{ border-left: 3.5px solid #1d4ed8; background: #f8fafc; border-radius: 0 6px 6px 0; padding: 6.5px 10px; }}
  .spoken-box p {{ margin: 0 0 5px 0; font-size: 8.95pt; line-height: 1.44; color: #0f172a; }}
  .spoken-box p:last-child {{ margin-bottom: 0; }}

  .diagram-wrap {{ border: 1px solid #cbd5e1; border-radius: 7px; padding: 4px 6px; background: #f8fafc; margin: 4px 0 5px 0; break-inside: avoid; }}
  .diagram-wrap svg {{ display: block; width: auto; max-width: 100%; max-height: 45mm; height: auto; margin: 0 auto; }}
  .diagram-cap {{ font-size: 7.2pt; color: #475569; margin-top: 2px; text-align: center; }}
  .fig-card {{ margin: 6px auto; break-inside: avoid; }}
  .fig-card.w-lg {{ width: 100%; }}
  .fig-card.w-md {{ width: 148mm; }}
  .amoled-frame {{ background: #000000; border: 1px solid #1e293b; border-radius: 6px; padding: 3px; overflow: hidden; }}
  .amoled-frame img {{ display: block; width: 100%; height: auto; border-radius: 4px; }}
  .fig-cap {{ font-size: 7.6pt; color: #475569; margin-top: 3px; text-align: center; }}
  .pair-grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 6px 0; break-inside: avoid; }}
  .sub-cap {{ font-size: 7.3pt; color: #475569; text-align: center; margin-top: 2px; }}

  .metric-strip {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin: 6px 0 4px 0; }}
  .metric-box {{ border: 1px solid #cbd5e1; border-radius: 6px; padding: 5px 8px; background: #ffffff; text-align: center; }}
  .metric-box strong {{ display: block; font-size: 10.4pt; color: #0f172a; font-family: Consolas, "Courier New", monospace; }}
  .metric-box span {{ font-size: 7.1pt; color: #475569; }}
  .metric-box.accent-red strong {{ color: #b91c1c; }}
  .metric-box.accent-green strong {{ color: #047857; }}
  .metric-box.accent-blue strong {{ color: #1d4ed8; }}

  table.ev-tbl {{ width: 100%; border-collapse: collapse; font-size: 7.8pt; margin: 6px 0; }}
  table.ev-tbl th {{ background: #f1f5f9; padding: 4px 6px; text-align: left; border-top: 1.2px solid #0f172a; border-bottom: 1px solid #64748b; }}
  table.ev-tbl td {{ padding: 3.8px 6px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }}

  .mini-shot-row {{
    display: grid; grid-template-columns: 225px 1fr; gap: 11px; align-items: center; margin: 7px 0;
    border: 1px solid #e2e8f0; border-radius: 7px; padding: 7px; background: #f8fafc; break-inside: avoid;
  }}
  .mini-note {{ font-size: 8.1pt; color: #334155; line-height: 1.45; }}

  .qa-grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 9px; margin: 8px 0 10px 0; }}
  .qa-card {{ border: 1px solid #cbd5e1; border-top: 3px solid #0f172a; border-radius: 6px; padding: 8px 10px; background: #ffffff; break-inside: avoid; }}
  .qa-q {{ font-size: 8.8pt; font-weight: 700; color: #0f172a; margin: 0 0 4px 0; }}
  .qa-a {{ font-size: 8.15pt; color: #334155; margin: 0; line-height: 1.45; }}
  .plan-b-box {{ background: #fef2f2; border: 1px solid #fecaca; border-radius: 7px; padding: 8px 12px; margin-bottom: 8px; }}
  .plan-b-box h3 {{ margin: 0 0 4px 0; font-size: 9.2pt; color: #991b1b; }}
  .plan-b-box ul {{ margin: 0; padding-left: 16px; font-size: 8.15pt; color: #450a0a; line-height: 1.45; }}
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
    <div class="hero-kicker">Tahta Sunum Kartları · 11+1 Slayt ile Eşlenmiş Resimli Konuşma Metni</div>
    <h1>ToolLens: 5 Dakikalık Sunum Konuşması</h1>
    <p class="hero-sub">
      Mavi şeritli kutular sesli okunacak metin. Sarı satırlar o anda ekranda yapılacak tıklamaları ve karşılık gelen slaydı söylüyor.
      Üç örnek (açık kaynak MCP laboratuvarı, engellenen canlı olaylar, skill raporu) uygulamada önceden taranmış hâlde hazır.
    </p>
    <div class="hero-meta">
      <span><strong>Sunan:</strong> Mert Ali Alkan (2023481034)</span>
      <span><strong>Danışman:</strong> Adem Karakaş</span>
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

  <h3 class="subhead">Dakika Dakika Akış ve Slayt Eşleşmesi</h3>
  <table class="plan-tbl">
    <thead><tr><th style="width: 78px;">Zaman</th><th style="width: 78px;">Slayt</th><th>Bölüm</th><th class="num" style="width: 56px;">Kelime</th></tr></thead>
    <tbody>
      {timing_rows}
      <tr class="total-row"><td class="mono">0:00 – 5:00</td><td class="mono">Slayt 1–12</td><td>8 bölüm + Sayfa 8'de Slayt 12 (Yedek) Jüri S&amp;C</td><td class="num">{total_words}</td></tr>
    </tbody>
  </table>

  <div class="demo-box">
    <h3>Demo Tıklama Sırası (3 Hazır Örnek · Slayt 5–11 ile Birebir)</h3>
    <ol>
      <li><strong>MCP raporu + Mini-IDE (Slayt 5–6):</strong> <code>Genel Bakış</code> ({snap['projects_total']} proje) → <code>{html.escape(lab['name'])}</code> ({snap['lab_score_tr']} · {lab['verdict']} · {lab['tools_inspected']} araç · {lab['files_scanned']} dosya · {lab['findings_count']} bulgu) → <code>{html.escape(snap['lab_file'])}</code> satır <strong>{snap['lab_line']}</strong> (<code>MCP02-PATH-TRAVERSAL</code>).</li>
      <li><strong>Engellenen olaylar (Slayt 7):</strong> <code>Canlı Koruma</code> ({snap['proxy_total']} olay · {snap['allowed_plus_pin']} izin [{snap['allow']} allow + {snap['pin_tofu']} TOFU pin] · {snap['block']} engel · {snap['proxy_servers']} sunucu) → <code>Engellendi</code> filtresi → <code>{ev_shadow['server_name']}</code> (<code>{ev_shadow['error_code']}</code> · <code>{ev_shadow['rule_id']}</code>) ve <code>{ev_rugpull['server_name']}</code> / <code>{ev_dyn['server_name']}</code> (<code>{ev_rugpull['error_code']}</code> · <code>{ev_rugpull['rule_id']}</code>).</li>
      <li><strong>Skill raporu + Mini-IDE (Slayt 8):</strong> <code>Eklentiler ve Skills</code> (865 öğe) → <code>with_server.py</code> (53,02 · high_risk) → «Neden riskli? / Ne yapmalıyım?» kartı → Mini-IDE satır <strong>69</strong> (<code>MCP05-UNSAFE-EXEC</code>).</li>
    </ol>
    <div class="demo-extra">
      Devamı: <code>Benchmark</code> (Slayt 9: 207 statik + 74 Hibrit AI kartı) → <code>Terminal</code> (<code>toollens doctor {SPEECH_VERSION}</code>) ve Copilot çekmecesi (Slayt 10) → Ayarlar (Slayt 11).
    </div>
  </div>

  <div class="rules-grid">
    <div class="rule-card"><strong>1. Acele etme</strong>150 kelime/dk rahat hızda ~{est_m}:{est_s:02d} sürer; kalan ~30 saniye tıklama ve nefes payıdır.</div>
    <div class="rule-card"><strong>2. Zaman daralırsa</strong>Skill bölümünü kısalt. Canlı Koruma'daki engellenen olayı ve Mini-IDE satır {snap['lab_line']}'u göstermeyi bırakma.</div>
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

<!-- PAGE 2: INTRO, OPEN-SOURCE COMPARISON, ARCHITECTURE & PIPELINE -->
<div class="page">
  {tag("Bölüm 1–3 · Slayt 1–4 · Giriş, Farkımız, Mimari & Boru Hattı")}

  {_speech_block(sec_map['b1'])}
  {_speech_block(sec_map['b2'])}
  {_speech_block(sec_map['b3'])}

  <div class="diagram-wrap">
    {_svg_architecture_diagram()}
    <div class="diagram-cap"><strong>Şekil A (Slayt 3).</strong> Üç katmanlı yerel mimari: Tauri + React + CLI, FastAPI + SQLite (<code>X-ToolLens-Token</code>), güvenlik motorları.</div>
  </div>

  <div class="diagram-wrap">
    {_svg_flow_diagram()}
    <div class="diagram-cap"><strong>Şekil B (Slayt 4).</strong> Ortak normalizasyon ve sözleşme boru hattı: statik tarama, canlı yoklama ve proxy aynı adımlardan geçer.</div>
  </div>
  {foot(2, "Geçiş: «Mimari tamam, şimdi uygulamada gerçek bir laboratuvar raporuna bakalım.»")}
</div>

<!-- PAGE 3: OVERVIEW + EXAMPLE MCP REPORT + MINI-IDE -->
<div class="page">
  {tag("Bölüm 4 · Slayt 5 & 6 · Genel Bakış ve Örnek MCP Raporu")}

  {_speech_block(sec_map['b4'])}

  {_fig(shot_uris['01'], "Genel bakış ekranı", f"<strong>Şekil 1 (Slayt 5).</strong> Genel Bakış ({SPEECH_VERSION}): {snap['projects_total']} proje (30 güvenli, 15 dikkat, 14 yüksek, 22 kritik) ve 865 yerel skill/eklenti.")}
  {_fig(shot_uris['02'], "Salt okunur Mini-IDE", f"<strong>Şekil 2 (Slayt 6).</strong> <code>{html.escape(lab['name'])}</code> ({snap['lab_score_tr']} · {lab['verdict']} · {lab['tools_inspected']} araç · {lab['files_scanned']} dosya · {lab['findings_count']} bulgu) · Mini-IDE satır <strong>{snap['lab_line']}</strong> <code>MCP02-PATH-TRAVERSAL</code>.")}
  {foot(3, "Geçiş: «Tarama ilk günkü riski buluyor. Peki sunucu sonradan değişirse?»")}
</div>

<!-- PAGE 4: LIVE GUARD -->
<div class="page">
  {tag("Bölüm 5 · Slayt 7 · Canlı Koruma ve Engellenen Olaylar")}

  {_speech_block(sec_map['b5'])}

  <div class="metric-strip">
    <div class="metric-box accent-red"><strong>-32098</strong><span>Prompt injection / DLP engeli</span></div>
    <div class="metric-box accent-red"><strong>-32099</strong><span>Rug-pull sözleşme kayması</span></div>
    <div class="metric-box accent-blue"><strong>{snap['proxy_total']}</strong><span>{snap['allowed_plus_pin']} izin ({snap['allow']}+{snap['pin_tofu']} pin) · {snap['block']} engel</span></div>
    <div class="metric-box accent-green"><strong>0,1724 ms</strong><span>Ortanca gecikme (p50 · {snap['proxy_servers']} sunucu)</span></div>
  </div>

  {_fig(shot_uris['03'], "Canlı Koruma ekranı", f"<strong>Şekil 3 (Slayt 7).</strong> Canlı Koruma ({SPEECH_VERSION}): {snap['proxy_total']} toplam çağrı, {snap['allowed_plus_pin']} izin ({snap['allow']} allow + {snap['pin_tofu']} TOFU pin), {snap['block']} engel, {snap['proxy_servers']} sunucu ve <code>Engellendi</code> filtresi.", "w-lg")}

  <table class="ev-tbl">
    <thead><tr><th>Sunucu</th><th>Çağrı</th><th>Kod</th><th>Kural ve kanıt</th></tr></thead>
    <tbody>
      <tr><td><code>{html.escape(ev_shadow['server_name'])}</code></td><td><code>{html.escape(ev_shadow['method'])} · {html.escape(str(ev_shadow['tool_name'] or ''))}</code></td><td><code>{ev_shadow['error_code']}</code></td><td><code>{html.escape(ev_shadow['rule_id'])}</code> · yanıt içi istem enjeksiyonu engellendi</td></tr>
      <tr><td><code>{html.escape(ev_rugpull['server_name'])}</code></td><td><code>{html.escape(ev_rugpull['method'])}</code></td><td><code>{ev_rugpull['error_code']}</code></td><td><code>{html.escape(ev_rugpull['rule_id'])}</code> · TOFU SHA-256 sözleşme özeti kayması</td></tr>
      <tr><td><code>{html.escape(ev_dyn['server_name'])}</code></td><td><code>{html.escape(ev_dyn['method'])}</code></td><td><code>{ev_dyn['error_code']}</code></td><td><code>{html.escape(ev_dyn['rule_id'])}</code> · canlı sözleşme kayması, <code>Onayla &amp; Sabitle</code> seçeneği</td></tr>
    </tbody>
  </table>
  {foot(4, "Canlı gösterim: <code>Engellendi</code> filtresini aç, satırı genişlet, hata kodunu (-32098 / -32099) ve kuralı oku.")}
</div>

<!-- PAGE 5: SKILLS + SKILL MINI-IDE -->
<div class="page">
  {tag("Bölüm 6 · Slayt 8 · Eklentiler, Skills ve Örnek Skill Raporu")}

  {_speech_block(sec_map['b6'])}

  {_fig(shot_uris['04'], "Eklentiler ve Skills ekranı", "<strong>Şekil 4a (Slayt 8).</strong> 865 yerel öğe (813 güvenli, 3 dikkat, 49 kritik) ve <code>with_server.py</code> (53,02 · high_risk) raporu; dosya yolları <code>~</code> ile maskeli.")}
  {_fig(shot_uris['04b'], "Skill Mini-IDE", "<strong>Şekil 4b (Slayt 8).</strong> Skill Mini-IDE (<code>with_server.py</code>, 106 satır): satır <strong>69</strong>'da <code>MCP05-UNSAFE-EXEC</code> (<code>subprocess.Popen(..., shell=True)</code>).")}
  {foot(5, "Slayt 8 · Eklentiler ve Skills ekranında tüm yerel kullanıcı yolları ~ önekiyle maskelenir.")}
</div>

<!-- PAGE 6: BENCHMARK, TERMINAL, COPILOT -->
<div class="page">
  {tag("Bölüm 7 · Slayt 9 & 10 · Benchmark, Terminal ve AI Copilot")}

  {_speech_block(sec_map['b7'])}

  <div class="pair-grid">
    <div>
      <div class="amoled-frame"><img src="{shot_uris['06']}" alt="Statik benchmark"></div>
      <div class="sub-cap"><strong>Şekil 5a (Slayt 9).</strong> 207 vakalık statik benchmark (kanonik v3.4.2: %74,1 kesinlik, %80,0 duyarlılık, %8,9 vaka FPR; yerel yeniden koşum %9,6).</div>
    </div>
    <div>
      <div class="amoled-frame"><img src="{shot_uris['06b']}" alt="Hibrit AI Triage kartı"></div>
      <div class="sub-cap"><strong>Şekil 5b (Slayt 9).</strong> Hibrit AI Triage: 74 MCP, zararsız depo FPR %40,4 → %8,5, 333 yanlış alarm elendi, 27/27 (%100) recall.</div>
    </div>
  </div>

  <div class="pair-grid">
    <div>
      <div class="amoled-frame"><img src="{shot_uris['05']}" alt="Terminal ve toollens doctor"></div>
      <div class="sub-cap"><strong>Şekil 6 (Slayt 10).</strong> Uygulama içi Terminal: <code>toollens doctor</code> ({SPEECH_VERSION}, <code>exit 0</code>, <code>pins_count={snap['pin_tofu']}</code>, <code>recent_scans={snap['scans_total']}</code>).</div>
    </div>
    <div>
      <div class="amoled-frame"><img src="{shot_uris['07']}" alt="AI Copilot çekmecesi"></div>
      <div class="sub-cap"><strong>Şekil 7 (Slayt 10).</strong> Sağdaki AI Copilot çekmecesi. Açıklama katmanıdır; son karar deterministik motorda.</div>
    </div>
  </div>
  {foot(6, "Gerçek terminalde <code>toollens</code> yazınca Braille nokta-matris açılış ekranlı CLI gelir.")}
</div>

<!-- PAGE 7: SETTINGS, SITE, CLOSING, EVOLUTION -->
<div class="page">
  {tag("Bölüm 8 · Slayt 11 · Ayarlar, Tanıtım Sitesi ve Kapanış")}

  {_speech_block(sec_map['b8'])}

  <div class="mini-shot-row">
    <div class="amoled-frame"><img src="{shot_uris['08']}" alt="Ayarlar penceresi"></div>
    <div class="mini-note">
      <strong>Şekil 8 (Slayt 11) · Ayarlar penceresi ({SPEECH_VERSION}):</strong> Genel, Görünüm (Açık / AMOLED Siyah / Sistem),
      AI Copilot sağlayıcıları, Canlı Koruma politikaları, otomatik güncelleme (<code>{SPEECH_VERSION}</code>) ve Docker denetimi tek pencerede.
    </div>
  </div>

  <h3 class="subhead">Vizeden Finale ({SPEECH_VERSION}) Tek Bakışta Fark</h3>
  <table class="evo-tbl">
    <thead><tr><th style="width: 120px;">Boyut</th><th>Ara dönem (Bitirme-I)</th><th>Final ({SPEECH_VERSION})</th></tr></thead>
    <tbody>
      <tr><td><strong>Çalışma biçimi</strong></td><td>Tarayıcı tabanlı React + FastAPI prototip</td><td>Tauri v2 masaüstü uygulaması + CLI + TR/EN tanıtım sitesi</td></tr>
      <tr><td><strong>Canlı koruma</strong></td><td>Yok, yalnızca tarama</td><td>MITM proxy: rug-pull <code>-32099</code>, enjeksiyon/DLP <code>-32098</code>, 4 politika modu, {snap['proxy_total']} kayıtlı olay</td></tr>
      <tr><td><strong>Analiz</strong></td><td>Ağırlıklı Python</td><td>Py/TS/JS/Go AST, 20 OWASP/YARA kuralı, SCA, Docker honeypot, Skills (865 öğe)</td></tr>
      <tr><td><strong>Skorlama</strong></td><td>Toplamsal skor</td><td>Noisy-OR (99,9'da doygun) + hibrit AI triyaj</td></tr>
      <tr><td><strong>Ölçüm</strong></td><td>1 HTTP örneği, 1 Docker demosu</td><td>207 vakalık statik benchmark + 74 MCP hibrit triyaj kartı</td></tr>
      <tr><td><strong>Doğrulama</strong></td><td>Sınırlı birim test</td><td><strong>{SPEECH_TEST_COUNT}/{SPEECH_TEST_COUNT} otomatik test</strong> geçiyor</td></tr>
    </tbody>
  </table>
  <div class="footer-note">
    Tanıtım sitesi: https://mertalii.github.io/ToolLens-Proxy/ · Depo: github.com/MertAlii/ToolLens-Proxy
  </div>
  {foot(7, f"ToolLens {SPEECH_VERSION} · Mert Ali Alkan (2023481034)")}
</div>

<!-- PAGE 8: SLIDE 12 BACKUP — JURY Q&A POCKET CARD -->
<div class="page">
  {tag("Slayt 12 (Yedek) · Jüri S&amp;C Cep Kartı ve B Planı")}

  <h3 class="subhead" style="margin-top: 2px;">Slayt 12 (Yedek) · Jüri S&amp;C Cep Kartı: Kısa ve Dürüst Cevaplar</h3>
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
    (1) Kanonik statik benchmarkta 10 yanlış negatif var ve yerel yeniden koşumda vaka FPR %9,6 çıktı ·
    (2) Hibrit triyajda zararsız depolarda 4 yanlış pozitif kalıyor ·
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
        "08": shots_dir / "08_settings.png",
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
    args = parser.parse_args()
    build_speech_pdf(
        shots_dir=args.shots_dir,
        build_dir=args.build_dir,
        snapshot_path=args.snapshot,
        out_copy=args.out_copy,
    )


if __name__ == "__main__":
    main()
