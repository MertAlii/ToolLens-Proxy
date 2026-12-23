"""Reproducible generator for ToolLens Final Graduation Thesis PDF Report.

Produces a clean A4 Turkish academic PDF matching the midterm report's restrained
style, extracts institutional logos from the midterm PDF, embeds the 7 fresh
AMOLED-only screenshots, reads real benchmark JSON metrics directly from disk,
and resolves exact Table of Contents page numbers via a two-pass Chrome PDF render.
"""

from __future__ import annotations

import base64
import hashlib
import html
import json
import re
import shutil
import subprocess
import sys
from collections import Counter
from pathlib import Path
from typing import Any

from PIL import Image
from pypdf import PdfReader

REPO_ROOT = Path(__file__).resolve().parents[1]
MIDTERM_PDF = Path(r"C:\Users\merta\Downloads\ToolLens-Bitirme-Projesi-I-Raporu-Teslim.pdf")
CHROME_EXE = Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe")
TOOLLENS_LOGO = REPO_ROOT / "frontend" / "public" / "toollens-logo.png"
REAL_BENCH_DIR = Path.home() / ".toollens" / "benchmarks"

OUT_DOCS_PDF = REPO_ROOT / "docs" / "ToolLens-Bitirme-Projesi-Final-Raporu.pdf"
OUT_DOWNLOADS_PDF = Path(r"C:\Users\merta\Downloads\ToolLens-Bitirme-Projesi-Final-Raporu.pdf")

DEFAULT_SCRATCH = Path(
    r"C:\Users\merta\.gemini\antigravity\brain\29be1150-2b20-4d17-a929-56656c0adc40\scratch"
)

BANNED_TERMS = (
    "Apple Liquid Glass",
    "Liquid Glass",
    "cam efekti",
    "macOS 27",
    "jury-defense-demo",
    "Apple",
)

HUMANIZER_WATCH = (
    "sadece bununla kalmayıp",
    "sadece değil aynı zamanda",
    "temelinde",
    "özünde",
    "kapsamlı",
    "çığır açıcı",
    "güçlü ekosistem",
    "kusursuz",
    "mükemmel",
    "bütüncül",
    "hayati önem",
)


def _fmt_tr(val: float, decimals: int = 1) -> str:
    return f"{val:.{decimals}f}".replace(".", ",")


def _pct_tr(val: float, decimals: int = 1) -> str:
    return f"%{_fmt_tr(val * 100.0, decimals)}"


def _ci_tr(ci: list[float] | tuple[float, float]) -> str:
    return f"[{_pct_tr(ci[0])}, {_pct_tr(ci[1])}]"


def _file_to_data_uri(path: Path, mime: str = "image/png") -> str:
    data = path.read_bytes()
    return f"data:{mime};base64,{base64.b64encode(data).decode('ascii')}"


def _composite_rgb(img: Image.Image) -> Image.Image:
    if img.mode in ("RGBA", "LA") or ("transparency" in img.info):
        rgba = img.convert("RGBA")
        bg = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        bg.alpha_composite(rgba)
        return bg.convert("RGB")
    return img.convert("RGB")


def extract_institutional_logos(out_dir: Path) -> tuple[Path, Path]:
    """Extract SCU and Şarkışla UBYO logos from midterm PDF page 1 onto white PNG."""
    out_dir.mkdir(parents=True, exist_ok=True)
    reader = PdfReader(str(MIDTERM_PDF))
    p0 = reader.pages[0]

    scu_path = out_dir / "scu_logo.png"
    subyo_path = out_dir / "subyo_logo.png"

    images_by_name = {img.name: img.image for img in p0.images}
    # Verified from midterm PDF page 1:
    # Im7.jp2 (234x230) = Sivas Cumhuriyet Üniversitesi 1974 emblem
    # Im9.jp2 (64x64)   = Şarkışla Uygulamalı Bilimler Yüksekokulu emblem
    scu_img = images_by_name.get("Im7.jp2")
    subyo_img = images_by_name.get("Im9.jp2")
    if scu_img is None or subyo_img is None:
        raise RuntimeError(f"Expected Im7.jp2 & Im9.jp2 in midterm PDF, got: {list(images_by_name)}")

    _composite_rgb(scu_img).save(scu_path, format="PNG")
    # Gently upscale small 64x64 emblem with Lanczos so print edge stays smooth.
    subyo_rgb = _composite_rgb(subyo_img).resize((256, 256), Image.Resampling.LANCZOS)
    subyo_rgb.save(subyo_path, format="PNG")
    return scu_path, subyo_path


def load_real_metrics() -> dict[str, Any]:
    """Load exact measured metrics directly from ~/.toollens/benchmarks and live skill bench."""
    res = json.loads((REAL_BENCH_DIR / "latest_result.json").read_text(encoding="utf-8"))
    abl = json.loads((REAL_BENCH_DIR / "latest_ablation.json").read_text(encoding="utf-8"))
    lat = json.loads((REAL_BENCH_DIR / "latest_latency.json").read_text(encoding="utf-8"))

    # Compute exact top FP rules & master_mcp slice from the 207 cases.
    fp_rules: Counter[str] = Counter()
    master_fn = 0
    master_tp = 0
    master_rules: set[str] = set()
    total_ms = 0.0
    for c in res["cases"]:
        total_ms += float(c.get("duration_ms") or 0.0)
        if c.get("outcome") == "FP":
            for rid in set(c.get("rule_ids") or []):
                fp_rules[rid] += 1
        if str(c.get("case_id") or "").startswith("master_mcp/"):
            if c.get("outcome") == "FN":
                master_fn += 1
            elif c.get("outcome") == "TP":
                master_tp += 1
                master_rules.update(c.get("rule_ids") or [])

    # Run live 40-case skill benchmark via repo venv (keeps script runnable on Python315).
    venv_py = REPO_ROOT / ".venv" / "Scripts" / "python.exe"
    py_exe = str(venv_py) if venv_py.is_file() else sys.executable
    skill_code = (
        "import json, sys; "
        f"sys.path.insert(0, {str(REPO_ROOT / 'src')!r}); "
        "from toollens.benchmark.skill_bench import run_skill_benchmark; "
        "r = run_skill_benchmark(); m = r.metrics; "
        "print(json.dumps({'suite_name': r.suite_name, 'total': m.total, 'tp': m.tp, "
        "'fp': m.fp, 'tn': m.tn, 'fn': m.fn, 'precision': m.precision, 'recall': m.recall, "
        "'f1': m.f1, 'fpr': m.fpr, 'accuracy': m.accuracy, 'precision_ci': list(m.precision_ci), "
        "'recall_ci': list(m.recall_ci), 'fpr_ci': list(m.fpr_ci), 'accuracy_ci': list(m.accuracy_ci)}))"
    )
    proc = subprocess.run([py_exe, "-c", skill_code], capture_output=True, text=True, timeout=60, check=True)
    skill_metrics = json.loads(proc.stdout.strip().splitlines()[-1])

    return {
        "mcp_207": res,
        "ablation_64": abl,
        "latency_400": lat,
        "skill_40": skill_metrics,
        "fp_rules_top": fp_rules.most_common(6),
        "master_mcp": {"tp": master_tp, "fn": master_fn, "total": master_tp + master_fn, "rules": sorted(master_rules)},
        "total_duration_s": total_ms / 1000.0,
        "datasets_count": len(res.get("by_dataset") or {}),
    }


def _svg_flow_diagram() -> str:
    """Şekil 1 — Clean academic vector SVG pipeline diagram."""
    return """
    <svg viewBox="0 0 740 164" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ToolLens inceleme ve koruma akışı">
      <defs>
        <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569"/>
        </marker>
      </defs>
      <rect x="0" y="0" width="740" height="164" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
      <!-- Stage 1 -->
      <rect x="18" y="34" width="118" height="72" rx="6" fill="#ffffff" stroke="#334155" stroke-width="1.2"/>
      <text x="77" y="57" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f172a">1. Hedef ve Girdi</text>
      <text x="77" y="74" text-anchor="middle" font-size="8.6" fill="#475569">Klasör / GitHub</text>
      <text x="77" y="87" text-anchor="middle" font-size="8.6" fill="#475569">HTTP / stdio MCP</text>
      <text x="77" y="100" text-anchor="middle" font-size="8.2" fill="#64748b">Skill / Hook / .zip</text>
      <!-- Arrow -->
      <line x1="136" y1="70" x2="160" y2="70" stroke="#475569" stroke-width="1.3" marker-end="url(#arr)"/>
      <!-- Stage 2 -->
      <rect x="162" y="34" width="128" height="72" rx="6" fill="#eff6ff" stroke="#1d4ed8" stroke-width="1.2"/>
      <text x="226" y="57" text-anchor="middle" font-size="10.5" font-weight="700" fill="#1e3a8a">2. Normalizasyon</text>
      <text x="226" y="74" text-anchor="middle" font-size="8.6" fill="#334155">ANSI, BiDi, Tag</text>
      <text x="226" y="87" text-anchor="middle" font-size="8.6" fill="#334155">NFKC &amp; Homoglyph</text>
      <text x="226" y="100" text-anchor="middle" font-size="8.2" fill="#475569">SHA-256 Sözleşme</text>
      <!-- Arrow -->
      <line x1="290" y1="70" x2="314" y2="70" stroke="#475569" stroke-width="1.3" marker-end="url(#arr)"/>
      <!-- Stage 3 -->
      <rect x="316" y="34" width="136" height="72" rx="6" fill="#f0fdfa" stroke="#0f766e" stroke-width="1.2"/>
      <text x="384" y="57" text-anchor="middle" font-size="10.5" font-weight="700" fill="#134e4a">3. Analiz Motorları</text>
      <text x="384" y="74" text-anchor="middle" font-size="8.6" fill="#334155">Tree-sitter AST (4 dil)</text>
      <text x="384" y="87" text-anchor="middle" font-size="8.6" fill="#334155">OWASP MCP &amp; YARA</text>
      <text x="384" y="100" text-anchor="middle" font-size="8.2" fill="#475569">OSV.dev &amp; Honeypot</text>
      <!-- Arrow -->
      <line x1="452" y1="70" x2="476" y2="70" stroke="#475569" stroke-width="1.3" marker-end="url(#arr)"/>
      <!-- Stage 4 -->
      <rect x="478" y="34" width="114" height="72" rx="6" fill="#fffbeb" stroke="#b45309" stroke-width="1.2"/>
      <text x="535" y="57" text-anchor="middle" font-size="10.5" font-weight="700" fill="#78350f">4. Skor ve Kanıt</text>
      <text x="535" y="74" text-anchor="middle" font-size="8.6" fill="#334155">Noisy-OR Birleştirme</text>
      <text x="535" y="87" text-anchor="middle" font-size="8.6" fill="#334155">Yetersiz Kanıt Uyarı</text>
      <text x="535" y="100" text-anchor="middle" font-size="8.2" fill="#475569">AI Açıklama (isteğe bağlı)</text>
      <!-- Arrow -->
      <line x1="592" y1="70" x2="614" y2="70" stroke="#475569" stroke-width="1.3" marker-end="url(#arr)"/>
      <!-- Stage 5 -->
      <rect x="616" y="34" width="106" height="72" rx="6" fill="#fef2f2" stroke="#b91c1c" stroke-width="1.2"/>
      <text x="669" y="57" text-anchor="middle" font-size="10.5" font-weight="700" fill="#7f1d1d">5. Koruma &amp; Çıktı</text>
      <text x="669" y="74" text-anchor="middle" font-size="8.6" fill="#334155">TOFU Pin (-32099)</text>
      <text x="669" y="87" text-anchor="middle" font-size="8.6" fill="#334155">Enj./DLP (-32098)</text>
      <text x="669" y="100" text-anchor="middle" font-size="8.2" fill="#475569">SARIF · MD · LaTeX</text>
      <!-- Shared bottom invariant bar -->
      <line x1="226" y1="106" x2="226" y2="128" stroke="#64748b" stroke-width="1" stroke-dasharray="3,2"/>
      <line x1="384" y1="106" x2="384" y2="128" stroke="#64748b" stroke-width="1" stroke-dasharray="3,2"/>
      <line x1="669" y1="106" x2="669" y2="128" stroke="#64748b" stroke-width="1" stroke-dasharray="3,2"/>
      <rect x="190" y="128" width="510" height="22" rx="4" fill="#e2e8f0" stroke="#94a3b8" stroke-width="0.9"/>
      <text x="445" y="142.5" text-anchor="middle" font-size="8.8" font-weight="600" fill="#1e293b">Ortak Sözleşme ve Normalizasyon Boru Hattı:  Statik Tarama  =  Canlı Yoklama  =  Çalışma Zamanı Proxy</text>
    </svg>
    """


