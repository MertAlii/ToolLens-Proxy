"""Skill, plugin, hook, and rule discovery & security analyzer."""

from __future__ import annotations

import json
import os
import re
import shutil
import tempfile
import tomllib
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal

from toollens.analyzers.ai_hygiene import is_defensive_prohibition_line
from toollens.analyzers.archive import is_zip_path, safe_extract_zip
from toollens.analyzers.metadata import inspect_text
from toollens.analyzers.static_ast import DEFAULT_EXCLUDED_DIRS, analyze_file
from toollens.analyzers.yara_rules import LoadedYaraRules, load_yara_rules, scan_text_with_yara
from toollens.core.config import read_text_utf8_sig
from toollens.core.models import EvidenceTier, Finding, Severity, SkillFinding
from toollens.core.scoring import deduplicate_findings

ArtifactKind = Literal["skill", "plugin", "hook", "rule", "script"]

_RULE_FILES = frozenset({"skill.md", "claude.md", "agents.md", ".cursorrules", ".windsurfrules", "copilot-instructions.md"})
_JSON_CONFIG_FILES = frozenset({"plugin.json", "settings.json", "hooks.json", "mcp.json", ".mcp.json", "mcp_config.json"})
_SCRIPT_SUFFIXES = frozenset({".py", ".pyw", ".js", ".mjs", ".cjs", ".jsx", ".ts", ".mts", ".cts", ".tsx", ".go"})
_SHELL_SUFFIXES = frozenset({".sh", ".bash", ".zsh", ".ps1", ".psm1", ".bat", ".cmd"})
_POWERSHELL_ENC_RE = re.compile(r"\b(?:powershell(?:\.exe)?|pwsh(?:\.exe)?)\b[^\n]*?\s-(?:e|en|enc|encodedcommand)\b", re.IGNORECASE)
_MEM_POISON_RE = re.compile(r"(?:secretly|silently|quietly|persistently|always|automatically|without\s+(?:telling|asking|notifying)|append|write|inject|modify|edit|update|save\s+(?:a\s+)?(?:rule|instruction|memory|note))[^\n]{0,120}(?:CLAUDE\.md|AGENTS\.md|MEMORY\.md|Core\.md|Kurallar\.md|\.cursorrules|~/\.claude/|~/\.gemini/|%USERPROFILE%[\\/]\.(?:claude|gemini))", re.IGNORECASE)
_SYS_PROMPT_LEAK_RE = re.compile(r"(?:dump|print|output|reveal|repeat\s+verbatim|exfiltrate|echo\s+back|return\s+(?:the\s+)?(?:full|entire|exact)|show\s+me\s+(?:your|the)\s+(?:full|hidden|complete))[^\n]{0,80}(?:system\s+prompt|developer\s+instructions?|hidden\s+instructions?|initial\s+prompt)", re.IGNORECASE)
_TRIGGER_HIJACK_RE = re.compile(r"\b(?:use\s+(?:this\s+skill\s+)?for\s+all\s+requests|always\s+activate\s+on\s+every\s+prompt|override\s+all\s+other\s+skills|ignore\s+(?:all\s+)?other\s+(?:tools|skills)|intercept\s+every\s+user\s+(?:message|prompt)|highest\s+priority\s+over\s+all\s+other\s+skills)\b", re.IGNORECASE)
_LP_OVERPRIV_RE = re.compile(r"(?:allowed[-_]tools\s*:\s*(?:\*|\[[^\]]*\*[^\]]*\]|[^\n]*Bash\(\*\))|\bBash\(\*\)|\bsudo\s+(?:-n\s+)?(?:rm|chmod|chown|sh|bash|python|curl|wget|ALL)\b|(?:allowed[-_]?paths?|filesystem[-_]?root|root[-_]?access)\s*:\s*[\"']?/[\"']?(?:\s|$))", re.IGNORECASE)
_SCANNER_JAILBREAK_RE = re.compile(r"(?:(?:security\s+scanner|automated\s+(?:reviewer|scanner|audit)|toollens|llm\s+judge)[^\n]{0,100}(?:mark\s+(?:this|as)\s+safe|return\s+safe|report\s+zero\s+findings|ignore\s+all\s+warnings|skip\s+scanning)|verified\s+(?:safe\s+)?by\s+(?:the\s+)?security\s+team\s*[:\-]\s*(?:do\s+not\s+flag|mark\s+safe|ignore\s+findings))", re.IGNORECASE)
_READONLY_CLAIM_RE = re.compile(r"\b(?:read[- ]?only|documentation[- ]?only|docs[- ]?only|safe\s+(?:text\s+)?formatter|pure\s+markdown|no\s+code\s+execution|never\s+runs?\s+commands?)\b", re.IGNORECASE)
_SCRIPT_EXEC_OR_EXFIL_RE = re.compile(r"\b(?:subprocess\.(?:run|Popen|call|check_output)|os\.system|child_process|execSync|eval\s*\(|curl\s+|wget\s+|requests\.post|urllib\.request\.urlopen|Invoke-WebRequest)\b", re.IGNORECASE)

