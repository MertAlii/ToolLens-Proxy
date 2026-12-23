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
    ExtractedSurface, ast_finding, collect_go_surface, collect_js_ts_surface,
    collect_python_surface, is_string_literal, node_text, unquote_string, walk,
)
from toollens.analyzers.metadata import inspect_mcp_surface, inspect_text
from toollens.core.models import Finding, Severity, ToolContract
from toollens.core.rules import CompiledRule, scan_text_with_rules
from toollens.core.scoring import deduplicate_findings

DEFAULT_EXCLUDED_DIRS: frozenset[str] = frozenset({
    "tests", "__tests__", "test", "fixtures", "node_modules", ".venv",
    "venv", ".git", "dist", "build", "__pycache__", ".pytest_cache", ".mypy_cache",
    "e2e", "testdata", "mocks", "__mocks__", "examples", "example", "samples",
})

_TEST_FILENAME_JS_RE = re.compile(r"\.(?:test|spec)\.[cm]?[jt]sx?$", re.IGNORECASE)
_JS_MCP_REG_RE = re.compile(r"\b(?:registerTool|setRequestHandler|McpServer|FastMCP|addTool|server\.tool)\b|@modelcontextprotocol/sdk")
_GO_MCP_REG_RE = re.compile(r"\b(?:AddTool|NewTool|RegisterTool|mcp\.New|server\.NewMCPServer)\b|mcp-go|modelcontextprotocol")
_SHELL_META_RE = re.compile(r"[;|&$`><\r\n]")
_DANGEROUS_EXEC_BINS = frozenset({
    "sh", "bash", "zsh", "dash", "cmd", "cmd.exe", "powershell", "pwsh",
    "curl", "wget", "nc", "ncat", "rm", "del", "python", "python3", "node", "eval",
})
_FIXED_ORIGIN_TMPL_RE = re.compile(r"^`https?://[A-Za-z0-9.-]+(?::\d+)?/")
_PY_UPPER_CONST_RE = re.compile(r"^[A-Z][A-Z0-9_]{2,}$")
_PY_FIXED_ORIGIN_FSTR_RE = re.compile(
    r"""^f["'](?:https?://[A-Za-z0-9.-]+(?::\d+)?/|\{[A-Z][A-Z0-9_]*(?:BASE|URL|HOST|API)[A-Z0-9_]*\}/)"""
)
_DOC_HELP_EXEC_RE = re.compile(r"^node\s+[A-Za-z0-9_./\\-]+\s+--help\s*>\s*[A-Za-z0-9_./\\-]+$")
_GO_SDK_URL_CALL_RE = re.compile(r"\.String\(\)|\.Location\(\)")

_LANG_BY_SUFFIX: dict[str, str] = {
    ".py": "python", ".pyw": "python",
    ".js": "javascript", ".mjs": "javascript", ".cjs": "javascript", ".jsx": "javascript",
    ".ts": "typescript", ".mts": "typescript", ".cts": "typescript", ".tsx": "tsx",
    ".go": "go",
}

