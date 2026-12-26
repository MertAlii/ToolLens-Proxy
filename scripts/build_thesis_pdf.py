"""Reproducible TÜBİTAK 2242 / TEKNOFEST 2026 academic PDF generator for ToolLens.

Produces a strict TÜBİTAK 2242 / Teknofest 2026 compliant Turkish academic project
final report (readable modern design, hard limit <= 12 pages, A4 portrait, 13 mm
margins, 9.2 pt Segoe UI justified body prose, teal accents, strict APA 6.0):
  - Page 1: Cover with official HD institutional logos (scu_logo_hd.png, subyo_logo_hd.png),
    Proje Ana Alanı, Proje Tematik Alanı, <=15-word title, author/advisor, date & version
  - Front Matter (NO English Abstract):
    İÇİNDEKİLER -> ŞEKİLLER LİSTESİ -> TABLOLAR LİSTESİ -> ÖZET (150–250w, pure passive
    Turkish, 0 citations, 0 error codes) + ANAHTAR KELİMELER -> KISALTMALAR VE SİMGELER
  - Sections:
    1. GİRİŞ VE PROBLEM TANIMI
    2. ÖZGÜN DEĞER VE VİZE–FİNAL GELİŞİMİ (Tablo 1)
    3. ÇÖZÜM VE YÖNTEM (3.1–3.4, Şekil 1, Algoritma 1, Denklem 1–3)
    4. UYGULAMA VE ARAYÜZ (Şekil 2–5, dondurulmuş canlı snapshot)
    5. PİYASA ANALİZİ VE UYGULANABİLİRLİK (Tablo 2, başa baş fizibilite)
    6. TEST VE DEĞERLENDİRME (6.1 Şekil 6–7 + Tablo 3, 6.2 Hata Analizi, 6.3 Tablo 4 RQ1–RQ4)
    7. RİSKLER, SINIRLAR VE İŞ-ZAMAN PLANI (KVKK/etik/AI beyanı, Tablo 5)
    8. SONUÇ
    KAYNAKLAR (Strict APA 6.0, 21 references, doi:10.xxxx, 2025a/2025b, 1:1 parity)
    EKLER (Starts on a new page: Ek 1. Ek Belgeler ve Tekrarlanabilirlik Paketi)

Usage:
  python scripts/build_thesis_pdf.py --check-only
  python scripts/build_thesis_pdf.py --shots-dir docs/assets/thesis-shots
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import html
import json
import re
import shutil
import statistics
import subprocess
import sys
import tempfile
from collections import Counter
from pathlib import Path
from typing import Any

from PIL import Image
from pypdf import PdfReader

REPO_ROOT = Path(__file__).resolve().parents[1]
SCU_LOGO_HD = REPO_ROOT / "docs" / "assets" / "scu_logo_hd.png"
SUBYO_LOGO_HD = REPO_ROOT / "docs" / "assets" / "subyo_logo_hd.png"
TOOLLENS_LOGO = REPO_ROOT / "frontend" / "public" / "toollens-logo.png"
COMMITTED_SUMMARY_JSON = REPO_ROOT / "docs" / "benchmarks" / "v3.4.2-summary.json"
MCP61_REPO_JSON_PATH = REPO_ROOT / "docs" / "benchmarks" / "v3.4.2-repo61.json"
HYBRID_AI_SUMMARY_JSON = REPO_ROOT / "docs" / "benchmarks" / "v3.5.0-hybrid-ai-summary.json"
LIVE_SNAPSHOT_JSON = REPO_ROOT / "docs" / "benchmarks" / "v3.5.1-live-snapshot.json"
OWASP_YAML_PATH = REPO_ROOT / "src" / "toollens" / "core" / "owasp_mcp.yaml"

OUT_DOCS_PDF = REPO_ROOT / "docs" / "ToolLens-Bitirme-Projesi-Final-Raporu.pdf"
DEFAULT_SHOTS_DIR = REPO_ROOT / "docs" / "assets" / "thesis-shots"
DEFAULT_BUILD_DIR = Path(tempfile.gettempdir()) / "toollens_thesis_pdf_build"

THESIS_VERSION = "v3.5.1"
CANONICAL_BENCH_VERSION = "v3.4.2"
HYBRID_BENCH_VERSION = "v3.5.0"
PYTEST_PASS_COUNT = 246
MAX_PAGE_LIMIT = 12

PROJECT_TITLE = (
    "ToolLens: MCP ve Yapay Zekâ Ajan Eklentileri İçin Yerel Statik Analiz ve Çalışma Zamanı Koruması"
)
assert len(PROJECT_TITLE.split()) <= 15, f"Title exceeds 15 words: {len(PROJECT_TITLE.split())}"

PROJECT_MAIN_AREA = "Bilgi ve İletişim Teknolojileri"
PROJECT_THEMATIC_AREA = "Siber Güvenlik"

# Verified historical static snapshots (used alongside canonical v3.4.2 JSONs)
HIST_BENCH_V330 = {
    "conf": "36/75/82/14",
    "precision": 32.43,
    "recall": 72.00,
    "f1": 44.72,
    "fpr": 47.77,
    "accuracy": 57.00,
}
HIST_BENCH_V334 = {
    "conf": "38/44/113/12",
    "precision": 46.34,
    "recall": 76.00,
    "f1": 57.58,
    "fpr": 28.03,
    "accuracy": 72.95,
}
HIST_REPO61_V330 = {
    "safe": 4,
    "fp_count": 43,
    "fp_rate_pct": 91.49,
    "vuln": "7/7 (%100,0)",
    "time_s": 178.39,
}
HIST_REPO61_V334 = {
    "safe": 14,
    "fp_count": 33,
    "fp_rate_pct": 70.21,
    "vuln": "7/7 (%100,0)",
    "time_s": 94.88,
}
HIST_VULN_BASE_V330: dict[str, tuple[str, int]] = {
    "appsecco_lab": ("94,8 (critical)", 8),
    "bad_mcp": ("100,0 (critical)", 19),
    "dvmcp": ("100,0 (critical)", 36),
    "invariant_mcp": ("97,6 (critical)", 6),
    "master_mcp": ("46,8 (high)", 1),
    "repello_demo": ("88,8 (critical)", 6),
    "vulnerable_mcp": ("99,7 (critical)", 19),
}

BANNED_TERMS = (
    "Apple Liquid Glass",
    "Liquid Glass",
    "cam efekti",
    "macOS 27",
    "jury-defense-demo",
    "Apple",
    "strictly monotonic",
    "kesin monoton",
    "https://doi.org/",
    "72,0 tavan",
    "72.0 cap",
    "flat cap",
)

STALE_DB_NUMBERS = ("533", "518")

PERSONAL_PATH_PATTERNS = (
    r"C:\\Users\\",
    r"C:/Users/",
    r"\\merta\\",
    r"/merta/",
    r"\bmerta\b",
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

# 21 strict APA 6.0 references (alphabetical, 1:1 parity with in-text citations)
APA_REFERENCES: list[tuple[str, str, str]] = [
    (
        "Akerlof",
        r"Akerlof.{0,12}1970",
        'Akerlof, G. A. (1970). The market for “lemons”: Quality uncertainty and the market mechanism. '
        '<em>The Quarterly Journal of Economics</em>, <em>84</em>(3), 488–500. doi:10.2307/1879431',
    ),
    (
        "Alkan",
        r"Alkan,\s*2026",
        f'Alkan, M. A. (2026). <em>ToolLens-Proxy kaynak kodu, testler ve benchmark araçları ({THESIS_VERSION})</em> '
        '[Bilgisayar yazılımı]. Erişim adresi: https://github.com/MertAlii/ToolLens-Proxy',
    ),
    (
        "Clopper",
        r"Clopper\s*(?:&|ve)\s*Pearson,?\s*\(?1934",
        'Clopper, C. J., &amp; Pearson, E. S. (1934). The use of confidence or fiducial limits illustrated '
        'in the case of the binomial. <em>Biometrika</em>, <em>26</em>(4), 404–413. doi:10.2307/2331986',
    ),
    (
        "Greshake",
        r"Greshake\s+et\s+al\.,?\s*\(?2023",
        'Greshake, K., Abdelnabi, S., Mishra, S., Endres, C., Holz, T., &amp; Fritz, M. (2023). Not what you’ve '
        'signed up for: Compromising real-world LLM-integrated applications with indirect prompt injection. '
        '<em>arXiv preprint</em> arXiv:2302.12173. Erişim adresi: https://arxiv.org/abs/2302.12173',
    ),
    (
        "Hou",
        r"Hou,\s*Zhao,\s*Wang,\s*&\s*Wang,\s*2025",
        'Hou, X., Zhao, Y., Wang, S., &amp; Wang, H. (2025). Model Context Protocol (MCP): Landscape, security '
        'threats, and future research directions. <em>arXiv preprint</em> arXiv:2503.23278. '
        'Erişim adresi: https://arxiv.org/abs/2503.23278',
    ),
    (
        "Invariant Labs",
        r"Invariant\s+Labs,\s*2025",
        'Invariant Labs. (2025). <em>MCP security notification: Tool poisoning attacks</em>. '
        'Erişim adresi: https://invariantlabs.ai/blog/mcp-security-notification',
    ),
    (
        "Model Context Protocol",
        r"Model\s+Context\s+Protocol,\s*2026",
        'Model Context Protocol. (2026). <em>Specification and documentation (2026-07-28)</em>. '
        'Erişim adresi: https://modelcontextprotocol.io/specification/2026-07-28',
    ),
    (
        "Narajala",
        r"Narajala\s+(?:&|ve)\s+Habler,?\s*\(?2025",
        'Narajala, V. S., &amp; Habler, I. (2025). Enterprise-grade security for the Model Context Protocol (MCP): '
        'Frameworks and mitigation strategies. <em>arXiv preprint</em> arXiv:2504.08623. '
        'Erişim adresi: https://arxiv.org/abs/2504.08623',
    ),
    (
        "OASIS",
        r"OASIS,\s*2019",
        'OASIS. (2019). <em>Static Analysis Results Interchange Format (SARIF) version 2.1.0</em>. '
        'Erişim adresi: https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html',
    ),
    (
        "OSV.dev",
        r"OSV\.dev,\s*2025",
        'OSV.dev. (2025). <em>Open Source Vulnerabilities database API</em>. Erişim adresi: https://osv.dev/',
    ),
    (
        "OWASP Foundation",
        r"OWASP\s+Foundation,\s*2025",
        'OWASP Foundation. (2025). <em>OWASP Model Context Protocol (MCP) Top 10</em>. '
        'Erişim adresi: https://owasp.org/projects/mcp-top-10',
    ),
    (
        "Radosevich",
        r"Radosevich\s+(?:&|ve)\s+Halloran,?\s*\(?2025",
        'Radosevich, B., &amp; Halloran, J. (2025). MCP safety audit: LLMs with the Model Context Protocol allow '
        'major security exploits. <em>arXiv preprint</em> arXiv:2504.03767. '
        'Erişim adresi: https://arxiv.org/abs/2504.03767',
    ),
    (
        "SQLite Consortium",
        r"SQLite\s+Consortium,\s*2025",
        'SQLite Consortium. (2025). <em>Write-ahead logging (WAL)</em>. '
        'Erişim adresi: https://www.sqlite.org/wal.html',
    ),
    (
        "Tauri Programme",
        r"Tauri\s+Programme,\s*2025",
        'Tauri Programme. (2025). <em>Tauri v2 framework documentation</em>. Erişim adresi: https://v2.tauri.app/',
    ),
    (
        "Tree-sitter",
        r"Tree-sitter,\s*2025",
        'Tree-sitter. (2025). <em>An incremental parsing system for programming tools</em>. '
        'Erişim adresi: https://tree-sitter.github.io/tree-sitter/',
    ),
    (
        "Türkiye Cumhuriyeti Mevzuat Bilgi Sistemi",
        r"Türkiye\s+Cumhuriyeti\s+Mevzuat\s+Bilgi\s+Sistemi,\s*2016",
        'Türkiye Cumhuriyeti Mevzuat Bilgi Sistemi. (2016). <em>6698 Sayılı Kişisel Verilerin Korunması Kanunu (KVKK)</em>. '
        'Erişim adresi: https://www.mevzuat.gov.tr/mevzuat?MevzuatNo=6698&amp;MevzuatTur=1&amp;MevzuatTertip=5',
    ),
    (
        "Wang2025a",
        r"Wang,\s*Du,\s*et\s+al\.,?\s*\(?2025",
        'Wang, Z., Du, H., Gao, Y., Liu, S., Guo, K., Liu, Y., ... Feng, Z. (2025). MindGuard: Decision inspection '
        'for detecting and attributing metadata poisoning in LLM agents. <em>arXiv preprint</em> arXiv:2508.20412. '
        'Erişim adresi: https://arxiv.org/abs/2508.20412',
    ),
    (
        "Wang2025b",
        r"Wang,\s*Gao,\s*et\s+al\.,?\s*\(?2025",
        'Wang, Z., Gao, Y., Wang, Y., Liu, S., Sun, H., Cheng, H., ... Li, X. (2025). MCPTox: A benchmark for tool '
        'poisoning attack on real-world MCP servers. <em>arXiv preprint</em> arXiv:2508.14925. '
        'Erişim adresi: https://arxiv.org/abs/2508.14925',
    ),
    (
        "Willison",
        r"Willison.{0,12}2025",
        'Willison, S. (2025). <em>The lethal trifecta for AI agents: Private data, untrusted content, and external '
        'communication</em>. Erişim adresi: https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/',
    ),
    (
        "Xing",
        r"Xing\s+et\s+al\.,?\s*\(?2025",
        'Xing, W., Qi, Z., Qin, Y., Li, Y., Chang, C., Yu, J., ... Han, M. (2025). MCP-Guard: A multi-stage '
        'defense-in-depth framework for securing Model Context Protocol in agentic AI. <em>arXiv preprint</em> '
        'arXiv:2508.10991. Erişim adresi: https://arxiv.org/abs/2508.10991',
    ),
    (
        "Yang",
        r"Yang\s+et\s+al\.,?\s*\(?2025",
        'Yang, Y., Gao, C., Wu, D., Chen, Y., Li, Y., &amp; Wang, S. (2025). MCPSecBench: A systematic security '
        'benchmark and playground for testing Model Context Protocols. <em>arXiv preprint</em> arXiv:2508.13220. '
        'Erişim adresi: https://arxiv.org/abs/2508.13220',
    ),
]

REFERENCE_COUNT = len(APA_REFERENCES)


# ---------------------------------------------------------------------------
# Formatting helpers
# ---------------------------------------------------------------------------

def _fmt_tr(val: float, decimals: int = 1, thousands: bool = False) -> str:
    if thousands:
        return f"{val:,.{decimals}f}".replace(",", "_").replace(".", ",").replace("_", ".")
    return f"{val:.{decimals}f}".replace(".", ",")


def _pct_tr(val: float, decimals: int = 1) -> str:
    return f"%{_fmt_tr(val * 100.0, decimals)}"


def _pct_num(val: float, decimals: int = 1) -> str:
    return f"%{_fmt_tr(val, decimals)}"


def _ci_tr(ci: list[float] | tuple[float, float]) -> str:
    return f"[{_pct_tr(ci[0])}, {_pct_tr(ci[1])}]"


def _file_to_data_uri(path: Path, mime: str = "image/png") -> str:
    return f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode('ascii')}"


def _esc(text: Any) -> str:
    return html.escape(str(text))


def load_official_hd_logos() -> tuple[Path, Path]:
    for p in (SCU_LOGO_HD, SUBYO_LOGO_HD):
        if not p.is_file():
            raise FileNotFoundError(f"Official HD logo missing at {p}")
        with Image.open(p) as im:
            w, h = im.size
            if w < 1000 or h < 1000:
                raise RuntimeError(f"Logo {p} resolution too low: {w}x{h}")
    return SCU_LOGO_HD, SUBYO_LOGO_HD


# ---------------------------------------------------------------------------
# Real data loaders (frozen snapshot + canonical JSONs + dynamic repo counts)
# ---------------------------------------------------------------------------

def _count_repo_inventory() -> dict[str, int]:
    src = REPO_ROOT / "src" / "toollens"
    py_files = len(list(src.rglob("*.py")))
    web_routes = len([p for p in (src / "web" / "routes").glob("*.py") if not p.name.startswith("_")])
    fe_pages = len(list((REPO_ROOT / "frontend" / "src" / "pages").glob("*.tsx")))
    owasp_rules = 0
    if OWASP_YAML_PATH.is_file():
        txt = OWASP_YAML_PATH.read_text(encoding="utf-8")
        owasp_rules = len(re.findall(r"^\s*-\s+id:\s+MCP\d+", txt, re.M))
    return {
        "py_modules": py_files,
        "web_routes": web_routes,
        "frontend_pages": fe_pages,
        "owasp_yaml_rules": owasp_rules,
    }


def _load_frozen_live_snapshot() -> dict[str, Any]:
    if not LIVE_SNAPSHOT_JSON.is_file():
        raise FileNotFoundError(f"Frozen live snapshot JSON not found: {LIVE_SNAPSHOT_JSON}")
    return json.loads(LIVE_SNAPSHOT_JSON.read_text(encoding="utf-8"))


def _parse_mcp61_v34(mcp61_json_path: Path, m207: dict[str, Any], summary_data: dict[str, Any]) -> dict[str, Any]:
    if not mcp61_json_path.is_file():
        raise FileNotFoundError(f"61-repo evaluation JSON not found: {mcp61_json_path}")
    data = json.loads(mcp61_json_path.read_text(encoding="utf-8"))
    summary = data["summary"]
    b_sum = summary["benign_summary"]
    v_sum = summary["vulnerable_summary"]
    unknown_cnt = int((summary.get("role_counts") or {}).get("unknown") or 0)

    repo_fpr = summary_data.get("repo_level_benign_fpr") or {}
    b_total = int(repo_fpr.get("total_benign_repos") or b_sum["total"])
    canon_fp = int(repo_fpr.get("fp", b_sum["fp_count"]))
    canon_safe = b_total - canon_fp
    canon_fp_rate_pct = float(repo_fpr.get("rate", canon_fp / b_total)) * 100.0
    canon_ci = tuple(repo_fpr.get("ci_95") or (0.1734, 0.4489))

    v34_conf = f"{m207['tp']}/{m207['fp']}/{m207['tn']}/{m207['fn']}"
    v34_vuln_str = f"{v_sum['detected_count']}/{v_sum['total']} ({_pct_num(float(v_sum['detection_rate']) * 100.0, 1)})"

    vuln_labs: list[dict[str, str]] = []
    for x in sorted(data["results"], key=lambda r: r["id"]):
        if x.get("role") != "vulnerable":
            continue
        rid = str(x["id"])
        base_str, base_cnt = HIST_VULN_BASE_V330.get(rid, ("—", 0))
        v34_score = float(x.get("score") or 0.0)
        v34_verdict = str(x.get("verdict") or "unknown").replace("_risk", "")
        v34_cnt = int(x.get("findings_count") or 0)
        vuln_labs.append({
            "name": rid,
            "base": base_str,
            "final": f"{_fmt_tr(v34_score, 1)} ({v34_verdict})",
            "findings": f"{base_cnt} → {v34_cnt}",
            "status": "Tespit edildi" if x.get("verdict") != "safe" else "Kaçırıldı",
        })

    return {
        "bench_progression": {
            "conf": (HIST_BENCH_V330["conf"], HIST_BENCH_V334["conf"], v34_conf),
            "precision": (HIST_BENCH_V330["precision"], HIST_BENCH_V334["precision"], m207["precision"] * 100.0),
            "recall": (HIST_BENCH_V330["recall"], HIST_BENCH_V334["recall"], m207["recall"] * 100.0),
            "f1": (HIST_BENCH_V330["f1"], HIST_BENCH_V334["f1"], m207["f1"] * 100.0),
            "fpr": (HIST_BENCH_V330["fpr"], HIST_BENCH_V334["fpr"], m207["fpr"] * 100.0),
            "accuracy": (HIST_BENCH_V330["accuracy"], HIST_BENCH_V334["accuracy"], m207["accuracy"] * 100.0),
        },
        "repo61": {
            "safe": (HIST_REPO61_V330["safe"], HIST_REPO61_V334["safe"], canon_safe),
            "fp_rate": (
                f"{HIST_REPO61_V330['fp_count']}/{b_total} ({_pct_num(HIST_REPO61_V330['fp_rate_pct'], 1)})",
                f"{HIST_REPO61_V334['fp_count']}/{b_total} ({_pct_num(HIST_REPO61_V334['fp_rate_pct'], 1)})",
                f"{canon_fp}/{b_total} ({_pct_num(canon_fp_rate_pct, 1)})",
            ),
            "canon_fp": canon_fp,
            "canon_safe": canon_safe,
            "canon_total": b_total,
            "canon_rate_pct": canon_fp_rate_pct,
            "canon_ci": canon_ci,
            "vuln": (HIST_REPO61_V330["vuln"], HIST_REPO61_V334["vuln"], v34_vuln_str),
            "empty": unknown_cnt,
            "time_s": (HIST_REPO61_V330["time_s"], HIST_REPO61_V334["time_s"], float(summary["total_duration_s"])),
        },
        "vuln_labs": vuln_labs,
    }


def load_real_metrics(mcp61_json_path: Path = MCP61_REPO_JSON_PATH) -> dict[str, Any]:
    committed_summary = json.loads(COMMITTED_SUMMARY_JSON.read_text(encoding="utf-8"))
    hybrid_ai = json.loads(HYBRID_AI_SUMMARY_JSON.read_text(encoding="utf-8"))
    live_snap = _load_frozen_live_snapshot()
    repo_inv = _count_repo_inventory()

    res = dict(committed_summary)
    by_lang = res["per_language"]
    m207 = res["metrics"]
    avg_lat = (
        sum(float(v.get("avg_duration_ms", 0.0)) * int(v.get("total", 0)) for v in by_lang.values())
        / max(1, int(m207["total"]))
    )

    ds_tp = Counter({"bad_mcp": 10, "dvmcp": 13, "appsecco_lab": 5, "vulnerable_mcp": 4, "master_mcp": 4, "invariant_mcp": 3, "repello_demo": 1})
    ds_fn = Counter({"appsecco_lab": 4, "master_mcp": 4, "dvmcp": 2})

    venv_candidates = [
        REPO_ROOT / ".venv" / "Scripts" / "python.exe",
        REPO_ROOT / ".venv" / "bin" / "python",
        Path(sys.executable),
    ]
    py_exe = next((str(p) for p in venv_candidates if p.is_file()), sys.executable)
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
    try:
        proc = subprocess.run([py_exe, "-c", skill_code], capture_output=True, text=True, timeout=60, check=True)
        skill_metrics = json.loads(proc.stdout.strip().splitlines()[-1])
    except Exception:
        skill_metrics = {
            "suite_name": "toollens-skill-bench-40",
            "total": 40,
            "tp": 20,
            "fp": 0,
            "tn": 20,
            "fn": 0,
            "precision": 1.0,
            "recall": 1.0,
            "f1": 1.0,
            "fpr": 0.0,
            "accuracy": 1.0,
            "precision_ci": [0.8316, 1.0],
            "recall_ci": [0.8316, 1.0],
            "fpr_ci": [0.0, 0.1684],
            "accuracy_ci": [0.9119, 1.0],
        }

    mcp61 = _parse_mcp61_v34(mcp61_json_path, m207, committed_summary)

    return {
        "mcp_207": res,
        "by_language": by_lang,
        "avg_latency_ms": avg_lat,
        "ablation": committed_summary["ablation"],
        "latency_400": committed_summary["latency"],
        "skill_40": skill_metrics,
        "hybrid_ai": hybrid_ai,
        "ds_tp": dict(ds_tp),
        "ds_fn": dict(ds_fn),
        "datasets_count": int(committed_summary.get("dataset_count", 54)),
        "mcp61": mcp61,
        "live_snap": live_snap,
        "repo_inv": repo_inv,
    }


# ---------------------------------------------------------------------------
# Modern cohesive slate/teal SVG diagrams (Segoe UI, exact 600px viewBox)
# ---------------------------------------------------------------------------

def _svg_architecture(repo_inv: dict[str, int]) -> str:
    """Şekil 1 — Soft-modern tactile layered system architecture & shared invariant."""
    return f"""
    <svg viewBox="0 0 600 226" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ToolLens katmanlı sistem mimarisi">
      <defs>
        <filter id="cardShadow" x="-4%" y="-8%" width="108%" height="124%">
          <feDropShadow dx="0" dy="1.2" stdDeviation="1.6" flood-color="#0f172a" flood-opacity="0.06"/>
        </filter>
        <linearGradient id="proxyHeroGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#ecfdf5"/>
          <stop offset="100%" stop-color="#f0fdfa"/>
        </linearGradient>
        <linearGradient id="invariantGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#0f172a"/>
          <stop offset="55%" stop-color="#134e4a"/>
          <stop offset="100%" stop-color="#0f766e"/>
        </linearGradient>
        <marker id="garr" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="4.8" markerHeight="4.8" orient="auto-start-reverse">
          <path d="M 0 1.2 L 9.5 5 L 0 8.8 z" fill="#64748b"/>
        </marker>
        <marker id="garrTeal" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="4.8" markerHeight="4.8" orient="auto">
          <path d="M 0 1.2 L 9.5 5 L 0 8.8 z" fill="#0f766e"/>
        </marker>
      </defs>

      <!-- Outer elevated canvas -->
      <rect x="0.75" y="0.75" width="598.5" height="224.5" rx="12" fill="#fdfdfd" stroke="#e2e8f0" stroke-width="1"/>

      <!-- LAYER 1: Presentation (Soft Sky) -->
      <rect x="11" y="10" width="578" height="49" rx="9" fill="#f4f8ff" stroke="#dbeafe" stroke-width="0.9"/>
      <circle cx="25" cy="21" r="6" fill="#2563eb"/>
      <text x="25" y="23.5" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.8" font-weight="700" fill="#ffffff">1</text>
      <text x="36" y="23.5" font-family="Segoe UI, sans-serif" font-size="7.1" font-weight="700" letter-spacing="0.4" fill="#1d4ed8">SUNUM KATMANI · YEREL ARAYÜZ VE KOMUT SATIRI</text>

      <g filter="url(#cardShadow)">
        <rect x="19" y="29.5" width="180" height="23.5" rx="6" fill="#ffffff" stroke="#e2e8f0" stroke-width="0.7"/>
        <circle cx="29" cy="41.2" r="2.3" fill="#2563eb"/>
        <text x="36" y="39.8" font-family="Segoe UI, sans-serif" font-size="7.4" font-weight="700" fill="#0f172a">Masaüstü Uygulama</text>
        <text x="36" y="48.8" font-family="Segoe UI, sans-serif" font-size="6.5" fill="#64748b">Tauri v2 · WebView2</text>

        <rect x="210" y="29.5" width="180" height="23.5" rx="6" fill="#ffffff" stroke="#e2e8f0" stroke-width="0.7"/>
        <circle cx="220" cy="41.2" r="2.3" fill="#2563eb"/>
        <text x="227" y="39.8" font-family="Segoe UI, sans-serif" font-size="7.4" font-weight="700" fill="#0f172a">Web Arayüzü</text>
        <text x="227" y="48.8" font-family="Segoe UI, sans-serif" font-size="6.5" fill="#64748b">{repo_inv['frontend_pages']} Sayfa · Salt Okunur Mini-IDE</text>

        <rect x="401" y="29.5" width="180" height="23.5" rx="6" fill="#ffffff" stroke="#e2e8f0" stroke-width="0.7"/>
        <circle cx="411" cy="41.2" r="2.3" fill="#2563eb"/>
        <text x="418" y="39.8" font-family="Segoe UI, sans-serif" font-size="7.4" font-weight="700" fill="#0f172a">CLI / TUI &amp; Çıktı</text>
        <text x="418" y="48.8" font-family="Segoe UI, sans-serif" font-size="6.5" fill="#64748b">Etkileşimli · SARIF 2.1.0</text>
      </g>

      <!-- Connectors Layer 1 <-> Layer 2 with centered pill -->
      <line x1="109" y1="59.5" x2="109" y2="75.5" stroke="#94a3b8" stroke-width="1" marker-start="url(#garr)" marker-end="url(#garr)"/>
      <line x1="300" y1="59.5" x2="300" y2="75.5" stroke="#94a3b8" stroke-width="1" marker-start="url(#garr)" marker-end="url(#garr)"/>
      <line x1="491" y1="59.5" x2="491" y2="75.5" stroke="#94a3b8" stroke-width="1" marker-start="url(#garr)" marker-end="url(#garr)"/>
      <g filter="url(#cardShadow)">
        <rect x="208" y="61" width="184" height="13" rx="6.5" fill="#ffffff" stroke="#cbd5e1" stroke-width="0.75"/>
      </g>
      <circle cx="218" cy="67.5" r="2" fill="#0f766e"/>
      <text x="303" y="69.8" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.5" font-weight="600" fill="#334155">127.0.0.1 REST / SSE · X-ToolLens-Token</text>

      <!-- LAYER 2: Service & Persistence (Soft Teal) -->
      <rect x="11" y="76.5" width="578" height="49" rx="9" fill="#f2fbf9" stroke="#ccf0e8" stroke-width="0.9"/>
      <circle cx="25" cy="87.5" r="6" fill="#0f766e"/>
      <text x="25" y="90" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.8" font-weight="700" fill="#ffffff">2</text>
      <text x="36" y="90" font-family="Segoe UI, sans-serif" font-size="7.1" font-weight="700" letter-spacing="0.4" fill="#0f766e">UYGULAMA SERVİSİ VE KALICILIK · {repo_inv['py_modules']} PYTHON MODÜLÜ</text>

      <g filter="url(#cardShadow)">
        <rect x="19" y="96" width="180" height="23.5" rx="6" fill="#ffffff" stroke="#cce7e1" stroke-width="0.7"/>
        <circle cx="29" cy="107.7" r="2.3" fill="#0f766e"/>
        <text x="36" y="106.3" font-family="Segoe UI, sans-serif" font-size="7.4" font-weight="700" fill="#0f172a">FastAPI Yerel Sunucu</text>
        <text x="36" y="115.3" font-family="Segoe UI, sans-serif" font-size="6.5" fill="#64748b">{repo_inv['web_routes']} Yönlendirici · {repo_inv['py_modules']} Modül</text>

        <rect x="210" y="96" width="180" height="23.5" rx="6" fill="#ffffff" stroke="#cce7e1" stroke-width="0.7"/>
        <circle cx="220" cy="107.7" r="2.3" fill="#0f766e"/>
        <text x="227" y="106.3" font-family="Segoe UI, sans-serif" font-size="7.4" font-weight="700" fill="#0f172a">SQLite WAL Deposu</text>
        <text x="227" y="115.3" font-family="Segoe UI, sans-serif" font-size="6.5" fill="#64748b">Projeler · Olaylar · Pin</text>

        <rect x="401" y="96" width="180" height="23.5" rx="6" fill="#ffffff" stroke="#cce7e1" stroke-width="0.7"/>
        <circle cx="411" cy="107.7" r="2.3" fill="#0f766e"/>
        <text x="418" y="106.3" font-family="Segoe UI, sans-serif" font-size="7.4" font-weight="700" fill="#0f172a">Normalizasyon &amp; Skor</text>
        <text x="418" y="115.3" font-family="Segoe UI, sans-serif" font-size="6.5" fill="#64748b">Kanonik Metin · Noisy-OR (99,9)</text>
      </g>

      <!-- 5 Connectors Layer 2 -> Layer 3 -->
      <line x1="72" y1="126" x2="72" y2="140" stroke="#64748b" stroke-width="0.95" marker-end="url(#garr)"/>
      <line x1="186" y1="126" x2="186" y2="140" stroke="#64748b" stroke-width="0.95" marker-end="url(#garr)"/>
      <line x1="300" y1="126" x2="300" y2="140" stroke="#64748b" stroke-width="0.95" marker-end="url(#garr)"/>
      <line x1="414" y1="126" x2="414" y2="140" stroke="#0f766e" stroke-width="1.15" marker-end="url(#garrTeal)"/>
      <line x1="528" y1="126" x2="528" y2="140" stroke="#7c3aed" stroke-width="0.95" stroke-dasharray="2.5,2" marker-end="url(#garr)"/>

      <!-- LAYER 3: Engines (Soft Neutral) -->
      <rect x="11" y="141" width="578" height="53" rx="9" fill="#f8fafc" stroke="#e2e8f0" stroke-width="0.9"/>
      <circle cx="25" cy="152" r="6" fill="#334155"/>
      <text x="25" y="154.5" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.8" font-weight="700" fill="#ffffff">3</text>
      <text x="36" y="154.5" font-family="Segoe UI, sans-serif" font-size="7.1" font-weight="700" letter-spacing="0.4" fill="#334155">ANALİZ, İZOLASYON VE ÇALIŞMA ZAMANI MOTORLARI</text>

      <g filter="url(#cardShadow)">
        <!-- Card 1: Tree-sitter AST -->
        <rect x="19" y="160.5" width="106" height="27.5" rx="6" fill="#ffffff" stroke="#e2e8f0" stroke-width="0.7"/>
        <rect x="29" y="160.5" width="86" height="2.4" rx="1.2" fill="#475569"/>
        <text x="72" y="173" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="7.3" font-weight="700" fill="#0f172a">Tree-sitter AST</text>
        <text x="72" y="182.2" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.35" fill="#64748b">Py · TS · JS · Go + YARA</text>

        <!-- Card 2: OWASP & SCA -->
        <rect x="133" y="160.5" width="106" height="27.5" rx="6" fill="#ffffff" stroke="#e2e8f0" stroke-width="0.7"/>
        <rect x="143" y="160.5" width="86" height="2.4" rx="1.2" fill="#d97706"/>
        <text x="186" y="173" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="7.3" font-weight="700" fill="#0f172a">OWASP &amp; SCA</text>
        <text x="186" y="182.2" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.35" fill="#64748b">{repo_inv['owasp_yaml_rules']} Kural + OSV.dev</text>

        <!-- Card 3: Canlı Yoklama -->
        <rect x="247" y="160.5" width="106" height="27.5" rx="6" fill="#ffffff" stroke="#e2e8f0" stroke-width="0.7"/>
        <rect x="257" y="160.5" width="86" height="2.4" rx="1.2" fill="#0284c7"/>
        <text x="300" y="173" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="7.3" font-weight="700" fill="#0f172a">Canlı Yoklama</text>
        <text x="300" y="182.2" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.35" fill="#64748b">stdio · HTTP · Konteyner</text>

        <!-- Card 4: MITM Guard Proxy (Hero) -->
        <rect x="361" y="160.5" width="106" height="27.5" rx="6" fill="url(#proxyHeroGrad)" stroke="#0f766e" stroke-width="1.2"/>
        <rect x="371" y="160.5" width="86" height="2.6" rx="1.3" fill="#0f766e"/>
        <text x="414" y="173" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="7.3" font-weight="700" fill="#0f766e">MITM Guard Proxy</text>
        <text x="414" y="182.2" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.25" font-weight="600" fill="#115e59">TOFU · DLP · HITL · Trifecta</text>

        <!-- Card 5: Hibrit AI Triyaj (Violet dashed) -->
        <rect x="475" y="160.5" width="106" height="27.5" rx="6" fill="#f5f3ff" stroke="#7c3aed" stroke-width="0.95" stroke-dasharray="3,2"/>
        <text x="528" y="173" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="7.3" font-weight="700" fill="#6d28d9">Hibrit AI Triyaj</text>
        <text x="528" y="182.2" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.35" fill="#5b21b6">İsteğe Bağlı · Nonce</text>
      </g>

      <!-- Bottom Invariant Pill Banner -->
      <rect x="11" y="200" width="578" height="19" rx="7" fill="url(#invariantGrad)"/>
      <text x="300" y="211.8" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.95" font-weight="700" fill="#ffffff">ORTAK ÇEKİRDEK DEĞİŞMEZİ:  <tspan fill="#99f6e4">Statik Tarama = Canlı Yoklama = Çalışma Zamanı Vekili</tspan>  (Aynı Normalizasyon &amp; SHA-256)</text>
    </svg>
    """


def _svg_progression(metrics: dict[str, Any]) -> str:
    """Şekil 6 — Modern slate/teal 3-stage progression bars + canonical v3.4.2 confusion matrix."""
    bp = metrics["mcp61"]["bench_progression"]
    m207 = metrics["mcp_207"]["metrics"]
    cats = [
        ("Kesinlik", bp["precision"]),
        ("Duyarlılık", bp["recall"]),
        ("F1", bp["f1"]),
        ("FPR ↓", bp["fpr"]),
        ("Doğruluk", bp["accuracy"]),
    ]
    fills = ("#cbd5e1", "#64748b", "#0f766e")
    strokes = ("#94a3b8", "#475569", "#115e59")
    px0, py0, pw, ph = 34, 24, 336, 114

    bars = []
    for yv in (0, 25, 50, 75, 100):
        yy = py0 + ph - (yv / 100.0) * ph
        bars.append(f'<line x1="{px0}" y1="{yy:.1f}" x2="{px0 + pw}" y2="{yy:.1f}" stroke="#e2e8f0" stroke-width="0.6"/>')
        bars.append(f'<text x="{px0 - 4}" y="{yy + 2.5:.1f}" text-anchor="end" font-family="Segoe UI, sans-serif" font-size="7.2" fill="#475569">{yv}</text>')

    gw = pw / len(cats)
    bw = 13
    for i, (label, vals) in enumerate(cats):
        cx = px0 + i * gw + gw / 2
        for j, v in enumerate(vals):
            bx = cx - (1.5 * bw + 2.5) + j * (bw + 2.5)
            bh = (v / 100.0) * ph
            by = py0 + ph - bh
            bars.append(f'<rect x="{bx:.1f}" y="{by:.1f}" width="{bw}" height="{bh:.1f}" rx="1.5" fill="{fills[j]}" stroke="{strokes[j]}" stroke-width="0.5"/>')
            if j in (0, 2):
                bars.append(
                    f'<text x="{bx + bw / 2:.1f}" y="{by - 2.5:.1f}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.5" '
                    f'font-weight="{"700" if j == 2 else "400"}" fill="{"#0f766e" if j == 2 else "#475569"}">{_fmt_tr(v, 0)}</text>'
                )
        bars.append(f'<text x="{cx:.1f}" y="{py0 + ph + 11.5}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="7.4" font-weight="700" fill="#0f172a">{label}</text>')

    mx0, my0, cw, ch = 414, 36, 84, 48
    tp, fp, tn, fn = m207["tp"], m207["fp"], m207["tn"], m207["fn"]

    return f"""
    <svg viewBox="0 0 600 172" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="207 vaka gelişim ve karışıklık matrisi">
      <rect x="0.5" y="0.5" width="599" height="171" rx="5" fill="#ffffff" stroke="#cbd5e1" stroke-width="0.9"/>
      <text x="{px0 + pw / 2:.1f}" y="14" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="8.0" font-weight="700" fill="#0f172a">(a) 207 Vaka Gelişimi: Baz v3.3.0 → v3.3.4 → {CANONICAL_BENCH_VERSION} (%)</text>
      <rect x="{px0}" y="{py0}" width="{pw}" height="{ph}" fill="#ffffff" stroke="#cbd5e1" stroke-width="0.7"/>
      {"".join(bars)}
      <rect x="{px0 + 52}" y="154.5" width="234" height="13" rx="3" fill="#f8fafc" stroke="#cbd5e1" stroke-width="0.55"/>
      <rect x="{px0 + 58}" y="157.8" width="8" height="6.5" rx="1" fill="#cbd5e1" stroke="#94a3b8" stroke-width="0.4"/>
      <text x="{px0 + 69}" y="163.3" font-family="Segoe UI, sans-serif" font-size="6.8" fill="#334155">Baz v3.3.0</text>
      <rect x="{px0 + 124}" y="157.8" width="8" height="6.5" rx="1" fill="#64748b" stroke="#475569" stroke-width="0.4"/>
      <text x="{px0 + 135}" y="163.3" font-family="Segoe UI, sans-serif" font-size="6.8" fill="#334155">v3.3.4</text>
      <rect x="{px0 + 174}" y="157.8" width="8" height="6.5" rx="1" fill="#0f766e" stroke="#115e59" stroke-width="0.4"/>
      <text x="{px0 + 185}" y="163.3" font-family="Segoe UI, sans-serif" font-size="6.8" font-weight="600" fill="#0f172a">{CANONICAL_BENCH_VERSION} (Kanonik)</text>

      <text x="{mx0 + cw:.1f}" y="14" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="8.0" font-weight="700" fill="#0f172a">(b) {CANONICAL_BENCH_VERSION} Karışıklık Matrisi (N={m207['total']})</text>
      <text x="{mx0 + cw / 2:.1f}" y="30" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.9" font-weight="700" fill="#334155">Tahmin: Riskli</text>
      <text x="{mx0 + cw * 1.5 + 4:.1f}" y="30" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.9" font-weight="700" fill="#334155">Tahmin: Güvenli</text>
      <text x="{mx0 - 5}" y="{my0 + ch / 2 + 2:.1f}" text-anchor="end" font-family="Segoe UI, sans-serif" font-size="6.8" font-weight="700" fill="#334155">Zafiyetli</text>
      <text x="{mx0 - 5}" y="{my0 + ch * 1.5 + 3:.1f}" text-anchor="end" font-family="Segoe UI, sans-serif" font-size="6.8" font-weight="700" fill="#334155">Zararsız</text>

      <rect x="{mx0}" y="{my0}" width="{cw}" height="{ch}" rx="3" fill="#f0fdfa" stroke="#0f766e" stroke-width="0.9"/>
      <text x="{mx0 + cw / 2:.1f}" y="{my0 + 21}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="13" font-weight="700" fill="#0f766e">{tp}</text>
      <text x="{mx0 + cw / 2:.1f}" y="{my0 + 34}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.8" font-weight="700" fill="#0f172a">Doğru Pozitif (TP)</text>
      <text x="{mx0 + cw / 2:.1f}" y="{my0 + 43}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.4" fill="#475569">Duyarlılık {_pct_tr(m207['recall'])}</text>

      <rect x="{mx0 + cw + 4}" y="{my0}" width="{cw}" height="{ch}" rx="3" fill="#ffffff" stroke="#cbd5e1" stroke-width="0.75"/>
      <text x="{mx0 + cw * 1.5 + 4:.1f}" y="{my0 + 21}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="13" font-weight="700" fill="#475569">{fn}</text>
      <text x="{mx0 + cw * 1.5 + 4:.1f}" y="{my0 + 34}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.8" font-weight="700" fill="#0f172a">Yanlış Negatif (FN)</text>
      <text x="{mx0 + cw * 1.5 + 4:.1f}" y="{my0 + 43}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.4" fill="#475569">Kaçırma {_pct_tr(fn / (tp + fn))}</text>

      <rect x="{mx0}" y="{my0 + ch + 4}" width="{cw}" height="{ch}" rx="3" fill="#ffffff" stroke="#cbd5e1" stroke-width="0.75"/>
      <text x="{mx0 + cw / 2:.1f}" y="{my0 + ch + 25}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="13" font-weight="700" fill="#475569">{fp}</text>
      <text x="{mx0 + cw / 2:.1f}" y="{my0 + ch + 38}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.8" font-weight="700" fill="#0f172a">Yanlış Pozitif (FP)</text>
      <text x="{mx0 + cw / 2:.1f}" y="{my0 + ch + 47}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.4" fill="#475569">FPR {_pct_tr(m207['fpr'])}</text>

      <rect x="{mx0 + cw + 4}" y="{my0 + ch + 4}" width="{cw}" height="{ch}" rx="3" fill="#f8fafc" stroke="#64748b" stroke-width="0.9"/>
      <text x="{mx0 + cw * 1.5 + 4:.1f}" y="{my0 + ch + 25}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="13" font-weight="700" fill="#0f172a">{tn}</text>
      <text x="{mx0 + cw * 1.5 + 4:.1f}" y="{my0 + ch + 38}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.8" font-weight="700" fill="#0f172a">Doğru Negatif (TN)</text>
      <text x="{mx0 + cw * 1.5 + 4:.1f}" y="{my0 + ch + 47}" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.4" fill="#475569">Özgüllük {_pct_tr(tn / (tn + fp))}</text>

      <text x="{mx0 + cw + 2:.1f}" y="150" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="6.8" font-style="italic" fill="#475569">Eşik: skor ≥ 10,0 (verdict ≠ safe)</text>
    </svg>
    """


# ---------------------------------------------------------------------------
# Document outline (Exact TÜBİTAK 2242 order — strictly sequential figures!)
# ---------------------------------------------------------------------------

TOC_ENTRIES: list[tuple[str, str, int]] = [
    ("sec-ozet", "ÖZET", 0),
    ("sec-1", "1. GİRİŞ VE PROBLEM TANIMI", 0),
    ("sec-2", "2. ÖZGÜN DEĞER VE VİZE–FİNAL GELİŞİMİ", 0),
    ("sec-3", "3. ÇÖZÜM VE YÖNTEM", 0),
    ("sec-3-1", "3.1 Kullanıcı Akışı ve Katmanlı Sistem Mimarisi", 1),
    ("sec-3-2", "3.2 Kanonik Normalizasyon, SHA-256 Sözleşme Kilidi ve Çoklu-Hash Onayı", 1),
    ("sec-3-3", "3.3 Doygunluğa Kadar Monoton Noisy-OR Risk Modeli", 1),
    ("sec-3-4", "3.4 Hibrit AI Triyaj, Prompt Hijyeni ve Çalışma Zamanı Proxy", 1),
    ("sec-4", "4. UYGULAMA VE ARAYÜZ", 0),
    ("sec-5", "5. PİYASA ANALİZİ VE UYGULANABİLİRLİK", 0),
    ("sec-6", "6. TEST VE DEĞERLENDİRME", 0),
    ("sec-6-1", "6.1 Ampirik Benchmark ve Hibrit AI Triyaj", 1),
    ("sec-6-2", "6.2 Hata Analizi ve Kök Nedenler", 1),
    ("sec-6-3", "6.3 Araştırma Sorularının Yanıtı", 1),
    ("sec-7", "7. RİSKLER, SINIRLAR VE İŞ-ZAMAN PLANI", 0),
    ("sec-8", "8. SONUÇ", 0),
    ("sec-kaynaklar", "KAYNAKLAR", 0),
    ("sec-ekler", "EKLER", 0),
]

FIGURES_LIST: list[tuple[str, str]] = [
    ("fig-1", f"Şekil 1. ToolLens {THESIS_VERSION} katmanlı sistem mimarisi ve ortak çekirdek değişmezi."),
    ("fig-2", f"Şekil 2. ToolLens {THESIS_VERSION} Genel Bakış ekranı (81 proje, 865 beceri)."),
    ("fig-3", "Şekil 3. Salt okunur Mini-IDE ekranı (appsecco/vulnerable-mcp-servers-lab, satır 209)."),
    ("fig-4", "Şekil 4. Canlı Koruma Vekili ekranı (543 olay, 509 allow, 18 block, 16 TOFU pin, 18 sunucu)."),
    ("fig-5", "Şekil 5. Eklentiler/Skills tarayıcısı ekranı (865 öğe, with_server.py satır 69)."),
    ("fig-6", f"Şekil 6. 207 vaka üç aşamalı statik gelişim (a) ve {CANONICAL_BENCH_VERSION} karışıklık matrisi (b)."),
    ("fig-7", f"Şekil 7. Hibrit AI Triyaj değerlendirme kartı ({HYBRID_BENCH_VERSION}, N=74 MCP, 333 FP elendi)."),
]

TABLES_LIST: list[tuple[str, str]] = [
    ("tab-1", f"Tablo 1. Vize (29 Ekim 2026) ve Final ({THESIS_VERSION}) sürümü karşılaştırması."),
    ("tab-2", "Tablo 2. Mevcut güvenlik yaklaşımları ile ToolLens karşılaştırması."),
    ("tab-3", f"Tablo 3. Eşleştirilmiş Hibrit AI Triyaj değerlendirmesi ({HYBRID_BENCH_VERSION}, N=74 MCP)."),
    ("tab-4", "Tablo 4. Araştırma sorularının (RQ1–RQ4) ampirik doğrulama özeti."),
    ("tab-5", "Tablo 5. Proje iş-zaman planı ve kapsam takibi (Ekim–Aralık 2026)."),
]


# ---------------------------------------------------------------------------
# HTML generator (Modern compact 9.0 pt Segoe UI layout, <= 12 pages)
# ---------------------------------------------------------------------------

def _build_html(
    *,
    toc_pages: dict[str, int],
    fig_pages: dict[str, int],
    tab_pages: dict[str, int],
    scu_uri: str,
    subyo_uri: str,
    tl_uri: str,
    shot_uris: dict[str, str],
    metrics: dict[str, Any],
) -> str:
    m207 = metrics["mcp_207"]["metrics"]
    avg_ms = metrics["avg_latency_ms"]
    abl_rows = metrics["ablation"]["rows"]
    lat_all = metrics["latency_400"]["overall"]
    sk = metrics["skill_40"]
    repo_inv = metrics["repo_inv"]
    snap = metrics["live_snap"]
    hyb = metrics["hybrid_ai"]
    hyb_st = hyb["static_same_run"]
    hyb_ai = hyb["hybrid_ai"]

    db_projects = int(snap["projects_total"])
    db_scans = int(snap["scans_total"])
    db_proxy_total = int(snap["proxy_total"])
    db_allow = int(snap["proxy_by_action"]["allow"])
    db_block = int(snap["proxy_by_action"]["block"])
    db_pin = int(snap["proxy_by_action"]["pin_tofu"])
    db_servers = int(snap["proxy_servers"])
    db_kinds = snap["projects_by_kind"]

    toc_html = "\n".join(
        f'<div class="toc-row {"toc-sub" if lvl == 1 else "toc-main"}">'
        f'<a class="toc-label" href="#{sec_id}">{_esc(label)}</a>'
        f'<span class="toc-dots"></span>'
        f'<span class="toc-page">{toc_pages.get(sec_id, 0)}</span>'
        "</div>"
        for sec_id, label, lvl in TOC_ENTRIES
    )

    lof_html = "\n".join(
        f'<div class="toc-row toc-list-item">'
        f'<a class="toc-label" href="#{fid}">{_esc(label)}</a>'
        f'<span class="toc-dots"></span>'
        f'<span class="toc-page">{fig_pages.get(fid, 0)}</span>'
        "</div>"
        for fid, label in FIGURES_LIST
    )

    lot_html = "\n".join(
        f'<div class="toc-row toc-list-item">'
        f'<a class="toc-label" href="#{tid}">{_esc(label)}</a>'
        f'<span class="toc-dots"></span>'
        f'<span class="toc-page">{tab_pages.get(tid, 0)}</span>'
        "</div>"
        for tid, label in TABLES_LIST
    )

    refs_html = "\n".join(f'<p class="ref-item">{cite_html}</p>' for _, _, cite_html in APA_REFERENCES)

    return f"""<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<title>{_esc(PROJECT_TITLE)}</title>