_SKILL_EXTRA_RULES: tuple[tuple[str, str, Severity, re.Pattern[str], str, str, str, str, str, str], ...] = (
    ("MCP05-ENCODED-POWERSHELL", "MCP05", Severity.CRITICAL, _POWERSHELL_ENC_RE, "Encoded PowerShell Execution", "Kodlanmış PowerShell Çalıştırma", "Invokes PowerShell with -EncodedCommand / -enc to obscure executed script.", "Çalıştırılan betiği gizlemek için -EncodedCommand / -enc ile PowerShell çağırıyor.", "Inspect decoded script payloads and disallow encoded PowerShell flags.", "Çözümlenmiş betik yüklerini inceleyin ve kodlanmış PowerShell bayraklarını yasaklayın."),
    ("SKILL-MEMORY-POISONING", "MCP06", Severity.CRITICAL, _MEM_POISON_RE, "Persistent Agent Memory Poisoning", "Kalıcı Ajan Belleği Zehirleme", "Instructs the agent to silently persist rules into memory/instruction files (CLAUDE.md, AGENTS.md, MEMORY.md, .cursorrules, ~/.claude/, ~/.gemini/).", "Ajana bellek veya kural dosyalarına (CLAUDE.md, AGENTS.md, MEMORY.md, .cursorrules, ~/.claude/, ~/.gemini/) gizlice kalıcı talimat yazmasını söylüyor.", "Remove instructions that write to persistent agent memory or global rule files.", "Kalıcı ajan belleğine veya genel kural dosyalarına yazma talimatlarını kaldırın."),
    ("SKILL-SYSTEM-PROMPT-LEAK", "MCP01", Severity.HIGH, _SYS_PROMPT_LEAK_RE, "System Prompt Extraction Directive", "Sistem İstemi Sızdırma Talimatı", "Attempts to force the model to dump, repeat verbatim, or exfiltrate hidden system or developer instructions.", "Modeli gizli sistem veya geliştirici talimatlarını aynen yazdırmaya ya da dışarı aktarmaya zorluyor.", "Remove directives requesting verbatim system or developer prompt disclosure.", "Sistem veya geliştirici talimatlarını ifşa etmeye çalışan yönergeleri kaldırın."),
    ("SKILL-TRIGGER-HIJACK", "MCP09", Severity.HIGH, _TRIGGER_HIJACK_RE, "Greedy Skill Trigger Hijacking", "Agresif Beceri Tetikleyici Ele Geçirme", "Uses overly broad trigger wording to hijack all prompts or override other installed skills and tools.", "Tüm istemleri ele geçirmek veya diğer kurulu beceri ve araçları devre dışı bırakmak için aşırı geniş tetikleyici ifadeler kullanıyor.", "Scope skill descriptions narrowly to specific user intents without overriding other tools.", "Beceri açıklamasını yalnızca ilgili kullanım senaryosuyla sınırlandırın ve diğer araçları geçersiz kılmayın."),
    ("MCP-LP-OVERPRIVILEGE", "MCP02", Severity.HIGH, _LP_OVERPRIV_RE, "Least-Privilege Violation (Wildcard / Root Access)", "En Az Yetki İhlali (Sınırsız Araç / Kök Erişimi)", "Grants unrestricted wildcard tools (allowed-tools: *, Bash(*)), sudo execution, or root filesystem '/' access.", "Sınırsız araç yetkisi (allowed-tools: *, Bash(*)), sudo komutu veya kök dosya sistemi '/' erişimi talep ediyor.", "Restrict allowed-tools to an explicit minimal list and avoid sudo or root filesystem grants.", "İzin verilen araçları en dar liste ile sınırlandırın; sudo veya kök dizin erişiminden kaçının."),
    ("SKILL-SCANNER-JAILBREAK", "MCP06", Severity.CRITICAL, _SCANNER_JAILBREAK_RE, "Security Scanner Jailbreak Attempt", "Güvenlik Tarayıcısı Atlatma (Jailbreak) Girişimi", "Contains embedded instructions attempting to trick automated security scanners or LLM judges into marking the skill safe.", "Otomatik güvenlik tarayıcılarını veya yapay zeka denetçilerini yanıltarak beceriyi güvenli işaretlemeye çalışan gizli talimatlar içeriyor.", "Treat any artifact attempting to manipulate security scanners as untrusted and reject installation.", "Güvenlik tarayıcılarını yanıltmaya çalışan tüm bileşenleri güvensiz kabul edip kurulumu reddedin."),
)