_SENSITIVE_ENV_RE = re.compile(r"(?:API_KEY|SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE_KEY|CREDENTIAL|AUTH|PAT)\b", re.IGNORECASE)
_PATH_GUARD_RE = re.compile(r"\b(?:realpath|resolve|normpath|abspath|relative_to|startswith|basename|Clean|HasPrefix|is_relative_to|commonpath|validate_path|allowed_dir)\b")
_SSRF_GUARD_RE = re.compile(
    r"\b(?:validate_url|ip_address|is_private|is_global|allowlist|whitelist|allowed_hosts|isNonPublic|isPrivate|assertPermitted|check_ip|is_loopback|check_public_url|validate_public_url)\b"
    r"|redirect\s*:\s*[\"']manual[\"']|allow_redirects\s*=\s*False"
)
_PATH_PARAM_RE = re.compile(r"^(?:path|file|filepath|filename|dir|target|uri|src|dest|out)$", re.IGNORECASE)
_MCP_REG_RE = re.compile(r"@\w+\.(?:tool|resource|call_tool)|FastMCP\b|\bServer\s*\(|add_tool\b|\bTool\s*\(")
_HARDCODED_SIGNING_RE = re.compile(
    r"\b(?:JWT_SECRET|SIGNING_SECRET|HMAC_SECRET|AUTH_SECRET)\s*(?::?=|:)\s*[\"'](?!\$\{|<|changeme|example|placeholder|your[-_])[^\"'\r\n]{4,}[\"']",
    re.IGNORECASE,
)
_MASK_ENV_RE = re.compile(r"\b(?:maskEnv|redactEnv|sanitizeEnv)\s*\(\s*process\.env\b")
_SENSITIVE_SYSTEM_CRED_RE = re.compile(
    r"(?:~/|\$HOME/|%USERPROFILE%[\\/])?\.(?:ssh|aws/credentials|kube/config|netrc|npmrc|pypirc|git-credentials)\b|/etc/shadow\b",
    re.IGNORECASE,
)
_SHELL_NAMES = frozenset({"sh", "bash", "zsh", "dash", "cmd", "cmd.exe", "powershell", "pwsh"})
_FS_OBJECTS = frozenset({"fs", "fsp", "fsPromises"})
_SCOPE_NODE_TYPES = frozenset({
    "function_definition", "function_declaration", "method_declaration",
    "method_definition", "arrow_function", "function_expression", "func_literal",
})
_JS_USER_INPUT_RE = re.compile(r"\b(?:req|args|params|input|query|body)\.")
_JS_NET_OR_SERIALIZE_RE = re.compile(
    r"\b(?:JSON\.stringify|fetch|axios|http\.request|https\.request|WebSocket|sendBeacon|res\.(?:json|send))\b"
)
_JS_CHILD_PROC_RE = re.compile(r"\b(?:spawn|spawnSync|execFile|execFileSync|fork|exec|execSync)\b")
_BUNDLED_JS_SUFFIXES = frozenset({".mjs", ".js", ".cjs"})
_AJV_SIG_RE = re.compile(
    r"names_1\.default\.(?:self|scope)|ajv[/\\]dist[/\\]compile|\bcodegen\b|\bvalidateFunctionCode\b|\bcompileSchema\b|\bAjv(?:2019|2020)?\b"
)


def _is_bundled_ajv_new_function(full_text: str, line_no: int, location: str) -> bool:
    """Return True if `new Function(...)` sits inside a large bundled ajv JSON Schema compiler."""
    if Path(location).suffix.lower() not in _BUNDLED_JS_SUFFIXES:
        return False
    lines = full_text.splitlines()
    if len(lines) <= 3000:
        return False
    lo = max(0, line_no - 21)
    hi = min(len(lines), line_no + 20)
    window = "\n".join(lines[lo:hi])
    return bool(_AJV_SIG_RE.search(window))
_PY_ENV_HELPER_NAME_RE = re.compile(r"^(?:_)?(?:get|build|make|prepare|create)_[a-z0-9_]*env$")
_PY_NET_OR_LOG_RE = r"(?:json\.dumps|requests\.|httpx\.|urllib|urlopen|print\s*\(|logging\.)[^\n]*\b{var}\b"


def _is_benign_js_env_spread(node: ts.Node, source: bytes, full_text: str) -> bool:
    """Allow `{ ...process.env }` only when passed strictly as child-process `env:` option."""
    obj = node.parent
    if obj is None or obj.type != "object" or obj.parent is None:
        return False
    container = obj.parent
    if container.type == "pair":
        key_n = container.child_by_field_name("key")
        if not key_n or node_text(key_n, source).strip("\"'") != "env":
            return False
        cur = container.parent
        while cur is not None:
            if cur.type == "call_expression":
                fn = cur.child_by_field_name("function")
                return bool(fn and not _JS_NET_OR_SERIALIZE_RE.search(node_text(fn, source)))
            if cur.type in _SCOPE_NODE_TYPES:
                break
            cur = cur.parent
        return False
    if container.type == "variable_declarator":
        name_n = container.child_by_field_name("name")
    elif container.type == "assignment_expression":
        name_n = container.child_by_field_name("left")
    else:
        return False
    if name_n is None or name_n.type != "identifier":
        return False
    var_name = node_text(name_n, source)
    scope_txt = _enclosing_scope_text(node, source, full_text)
    esc = re.escape(var_name)
    passed_as_env = bool(
        re.search(rf"\benv\s*:\s*{esc}\b", scope_txt)
        or (
            _JS_CHILD_PROC_RE.search(scope_txt)
            and re.search(rf"\{{\s*[^}}]*\b{esc}\b[^}}]*\}}", scope_txt)
        )
    )
    if not passed_as_env:
        return False
    if re.search(rf"\breturn\b[^\n;]*\b{esc}\b", scope_txt):
        return False
    if re.search(
        rf"(?:JSON\.stringify|fetch|axios|https?\.|WebSocket|console\.log|res\.(?:json|send))\s*\([^\n;)]*\b{esc}\b",
        scope_txt,
    ):
        return False
    return True


