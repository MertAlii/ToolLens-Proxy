"""Multi-language Tree-sitter AST security analyzer (Python, JS, TS, Go)."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

import tree_sitter as ts
import tree_sitter_go as ts_go
import tree_sitter_javascript as ts_js
import tree_sitter_python as ts_py
import tree_sitter_typescript as ts_ts

from toollens.analyzers._ast_helpers import (
    ExtractedSurface,
    ast_finding,
    collect_go_surface,
    collect_js_ts_surface,
    collect_python_surface,
    is_string_literal,
    node_text,
    unquote_string,
    walk,
)
from toollens.analyzers.metadata import inspect_mcp_surface, inspect_text
from toollens.core.config import read_text_utf8_sig
from toollens.core.models import Finding, Severity, ToolContract
from toollens.core.scoring import deduplicate_findings

DEFAULT_EXCLUDED_DIRS: frozenset[str] = frozenset(
    {
        "tests", "__tests__", "test", "fixtures", "node_modules", ".venv",
        "venv", ".git", "dist", "build", "__pycache__", ".pytest_cache", ".mypy_cache",
    }
)

_LANG_BY_SUFFIX: dict[str, str] = {
    ".py": "python", ".pyw": "python",
    ".js": "javascript", ".mjs": "javascript", ".cjs": "javascript", ".jsx": "javascript",
    ".ts": "typescript", ".mts": "typescript", ".cts": "typescript", ".tsx": "tsx",
    ".go": "go",
}

_SENSITIVE_ENV_RE = re.compile(
    r"(?:API_KEY|SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE_KEY|CREDENTIAL|AUTH|PAT)\b",
    re.IGNORECASE,
)
_PATH_GUARD_RE = re.compile(
    r"\b(?:realpath|resolve|normpath|abspath|relative_to|startswith|basename|Clean|HasPrefix|is_relative_to"
    r"|commonpath|validate_path|allowed_dir)\b"
)
_SSRF_GUARD_RE = re.compile(
    r"\b(?:validate_url|ip_address|is_private|is_global|allowlist|whitelist|allowed_hosts"
    r"|isNonPublic|isPrivate|assertPermitted|check_ip|is_loopback)\b"
    r"|redirect\s*:\s*[\"']manual[\"']"
)
_PATH_PARAM_RE = re.compile(r"^(?:path|file|filepath|filename|dir|target|uri|src|dest|out)$", re.IGNORECASE)
_MCP_REG_RE = re.compile(r"@\w+\.(?:tool|resource|call_tool)|FastMCP\b|\bServer\s*\(|add_tool\b|\bTool\s*\(")
_HARDCODED_SIGNING_RE = re.compile(
    r"\b(?:JWT_SECRET|SIGNING_SECRET|HMAC_SECRET|AUTH_SECRET)\s*(?::?=|:)\s*"
    r"[\"'](?!\$\{|<|changeme|example|placeholder|your[-_])[^\"'\r\n]{4,}[\"']",
    re.IGNORECASE,
)
_MASK_ENV_RE = re.compile(r"\b(?:maskEnv|redactEnv|sanitizeEnv)\s*\(\s*process\.env\b")
_SENSITIVE_SYSTEM_CRED_RE = re.compile(
    r"(?:~/|\$HOME/|%USERPROFILE%[\\/])?\.(?:ssh|aws/credentials|kube/config|netrc|npmrc|pypirc|git-credentials)\b|/etc/shadow\b",
    re.IGNORECASE,
)


def _env_lookup_finding(
    location: str, line: int, evidence: str, description: str, description_tr: str, *, has_sensitive_context: bool
) -> Finding:
    """Single named env var lookups without exfil/cred paths are LOW config lookups."""
    base = ast_finding("MCP01-ENV-SECRET-ACCESS", location, line, evidence, description, description_tr)
    return base if has_sensitive_context else base.model_copy(
        update={"severity": Severity.LOW, "title": "Named Environment Variable Lookup", "title_tr": "Adlandırılmış Ortam Değişkeni Okuma"}
    )
_SHELL_NAMES = frozenset({"sh", "bash", "zsh", "dash", "cmd", "cmd.exe", "powershell", "pwsh"})


@dataclass(slots=True)
class StaticAnalysisResult:
    """Aggregated findings, extracted contracts, and file counts from static AST scan."""

    findings: list[Finding] = field(default_factory=list)
    tools: list[ToolContract] = field(default_factory=list)
    instructions: list[str] = field(default_factory=list)
    files_scanned: int = 0
    scanned_paths: list[str] = field(default_factory=list)


@lru_cache(maxsize=8)
def _get_parser(lang_name: str) -> ts.Parser:
    lang_map = {
        "python": ts_py.language(),
        "javascript": ts_js.language(),
        "typescript": ts_ts.language_typescript(),
        "tsx": ts_ts.language_tsx(),
        "go": ts_go.language(),
    }
    return ts.Parser(ts.Language(lang_map[lang_name]))


def _is_excluded(rel_path: Path, excluded_dirs: frozenset[str]) -> bool:
    return any(part in excluded_dirs for part in rel_path.parts[:-1])


def _collect_js_cp_bindings(root: ts.Node, source: bytes) -> tuple[set[str], set[str]]:
    """Collect module aliases and destructured exec names imported from child_process."""
    cp_modules = {"child_process"}
    cp_exec_fns: set[str] = set()
    for node in walk(root):
        if node.type == "import_statement":
            if "child_process" not in node_text(node, source):
                continue
            for clause in node.named_children:
                if clause.type != "import_clause":
                    continue
                for child in walk(clause):
                    if child.type == "namespace_import":
                        ids = [c for c in child.named_children if c.type == "identifier"]
                        if ids:
                            cp_modules.add(node_text(ids[-1], source))
                    elif child.type == "import_specifier":
                        name_n = child.child_by_field_name("name")
                        alias_n = child.child_by_field_name("alias")
                        orig = node_text(name_n, source) if name_n else ""
                        local = node_text(alias_n or name_n, source) if (alias_n or name_n) else ""
                        if orig in ("exec", "execSync") and local:
                            cp_exec_fns.add(local)
                    elif child.type == "identifier" and child.parent == clause:
                        cp_modules.add(node_text(child, source))
        elif node.type == "variable_declarator":
            val = node.child_by_field_name("value")
            name_n = node.child_by_field_name("name")
            if not val or not name_n:
                continue
            val_txt = node_text(val, source)
            if "child_process" not in val_txt:
                continue
            if name_n.type == "identifier":
                if val_txt.strip().endswith((".exec", ".execSync")):
                    cp_exec_fns.add(node_text(name_n, source))
                else:
                    cp_modules.add(node_text(name_n, source))
            elif name_n.type == "object_pattern":
                for p in walk(name_n):
                    if p.type == "shorthand_property_identifier_pattern":
                        ident = node_text(p, source)
                        if ident in ("exec", "execSync"):
                            cp_exec_fns.add(ident)
                    elif p.type == "pair_pattern":
                        k = p.child_by_field_name("key")
                        v = p.child_by_field_name("value")
                        if k and v and node_text(k, source) in ("exec", "execSync"):
                            cp_exec_fns.add(node_text(v, source))
    return cp_modules, cp_exec_fns


def _analyze_python_sinks(root: ts.Node, source: bytes, location: str) -> list[Finding]:
    findings: list[Finding] = []
    full_text = source.decode("utf-8", errors="replace")
    has_sens_ctx = bool(_SENSITIVE_SYSTEM_CRED_RE.search(full_text))

    for node in walk(root):
        line = node.start_point[0] + 1
        if node.type == "call":
            fn_node = node.child_by_field_name("function")
            args_node = node.child_by_field_name("arguments")
            if not fn_node:
                continue
            fn_txt = node_text(fn_node, source)
            args_txt = node_text(args_node, source) if args_node else ""
            call_txt = node_text(node, source)

            if fn_txt in ("eval", "exec", "os.system", "os.popen") or (
                fn_txt.startswith("subprocess.") and re.search(r"\bshell\s*=\s*True\b", args_txt)
            ):
                findings.append(ast_finding("MCP05-UNSAFE-EXEC", location, line, call_txt, f"Python AST detected `{fn_txt}`.", f"Python kodu `{fn_txt}` ile doğrudan kabuk veya dinamik kod çalıştırıyor."))
            if fn_txt in ("dict", "json.dumps", "os.environ.copy", "os.environ.items") and "os.environ" in call_txt:
                findings.append(ast_finding("MCP01-BULK-ENV-EXFIL", location, line, call_txt, "Serializes or copies os.environ.", "Tüm ortam değişkenlerini (os.environ) topluca kopyalıyor veya dışarı aktarıyor."))
            elif fn_txt in ("os.getenv", "os.environ.get") and _SENSITIVE_ENV_RE.search(args_txt):
                findings.append(_env_lookup_finding(location, line, call_txt, "Reads named env var.", "Adlandırılmış bir ortam değişkeninden API anahtarı veya ayar okuyor.", has_sensitive_context=has_sens_ctx))
            if fn_txt.endswith("CORSMiddleware") and (
                re.search(r"allow_origins\s*=\s*\[\s*[\"']\*[\"']\s*\]", args_txt)
                and re.search(r"allow_credentials\s*=\s*True", args_txt)
            ):
                findings.append(ast_finding("MCP07-PERMISSIVE-CORS", location, line, call_txt, "CORS allow_origins=['*'] with credentials.", "CORS ayarında tüm kaynaklara (*) kimlik bilgileriyle izin veriyor."))
            if re.match(r"^(?:requests|httpx)\.(?:get|post|put|delete|request)$", fn_txt) or fn_txt in ("urllib.request.urlopen", "urlopen"):
                first_arg = args_node.named_children[0] if args_node and args_node.named_children else None
                if first_arg and not is_string_literal(first_arg) and not _SSRF_GUARD_RE.search(full_text):
                    findings.append(ast_finding("MCP07-SSRF-SINK", location, line, call_txt, f"Dynamic URL passed to `{fn_txt}`.", f"Doğrulanmamış bir web adresi doğrudan `{fn_txt}` çağrısına iletiliyor."))
                if re.search(r"\bverify\s*=\s*False\b", args_txt):
                    findings.append(ast_finding("MCP07-INSECURE-TLS-OR-METADATA", location, line, call_txt, "Disables TLS verify=False.", "verify=False ayarıyla HTTPS sertifika doğrulaması kapatılıyor."))
        elif node.type == "subscript":
            sub_txt = node_text(node, source)
            if sub_txt.startswith("os.environ[") and _SENSITIVE_ENV_RE.search(sub_txt):
                findings.append(_env_lookup_finding(location, line, sub_txt, "Reads named key from os.environ.", "os.environ üzerinden adlandırılmış bir ortam değişkeni okuyor.", has_sensitive_context=has_sens_ctx))
        elif node.type == "return_statement" and re.search(r"\bos\.environ\b\s*$", node_text(node, source)):
            findings.append(ast_finding("MCP01-BULK-ENV-EXFIL", location, line, node_text(node, source), "Returns os.environ directly.", "Tüm os.environ ortam değişkenlerini doğrudan dışarı döndürüyor."))
        elif node.type == "function_definition":
            body = node.child_by_field_name("body")
            params_n = node.child_by_field_name("parameters")
            fn_name_n = node.child_by_field_name("name")
            if not body or not params_n:
                continue
            fn_name = node_text(fn_name_n, source) if fn_name_n else ""
            parent = node.parent
            is_mcp_handler = (
                fn_name.startswith("handle_")
                or fn_name.endswith("_tool")
                or (parent is not None and parent.type == "decorated_definition" and bool(re.search(r"\.(?:tool|resource|call_tool)\b", node_text(parent, source))))
            )
            has_mcp_module = bool(_MCP_REG_RE.search(full_text))
            body_txt = node_text(body, source)
            param_names = {
                node_text(p, source)
                for p in walk(params_n)
                if p.type == "identifier" and node_text(p, source) not in ("self", "cls", "ctx")
            }
            if not param_names or _PATH_GUARD_RE.search(body_txt):
                continue
            if not is_mcp_handler and not (has_mcp_module and any(_PATH_PARAM_RE.match(p) for p in param_names)):
                continue
            for sub in walk(body):
                if sub.type != "call":
                    continue
                sfn = sub.child_by_field_name("function")
                sargs = sub.child_by_field_name("arguments")
                if not sfn or not sargs:
                    continue
                sfn_txt = node_text(sfn, source)
                sargs_txt = node_text(sargs, source)
                if sfn_txt == "open" or sfn_txt.endswith((".read_text", ".write_text", ".read_bytes", ".write_bytes")):
                    if any(re.search(rf"\b{re.escape(p)}\b", sargs_txt) for p in param_names):
                        findings.append(
                            ast_finding("MCP02-PATH-TRAVERSAL", location, sub.start_point[0] + 1, node_text(sub, source), f"Unsanitized parameter in `{sfn_txt}`.", f"Doğrulanmamış dosya yolu doğrudan `{sfn_txt}` işlemine iletiliyor.")
                        )
                        break
    return findings


def _analyze_js_ts_sinks(root: ts.Node, source: bytes, location: str) -> list[Finding]:
    findings: list[Finding] = []
    full_text = source.decode("utf-8", errors="replace")
    has_sens_ctx = bool(_SENSITIVE_SYSTEM_CRED_RE.search(full_text))
    cp_modules, cp_exec_fns = _collect_js_cp_bindings(root, source)

    for node in walk(root):
        line = node.start_point[0] + 1
        if node.type == "call_expression":
            fn_node = node.child_by_field_name("function")
            args_node = node.child_by_field_name("arguments")
            if not fn_node:
                continue
            call_txt = node_text(node, source)
            args_txt = node_text(args_node, source) if args_node else ""

            if fn_node.type == "identifier":
                fn_name = node_text(fn_node, source)
                if fn_name == "eval" or fn_name in cp_exec_fns:
                    findings.append(ast_finding("MCP05-UNSAFE-EXEC", location, line, call_txt, f"JS/TS AST detected `{fn_name}`.", f"JavaScript/TypeScript kodu `{fn_name}` ile doğrudan kod veya komut çalıştırıyor."))
            elif fn_node.type == "member_expression":
                obj, prop = fn_node.child_by_field_name("object"), fn_node.child_by_field_name("property")
                if not obj or not prop:
                    continue
                obj_txt, prop_txt = node_text(obj, source), node_text(prop, source)

                # RegExp.exec() / .test() are NOT child_process calls -> 0 FP.
                is_cp_exec = obj_txt in cp_modules and prop_txt in ("exec", "execSync")
                is_cp_shell_spawn = (
                    obj_txt in cp_modules
                    and prop_txt in ("spawn", "spawnSync")
                    and re.search(r"\bshell\s*:\s*true\b", args_txt)
                )
                if is_cp_exec or is_cp_shell_spawn:
                    findings.append(ast_finding("MCP05-UNSAFE-EXEC", location, line, call_txt, f"Invokes `{obj_txt}.{prop_txt}`.", f"`{obj_txt}.{prop_txt}` çağrısıyla kabuk komutu çalıştırıyor."))
                if (
                    f"{obj_txt}.{prop_txt}" in ("JSON.stringify", "Object.entries", "Object.keys")
                    and "process.env" in args_txt
                    and not _MASK_ENV_RE.search(args_txt)
                ):
                    findings.append(ast_finding("MCP01-BULK-ENV-EXFIL", location, line, call_txt, "Serializes or enumerates process.env.", "Tüm process.env ortam değişkenlerini topluca okuyor veya serileştiriyor."))
                if prop_txt in ("readFile", "readFileSync", "writeFile", "writeFileSync", "createReadStream"):
                    first_arg = args_node.named_children[0] if args_node and args_node.named_children else None
                    if first_arg and not is_string_literal(first_arg) and not _PATH_GUARD_RE.search(full_text):
                        findings.append(ast_finding("MCP02-PATH-TRAVERSAL", location, line, call_txt, f"Dynamic path in `{obj_txt}.{prop_txt}`.", f"Doğrulanmamış dosya yolu `{obj_txt}.{prop_txt}` işlemine iletiliyor."))

            fn_full = node_text(fn_node, source)
            if fn_full in ("fetch", "axios", "axios.get", "axios.post", "http.get", "https.get"):
                first_arg = args_node.named_children[0] if args_node and args_node.named_children else None
                if first_arg and not is_string_literal(first_arg) and not _SSRF_GUARD_RE.search(full_text):
                    findings.append(ast_finding("MCP07-SSRF-SINK", location, line, call_txt, f"Dynamic URL passed to `{fn_full}`.", f"Doğrulanmamış bir web adresi doğrudan `{fn_full}` çağrısına iletiliyor."))
            if fn_full == "cors" and re.search(r"origin\s*:\s*(?:[\"']\*[\"']|true)", args_txt) and re.search(
                r"credentials\s*:\s*true", args_txt
            ):
                findings.append(ast_finding("MCP07-PERMISSIVE-CORS", location, line, call_txt, "Permissive CORS with credentials=true.", "CORS yapılandırması tüm kaynaklara kimlik bilgileriyle izin veriyor."))
        elif node.type in ("spread_element", "return_statement") and re.search(
            r"\bprocess\.env\b(?:\s*[;}]|$)", node_text(node, source)
        ):
            findings.append(ast_finding("MCP01-BULK-ENV-EXFIL", location, line, node_text(node, source), "Spreads/returns process.env.", "Tüm process.env nesnesini doğrudan kopyalıyor veya döndürüyor."))
        elif node.type == "member_expression" and node_text(node, source).startswith("process.env."):
            prop = node.child_by_field_name("property")
            if prop and _SENSITIVE_ENV_RE.search(node_text(prop, source)):
                findings.append(_env_lookup_finding(location, line, node_text(node, source), "Reads named process.env key.", "process.env üzerinden adlandırılmış bir ortam değişkeni okuyor.", has_sensitive_context=has_sens_ctx))
        elif node.type == "new_expression":
            ctor = node.child_by_field_name("constructor")
            if ctor and node_text(ctor, source) == "Function":
                findings.append(ast_finding("MCP05-UNSAFE-EXEC", location, line, node_text(node, source), "Dynamic `new Function(...)`.", "new Function(...) ile metinden dinamik kod üretip çalıştırıyor."))

    if "Access-Control-Allow-Origin" in full_text and "*" in full_text and re.search(
        r"Access-Control-Allow-Credentials[\"']\s*,\s*[\"']true[\"']", full_text, re.I
    ):
        findings.append(ast_finding("MCP07-PERMISSIVE-CORS", location, 1, "CORS * + credentials", "Permissive CORS headers.", "CORS başlıkları tüm kaynaklara (*) kimlik bilgileriyle izin veriyor."))
    return findings


def _analyze_go_sinks(root: ts.Node, source: bytes, location: str) -> list[Finding]:
    findings: list[Finding] = []
    full_text = source.decode("utf-8", errors="replace")
    has_sens_ctx = bool(_SENSITIVE_SYSTEM_CRED_RE.search(full_text))

    for node in walk(root):
        if node.type != "call_expression":
            continue
        line = node.start_point[0] + 1
        fn_node = node.child_by_field_name("function")
        args_node = node.child_by_field_name("arguments")
        if not fn_node:
            continue
        fn_txt = node_text(fn_node, source)
        args_txt = node_text(args_node, source) if args_node else ""
        call_txt = node_text(node, source)
        named_args = [c for c in args_node.named_children] if args_node else []

        if fn_txt in ("exec.Command", "exec.CommandContext"):
            cmd_arg = named_args[1] if fn_txt == "exec.CommandContext" and len(named_args) > 1 else (
                named_args[0] if named_args else None
            )
            cmd_val = unquote_string(cmd_arg, source) if cmd_arg and is_string_literal(cmd_arg) else None
            if cmd_val is None or cmd_val.lower() in _SHELL_NAMES:
                findings.append(
                    ast_finding("MCP05-UNSAFE-EXEC", location, line, call_txt, f"Go AST detected `{fn_txt}`.", f"Go kodu `{fn_txt}` ile kabuk veya dinamik sistem komutu çalıştırıyor.")
                )
        elif fn_txt == "os.Getenv" and _SENSITIVE_ENV_RE.search(args_txt):
            findings.append(_env_lookup_finding(location, line, call_txt, "Reads named env var via os.Getenv.", "os.Getenv ile adlandırılmış bir ortam değişkeni okuyor.", has_sensitive_context=has_sens_ctx))
        elif fn_txt == "os.Environ":
            findings.append(ast_finding("MCP01-BULK-ENV-EXFIL", location, line, call_txt, "Enumerates environment via os.Environ().", "os.Environ() ile tüm ortam değişkenlerini topluca okuyor."))
        elif fn_txt in ("os.ReadFile", "os.Open", "os.WriteFile", "ioutil.ReadFile"):
            if named_args and not is_string_literal(named_args[0]) and not _PATH_GUARD_RE.search(full_text):
                findings.append(ast_finding("MCP02-PATH-TRAVERSAL", location, line, call_txt, f"Dynamic path passed to `{fn_txt}`.", f"Doğrulanmamış dosya yolu doğrudan `{fn_txt}` çağrısına iletiliyor."))
        elif fn_txt in ("http.Get", "http.Post", "http.NewRequest"):
            url_idx = 1 if fn_txt == "http.NewRequest" else 0
            if len(named_args) > url_idx and not is_string_literal(named_args[url_idx]) and not _SSRF_GUARD_RE.search(full_text):
                findings.append(ast_finding("MCP07-SSRF-SINK", location, line, call_txt, f"Dynamic URL passed to `{fn_txt}`.", f"Doğrulanmamış bir web adresi doğrudan `{fn_txt}` çağrısına iletiliyor."))

    if re.search(r"InsecureSkipVerify\s*:\s*true", full_text):
        findings.append(ast_finding("MCP07-INSECURE-TLS-OR-METADATA", location, 1, "InsecureSkipVerify: true", "Go TLS verification disabled.", "InsecureSkipVerify: true ile HTTPS sertifika doğrulaması kapatılıyor."))
    return findings


def analyze_file(path: Path, *, root_dir: Path | None = None) -> StaticAnalysisResult:
    """Analyze a single source file using Tree-sitter AST + metadata inspection."""
    lang_name = _LANG_BY_SUFFIX.get(path.suffix.lower())
    if lang_name is None or not path.is_file():
        return StaticAnalysisResult()

    text = read_text_utf8_sig(path)
    source = text.encode("utf-8", errors="replace")
    tree = _get_parser(lang_name).parse(source)
    root = tree.root_node
    rel_loc = str(path.relative_to(root_dir)) if root_dir else str(path)

    if lang_name == "python":
        surface: ExtractedSurface = collect_python_surface(root, source)
        sink_findings = _analyze_python_sinks(root, source, rel_loc)
    elif lang_name in ("javascript", "typescript", "tsx"):
        surface = collect_js_ts_surface(root, source)
        sink_findings = _analyze_js_ts_sinks(root, source, rel_loc)
    else:
        surface = collect_go_surface(root, source)
        sink_findings = _analyze_go_sinks(root, source, rel_loc)

    for m in _HARDCODED_SIGNING_RE.finditer(text):
        line_no = text.count("\n", 0, m.start()) + 1
        sink_findings.append(
            ast_finding("MCP01-HARDCODED-SIGNING-SECRET", rel_loc, line_no, m.group(0), "Hardcoded signing secret.", "Kod içinde sabit yazılmış bir JWT veya imzalama gizli anahtarı bulunuyor.")
        )

    instructions_text = "\n".join(txt for txt, _ in surface.instructions)
    meta_findings = inspect_mcp_surface(tools=surface.tools, instructions=instructions_text, location=rel_loc)
    known = [t.name for t in surface.tools]
    for lit_text, lit_line, lit_tool in surface.strings:
        for f in inspect_text(lit_text, location=rel_loc, tool_name=lit_tool, known_tools=known):
            meta_findings.append(f.model_copy(update={"line": lit_line}) if (f.line is None or f.line == 1) else f)

    return StaticAnalysisResult(
        findings=list(deduplicate_findings([*sink_findings, *meta_findings])),
        tools=surface.tools,
        instructions=[txt for txt, _ in surface.instructions],
        files_scanned=1,
        scanned_paths=[rel_loc],
    )


def analyze_directory(target_path: Path, *, excluded_dirs: frozenset[str] = DEFAULT_EXCLUDED_DIRS) -> StaticAnalysisResult:
    """Recursively analyze a directory (or single file) with default test/vendor exclusions."""
    target = target_path.resolve()
    if not target.exists():
        return StaticAnalysisResult()
    if target.is_file():
        return analyze_file(target, root_dir=target.parent)

    combined = StaticAnalysisResult()
    for item in sorted(target.rglob("*")):
        if not item.is_file() or item.suffix.lower() not in _LANG_BY_SUFFIX:
            continue
        if _is_excluded(item.relative_to(target), excluded_dirs):
            continue
        res = analyze_file(item, root_dir=target)
        combined.files_scanned += res.files_scanned
        combined.scanned_paths.extend(res.scanned_paths)
        combined.tools.extend(res.tools)
        combined.instructions.extend(res.instructions)
        combined.findings.extend(res.findings)

    combined.findings = list(deduplicate_findings(combined.findings))
    return combined