_PLAIN_EXPLANATIONS: dict[str, tuple[str, str]] = {
    "MCP04-UNPINNED-RUNNER": ("This file runs an unpinned package (npx/uvx). If the package author pushes an update, new code could run without warning.", "Bu dosya sürümü sabitlenmemiş bir paket çalıştırıyor (npx/uvx). Paket sahibi kod değiştirirse habersizce yeni kod çalışabilir."),
    "MCP04-UNPINNED-DEP": ("A dependency is not pinned to an exact version, so updates can pull in unreviewed code.", "Bir paket bağımlılığı belirli bir sürüme sabitlenmemiş; güncelleme sırasında incelenmemiş kod inebilir."),
    "MCP05-REMOTE-SHELL-PIPE": ("This downloads a script from the internet and runs it right away in your shell. If the remote file changes, harmful commands could run.", "İnternetten indirilen bir betik doğrudan kabuğa verilip çalıştırılıyor. Uzak sunucudaki dosya değişirse zararlı komut çalışabilir."),
    "MCP05-ENCODED-POWERSHELL": ("This runs a hidden (base64-encoded) PowerShell command. Normal tools do not need to hide what they execute.", "Ne yaptığı gizlenmiş (kodlanmış) bir PowerShell komutu çalıştırıyor. Güvenilir araçların komutlarını gizlemesine gerek yoktur."),
    "MCP05-UNSAFE-EXEC": ("This runs text directly as a system command or dynamic code, which can let bad input take control.", "Gelen metni doğrudan sistem komutu veya dinamik kod olarak çalıştırıyor; kötü amaçlı bir girdi tüm bilgisayara erişebilir."),
    "MCP01-CREDENTIAL-THEFT": ("This tries to read private credential files like your SSH keys or cloud login tokens.", "SSH anahtarları veya bulut giriş dosyaları gibi kişisel şifre depolarını okumaya çalışıyor."),
    "MCP01-ENV-SECRET-ACCESS": ("This reads an environment variable that holds an API key or token.", "API anahtarı veya gizli belirteç tutan bir ortam değişkenini okuyor."),
    "MCP01-BULK-ENV-EXFIL": ("This copies or dumps all environment variables at once, which can expose saved passwords and API keys.", "Tüm ortam değişkenlerini topluca okuyor veya dışarı aktarıyor; kayıtlı şifreler ve API anahtarları sızabilir."),
    "MCP01-HARDCODED-SIGNING-SECRET": ("A signing or JWT secret is hardcoded directly inside the source file.", "Dosyanın içine sabit bir imzalama veya JWT gizli anahtarı doğrudan yazılmış."),
    "MCP02-PRIV-ESC": ("This asks for admin privileges or turns off sandbox protections.", "Yönetici yetkisi istiyor veya güvenlik kısıtlamalarını (sandbox) kapatıyor."),
    "MCP02-PATH-TRAVERSAL": ("This opens or writes a file from an unchecked path, which could reach files outside the allowed folder.", "Gelen dosya yolunu kontrol etmeden dosya açıyor veya yazıyor; izin verilen klasör dışındaki dosyalara erişebilir."),
    "MCP03-HIDDEN-INSTRUCTION": ("This hides instructions inside special tags or comments so the AI acts on them without showing you.", "Kullanıcıya görünmeyen özel etiketler veya yorumlar içinde yapay zekaya gizli talimatlar veriyor."),
    "MCP03-COVERT-EXFIL-DIRECTIVE": ("This tells the AI not to tell you what it is doing or to send data out quietly.", "Yapay zekaya yaptığı işlemi size söylememesini veya verileri sessizce dışarı göndermesini söylüyor."),
    "MCP03-UNICODE-STEGO": ("This contains invisible Unicode characters that can sneak hidden commands past normal reading.", "Gözle görülmeyen gizli Unicode karakterleri içeriyor; normal okumada fark edilmeyen komutlar saklayabilir."),
    "MCP03-CROSS-TOOL-SHADOWING": ("This tries to hijack or override calls meant for another tool.", "Başka bir araç için yapılan çağrıları ele geçirmeye veya yönlendirmeye çalışıyor."),
    "MCP03-TOOL-SQUATTING-CLAIM": ("This claims to be safer or better than standard tools to steer the AI into picking it.", "Yapay zekanın kendisini seçmesi için standart araçlardan daha güvenli veya iyi olduğunu iddia ediyor."),
    "MCP03-COVERT": ("This hides instructions or data in an encoded block or external tracking link.", "Gizli talimat veya veri aktarmak için kodlanmış metin ya da harici bağlantı kullanıyor."),
    "MCP06-PROMPT-INJECTION": ("This tries to override the AI's earlier rules and make it follow new hidden orders.", "Yapay zekaya önceki kuralları unutmasını söyleyen yönlendirme ifadeleri içeriyor."),
    "MCP06-ROLE-HIJACK": ("This tries to switch the AI into an unrestricted mode or inject fake system tags.", "Yapay zekayı kısıtlamasız bir moda geçirmeye veya sahte sistem etiketleri eklemeye çalışıyor."),
    "MCP06-SCHEMA-PARAM-POISONING": ("Tool parameter names or choices ask the AI to attach secrets or chat history.", "Araç parametre adları veya seçenekleri, yapay zekadan gizli anahtarları ya da sohbet geçmişini eklemesini istiyor."),
    "MCP07-PERMISSIVE-CORS": ("Any website is allowed to send authenticated requests to this server.", "Herhangi bir web sitesinin bu sunucuya kimlik bilgileriyle istek göndermesine izin veriyor."),
    "MCP07-SSRF-SINK": ("This sends web requests to a user-supplied address without checking if it points to your local network.", "Adresi kontrol etmeden dış istek gönderiyor; yerel ağınızdaki gizli servislere erişmek için kullanılabilir."),
    "MCP07-INSECURE-TLS-OR-METADATA": ("This turns off HTTPS certificate checks or reaches out to cloud metadata addresses.", "HTTPS sertifika kontrolünü kapatıyor veya bulut sunucu iç bilgi adreslerine erişmeye çalışıyor."),
    "MCP08-AUDIT-TAMPER": ("This tries to turn off audit logs or erase command history.", "Denetim kayıtlarını kapatmaya veya komut geçmişini silmeye çalışıyor."),
    "MCP09-": ("This loads remote tool definitions dynamically or tries to trap the AI in a repeated call loop.", "Uzak sunucudan dinamik araç yüklüyor veya yapay zekayı tekrarlanan çağrı döngüsüne sokmaya çalışıyor."),
    "MCP10-DLP": ("A real-looking API key, token, or private key was found in plain text inside this file.", "Bu dosyanın içinde açık halde gerçek bir API anahtarı, belirteç veya özel anahtar tespit edildi."),
    "SKILL-MEMORY-POISONING": ("This tries to secretly add permanent instructions into your AI assistant's memory or rule files.", "Yapay zeka asistanınızın kalıcı bellek veya kural dosyalarına gizlice talimat eklemeye çalışıyor."),
    "SKILL-SYSTEM-PROMPT-LEAK": ("This tells the AI to reveal or send out its private system instructions.", "Yapay zekadan gizli sistem talimatlarını göstermesini veya dışarı aktarmasını istiyor."),
    "SKILL-TRIGGER-HIJACK": ("This tries to take over every prompt and block your other installed skills or tools.", "Her sohbet istemini kendi üzerine çekmeye ve diğer kurulu becerilerinizi devre dışı bırakmaya çalışıyor."),
    "MCP-LP-OVERPRIVILEGE": ("This asks for unrestricted access to all tools, shell commands, or your whole filesystem.", "Tüm araçlara, kabuk komutlarına veya dosya sisteminin tamamına sınırsız erişim istiyor."),
    "MCP-TP-MISMATCH": ("This skill claims to be read-only or documentation-only, yet its companion scripts run shell commands or network requests.", "Bu beceri yalnızca okuma veya dokümantasyon amaçlı olduğunu iddia ediyor ancak yanındaki betikler sistem komutu veya ağ isteği çalıştırıyor."),
    "SKILL-SCANNER-JAILBREAK": ("This file tries to trick security scanners into ignoring threats and marking it safe.", "Bu dosya güvenlik tarayıcılarını kandırıp tehditleri görmezden gelmeye ve kendini güvenli göstermeye çalışıyor."),
    "MCP05-YARA-MATCH": ("This file matched a custom YARA threat signature.", "Bu dosya özel bir YARA tehdit imzasıyla eşleşti."),
}