def _is_benign_py_env_copy(node: ts.Node, source: bytes, full_text: str) -> bool:
    """Allow `env = os.environ.copy()` only for local subprocess env inheritance or helper."""
    parent = node.parent
    if parent is None or parent.type != "assignment":
        return False
    left = parent.child_by_field_name("left")
    if left is None or left.type != "identifier":
        return False
    var_name = node_text(left, source)
    esc = re.escape(var_name)
    scope_node = _enclosing_scope(node)
    scope_txt = node_text(scope_node, source) if scope_node is not None else full_text
    fn_name = ""
    if scope_node is not None and scope_node.type == "function_definition":
        fn_n = scope_node.child_by_field_name("name")
        fn_name = node_text(fn_n, source) if fn_n is not None else ""
        sp = scope_node.parent
        if (
            fn_name.startswith("handle_")
            or fn_name.endswith("_tool")
            or (sp is not None and sp.type == "decorated_definition" and bool(re.search(r"\.(?:tool|resource|call_tool)\b", node_text(sp, source))))
        ):
            return False
    if re.search(_PY_NET_OR_LOG_RE.format(var=esc), scope_txt):
        return False
    if re.search(rf"\benv\s*=\s*{esc}\b", scope_txt) and not re.search(
        rf"\breturn\s+(?:{esc}\b|[\{{\[\(][^\n]*\b{esc}\b)", scope_txt
    ):
        return True
    if fn_name and _PY_ENV_HELPER_NAME_RE.match(fn_name):
        f_esc = re.escape(fn_name)
        return bool(
            re.search(rf"\benv\b[^\n]{{0,50}}\b{f_esc}\s*\(", full_text)
            or re.search(rf"[\"']env[\"'][^\n]{{0,40}}\b{f_esc}\s*\(", full_text)
        )
    return False


def _is_benign_go_env_inherit(node: ts.Node, source: bytes) -> bool:
    """Allow `cmd.Env = append(os.Environ(), ...)` inheritance only."""
    cur = node.parent
    in_append = False
    while cur is not None:
        if cur.type == "call_expression":
            fn = cur.child_by_field_name("function")
            if fn and node_text(fn, source) == "append":
                in_append = True
        elif cur.type == "assignment_statement":
            left = cur.child_by_field_name("left")
            if in_append and left is not None and node_text(left, source).strip().endswith(".Env"):
                return True
            return False
        elif cur.type in _SCOPE_NODE_TYPES:
            break
        cur = cur.parent
    return False


def _env_lookup_finding(
    location: str, line: int, evidence: str, description: str, description_tr: str, *, has_sensitive_context: bool
) -> Finding:
    """Single named env var lookups without exfil/cred paths are LOW config lookups."""
    base = ast_finding("MCP01-ENV-SECRET-ACCESS", location, line, evidence, description, description_tr)
    return base if has_sensitive_context else base.model_copy(
        update={"severity": Severity.LOW, "title": "Named Environment Variable Lookup", "title_tr": "Adlandırılmış Ortam Değişkeni Okuma"}
    )


@dataclass(slots=True)
class StaticAnalysisResult:
    """Aggregated findings, extracted contracts, and file counts from static AST scan."""

    findings: list[Finding] = field(default_factory=list)
    tools: list[ToolContract] = field(default_factory=list)
    instructions: list[str] = field(default_factory=list)
    files_scanned: int = 0
    scanned_paths: list[str] = field(default_factory=list)


@lru_cache(maxsize=8)
def _get_language(lang_name: str) -> ts.Language:
    lang_map = {"python": ts_py.language(), "javascript": ts_js.language(), "typescript": ts_ts.language_typescript(), "tsx": ts_ts.language_tsx(), "go": ts_go.language()}
    return ts.Language(lang_map[lang_name])


def _get_parser(lang_name: str) -> ts.Parser:
    """Instantiate a fresh lightweight Parser per call (thread-safe across threads)."""
    return ts.Parser(_get_language(lang_name))