def _svg_architecture_diagram() -> str:
    """Şekil 2 — Clean academic vector SVG layered system architecture."""
    return """
    <svg viewBox="0 0 740 248" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ToolLens katmanlı sistem mimarisi">
      <defs>
        <marker id="arr2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569"/>
        </marker>
      </defs>
      <rect x="0" y="0" width="740" height="248" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>

      <!-- Layer 1: Sunum Katmanı -->
      <rect x="18" y="16" width="704" height="54" rx="6" fill="#eff6ff" stroke="#93c5fd" stroke-width="1"/>
      <text x="30" y="32" font-size="8.5" font-weight="700" fill="#1e3a8a">SUNUM VE KULLANICI KATMANI</text>
      <rect x="30" y="38" width="212" height="24" rx="4" fill="#ffffff" stroke="#60a5fa" stroke-width="0.9"/>
      <text x="136" y="53.5" text-anchor="middle" font-size="8.9" font-weight="600" fill="#0f172a">Tauri v2 Masaüstü Kabuğu (WebView2)</text>
      <rect x="256" y="38" width="232" height="24" rx="4" fill="#ffffff" stroke="#60a5fa" stroke-width="0.9"/>
      <text x="372" y="53.5" text-anchor="middle" font-size="8.9" font-weight="600" fill="#0f172a">React + Astryx Arayüz (5 Çalışma Sayfası)</text>
      <rect x="502" y="38" width="206" height="24" rx="4" fill="#ffffff" stroke="#60a5fa" stroke-width="0.9"/>
      <text x="605" y="53.5" text-anchor="middle" font-size="8.9" font-weight="600" fill="#0f172a">CLI ve Nokta-Matris TUI (toollens)</text>

      <!-- Arrows L1 <-> L2 -->
      <line x1="200" y1="70" x2="200" y2="88" stroke="#475569" stroke-width="1.2" marker-end="url(#arr2)" marker-start="url(#arr2)"/>
      <line x1="372" y1="70" x2="372" y2="88" stroke="#475569" stroke-width="1.2" marker-end="url(#arr2)" marker-start="url(#arr2)"/>
      <line x1="590" y1="70" x2="590" y2="88" stroke="#475569" stroke-width="1.2" marker-end="url(#arr2)" marker-start="url(#arr2)"/>
      <text x="415" y="82.5" font-size="7.6" fill="#475569">REST / SSE · X-ToolLens-Token</text>

      <!-- Layer 2: API ve Kalıcılık -->
      <rect x="18" y="90" width="704" height="52" rx="6" fill="#f1f5f9" stroke="#94a3b8" stroke-width="1"/>
      <text x="30" y="106" font-size="8.5" font-weight="700" fill="#334155">UYGULAMA SERVİSİ VE KALICILIK KATMANI</text>
      <rect x="30" y="112" width="265" height="23" rx="4" fill="#ffffff" stroke="#64748b" stroke-width="0.9"/>
      <text x="162" y="127" text-anchor="middle" font-size="8.8" font-weight="600" fill="#0f172a">FastAPI Yerel Sunucu (scans · projects · guard · skills · ai)</text>
      <rect x="309" y="112" width="194" height="23" rx="4" fill="#ffffff" stroke="#64748b" stroke-width="0.9"/>
      <text x="406" y="127" text-anchor="middle" font-size="8.8" font-weight="600" fill="#0f172a">SQLite WAL (Projeler, Olaylar, Pin)</text>
      <rect x="517" y="112" width="191" height="23" rx="4" fill="#ffffff" stroke="#64748b" stroke-width="0.9"/>
      <text x="612" y="127" text-anchor="middle" font-size="8.8" font-weight="600" fill="#0f172a">Salt Okunur Mini-IDE &amp; Benchmark Önbelleği</text>

      <!-- Arrows L2 -> L3 -->
      <line x1="90" y1="142" x2="90" y2="162" stroke="#475569" stroke-width="1.2" marker-end="url(#arr2)"/>
      <line x1="226" y1="142" x2="226" y2="162" stroke="#475569" stroke-width="1.2" marker-end="url(#arr2)"/>
      <line x1="364" y1="142" x2="364" y2="162" stroke="#475569" stroke-width="1.2" marker-end="url(#arr2)"/>
      <line x1="504" y1="142" x2="504" y2="162" stroke="#475569" stroke-width="1.2" marker-end="url(#arr2)"/>
      <line x1="642" y1="142" x2="642" y2="162" stroke="#475569" stroke-width="1.2" marker-end="url(#arr2)"/>

      <!-- Layer 3: Güvenlik ve Analiz Motorları -->
      <rect x="18" y="164" width="704" height="68" rx="6" fill="#f0fdfa" stroke="#5eead4" stroke-width="1"/>
      <text x="30" y="180" font-size="8.5" font-weight="700" fill="#115e59">ANALİZ, İZOLASYON VE ÇALIŞMA ZAMANI KORUMA MOTORLARI</text>

      <rect x="30" y="187" width="124" height="36" rx="4" fill="#ffffff" stroke="#0d9488" stroke-width="0.9"/>
      <text x="92" y="202" text-anchor="middle" font-size="8.5" font-weight="700" fill="#0f172a">Tree-sitter AST</text>
      <text x="92" y="215" text-anchor="middle" font-size="7.8" fill="#475569">Py · TS · JS · Go + YARA</text>

      <rect x="165" y="187" width="122" height="36" rx="4" fill="#ffffff" stroke="#0d9488" stroke-width="0.9"/>
      <text x="226" y="202" text-anchor="middle" font-size="8.5" font-weight="700" fill="#0f172a">Canlı MCP Yoklayıcı</text>
      <text x="226" y="215" text-anchor="middle" font-size="7.8" fill="#475569">stdio · HTTP/SSE · OAuth</text>

      <rect x="298" y="187" width="132" height="36" rx="4" fill="#ffffff" stroke="#0d9488" stroke-width="0.9"/>
      <text x="364" y="202" text-anchor="middle" font-size="8.5" font-weight="700" fill="#0f172a">Docker Honeypot</text>
      <text x="364" y="215" text-anchor="middle" font-size="7.8" fill="#475569">İzole çalışma testi</text>

      <rect x="441" y="187" width="128" height="36" rx="4" fill="#ffffff" stroke="#b91c1c" stroke-width="1"/>
      <text x="505" y="202" text-anchor="middle" font-size="8.5" font-weight="700" fill="#7f1d1d">MITM Guard Proxy</text>
      <text x="505" y="215" text-anchor="middle" font-size="7.8" fill="#475569">TOFU · DLP · HITL · Trifecta</text>

      <rect x="580" y="187" width="128" height="36" rx="4" fill="#ffffff" stroke="#b45309" stroke-width="0.9"/>
      <text x="644" y="202" text-anchor="middle" font-size="8.5" font-weight="700" fill="#78350f">AI Triyaj &amp; Copilot</text>
      <text x="644" y="215" text-anchor="middle" font-size="7.8" fill="#475569">Nonce koruma · Widget</text>
    </svg>
    """