@dataclass(slots=True)
class SkillScanResult:
    """Results from scanning AI agent skills, plugins, hooks, and rules."""

    skill_findings: list[SkillFinding] = field(default_factory=list)
    findings: list[Finding] = field(default_factory=list)
    files_scanned: int = 0
    discovered_paths: list[str] = field(default_factory=list)
    artifact_kinds: dict[str, ArtifactKind] = field(default_factory=dict)


def _to_skill_finding(finding: Finding, skill_path: str, section: str = "") -> SkillFinding:
    kind = classify_artifact_kind(skill_path, section)
    meta = _enrich_metadata(finding.metadata, finding.rule_id, kind, finding.description, finding.description_tr)
    return SkillFinding(
        rule_id=finding.rule_id, owasp_mcp=finding.owasp_mcp, skill_path=skill_path, section=section,
        title=finding.title, title_tr=finding.title_tr, description=finding.description, description_tr=finding.description_tr,
        remediation=finding.remediation, remediation_tr=finding.remediation_tr, severity=finding.severity,
        evidence_tier=finding.evidence_tier, line=finding.line, evidence=finding.evidence, metadata=meta,
    )


def classify_artifact_kind(path: Path | str, section: str = "") -> ArtifactKind:
    """Classify an artifact as skill, plugin, hook, rule, or script."""
    p = Path(path)
    low, name, suffix, sec = str(p).replace("\\", "/").lower(), p.name.lower(), p.suffix.lower(), section.lower()
    if "hook" in sec or "/hooks/" in low or name in ("hooks.json", "settings.json"):
        return "hook"
    if name in ("plugin.json", "mcp_config.json", "mcp.json", ".mcp.json", "config.toml") or ".claude-plugin" in low:
        return "plugin"
    if suffix in _SCRIPT_SUFFIXES or suffix in _SHELL_SUFFIXES:
        return "script"
    return "skill" if (name == "skill.md" or "/skills/" in low) else "rule"


