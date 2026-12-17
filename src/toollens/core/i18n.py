"""Bilingual TR/EN internationalization catalog and locale resolution."""

from __future__ import annotations

import ctypes
import locale
import os
import sys
from typing import Any, Literal

from toollens.core.models import Finding, SkillFinding, Verdict

ResolvedLang = Literal["en", "tr"]

CATALOG: dict[ResolvedLang, dict[str, str]] = {
    "en": {
        "app.banner": "ToolLens v{version} — Local-first MCP Security Scanner & Proxy",
        "scan.started": "Scanning target: {target}",
        "scan.completed": "Scan complete: verdict={verdict}, score={score}",
        "scan.insufficient": "Insufficient evidence: no files or tools inspected.",
        "verdict.safe": "Safe",
        "verdict.caution": "Caution",
        "verdict.high_risk": "High Risk",
        "verdict.critical_risk": "Critical Risk",
        "verdict.insufficient_evidence": "Insufficient Evidence",
        "proxy.blocked": "Blocked {method} ({tool}) by policy {policy}: {reason}",
        "proxy.allowed": "Allowed {method} ({tool}) under policy {policy}",
        "proxy.rug_pull": "MCP contract drift detected for {server}; expected {expected}, got {actual}",
        "delta.summary": "Delta vs previous scan: {new_count} new, {resolved_count} resolved, score delta={score_delta}",
        "config.saved": "Configuration saved to {path}",
    },
    "tr": {
        "app.banner": "ToolLens v{version} — Yerel Öncelikli MCP Güvenlik Tarayıcısı ve Proxy",
        "scan.started": "Hedef taranıyor: {target}",
        "scan.completed": "Tarama tamamlandı: karar={verdict}, puan={score}",
        "scan.insufficient": "Yetersiz kanıt: incelenecek dosya veya araç bulunamadı.",
        "verdict.safe": "Güvenli",
        "verdict.caution": "Dikkat",
        "verdict.high_risk": "Yüksek Risk",
        "verdict.critical_risk": "Kritik Risk",
        "verdict.insufficient_evidence": "Yetersiz Kanıt",
        "proxy.blocked": "{policy} politikası ile {method} ({tool}) engellendi: {reason}",
        "proxy.allowed": "{policy} politikası altında {method} ({tool}) izin verildi",
        "proxy.rug_pull": "{server} için MCP sözleşme sapması tespit edildi; beklenen {expected}, gelen {actual}",
        "delta.summary": "Önceki taramaya göre fark: {new_count} yeni, {resolved_count} çözülen, puan farkı={score_delta}",
        "config.saved": "Yapılandırma kaydedildi: {path}",
    },
}


def _normalize_locale_tag(raw: str | None) -> ResolvedLang | None:
    if not raw:
        return None
    token = raw.strip().lower().replace("-", "_")
    base = token.split(".", 1)[0].split("_", 1)[0]
    if base in ("tr", "turkish", "turkce", "türkçe"):
        return "tr"
    if base in ("en", "english"):
        return "en"
    return None


def _windows_ui_locale() -> ResolvedLang | None:
    if sys.platform != "win32":
        return None
    try:
        lang_id = ctypes.windll.kernel32.GetUserDefaultUILanguage()
        if (lang_id & 0x3FF) == 0x1F:  # LANG_TURKISH
            return "tr"
    except Exception:
        return None
    return None


def detect_os_locale() -> ResolvedLang:
    """Detect OS locale from environment variables, stdlib locale, or Windows UI."""
    for env_key in ("LC_ALL", "LC_MESSAGES", "LANG"):
        detected = _normalize_locale_tag(os.environ.get(env_key))
        if detected is not None:
            return detected

    try:
        loc_lang, _ = locale.getlocale()
        detected = _normalize_locale_tag(loc_lang)
        if detected is not None:
            return detected
    except Exception:
        pass

    win_lang = _windows_ui_locale()
    if win_lang is not None:
        return win_lang

    return "en"


def resolve_lang(
    lang_override: str | None = None,
    config_lang: str = "system",
) -> ResolvedLang:
    """Resolve effective language: --lang override > config.lang > OS locale."""
    if lang_override is not None and lang_override.strip().lower() != "system":
        normalized = _normalize_locale_tag(lang_override)
        if normalized is None:
            raise ValueError(f"Unsupported language override: {lang_override!r}")
        return normalized

    if config_lang and config_lang.strip().lower() != "system":
        normalized = _normalize_locale_tag(config_lang)
        if normalized is not None:
            return normalized

    return detect_os_locale()


def t(
    key: str,
    *,
    lang: str | None = None,
    config_lang: str = "system",
    **kwargs: Any,
) -> str:
    """Translate a catalog key into the resolved language with optional formatting."""
    resolved = resolve_lang(lang_override=lang, config_lang=config_lang)
    template = CATALOG[resolved].get(key) or CATALOG["en"].get(key) or key
    return template.format(**kwargs) if kwargs else template


def verdict_label(
    verdict: Verdict,
    *,
    lang: str | None = None,
    config_lang: str = "system",
) -> str:
    """Return localized display label for a Verdict enum value."""
    return t(f"verdict.{verdict.value}", lang=lang, config_lang=config_lang)


def localize_finding(
    finding: Finding | SkillFinding,
    *,
    lang: str | None = None,
    config_lang: str = "system",
) -> tuple[str, str, str]:
    """Return localized (title, description, remediation) for a finding."""
    resolved = resolve_lang(lang_override=lang, config_lang=config_lang)
    if resolved == "tr":
        return (
            finding.title_tr or finding.title,
            finding.description_tr or finding.description,
            finding.remediation_tr or finding.remediation,
        )
    return (finding.title, finding.description, finding.remediation)