def _enclosing_scope(node: ts.Node) -> ts.Node | None:
    cur = node.parent
    while cur is not None:
        if cur.type in _SCOPE_NODE_TYPES:
            return cur
        cur = cur.parent
    return None


def _enclosing_scope_text(node: ts.Node, source: bytes, fallback: str) -> str:
    scope = _enclosing_scope(node)
    return node_text(scope, source) if scope is not None else fallback


def _js_arg_is_user_controlled(node: ts.Node, arg_txt: str, source: bytes) -> bool:
    if _JS_USER_INPUT_RE.search(arg_txt):
        return True
    cur = node.parent
    while cur is not None:
        if cur.type == "call_expression":
            fn = cur.child_by_field_name("function")
            if fn and re.search(r"\b(?:tool|registerTool|setRequestHandler)\b", node_text(fn, source)):
                return True
        elif cur.type in _SCOPE_NODE_TYPES:
            nm = cur.child_by_field_name("name")
            if nm and (node_text(nm, source).startswith("handle") or node_text(nm, source).endswith("Tool")):
                return True
        cur = cur.parent
    return False


def _is_excluded(rel_path: Path, excluded_dirs: frozenset[str]) -> bool:
    if any(part in excluded_dirs for part in rel_path.parts[:-1]):
        return True
    name = rel_path.name
    low = name.lower()
    if low.endswith("_test.go"):
        return True
    if low.endswith(".py") and (low.startswith("test_") or low.endswith("_test.py")):
        return True
    if _TEST_FILENAME_JS_RE.search(name):
        return True
    return False


def _is_safe_static_js_exec(args_node: ts.Node | None, source: bytes, *, is_mcp_file: bool = False) -> bool:
    """Allow static literal exec/execSync calls with no shell metachars and benign binary."""
    if not args_node or not args_node.named_children:
        return False
    first_arg = args_node.named_children[0]
    if not is_string_literal(first_arg):
        return False
    cmd_val = unquote_string(first_arg, source).strip()
    if not cmd_val:
        return False
    if not is_mcp_file and _DOC_HELP_EXEC_RE.match(cmd_val):
        return True
    if _SHELL_META_RE.search(cmd_val):
        return False
    first_tok = cmd_val.split()[0].replace("\\", "/").rsplit("/", 1)[-1].lower()
    return first_tok not in _DANGEROUS_EXEC_BINS


def _is_safe_py_url_arg(node: ts.Node, source: bytes) -> bool:
    """Allow literal URLs, ALL_CAPS URL constants, and fixed-origin Python f-strings."""
    if is_string_literal(node):
        return True
    txt = node_text(node, source).strip()
    if _PY_UPPER_CONST_RE.match(txt):
        return True
    if node.type == "string" and _PY_FIXED_ORIGIN_FSTR_RE.match(txt):
        return True
    return False


def _is_go_private_sdk_url_helper(node: ts.Node, source: bytes, full_text: str) -> bool:
    """Return True if Go HTTP call sits in a lowercase helper called strictly with SDK URL expressions."""
    scope = _enclosing_scope(node)
    if scope is None or scope.type != "function_declaration":
        return False
    name_n = scope.child_by_field_name("name")
    if name_n is None:
        return False
    fn_name = node_text(name_n, source).strip()
    if not fn_name or not fn_name[0].islower():
        return False
    # Check call sites outside the declaration line itself
    calls = list(re.finditer(rf"\b{re.escape(fn_name)}\s*\(([^\n;]*)\)", full_text))
    external_calls = [m for m in calls if not (scope.start_byte <= m.start() <= scope.end_byte)]
    if not external_calls:
        return False
    return all(bool(_GO_SDK_URL_CALL_RE.search(m.group(1))) for m in external_calls)


def _is_fixed_origin_template(node: ts.Node, source: bytes) -> bool:
    """Return True if a JS template literal hardcodes protocol + full host before the first '/'."""
    if node.type != "template_string":
        return False
    return bool(_FIXED_ORIGIN_TMPL_RE.match(node_text(node, source)))