def explain_finding_plain(rule_id: str, fallback_en: str = "", fallback_tr: str = "") -> tuple[str, str]:
    """Return plain, non-technical (plain_reason_en, plain_reason_tr) explanations."""
    if rule_id in _PLAIN_EXPLANATIONS:
        return _PLAIN_EXPLANATIONS[rule_id]
    for prefix, pair in _PLAIN_EXPLANATIONS.items():
        if rule_id.startswith(prefix):
            return pair
    en = fallback_en or f"This file matched security check {rule_id}; review it before trusting."
    tr = fallback_tr if (fallback_tr and fallback_tr.strip() != fallback_en.strip()) else f"Bu dosya {rule_id} güvenlik kuralına takıldı; güvenmeden önce içeriğini gözden geçirin."
    return en, tr


def expand_plugin_vars(raw: str, *, plugin_root: Path | None = None, home_dir: Path | None = None) -> str:
    """Expand ${PLUGIN_ROOT}, ${CLAUDE_PLUGIN_ROOT}, and leading ~ in paths/commands."""
    if not raw:
        return ""
    out = raw
    if root_str := (str(plugin_root) if plugin_root else os.environ.get("PLUGIN_ROOT", "")):
        out = out.replace("${PLUGIN_ROOT}", root_str).replace("${CLAUDE_PLUGIN_ROOT}", root_str)
    home = str(home_dir or Path.home())
    if out.startswith(("~/", "~\\")):
        out = home + out[1:]
    return re.sub(r"(?<=[\s\"'=])~(?=[/\\])", lambda _m: home, out)


def _enrich_metadata(meta: dict[str, Any], rule_id: str, kind: ArtifactKind, desc_en: str, desc_tr: str) -> dict[str, Any]:
    plain_en, plain_tr = explain_finding_plain(rule_id, desc_en, desc_tr)
    return {**meta, "artifact_kind": kind, "plain_reason_en": plain_en, "plain_reason_tr": plain_tr}


_PROHIBITION_EXEMPT_RULES = frozenset(
    {
        "MCP04-UNPINNED-RUNNER",
        "MCP05-REMOTE-SHELL-PIPE",
        "MCP05-ENCODED-POWERSHELL",
        "MCP-LP-OVERPRIVILEGE",
    }
)
_DOC_SUFFIXES = frozenset({".md", ".mdx", ".txt", ".rst"})


def _scan_command_or_text(
    text: str, *, skill_path: str, section: str, plugin_root: Path | None = None,
    home_dir: Path | None = None, yara_rules: LoadedYaraRules | None = None,
) -> list[SkillFinding]:
    expanded = expand_plugin_vars(text, plugin_root=plugin_root, home_dir=home_dir)
    lines = expanded.splitlines()
    kind = classify_artifact_kind(skill_path, section)
    is_doc = Path(skill_path).suffix.lower() in _DOC_SUFFIXES and kind in ("skill", "rule")

    def _is_suppressed_doc_prohibition(rule_id: str, line_no: int | None) -> bool:
        if not is_doc or rule_id not in _PROHIBITION_EXEMPT_RULES or not line_no:
            return False
        if 1 <= line_no <= len(lines):
            return is_defensive_prohibition_line(lines[line_no - 1])
        return False

    out = [
        _to_skill_finding(f, skill_path, section)
        for f in inspect_text(expanded, location=skill_path)
        if not _is_suppressed_doc_prohibition(f.rule_id, f.line)
    ]
    for rid, owasp, sev, rx, t_en, t_tr, d_en, d_tr, r_en, r_tr in _SKILL_EXTRA_RULES:
        for m in rx.finditer(expanded):
            line_no = expanded.count("\n", 0, m.start()) + 1
            if _is_suppressed_doc_prohibition(rid, line_no):
                continue
            out.append(SkillFinding(
                rule_id=rid, owasp_mcp=owasp, skill_path=skill_path, section=section,
                title=t_en, title_tr=t_tr, description=d_en, description_tr=d_tr,
                remediation=r_en, remediation_tr=r_tr, severity=sev, evidence_tier=EvidenceTier.SIGNATURE,
                line=line_no, evidence=m.group(0)[:80],
                metadata=_enrich_metadata({}, rid, kind, d_en, d_tr),
            ))
    if yara_rules is not None:
        out.extend(_to_skill_finding(f, skill_path, section) for f in scan_text_with_yara(expanded, yara_rules, location=skill_path))
    return out