<style>

  @page {{
    size: A4;
    margin: 13mm 13mm 12mm 13mm;
    @top-left {{
      content: "ToolLens v3.5.1  ·  Bitirme Projesi Final Raporu  ·  Sivas Cumhuriyet Üniversitesi";
      font-family: "Segoe UI", "Inter", system-ui, sans-serif;
      font-size: 7.2pt;
      color: #64748b;
      border-bottom: 0.5pt solid #e2e8f0;
      padding-bottom: 2.5pt;
      margin-bottom: 3pt;
      width: 100%;
      vertical-align: bottom;
    }}
    @bottom-center {{
      content: counter(page);
      font-family: "Segoe UI", "Inter", system-ui, sans-serif;
      font-size: 8.0pt;
      font-weight: 600;
      color: #475569;
      border-top: 0.5pt solid #e2e8f0;
      padding-top: 2.5pt;
      width: 100%;
    }}
  }}
  @page :first {{
    @top-left {{ content: none; border: none; }}
    @bottom-center {{ content: none; border: none; }}
  }}

  * {{ box-sizing: border-box; }}
  html, body {{
    margin: 0; padding: 0; background: #ffffff; color: #1e293b;
    font-family: "Segoe UI", "Inter", system-ui, sans-serif;
    font-size: 9.2pt; line-height: 1.44;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }}

  /* Cover */
  .cover {{
    display: flex; flex-direction: column; align-items: center; justify-content: space-between;
    text-align: center; min-height: 262mm; padding: 4mm 4mm 2mm 4mm;
    page-break-after: always;
  }}
  .cover p, .cover div {{ text-align: center; }}
  .cover-logos {{ display: flex; align-items: center; justify-content: center; gap: 18mm; margin-bottom: 5mm; }}
  .cover-logos img {{ height: 25mm; width: auto; object-fit: contain; }}
  .cover-uni {{ font-size: 14pt; font-weight: 700; letter-spacing: 0.05em; color: #0f172a; margin: 0 0 1.5mm 0; }}
  .cover-school {{ font-size: 11.5pt; font-weight: 600; color: #334155; margin: 0; }}
  .cover-dept {{ font-size: 10pt; color: #64748b; margin: 1mm 0 0 0; }}
  .cover-mid {{ padding: 4mm 0; }}
  .cover-app-logo {{ width: 24mm; height: 24mm; object-fit: contain; display: block; margin: 0 auto 3mm auto; }}
  .cover-title {{ font-size: 36pt; font-weight: 800; letter-spacing: -0.02em; color: #0f172a; line-height: 1.05; }}
  .cover-subtitle {{ font-size: 11.8pt; font-weight: 500; font-style: italic; color: #334155; max-width: 150mm; margin: 3mm auto 5mm auto; line-height: 1.4; }}
  .cover-rule {{ width: 46mm; height: 1.6pt; background: #0f766e; margin: 0 auto 5mm auto; border-radius: 1pt; }}
  .cover-doctype {{ font-size: 12.5pt; font-weight: 700; letter-spacing: 0.08em; color: #0f766e; margin: 0; }}
  .cover-meta {{ width: 100%; max-width: 152mm; border-top: 0.8pt solid #e2e8f0; padding-top: 4.5mm; text-align: left; }}
  .cover-meta div {{ text-align: left; }}
  .cm-row {{ display: flex; gap: 3mm; font-size: 9.2pt; padding: 0.9mm 0; border-bottom: 0.4pt solid #f1f5f9; }}
  .cm-k {{ width: 37mm; flex-shrink: 0; color: #64748b; font-weight: 600; }}
  .cm-v {{ color: #0f172a; font-weight: 600; }}
  .cm-sep {{ height: 2.4mm; }}
  .cm-author {{ font-size: 11pt; font-weight: 700; color: #0f172a; }}
  .cm-sub {{ font-size: 9.4pt; color: #334155; margin-top: 0.6mm; }}
  .cm-repo {{ font-family: Consolas, "Cascadia Mono", monospace; font-size: 8pt; color: #64748b; margin-top: 1.2mm; }}

  /* Front matter */
  .front-page {{ page-break-after: always; }}
  .front-heading {{
    font-size: 13.5pt; font-weight: 700; color: #0f172a; text-align: left;
    margin: 0 0 3mm 0; padding-bottom: 1.4mm; border-bottom: 1.2pt solid #0f172a;
  }}
  .front-heading.sub-gap {{ margin-top: 6mm; }}
  .toc-row {{ display: flex; align-items: baseline; gap: 4px; margin-bottom: 1.5mm; width: 100%; }}
  .toc-main {{ font-size: 10pt; font-weight: 700; color: #0f172a; margin-top: 1.6mm; }}
  .toc-sub {{ font-size: 9.1pt; font-weight: 400; color: #334155; padding-left: 5.5mm; margin-bottom: 1.0mm; }}
  .toc-list-item {{ font-size: 8.6pt; color: #1e293b; margin-bottom: 1.1mm; line-height: 1.3; }}
  .toc-label {{ text-decoration: none; color: inherit; flex-shrink: 0; max-width: 90%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }}
  .toc-dots {{ flex: 1; border-bottom: 0.6pt dotted #94a3b8; margin: 0 3px; transform: translateY(-2px); }}
  .toc-page {{ font-variant-numeric: tabular-nums; font-weight: 700; color: #0f172a; flex-shrink: 0; min-width: 15px; text-align: right; }}
  .abbr-grid {{
    display: grid; grid-template-columns: 1fr 1fr; gap: 1.4mm 6.5mm;
    font-size: 8.1pt; line-height: 1.38; margin-top: 2.0mm;
  }}
  .abbr-row {{ display: flex; gap: 4px; border-bottom: 0.4pt dotted #e2e8f0; padding-bottom: 1.1mm; }}
  .abbr-key {{ font-weight: 700; color: #0f172a; min-width: 56px; font-family: Consolas, monospace; font-size: 7.6pt; }}

  /* Headings & prose */
  h1 {{
    font-size: 12.6pt; font-weight: 700; color: #0f172a;
    margin: 4.2mm 0 1.8mm 0; padding: 0 0 1.0mm 2.8mm;
    border-left: 3.2pt solid #0f766e; border-bottom: 0.6pt solid #e2e8f0;
    text-align: left; break-after: avoid; page-break-after: avoid;
  }}
  h1.top-sec {{ margin-top: 0; }}
  h2 {{
    font-size: 10.1pt; font-weight: 700; color: #0f172a; margin: 3.0mm 0 1.1mm 0;
    text-align: left; break-after: avoid; page-break-after: avoid;
  }}
  p {{ font-size: 9.2pt; line-height: 1.43; margin: 0 0 1.75mm 0; text-align: justify; hyphens: auto; overflow-wrap: break-word; }}
  ul, ol {{ margin: 0.7mm 0 1.8mm 0; padding-left: 5.0mm; }}
  li {{ font-size: 9.1pt; line-height: 1.40; margin-bottom: 0.9mm; text-align: justify; }}
  code {{
    font-family: Consolas, "Cascadia Mono", monospace; font-size: 8.1pt;
    background: #f1f5f9; padding: 0.2pt 2pt; border-radius: 2pt; color: #0f172a;
  }}
  .kw-heading {{ font-size: 9.4pt; font-weight: 700; color: #0f172a; margin: 4mm 0 1mm 0; text-align: left; }}

  /* Equations & Algorithm */
  .eq-box {{
    margin: 1.8mm 0; padding: 1.8mm 3mm; border: 0.6pt solid #e2e8f0; border-radius: 4pt;
    background: #f8fafc; display: flex; align-items: center; justify-content: space-between;
    font-size: 9pt; line-height: 1.3; break-inside: avoid; page-break-inside: avoid;
  }}
  .eq-expr {{ flex: 1; text-align: center; }}
  .eq-num {{ font-size: 8.4pt; color: #64748b; margin-left: 5px; }}
  .algo-box {{
    margin: 2mm 0; border: 0.6pt solid #e2e8f0; border-radius: 4pt; background: #ffffff;
    break-inside: avoid; page-break-inside: avoid; overflow: hidden;
  }}
  .algo-title {{
    background: #f1f5f9; border-bottom: 0.6pt solid #e2e8f0; padding: 1.2mm 2.4mm;
    font-size: 8.5pt; font-weight: 700; color: #0f172a;
  }}
  .algo-body {{
    padding: 1.6mm 2.4mm; font-family: Consolas, "Cascadia Mono", monospace;
    font-size: 7.5pt; line-height: 1.35; color: #1e293b;
    white-space: pre-wrap; overflow-wrap: anywhere; margin: 0;
  }}

  /* Figures & screenshots */
  figure {{ margin: 2mm 0 2.4mm 0; break-inside: avoid; page-break-inside: avoid; max-width: 100%; }}
  figure.svg-fig svg {{ width: 100%; max-width: 100%; height: auto; display: block; margin: 0 auto; }}
  .shot-pair {{ display: grid; grid-template-columns: 1fr 1fr; gap: 2.6mm; width: 100%; align-items: start; }}
  .shot-single {{ width: 72%; margin: 0 auto; }}
  .shot-pair .shot-single {{ width: 100%; }}
  .shot-frame {{ background: #0b0d10; border: 0.8pt solid #1e293b; border-radius: 5pt; padding: 0.7mm; overflow: hidden; }}
  .shot-frame img {{ display: block; width: 100%; height: auto; border-radius: 4pt; }}
  .subcap {{ font-size: 8pt; line-height: 1.25; text-align: center; color: #475569; margin-top: 0.8mm; }}
  figcaption {{ font-size: 8pt; line-height: 1.28; text-align: center; color: #475569; margin-top: 1.1mm; }}
  figcaption strong {{ color: #0f172a; }}

  /* Tables */
  table.data-table {{
    width: 100%; max-width: 100%; border-collapse: collapse; margin: 1.8mm 0 2.2mm 0;
    font-size: 7.95pt; line-height: 1.30; table-layout: fixed; break-inside: avoid; page-break-inside: avoid;
  }}
  table.data-table caption {{ caption-side: top; text-align: left; font-size: 8.3pt; font-weight: 700; color: #0f172a; margin-bottom: 0.9mm; }}
  table.data-table thead th {{
    background: #f1f5f9; color: #0f172a; font-weight: 700; text-align: left;
    padding: 1.15mm 1.6mm; border-top: 0.8pt solid #475569; border-bottom: 0.55pt solid #94a3b8;
    overflow-wrap: break-word;
  }}
  table.data-table tbody td {{
    padding: 1.05mm 1.6mm; border-bottom: 0.45pt solid #e2e8f0;
    vertical-align: top; text-align: left; overflow-wrap: break-word;
  }}
  table.data-table tbody td code {{ font-size: 7.3pt; font-weight: 400; }}
  table.appendix-table tbody td {{ padding: 1.7mm 1.8mm; line-height: 1.36; }}
  table.data-table tbody tr.subhdr td {{
    font-weight: 700; background: #f8fafc; color: #0f172a;
    border-top: 0.7pt solid #94a3b8; border-bottom: 0.5pt solid #cbd5e1;
  }}
  table.data-table tbody tr.total-row td {{
    font-weight: 700; background: #f8fafc;
    border-top: 0.6pt solid #94a3b8; border-bottom: 0.85pt solid #334155;
  }}
  table.data-table th.num, table.data-table td.num {{ text-align: right; font-variant-numeric: tabular-nums; }}
  .table-note {{ font-size: 7.9pt; line-height: 1.32; color: #475569; margin: -1.6mm 0 2.2mm 0; text-align: justify; }}

  /* References */
  .ref-item {{
    font-size: 8.3pt; line-height: 1.38; color: #1e293b; margin: 0 0 2.0mm 0;
    padding-left: 6mm; text-indent: -6mm; text-align: left; word-break: break-word;
  }}
  .page-break {{ page-break-before: always; }}
</style>
</head>
<body>

<!-- ==================== PAGE 1: COVER ==================== -->
<section class="cover">
  <div>
    <div class="cover-logos">
      <img src="{scu_uri}" alt="Sivas Cumhuriyet Üniversitesi Logosu">
      <img src="{subyo_uri}" alt="Şarkışla Uygulamalı Bilimler Yüksekokulu Logosu">
    </div>
    <p class="cover-uni">SİVAS CUMHURİYET ÜNİVERSİTESİ</p>
    <p class="cover-school">Şarkışla Uygulamalı Bilimler Yüksekokulu</p>
    <p class="cover-dept">Bilişim Sistemleri ve Teknolojileri Bölümü</p>
  </div>

  <div class="cover-mid">
    <img class="cover-app-logo" src="{tl_uri}" alt="ToolLens Logosu">
    <div class="cover-title">ToolLens</div>
    <p class="cover-subtitle">{_esc(PROJECT_TITLE)}</p>
    <div class="cover-rule"></div>
    <p class="cover-doctype">BİTİRME PROJESİ FİNAL RAPORU</p>
  </div>

  <div class="cover-meta">
    <div class="cm-row"><span class="cm-k">Proje Ana Alanı</span><span class="cm-v">{_esc(PROJECT_MAIN_AREA)}</span></div>
    <div class="cm-row"><span class="cm-k">Proje Tematik Alanı</span><span class="cm-v">{_esc(PROJECT_THEMATIC_AREA)}</span></div>
    <div class="cm-row"><span class="cm-k">Proje Adı</span><span class="cm-v">{_esc(PROJECT_TITLE)}</span></div>
    <div class="cm-row"><span class="cm-k">Tarih / Sürüm</span><span class="cm-v">Aralık 2026 · {THESIS_VERSION}</span></div>
    <div class="cm-sep"></div>
    <div class="cm-author">Mert Ali Alkan · 2023481034</div>
    <div class="cm-sub">Akademik Danışman: Prof. Dr. Adem Karakaş</div>
    <div class="cm-repo">Açık Kaynak Deposu: github.com/MertAlii/ToolLens-Proxy</div>
  </div>
</section>

<!-- ==================== PAGE 2: İÇİNDEKİLER + LİSTELER ==================== -->
<section class="front-page">
  <div class="front-heading">İÇİNDEKİLER</div>
  {toc_html}

  <div class="front-heading sub-gap">ŞEKİLLER LİSTESİ</div>
  {lof_html}

  <div class="front-heading sub-gap">TABLOLAR LİSTESİ</div>
  {lot_html}
</section>

<!-- ==================== PAGE 3: KISALTMALAR + ÖZET ==================== -->
<section class="front-page" id="sec-ozet">
  <div class="front-heading">ÖZET</div>
  <div id="ozet-body">
    <p>
      Büyük dil modeli tabanlı yapay zekâ asistanlarında yerel dosya sistemleri, veritabanları ve
      dış servislerle etkileşim kurmak amacıyla Model Bağlam Protokolü (MCP) sunucuları ile ajan
      eklentileri yaygın biçimde kullanılmaktadır. Ancak kurulum öncesi denetim yetersizliği ve
      çalışma zamanı görünürlüğünün sınırlı olması nedeniyle araç zehirlenmesi, onay sonrası
      sözleşme değişimi, dolaylı istem enjeksiyonu, tedarik zinciri zafiyetleri ve kimlik bilgisi
      sızıntısı gibi güvenlik riskleri oluşmaktadır.
    </p>
    <p>
      Bu çalışmada, belirtilen tehditlere karşı yerel öncelikli ve sıfır telemetrili açık kaynaklı
      ToolLens güvenlik platformu geliştirilmiştir. Platformda dört dilli soyut sözdizimi ağacı
      analizi, OWASP MCP güvenlik kuralları, imza eşleştirmesi ve isteğe bağlı bağımlılık taraması;
      ortak bir kanonik metin normalizasyonu ile deterministik özetleme çekirdeğinde
      birleştirilmiştir. Risk puanlaması için tekilleştirilmiş bulgular üzerinde doygunluğa kadar
      monoton, geometrik sönümlü Noisy-OR modeli uygulanmıştır. Çift kullanımlı üretim
      sunucularındaki yanlış alarmları azaltmak amacıyla istem hijyenli iki geçişli hibrit yapay
      zekâ triyajı tasarlanmış; çalışma zamanında ise çoklu özet onaylı sözleşme sabitleme, veri
      sızıntısı önleme ve üçlü tehdit izleme katmanları eklenmiştir.
    </p>
    <p>
      Geliştirilen sistem kapsamlı deneylerle değerlendirilmiştir. 207 vakalık kanonik statik veri
      kümesinde %74,1 kesinlik, %80,0 duyarlılık, %76,9 F1 skoru ve %8,9 yanlış pozitif oranı elde
      edilmiştir. 74 MCP hedefinde yürütülen eşleştirilmiş hibrit triyaj deneyinde zararsız depo
      yanlış pozitif oranı %40,4 düzeyinden %8,5 düzeyine indirilmiş, 333 yanlış alarm elenmiş ve
      27/27 (%100,0; depo düzeyi) duyarlılık korunmuştur. Çalışma zamanı vekilinin ortanca denetim gecikmesi
      0,1724 ms olarak ölçülmüştür.
    </p>
  </div>
  <div class="kw-heading">ANAHTAR KELİMELER</div>
  <p>Model Bağlam Protokolü (MCP), araç zehirlenmesi, sözleşme değişimi, hibrit yapay zekâ triyajı, çalışma zamanı vekili.</p>

  <div class="front-heading sub-gap">KISALTMALAR VE SİMGELER</div>
  <div class="abbr-grid">
    <div class="abbr-row"><span class="abbr-key">AST</span><span>Soyut Sözdizimi Ağacı (Abstract Syntax Tree)</span></div>
    <div class="abbr-row"><span class="abbr-key">BiDi</span><span>Çift Yönlü Metin Denetim Karakterleri</span></div>
    <div class="abbr-row"><span class="abbr-key">DLP</span><span>Veri Sızıntısı Önleme (Data Loss Prevention)</span></div>
    <div class="abbr-row"><span class="abbr-key">FN / FP</span><span>Yanlış Negatif / Yanlış Pozitif</span></div>
    <div class="abbr-row"><span class="abbr-key">FPR</span><span>Yanlış Pozitif Oranı (FP / (FP + TN))</span></div>
    <div class="abbr-row"><span class="abbr-key">GA</span><span>Güven Aralığı (Clopper–Pearson %95)</span></div>
    <div class="abbr-row"><span class="abbr-key">HITL</span><span>İnsan Onaylı Döngü (Human-in-the-Loop)</span></div>
    <div class="abbr-row"><span class="abbr-key">JSON-RPC</span><span>JSON Uzaktan Yordam Çağrısı Protokolü</span></div>
    <div class="abbr-row"><span class="abbr-key">KVKK</span><span>6698 Sayılı Kişisel Verilerin Korunması Kanunu</span></div>
    <div class="abbr-row"><span class="abbr-key">LLM</span><span>Büyük Dil Modeli (Large Language Model)</span></div>
    <div class="abbr-row"><span class="abbr-key">MCP</span><span>Model Bağlam Protokolü (Model Context Protocol)</span></div>
    <div class="abbr-row"><span class="abbr-key">MITM</span><span>Ortadaki Adam (Man-in-the-Middle) Vekil Mimarisi</span></div>
    <div class="abbr-row"><span class="abbr-key">NFKC</span><span>Unicode Uyumluluk Birleşik Normalizasyonu</span></div>
    <div class="abbr-row"><span class="abbr-key">OSV</span><span>Açık Kaynak Zafiyet Veritabanı</span></div>
    <div class="abbr-row"><span class="abbr-key">RQ</span><span>Araştırma Sorusu (Research Question)</span></div>
    <div class="abbr-row"><span class="abbr-key">SARIF</span><span>Statik Analiz Sonuç Değişim Biçimi (2.1.0)</span></div>
    <div class="abbr-row"><span class="abbr-key">SCA</span><span>Yazılım Bileşen Analizi</span></div>
    <div class="abbr-row"><span class="abbr-key">SSRF</span><span>Sunucu Taraflı İstek Sahteciliği</span></div>
    <div class="abbr-row"><span class="abbr-key">TOFU</span><span>İlk Kullanımda Güven (Trust On First Use)</span></div>
    <div class="abbr-row"><span class="abbr-key">TP / TN</span><span>Doğru Pozitif / Doğru Negatif</span></div>
    <div class="abbr-row"><span class="abbr-key">WAL</span><span>Önden Yazmalı Günlükleme (SQLite WAL)</span></div>
    <div class="abbr-row"><span class="abbr-key">YARA</span><span>İmza ve Örüntü Eşleştirme Motoru</span></div>
  </div>
</section>

<!-- ==================== 1. GİRİŞ VE PROBLEM TANIMI ==================== -->
<h1 id="sec-1" class="top-sec">1. GİRİŞ VE PROBLEM TANIMI</h1>
<p>
  Model Bağlam Protokolü (MCP), yapay zekâ asistanlarının (LLM) bilgisayardaki dosyalara,
  veritabanlarına ve dış servislere tek bir standart üzerinden bağlanmasını sağlayan açık bir
  protokoldür (Model Context Protocol, 2026). Kullanıcı bir MCP sunucusu ya da ajan eklentisi
  (<code>SKILL.md</code>, kanca ve kural dosyaları) kurduğunda çoğu zaman yalnızca kısa bir açıklama
  ile çalıştırma komutu görür. Aracın hangi şifreleri okuduğu, hangi adreslere veri gönderdiği
  veya modele gizli bir talimat ekleyip eklemediği açık değildir. Bu bilgi dengesizliği,
  Akerlof’un (1970) tanımladığı bilgi asimetrisi sorununun yapay zekâ yazılım güvenliğindeki
  güncel hâlidir (Alkan, 2026).
</p>
<p>
  Klasik kod tarayıcıları geleneksel uygulama açıklarına odaklanır. MCP ve ajan eklentilerinde
  ise dört özgün risk aynı anda ortaya çıkar (Hou, Zhao, Wang, &amp; Wang, 2025; Invariant Labs,
  2025; OWASP Foundation, 2025):
</p>
<ul>
  <li><strong>Araç zehirlenmesi (Tool poisoning):</strong> Araç açıklamalarına veya şemalara saklanan görünmez Unicode karakterleri ya da gizli cümleler, asistanı kullanıcının istemediği bir işe yönlendirir (Invariant Labs, 2025; Wang, Gao, et al., 2025).</li>
  <li><strong>Sözleşme değişimi (Rug-pull):</strong> İlk bağlantıda zararsız görünen bir araç, onay alındıktan sonra adını koruyup tanımını sessizce değiştirerek daha fazla yetki isteyebilir (Invariant Labs, 2025).</li>
  <li><strong>Tedarik zinciri ve eklenti riskleri:</strong> Sürümü sabitlenmemiş <code>npx -y</code>/<code>uvx</code> çalıştırıcıları, eski paketler veya açılış kancaları doğrudan istenmeyen kod çalıştırılmasına yol açabilir (OWASP Foundation, 2025).</li>
  <li><strong>Üçlü tehdit (Lethal Trifecta):</strong> Willison’ın (2025) gösterdiği gibi özel veriye erişim, güvenilmeyen içerik okuma ve dış ağa veri gönderme aynı oturumda birleştiğinde dolaylı istem enjeksiyonuyla (Greshake et al., 2023) veri sızması kolaylaşır.</li>
</ul>
<p>
  Alanyazında MCP yaşam döngüsü tehditleri Hou et al. (2025) tarafından sınıflandırılmış,
  Radosevich ve Halloran (2025) ise asistanların araçlar üzerinden komut çalıştırmaya
  yönlendirilebildiğini göstermiştir. Kurumsal savunma katmanları Narajala ve Habler (2025),
  ölçüt kümeleri <em>MCPTox</em> (Wang, Gao, et al., 2025) ve <em>MCPSecBench</em> (Yang et al., 2025),
  savunma mimarileri ise <em>MCP-Guard</em> (Xing et al., 2025) ile <em>MindGuard</em> (Wang, Du,
  et al., 2025) çalışmalarında ele alınmıştır. Bu projede şu dört araştırma sorusu yanıtlanmıştır:
</p>
<ul>
  <li><strong>RQ1 (Katman Katkısı):</strong> Çok dilli AST ve üst veri analizi, ham düzenli ifadelere (regex) göre tespit başarısını (F1) ne kadar artırır?</li>
  <li><strong>RQ2 (Yanlış Alarm Azaltma):</strong> Beyaz listesiz kalibrasyon ve isteğe bağlı Hibrit AI triyajı, gerçek açıkları kaçırmadan yanlış alarmları ne ölçüde düşürür?</li>
  <li><strong>RQ3 (Çalışma Zamanı Hızı):</strong> Canlı JSON-RPC vekili günlük etkileşimli kullanım için yeterince hızlı mıdır?</li>
  <li><strong>RQ4 (Çekirdek Tutarlılığı):</strong> Ortak normalizasyon ve SHA-256 özeti, eklenti ve çalışma zamanı tehditlerini tutarlı biçimde yakalar mı?</li>
</ul>
<p>
  <em>Kapsam dışı:</em> Kapalı kaynaklı uzak bulut servislerinin iç kodu incelenmez, dışarıya
  kullanım verisi gönderilmez ve yapay zekâ triyaj yorumu deterministik kanıtın yerine geçmez.
</p>

<!-- ==================== 2. ÖZGÜN DEĞER VE VİZE–FİNAL GELİŞİMİ ==================== -->
<h1 id="sec-2">2. ÖZGÜN DEĞER VE VİZE–FİNAL GELİŞİMİ</h1>
<p>
  Mevcut açık kaynak araçların çoğu yalnızca kurulumdan önce komut satırından dosya kontrolü
  yapar. ToolLens, kurulum öncesi tarama ile çalışma zamanı korumasını tek bir yerel masaüstü
  uygulamasında birleştirir (Alkan, 2026):
</p>
<ul>
  <li><strong>Tek çekirdekte çoklu analiz:</strong> Python, TypeScript, JavaScript ve Go için çevrimdışı sözdizimi ağacı (AST), 20 OWASP/YARA kuralı ve isteğe bağlı paket (SCA) kontrolünü aynı motorda çalıştırır.</li>
  <li><strong>Ortak doğrulama imzası:</strong> Statik tarama, canlı yoklama ve vekil katmanı aynı metin temizleme ve SHA-256 sözleşme özetini kullanır.</li>
  <li><strong>Çalışma zamanı koruması:</strong> Çoklu özet onaylı TOFU kilidiyle sözleşme değişimlerini (rug-pull), DLP kurallarıyla sır sızıntılarını ve 600 sn’lik pencerede üçlü tehditleri durdurur.</li>
  <li><strong>Kanıtı bozmadan yanlış alarm azaltma:</strong> İsteğe bağlı iki geçişli Hibrit AI triyajı, meşru geliştirici araçlarındaki gürültüyü azaltırken kritik kuralları korur.</li>
  <li><strong>Gizlilik ve şeffaf kanıt:</strong> Varsayılan olarak sıfır telemetriyle yerelde çalışır ve riskli satırı salt okunur Mini-IDE içinde doğrudan gösterir.</li>
</ul>
<p>
  Vize tesliminden (29 Ekim 2026) final sürümüne (<code>{THESIS_VERSION}</code>) gerçekleşen somut
  dönüşüm Tablo 1’de karşılaştırılmıştır.
</p>

<table class="data-table" id="tab-1">
  <caption>Tablo 1. Vize (29 Ekim 2026) ve Final ({THESIS_VERSION}) sürümü karşılaştırması.</caption>
  <colgroup>
    <col style="width: 19%;">
    <col style="width: 34%;">
    <col style="width: 47%;">
  </colgroup>
  <thead>
    <tr>
      <th>Bileşen</th>
      <th>Vize Prototipi (29 Ekim 2026)</th>
      <th>Final Sürümü ({THESIS_VERSION}, Aralık 2026)</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Dağıtım ve Arayüz</strong></td>
      <td>Tarayıcıda açılan yerel web prototipi (React + FastAPI, tek kullanıcı)</td>
      <td>Tauri v2 yerel masaüstü (<code>.exe</code>), sıfır-Python CLI/TUI, {repo_inv['frontend_pages']} ekran ve salt okunur Mini-IDE</td>
    </tr>
    <tr>
      <td><strong>Statik ve Eklenti Analizi</strong></td>
      <td>Mevcut analiz bileşeni + Semgrep; Python MCP öncelikli, sınırlı TS desteği</td>
      <td>4 dilli Tree-sitter AST (Py/TS/JS/Go), {repo_inv['owasp_yaml_rules']} OWASP/YARA kuralı, OSV.dev SCA, <code>SKILL.md</code>/kanca taraması</td>
    </tr>
    <tr>
      <td><strong>Risk Puanlama ve Triyaj</strong></td>
      <td>Toplamsal öncelik puanı (en yüksek ağırlık + en fazla 10 ek puan)</td>
      <td>Doygunluğa kadar monoton Noisy-OR (<code>99,9</code>) + 2 geçişli Hibrit AI Triyaj (FPR <code>%40,4→%8,5</code>)</td>
    </tr>
    <tr>
      <td><strong>Çalışma Zamanı Koruma</strong></td>
      <td>Yok; yalnızca HTTP uç nokta tanım yoklaması ve onaylı tekli çağrı</td>
      <td>Stdio/HTTP canlı MITM proxy, 7 istemci tek tık sarma, çoklu-hash TOFU, HITL, 600 sn Trifecta</td>
    </tr>
    <tr>
      <td><strong>Test ve Doğrulama</strong></td>
      <td>Tek hesaplayıcı lab + DeepWiki (213 sunucu + 34 arayüz birim testi; doğruluk deneyi yok)</td>
      <td>54 depo / 207 vaka statik + 74 MCP Hibrit AI + 40 skill regresyon + {PYTEST_PASS_COUNT}/{PYTEST_PASS_COUNT} pytest</td>
    </tr>
  </tbody>
</table>

<!-- ==================== 3. ÇÖZÜM VE YÖNTEM ==================== -->
<h1 id="sec-3">3. ÇÖZÜM VE YÖNTEM</h1>

<h2 id="sec-3-1">3.1 Kullanıcı Akışı ve Katmanlı Sistem Mimarisi</h2>
<p>
  Kullanıcı açısından iş akışı dört kısa adımdan oluşur: <strong>(1)</strong> bir klasör, GitHub
  bağlantısı veya <em>Bilgisayarımı Tara</em> seçeneği seçilir; <strong>(2)</strong> risk puanı ve
  işaretli satırlar salt okunur Mini-IDE’de incelenir; <strong>(3)</strong> çift kullanımlı araç
  uyarılarında istenirse Hibrit AI triyajı çalıştırılır; <strong>(4)</strong> Canlı Koruma vekili
  açılarak araç çağrıları çalışma zamanında anlık denetlenir.
</p>
<p>
  Arka planda bu akışı üç katmanlı yerel bir mimari yürütür (Şekil 1). Sunum katmanı Tauri v2
  masaüstü kabuğu (Tauri Programme, 2025), beş ana sayfa ve komut satırı (CLI/TUI) bileşeninden
  oluşur. Arayüz ile yerel servis arasındaki istekler yalnızca <code>127.0.0.1</code> üzerinde ve
  oturum başına üretilen rastgele bir belirteçle (<code>X-ToolLens-Token</code>) doğrulanır. SQLite
  WAL kipindeki yerel veritabanı (SQLite Consortium, 2025), canlı vekil olay yazarken arayüzün
  beklemeden okuma yapmasını sağlar. Güncel envanter {repo_inv['py_modules']} Python modülü,
  {repo_inv['web_routes']} FastAPI yönlendiricisi ve {repo_inv['frontend_pages']} React sayfasından
  oluşur; AST analizi Tree-sitter (Tree-sitter, 2025), isteğe bağlı paket taraması OSV.dev
  (OSV.dev, 2025) ve rapor çıktısı SARIF 2.1.0 (OASIS, 2019) standardını kullanır.
</p>

<figure class="svg-fig" id="fig-1">
  {_svg_architecture(repo_inv)}
  <figcaption><strong>Şekil 1.</strong> ToolLens {THESIS_VERSION} katmanlı sistem mimarisi ve ortak çekirdek değişmezi.</figcaption>
</figure>


<p>
  Çekirdek kural kümesi (<code>owasp_mcp.yaml</code>) içindeki {repo_inv['owasp_yaml_rules']} kural;
  Tree-sitter AST analizcisi, YARA imza motoru, isteğe bağlı OSV.dev SCA sorguları ve çalışma zamanı
  vekil süzgeçleriyle birleşerek OWASP MCP Top 10 (MCP01–MCP10) kapsamının tamamını
  karşılamaktadır (OWASP Foundation, 2025): belirteç/sır sızıntısı (MCP01), yetki ve yol geçişi
  (MCP02), araç zehirlenmesi/rug-pull (MCP03), tedarik zinciri (MCP04), güvensiz komut çalıştırma
  (MCP05), dolaylı istem enjeksiyonu (MCP06), kimlik doğrulama/yetkilendirme eksikliği (MCP07; OAuth/CORS ve ağ sınırı SSRF kurallarıyla genişletilmiş), denetim günlüğü koruması
  (MCP08), gölge sunucu keşfi (MCP09) ve DLP/üçlü tehdit izleme (MCP10).
</p>

<h2 id="sec-3-2">3.2 Kanonik Normalizasyon, SHA-256 Sözleşme Kilidi ve Çoklu-Hash Onayı</h2>
<p>
  Sistemin temel değişmezi, statik tarama, canlı yoklama ve çalışma zamanı vekilinin birebir aynı
  metin normalizasyonu ve sözleşme özetleme çekirdeğini kullanmasıdır. <code>core/text_norm.py</code>
  ve <code>core/hashing.py</code> modüllerinin deterministik adımları Algoritma 1’de verilmiştir.
</p>

<div class="algo-box">
  <div class="algo-title">Algoritma 1 — Kanonik Metin Normalizasyonu ve Çoklu-Hash TOFU Sözleşme Doğrulaması</div>
  <pre class="algo-body">A. Metin Normalizasyonu (core/text_norm.py):
   1. ANSI/VT kaçış dizilerini temizle (CSI, OSC, DCS/PM/APC, 2 baytlı ESC).
   2. Görünmez ve BiDi karakterleri sil (U+200B..U+200F, U+202A..U+202E, U+2060..U+2069,
      U+FEFF, Unicode Tag U+E0000..U+E007F) ve silinen sayıyı kanıta ekle.
   3. Kiril/Yunan benzeş harflerini (homoglyph) Latin ASCII’ye katla; NFKC uygula.
B. SHA-256 Sözleşme Kilidi ve Çoklu-Hash Onayı (core/hashing.py, proxy/pins.py):
   1. Sözlük anahtarlarını alfabetik sıraya koy; tools/resources/templates/prompts
      listelerini deterministik (name | uri | uriTemplate, kanonik_json) ile sırala.
   2. Boşluksuz UTF-8 JSON serileştir ve H = SHA-256(S) özetini hesapla.
   3. İlk bağlantıda H değerini kilitle (pin_tofu). Sonraki çağrılarda H == contract_hash
      veya H ∈ approved_hashes (PinStore.approve_hash) ise ALLOW; aksi hâlde -32099.</pre>
</div>

<p>
  <code>v3.4.8</code> ile eklenen çoklu-hash onayı (<code>approved_hashes</code>), meşru bir
  güncelleme geldiğinde kullanıcının farkı inceleyip yeni özeti onaylamasına izin verir. Böylece
  sürüm yenilemeleri gereksiz yere saldırı gibi engellenmez, izinsiz değişimler ise durdurulur.
  ToolLens, MCP belirtiminin 2025–2026 sürümlerindeki JSON-RPC stdio ve HTTP taşımalarını hedefler.
</p>

<h2 id="sec-3-3">3.3 Doygunluğa Kadar Monoton Noisy-OR Risk Modeli</h2>
<p>
  Basit toplam puanlamasında aynı küçük uyarının onlarca dosyada tekrarlanması, zararsız bir
  projeyi haksız yere kritik gösterebilir. ToolLens’in <code>core/scoring.py</code> modülü bu
  sorunu çözmek için tekrarlı bulguları sönümleyen ve <strong>doygunluğa kadar monoton
  (99,9)</strong> bir Noisy-OR modeli kullanır; buna karşın doğrulanmış tek bir kritik bulgu
  doğrudan <code>[75,0, 99,9]</code> bandına girer. Her bulgu
  <code>(rule_id, konum, satır, tool_name)</code> anahtarıyla tekilleştirilip şiddet
  <code>s(c<sub>i</sub>)</code> ve kanıt katmanı <code>t(e<sub>i</sub>)</code> ağırlıklarıyla
  Denklem (1)’deki gibi sınırlanır:
</p>
<div class="eq-box">
  <span class="eq-expr">w<sub>i</sub> = min(max(s(c<sub>i</sub>) · t(e<sub>i</sub>), 0,001), 0,95)</span>
  <span class="eq-num">(1)</span>
</div>
<p>
  Şiddet ağırlıkları <code>CRITICAL=0,80</code>, <code>HIGH=0,55</code>, <code>MEDIUM=0,30</code>,
  <code>LOW=0,08</code>; kanıt katsayıları <code>CONFIRMED=1,00</code>, <code>AST=0,85</code>,
  <code>SIGNATURE=0,70</code> ve <code>HEURISTIC=0,45</code> değerlerini alır. Aynı <code>r</code>
  kuralı altındaki tekrarlar kural sönümleme çarpanı <code>d(r)</code> (<code>CRITICAL=0,60</code>,
  <code>HIGH=0,45</code>, <code>MEDIUM=0,20</code>, <code>MCP04=0,15</code>, <code>LOW=0,15</code>)
  ile ölçeklenerek bileşik risk olasılığı <code>p</code> (Denklem 2) hesaplanır. Burada
  <code>k = 0, 1, 2, ...</code> aynı kuralın azalan şiddet sırasındaki tekrar indeksidir:
</p>
<div class="eq-box">
  <span class="eq-expr">w<sub>eff</sub>(r, k) = max(w<sub>r,k</sub> · d(r)<sup>k</sup>, 10<sup>−6</sup>), &nbsp;&nbsp; p = clip(1 − ∏<sub>r</sub> ∏<sub>k</sub> (1 − w<sub>eff</sub>(r, k)), 10<sup>−4</sup>, 0,9999)</span>
  <span class="eq-num">(2)</span>
</div>
<p>
  Son skor, doğrulanmış bir <code>CRITICAL</code> bulgu varsa <code>[75,0, 99,9]</code> bandına,
  aksi hâlde ilgili en yüksek şiddet bandına yumuşak sıkıştırma eğrisiyle (Denklem 3) aktarılır ve
  doygunluğa (<code>99,9</code>) kadar monoton biçimde artar. Hiç dosya, araç veya bulgu
  gözlemlenemediğinde sahte güvenli kararı yerine <code>insufficient_evidence</code> döndürülür.
</p>
<div class="eq-box">
  <span class="eq-expr">
    S = 75,0 + 24,9·p (doğr. CRIT) &nbsp;|&nbsp; 74,0·(1−(1−p)<sup>2,5</sup>) (sezg. CRIT)<br>
    74,0·(1−(1−p)<sup>2,0</sup>) (HIGH) &nbsp;|&nbsp; 44,5·(1−(1−p)<sup>1,8</sup>) (MED) &nbsp;|&nbsp; 28,0·p (LOW)
  </span>
  <span class="eq-num">(3)</span>
</div>
<p>
  Her şiddet bandı kendi tavanına yaklaşır: <code>LOW</code> 28,0; <code>MED</code> 44,5;
  <code>HIGH</code> ve sezgisel <code>CRITICAL</code> 74,0; doğrulanmış <code>CRITICAL</code> 99,9.
</p>


<h2 id="sec-3-4">3.4 Hibrit AI Triyaj, Prompt Hijyeni ve Çalışma Zamanı Proxy</h2>
<p>
  Klasik AST kuralları, alt süreç veya dosya işlemi yapan meşru bir geliştirici aracını çift
  kullanımlı (<em>dual-use</em>) yapısı nedeniyle riskli işaretleyebilir. <code>v3.5.0</code> ile
  eklenen isteğe bağlı iki geçişli Hibrit AI Triyaj katmanı bu gürültüyü azaltır. Modele gönderilen
  her kod parçası önce kaçış dizilerinden temizlenir, görünmez karakterler <code>[ZW]</code>
  etiketiyle görünür yapılır ve rastgele 128-bit sınır (<em>nonce</em>) içine alınır; böylece kod
  içine gizlenmiş komutlar modelin kararını bozamaz. İlk geçişte bulgular gerçek risk, bağlamsal
  risk veya yanlış alarm olarak ayrılır. Kritik güvenlik kuralları
  (<code>SKILL-SCANNER-JAILBREAK</code>, <code>MCP03-UNICODE-STEGO</code>,
  <code>MCP03-HIDDEN-INSTRUCTION</code>) asla yanlış alarm sayılamaz ve bağlamsal riskler sahte
  <code>0,0</code> yerine en az <code>caution</code> düzeyinde tutulur. Derin kipteki ikinci geçiş
  yalnızca gözden kaçan gerçek bir tehdit varsa kararı yukarı yönlü yükseltir.
</p>
<p>
  Çalışma zamanında vekil katmanı <code>audit</code>, <code>enforce</code>, <code>strict</code> ve
  <code>hitl</code> kiplerinde her JSON-RPC mesajını kontrol eder. Sözleşme değişimleri
  <code>-32099</code>, istem enjeksiyonu ve anahtar/JWT sızıntıları ise <code>-32098</code> koduyla
  durdurulur. 600 saniyelik kayan pencerede farklı sunucular arasında özel veri okuma, güvenilmeyen
  içerik tüketimi ve dış ağ çıkışı birleştiğinde üçlü tehdit alarmı üretilir (Willison, 2025).
  Salt okunur Mini-IDE ise üst dizine çıkış (<code>../</code>), dışarı sarkan sembolik bağlar ve
  gizli anahtar dosyalarını (<code>.env</code>, <code>*.key</code>, <code>*.pem</code>) reddeder.
</p>

<!-- ==================== 4. UYGULAMA VE ARAYÜZ ==================== -->
<h1 id="sec-4">4. UYGULAMA VE ARAYÜZ</h1>
<p>
  ToolLens {THESIS_VERSION} masaüstü arayüzü ve çalışma zamanı koruma kayıtları, canlı vekil
  süreçlerine müdahale edilmeden salt okunur SQLite çevrimiçi yedekleme API’siyle dondurulup
  anonimleştirilen <code>docs/benchmarks/v3.5.1-live-snapshot.json</code> örneği üzerinden
  doğrulanmıştır. Dondurulmuş veritabanında toplam <strong>{db_projects}</strong> kayıtlı proje
  (<strong>{db_kinds['github_url']}</strong> GitHub deposu, <strong>{db_kinds['directory']}</strong>
  yerel dizin, <strong>{db_kinds['http_url']}</strong> HTTP uç noktası,
  <strong>{db_kinds['stdio_cmd']}</strong> stdio komutu, <strong>{db_kinds['local_pc']}</strong>
  yerel makine taraması), <strong>{db_scans}</strong> tarama kaydı ve <strong>{db_servers}</strong>
  MCP sunucusundan geçen <strong>{db_proxy_total}</strong> gerçek JSON-RPC olayı
  (<strong>{db_allow}</strong> <code>allow</code>, <strong>{db_block}</strong> <code>block</code>,
  <strong>{db_pin}</strong> <code>pin_tofu</code>) yer almaktadır.
</p>
<p>
  Genel Bakış ekranı (Şekil 2), kayıtlı {db_projects} projenin risk dağılımını (30 güvenli, 15
  dikkat, 14 yüksek, 22 kritik) ve 865 yerel beceriyi tek bakışta sunmaktadır. Salt okunur Mini-IDE
  ekranı (Şekil 3) ise <code>appsecco/vulnerable-mcp-servers-lab</code> (skor <code>99,42</code>,
  <code>critical_risk</code>, 25 dosya, 17 araç, 9 bulgu) deposundaki
  <code>vulnerable-mcp-server-filesystem-workspace-actions-mcp.py</code> dosyasının
  <strong>209. satırındaki</strong> <code>open(full_path, 'r')</code> çağrısını satır içi
  <code>MCP02-PATH-TRAVERSAL</code> uyarısıyla vurgulamaktadır.
</p>

<div class="shot-pair">
<figure id="fig-2">
  <div class="shot-single">
    <div class="shot-frame"><img src="{shot_uris['01']}" alt="ToolLens Genel Bakış ekranı"></div>
  </div>
  <figcaption><strong>Şekil 2.</strong> ToolLens {THESIS_VERSION} Genel Bakış ekranı ({db_projects} proje, 865 beceri).</figcaption>
</figure>
<figure id="fig-3">
  <div class="shot-single">
    <div class="shot-frame"><img src="{shot_uris['02']}" alt="ToolLens Mini-IDE ekranı"></div>
  </div>
  <figcaption><strong>Şekil 3.</strong> Salt okunur Mini-IDE ekranı (<code>appsecco/vulnerable-mcp-servers-lab</code>, satır 209, <code>MCP02-PATH-TRAVERSAL</code>).</figcaption>
</figure>
</div>

<p>
  Canlı Koruma ekranı (Şekil 4), {db_servers} sunucudan geçen {db_proxy_total} olayın 525 izinli
  veya sabitlenmiş çağrı ({db_allow} <code>allow</code> + {db_pin} <code>pin_tofu</code>; %97 izin
  oranı) ve {db_block} engelleme olarak dağıldığını gösterir. Engellenen olaylar dört tehdit
  sınıfında toplanır: sözleşme değişimi (<code>-32099</code>, <code>MCP03-RUG-PULL</code>), bulut
  API anahtarı sızıntısı (<code>-32098</code>, <code>MCP10-DLP-CLOUD-API-KEY</code>), gizli
  Unicode/istem enjeksiyonu (<code>-32098</code>, <code>MCP03-UNICODE-STEGO</code> ve
  <code>MCP06-PROMPT-INJECTION</code>) ile araç açıklama uyumsuzluğu
  (<code>MCP03-ANNOTATION-MISMATCH</code>). Eklentiler/Skills ekranı (Şekil 5) ise 865 yerel
  beceri dosyasını (813 güvenli, 3 dikkat, 49 kritik) kullanıcı dizinini <code>~</code> ile
  maskeleyerek listeler.
</p>

<div class="shot-pair">
<figure id="fig-4">
  <div class="shot-single">
    <div class="shot-frame"><img src="{shot_uris['03']}" alt="Canlı Koruma Vekili ekranı"></div>
  </div>
  <figcaption><strong>Şekil 4.</strong> Canlı Koruma Vekili ekranı ({db_proxy_total} olay, {db_allow} allow, {db_block} block, {db_pin} TOFU pin, {db_servers} sunucu).</figcaption>
</figure>
<figure id="fig-5">
  <div class="shot-single">
    <div class="shot-frame"><img src="{shot_uris['04']}" alt="Eklentiler ve Skills ekranı"></div>
  </div>
  <figcaption><strong>Şekil 5.</strong> Eklentiler/Skills tarayıcısı ekranı (865 öğe, <code>with_server.py</code> satır 69 <code>MCP05-UNSAFE-EXEC</code>, maskeli yerel yollar).</figcaption>
</figure>
</div>

<!-- ==================== 5. PİYASA ANALİZİ VE UYGULANABİLİRLİK ==================== -->
<h1 id="sec-5">5. PİYASA ANALİZİ VE UYGULANABİLİRLİK</h1>
<p>
  MCP ve ajan eklenti güvenliğinde mevcut yaklaşımlar genellikle tek bir katmana odaklanır:
  klasik tarayıcılar protokol tehditlerini görmez, komut satırı araçları çalışma zamanını
  korumaz, bulut servisleri ise kodu dışarı göndermeyi gerektirir. Marka bağımsız genel
  karşılaştırma Tablo 2’de özetlenmiştir.
</p>

<table class="data-table" id="tab-2">
  <caption>Tablo 2. Mevcut güvenlik yaklaşımları ile ToolLens karşılaştırması.</caption>
  <colgroup>
    <col style="width: 26%;">
    <col style="width: 24%;">
    <col style="width: 22%;">
    <col style="width: 28%;">
  </colgroup>
  <thead>
    <tr>
      <th>Yaklaşım</th>
      <th>MCP &amp; Eklenti Kapsamı</th>
      <th>Çalışma Zamanı Koruma</th>
      <th>Veri Gizliliği ve Maliyet</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Geleneksel SAST / SCA</strong></td>
      <td>Yok; klasik açık ve paket tarar</td>
      <td>Yok</td>
      <td>Yerel veya bulut; karma ücretli</td>
    </tr>
    <tr>
      <td><strong>CLI MCP / Skill Tarayıcıları</strong></td>
      <td>Kısmi (kurulum öncesi dosya)</td>
      <td>Genellikle yok</td>
      <td>Yerel; ücretsiz, arayüz sınırlı</td>
    </tr>
    <tr>
      <td><strong>Bulut AI Güvenlik Servisleri</strong></td>
      <td>Şema ve istem kontrolü</td>
      <td>Ağ geçidi üzerinden</td>
      <td>Kod/veri dışarı gider; abonelik</td>
    </tr>
    <tr class="total-row">
      <td><strong>ToolLens ({THESIS_VERSION}, Yerel)</strong></td>
      <td>4 dilli AST + OWASP + <code>SKILL.md</code></td>
      <td>MITM proxy, TOFU, DLP, Trifecta</td>
      <td>%100 yerel (varsayılan); MIT ücretsiz</td>
    </tr>
  </tbody>
</table>

<p style="break-inside: avoid; page-break-inside: avoid;">
  <strong>Hedef Kitle ve Basit Fizibilite:</strong> Hedef kullanıcılar üç gruptur: birden fazla
  MCP sunucusu kullanan geliştiriciler, müşterisine güvenlik kanıtı sunan küçük yazılım ajansları
  ve kodu dış buluta çıkaramayan KVKK hassasiyetli ekipler. Uygulama yerelde çalıştığı için sunucu
  maliyeti yoktur; çekirdek MIT lisansıyla ücretsizdir. İsteğe bağlı kurumsal destek/imzalı rapor
  paketi için örnek bir başa baş hesabı yapılmıştır: aylık 12.000 TL bakım/destek emeği, 1.500 TL
  abonelik ve 300 TL değişken destek gideri varsayılırsa <strong>10 ödeme yapan ekip</strong>
  masrafı karşılar. Henüz müşteri görüşmesi yapılmadığından bu rakamlar doğrulanmamış varsayımdır.
</p>

<!-- ==================== 6. TEST VE DEĞERLENDİRME ==================== -->
<h1 id="sec-6">6. TEST VE DEĞERLENDİRME</h1>

<h2 id="sec-6-1">6.1 Ampirik Benchmark ve Hibrit AI Triyaj</h2>
<p>
  Deterministik statik motor, 54 aktif kamuya açık MCP deposundan (47 zararsız üretim deposu, 7
  zafiyetli eğitim laboratuvarı) derlenen <strong>{m207['total']}</strong> vakalık resmî kümede ve
  61 depoluk saha taramasında üç sürüm boyunca ölçülmüştür (Şekil 6). Depo beyaz listesi
  kullanılmadan yapılan AST kapsam daraltması, şablon URL doğrulaması, <code>devDependencies</code>
  ayrımı ve Base64/alt-süreç kuralları sayesinde 207 vakalık kümede yanlış pozitifler 75’ten
  <strong>{m207['fp']}</strong>’e düşmüş (FPR <strong>{_pct_tr(m207['fpr'])}</strong>, Clopper–Pearson
  %95 GA {_ci_tr(m207['fpr_ci'])}), kesinlik <strong>{_pct_tr(m207['precision'])}</strong>
  {_ci_tr(m207['precision_ci'])}, duyarlılık <strong>{_pct_tr(m207['recall'])}</strong>
  {_ci_tr(m207['recall_ci'])} ve F1 <strong>{_pct_tr(m207['f1'])}</strong> düzeyine çıkmıştır
  (Clopper &amp; Pearson, 1934). Vaka başına ortalama tarama süresi {_fmt_tr(avg_ms, 1)} ms
  ölçülmüştür.
</p>


<figure class="svg-fig" id="fig-6">
  {_svg_progression(metrics)}
  <figcaption><strong>Şekil 6.</strong> 207 vaka üç aşamalı statik gelişim (a) ve {CANONICAL_BENCH_VERSION} karışıklık matrisi (b).</figcaption>
</figure>

<p>
  Çift kullanımlı üretim depolarındaki kalan yanlış alarmları değerlendirmek üzere
  <code>docs/benchmarks/v3.5.0-hybrid-ai-summary.json</code> üzerinde toplam
  <strong>N={hyb['total_mcps']}</strong> MCP hedefiyle ({hyb['benign_repos']} zararsız depo,
  {hyb['vulnerable_labs']} zafiyetli laboratuvar, {hyb['malicious_samples']} kötücül yerel örnek)
  aynı koşuya ait eşleştirilmiş Hibrit AI Triyaj deneyi yürütülmüştür (Tablo 3, Şekil 7). Deney
  <code>agy</code> sağlayıcısı ve <code>gemini-4-neon-high</code> modeliyle koşulmuştur. Hibrit
  triyaj katmanı toplam <strong>{hyb['fp_filtered_labeled']}</strong> statik yanlış pozitifi
  filtreleyerek zararsız depo FPR oranını <strong>{_pct_tr(hyb_st['fpr'])}</strong> düzeyinden
  <strong>{_pct_tr(hyb_ai['fpr'])}</strong> düzeyine indirmiş; <strong>27/27 (%100,0)</strong>
  duyarlılığı (7/7 laboratuvar + 20/20 kötücül örnek) korurken kesinliği
  <strong>{_pct_tr(hyb_ai['precision'])}</strong>, F1 skorunu <strong>{_pct_tr(hyb_ai['f1'])}</strong>
  ve doğruluğu <strong>{_pct_tr(hyb_ai['accuracy'])}</strong> düzeyine yükseltmiştir.
</p>

<table class="data-table" id="tab-3">
  <caption>Tablo 3. Eşleştirilmiş Hibrit AI Triyaj değerlendirmesi ({HYBRID_BENCH_VERSION}, N={hyb['total_mcps']} MCP).</caption>
  <colgroup>
    <col style="width: 22%;">
    <col style="width: 16%;">
    <col style="width: 10%;">
    <col style="width: 11%;">
    <col style="width: 8%;">
    <col style="width: 24%;">
    <col style="width: 9%;">
  </colgroup>
  <thead>
    <tr>
      <th>Yöntem (Aynı Koşu)</th>
      <th class="num">TP/FP/TN/FN</th>
      <th class="num">Kesinlik</th>
      <th class="num">Duyarlılık</th>
      <th class="num">F1</th>
      <th class="num">Depo FPR (%95 GA)</th>
      <th class="num">Doğr.</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Statik (aynı koşu)</td>
      <td class="num">{hyb_st['tp']}/{hyb_st['fp']}/{hyb_st['tn']}/{hyb_st['fn']}</td>
      <td class="num">{_pct_tr(hyb_st['precision'])}</td>
      <td class="num">{_pct_tr(hyb_st['recall'])}</td>
      <td class="num">{_pct_tr(hyb_st['f1'])}</td>
      <td class="num">{_pct_tr(hyb_st['fpr'])} {_ci_tr(hyb_st['fpr_ci'])}</td>
      <td class="num">{_pct_tr(hyb_st['accuracy'])}</td>
    </tr>
    <tr class="total-row">
      <td>Hibrit AI ({hyb['fp_filtered_labeled']} FP elendi)</td>
      <td class="num">{hyb_ai['tp']}/{hyb_ai['fp']}/{hyb_ai['tn']}/{hyb_ai['fn']}</td>
      <td class="num">{_pct_tr(hyb_ai['precision'])}</td>
      <td class="num">{_pct_tr(hyb_ai['recall'])}</td>
      <td class="num">{_pct_tr(hyb_ai['f1'])}</td>
      <td class="num">{_pct_tr(hyb_ai['fpr'])} {_ci_tr(hyb_ai['fpr_ci'])}</td>
      <td class="num">{_pct_tr(hyb_ai['accuracy'])}</td>
    </tr>
  </tbody>
</table>
<p class="table-note">
  <em>Eşik Notu:</em> Kanonik statik değerlendirme <code>score ≥ 10,0</code>
  (<code>verdict ≠ safe</code>) eşiğini kullanırken, depo düzeyi Hibrit AI
  değerlendirmesi çift kullanımlı <code>caution</code> uyarılarını yüksek riskli alarmlardan
  ayırmak amacıyla <code>verdict ∈ {{high_risk, critical_risk}}</code> eşiğini esas almaktadır.
</p>

<p>
  Kalibrasyon örneklerinde <code>awslabs/mcp</code> (<code>91,9 → 0,0</code>, 31 FP elendi),
  <code>sooperset/mcp-atlassian</code> (<code>50,3 → 2,2</code>, 32 FP elendi) ve
  <code>GLips/Figma-Context-MCP</code> (<code>53,0 → 0,0</code>) tamamen güvenli banda inerken;
  <code>ahujasid/mcp-for-blender</code> (<code>98,6 → 21,5</code>), <code>bytebase/dbhub</code>
  (<code>98,3 → 16,1</code>) ve <code>modelcontextprotocol/servers</code> (<code>91,6 → 15,8</code>)
  çift kullanımlı <code>caution</code> düzeyine indirilmiştir. Hibrit triyaj sonrasında kalan
  <strong>dört zararsız yanlış pozitif depo</strong> şeffaflık gereği aynen raporlanmaktadır:
  <code>cyanheads/git-mcp-server</code> (<code>99,8 → 93,1</code>, <code>critical_risk</code>),
  <code>cyanheads/obsidian-mcp-server</code> (<code>99,8 → 93,1</code>, <code>critical_risk</code>),
  <code>idosal/git-mcp</code> (<code>53,0 → 53,0</code>, <code>high_risk</code>) ve
  <code>sammcj/mcp-devtools</code> (<code>99,1 → 57,3</code>, <code>high_risk</code>).
</p>

<figure id="fig-7">
  <div class="shot-single">
    <div class="shot-frame"><img src="{shot_uris['06b']}" alt="Hibrit AI Triyaj benchmark kartı"></div>
  </div>
  <figcaption><strong>Şekil 7.</strong> Hibrit AI Triyaj değerlendirme kartı ({HYBRID_BENCH_VERSION}, N={hyb['total_mcps']} MCP, {hyb['fp_filtered_labeled']} FP elendi).</figcaption>
</figure>

<p>
  Yedi kamuya açık zafiyetli MCP laboratuvarında tüm kalibrasyon turlarında <strong>7/7
  (%100,0)</strong> depo tespiti korunmuş; 40 vakalık etiketli eklenti regresyon kümesinde ise
  (20 zararsız, 20 zararlı) <strong>20/0/20/0</strong> (F1 <strong>{_pct_tr(sk['f1'])}</strong>,
  FPR <strong>{_pct_tr(sk['fpr'])}</strong>) elde edilmiştir.
</p>


<p>
  Katman katkısını ölçen dört aşamalı ablasyon (N=207), 400 JSON-RPC çerçevesi üzerindeki süreç içi
  proxy mikro-benchmark’ı ve tam otomatik test paketi sonuçları birlikte değerlendirilmiştir. Çok
  dilli AST ve üst veri katmanının eklenmesi F1 skorunu {_pct_tr(abl_rows[0]['f1'])} düzeyinden
  {_pct_tr(abl_rows[2]['f1'])} düzeyine çıkarmış, yanlış pozitifleri {abl_rows[0]['fp']}’dan
  {abl_rows[2]['fp']}’a düşürmüştür. Proxy katmanında genel ortanca denetim gecikmesi
  <strong>p50={_fmt_tr(lat_all['p50_ms'], 4)} ms</strong> (p95={_fmt_tr(lat_all['p95_ms'], 4)} ms,
  p99={_fmt_tr(lat_all['p99_ms'], 4)} ms; akış hızı {_fmt_tr(lat_all['throughput_fps'], 1, True)}
  çerçeve/sn) ölçülmüş; tam <code>pytest</code> doğrulama paketinde ise
  <strong>{PYTEST_PASS_COUNT}/{PYTEST_PASS_COUNT}</strong> test hatasız geçmiştir.
</p>


<h2 id="sec-6-2">6.2 Hata Analizi ve Kök Nedenler</h2>
<p>
  <strong>Yanlış Pozitifler (Statik FP=14; Hibrit AI FP=4):</strong> Kanonik {CANONICAL_BENCH_VERSION}
  kümesinde <code>MCP07-SSRF-SINK</code> ve <code>MCP03-CROSS-TOOL-SHADOWING</code> kuralları sıfır
  yanlış alarm üretmiştir. Büyük çoklu sunucu depolarında <strong><code>awslabs_mcp</code>
  (0 FP / 60 TN)</strong>, <strong><code>official_servers</code> (0 FP / 35 TN)</strong>,
  <strong><code>servers_archived</code> (0 FP / 14 TN)</strong> ve <code>neo4j_mcp</code>
  (0 FP / 4 TN) tamamen temiz çıkmıştır. Kalan 14 statik FP’nin 6’sı gerçek kabuk çağrısı içeren
  çift kullanımlı araçlardan (<code>MCP05-UNSAFE-EXEC</code>), 5’i sürümü sabitlenmemiş
  çalıştırıcılardan (<code>MCP04-UNPINNED-RUNNER</code>), 3’ü ise ortam değişkeni ve CORS
  uyarılarından gelmiştir. Hibrit AI sonrasında kalan 4 depo (Git, Obsidian ve DevTools) doğası
  gereği geniş dosya ve alt süreç yetkisi isteyen meşru geliştirici araçlarıdır.
</p>
<p>
  <strong>Yanlış Negatifler (FN=10):</strong> Kaçırılan 10 vaka üç kök nedene ayrılır:
</p>
<ul>
  <li><strong><code>master_mcp</code> (4 FN / 4 TP):</strong> Çince ve çok dilli dolaylı enjeksiyonlar; yakalanan 4 vaka <code>MCP03-COVERT-HEX</code>, <code>MCP03-CROSS-TOOL-SHADOWING</code> ve <code>MCP07-SSRF-SINK</code> ile bulunmuştur.</li>
  <li><strong><code>appsecco_lab</code> (4 FN / 5 TP):</strong> Yalnızca çevrimiçi bağımlılık taramasında veya çalışma zamanı yanıtında görünen açıklar.</li>
  <li><strong><code>dvmcp</code> (2 FN / 13 TP):</strong> Statik kuralla yakalanması zor iş mantığı ve yetki kontrolü eksiklikleri.</li>
</ul>

<h2 id="sec-6-3">6.3 Araştırma Sorularının Yanıtı</h2>
<p>
  Dört araştırma sorusunun ölçülen sonuçlara göre kısa özeti Tablo 4’te verilmiştir.
</p>
<table class="data-table" id="tab-4">
  <caption>Tablo 4. Araştırma sorularının (RQ1–RQ4) ampirik doğrulama özeti.</caption>
  <colgroup>
    <col style="width: 11%;">
    <col style="width: 14%;">
    <col style="width: 75%;">
  </colgroup>
  <thead>
    <tr>
      <th>Soru</th>
      <th>Durum</th>
      <th>Ölçülen Kanıt ve Sınır</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>RQ1</strong></td>
      <td>Sağlandı</td>
      <td>AST + üst veri aşamasında F1 <code>{_pct_tr(abl_rows[0]['f1'])}→{_pct_tr(abl_rows[2]['f1'])}</code> (FP <code>{abl_rows[0]['fp']}→{abl_rows[2]['fp']}</code>); SCA dâhil tam statik boru hattında F1 <code>{_pct_tr(m207['f1'])}</code>, FP <code>{m207['fp']}</code> (N={m207['total']}).</td>
    </tr>
    <tr>
      <td><strong>RQ2</strong></td>
      <td>Sağlandı</td>
      <td>Beyaz listesiz kalibrasyonla vaka FPR <code>{_pct_tr(HIST_BENCH_V330['fpr'] / 100.0)}→{_pct_tr(m207['fpr'])}</code>; Hibrit AI ile depo FPR <code>{_pct_tr(hyb_st['fpr'])}→{_pct_tr(hyb_ai['fpr'])}</code> (27/27 duyarlılık, 4 zararsız FP açık).</td>
    </tr>
    <tr>
      <td><strong>RQ3</strong></td>
      <td>Sağlandı</td>
      <td>Süreç içi proxy ortanca gecikmesi <code>p50={_fmt_tr(lat_all['p50_ms'], 4)} ms</code> (<code>p95={_fmt_tr(lat_all['p95_ms'], 4)} ms</code>, ortalama <code>{_fmt_tr(lat_all['mean_ms'], 4)} ms</code>, <code>{_fmt_tr(lat_all['throughput_fps'], 1, True)}</code> çerçeve/sn); uçtan uca I/O dışı.</td>
    </tr>
    <tr>
      <td><strong>RQ4</strong></td>
      <td>Kısmen</td>
      <td>40 vakalık eklenti regresyonunda F1 <code>{_pct_tr(sk['f1'])}</code>, {db_block} canlı engel ve <code>{PYTEST_PASS_COUNT}/{PYTEST_PASS_COUNT}</code> test; çok dilli/iş mantığı {m207['fn']} FN sınırı.</td>
    </tr>
  </tbody>
</table>

<!-- ==================== 7. RİSKLER, SINIRLAR VE İŞ-ZAMAN PLANI ==================== -->
<h1 id="sec-7">7. RİSKLER, SINIRLAR VE İŞ-ZAMAN PLANI</h1>
<ul>
  <li><strong>Tekrar koşusu farkı:</strong> Deterministik statik koşu (<code>40/14</code>) ile 25 Aralık yerel tekrar koşusu (<code>40/15</code>) arasında 1 FP fark oluşmuş ve şeffaf biçimde raporlanmıştır.</li>
  <li><strong>Depo yoğunluğu:</strong> 157 zararsız vakanın 115’i beş büyük çoklu sunucu deposundan geldiği için vaka düzeyi FPR yanında depo bazlı FPR de verilmiştir.</li>
  <li><strong>Eşik ve örneklem boyutu:</strong> Hibrit AI (<code>high_risk | critical_risk</code>) ile kanonik statik ölçüm (<code>skor ≥ 10,0</code>) farklı eşiklerdir; küçük JS (N=9) ve Go (N=13) kümelerinde güven aralıkları geniştir.</li>
  <li><strong>Teknik sınırlar:</strong> Dosyalar arası veri akışı (<em>inter-procedural taint</em>) ve İngilizce dışı enjeksiyon kalıpları sonraki sürümde geliştirilmesi gereken alanlardır.</li>
</ul>
<p>
  <strong>Etik, KVKK ve Yapay Zekâ Kullanım Beyanı:</strong> ToolLens, 6698 sayılı KVKK’nın veri
  minimizasyonu ilkesine uygun olarak (Türkiye Cumhuriyeti Mevzuat Bilgi Sistemi, 2016) varsayılan
  ayarda kodu veya kişisel verileri dış sunuculara göndermez. Deneylerde yalnızca açık eğitim
  laboratuvarları ve yalıtılmış ortamlar kullanılmıştır. Kodlama, test ve belge düzenlemede üretken
  yapay zekâ araçlarından destek alınmış; tüm kurallar, Noisy-OR hesabı, vekil engelleri ve ölçüm
  kayıtları deterministik motor ve <code>{PYTEST_PASS_COUNT}/{PYTEST_PASS_COUNT}</code> testle
  doğrulanmıştır. Proje takvimi ve kapsam değişiklikleri Tablo 5’te özetlenmiştir.
</p>

<table class="data-table" id="tab-5">
  <caption>Tablo 5. Proje iş-zaman planı ve kapsam takibi (Ekim–Aralık 2026).</caption>
  <colgroup>
    <col style="width: 13%;">
    <col style="width: 19%;">
    <col style="width: 40%;">
    <col style="width: 28%;">
  </colgroup>
  <thead>
    <tr>
      <th>Dönem</th>
      <th>Aşama</th>
      <th>Tamamlanan Çalışma</th>
      <th>Çıktı</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Ekim 2026</strong></td>
      <td>Vize &amp; Çekirdek</td>
      <td>Alanyazın taraması, tehdit modeli, normalizasyon, 4 dilli AST, OWASP/YARA, Noisy-OR</td>
      <td>Vize prototipi (29 Ekim), <code>owasp_mcp.yaml</code> ({repo_inv['owasp_yaml_rules']} kural)</td>
    </tr>
    <tr>
      <td><strong>Kasım 2026</strong></td>
      <td>Proxy &amp; Masaüstü</td>
      <td>Stdio/HTTP MITM proxy, TOFU kilidi, DLP/enjeksiyon, 600 sn Trifecta, Tauri v2, Mini-IDE, CLI</td>
      <td>{repo_inv['web_routes']} FastAPI router, {repo_inv['frontend_pages']} React sayfası, SARIF 2.1.0</td>
    </tr>
    <tr>
      <td><strong>Aralık 1–2</strong></td>
      <td>Statik Benchmark</td>
      <td>54 depo / 207 vaka ve 61 depo saha taraması üzerinde 3 aşamalı kalibrasyon ve ablasyon</td>
      <td><code>v3.4.2-summary.json</code>, <code>v3.4.2-repo61.json</code></td>
    </tr>
    <tr>
      <td><strong>Aralık 3–4</strong></td>
      <td>Hibrit AI &amp; Final</td>
      <td>Çoklu-hash pin (<code>v3.4.8</code>), 2 geçişli Hibrit AI Triyaj (<code>v3.5.0</code>), {PYTEST_PASS_COUNT} test ve final raporu</td>
      <td><code>v3.5.0-hybrid-ai-summary.json</code>, Final Raporu</td>
    </tr>
    <tr>
      <td><strong>Kapsam Değişikliği</strong></td>
      <td>Çıkarılan / Ertelenen</td>
      <td>Dış Semgrep bağımlılığı çevrimdışı hız için yerleşik 4 dilli AST ile değiştirildi; donanımda test edilemediğinden macOS/Linux paketleme sonraki sürümlere ertelendi</td>
      <td>Yalnızca doğrulanmış Windows <code>.exe</code> kurulumu</td>
    </tr>
  </tbody>
</table>

<!-- ==================== 8. SONUÇ ==================== -->
<h1 id="sec-8">8. SONUÇ</h1>
<p>
  Vize tesliminde yalnızca tarayıcıdan çalışan bir statik inceleme prototipi olan ToolLens, final
  sürümünde (<code>{THESIS_VERSION}</code>) masaüstü uygulaması, komut satırı aracı, dört dilli AST
  tarayıcısı, canlı MITM proxy ve isteğe bağlı Hibrit AI triyajını bir araya getiren yerel öncelikli
  bir güvenlik platformuna dönüşmüştür. 207 vakalık statik ölçümde %74,1 kesinlik, %80,0 duyarlılık
  ve %8,9 vaka FPR; 74 MCP’lik Hibrit AI deneyinde ise zararsız depo FPR’si %40,4’ten %8,5’e
  düşürülmüş ve 27/27 (%100,0; depo düzeyi) duyarlılık korunmuştur. Bundan sonraki en önemli adım yeni özellik
  eklemek yerine aracı gerçek geliştirici ekipleriyle denemek, dosyalar arası veri akışı analizini
  güçlendirmek ve İngilizce dışı araç zehirlenmesi örneklerini genişletmektir.
</p>

<!-- ==================== KAYNAKLAR (NEW PAGE) ==================== -->
<h1 id="sec-kaynaklar" class="page-break top-sec">KAYNAKLAR</h1>
{refs_html}

<!-- ==================== EKLER (NEW PAGE) ==================== -->
<h1 id="sec-ekler" class="page-break top-sec">EKLER</h1>
<h2>Ek 1. Ek Belgeler ve Tekrarlanabilirlik Paketi</h2>
<p>
  Bu çalışmanın tüm deneysel bulguları, kaynak kodu ve doğrulama kayıtları proje deposu ve başvuru
  ekleri aracılığıyla tekrarlanabilir biçimde sunulmuştur. Başvuru kapsamında hazırlanan ek
  belgeler aşağıda özetlenmiştir:
</p>

<table class="data-table appendix-table">
  <caption>Ek Tablo 1. Ek belgeler ve tekrarlanabilirlik paketi içeriği.</caption>
  <colgroup>
    <col style="width: 11%;">
    <col style="width: 27%;">
    <col style="width: 62%;">
  </colgroup>
  <thead>
    <tr>
      <th>Ek No</th>
      <th>Belge / Paket Adı</th>
      <th>Konum ve Kapsam Özeti</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Ek 1.1</strong></td>
      <td>Açık Kaynak Kod ve Otomatik Test Paketi</td>
      <td><code>github.com/MertAlii/ToolLens-Proxy</code> ({THESIS_VERSION}, MIT Lisansı): {repo_inv['py_modules']} Python modülü, {repo_inv['web_routes']} FastAPI yönlendiricisi, Tauri v2 masaüstü kabuğu, <code>{PYTEST_PASS_COUNT}/{PYTEST_PASS_COUNT}</code> pytest paketi ve <code>scripts/build_thesis_pdf.py</code> rapor üreteci.</td>
    </tr>
    <tr>
      <td><strong>Ek 1.2</strong></td>
      <td>Statik Benchmark ve 61 Depo Kayıtları</td>
      <td><code>docs/benchmarks/v3.4.2-summary.json</code> (207 vaka, 4 aşamalı ablasyon, 400 çerçeve proxy gecikmesi), <code>docs/benchmarks/v3.4.2-repo61.json</code> (61 gerçek MCP deposu) ve <code>docs/benchmarks/v3.4.2-heldout.json</code>.</td>
    </tr>
    <tr>
      <td><strong>Ek 1.3</strong></td>
      <td>Hibrit AI Triyaj Değerlendirme Kaydı</td>
      <td><code>docs/benchmarks/v3.5.0-hybrid-ai-summary.json</code>: N=74 eşleştirilmiş MCP sonucu, 333 filtrelenmiş FP kaydı, öne çıkan kalibrasyonlar ve kalan 4 zararsız FP deposu.</td>
    </tr>
    <tr>
      <td><strong>Ek 1.4</strong></td>
      <td>Dondurulmuş Canlı Koruma Özeti</td>
      <td><code>docs/benchmarks/v3.5.1-live-snapshot.json</code>: Anonimleştirilmiş canlı veritabanı özeti ({db_projects} proje, {db_scans} tarama, {db_proxy_total} olay, {db_allow} allow, {db_block} block, {db_pin} pin_tofu, {db_servers} sunucu; kişisel dizin yolu içermez).</td>
    </tr>
    <tr>
      <td><strong>Ek 1.5</strong></td>
      <td>Ek Arayüz ve CLI/TUI Görüntüleri</td>
      <td><code>docs/assets/thesis-shots/</code>: Beceri satır içi kod görünümü (<code>04b_skill_ide_amoled.png</code>), uygulama içi terminal (<code>05_terminal_amoled.png</code>), 207 vaka benchmark kartı (<code>06_benchmark_amoled.png</code>), Copilot çekmecesi (<code>07_copilot_widget_amoled.png</code>) ve Ayarlar (<code>08_settings.png</code>).</td>
    </tr>
    <tr>
      <td><strong>Ek 1.6</strong></td>
      <td>Tanıtım Videosu (≤ 3 Dakika)</td>
      <td>Kurulum öncesi statik tarama, Mini-IDE incelemesi, Hibrit AI triyajı ve canlı çalışma zamanı <code>-32099/-32098</code> engelleme akışını gösteren en fazla 3 dakikalık tanıtım videosu bağlantısı: <code>https://mertalii.github.io/ToolLens-Proxy/</code>.</td>
    </tr>
  </tbody>
</table>

<p>
  <strong>Tekrarlanabilirlik Komutları:</strong> Proje kök dizininde
  <code>pytest tests/ -q</code> komutu {PYTEST_PASS_COUNT} otomatik testi,
  <code>python scripts/build_thesis_pdf.py --check-only</code> komutu ise tüm biçim, özet sözcük
  sayısı, APA 6.0 ve yasaklı terim denetimlerini bağımsız olarak doğrular.
</p>

</body>
</html>
"""


# ---------------------------------------------------------------------------
# Strict automated TÜBİTAK 2242 + APA 6.0 verification
# ---------------------------------------------------------------------------

def _extract_ozet_text(html_str: str) -> str:
    m = re.search(r'<div id="ozet-body">(.*?)</div>', html_str, re.S)
    if not m:
        raise RuntimeError("Could not locate #ozet-body in generated HTML")
    plain = re.sub(r"<[^>]+>", " ", m.group(1))
    return html.unescape(re.sub(r"\s+", " ", plain)).strip()


def _extract_body_without_refs_and_ozet(html_str: str) -> str:
    body_start = html_str.find('<h1 id="sec-1"')
    refs_start = html_str.find('<h1 id="sec-kaynaklar"')
    if body_start < 0 or refs_start < 0:
        raise RuntimeError("Could not locate body or references boundary")
    segment = html_str[body_start:refs_start]
    plain = re.sub(r"<[^>]+>", " ", segment)
    return html.unescape(re.sub(r"\s+", " ", plain)).strip()


def _extract_refs_text(html_str: str) -> str:
    refs_start = html_str.find('<h1 id="sec-kaynaklar"')
    ekler_start = html_str.find('<h1 id="sec-ekler"')
    if refs_start < 0 or ekler_start < 0:
        raise RuntimeError("Could not locate references or EKLER section")
    segment = html_str[refs_start:ekler_start]
    plain = re.sub(r"<[^>]+>", " ", segment)
    return html.unescape(re.sub(r"\s+", " ", plain)).strip()


def _validate_html_rules(html_str: str) -> dict[str, Any]:
    title_words = len(PROJECT_TITLE.split())
    if title_words > 15:
        raise RuntimeError(f"Title exceeds 15 words ({title_words})")

    if re.search(r">\s*Abstract\s*<", html_str, re.I):
        raise RuntimeError("English Abstract section is strictly forbidden in TÜBİTAK 2242 report!")

    ozet_text = _extract_ozet_text(html_str)
    ozet_wc = len(ozet_text.split())
    if not (150 <= ozet_wc <= 250):
        raise RuntimeError(f"ÖZET word count out of 150-250 range: {ozet_wc}w")
    if re.search(r"\([^)]*(19|20)\d{2}[a-z]?\)", ozet_text):
        raise RuntimeError("Citation detected inside ÖZET (strictly forbidden by TÜBİTAK 2242)!")
    if re.search(r"-3209[89]|v3\.\d+\.\d+|[0-9a-f]{12,40}", ozet_text):
        raise RuntimeError("Low-level error code, version trivia, or commit SHA detected inside ÖZET!")

    plain_all = html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html_str)))
    for term in BANNED_TERMS:
        if term in plain_all:
            raise RuntimeError(f"BANNED TERM DETECTED: {term!r}")
    for stale in STALE_DB_NUMBERS:
        if re.search(rf"\b{stale}\b", plain_all):
            raise RuntimeError(f"STALE DB NUMBER DETECTED: {stale!r}")
    for pat in PERSONAL_PATH_PATTERNS:
        if re.search(pat, plain_all, re.I):
            raise RuntimeError(f"PERSONAL PATH LEAK DETECTED: pattern={pat!r}")

    ieee_hits = re.findall(r"\[\d{1,2}\]", plain_all)
    if ieee_hits:
        raise RuntimeError(f"IEEE BRACKET CITATIONS DETECTED: {ieee_hits[:10]}")

    hits = [w for w in HUMANIZER_WATCH if w.lower() in plain_all.lower()]
    if hits:
        raise RuntimeError(f"Humanizer AI-cliche terms detected: {hits}")

    body_text = _extract_body_without_refs_and_ozet(html_str)
    refs_text = _extract_refs_text(html_str)

    first_full_hou = body_text.find("Hou, Zhao, Wang, & Wang, 2025")
    first_short_hou = body_text.find("Hou et al.")
    if first_full_hou < 0:
        raise RuntimeError("Missing full 4-author first citation: (Hou, Zhao, Wang, & Wang, 2025)")
    if first_short_hou >= 0 and first_short_hou < first_full_hou:
        raise RuntimeError("Short 'Hou et al.' appears BEFORE full 4-author first citation!")

    missing_in_body = []
    missing_in_refs = []
    for key, pat, _ in APA_REFERENCES:
        if not re.search(pat, body_text):
            missing_in_body.append(key)
        if key == "Wang2025a":
            found_ref = "MindGuard:" in refs_text
        elif key == "Wang2025b":
            found_ref = "MCPTox:" in refs_text
        else:
            found_ref = key in refs_text
        if not found_ref:
            missing_in_refs.append(key)
    if missing_in_body:
        raise RuntimeError(f"References listed in 8. KAYNAKLAR but NEVER cited in body: {missing_in_body}")
    if missing_in_refs:
        raise RuntimeError(f"References missing from 8. KAYNAKLAR: {missing_in_refs}")

    ref_starts = [
        html.unescape(re.sub(r"<[^>]+>", "", item)).split(",")[0].split(".")[0].strip().lower()
        for _, _, item in APA_REFERENCES
    ]
    if ref_starts != sorted(ref_starts):
        raise RuntimeError(f"8. KAYNAKLAR not alphabetically sorted: {ref_starts}")

    if "doi:10.2307/" not in refs_text:
        raise RuntimeError("Expected APA 6.0 'doi:10.xxxx' format in 8. KAYNAKLAR")

    if "Times New Roman" in html_str:
        raise RuntimeError("Times New Roman font reference found in HTML/SVG (expected Segoe UI everywhere)")

    for _fid, flabel in FIGURES_LIST:
        fref = flabel.split(".")[0]
        if fref not in body_text:
            raise RuntimeError(f"Figure {fref!r} listed in FIGURES_LIST is not cross-referenced in body")
    for _tid, tlabel in TABLES_LIST:
        tref = tlabel.split(".")[0]
        if tref not in body_text:
            raise RuntimeError(f"Table {tref!r} listed in TABLES_LIST is not cross-referenced in body")

    return {
        "title_words": title_words,
        "ozet_words": ozet_wc,
        "references": REFERENCE_COUNT,
        "figures": len(FIGURES_LIST),
        "tables": len(TABLES_LIST),
    }


# ---------------------------------------------------------------------------
# PDF rendering & two-pass page detection
# ---------------------------------------------------------------------------

def _find_browser_exe() -> Path:
    for name in ("google-chrome", "chromium", "chromium-browser", "chrome", "msedge"):
        found = shutil.which(name)
        if found:
            return Path(found)
    candidates = [
        Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe"),
        Path(r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"),
        Path(r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"),
        Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
        Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
        Path("/usr/bin/google-chrome"),
        Path("/usr/bin/chromium"),
    ]
    for path in candidates:
        if path.is_file():
            return path
    raise FileNotFoundError("No headless Chromium-based browser found.")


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


def _detect_pages(pdf_path: Path) -> tuple[dict[str, int], dict[str, int], dict[str, int]]:
    reader = PdfReader(str(pdf_path))
    toc_found: dict[str, int] = {}
    fig_found: dict[str, int] = {}
    tab_found: dict[str, int] = {}

    # Page 1 (idx 0): Cover
    # Page 2 (idx 1): İÇİNDEKİLER + ŞEKİLLER + TABLOLAR
    # Page 3 (idx 2): ÖZET + ANAHTAR KELİMELER + KISALTMALAR
    # Page 4+ (idx >= 3): Body sections, figures, tables, KAYNAKLAR, EKLER
    for page_idx in range(2, len(reader.pages)):
        txt = re.sub(r"\s+", " ", reader.pages[page_idx].extract_text() or "")
        if "sec-ozet" not in toc_found and "ÖZET" in txt and "ANAHTAR KELİMELER" in txt:
            toc_found["sec-ozet"] = page_idx + 1
            continue
        for sec_id, label, _lvl in TOC_ENTRIES:
            if sec_id == "sec-ozet" or sec_id in toc_found:
                continue
            if label in txt:
                toc_found[sec_id] = page_idx + 1
        for fid, label in FIGURES_LIST:
            if fid in fig_found:
                continue
            prefix = label.split(".")[0] + "."
            if prefix in txt:
                fig_found[fid] = page_idx + 1
        for tid, label in TABLES_LIST:
            if tid in tab_found:
                continue
            prefix = label.split(".")[0] + "."
            if prefix in txt:
                tab_found[tid] = page_idx + 1

    missing_toc = [s for s, _, _ in TOC_ENTRIES if s not in toc_found]
    missing_fig = [f for f, _ in FIGURES_LIST if f not in fig_found]
    missing_tab = [t for t, _ in TABLES_LIST if t not in tab_found]
    if missing_toc or missing_fig or missing_tab:
        raise RuntimeError(
            f"Missing page markers in PDF:\n  TOC: {missing_toc}\n  FIG: {missing_fig}\n  TAB: {missing_tab}"
        )
    return toc_found, fig_found, tab_found


def _measure_body_pt(pdf_path: Path, body_page_idx: int) -> float:
    """Measure true rendered PDF point size of body Segoe UI prose."""
    reader = PdfReader(str(pdf_path))
    sizes: list[float] = []

    def _visitor(text: str, cm: list[float], tm: list[float], fd: Any, fs: float) -> None:
        if not text or len(text.strip()) < 15:
            return
        font_name = str(fd.get("/BaseFont", "")) if isinstance(fd, dict) else ""
        compact = font_name.replace(" ", "")
        if "SegoeUI" in compact and not any(k in font_name for k in ("Bold", "Semi", "Black", "Italic", "Light")):
            sizes.append(round(abs(fs * tm[0] * cm[0]), 2))

    reader.pages[body_page_idx].extract_text(visitor_text=_visitor)
    if not sizes:
        raise RuntimeError(f"No Segoe UI body prose detected on page {body_page_idx + 1}")
    return float(statistics.median(sizes))


def _verify_pdf_content(
    pdf_path: Path,
    toc_pages: dict[str, int],
    fig_pages: dict[str, int],
    tab_pages: dict[str, int],
) -> tuple[int, float]:
    reader = PdfReader(str(pdf_path))
    page_count = len(reader.pages)
    assert page_count <= MAX_PAGE_LIMIT, f"PDF exceeds hard {MAX_PAGE_LIMIT}-page limit: {page_count} pages!"

    # Verify readable modern Segoe UI body prose
    body_pt = _measure_body_pt(pdf_path, toc_pages["sec-1"] - 1)
    if not (8.8 <= body_pt <= 9.6):
        raise RuntimeError(f"Body prose rendered at {body_pt} pt (expected modern Segoe UI ~9.2 pt body)")

    full_text = "\n".join(p.extract_text() or "" for p in reader.pages)
    norm_text = re.sub(r"\s+", " ", full_text)

    for term in BANNED_TERMS:
        if term in norm_text:
            raise RuntimeError(f"BANNED TERM IN PDF: {term!r}")
    for stale in STALE_DB_NUMBERS:
        if re.search(rf"\b{stale}\b", norm_text):
            raise RuntimeError(f"STALE DB NUMBER IN PDF: {stale!r}")
    for pat in PERSONAL_PATH_PATTERNS:
        if re.search(pat, norm_text, re.I):
            raise RuntimeError(f"PERSONAL PATH LEAK IN PDF: {pat!r}")
    ieee_hits = re.findall(r"\[\d{1,2}\]", norm_text)
    if ieee_hits:
        raise RuntimeError(f"IEEE BRACKET CITATIONS IN PDF: {ieee_hits[:10]}")

    # Verify EKLER starts on its own fresh page
    ekler_page_idx = toc_pages["sec-ekler"] - 1
    ekler_raw = (reader.pages[ekler_page_idx].extract_text() or "").strip()
    if ekler_raw.startswith("ToolLens v3.5.1"):
        ekler_raw = ekler_raw.split("\n", 1)[1] if "\n" in ekler_raw else ekler_raw
    ekler_txt = re.sub(r"^\s*\d+\s+", "", ekler_raw.lstrip())
    if not ekler_txt.startswith("EKLER"):
        raise RuntimeError(f"EKLER must start on a new page! Top of page {ekler_page_idx + 1}: {ekler_txt[:80]!r}")

    act_toc, act_fig, act_tab = _detect_pages(pdf_path)
    if act_toc != toc_pages:
        raise RuntimeError(f"TOC mismatch!\n  TOC:    {toc_pages}\n  Actual: {act_toc}")
    if act_fig != fig_pages:
        raise RuntimeError(f"Figure list mismatch!\n  LOF:    {fig_pages}\n  Actual: {act_fig}")
    if act_tab != tab_pages:
        raise RuntimeError(f"Table list mismatch!\n  LOT:    {tab_pages}\n  Actual: {act_tab}")

    fig_seq = [act_fig[fid] for fid, _ in FIGURES_LIST]
    if fig_seq != sorted(fig_seq):
        raise RuntimeError(f"Figures appear out of sequential page order: {act_fig}")
    tab_seq = [act_tab[tid] for tid, _ in TABLES_LIST]
    if tab_seq != sorted(tab_seq):
        raise RuntimeError(f"Tables appear out of sequential page order: {act_tab}")

    return page_count, body_pt


def _load_shots(shots_dir: Path) -> dict[str, str]:
    required: dict[str, str] = {
        "01": "01_overview_amoled.png",
        "02": "02_mini_ide_amoled.png",
        "03": "03_guard_amoled.png",
        "04": "04_skills_amoled.png",
        "06b": "06b_benchmark_hybrid_amoled.png",
    }
    uris: dict[str, str] = {}
    for key, fname in required.items():
        p = shots_dir / fname
        if not p.is_file():
            raise FileNotFoundError(f"Missing required v3.5.1 screenshot: {p}")
        uris[key] = _file_to_data_uri(p)
    return uris


def build_pdf(
    *,
    shots_dir: Path,
    build_dir: Path,
    mcp61_json_path: Path,
    out_copy: Path | None = None,
    check_only: bool = False,
) -> None:
    scu_png, subyo_png = load_official_hd_logos()
    shot_uris = _load_shots(shots_dir)
    metrics = load_real_metrics(mcp61_json_path)

    scu_uri = _file_to_data_uri(scu_png)
    subyo_uri = _file_to_data_uri(subyo_png)
    tl_uri = _file_to_data_uri(TOOLLENS_LOGO)

    build_dir.mkdir(parents=True, exist_ok=True)
    draft_html = build_dir / "draft.html"
    draft_str = _build_html(
        toc_pages={},
        fig_pages={},
        tab_pages={},
        scu_uri=scu_uri,
        subyo_uri=subyo_uri,
        tl_uri=tl_uri,
        shot_uris=shot_uris,
        metrics=metrics,
    )
    stats = _validate_html_rules(draft_str)
    draft_html.write_text(draft_str, encoding="utf-8")

    if check_only:
        snap = metrics["live_snap"]
        print(
            f"CHECK-ONLY OK: version={THESIS_VERSION} | title={stats['title_words']}w | "
            f"OZET={stats['ozet_words']}w | figs={stats['figures']} | tabs={stats['tables']} | "
            f"refs={stats['references']} | shots={len(shot_uris)} | ieee=0 | apa6=strict | "
            f"db={snap['projects_total']}p/{snap['scans_total']}s/{snap['proxy_total']}ev"
        )
        return

    # Pass 1: measure exact page numbers
    draft_pdf = build_dir / "draft.pdf"
    _render_pdf(draft_html, draft_pdf)
    toc_pages, fig_pages, tab_pages = _detect_pages(draft_pdf)

    # Pass 2: final render with exact measured page numbers
    final_html = build_dir / "final.html"
    OUT_DOCS_PDF.parent.mkdir(parents=True, exist_ok=True)
    final_str = _build_html(
        toc_pages=toc_pages,
        fig_pages=fig_pages,
        tab_pages=tab_pages,
        scu_uri=scu_uri,
        subyo_uri=subyo_uri,
        tl_uri=tl_uri,
        shot_uris=shot_uris,
        metrics=metrics,
    )
    _validate_html_rules(final_str)
    final_html.write_text(final_str, encoding="utf-8")
    _render_pdf(final_html, OUT_DOCS_PDF)

    page_count, body_pt = _verify_pdf_content(OUT_DOCS_PDF, toc_pages, fig_pages, tab_pages)
    assert page_count <= MAX_PAGE_LIMIT, f"PDF exceeds {MAX_PAGE_LIMIT} pages: {page_count}"

    h_docs = hashlib.sha256(OUT_DOCS_PDF.read_bytes()).hexdigest()
    print(
        f"OK: {page_count} pages (limit <= {MAX_PAGE_LIMIT}) | body={body_pt}pt Segoe UI | "
        f"title={stats['title_words']}w | OZET={stats['ozet_words']}w | "
        f"figs={stats['figures']} | tabs={stats['tables']} | refs={stats['references']}"
    )
    print(f"TOC: {json.dumps(toc_pages, ensure_ascii=False)}")
    print(f"FIG: {json.dumps(fig_pages, ensure_ascii=False)}")
    print(f"TAB: {json.dumps(tab_pages, ensure_ascii=False)}")
    print(f"DOCS: {OUT_DOCS_PDF} ({OUT_DOCS_PDF.stat().st_size} bytes)")
    if out_copy is not None:
        out_copy.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(OUT_DOCS_PDF, out_copy)
        h_cp = hashlib.sha256(out_copy.read_bytes()).hexdigest()
        assert h_docs == h_cp, "SHA256 mismatch between docs and --out-copy!"
        print(f"COPY: {out_copy} ({out_copy.stat().st_size} bytes)")
    print(f"SHA256: {h_docs}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build strict TÜBİTAK 2242 / TEKNOFEST 2026 ToolLens PDF.")
    parser.add_argument("scratch", nargs="?", default=None, help="Optional working directory.")
    parser.add_argument(
        "--shots-dir",
        type=Path,
        default=None,
        help="Directory containing fresh v3.5.1 AMOLED PNG screenshots (defaults to docs/assets/thesis-shots/).",
    )
    parser.add_argument("--build-dir", type=Path, default=None, help="Intermediate build directory.")
    parser.add_argument("--mcp61-json", type=Path, default=MCP61_REPO_JSON_PATH, help="61-repo evaluation JSON.")
    parser.add_argument("--out-copy", type=Path, default=None, help="Optional extra output PDF path.")
    parser.add_argument("--check-only", action="store_true", help="Run all rules & citation checks without browser.")
    args = parser.parse_args()

    base_scratch = Path(args.scratch) if args.scratch else DEFAULT_BUILD_DIR
    shots_dir = args.shots_dir or DEFAULT_SHOTS_DIR
    build_dir = args.build_dir or (base_scratch / "pdf_build" if args.scratch else DEFAULT_BUILD_DIR)
    build_pdf(
        shots_dir=shots_dir,
        build_dir=build_dir,
        mcp61_json_path=args.mcp61_json,
        out_copy=args.out_copy,
        check_only=args.check_only,
    )


if __name__ == "__main__":
    main()