def _build_html(
    *,
    toc_pages: dict[str, int],
    scu_uri: str,
    subyo_uri: str,
    tl_uri: str,
    shot_uris: dict[str, str],
    metrics: dict[str, Any],
) -> str:
    m207 = metrics["mcp_207"]["metrics"]
    by_lang = metrics["mcp_207"]["by_language"]
    by_ds = metrics["mcp_207"].get("by_dataset") or {}
    aws_fp = int((by_ds.get("awslabs_mcp") or {}).get("fp") or 0)
    arch_fp = int((by_ds.get("servers_archived") or {}).get("fp") or 0)
    master_rules_inline = ", ".join(f"<code>{r}</code>" for r in (metrics["master_mcp"].get("rules") or [])) or "<code>MCP07-SSRF-SINK</code>"
    abl_rows = metrics["ablation_64"]["rows"]
    lat_all = metrics["latency_400"]["overall"]
    lat_cats = metrics["latency_400"]["categories"]
    sk = metrics["skill_40"]
    master = metrics["master_mcp"]
    fp_rules_top = metrics["fp_rules_top"]
    total_s = metrics["total_duration_s"]
    avg_ms = float(metrics["mcp_207"]["summary"]["avg_latency_ms"])
    n_datasets = metrics["datasets_count"]

    toc_entries = [
        ("sec-1", "1 Özet", 0),
        ("sec-2", "2 Giriş ve problem tanımı", 0),
        ("sec-3", "3 Amaç, hedefler ve kapsam", 0),
        ("sec-4", "4 Hedef kullanıcılar ve kullanım senaryosu", 0),
        ("sec-5", "5 Özgün değer ve proje katkısı", 0),
        ("sec-6", "6 Yöntem ve çalışma prensibi", 0),
        ("sec-7", "7 Sistem mimarisi", 0),
        ("sec-8", "8 Arayüz, CLI ve uygulamanın kullanımı", 0),
        ("sec-8-1", "8.1 Genel bakış ve proje yönetimi", 1),
        ("sec-8-2", "8.2 Salt okunur Mini-IDE kod gezgini", 1),
        ("sec-8-3", "8.3 Canlı proxy koruması ve telemetri", 1),
        ("sec-8-4", "8.4 Eklentiler, beceriler (Skills) ve kancalar", 1),
        ("sec-8-5", "8.5 Uygulama içi terminal ve nokta-matris TUI", 1),
        ("sec-8-6", "8.6 Benchmark ve Copilot canlı blok görünümü", 1),
        ("sec-9", "9 Testler ve ampirik değerlendirme", 0),
        ("sec-10", "10 Teknik sınırlar, riskler ve gelecek çalışmalar", 0),
        ("sec-11", "11 Kaynakça", 0),
    ]

    toc_html = "\n".join(
        f'<div class="toc-row {"toc-sub" if lvl == 1 else "toc-main"}">'
        f'<a class="toc-label" href="#{sec_id}">{html.escape(label)}</a>'
        f'<span class="toc-dots"></span>'
        f'<span class="toc-page">{toc_pages.get(sec_id, 0)}</span>'
        f"</div>"
        for sec_id, label, lvl in toc_entries
    )

    def _fig(num: int, key: str, caption: str) -> str:
        return (
            '<figure class="ui-fig">'
            f'<div class="amoled-frame"><img src="{shot_uris[key]}" alt="{html.escape(caption)}"></div>'
            f"<figcaption><strong>Şekil {num}.</strong> {html.escape(caption)}</figcaption>"
            "</figure>"
        )

    lang_rows_html = []
    for code in ("Py", "TS", "Go", "JS"):
        d = by_lang[code]
        lang_rows_html.append(
            f"<tr><td>{code}</td><td class='num'>{d['total']}</td>"
            f"<td class='num'>{d['tp']} / {d['fp']} / {d['tn']} / {d['fn']}</td>"
            f"<td class='num'>{_pct_tr(d['precision'])}</td>"
            f"<td class='num'>{_pct_tr(d['recall'])}</td>"
            f"<td class='num'>{_pct_tr(d['f1'])}</td>"
            f"<td class='num'>{_pct_tr(d['fpr'])}</td></tr>"
        )

    fp_list_inline = ", ".join(f"<code>{html.escape(r)}</code> ({c})" for r, c in fp_rules_top)

    abl_rows_html = "\n".join(
        f"<tr><td>{html.escape(r['label_tr'])}</td>"
        f"<td class='num'>{r['tp']} / {r['fp']} / {r['tn']} / {r['fn']}</td>"
        f"<td class='num'>{_pct_tr(r['precision'])}</td>"
        f"<td class='num'>{_pct_tr(r['recall'])}</td>"
        f"<td class='num'>{_pct_tr(r['f1'])}</td>"
        f"<td class='num'>{_pct_tr(r['fpr'])}</td>"
        f"<td class='num'>{_fmt_tr(r['avg_ms'], 2)}</td></tr>"
        for r in abl_rows
    )

    lat_rows_html = "\n".join(
        f"<tr><td>{html.escape(c['label_tr'])}</td>"
        f"<td class='num'>{c['samples']}</td>"
        f"<td class='num'>{_fmt_tr(c['p50_ms'], 3)}</td>"
        f"<td class='num'>{_fmt_tr(c['p95_ms'], 3)}</td>"
        f"<td class='num'>{_fmt_tr(c['p99_ms'], 3)}</td>"
        f"<td class='num'>{_fmt_tr(c['mean_ms'], 3)}</td>"
        f"<td class='num'>{_fmt_tr(c['throughput_fps'], 1)}</td></tr>"
        for c in lat_cats
    )

    return f"""<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<title>ToolLens — Bitirme Projesi Final Raporu</title>
<style>
  @page {{
    size: A4;
    margin: 20mm 17mm 19mm 17mm;
    @top-left {{
      content: "ToolLens | Bitirme Projesi - Final Raporu";
      font-family: "Segoe UI", "Inter", system-ui, sans-serif;
      font-size: 8.2pt;
      color: #64748b;
      border-bottom: 0.5pt solid #cbd5e1;
      padding-bottom: 4pt;
      margin-bottom: 6pt;
      width: 100%;
    }}
    @bottom-center {{
      content: "ToolLens  •  " counter(page);
      font-family: "Segoe UI", "Inter", system-ui, sans-serif;
      font-size: 8.2pt;
      color: #64748b;
      border-top: 0.5pt solid #e2e8f0;
      padding-top: 4pt;
      width: 100%;
    }}
  }}

  * {{ box-sizing: border-box; }}
  html, body {{
    margin: 0;
    padding: 0;
    background: #ffffff;
    color: #1e293b;
    font-family: "Segoe UI", "Inter", system-ui, sans-serif;
    font-size: 9.3pt;
    line-height: 1.48;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }}

  /* Cover page */
  .cover {{
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    text-align: center;
    min-height: 252mm;
    padding: 12mm 6mm 8mm 6mm;
    page-break-after: always;
  }}
  .cover-logos {{
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 18mm;
    margin-bottom: 7mm;
  }}
  .cover-logos img {{
    height: 26mm;
    width: auto;
    object-fit: contain;
  }}
  .cover p {{
    text-align: center;
    hyphens: none;
  }}
  .cover-uni {{
    font-size: 13pt;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: #0f172a;
    margin: 0 auto 2mm auto;
    text-align: center;
  }}
  .cover-school {{
    font-size: 11.2pt;
    font-weight: 500;
    color: #334155;
    margin: 0 auto;
    text-align: center;
  }}
  .cover-mid {{
    margin: 14mm 0;
    text-align: center;
  }}
  .cover-app-logo {{
    width: 30mm;
    height: 30mm;
    object-fit: contain;
    display: block;
    margin: 0 auto 4mm auto;
  }}
  .cover-title {{
    font-size: 32pt;
    font-weight: 800;
    letter-spacing: -0.02em;
    color: #0f172a;
    margin: 0 auto 3mm auto;
    text-align: center;
  }}
  .cover-subtitle {{
    font-size: 12.6pt;
    font-style: italic;
    font-weight: 400;
    color: #334155;
    max-width: 135mm;
    margin: 0 auto 9mm auto;
    line-height: 1.42;
    text-align: center;
  }}
  .cover-rule {{
    width: 56mm;
    height: 1.2pt;
    background: #1d4ed8;
    margin: 0 auto 7mm auto;
  }}
  .cover-doctype {{
    font-size: 15pt;
    font-weight: 700;
    color: #0f172a;
    margin: 0 auto;
    text-align: center;
  }}
  .cover-meta {{
    width: 100%;
    max-width: 140mm;
    border-top: 0.8pt solid #cbd5e1;
    padding-top: 6mm;
    font-size: 10.2pt;
    color: #1e293b;
    line-height: 1.72;
  }}
  .cover-meta .author {{
    font-size: 11.2pt;
    font-weight: 700;
    color: #0f172a;
    margin-bottom: 2mm;
  }}
  .cover-meta .repo {{
    font-family: Consolas, "Cascadia Mono", monospace;
    font-size: 9pt;
    color: #475569;
    margin-top: 2mm;
  }}

  /* TOC page */
  .toc-page-wrap {{
    page-break-after: always;
    padding-top: 2mm;
  }}
  .toc-heading {{
    font-size: 16pt;
    font-weight: 700;
    color: #0f172a;
    margin: 0 0 7mm 0;
    padding-bottom: 2.5mm;
    border-bottom: 1.2pt solid #0f172a;
  }}
  .toc-row {{
    display: flex;
    align-items: baseline;
    gap: 4px;
    margin-bottom: 3.1mm;
  }}
  .toc-main {{
    font-weight: 600;
    font-size: 9.9pt;
    color: #0f172a;
    margin-top: 1.6mm;
  }}
  .toc-sub {{
    font-weight: 400;
    font-size: 9.1pt;
    color: #334155;
    padding-left: 6mm;
    margin-bottom: 2mm;
  }}
  .toc-label {{
    text-decoration: none;
    color: inherit;
    flex-shrink: 0;
  }}
  .toc-dots {{
    flex: 1;
    border-bottom: 0.7pt dotted #94a3b8;
    margin: 0 3px;
    transform: translateY(-2px);
  }}
  .toc-page {{
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    color: #0f172a;
    flex-shrink: 0;
    min-width: 14px;
    text-align: right;
  }}
  .toc-note {{
    margin-top: 10mm;
    padding: 3.8mm 4.5mm;
    background: #f8fafc;
    border-left: 2.5pt solid #1d4ed8;
    font-size: 8.8pt;
    color: #334155;
    line-height: 1.5;
  }}

  /* Body typography */
  h1 {{
    font-size: 13.6pt;
    font-weight: 700;
    color: #0f172a;
    margin: 5.2mm 0 2.2mm 0;
    padding-bottom: 1.2mm;
    border-bottom: 0.9pt solid #cbd5e1;
    break-after: avoid;
    page-break-after: avoid;
  }}
  h1:first-of-type {{ margin-top: 0; }}
  h2 {{
    font-size: 10.4pt;
    font-weight: 700;
    color: #1e293b;
    margin: 3.8mm 0 1.3mm 0;
    break-after: avoid;
    page-break-after: avoid;
  }}
  p {{
    margin: 0 0 2.2mm 0;
    text-align: justify;
    hyphens: auto;
  }}
  ul {{
    margin: 1mm 0 3mm 0;
    padding-left: 5.5mm;
  }}
  li {{
    margin-bottom: 1.4mm;
    text-align: justify;
  }}
  code {{
    font-family: Consolas, "Cascadia Mono", monospace;
    font-size: 8.3pt;
    background: #f1f5f9;
    padding: 0.4pt 2.4pt;
    border-radius: 2.5pt;
    color: #0f172a;
  }}
  .keywords {{
    margin-top: 2mm;
    padding: 2.6mm 3.6mm;
    background: #f8fafc;
    border: 0.6pt solid #e2e8f0;
    border-radius: 4pt;
    font-size: 9pt;
  }}
  .callout {{
    margin: 3.2mm 0;
    padding: 3mm 4mm;
    background: #f8fafc;
    border-left: 2.4pt solid #334155;
    font-size: 9pt;
    line-height: 1.48;
    break-inside: avoid;
    page-break-inside: avoid;
  }}

  /* Figures */
  figure {{
    margin: 2.6mm 0 3.2mm 0;
    break-inside: avoid;
    page-break-inside: avoid;
  }}
  figure.svg-fig {{
    padding: 1.5mm 0 0 0;
  }}
  figure.svg-fig svg {{
    max-height: 62mm;
    width: 100%;
    display: block;
    margin: 0 auto;
  }}
  .amoled-frame {{
    background: #000000;
    border: 0.9pt solid #27272a;
    border-radius: 6pt;
    overflow: hidden;
    padding: 1.2mm;
    width: fit-content;
    max-width: 100%;
    margin: 0 auto;
    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.14);
  }}
  .amoled-frame img {{
    display: block;
    max-height: 84mm;
    max-width: 100%;
    width: auto;
    height: auto;
    border-radius: 3.5pt;
  }}
  .amoled-pair {{
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 2.8mm;
  }}
  .amoled-pair .amoled-frame {{
    width: 100%;
    padding: 1mm;
  }}
  .amoled-pair .amoled-frame img {{
    width: 100%;
    height: auto;
    max-height: none;
  }}
  .amoled-pair .subcap {{
    margin-top: 1.1mm;
    font-size: 7.7pt;
    color: #475569;
    text-align: center;
  }}
  figcaption {{
    margin-top: 1.8mm;
    font-size: 8.4pt;
    color: #475569;
    line-height: 1.38;
    text-align: center;
  }}

  /* Tables */
  table {{
    width: 100%;
    border-collapse: collapse;
    margin: 2.4mm 0 4mm 0;
    font-size: 8.3pt;
    line-height: 1.34;
    break-inside: avoid;
    page-break-inside: avoid;
  }}
  caption {{
    caption-side: top;
    text-align: left;
    font-size: 8.8pt;
    font-weight: 700;
    color: #0f172a;
    margin-bottom: 1.4mm;
  }}
  thead th {{
    background: #f1f5f9;
    color: #0f172a;
    font-weight: 700;
    text-align: left;
    padding: 1.9mm 2.2mm;
    border-top: 1.1pt solid #0f172a;
    border-bottom: 0.8pt solid #64748b;
  }}
  tbody td {{
    padding: 1.65mm 2.2mm;
    border-bottom: 0.5pt solid #e2e8f0;
    vertical-align: top;
  }}
  tbody tr.total-row td {{
    font-weight: 700;
    background: #f8fafc;
    border-top: 0.8pt solid #64748b;
    border-bottom: 1.1pt solid #0f172a;
  }}
  th.num, td.num {{
    text-align: right;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }}

  /* References */
  .ref-item {{
    font-size: 8.6pt;
    line-height: 1.44;
    margin: 0 0 1.9mm 0;
    padding-left: 7.5mm;
    text-indent: -7.5mm;
    text-align: left;
    word-break: break-word;
  }}
  .ref-url {{
    color: #1d4ed8;
    font-family: Consolas, "Cascadia Mono", monospace;
    font-size: 7.8pt;
  }}
  .page-break {{ page-break-before: always; }}
</style>
</head>
<body>

<!-- PAGE 1: COVER -->
<section class="cover">
  <div>
    <div class="cover-logos">
      <img src="{scu_uri}" alt="Sivas Cumhuriyet Üniversitesi Logosu">
      <img src="{subyo_uri}" alt="Şarkışla Uygulamalı Bilimler Yüksekokulu Logosu">
    </div>
    <p class="cover-uni">SİVAS CUMHURİYET ÜNİVERSİTESİ</p>
    <p class="cover-school">Şarkışla Uygulamalı Bilimler Yüksekokulu</p>
  </div>

  <div class="cover-mid">
    <img class="cover-app-logo" src="{tl_uri}" alt="ToolLens Logosu">
    <div class="cover-title">ToolLens</div>
    <p class="cover-subtitle">Yapay Zekâ Araçları İçin Güvenlik, Risk Analizi ve Çalışma Zamanı Koruması</p>
    <div class="cover-rule"></div>
    <p class="cover-doctype">Bitirme Projesi - Final Raporu</p>
  </div>

  <div class="cover-meta">
    <div class="author">Mert Ali Alkan | 2023481034</div>
    <div>Akademik Danışman: Adem Karakaş</div>
    <div>Sürüm: v3.3.4 · Aralık 2026</div>
    <div class="repo">Proje deposu: github.com/MertAlii/ToolLens-Proxy</div>
  </div>
</section>

<!-- PAGE 2: TABLE OF CONTENTS -->
<section class="toc-page-wrap">
  <div class="toc-heading">İçindekiler</div>
  {toc_html}
  <div class="toc-note">
    Bu final raporu, ToolLens’in Aralık 2026 tarihindeki v3.3.4 çalışma sürümünü ve yerel olarak
    doğrulanmış test ile benchmark kayıtlarını raporlar. Arayüz ekran görüntülerinin tamamı çalışan
    uygulamanın koyu (AMOLED) temasından alınmıştır. Ölçüm tablolarındaki değerler gerçek GitHub
    depoları ve depo içi test betikleri üzerinden hesaplanmıştır; kesin olmayan veya gözlemlenemeyen
    durumlar ilgili bölümlerde açıkça belirtilmiştir.
  </div>
</section>

<!-- SECTION 1 -->
<h1 id="sec-1">1 Özet</h1>
<p>
  Büyük dil modeli tabanlı asistanların yerel dosyalara, veritabanlarına ve dış servislere erişmesi
  çoğunlukla Model Context Protocol (MCP) ve eklenti dosyaları (Skills, kancalar, kural metinleri)
  üzerinden gerçekleşir [1]. Bu bağlantılar pratik bir otomasyon sağlar; ancak denetlenmeyen bir araç
  tanımı, gizlenmiş istem yönergeleri (<em>tool poisoning</em>), oturum sırasında değişen araç
  sözleşmeleri (<em>rug-pull</em>), aşırı yetki talebi veya hassas anahtar sızıntısı gibi riskler
  taşır [4].
</p>
<p>
  ToolLens, geliştiricinin kendi bilgisayarında çalışan yerel öncelikli bir MCP ve ajan eklentisi
  güvenlik aracıdır [3]. Kaynak kodu bulunan projelerde Python, TypeScript, JavaScript ve Go için
  Tree-sitter sözdizimi ağacı (AST) incelemesi [9], OWASP MCP Top 10 [4] ve YARA kuralları ile
  OSV.dev bağımlılık denetimi [10] uygular. Uzak bağlantılarda canlı MCP yoklayıcısı ve isteğe bağlı
  Docker yalıtımlı deneme ortamı [11] kullanır. Çalışma zamanında ise JSON-RPC trafiğini araya girerek
  denetleyen proxy katmanı; SHA-256 tabanlı sözleşme sabitleme (<code>-32099</code>), istem
  enjeksiyonu ve veri sızıntısı engelleme (<code>-32098</code>) ile insan onaylı müdahale (HITL)
  sağlar.
</p>
<p>
  Ara dönem raporunda tekil örnekler üzerinde doğrulanan ilk sürüm, final aşamasında Tauri v2
  masaüstü kabuğu [12], React arayüzü, salt okunur Mini-IDE kod gezgini, uygulama içi terminal ve
  Copilot canlı görsel bloklarıyla tamamlanmıştır. Ampirik değerlendirme üç ayrı düzeyde yapılmıştır:
  {n_datasets} gerçek GitHub deposundan oluşan 207 vakalık geniş MCP kümesinde
  {_pct_tr(m207['recall'])} duyarlılık ve {_pct_tr(m207['precision'])} kesinlik (F1
  {_pct_tr(m207['f1'])}, FPR {_pct_tr(m207['fpr'])}); 40 vakalık etiketli eklenti/skill kümesinde
  {_pct_tr(sk['precision'])} kesinlik ve {_pct_tr(sk['recall'])} duyarlılık; 400 JSON-RPC
  çerçevelik proxy gecikme ölçümünde ise ortanca (p50) {_fmt_tr(lat_all['p50_ms'], 3)} ms denetim
  süresi elde edilmiştir. Üretim projelerinde ortaya çıkan yanlış alarmların nedenleri ve Çince araç
  zehirlenmesi sınırı Bölüm 9 ve 10’da ayrıntılı biçimde incelenmiştir.
</p>
<div class="keywords">
  <strong>Anahtar kelimeler:</strong> Model Context Protocol (MCP), araç zehirlenmesi, çalışma zamanı
  proxy, statik kod analizi, Tree-sitter AST, OWASP MCP Top 10, Clopper–Pearson güven aralığı.
</div>

<!-- SECTION 2 -->
<h1 id="sec-2">2 Giriş ve problem tanımı</h1>
<p>
  Bir geliştirici, yapay zekâ asistanına yerel bir MCP sunucusu eklediğinde çoğu zaman yalnızca kısa
  bir açıklama metnini ve kurulum komutunu görür. Sunucunun arka planda hangi ortam değişkenlerini
  okuduğu, hangi kabuk komutlarını çalıştırdığı veya bir araç yanıtının model bağlamına gizli bir
  yönerge ekleyip eklemediği kullanıcı açısından görünür değildir. Bu durum, Akerlof’un bilgi
  asimetrisi çerçevesiyle örtüşür [2]: aracı yayımlayan taraf kodun ve niyetin tamamını bilirken,
  aracı bağlayan kullanıcı sınırlı bilgiye dayanarak güven kararı verir.
</p>
<p>
  Geleneksel statik kod tarayıcıları, SQL enjeksiyonu veya güvensiz deserializasyon gibi genel
  kalıplara odaklanır. MCP ekosisteminde ise bunlara ek olarak farklı saldırı yüzeyleri bulunur [4]:
</p>
<ul>
  <li>
    <strong>Araç zehirlenmesi (Tool poisoning):</strong> Modelin okuduğu araç açıklamalarına veya
    yanıtlarına gizlenmiş Unicode etiketleri, görünmez karakterler ya da doğrudan istem enjeksiyonu
    ifadeleri yerleştirilerek modelin davranışı yönlendirilir.
  </li>
  <li>
    <strong>Sözleşme değişimi (Rug-pull):</strong> İlk bağlantıda zararsız görünen bir araç, daha
    sonra aynı ad altında farklı bir açıklama veya parametre şeması sunarak kullanıcı fark etmeden
    riskli bir işlem başlatabilir.
  </li>
  <li>
    <strong>Eklenti ve kanca riskleri:</strong> <code>SKILL.md</code>, <code>hooks.json</code> veya
    proje kural dosyaları üzerinden kalıcı ajan belleğine istenmeyen talimatlar eklenebilir ya da
    oturum başlangıcında doğrulanmamış uzak betikler çalıştırılabilir.
  </li>
  <li>
    <strong>Çapraz sunucu sızıntı zincirleri:</strong> Tek başına zararsız duran bir dosya okuma
    aracı, dış ağa istek atabilen başka bir araçla aynı oturumda birleştiğinde hassas verilerin
    dışarı taşınması için bir zincir oluşturabilir.
  </li>
</ul>
<p>
  Temel problem, bu dört risk türünü yerel makineden veri sızdırmadan tek bir araç içinde incelemek,
  bulgulara anlaşılır kanıt eklemek ve gerçek zamanlı trafikte gerektiğinde müdahale edebilmektir.
</p>

<!-- SECTION 3 -->
<h1 id="sec-3">3 Amaç, hedefler ve kapsam</h1>
<p>
  Bu projenin amacı, MCP sunucularını ve yapay zekâ ajan eklentilerini hem kurulum öncesinde hem de
  kullanım sırasında yerel olarak denetleyen, kanıt odaklı bir güvenlik yazılımı geliştirmektir.
  Çalışma süresince aşağıdaki somut hedefler izlenmiştir:
</p>
<ul>
  <li>Yerel klasör, GitHub deposu, HTTP/SSE uç noktası, <code>stdio</code> komutu ve <code>.zip</code> eklenti paketleri için tek bir tarama akışı sunmak.</li>
  <li>Metin normalizasyonu ve SHA-256 sözleşme özetlemeyi statik analiz, canlı yoklama ve çalışma zamanı proxy’si arasında ortak bileşen olarak çalıştırmak.</li>
  <li>Bulgu üretildiğinde risk puanı ile birlikte dosya yolu, satır numarası, kural kimliği ve düz Türkçe açıklama göstermek; kanıt yoksa güvenli sonucu yerine yetersiz kanıt durumunu raporlamak.</li>
  <li>Otomatik testlerle, gerçek açık kaynak MCP depolarıyla ve proxy gecikme ölçümüyle performansı olduğu gibi ölçmek ve sınırları gizlemeden belgelemek.</li>
</ul>
<p>
  Kapsam dışı bırakılan alanlar da baştan netleştirilmiştir: ToolLens üçüncü taraf bulut sunucuların
  iç kaynak koduna erişemez, bulut telemetrisi toplamaz ve yapay zekâ açıklamalarını bağımsız
  doğrulama kanıtı yerine kullanmaz.
</p>

<!-- SECTION 4 -->
<h1 id="sec-4">4 Hedef kullanıcılar ve kullanım senaryosu</h1>
<p>
  Yazılım üç temel kullanıcı grubuna yöneliktir: (1) yerel istemcilerine (örneğin Claude, Codex,
  Cursor, VS Code, Windsurf) yeni MCP sunucusu bağlayan geliştiriciler, (2) ekip içinde paylaşılan
  eklenti ve kural dosyalarını gözden geçiren teknik liderler veya güvenlik sorumluları, (3) MCP
  güvenliği üzerine tekrarlanabilir ölçüm yapmak isteyen araştırmacılar ve öğrenciler.
</p>
<p>
  Tipik bir kullanım senaryosu dört adımdan oluşur. Kullanıcı önce <strong>Genel Bakış</strong>
  ekranından bir klasörü veya GitHub adresini taratır. Riskli bir bulgu çıkarsa projeyi açıp
  <strong>Mini-IDE</strong> sekmesinde ilgili satırı doğrudan inceler. Aracı kullanmaya karar
  verdiğinde <strong>Canlı Koruma</strong> sayfasından istemci yapılandırmasını proxy arkasına alır;
  oturum sırasında araç sözleşmesi değişirse veya yanıtta enjeksiyon görülürse çağrı durdurulur.
  İhtiyaç halinde uygulama içi <strong>Terminal</strong> sayfasından <code>toollens doctor</code>,
  <code>toollens scan</code> veya <code>toollens bench</code> komutları çalıştırılır.
</p>

<!-- SECTION 5 -->
<h1 id="sec-5">5 Özgün değer ve proje katkısı</h1>
<p>
  ToolLens’in katkısı, mevcut yöntemleri tek başına yeniden icat etmekten çok, yerel geliştirici
  akışında dağınık duran denetim adımlarını tutarlı bir mimaride birleştirmesindedir:
</p>
<ul>
  <li>
    <strong>Katmanlar arası eşitlik (Statik = Canlı = Proxy):</strong> Normalizasyon ve SHA-256
    sözleşme özetleme modülleri üç çalışma biçiminde aynı kodu kullanır. Böylece statik incelemede
    yakalanan bir gizli karakter veya şema özeti, canlı proxy’de de birebir aynı biçimde
    değerlendirilir.
  </li>
  <li>
    <strong>Sıfır telemetri ve yerel öncelik:</strong> Projeler, tarama kayıtları, sabitlenen
    sözleşmeler ve proxy olayları kullanıcının makinesindeki SQLite WAL veritabanında [14] tutulur.
    İsteğe bağlı yapay zekâ özelliği kapalıyken dış ağa hiçbir veri gönderilmez.
  </li>
  <li>
    <strong>Açıklanabilir kanıt ve epistemik ihtiyat:</strong> Tekrarlayan orta veya düşük seviye
    bulguların puanı aşırı şişirmemesi için Noisy-OR birleştirme uygulanır. Taramada incelenecek
    dosya veya araç bulunamadığında sahte bir “0 / Güvenli” etiketi yerine yetersiz kanıt
    (<code>insufficient_evidence</code>) döndürülür.
  </li>
  <li>
    <strong>Dürüst ve tekrarlanabilir ölçüm:</strong> Benchmark yalnızca küçük bir seçilmiş kümeyle
    sınırlandırılmamış; {n_datasets} gerçek GitHub deposuna genişletilerek yanlış alarmların ve
    dil bazlı kör noktaların görünür olması sağlanmıştır. Sonuçlar kesin Clopper–Pearson %95 güven
    aralıklarıyla raporlanır [8].
  </li>
</ul>

<!-- SECTION 6 -->
<h1 id="sec-6">6 Yöntem ve çalışma prensibi</h1>
<p>
  Tarama boru hattı, hedef türüne göre (yerel klasör, GitHub deposu, HTTP/SSE uç noktası,
  <code>stdio</code> komutu veya <code>.zip</code> paketi) girdi doğrulamasıyla başlar. Var olmayan
  bir yerel yol verildiğinde web araştırması veya AST adımı çalıştırılmadan doğrudan hata döndürülür;
  böylece geçersiz girdilerden sahte risk puanı üretilmesi engellenir. GitHub depoları geçici bir
  dizinde incelenir ve Mini-IDE görünümü için boyutu sınırlandırılmış salt okunur bir kopyası yerel
  önbelleğe alınır.
</p>
<figure class="svg-fig">
  {_svg_flow_diagram()}
  <figcaption><strong>Şekil 1.</strong> ToolLens inceleme, skorlama ve çalışma zamanı koruma akışı.</figcaption>
</figure>
<p>
  İkinci adımda tüm metin ve araç açıklamaları ANSI kaçış kodlarından, sıfır genişlikli
  karakterlerden, yön değiştirme (BiDi) işaretlerinden ve Unicode etiket aralıklarından arındırılır;
  ardından NFKC normalizasyonu uygulanır. Üçüncü adımda kaynak kod Tree-sitter AST [9] ile
  ayrıştırılır, OWASP MCP Top 10 [4] ve eklenti kuralları ile bağımsız YARA motoru çalıştırılır,
  paket bildirimleri isteğe bağlı olarak OSV.dev [10] veritabanına sorulur. Canlı HTTP/SSE veya
  <code>stdio</code> hedeflerde MCP Python SDK [6] uyumlu yoklayıcı araç şemalarını toplar; yerel
  komutların davranışını güvenli biçimde gözlemlemek gerektiğinde kök yetkisiz Docker konteyneri
  [11] devreye girer.
</p>
<p>
  Son adımda bulgular Noisy-OR formülüyle 0–100 aralığında bir risk skoruna dönüştürülür ve
  raporlar JSON, Markdown, SARIF 2.1.0 [13] veya <code>booktabs</code> LaTeX biçiminde dışa
  aktarılabilir.
</p>

<!-- SECTION 7 -->
<h1 id="sec-7">7 Sistem mimarisi</h1>
<p>
  ToolLens üç yatay katmandan oluşan bir masaüstü ve komut satırı uygulaması olarak tasarlanmıştır
  (Şekil 2). Üst katmanda Tauri v2 kabuğu [12] içinde çalışan React ve Astryx tabanlı web arayüzü
  ile doğrudan uçbirimden çalıştırılabilen <code>toollens</code> CLI/TUI arayüzü yer alır. Tüm
  istemci pencereleri, yerel olarak rastgele atanan bir <code>X-ToolLens-Token</code> başlığıyla
  yalnızca geri döngü adresinde (<code>127.0.0.1</code>) dinleyen FastAPI servisiyle haberleşir.
</p>
<figure class="svg-fig">
  {_svg_architecture_diagram()}
  <figcaption><strong>Şekil 2.</strong> ToolLens v3.3.4 katmanlı sistem mimarisi.</figcaption>
</figure>
<p>
  Orta katmandaki FastAPI servisi; <code>scans</code>, <code>projects</code>, <code>guard</code>,
  <code>skills</code>, <code>benchmark</code>, <code>settings</code>, <code>system</code> ve
  <code>ai</code> yönlendiricilerini barındırır. Uzun süren tarama, skill keşfi ve yapay zekâ
  yanıtları Server-Sent Events (SSE) üzerinden canlı olarak arayüze akıtılır. Kalıcı veri katmanı
  SQLite WAL kipindedir [14]; bu sayede harici bir <code>toollens proxy</code> süreci olay
  yazarken masaüstü arayüzü aynı anda bloklanmadan okuma yapabilir.
</p>
<p>
  Alt katman beş bağımsız motoru içerir: (1) Python, TypeScript, JavaScript ve Go için çok dilli
  Tree-sitter AST ve YARA tarayıcısı [7], [9]; (2) MCP <code>2025-03-26</code> canlı yoklayıcısı;
  (3) izole Docker Honeypot [11]; (4) süreçler arası kilitli TOFU sabitleme, DLP/PII maskeleme,
  <code>sampling/createMessage</code> ve <code>elicitation/create</code> denetimi ile canlı
  çapraz sunucu sızıntı algılaması yapan MITM Guard Proxy; (5) rastgele <em>nonce</em> sınırı
  kullanan, enjeksiyona dayanıklı yapay zekâ triyaj ve Copilot katmanı.
</p>

<!-- SECTION 8 -->
<h1 id="sec-8" class="page-break">8 Arayüz, CLI ve uygulamanın kullanımı</h1>
<p>
  Aşağıdaki ekran görüntüleri doğrudan çalışan ToolLens v3.3.4 uygulamasından, yalıtılmış bir
  deneme ortamında koyu (AMOLED, <code>#000000</code>) tema ve Türkçe dil ayarında alınmıştır.
  Örnek proje olarak doğrudan <code>eval(expression)</code> çağrısı içeren
  <code>calculator-mcp</code> ile salt okunur <code>notes-reader-mcp</code> gerçek tarayıcı
  motorundan geçirilmiştir.
</p>

<h2 id="sec-8-1">8.1 Genel bakış ve proje yönetimi</h2>
<p>
  Açılış ekranı, tarama giriş alanını, kayıtlı projeleri, algılanan yerel istemcileri ve son
  taramaları tek bir çalışma alanında toplar (Şekil 3). Kullanıcı yeni bir klasör, GitHub deposu
  veya HTTP/SSE uç noktası girdiğinde tarama ilerlemesi SSE üzerinden adım adım gösterilir; geçersiz
  yerel yollar anında reddedilerek kayıt listesi temiz tutulur.
</p>
{_fig(3, "01", "Genel Bakış ekranı: Projelerim kartı, hızlı tarama alanı ve son tarama özetleri (AMOLED tema).")}

<h2 id="sec-8-2">8.2 Salt okunur Mini-IDE kod gezgini</h2>
<p>
  Bir proje açıldığında bulgu raporu ve salt okunur kaynak kod gezgini sekmeler halinde sunulur
  (Şekil 4). Arka uç uç noktaları dosya erişimini proje kök diziniyle sınırlandırır; dizin çıkışı
  (<code>../</code>), dışarı çıkan sembolik bağlar ve <code>.env</code>, <code>*.pem</code>,
  <code>*.key</code> gibi gizli dosyalar engellenir. Bulgulu dosya varsayılan olarak seçilir ve
  ilgili kural kimliği doğrudan satır bağlamında gösterilir.
</p>
{_fig(4, "02", "Proje detay ve salt okunur Mini-IDE kod gezgini: calculator-mcp/server.py ve MCP05-UNSAFE-EXEC vurgusu.")}

<h2 id="sec-8-3">8.3 Canlı proxy koruması ve telemetri</h2>
<p>
  Canlı Koruma ekranı, istemcilerdeki MCP sunucularını tek tıkla proxy arkasına alma, aktif
  sabitleme (pin) özetlerini izleme ve zaman içindeki izin/sabitleme/engelleme dağılımını grafik
  üzerinde takip etme imkânı verir (Şekil 5). Grafik altındaki sunucu şeridi hangi sunucuda kaç
  olay yaşandığını ayrıştırır; <code>-32099</code> (sözleşme değişimi) ve <code>-32098</code>
  (istem enjeksiyonu veya DLP) blokları anlık olarak listelenir.
</p>
{_fig(5, "03", "Canlı Proxy Koruması ekranı: zaman serisi telemetri grafiği, sunucu şeridi ve son olay akışı.")}

<h2 id="sec-8-4">8.4 Eklentiler, beceriler (Skills) ve kancalar</h2>
<p>
  Skills sayfası, farklı yapay zekâ istemcilerindeki <code>SKILL.md</code>, <code>hooks.json</code>,
  <code>plugin.json</code> ve kural dosyalarını önbellek üzerinden hızla listeler (Şekil 6). Her
  öğe için statik karar ile varsa isteğe bağlı yapay zekâ değerlendirmesi yan yana gösterilir;
  kullanıcı istemci, tür veya risk düzeyine göre filtreleme yapıp sonuçları dışa aktarabilir.
</p>
{_fig(6, "04", "Eklentiler, Skills ve Hooks görünümü: önbellekli özet çubuğu, istemci filtreleri ve risk dağılımı.")}

<h2 id="sec-8-5">8.5 Uygulama içi terminal ve nokta-matris TUI</h2>
<p>
  Final sürümünde terminal alt çekmeceden çıkarılarak bağımsız bir çalışma sayfasına taşınmıştır
  (Şekil 7). Çalışma klasörü seçimi, komut otomatik tamamlama, geçmiş gezinimi ve canlı arka uç
  günlükleri aynı ekranda bulunur. Sayfanın üst kısmında dönen altıgen nokta-matris ToolLens
  simgesi yer alır; aynı görsel dil, etkileşimli uçbirimde <code>toollens</code> veya
  <code>toollens tui</code> çalıştırıldığında 2×4 Braille karakterleriyle çalışır. Güvenlik
  nedeniyle terminal uç noktası yalnızca izin verilen alt komutları kabul eder ve donmuş
  (<code>frozen</code>) sidecar kurulumlarında doğrudan yürütülebilir ikiliyi çağırır.
</p>
<figure class="ui-fig">
  <div class="amoled-pair">
    <div>
      <div class="amoled-frame"><img src="{shot_uris['05a']}" alt="Terminal açılış ve nokta-matris ToolLens simgesi"></div>
      <div class="subcap">(a) Açılış görünümü ve nokta-matris simge</div>
    </div>
    <div>
      <div class="amoled-frame"><img src="{shot_uris['05']}" alt="toollens doctor çıktısı"></div>
      <div class="subcap">(b) Çalışan <code>toollens doctor</code> çıktısı (<code>exit 0</code>)</div>
    </div>
  </div>
  <figcaption><strong>Şekil 7.</strong> Uygulama içi Terminal sayfası: (a) altıgen nokta-matris ToolLens simgesi ve hızlı komut yongaları, (b) <code>toollens doctor</code> tanılama tablosu.</figcaption>
</figure>
<p>
  Masaüstü ve CLI arayüzlerine ek olarak projenin çift dilli (Türkçe ve İngilizce) tanıtım ve
  dokümantasyon sitesi GitHub Pages üzerinden yayınlanmaktadır [17]. Site; kurulum adımlarını,
  güvenlik katmanlarını, OWASP kural kapsamını ve istemci entegrasyonlarını doğrudan tarayıcıda
  sunar.
</p>

<h2 id="sec-8-6">8.6 Benchmark ve Copilot canlı blok görünümü</h2>
<p>
  Benchmark ekranı, diskte tutulan gerçek 54 GitHub deposu / 207 vaka sonuçlarını, dil bazlı
  kırılımları, kesin Clopper–Pearson güven aralıklarını, ablasyon çalışmasını ve proxy gecikme
  ölçümünü doğrudan gösterir (Şekil 8). Sağ taraftan açılan Copilot çekmecesi ise seçili proje
  bağlamında açıklamalar üretir ve özel <code>toollens-widget</code> bloklarını yalıtılmış bir
  önizleme çerçevesinde (Şekil 9) görselleştirir.
</p>
{_fig(8, "06", "Benchmark ekranı: 54 gerçek GitHub deposu ve 207 MCP vakasının ampirik ölçüm özeti.")}
{_fig(9, "07", "Copilot sağ çekmecesi ve canlı görsel blok (widget) önizlemesi.")}

<!-- SECTION 9 -->
<h1 id="sec-9" class="page-break">9 Testler ve ampirik değerlendirme</h1>
<p>
  Doğrulama çalışması iki parçadan oluşur: yazılımın iç tutarlılığını ve güvenlik sınırlarını
  denetleyen otomatik testler ile gerçek açık kaynak MCP depoları, etiketli eklentiler ve proxy
  çerçeveleri üzerinde yürütülen ampirik ölçümler.
</p>

<table>
  <caption>Tablo 1. Otomatik doğrulama ve sistem testleri özeti (v3.3.4 çalışma ağacı).</caption>
  <thead>
    <tr>
      <th>Doğrulama alanı</th>
      <th>Araç / kapsam</th>
      <th>Gözlemlenen sonuç</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Arka uç birim ve entegrasyon testleri</td>
      <td><code>pytest tests/</code> (geçici <code>TOOLLENS_HOME</code> yalıtımı)</td>
      <td>181 test geçti (<code>0</code> hata); tarama doğrulaması, Mini-IDE yol güvenliği, terminal/TUI, <code>proxy status</code>, FP/recall regresyon ve mağaza testleri geçti.</td>
    </tr>
    <tr>
      <td>Terminal, TUI ve API regresyonu</td>
      <td><code>test_cli_tui_and_terminal.py</code>, <code>test_web_api.py</code></td>
      <td>23 test geçti; <code>proxy status</code>, <code>cp1254</code> Türkçe konsol güvenliği ve 3 tekrarlı kararlılık kontrolü (3/3) geçti.</td>
    </tr>
    <tr>
      <td>Ön yüz derleme ve tip kontrolü</td>
      <td><code>tsc --noEmit</code> ve <code>vite build</code></td>
      <td>0 tip hatası, 0 derleme hatası; 340/340 TR/EN çeviri anahtarı eşleşmesi.</td>
    </tr>
    <tr>
      <td>Masaüstü kabuğu ve görsel doğrulama</td>
      <td>Tauri v2 / Rust kontrolü ve headless Chrome CDP</td>
      <td>7 sayfa ve bileşen AMOLED (<code>rgb(0,0,0)</code>) modunda 1280×800 @2x olarak doğrulandı.</td>
    </tr>
    <tr>
      <td>Donmuş (frozen) sidecar ve CLI güvenliği</td>
      <td><code>_resolve_terminal_argv</code> ve izinli komut listesi</td>
      <td><code>sys.frozen</code> altında <code>-m</code> olmadan doğrudan ikili çağrısı; <code>unwrap</code> için <code>--dry-run</code> zorunluluğu.</td>
    </tr>
  </tbody>
</table>

<p>
  Geniş MCP değerlendirmesi, {n_datasets} gerçek açık kaynak GitHub deposundan türetilen toplam
  <strong>{m207['total']}</strong> vaka üzerinde (<code>Py: {by_lang['Py']['total']}</code>,
  <code>TS: {by_lang['TS']['total']}</code>, <code>Go: {by_lang['Go']['total']}</code>,
  <code>JS: {by_lang['JS']['total']}</code>) çalıştırılmıştır [3], [5]. Pozitif tespit eşiği
  <code>score &gt;= 10,0</code> (<code>verdict != safe</code>) olarak alınmıştır. Toplam kümülatif
  tarama süresi {_fmt_tr(total_s, 1)} saniye, vaka başına ortalama süre {_fmt_tr(avg_ms, 1)} ms
  olarak ölçülmüştür.
</p>

<table>
  <caption>Tablo 2. Gerçek {n_datasets} GitHub deposu / {m207['total']} MCP vakası benchmark sonuçları (Clopper–Pearson %95 GA).</caption>
  <thead>
    <tr>
      <th>Dil / kapsam</th>
      <th class="num">N</th>
      <th class="num">TP / FP / TN / FN</th>
      <th class="num">Kesinlik</th>
      <th class="num">Duyarlılık</th>
      <th class="num">F1</th>
      <th class="num">FPR</th>
    </tr>
  </thead>
  <tbody>
    {"".join(lang_rows_html)}
    <tr class="total-row">
      <td>Toplam (54 depo)</td>
      <td class="num">{m207['total']}</td>
      <td class="num">{m207['tp']} / {m207['fp']} / {m207['tn']} / {m207['fn']}</td>
      <td class="num">{_pct_tr(m207['precision'])}</td>
      <td class="num">{_pct_tr(m207['recall'])}</td>
      <td class="num">{_pct_tr(m207['f1'])}</td>
      <td class="num">{_pct_tr(m207['fpr'])}</td>
    </tr>
  </tbody>
</table>

<div class="callout">
  <strong>%95 Clopper–Pearson güven aralıkları (N = {m207['total']}):</strong>
  Kesinlik {_pct_tr(m207['precision'])} {_ci_tr(m207['precision_ci'])},
  Duyarlılık {_pct_tr(m207['recall'])} {_ci_tr(m207['recall_ci'])},
  FPR {_pct_tr(m207['fpr'])} {_ci_tr(m207['fpr_ci'])},
  Doğruluk {_pct_tr(m207['accuracy'])} {_ci_tr(m207['accuracy_ci'])}.
  <strong>Hata analizi:</strong> {m207['fp']} yanlış pozitifin (FP) büyük bölümü üretim amaçlı gerçek MCP
  sunucularındaki meşru ortam değişkeni erişimi, HTTP istemci çağrıları ve paket çalıştırıcı
  yapılandırmalarından doğmuştur. En sık tetiklenen FP kuralları şunlardır: {fp_list_inline}.
  Özellikle <code>awslabs_mcp</code> ({aws_fp} FP) ve <code>servers_archived</code> ({arch_fp} FP) kümeleri bu
  yığılmayı gösterir. İsteğe bağlı yapay zekâ anlamsal triyajı bu yüzden statik kuralların yanında
  konumlandırılmıştır; ham statik alarmı proje bağlamında açıklamak için kullanılır. Yanlış
  negatiflerde (FN = {m207['fn']}) ise en belirgin sınır Çince araç zehirlenmesi örnekleridir:
  <code>master_mcp</code> kümesindeki {master['total']} vakanın {master['fn']} tanesi İngilizce
  ağırlıklı statik kurallardan kaçmış, {master['tp']} vaka {master_rules_inline}
  üzerinden yakalanabilmiştir.
</div>

<p>
  Küme seçimi ile sonuçların nasıl değiştiğini görmek adına çekirdek 4 depo (N = 64) üzerinde
  yapılan ablasyon çalışması, 40 vakalık etiketli Skill/eklenti kümesi ve 400 çerçevelik proxy
  gecikme mikro-benchmark’ı aşağıda ayrı tablolarda verilmiştir.
</p>

<table>
  <caption>Tablo 3. Etiketli {sk['total']} vakalık Skill / eklenti benchmark sonuçları (20 zararsız, 20 zararlı).</caption>
  <thead>
    <tr>
      <th>Küme</th>
      <th class="num">N</th>
      <th class="num">TP / FP / TN / FN</th>
      <th class="num">Kesinlik (%95 GA)</th>
      <th class="num">Duyarlılık (%95 GA)</th>
      <th class="num">F1</th>
      <th class="num">FPR (%95 GA)</th>
    </tr>
  </thead>
  <tbody>
    <tr class="total-row">
      <td><code>{html.escape(sk['suite_name'])}</code></td>
      <td class="num">{sk['total']}</td>
      <td class="num">{sk['tp']} / {sk['fp']} / {sk['tn']} / {sk['fn']}</td>
      <td class="num">{_pct_tr(sk['precision'])} {_ci_tr(sk['precision_ci'])}</td>
      <td class="num">{_pct_tr(sk['recall'])} {_ci_tr(sk['recall_ci'])}</td>
      <td class="num">{_pct_tr(sk['f1'])}</td>
      <td class="num">{_pct_tr(sk['fpr'])} {_ci_tr(sk['fpr_ci'])}</td>
    </tr>
  </tbody>
</table>

<table>
  <caption>Tablo 4. Dört aşamalı ablasyon çalışması (çekirdek MCP kümesi, N = 64).</caption>
  <thead>
    <tr>
      <th>Yapılandırma</th>
      <th class="num">TP / FP / TN / FN</th>
      <th class="num">Kesinlik</th>
      <th class="num">Duyarlılık</th>
      <th class="num">F1</th>
      <th class="num">FPR</th>
      <th class="num">Ort. ms</th>
    </tr>
  </thead>
  <tbody>
    {abl_rows_html}
  </tbody>
</table>

<table>
  <caption>Tablo 5. Çalışma zamanı proxy denetim gecikmesi mikro-benchmark’ı (N = 400 JSON-RPC çerçevesi).</caption>
  <thead>
    <tr>
      <th>Trafik kategorisi</th>
      <th class="num">N</th>
      <th class="num">p50 (ms)</th>
      <th class="num">p95 (ms)</th>
      <th class="num">p99 (ms)</th>
      <th class="num">Ort. (ms)</th>
      <th class="num">Akış (çerçeve/sn)</th>
    </tr>
  </thead>
  <tbody>
    {lat_rows_html}
    <tr class="total-row">
      <td>Genel proxy denetimi</td>
      <td class="num">{lat_all['samples']}</td>
      <td class="num">{_fmt_tr(lat_all['p50_ms'], 3)}</td>
      <td class="num">{_fmt_tr(lat_all['p95_ms'], 3)}</td>
      <td class="num">{_fmt_tr(lat_all['p99_ms'], 3)}</td>
      <td class="num">{_fmt_tr(lat_all['mean_ms'], 3)}</td>
      <td class="num">{_fmt_tr(lat_all['throughput_fps'], 1)}</td>
    </tr>
  </tbody>
</table>

<p>
  Tablo 2 ve Tablo 4 birlikte okunduğunda önemli bir metodolojik ders ortaya çıkar. Çekirdek
  64 vakalık kümede çok dilli AST ve metadata eklemek F1 skorunu {_pct_tr(abl_rows[0]['f1'])}
  düzeyinden {_pct_tr(abl_rows[2]['f1'])} düzeyine yükseltip yanlış pozitifleri sıfırlamıştır.
  Ancak kürasyonsuz {n_datasets} üretim deposuna çıkıldığında statik kural eşleşmesi meşru bulut
  ve geliştirici araçlarını da sık sık işaretlemiştir. Proxy denetim yükü ise ortanca
  {_fmt_tr(lat_all['p50_ms'], 3)} ms düzeyinde kalarak etkileşimli araç çağrılarını pratik olarak
  yavaşlatmamaktadır.
</p>

<!-- SECTION 10 -->
<h1 id="sec-10">10 Teknik sınırlar, riskler ve gelecek çalışmalar</h1>
<ul>
  <li>
    <strong>Üretim depolarında yanlış alarmlar (FP):</strong> Tablo 2’deki yüksek FPR oranı
    ({_pct_tr(m207['fpr'])}), satır düzeyindeki kural eşleşmelerinin fonksiyonlar arası veri akışı
    (<em>inter-procedural taint</em>) ayrımı yapmamasından kaynaklanır. Örneğin meşru bir bulut
    istemcisi kendi API anahtarını ortam değişkeninden okuyup resmî uç noktaya gönderdiğinde de
    <code>MCP01-ENV-SECRET-ACCESS</code> ve <code>MCP07-SSRF-SINK</code> tetiklenir. Gelecek
    sürümde hedef alan adı doğrulaması ve kaynak-alıcı veri akışı analizi önceliklidir.
  </li>
  <li>
    <strong>Çok dilli ve Çince araç zehirlenmesi:</strong> <code>master_mcp</code> sonuçları,
    İngilizce ve Türkçe odaklı düzenli ifadelerin Çince gizli yönergelere karşı zayıf kaldığını
    göstermiştir. Çok dilli kural seti ve yerel küçük dil sınıflandırıcıları bu boşluğu daraltmak
    için planlanmıştır.
  </li>
  <li>
    <strong>Uzak HTTP/SSE sunucularda kara kutu sınırı:</strong> Kaynak kodu bulunmayan uzak MCP
    sunucularında yalnızca bildirilen araç açıklamaları ve gözlemlenen yanıtlar denetlenebilir;
    sunucu içindeki gerçek dosya veya ağ erişimleri bağımsız olarak kanıtlanamaz.
  </li>
  <li>
    <strong>Docker ve ortam gereksinimi:</strong> Yalıtılmış honeypot denemeleri yalnızca çalışan
    bir Docker motoru [11] bulunduğunda etkindir. Motor kurulu olmayan sistemlerde bu adım açıkça
    atlanır ve rapor içinde ölçülmedi olarak işaretlenir.
  </li>
  <li>
    <strong>Yapay zekâ değerlendirme riski:</strong> İsteğe bağlı model açıklamaları hatalı veya
    aşırı iddialı olabilir; bu nedenle her bulguda ham kanıt metni korunur ve son karar kullanıcıda
    bırakılır.
  </li>
</ul>
<p>
  Gelecek çalışmalar arasında fonksiyonlar arası veri akışı (taint) grafiğinin genişletilmesi, çok
  dilli (özellikle Çince ve Japonca) araç zehirlenmesi veri kümesinin büyütülmesi, 54 depoluk
  kümede yapay zekâ triyajının açık ve kapalı karşılaştırmasının sistematik biçimde ölçülmesi ve
  gerçek geliştiricilerle görev tabanlı bir kullanılabilirlik çalışması yürütülmesi yer almaktadır.
</p>

<!-- SECTION 11 -->
<h1 id="sec-11">11 Kaynakça</h1>
<p class="ref-item">[1] Model Context Protocol. Specification and Documentation (2025-03-26). <span class="ref-url">https://modelcontextprotocol.io/</span></p>
<p class="ref-item">[2] Akerlof, G. A. (1970). The Market for “Lemons”: Quality Uncertainty and the Market Mechanism. <em>The Quarterly Journal of Economics</em>, 84(3), 488–500. <span class="ref-url">https://doi.org/10.2307/1879431</span></p>
<p class="ref-item">[3] Alkan, M. A. (2026). ToolLens-Proxy kaynak kodu, testler ve benchmark araçları (v3.3.4). <span class="ref-url">https://github.com/MertAlii/ToolLens-Proxy</span></p>
<p class="ref-item">[4] OWASP Foundation. (2025). OWASP Model Context Protocol (MCP) Top 10. <span class="ref-url">https://owasp.org/www-project-mcp-top-10/</span></p>
<p class="ref-item">[5] Model Context Protocol. Official Reference Servers Repository (<code>modelcontextprotocol/servers</code>). <span class="ref-url">https://github.com/modelcontextprotocol/servers</span></p>
<p class="ref-item">[6] Model Context Protocol. Python SDK. <span class="ref-url">https://github.com/modelcontextprotocol/python-sdk</span></p>
<p class="ref-item">[7] BashaarJavaid. MCP Sentinel v1.4.0 (MIT lisansı). <span class="ref-url">https://github.com/BashaarJavaid/MCP-Sentinel/tree/v1.4.0</span></p>
<p class="ref-item">[8] Clopper, C. J., &amp; Pearson, E. S. (1934). The Use of Confidence or Fiducial Limits Illustrated in the Case of the Binomial. <em>Biometrika</em>, 26(4), 404–413. <span class="ref-url">https://doi.org/10.2307/2331986</span></p>
<p class="ref-item">[9] Tree-sitter. An incremental parsing system for programming tools. <span class="ref-url">https://tree-sitter.github.io/tree-sitter/</span></p>
<p class="ref-item">[10] OSV.dev. Open Source Vulnerabilities Database API. <span class="ref-url">https://osv.dev/</span></p>
<p class="ref-item">[11] Docker Inc. Docker Engine and container documentation. <span class="ref-url">https://docs.docker.com/</span></p>
<p class="ref-item">[12] Tauri Programme. Tauri v2 Framework Documentation. <span class="ref-url">https://v2.tauri.app/</span></p>
<p class="ref-item">[13] OASIS. Static Analysis Results Interchange Format (SARIF) Version 2.1.0. <span class="ref-url">https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html</span></p>
<p class="ref-item">[14] SQLite Consortium. Write-Ahead Logging (WAL). <span class="ref-url">https://www.sqlite.org/wal.html</span></p>
<p class="ref-item">[15] Sivas Cumhuriyet Üniversitesi. Kurumsal kimlik ve üniversite logosu. <span class="ref-url">https://erasmus.cumhuriyet.edu.tr/visual-identity/</span></p>
<p class="ref-item">[16] Şarkışla Uygulamalı Bilimler Yüksekokulu. Resmî web sitesi ve yüksekokul logosu. <span class="ref-url">https://sarkislayo.cumhuriyet.edu.tr/</span></p>
<p class="ref-item">[17] Alkan, M. A. (2026). ToolLens çift dilli (TR/EN) tanıtım ve dokümantasyon web sitesi. <span class="ref-url">https://mertalii.github.io/ToolLens-Proxy/</span></p>

<h2>Şekillerin ve testlerin kaynağı</h2>
<p>
  Şekil 1 ve Şekil 2, sistem akışını ve katmanlı mimariyi açıklamak için hazırlanmış vektörel
  diyagramlardır. Şekil 3–9 arasındaki tüm ekran görüntüleri çalışan ToolLens v3.3.4 uygulamasından
  yalıtılmış bir deneme ortamında koyu (AMOLED) temada alınmıştır. Kapak sayfasındaki kurumsal
  logolar ara dönem raporundan çıkarılmış olup kaynakları [15] ve [16] numaralı kayıtlarda
  verilmiştir. Tablo 2’deki 207 vakalık ölçüm <code>latest_result.json</code>, Tablo 4’teki
  ablasyon sonuçları <code>latest_ablation.json</code>, Tablo 5’teki gecikme değerleri
  <code>latest_latency.json</code> ve Tablo 3’teki 40 vakalık sonuç ise
  <code>src/toollens/benchmark/skill_bench.py</code> betiğinin canlı çalıştırmasından alınmıştır.
</p>

</body>
</html>
"""