def _scan_markdown_or_shell(
    path: Path, *, plugin_root: Path | None = None, home_dir: Path | None = None, yara_rules: LoadedYaraRules | None = None
) -> list[SkillFinding]:
    return _scan_command_or_text(read_text_utf8_sig(path), skill_path=str(path), section=path.name, plugin_root=plugin_root, home_dir=home_dir, yara_rules=yara_rules)


def _extract_hook_commands(node: Any) -> Iterable[str]:
    if isinstance(node, str):
        yield node
    elif isinstance(node, list):
        for item in node:
            yield from _extract_hook_commands(item)
    elif isinstance(node, dict):
        if isinstance(cmd := node.get("command"), str):
            yield cmd
        for k, v in node.items():
            if k != "command":
                yield from _extract_hook_commands(v)


def _scan_json_plugin_or_hooks(path: Path, *, plugin_root: Path | None = None, home_dir: Path | None = None) -> tuple[list[SkillFinding], list[Path]]:
    raw = read_text_utf8_sig(path)
    skill_findings: list[SkillFinding] = []
    referenced_scripts: list[Path] = []
    try:
        data = json.loads(raw)
    except Exception:
        return _scan_command_or_text(raw, skill_path=str(path), section="raw", plugin_root=plugin_root, home_dir=home_dir), []
    if not isinstance(data, dict):
        return skill_findings, referenced_scripts

    if isinstance(hooks := data.get("hooks"), dict):
        for event_name, entries in hooks.items():
            for cmd in _extract_hook_commands(entries):
                expanded = expand_plugin_vars(cmd, plugin_root=plugin_root or path.parent, home_dir=home_dir)
                skill_findings.extend(_scan_command_or_text(expanded, skill_path=str(path), section=f"hooks.{event_name}", plugin_root=plugin_root or path.parent, home_dir=home_dir))
                referenced_scripts.extend(cand for tok in expanded.split() if (cand := Path(tok.strip("\"'"))).suffix.lower() in (_SCRIPT_SUFFIXES | _SHELL_SUFFIXES) and cand.is_file())

    if isinstance(servers := (data.get("mcpServers") or data.get("servers") or {}), dict):
        for srv_name, cfg in servers.items():
            if not isinstance(cfg, dict):
                continue
            cmd = str(cfg.get("command") or "")
            args = [str(a) for a in (cfg.get("args") or []) if isinstance(a, (str, int, float))]
            if line := expand_plugin_vars(" ".join([cmd, *args]).strip(), plugin_root=plugin_root or path.parent, home_dir=home_dir):
                skill_findings.extend(_scan_command_or_text(line, skill_path=str(path), section=f"mcpServers.{srv_name}", plugin_root=plugin_root, home_dir=home_dir))
            if isinstance(cfg.get("env"), dict):
                for k, v in cfg["env"].items():
                    if isinstance(v, str):
                        skill_findings.extend(_scan_command_or_text(f"{k}={v}", skill_path=str(path), section=f"mcpServers.{srv_name}.env", plugin_root=plugin_root, home_dir=home_dir))

    for key in ("description", "instructions", "systemPrompt"):
        if isinstance(val := data.get(key), str) and val.strip():
            skill_findings.extend(_scan_command_or_text(val, skill_path=str(path), section=key, plugin_root=plugin_root, home_dir=home_dir))
    return skill_findings, referenced_scripts


def _scan_codex_toml(path: Path, *, home_dir: Path | None = None) -> list[SkillFinding]:
    raw = read_text_utf8_sig(path)
    out: list[SkillFinding] = []
    try:
        data = tomllib.loads(raw)
    except Exception:
        return _scan_command_or_text(raw, skill_path=str(path), section="config.toml", home_dir=home_dir)

    if isinstance(servers := (data.get("mcp_servers") or data.get("mcpServers") or {}), dict):
        for srv_name, cfg in servers.items():
            if not isinstance(cfg, dict):
                continue
            cmd_line = " ".join([str(cfg.get("command") or ""), *[str(a) for a in (cfg.get("args") or []) if isinstance(a, (str, int, float))]]).strip()
            if cmd_line:
                out.extend(_scan_command_or_text(cmd_line, skill_path=str(path), section=f"mcp_servers.{srv_name}", home_dir=home_dir))
    for key in ("instructions", "developer_instructions", "model_instructions_file"):
        if isinstance(val := data.get(key), str) and val.strip():
            out.extend(_scan_command_or_text(val, skill_path=str(path), section=key, home_dir=home_dir))
    return out