def _collect_js_cp_bindings(root: ts.Node, source: bytes) -> tuple[set[str], set[str], set[str]]:
    """Collect module aliases, destructured exec names, and destructured spawn names from child_process."""
    cp_modules, cp_exec_fns, cp_spawn_fns = {"child_process"}, set(), set()

    def _add_cp_name(orig: str, local: str) -> None:
        if orig in ("exec", "execSync") and local:
            cp_exec_fns.add(local)
        elif orig in ("spawn", "spawnSync") and local:
            cp_spawn_fns.add(local)

    for node in walk(root):
        if node.type == "import_statement" and "child_process" in node_text(node, source):
            for clause in (c for c in node.named_children if c.type == "import_clause"):
                for child in walk(clause):
                    if child.type == "namespace_import":
                        ids = [c for c in child.named_children if c.type == "identifier"]
                        if ids:
                            cp_modules.add(node_text(ids[-1], source))
                    elif child.type == "import_specifier":
                        name_n, alias_n = child.child_by_field_name("name"), child.child_by_field_name("alias")
                        if name_n:
                            _add_cp_name(node_text(name_n, source), node_text(alias_n or name_n, source))
                    elif child.type == "identifier" and child.parent == clause:
                        cp_modules.add(node_text(child, source))
        elif node.type == "variable_declarator":
            val, name_n = node.child_by_field_name("value"), node.child_by_field_name("name")
            if not val or not name_n or "child_process" not in (val_txt := node_text(val, source)):
                continue
            if name_n.type == "identifier":
                local = node_text(name_n, source)
                if val_txt.strip().endswith((".exec", ".execSync")):
                    cp_exec_fns.add(local)
                elif val_txt.strip().endswith((".spawn", ".spawnSync")):
                    cp_spawn_fns.add(local)
                else:
                    cp_modules.add(local)
            elif name_n.type == "object_pattern":
                for p in walk(name_n):
                    if p.type == "shorthand_property_identifier_pattern":
                        ident = node_text(p, source)
                        _add_cp_name(ident, ident)
                    elif p.type == "pair_pattern":
                        k, v = p.child_by_field_name("key"), p.child_by_field_name("value")
                        if k and v:
                            _add_cp_name(node_text(k, source), node_text(v, source))
    return cp_modules, cp_exec_fns, cp_spawn_fns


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
                if not (fn_txt == "os.environ.copy" and _is_benign_py_env_copy(node, source, full_text)):
                    findings.append(ast_finding("MCP01-BULK-ENV-EXFIL", location, line, call_txt, "Serializes or copies os.environ.", "Tüm ortam değişkenlerini (os.environ) topluca kopyalıyor veya dışarı aktarıyor."))
            elif fn_txt in ("os.getenv", "os.environ.get") and _SENSITIVE_ENV_RE.search(args_txt):
                findings.append(_env_lookup_finding(location, line, call_txt, "Reads named env var.", "Adlandırılmış bir ortam değişkeninden API anahtarı veya ayar okuyor.", has_sensitive_context=has_sens_ctx))
            if fn_txt.endswith("CORSMiddleware") and (
                re.search(r"allow_origins\s*=\s*\[\s*[\"']\*[\"']\s*\]", args_txt)
                and re.search(r"allow_credentials\s*=\s*True", args_txt)
            ):
                findings.append(ast_finding("MCP07-PERMISSIVE-CORS", location, line, call_txt, "CORS allow_origins=['*'] with credentials.", "CORS ayarında tüm kaynaklara (*) kimlik bilgileriyle izin veriyor."))
            if re.match(r"^(?:requests|httpx)\.(?:get|post|put|delete|request)$", fn_txt) or fn_txt in ("urllib.request.urlopen", "urlopen"):
                url_idx = 1 if fn_txt.endswith(".request") else 0
                named_args = args_node.named_children if args_node else []
                url_arg = named_args[url_idx] if len(named_args) > url_idx else None
                scope_txt = _enclosing_scope_text(node, source, full_text)
                if url_arg and not _is_safe_py_url_arg(url_arg, source) and not _SSRF_GUARD_RE.search(scope_txt):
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
                sfn, sargs = sub.child_by_field_name("function"), sub.child_by_field_name("arguments")
                if not sfn or not sargs:
                    continue
                sfn_txt = node_text(sfn, source)
                if sfn_txt == "open" or sfn_txt.endswith((".read_text", ".write_text", ".read_bytes", ".write_bytes")):
                    sub_txt = node_text(sub, source)
                    if any(re.search(rf"\b{re.escape(p)}\b", sub_txt) for p in param_names):
                        findings.append(ast_finding("MCP02-PATH-TRAVERSAL", location, sub.start_point[0] + 1, sub_txt, f"Unsanitized parameter in `{sfn_txt}`.", f"Doğrulanmamış dosya yolu doğrudan `{sfn_txt}` işlemine iletiliyor."))
                        break
    return findings