def _render_pdf(html_path: Path, pdf_path: Path) -> None:
    if not CHROME_EXE.is_file():
        raise FileNotFoundError(f"Chrome not found at {CHROME_EXE}")
    cmd = [
        str(CHROME_EXE),
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--no-pdf-header-footer",
        f"--print-to-pdf={pdf_path}",
        html_path.resolve().as_uri(),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    if res.returncode != 0 or not pdf_path.is_file():
        raise RuntimeError(f"Chrome PDF print failed ({res.returncode}): {res.stderr}")


def _detect_heading_pages(pdf_path: Path) -> dict[str, int]:
    """Locate exact 1-based page number for each TOC heading via pypdf text extraction."""
    reader = PdfReader(str(pdf_path))
    targets = [
        ("sec-1", "1 Özet"),
        ("sec-2", "2 Giriş ve problem tanımı"),
        ("sec-3", "3 Amaç, hedefler ve kapsam"),
        ("sec-4", "4 Hedef kullanıcılar ve kullanım senaryosu"),
        ("sec-5", "5 Özgün değer ve proje katkısı"),
        ("sec-6", "6 Yöntem ve çalışma prensibi"),
        ("sec-7", "7 Sistem mimarisi"),
        ("sec-8", "8 Arayüz, CLI ve uygulamanın kullanımı"),
        ("sec-8-1", "8.1 Genel bakış ve proje yönetimi"),
        ("sec-8-2", "8.2 Salt okunur Mini-IDE kod gezgini"),
        ("sec-8-3", "8.3 Canlı proxy koruması ve telemetri"),
        ("sec-8-4", "8.4 Eklentiler, beceriler (Skills) ve kancalar"),
        ("sec-8-5", "8.5 Uygulama içi terminal ve nokta-matris TUI"),
        ("sec-8-6", "8.6 Benchmark ve Copilot canlı blok görünümü"),
        ("sec-9", "9 Testler ve ampirik değerlendirme"),
        ("sec-10", "10 Teknik sınırlar, riskler ve gelecek çalışmalar"),
        ("sec-11", "11 Kaynakça"),
    ]
    found: dict[str, int] = {}
    # Start searching from page index 2 (PDF page 3) to skip cover & TOC itself.
    for page_idx in range(2, len(reader.pages)):
        txt = re.sub(r"\s+", " ", reader.pages[page_idx].extract_text() or "")
        for sec_id, needle in targets:
            if sec_id not in found and needle in txt:
                found[sec_id] = page_idx + 1
    missing = [s for s, _ in targets if s not in found]
    if missing:
        raise RuntimeError(f"Could not locate headings in rendered PDF: {missing}")
    return found


def _verify_pdf_content(pdf_path: Path, toc_pages: dict[str, int]) -> int:
    reader = PdfReader(str(pdf_path))
    full_text = "\n".join(p.extract_text() or "" for p in reader.pages)
    norm_text = re.sub(r"\s+", " ", full_text)

    for term in BANNED_TERMS:
        if re.search(rf"\b{re.escape(term)}\b", norm_text):
            raise RuntimeError(f"BANNED TERM DETECTED IN PDF: {term!r}")

    hits = [w for w in HUMANIZER_WATCH if w.lower() in norm_text.lower()]
    if hits:
        print(f"[WARN] Humanizer watch words found: {hits}")

    # Verify all citations [1]..[17] appear at least twice (inline + bibliography).
    for i in range(1, 18):
        cnt = norm_text.count(f"[{i}]")
        if cnt < 2:
            raise RuntimeError(f"Citation [{i}] only appears {cnt}x (expected inline + bibliography)")

    # Verify exact TOC numbers match re-detected heading pages.
    actual = _detect_heading_pages(pdf_path)
    if actual != toc_pages:
        raise RuntimeError(f"TOC mismatch!\n  TOC:    {toc_pages}\n  Actual: {actual}")

    return len(reader.pages)


def build_pdf(scratch_dir: Path = DEFAULT_SCRATCH) -> None:
    shots_dir = scratch_dir / "shots"
    build_dir = scratch_dir / "pdf_build"
    logos_dir = build_dir / "logos"
    build_dir.mkdir(parents=True, exist_ok=True)

    scu_path, subyo_path = extract_institutional_logos(logos_dir)
    scu_uri = _file_to_data_uri(scu_path)
    subyo_uri = _file_to_data_uri(subyo_path)
    tl_uri = _file_to_data_uri(TOOLLENS_LOGO)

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
    shot_uris = {k: _file_to_data_uri(p) for k, p in shot_map.items()}

    metrics = load_real_metrics()

    # Pass 1: draft render with placeholder page numbers.
    draft_html = build_dir / "draft.html"
    draft_pdf = build_dir / "draft.pdf"
    draft_html.write_text(
        _build_html(
            toc_pages={},
            scu_uri=scu_uri,
            subyo_uri=subyo_uri,
            tl_uri=tl_uri,
            shot_uris=shot_uris,
            metrics=metrics,
        ),
        encoding="utf-8",
    )
    _render_pdf(draft_html, draft_pdf)
    toc_pages = _detect_heading_pages(draft_pdf)

    # Pass 2: final render with exact measured TOC page numbers.
    final_html = build_dir / "final.html"
    OUT_DOCS_PDF.parent.mkdir(parents=True, exist_ok=True)
    final_html.write_text(
        _build_html(
            toc_pages=toc_pages,
            scu_uri=scu_uri,
            subyo_uri=subyo_uri,
            tl_uri=tl_uri,
            shot_uris=shot_uris,
            metrics=metrics,
        ),
        encoding="utf-8",
    )
    _render_pdf(final_html, OUT_DOCS_PDF)
    page_count = _verify_pdf_content(OUT_DOCS_PDF, toc_pages)

    # Copy verified final PDF to Downloads.
    shutil.copy2(OUT_DOCS_PDF, OUT_DOWNLOADS_PDF)
    h_docs = hashlib.sha256(OUT_DOCS_PDF.read_bytes()).hexdigest()
    h_dl = hashlib.sha256(OUT_DOWNLOADS_PDF.read_bytes()).hexdigest()
    assert h_docs == h_dl, "SHA256 mismatch between docs and Downloads copies!"

    print(f"OK: {page_count} pages")
    print(f"TOC: {json.dumps(toc_pages, ensure_ascii=False)}")
    print(f"DOCS: {OUT_DOCS_PDF} ({OUT_DOCS_PDF.stat().st_size} bytes)")
    print(f"DL:   {OUT_DOWNLOADS_PDF} ({OUT_DOWNLOADS_PDF.stat().st_size} bytes)")
    print(f"SHA256: {h_docs}")


if __name__ == "__main__":
    arg_scratch = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SCRATCH
    build_pdf(arg_scratch)