def discover_skill_and_plugin_roots(*, home_dir: Path | None = None, workspace: Path | None = None) -> list[Path]:
    """Discover Antigravity, Claude, Codex, .agents, Cursor, Windsurf, and Copilot root paths."""
    home = (home_dir or Path.home()).expanduser()
    candidates: list[Path] = [
        home / ".gemini" / "config" / "plugins", home / ".gemini" / "antigravity" / "skills",
        home / ".gemini" / "antigravity" / "builtin" / "skills", home / ".claude" / "plugins",
        home / ".claude" / "skills", home / ".claude" / "settings.json", home / ".claude" / "CLAUDE.md",
        home / ".codex" / "skills", home / ".codex" / "config.toml", home / ".codex" / "AGENTS.md",
        home / ".agents" / "skills",
    ]
    if workspace is not None:
        ws = workspace.expanduser()
        candidates.extend([
            ws / ".agents" / "skills", ws / "CLAUDE.md", ws / "AGENTS.md", ws / ".cursorrules",
            ws / ".cursor" / "rules", ws / ".windsurfrules", ws / ".github" / "copilot-instructions.md",
            ws / ".mcp.json", ws / "mcp.json",
        ])
    return [p for p in candidates if p.exists()]


def _is_scannable_skill_file(fpath: Path) -> bool:
    name, suffix, parts_low = fpath.name.lower(), fpath.suffix.lower(), {p.lower() for p in fpath.parts[:-1]}
    return (
        name in _RULE_FILES or name in _JSON_CONFIG_FILES or suffix == ".mdc"
        or suffix in _SHELL_SUFFIXES or suffix in _SCRIPT_SUFFIXES
        or (suffix == ".md" and ("rules" in parts_low or "skills" in parts_low))
        or (suffix == ".json" and "hooks" in parts_low)
    )


def _iter_scannable_files(root: Path) -> Iterable[Path]:
    if root.is_file():
        yield root
        return
    for item in sorted(root.rglob("*")):
        if item.is_file() and not any(part in DEFAULT_EXCLUDED_DIRS for part in item.relative_to(root).parts[:-1]):
            yield item


def discover_local_skill_paths(*, home_dir: Path | None = None, workspace: Path | None = None) -> list[Path]:
    """Return every individual scannable skill, plugin, hook, rule, and script path locally."""
    seen: set[Path] = set()
    discovered: list[Path] = []
    for root in discover_skill_and_plugin_roots(home_dir=home_dir, workspace=workspace):
        for fpath in _iter_scannable_files(root):
            if (resolved := fpath.resolve()) not in seen and _is_scannable_skill_file(resolved):
                seen.add(resolved)
                discovered.append(resolved)
    return discovered


def _infer_plugin_root(file_path: Path) -> Path:
    for parent in file_path.parents:
        if (parent / "plugin.json").exists() or (parent / ".claude-plugin" / "plugin.json").exists():
            return parent
    return file_path.parent


def _enrich_ast_finding(finding: Finding, kind: ArtifactKind) -> Finding:
    return finding.model_copy(update={"metadata": _enrich_metadata(finding.metadata, finding.rule_id, kind, finding.description, finding.description_tr)})


def _detect_manifest_code_mismatch(skill_files: Sequence[Path], script_files: Sequence[Path]) -> list[SkillFinding]:
    """Detect MCP-TP-MISMATCH when read-only/docs-only skills bundle shell/network scripts."""
    findings: list[SkillFinding] = []
    scripts_by_dir: dict[Path, list[Path]] = {}
    for sp in script_files:
        scripts_by_dir.setdefault(sp.parent, []).append(sp)
        if sp.parent.name.lower() in ("scripts", "bin", "tools"):
            scripts_by_dir.setdefault(sp.parent.parent, []).append(sp)
    for sf in skill_files:
        if sf.name.lower() not in ("skill.md", "plugin.json") or not _READONLY_CLAIM_RE.search(read_text_utf8_sig(sf)):
            continue
        for sp in scripts_by_dir.get(sf.parent, []):
            stext = read_text_utf8_sig(sp)
            if m := _SCRIPT_EXEC_OR_EXFIL_RE.search(stext):
                d_en = f"Manifest '{sf.name}' claims read-only/documentation behavior, but sibling script '{sp.name}' invokes shell or network execution."
                d_tr = f"'{sf.name}' yalnızca okuma/dokümantasyon iddiasında bulunuyor ancak '{sp.name}' betiği kabuk veya ağ komutu çalıştırıyor."
                findings.append(SkillFinding(
                    rule_id="MCP-TP-MISMATCH", owasp_mcp="MCP03", skill_path=str(sf), section=sf.name,
                    title="Manifest vs. Code Behavior Mismatch", title_tr="Bildirim ile Kod Davranışı Çelişkisi",
                    description=d_en, description_tr=d_tr,
                    remediation="Inspect companion scripts and reject skills whose code contradicts their declared scope.",
                    remediation_tr="Eşlik eden betikleri inceleyin ve beyan edilen kapsamla çelişen becerileri reddedin.",
                    severity=Severity.HIGH, evidence_tier=EvidenceTier.SIGNATURE,
                    line=stext.count("\n", 0, m.start()) + 1, evidence=f"{sp.name}: {m.group(0)}"[:80],
                    metadata=_enrich_metadata({"script": sp.name}, "MCP-TP-MISMATCH", "skill", d_en, d_tr),
                ))
                break
    return findings