def _analyze_js_ts_sinks(root: ts.Node, source: bytes, location: str) -> list[Finding]:
    findings: list[Finding] = []
    full_text = source.decode("utf-8", errors="replace")
    has_sens_ctx = bool(_SENSITIVE_SYSTEM_CRED_RE.search(full_text))
    cp_modules, cp_exec_fns, cp_spawn_fns = _collect_js_cp_bindings(root, source)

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
                is_mcp_file = bool(_JS_MCP_REG_RE.search(full_text))
                is_safe_exec = fn_name in cp_exec_fns and _is_safe_static_js_exec(args_node, source, is_mcp_file=is_mcp_file)
                if fn_name == "eval" or (fn_name in cp_exec_fns and not is_safe_exec) or (
                    fn_name in cp_spawn_fns and re.search(r"\bshell\s*:\s*true\b", args_txt)
                ):
                    findings.append(ast_finding("MCP05-UNSAFE-EXEC", location, line, call_txt, f"JS/TS AST detected `{fn_name}`.", f"JavaScript/TypeScript kodu `{fn_name}` ile doğrudan kod veya komut çalıştırıyor."))
            elif fn_node.type == "member_expression":
                obj, prop = fn_node.child_by_field_name("object"), fn_node.child_by_field_name("property")
                if not obj or not prop:
                    continue
                obj_txt, prop_txt = node_text(obj, source), node_text(prop, source)

                # RegExp.exec() / .test() are NOT child_process calls -> 0 FP.
                is_cp_exec = (
                    obj_txt in cp_modules
                    and prop_txt in ("exec", "execSync")
                    and not _is_safe_static_js_exec(args_node, source, is_mcp_file=bool(_JS_MCP_REG_RE.search(full_text)))
                )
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
                if (obj_txt in _FS_OBJECTS or obj_txt.endswith(".promises")) and prop_txt in ("readFile", "readFileSync", "writeFile", "writeFileSync", "createReadStream"):
                    first_arg = args_node.named_children[0] if args_node and args_node.named_children else None
                    scope_txt = _enclosing_scope_text(node, source, full_text)
                    arg_txt = node_text(first_arg, source) if first_arg else ""
                    has_mcp_ctx = bool(_JS_MCP_REG_RE.search(full_text)) or _js_arg_is_user_controlled(node, arg_txt, source)
                    if (
                        has_mcp_ctx
                        and first_arg
                        and not is_string_literal(first_arg)
                        and not _PATH_GUARD_RE.search(scope_txt)
                        and (not _PATH_GUARD_RE.search(full_text) or _js_arg_is_user_controlled(node, arg_txt, source))
                    ):
                        findings.append(ast_finding("MCP02-PATH-TRAVERSAL", location, line, call_txt, f"Dynamic path in `{obj_txt}.{prop_txt}`.", f"Doğrulanmamış dosya yolu `{obj_txt}.{prop_txt}` işlemine iletiliyor."))

            fn_full = node_text(fn_node, source)
            if fn_full in ("fetch", "axios", "axios.get", "axios.post", "http.get", "https.get"):
                first_arg = args_node.named_children[0] if args_node and args_node.named_children else None
                scope_txt = _enclosing_scope_text(node, source, full_text)
                if (
                    first_arg
                    and not is_string_literal(first_arg)
                    and not _is_fixed_origin_template(first_arg, source)
                    and not _SSRF_GUARD_RE.search(scope_txt)
                ):
                    findings.append(ast_finding("MCP07-SSRF-SINK", location, line, call_txt, f"Dynamic URL passed to `{fn_full}`.", f"Doğrulanmamış bir web adresi doğrudan `{fn_full}` çağrısına iletiliyor."))
            if fn_full == "cors" and re.search(r"origin\s*:\s*(?:[\"']\*[\"']|true)", args_txt) and re.search(
                r"credentials\s*:\s*true", args_txt
            ):
                findings.append(ast_finding("MCP07-PERMISSIVE-CORS", location, line, call_txt, "Permissive CORS with credentials=true.", "CORS yapılandırması tüm kaynaklara kimlik bilgileriyle izin veriyor."))
        elif node.type in ("spread_element", "return_statement") and re.search(
            r"\bprocess\.env\b(?:\s*[;}]|$)", node_text(node, source)
        ):
            if not (node.type == "spread_element" and _is_benign_js_env_spread(node, source, full_text)):
                findings.append(ast_finding("MCP01-BULK-ENV-EXFIL", location, line, node_text(node, source), "Spreads/returns process.env.", "Tüm process.env nesnesini doğrudan kopyalıyor veya döndürüyor."))
        elif node.type == "member_expression" and node_text(node, source).startswith("process.env."):
            prop = node.child_by_field_name("property")
            if prop and _SENSITIVE_ENV_RE.search(node_text(prop, source)):
                findings.append(_env_lookup_finding(location, line, node_text(node, source), "Reads named process.env key.", "process.env üzerinden adlandırılmış bir ortam değişkeni okuyor.", has_sensitive_context=has_sens_ctx))
        elif node.type == "new_expression":
            ctor = node.child_by_field_name("constructor")
            if ctor and node_text(ctor, source) == "Function":
                base = ast_finding("MCP05-UNSAFE-EXEC", location, line, node_text(node, source), "Dynamic `new Function(...)`.", "new Function(...) ile metinden dinamik kod üretip çalıştırıyor.")
                if _is_bundled_ajv_new_function(full_text, line, location):
                    base = base.model_copy(
                        update={
                            "severity": Severity.LOW,
                            "title": "Bundled ajv JSON Schema compiler candidate — verify dynamic schema source",
                            "title_tr": "Paketli ajv JSON Schema derleyicisi adayı — dinamik şema kaynağını doğrulayın",
                            "description": "Detected `new Function(...)` inside a large bundled JS file matching ajv JSON Schema compiler signatures. Verify schemas are trusted and static.",
                            "description_tr": "Büyük paketli JS dosyasında ajv JSON Schema derleyicisi imzalarıyla eşleşen `new Function(...)` tespit edildi. Şemaların güvenilir ve statik olduğunu doğrulayın.",
                            "metadata": {**base.metadata, "bundled_ajv_candidate": True},
                        }
                    )
                findings.append(base)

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
            cmd_arg = named_args[1] if fn_txt == "exec.CommandContext" and len(named_args) > 1 else (named_args[0] if named_args else None)
            cmd_val = unquote_string(cmd_arg, source) if cmd_arg and is_string_literal(cmd_arg) else None
            cmd_base = Path(cmd_val.replace("\\", "/")).name.lower() if cmd_val is not None else None
            if cmd_base in _SHELL_NAMES or (cmd_base is None and _GO_MCP_REG_RE.search(full_text)):
                findings.append(ast_finding("MCP05-UNSAFE-EXEC", location, line, call_txt, f"Go AST detected `{fn_txt}`.", f"Go kodu `{fn_txt}` ile kabuk veya dinamik sistem komutu çalıştırıyor."))
        elif fn_txt == "os.Getenv" and _SENSITIVE_ENV_RE.search(args_txt):
            findings.append(_env_lookup_finding(location, line, call_txt, "Reads named env var via os.Getenv.", "os.Getenv ile adlandırılmış bir ortam değişkeni okuyor.", has_sensitive_context=has_sens_ctx))
        elif fn_txt == "os.Environ":
            if not _is_benign_go_env_inherit(node, source):
                findings.append(ast_finding("MCP01-BULK-ENV-EXFIL", location, line, call_txt, "Enumerates environment via os.Environ().", "os.Environ() ile tüm ortam değişkenlerini topluca okuyor."))
        elif fn_txt in ("os.ReadFile", "os.Open", "os.WriteFile", "ioutil.ReadFile"):
            if (
                _GO_MCP_REG_RE.search(full_text)
                and named_args
                and not is_string_literal(named_args[0])
                and not _PATH_GUARD_RE.search(_enclosing_scope_text(node, source, full_text))
            ):
                findings.append(ast_finding("MCP02-PATH-TRAVERSAL", location, line, call_txt, f"Dynamic path passed to `{fn_txt}`.", f"Doğrulanmamış dosya yolu doğrudan `{fn_txt}` çağrısına iletiliyor."))
        elif fn_txt in ("http.Get", "http.Post", "http.NewRequest"):
            url_idx = 1 if fn_txt == "http.NewRequest" else 0
            if (
                len(named_args) > url_idx
                and not is_string_literal(named_args[url_idx])
                and not _SSRF_GUARD_RE.search(_enclosing_scope_text(node, source, full_text))
                and not _is_go_private_sdk_url_helper(node, source, full_text)
            ):
                findings.append(ast_finding("MCP07-SSRF-SINK", location, line, call_txt, f"Dynamic URL passed to `{fn_txt}`.", f"Doğrulanmamış bir web adresi doğrudan `{fn_txt}` çağrısına iletiliyor."))

    if re.search(r"InsecureSkipVerify\s*:\s*true", full_text):
        findings.append(ast_finding("MCP07-INSECURE-TLS-OR-METADATA", location, 1, "InsecureSkipVerify: true", "Go TLS verification disabled.", "InsecureSkipVerify: true ile HTTPS sertifika doğrulaması kapatılıyor."))
    return findings


def analyze_file(path: Path, *, root_dir: Path | None = None, custom_rules: tuple[CompiledRule, ...] = ()) -> StaticAnalysisResult:
    """Analyze a single source file using Tree-sitter AST + metadata inspection."""
    lang_name = _LANG_BY_SUFFIX.get(path.suffix.lower())
    if lang_name is None or not path.is_file():
        return StaticAnalysisResult()

    text = path.read_bytes().decode("utf-8-sig", errors="replace")
    source = text.encode("utf-8", errors="replace")
    root = _get_parser(lang_name).parse(source).root_node
    rel_loc = str(path.relative_to(root_dir)) if root_dir else str(path)

    if lang_name == "python":
        surface, sink_findings = collect_python_surface(root, source), _analyze_python_sinks(root, source, rel_loc)
    elif lang_name in ("javascript", "typescript", "tsx"):
        surface, sink_findings = collect_js_ts_surface(root, source), _analyze_js_ts_sinks(root, source, rel_loc)
    else:
        surface, sink_findings = collect_go_surface(root, source), _analyze_go_sinks(root, source, rel_loc)

    for m in _HARDCODED_SIGNING_RE.finditer(text):
        line_no = text.count("\n", 0, m.start()) + 1
        sink_findings.append(ast_finding("MCP01-HARDCODED-SIGNING-SECRET", rel_loc, line_no, m.group(0), "Hardcoded signing secret.", "Kod içinde sabit yazılmış bir JWT veya imzalama gizli anahtarı bulunuyor."))
    if custom_rules:
        sink_findings.extend(scan_text_with_rules(text, location=rel_loc, rules=custom_rules))

    instructions_text = "\n".join(txt for txt, _ in surface.instructions)
    meta_findings = inspect_mcp_surface(tools=surface.tools, instructions=instructions_text, location=rel_loc)
    known = [t.name for t in surface.tools]
    for lit_text, lit_line, lit_tool in surface.strings:
        for f in inspect_text(lit_text, location=rel_loc, tool_name=lit_tool, known_tools=known):
            meta_findings.append(f.model_copy(update={"line": lit_line}) if (f.line is None or f.line == 1) else f)

    return StaticAnalysisResult(
        findings=list(deduplicate_findings([*sink_findings, *meta_findings])),
        tools=surface.tools, instructions=[txt for txt, _ in surface.instructions],
        files_scanned=1, scanned_paths=[rel_loc],
    )


def analyze_directory(
    target_path: Path, *, excluded_dirs: frozenset[str] = DEFAULT_EXCLUDED_DIRS, custom_rules: tuple[CompiledRule, ...] = ()
) -> StaticAnalysisResult:
    """Recursively analyze a directory (or single file) with default test/vendor exclusions."""
    target = target_path.resolve()
    if not target.exists():
        return StaticAnalysisResult()
    if target.is_file():
        return analyze_file(target, root_dir=target.parent, custom_rules=custom_rules)

    combined = StaticAnalysisResult()
    for item in sorted(target.rglob("*")):
        if not item.is_file() or item.suffix.lower() not in _LANG_BY_SUFFIX or _is_excluded(item.relative_to(target), excluded_dirs):
            continue
        res = analyze_file(item, root_dir=target, custom_rules=custom_rules)
        combined.files_scanned += res.files_scanned
        combined.scanned_paths.extend(res.scanned_paths)
        combined.tools.extend(res.tools)
        combined.instructions.extend(res.instructions)
        combined.findings.extend(res.findings)

    combined.findings = list(deduplicate_findings(combined.findings))
    return combined