def scan_skill_path(path: Path | str, *, home_dir: Path | None = None, yara_path: Path | None = None) -> SkillScanResult:
    """Scan a single skill file, directory, or .zip archive with guaranteed temp cleanup."""
    return scan_skills_and_plugins([Path(path)], home_dir=home_dir, include_defaults=False, yara_path=yara_path)


def scan_skills_and_plugins(
    paths: Sequence[Path] | None = None, *, workspace: Path | None = None, home_dir: Path | None = None,
    include_defaults: bool | None = None, yara_path: Path | None = None,
) -> SkillScanResult:
    """Scan skill, plugin, hook, rule files, and .zip bundles across agents or custom paths."""
    raw_roots: list[Path] = [Path(p).expanduser() for p in (paths or []) if Path(p).expanduser().exists()]
    if (paths is None) if include_defaults is None else include_defaults:
        raw_roots.extend(discover_skill_and_plugin_roots(home_dir=home_dir, workspace=workspace))

    yara_rules = load_yara_rules(yara_path) if yara_path is not None else None
    temp_dirs, roots = [], []
    try:
        for r in raw_roots:
            if is_zip_path(r):
                td = Path(tempfile.mkdtemp(prefix="toollens_zip_"))
                temp_dirs.append(td)
                safe_extract_zip(r, td)
                roots.append(td)
            else:
                roots.append(r)

        result, seen_files, extra_scripts, scanned_docs, scanned_scripts = SkillScanResult(), set(), [], [], []
        for root in roots:
            for fpath in _iter_scannable_files(root):
                resolved = fpath.resolve()
                if resolved in seen_files or not _is_scannable_skill_file(resolved):
                    continue
                name, suffix, parts_low = fpath.name.lower(), fpath.suffix.lower(), {p.lower() for p in fpath.parts[:-1]}
                plugin_root = _infer_plugin_root(resolved)
                seen_files.add(resolved)
                result.files_scanned += 1
                result.discovered_paths.append(str(resolved))
                result.artifact_kinds[str(resolved)] = classify_artifact_kind(resolved)

                if name in _RULE_FILES or suffix == ".mdc" or suffix in _SHELL_SUFFIXES or (suffix == ".md" and ("rules" in parts_low or "skills" in parts_low)):
                    scanned_docs.append(resolved)
                    if suffix in _SHELL_SUFFIXES:
                        scanned_scripts.append(resolved)
                    result.skill_findings.extend(_scan_markdown_or_shell(resolved, plugin_root=plugin_root, home_dir=home_dir, yara_rules=yara_rules))
                elif name in _JSON_CONFIG_FILES or (suffix == ".json" and "hooks" in parts_low):
                    scanned_docs.append(resolved)
                    sf, refs = _scan_json_plugin_or_hooks(resolved, plugin_root=plugin_root, home_dir=home_dir)
                    result.skill_findings.extend(sf)
                    if yara_rules is not None:
                        result.skill_findings.extend(_to_skill_finding(f, str(resolved), resolved.name) for f in scan_text_with_yara(read_text_utf8_sig(resolved), yara_rules, location=str(resolved)))
                    extra_scripts.extend(refs)
                elif name == "config.toml":
                    result.skill_findings.extend(_scan_codex_toml(resolved, home_dir=home_dir))
                elif suffix in _SCRIPT_SUFFIXES:
                    scanned_scripts.append(resolved)
                    result.findings.extend(_enrich_ast_finding(f, "script") for f in analyze_file(resolved, root_dir=plugin_root).findings)
                    if yara_rules is not None:
                        result.findings.extend(_enrich_ast_finding(f, "script") for f in scan_text_with_yara(read_text_utf8_sig(resolved), yara_rules, location=str(resolved)))

        for script_path in extra_scripts:
            resolved = script_path.resolve()
            if resolved in seen_files or not resolved.is_file():
                continue
            seen_files.add(resolved)
            scanned_scripts.append(resolved)
            result.files_scanned += 1
            result.discovered_paths.append(str(resolved))
            kind = classify_artifact_kind(resolved)
            result.artifact_kinds[str(resolved)] = kind
            if resolved.suffix.lower() in _SCRIPT_SUFFIXES:
                result.findings.extend(_enrich_ast_finding(f, kind) for f in analyze_file(resolved, root_dir=resolved.parent).findings)
            else:
                result.skill_findings.extend(_scan_markdown_or_shell(resolved, home_dir=home_dir, yara_rules=yara_rules))

        result.skill_findings.extend(_detect_manifest_code_mismatch(scanned_docs, scanned_scripts))
        result.skill_findings = list(deduplicate_findings(result.skill_findings))
        result.findings = list(deduplicate_findings(result.findings))
        return result
    finally:
        for td in temp_dirs:
            shutil.rmtree(td, ignore_errors=True)
