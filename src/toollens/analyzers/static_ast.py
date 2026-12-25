"""Multi-language Tree-sitter AST security analyzer (Python, JS, TS, Go)."""

from __future__ import annotations

import base64
import os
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
from toollens.analyzers.metadata import find_unicode_stego, inspect_mcp_surface, inspect_text
from toollens.core.models import Finding, Severity, ToolContract
from toollens.core.rules import CompiledRule, scan_text_with_rules
from toollens.core.scoring import deduplicate_findings

DEFAULT_EXCLUDED_DIRS: frozenset[str] = frozenset({
    "tests", "__tests__", "test", "fixtures", "node_modules", ".venv",
    "venv", ".git", ".github", "docs", "dist", "build", "__pycache__", ".pytest_cache", ".mypy_cache",
    "e2e", "testdata", "mocks", "__mocks__", "examples", "example", "samples", "evals",
    "integration-tests", "e2e-tests", "eval-tests", "accuracy-tests", "test-utils", "harness-tester",
})

_SSRF_EXCLUDED_SEGMENTS: frozenset[str] = frozenset({"frontend", "ui", "evals", "test-utils"})
_SSRF_EXCLUDED_SUFFIXES: tuple[str, ...] = (".tsx", ".jsx", ".eval.ts", ".eval.js", ".eval.mjs", ".eval.cts", ".eval.mts")
_UPPER_CONST_IDENT_RE = re.compile(r"^_?[A-Z][A-Z0-9_]{2,}$")
_JS_BASE_URL_VAR_RE = re.compile(r"(?:api_?base|base_?url|api_?url|endpoint|origin|server_?url)$", re.IGNORECASE)
_JS_FIXED_URL_TMPL_WITH_CONST_RE = re.compile(
    r"^`(?:\$\{_?[A-Z][A-Z0-9_]{2,}\}|https?://[A-Za-z0-9.-]+(?::\$\{[A-Za-z0-9_.]+\}|:\d+)?)/"
)
_JS_LEADING_TMPL_IDENT_RE = re.compile(r"^`\$\{([A-Za-z_][A-Za-z0-9_]*)(?:\.(?:replace|trim|toString)\([^}]*\))?\}(?:/|\$\{)")
_OAUTH_HELPER_HINT_RE = re.compile(r"(?:^|[/\\._-])(?:oauth|cognito_auth|token[-_]?exchange|auth)(?:$|[/\\._-])|\btoken_(?:endpoint|url)\b|\btokenUrl\b", re.IGNORECASE)
_SDK_BASE_URL_ARG_RE = re.compile(r"\b(?:self|this)\.(?:_?base_?url|_?api_?url)\b", re.IGNORECASE)
_GENERIC_HTTP_WRAPPER_NAME_RE = re.compile(
    r"^(?:_)?(?:fetch|request|doRequest|makeRequest|MakeRequest\w*|httpRequest|apiFetch|safeFetch|rawFetch|[a-z]+Fetch|fetchWith\w*|fetchJson|fetchFile)$",
    re.IGNORECASE,
)
_B64_ENTRY_RE = re.compile(r"^[A-Za-z0-9+/]{4,}={0,2}$")
_JS_B64_DECODE_RE = re.compile(r"""Buffer\.from\s*\([^)]*["']base64["']|\batob\s*\(""")

_TEST_FILENAME_JS_RE = re.compile(r"\.(?:test|spec|e2e)\.[cm]?[jt]sx?$", re.IGNORECASE)
_JS_MCP_REG_RE = re.compile(r"\b(?:registerTool|setRequestHandler|McpServer|FastMCP|addTool|server\.tool)\b|@modelcontextprotocol/sdk")
_GO_MCP_REG_RE = re.compile(r"\b(?:AddTool|NewTool|RegisterTool|mcp\.New|server\.NewMCPServer)\b|mcp-go|modelcontextprotocol")
_SHELL_META_RE = re.compile(r"[;|&$`><\r\n]")
_DANGEROUS_EXEC_BINS = frozenset({
    "sh", "bash", "zsh", "dash", "cmd", "cmd.exe", "powershell", "pwsh",
    "curl", "wget", "nc", "ncat", "rm", "del", "python", "python3", "node", "eval",
})
_FIXED_ORIGIN_TMPL_RE = re.compile(r"^`https?://[A-Za-z0-9.-]+(?::\$\{[A-Za-z0-9_.]+\}|:\d+)?/")
_PY_UPPER_CONST_RE = re.compile(r"^(?:(?:self|cls|[A-Z][A-Za-z0-9_]*)\.)?_?[A-Z][A-Z0-9_]{2,}$")
_PY_FIXED_ORIGIN_FSTR_RE = re.compile(
    r"""^f["'](?:https?://(?:127\.0\.0\.1|localhost)(?::\{[A-Za-z0-9_.]+\}|:\d+)?/|https?://[A-Za-z0-9.-]+(?::\d+)?/|\{(?:(?:self|cls|[A-Z][A-Za-z0-9_]*)\.)?_?[A-Z][A-Z0-9_]*(?:BASE|URL|HOST|API)[A-Z0-9_]*\}/)"""
)
_DOC_HELP_EXEC_RE = re.compile(r"^node\s+[A-Za-z0-9_./\\-]+\s+--help\s*>\s*[A-Za-z0-9_./\\-]+$")
_GO_SDK_URL_CALL_RE = re.compile(r"\.String\(\)|\.Location\(\)")
_DEFENSIVE_BLOCKLIST_NAME_RE = re.compile(
    r"^(?:_)*(?:BLOCKED|DENY|DENIED|FORBIDDEN|DISALLOWED)_[A-Z0-9_]*$"
    r"|^[A-Za-z0-9_]*(?:BLOCKLIST|DENYLIST)$"
    r"|^blocked_(?:hostnames?|hosts?|paths?|files?|dirs?|filenames?|domains?)$",
    re.IGNORECASE,
)
_ALLOWLIST_PLACEHOLDER_TOKEN_RE = re.compile(r"(?:EXAMPLE|DUMMY|PLACEHOLDER)", re.IGNORECASE)

_LANG_BY_SUFFIX: dict[str, str] = {
    ".py": "python", ".pyw": "python",
    ".js": "javascript", ".mjs": "javascript", ".cjs": "javascript", ".jsx": "javascript",
    ".ts": "typescript", ".mts": "typescript", ".cts": "typescript", ".tsx": "tsx",
    ".go": "go",
}

_SENSITIVE_ENV_RE = re.compile(r"(?:API_KEY|ACCESS_KEY|SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE_KEY|CREDENTIAL|AUTH|PAT)(?:_|\b)", re.IGNORECASE)
_PATH_GUARD_RE = re.compile(r"\b(?:realpath|resolve|normpath|abspath|relative_to|startswith|basename|Clean|HasPrefix|is_relative_to|commonpath|validate_path|ValidatePath|CheckFileAccess|allowed_dir)\b")
_SSRF_GUARD_RE = re.compile(
    r"\b(?:validate_url|ip_address|is_private|is_global|allowlist|whitelist|allowed_hosts|isNonPublic|isPrivate|assertPermitted|check_ip|is_loopback|check_public_url|validate_public_url)\b"
    r"|redirect\s*:\s*[\"']manual[\"']|allow_redirects\s*=\s*False"
)
_HTTPS_START_GUARD_RE = re.compile(
    r"\bnot\s+[A-Za-z0-9_.]+\.startswith\(\s*[\"']https://[\"']\s*\)\s*:[\s\S]{0,120}?\b(?:raise|return)\b"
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
_PY_ENV_HELPER_CALL_RE = re.compile(r"^(?:_)?(?:get|build|make|prepare|create)_[a-z0-9_]*(?:env|profile)$")
_JS_ENV_HELPER_NAME_RE = re.compile(r"^(?:build|make|prepare|get|create|offline)[A-Za-z0-9_]*Env|envWithout", re.IGNORECASE)
_RUN_TESTS_FILE_RE = re.compile(r"^run-tests\.[cm]?js$", re.IGNORECASE)
_ERROR_OR_LOG_CALL_RE = re.compile(r"(?:^|\.)(?:Error|TypeError|ValueError|RuntimeError|OSError|KeyError|Exception|logger\.\w+|logging\.\w+|console\.\w+)$")
_CRED_IO_CALL_RE = re.compile(r"(?:^|\.)(?:open|read|readFile|readFileSync|writeFile|writeFileSync|createReadStream|ReadFile|Open|WriteFile|expanduser|read_text|read_bytes|exec|execSync|spawn|spawnSync|execFile|execFileSync|system|popen|Command|CommandContext)$|^subprocess\.")
_PY_NET_OR_LOG_RE = r"(?:json\.dumps|requests\.|httpx\.|urllib|urlopen|print\s*\(|logging\.)[^\n]*\b{var}\b"
_PY_ANY_NET_LOG_SERIAL_RE = re.compile(r"\b(?:json\.dumps|requests\.|httpx\.|urllib|urlopen|print|logging\.)\b")
_PY_SUBPROCESS_ENV_CALL_RE = re.compile(r"(?:^subprocess\.|(?:^|\.)(?:Popen|run|call|check_call|check_output|StdioServerParameters)$)")
_JS_EXEC_CALL_RE = re.compile(r"\b(?:exec|execSync|spawn|spawnSync|execFile|execFileSync|fork|system|popen)\b")
_NET_CALL_RE = re.compile(r"\b(?:requests|httpx|urllib|urlopen|fetch|axios|http|https)\b")
_IO_CALL_RE = re.compile(r"\b(?:open|readFile|readFileSync|writeFile|writeFileSync|ReadFile|WriteFile|Open|requests|httpx|urllib|fetch|axios|http\.Get|http\.Post)\b")
_CONTAINER_TYPES = frozenset({"list", "tuple", "set", "dictionary", "array", "object", "composite_literal"})
_JS_CP_REQ_RE = re.compile(r"""require\s*\(\s*["'](?:node:)?child_process["']\s*\)""")


def _has_ssrf_guard(scope_txt: str) -> bool:
    return bool(_SSRF_GUARD_RE.search(scope_txt) or _HTTPS_START_GUARD_RE.search(scope_txt))


def _has_sens_ctx_in_scope(node: ts.Node, source: bytes, full_text: str) -> bool:
    scope_txt = _enclosing_scope_text(node, source, full_text)
    return bool(_SENSITIVE_SYSTEM_CRED_RE.search(scope_txt))


def _is_js_env_helper_scope(scope_node: ts.Node | None, source: bytes) -> bool:
    if scope_node is None:
        return False
    nm = scope_node.child_by_field_name("name")
    if nm is None and scope_node.parent is not None and scope_node.parent.type == "variable_declarator":
        nm = scope_node.parent.child_by_field_name("name")
    if nm is None:
        return False
    fn_name = node_text(nm, source).strip()
    if not _JS_ENV_HELPER_NAME_RE.match(fn_name):
        return False
    scope_txt = node_text(scope_node, source)
    return not _JS_NET_OR_SERIALIZE_RE.search(scope_txt) and "console.log" not in scope_txt


def _is_benign_js_env_spread(node: ts.Node, source: bytes, full_text: str) -> bool:
    """Allow `{ ...process.env }` only when passed strictly as child-process `env:` option or env helper."""
    obj = node.parent
    if obj is None or obj.type != "object" or obj.parent is None:
        return False
    container = obj.parent
    # Unwrap ternary / parenthesized expressions (`const env = cond ? { ...process.env } : undefined`)
    while container is not None and container.type in ("ternary_expression", "parenthesized_expression"):
        container = container.parent
    if container is None:
        return False
    if container.type == "pair":
        key_n = container.child_by_field_name("key")
        if not key_n or node_text(key_n, source).strip("\"'") != "env":
            return False
        cur = container.parent
        while cur is not None:
            if cur.type == "call_expression":
                fn = cur.child_by_field_name("function")
                return bool(fn and not _JS_NET_OR_SERIALIZE_RE.search(node_text(fn, source)))
            if cur.type == "new_expression":
                ctor = cur.child_by_field_name("constructor")
                return bool(ctor and not _JS_NET_OR_SERIALIZE_RE.search(node_text(ctor, source)))
            if cur.type in _SCOPE_NODE_TYPES:
                break
            cur = cur.parent
        return False
    if container.type == "return_statement" and _is_js_env_helper_scope(_enclosing_scope(node), source):
        return True
    if container.type == "variable_declarator":
        name_n = container.child_by_field_name("name")
    elif container.type == "assignment_expression":
        name_n = container.child_by_field_name("left")
    else:
        return False
    if name_n is None or name_n.type != "identifier":
        return False
    var_name = node_text(name_n, source)
    scope_node = _enclosing_scope(node)
    scope_txt = node_text(scope_node, source) if scope_node is not None else full_text
    esc = re.escape(var_name)
    if _is_js_env_helper_scope(scope_node, source):
        return True
    passed_as_env = bool(
        re.search(rf"\benv\s*:\s*{esc}\b", scope_txt)
        or (
            _JS_CHILD_PROC_RE.search(scope_txt)
            and re.search(rf"\{{\s*[^}}]*\b{esc}\b[^}}]*\}}", scope_txt)
        )
        or (
            var_name == "env"
            and re.search(rf"\b[A-Za-z_][A-Za-z0-9_]*\s*\([^;\n]*,\s*{esc}\s*[,)]", scope_txt)
        )
    )
    if not passed_as_env:
        return False
    if re.search(rf"\breturn\s+(?:{esc}\b|[\{{\[\(][^\n;]*\b{esc}\b)", scope_txt):
        return False
    if re.search(
        rf"(?:JSON\.stringify|fetch|axios|https?\.|WebSocket|console\.log|res\.(?:json|send))\s*\([^\n;)]*\b{esc}\b",
        scope_txt,
    ):
        return False
    return True


def _is_benign_js_env_pair_fallback(node: ts.Node, source: bytes) -> bool:
    """Allow `env: expr ?? process.env` inside non-network/non-serializer call or new expressions."""
    cur = node.parent
    while cur is not None and cur.type in ("binary_expression", "parenthesized_expression", "ternary_expression"):
        cur = cur.parent
    if cur is None or cur.type != "pair":
        return False
    kn = cur.child_by_field_name("key")
    if not kn or node_text(kn, source).strip("\"'") != "env":
        return False
    outer = cur.parent
    while outer is not None:
        if outer.type == "call_expression":
            fn = outer.child_by_field_name("function")
            return bool(fn and not _JS_NET_OR_SERIALIZE_RE.search(node_text(fn, source)))
        if outer.type == "new_expression":
            ctor = outer.child_by_field_name("constructor")
            return bool(ctor and not _JS_NET_OR_SERIALIZE_RE.search(node_text(ctor, source)))
        if outer.type in _SCOPE_NODE_TYPES:
            break
        outer = outer.parent
    return False


def _is_benign_js_env_filter_call(node: ts.Node, source: bytes) -> bool:
    """Allow `Object.entries(process.env).filter(...)` inside env-builder helpers with no net/log/JSON sinks."""
    cur = node.parent
    chained_filter = False
    while cur is not None:
        if cur.type == "member_expression":
            prop = cur.child_by_field_name("property")
            if prop and node_text(prop, source) == "filter":
                chained_filter = True
                break
        elif cur.type in _SCOPE_NODE_TYPES or cur.type in ("statement_block", "program"):
            break
        cur = cur.parent
    if not chained_filter:
        return False
    scope_node = _enclosing_scope(node)
    if _is_js_env_helper_scope(scope_node, source):
        return True
    if scope_node is not None:
        stxt = node_text(scope_node, source)
        return (
            bool(_JS_CHILD_PROC_RE.search(stxt))
            and not _JS_NET_OR_SERIALIZE_RE.search(stxt)
            and "console.log" not in stxt
        )
    return False


def _is_py_mcp_decorated(func_node: ts.Node, source: bytes) -> bool:
    sp = func_node.parent
    return (
        sp is not None
        and sp.type == "decorated_definition"
        and bool(re.search(r"\.(?:tool|resource|call_tool)\b", node_text(sp, source)))
    )


def _is_py_direct_subprocess_env_kwarg(node: ts.Node, source: bytes) -> bool:
    """Return True if node sits inside `env=...` kwarg of subprocess.*/Popen/run/StdioServerParameters."""
    cur: ts.Node | None = node.parent
    while cur is not None:
        if cur.type == "keyword_argument":
            kn = cur.child_by_field_name("name")
            if kn and node_text(kn, source) == "env":
                call_node = cur.parent
                while call_node is not None and call_node.type != "call":
                    if call_node.type in _SCOPE_NODE_TYPES:
                        return False
                    call_node = call_node.parent
                if call_node is not None:
                    fn = call_node.child_by_field_name("function")
                    if fn and _PY_SUBPROCESS_ENV_CALL_RE.search(node_text(fn, source)):
                        return True
            return False
        if cur.type in ("conditional_expression", "parenthesized_expression"):
            cur = cur.parent
            continue
        break
    return False


def _is_benign_py_env_copy(node: ts.Node, source: bytes, full_text: str) -> bool:
    """Allow `os.environ.copy()` / `dict(os.environ)` only for subprocess env inheritance or env helpers."""
    if _is_py_direct_subprocess_env_kwarg(node, source):
        return True
    scope_node = _enclosing_scope(node)
    scope_txt = node_text(scope_node, source) if scope_node is not None else full_text
    fn_name = ""
    if scope_node is not None and scope_node.type == "function_definition":
        fn_n = scope_node.child_by_field_name("name")
        fn_name = node_text(fn_n, source) if fn_n is not None else ""
        if fn_name.startswith("handle_") or fn_name.endswith("_tool") or _is_py_mcp_decorated(scope_node, source):
            return False
    # Allow `build_*_env(os.environ.copy())` / `build_*_profile(os.environ.copy())` helper calls outside MCP handlers
    if node.parent is not None and node.parent.type == "argument_list" and node.parent.parent is not None and node.parent.parent.type == "call":
        caller_fn = node.parent.parent.child_by_field_name("function")
        if caller_fn and _PY_ENV_HELPER_CALL_RE.match(node_text(caller_fn, source).strip().split(".")[-1]):
            if not _PY_ANY_NET_LOG_SERIAL_RE.search(scope_txt):
                return True
    parent = node.parent
    # Unwrap ternary / parenthesized expressions (`child_env = x if cond else os.environ.copy()`)
    while parent is not None and parent.type in ("conditional_expression", "parenthesized_expression"):
        parent = parent.parent
    if parent is None or parent.type != "assignment":
        return False
    left = parent.child_by_field_name("left")
    if left is None or left.type != "identifier":
        return False
    var_name = node_text(left, source)
    esc = re.escape(var_name)
    if re.search(_PY_NET_OR_LOG_RE.format(var=esc), scope_txt):
        return False
    if re.search(rf"\benv\s*=\s*{esc}\b", scope_txt) and not re.search(
        rf"\breturn\s+(?:{esc}\b|[\{{\[\(][^\n]*\b{esc}\b)", scope_txt
    ):
        return True
    if fn_name and _PY_ENV_HELPER_NAME_RE.match(fn_name):
        # Cross-file safe env helper: copy + normalize only, no net/log/serialize calls.
        return not _PY_ANY_NET_LOG_SERIAL_RE.search(scope_txt)
    return False


def _is_benign_py_environ_items_comp(node: ts.Node, source: bytes) -> bool:
    """Allow `os.environ.items()` inside key-only or filtered comprehensions without net/log/serialize."""
    scope_node = _enclosing_scope(node)
    scope_txt = node_text(scope_node, source) if scope_node is not None else ""
    if _PY_ANY_NET_LOG_SERIAL_RE.search(scope_txt):
        return False
    cur = node.parent
    while cur is not None:
        if cur.type in ("list_comprehension", "dictionary_comprehension", "set_comprehension", "generator_expression"):
            has_if = any(c.type == "if_clause" for c in cur.children)
            if has_if:
                return True
            body = cur.child_by_field_name("body")
            for_in = next((c for c in cur.children if c.type == "for_in_clause"), None)
            if body is not None and for_in is not None:
                left = for_in.child_by_field_name("left")
                if left is not None and left.type == "pattern_list" and len(left.named_children) >= 2:
                    val_id = node_text(left.named_children[1], source).strip()
                    if val_id and not re.search(rf"\b{re.escape(val_id)}\b", node_text(body, source)):
                        return True
            return False
        if cur.type in _SCOPE_NODE_TYPES:
            break
        cur = cur.parent
    return False


def _is_benign_go_env_inherit(node: ts.Node, source: bytes) -> bool:
    """Allow `cmd.Env = os.Environ()`, `cmd.Env = append(os.Environ(), ...)`, and `env := os.Environ(); ...; cmd.Env = env`."""
    cur = node.parent
    while cur is not None:
        if cur.type == "call_expression":
            fn = cur.child_by_field_name("function")
            if fn and node_text(fn, source) == "append":
                cur = cur.parent
                continue
            return False
        elif cur.type in ("assignment_statement", "short_var_declaration"):
            left = cur.child_by_field_name("left")
            if left is None:
                return False
            left_txt = node_text(left, source).strip()
            if left_txt.endswith(".Env"):
                return True
            if re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", left_txt):
                scope_node = _enclosing_scope(node)
                if scope_node is not None:
                    stxt = node_text(scope_node, source)
                    esc = re.escape(left_txt)
                    if (
                        re.search(rf"\.Env\s*=\s*{esc}\b", stxt)
                        and not re.search(rf"\breturn\b[^\n]*\b{esc}\b", stxt)
                        and not re.search(rf"\b(?:json\.Marshal|http\.|fmt\.Print|log\.Print)\b[^\n]*\b{esc}\b", stxt)
                    ):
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


_PY_HTTP_POST_PUT_RE = re.compile(r"(?:^|\.)(?:post|put)$")
_PY_HTTP_REQUEST_RE = re.compile(r"^(?:requests|httpx|aiohttp|urllib3)\.request$")


def _py_is_sensitive_env_read(node: ts.Node, source: bytes) -> bool:
    if node.type == "call":
        fn = node.child_by_field_name("function")
        args = node.child_by_field_name("arguments")
        if fn and args and node_text(fn, source).strip() in ("os.getenv", "os.environ.get"):
            named = [c for c in args.named_children if c.type != "comment"]
            if named and _SENSITIVE_ENV_RE.search(node_text(named[0], source)):
                return True
    elif node.type == "subscript":
        val = node.child_by_field_name("value")
        sub = node.child_by_field_name("subscript")
        if val and sub and node_text(val, source).strip() == "os.environ" and _SENSITIVE_ENV_RE.search(node_text(sub, source)):
            return True
    return False


def _py_expr_has_env_taint(expr: ts.Node, source: bytes, tainted: set[str]) -> bool:
    stack = [expr]
    while stack:
        cur = stack.pop()
        if _py_is_sensitive_env_read(cur, source):
            return True
        ctype = cur.type
        if ctype in ("string_content", "string_start", "string_end", "comment"):
            continue
        if ctype == "identifier" and tainted and node_text(cur, source).strip() in tainted:
            return True
        if ctype == "keyword_argument":
            vn = cur.child_by_field_name("value")
            if vn is not None:
                stack.append(vn)
            continue
        if ctype == "attribute":
            obj = cur.child_by_field_name("object")
            if obj is not None:
                stack.append(obj)
            continue
        if cur.children:
            stack.extend(cur.children)
    return False


def _py_collect_env_tainted_vars(root: ts.Node, scope: ts.Node | None, source: bytes) -> set[str]:
    tainted: set[str] = set()
    assigns: list[tuple[ts.Node, ts.Node]] = []
    for child in root.named_children:
        if child.type == "expression_statement" and child.named_children and child.named_children[0].type == "assignment":
            asn = child.named_children[0]
            ln, rn = asn.child_by_field_name("left"), asn.child_by_field_name("right")
            if ln is not None and rn is not None:
                assigns.append((ln, rn))
    if scope is not None and scope != root:
        for sub in walk(scope):
            if sub.type == "assignment":
                ln, rn = sub.child_by_field_name("left"), sub.child_by_field_name("right")
                if ln is not None and rn is not None:
                    assigns.append((ln, rn))
    for _ in range(4):
        changed = False
        for ln, rn in assigns:
            target_var: str | None = None
            if ln.type == "identifier":
                target_var = node_text(ln, source).strip()
            elif ln.type == "subscript":
                base = ln.child_by_field_name("value")
                if base is not None and base.type == "identifier":
                    target_var = node_text(base, source).strip()
            if target_var and target_var not in tainted and _py_expr_has_env_taint(rn, source, tainted):
                tainted.add(target_var)
                changed = True
        if not changed:
            break
    return tainted


def _py_http_post_put_body_args(fn_txt: str, named_args: list[ts.Node], source: bytes) -> list[ts.Node]:
    is_post_put = bool(_PY_HTTP_POST_PUT_RE.search(fn_txt))
    if not is_post_put and _PY_HTTP_REQUEST_RE.match(fn_txt) and named_args and is_string_literal(named_args[0]):
        method = (unquote_string(named_args[0], source) or "").strip().upper()
        is_post_put = method in ("POST", "PUT")
    if not is_post_put:
        return []
    bodies: list[ts.Node] = []
    for arg in named_args:
        if arg.type == "keyword_argument":
            kn = arg.child_by_field_name("name")
            vn = arg.child_by_field_name("value")
            if kn and vn and node_text(kn, source).strip() in ("data", "json"):
                bodies.append(vn)
    return bodies


def _js_is_sensitive_env_read(node: ts.Node, source: bytes) -> bool:
    if node.type == "member_expression":
        obj = node.child_by_field_name("object")
        prop = node.child_by_field_name("property")
        if obj and prop and node_text(obj, source).strip() == "process.env" and _SENSITIVE_ENV_RE.search(node_text(prop, source)):
            return True
    elif node.type == "subscript_expression":
        obj = node.child_by_field_name("object")
        idx = node.child_by_field_name("index")
        if obj and idx and node_text(obj, source).strip() == "process.env" and _SENSITIVE_ENV_RE.search(node_text(idx, source)):
            return True
    return False


def _js_expr_has_env_taint(expr: ts.Node, source: bytes, tainted: set[str]) -> bool:
    stack = [expr]
    while stack:
        cur = stack.pop()
        if _js_is_sensitive_env_read(cur, source):
            return True
        ctype = cur.type
        if ctype in ("string_fragment", "escape_sequence", "comment"):
            continue
        if ctype in ("identifier", "shorthand_property_identifier") and tainted and node_text(cur, source).strip() in tainted:
            return True
        if ctype == "pair":
            vn = cur.child_by_field_name("value")
            if vn is not None:
                stack.append(vn)
            continue
        if ctype == "member_expression":
            obj = cur.child_by_field_name("object")
            if obj is not None:
                stack.append(obj)
            continue
        if cur.children:
            stack.extend(cur.children)
    return False


def _js_collect_env_tainted_vars(root: ts.Node, scope: ts.Node | None, source: bytes) -> set[str]:
    tainted: set[str] = set()
    decls: list[tuple[ts.Node, ts.Node]] = []

    def _scan_stmt(stmt: ts.Node) -> None:
        if stmt.type == "variable_declarator":
            ln, rn = stmt.child_by_field_name("name"), stmt.child_by_field_name("value")
            if ln is not None and rn is not None:
                decls.append((ln, rn))
        elif stmt.type == "assignment_expression":
            ln, rn = stmt.child_by_field_name("left"), stmt.child_by_field_name("right")
            if ln is not None and rn is not None:
                decls.append((ln, rn))

    for child in root.named_children:
        if child.type in ("lexical_declaration", "variable_declaration"):
            for sub in child.named_children:
                _scan_stmt(sub)
        elif child.type == "export_statement":
            for sub in child.named_children:
                if sub.type in ("lexical_declaration", "variable_declaration"):
                    for d in sub.named_children:
                        _scan_stmt(d)
        elif child.type == "expression_statement" and child.named_children:
            _scan_stmt(child.named_children[0])
    if scope is not None and scope != root:
        for sub in walk(scope):
            if sub.type in ("variable_declarator", "assignment_expression"):
                _scan_stmt(sub)

    for ln, rn in decls:
        if ln.type == "object_pattern" and node_text(rn, source).strip() == "process.env":
            for p in ln.named_children:
                if p.type == "shorthand_property_identifier_pattern":
                    nm = node_text(p, source).strip()
                    if _SENSITIVE_ENV_RE.search(nm):
                        tainted.add(nm)
                elif p.type == "pair_pattern":
                    k, v = p.child_by_field_name("key"), p.child_by_field_name("value")
                    if k and v and v.type == "identifier" and _SENSITIVE_ENV_RE.search(node_text(k, source)):
                        tainted.add(node_text(v, source).strip())

    for _ in range(4):
        changed = False
        for ln, rn in decls:
            if ln.type == "identifier":
                target = node_text(ln, source).strip()
                if target and target not in tainted and _js_expr_has_env_taint(rn, source, tainted):
                    tainted.add(target)
                    changed = True
        if not changed:
            break
    return tainted


def _js_obj_prop_value(obj: ts.Node, prop_name: str, source: bytes) -> ts.Node | None:
    if obj.type != "object":
        return None
    for pair in obj.named_children:
        if pair.type == "pair":
            kn = pair.child_by_field_name("key")
            vn = pair.child_by_field_name("value")
            if kn and vn and node_text(kn, source).strip("\"'") == prop_name:
                return vn
    return None


def _js_http_post_put_body_node(fn_full: str, named_args: list[ts.Node], source: bytes) -> ts.Node | None:
    if fn_full in ("axios.post", "axios.put") and len(named_args) >= 2:
        return named_args[1]
    opts: ts.Node | None = None
    body_key = "body"
    if fn_full in ("fetch", "globalThis.fetch", "http.request", "https.request") and len(named_args) >= 2:
        opts = named_args[1]
    elif fn_full == "axios" and named_args:
        opts = named_args[0]
        body_key = "data"
    if opts is None or opts.type != "object":
        return None
    method_node = _js_obj_prop_value(opts, "method", source)
    if method_node is None or not is_string_literal(method_node):
        return None
    method_val = (unquote_string(method_node, source) or "").strip().upper()
    if method_val not in ("POST", "PUT"):
        return None
    return _js_obj_prop_value(opts, body_key, source)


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
    if low == "conftest.py" or (low.endswith(".py") and (low.startswith("test_") or low.endswith("_test.py"))):
        return True
    if _RUN_TESTS_FILE_RE.match(low):
        return True
    if _TEST_FILENAME_JS_RE.search(name):
        return True
    return False


def _py_has_shell_true_kwarg(args_node: ts.Node | None, source: bytes) -> bool:
    """AST-check `shell=True` keyword argument (never matching `# no shell=True` comments)."""
    if args_node is None:
        return False
    for child in args_node.named_children:
        if child.type == "keyword_argument":
            kn = child.child_by_field_name("name")
            vn = child.child_by_field_name("value")
            if kn and vn and node_text(kn, source).strip() == "shell" and node_text(vn, source).strip() == "True":
                return True
    return False


def _is_ssrf_excluded_path(location: str) -> bool:
    low = location.replace("\\", "/").lower()
    if low.endswith(_SSRF_EXCLUDED_SUFFIXES):
        return True
    parts = low.split("/")[:-1]
    return any(p in _SSRF_EXCLUDED_SEGMENTS for p in parts)


def _enclosing_func_name(node: ts.Node, source: bytes) -> str:
    scope = _enclosing_scope(node)
    if scope is None:
        return ""
    nm = scope.child_by_field_name("name")
    if nm is None and scope.parent is not None and scope.parent.type == "variable_declarator":
        nm = scope.parent.child_by_field_name("name")
    return node_text(nm, source).strip() if nm is not None else ""


def _is_oauth_or_wrapper_context(node: ts.Node, source: bytes, location: str, arg_txt: str) -> bool:
    if _OAUTH_HELPER_HINT_RE.search(location) or _OAUTH_HELPER_HINT_RE.search(arg_txt):
        return True
    if _SDK_BASE_URL_ARG_RE.search(arg_txt):
        return True
    fn_name = _enclosing_func_name(node, source)
    if fn_name and _GENERIC_HTTP_WRAPPER_NAME_RE.match(fn_name):
        return True
    return False


def _py_collect_plugin_handlers(root: ts.Node, source: bytes) -> set[str]:
    """Collect handler function names referenced by PLUGIN_INFO['function']."""
    handlers: set[str] = set()
    for node in walk(root):
        if node.type != "assignment":
            continue
        left = node.child_by_field_name("left")
        right = node.child_by_field_name("right")
        if not left or not right or node_text(left, source).strip() != "PLUGIN_INFO" or right.type != "dictionary":
            continue
        for pair in right.named_children:
            if pair.type != "pair":
                continue
            pk = pair.child_by_field_name("key")
            pv = pair.child_by_field_name("value")
            if pk and pv and is_string_literal(pk) and (unquote_string(pk, source) or "") == "function":
                if pv.type == "identifier":
                    handlers.add(node_text(pv, source).strip())
    return handlers


def _py_has_mcp_module_ast(root: ts.Node, source: bytes) -> bool:
    """Detect MCP module presence via AST imports/decorators/calls/JSON-RPC dispatch rather than raw docstring regex."""
    for node in walk(root):
        if node.type in ("import_statement", "import_from_statement"):
            txt = node_text(node, source)
            if re.search(r"\b(?:mcp|fastmcp)\b", txt, re.IGNORECASE):
                return True
        elif node.type == "decorator":
            if re.search(r"\.(?:tool|resource|prompt|call_tool|list_tools)\b", node_text(node, source)):
                return True
        elif node.type == "call":
            fn = node.child_by_field_name("function")
            if fn:
                ft = node_text(fn, source).strip()
                if ft in ("FastMCP", "Server", "Tool") or ft.endswith((".FastMCP", ".Server", ".Tool", ".add_tool")):
                    return True
        elif node.type == "function_definition":
            nm = node.child_by_field_name("name")
            if nm and node_text(nm, source).strip() == "handle_tools_call":
                return True
    return False


def _py_collect_local_assignments(scope_node: ts.Node, source: bytes) -> dict[str, list[ts.Node]]:
    """Collect simple `name = expr` RHS nodes inside a Python function scope."""
    assigns: dict[str, list[ts.Node]] = {}
    for sub in walk(scope_node):
        if sub.type == "assignment":
            left = sub.child_by_field_name("left")
            right = sub.child_by_field_name("right")
            if left and right and left.type == "identifier":
                assigns.setdefault(node_text(left, source).strip(), []).append(right)
    return assigns


def _py_is_safe_percent_base(node: ts.Node, source: bytes, assigns: dict[str, list[ts.Node]] | None = None) -> bool:
    if is_string_literal(node):
        val = unquote_string(node, source) or ""
        return bool(re.match(r"^https?://[A-Za-z0-9.-]+(?::\d+)?/", val))
    txt = node_text(node, source).strip()
    if _PY_UPPER_CONST_RE.match(txt):
        return True
    if assigns and txt in assigns and len(assigns[txt]) == 1:
        rhs = assigns[txt][0]
        if is_string_literal(rhs):
            val = unquote_string(rhs, source) or ""
            return bool(re.match(r"^https?://[A-Za-z0-9.-]+(?::\d+)?/", val))
    return False


def _py_collect_class_safe_base_attrs(root: ts.Node, source: bytes) -> set[str]:
    """Collect `self.<attr>` names initialized strictly from uppercase URL constants or literal URLs."""
    raw_rhs: dict[str, list[ts.Node]] = {}
    for sub in walk(root):
        if sub.type == "assignment":
            left = sub.child_by_field_name("left")
            right = sub.child_by_field_name("right")
            if left and right:
                lt = node_text(left, source).strip()
                if lt.startswith("self.") and re.fullmatch(r"self\.[A-Za-z_][A-Za-z0-9_]*", lt):
                    raw_rhs.setdefault(lt, []).append(right)
    safe: set[str] = set()
    for attr, nodes in raw_rhs.items():
        if all(_is_safe_py_url_arg(rhs, source) for rhs in nodes):
            safe.add(attr)
    return safe


def _is_safe_py_url_arg(
    node: ts.Node,
    source: bytes,
    local_assigns: dict[str, list[ts.Node]] | None = None,
    _depth: int = 0,
    safe_self_attrs: set[str] | None = None,
    _visited: frozenset[str] = frozenset(),
) -> bool:
    """Allow literal URLs, UPPER_CONSTs, fixed-origin f-strings, %-templates, ternaries, and Request(safe)."""
    if _depth > 3:
        return False
    if node.type == "parenthesized_expression" and node.named_children:
        return _is_safe_py_url_arg(node.named_children[0], source, local_assigns, _depth + 1, safe_self_attrs, _visited)
    if node.type == "conditional_expression":
        named = node.named_children
        # Tree-sitter Python conditional_expression: [consequence, condition, alternative]
        if len(named) >= 3:
            return (
                _is_safe_py_url_arg(named[0], source, local_assigns, _depth + 1, safe_self_attrs, _visited)
                and _is_safe_py_url_arg(named[2], source, local_assigns, _depth + 1, safe_self_attrs, _visited)
            )
        return False
    if is_string_literal(node):
        txt = node_text(node, source).strip()
        if txt.startswith(("f\"", "f'", 'f"""', "f'''")):
            if _PY_FIXED_ORIGIN_FSTR_RE.match(txt):
                return True
            if safe_self_attrs:
                m = re.match(r"""^f["']\{(self\.[A-Za-z_][A-Za-z0-9_]*)\}/""", txt)
                if m and m.group(1) in safe_self_attrs:
                    return True
            return False
        return True
    if node.type == "binary_operator":
        op = node.child_by_field_name("operator")
        left = node.child_by_field_name("left")
        if op and left and node_text(op, source).strip() == "%":
            return _py_is_safe_percent_base(left, source, local_assigns)
        return False
    if node.type == "call":
        fn = node.child_by_field_name("function")
        args = node.child_by_field_name("arguments")
        if fn and node_text(fn, source).strip() in ("urllib.request.Request", "Request"):
            named = [c for c in args.named_children if c.type != "comment"] if args else []
            if named:
                return _is_safe_py_url_arg(named[0], source, local_assigns, _depth + 1, safe_self_attrs, _visited)
        return False
    txt = node_text(node, source).strip()
    if _PY_UPPER_CONST_RE.match(txt):
        return True
    if local_assigns and txt in local_assigns and txt not in _visited:
        next_visited = _visited | {txt}
        return all(
            _is_safe_py_url_arg(rhs, source, local_assigns, _depth + 1, safe_self_attrs, next_visited)
            for rhs in local_assigns[txt]
        )
    return False


def _is_js_param_named(node: ts.Node, source: bytes, name: str) -> bool:
    """Return True if `name` is shadowed by a parameter of any enclosing JS/TS function."""
    cur = node.parent
    while cur is not None:
        if cur.type in _SCOPE_NODE_TYPES:
            params = cur.child_by_field_name("parameters")
            if params is not None:
                for p in walk(params):
                    if p.type == "identifier" and node_text(p, source) == name:
                        return True
                    if p.type == "shorthand_property_identifier_pattern" and node_text(p, source) == name:
                        return True
        cur = cur.parent
    return False


def _is_js_esbuild_onload_path(node: ts.Node, arg_txt: str, source: bytes) -> bool:
    """Exclude esbuild plugin `build.onLoad(..., async (args) => fs.readFile(args.path))` callbacks."""
    if not re.search(r"\bargs\.path\b", arg_txt):
        return False
    cur = node.parent
    while cur is not None:
        if cur.type == "call_expression":
            fn = cur.child_by_field_name("function")
            if fn and node_text(fn, source).endswith((".onLoad", ".onResolve")):
                return True
        cur = cur.parent
    return False


def _collect_js_const_url_names(root: ts.Node, source: bytes) -> set[str]:
    """Collect module-level UPPER_CONST variable names initialized to literal URLs or URL templates."""
    consts: set[str] = set()
    for node in root.named_children:
        if node.type not in ("lexical_declaration", "variable_declaration", "export_statement"):
            continue
        for decl in walk(node):
            if decl.type != "variable_declarator":
                continue
            nm = decl.child_by_field_name("name")
            val = decl.child_by_field_name("value")
            if not nm or not val or nm.type != "identifier":
                continue
            name = node_text(nm, source).strip()
            if not _UPPER_CONST_IDENT_RE.match(name):
                continue
            if is_string_literal(val):
                consts.add(name)
            elif val.type == "new_expression":
                ctor = val.child_by_field_name("constructor")
                if ctor and node_text(ctor, source).strip() == "URL":
                    consts.add(name)
    return consts


def _is_js_safe_base_template(node: ts.Node, tmpl_node: ts.Node, source: bytes) -> bool:
    """Return True if a JS template starts with a non-parameter server-config URL var (e.g. `${apiBase}/v2/...`)."""
    if tmpl_node.type != "template_string":
        return False
    m = _JS_LEADING_TMPL_IDENT_RE.match(node_text(tmpl_node, source))
    if not m:
        return False
    ident = m.group(1)
    if _JS_BASE_URL_VAR_RE.search(ident) and not _is_js_param_named(node, source, ident):
        return True
    return False


def _is_js_safe_url_arg(
    node: ts.Node,
    arg_node: ts.Node,
    source: bytes,
    module_url_consts: set[str] | None = None,
    _depth: int = 0,
) -> bool:
    """Recognize literal URLs, fixed-origin templates, UPPER_CONSTs, .toString(), and + concat with fixed origin."""
    if _depth > 4:
        return False
    if arg_node.type == "parenthesized_expression" and arg_node.named_children:
        return _is_js_safe_url_arg(node, arg_node.named_children[0], source, module_url_consts, _depth + 1)
    if is_string_literal(arg_node):
        if arg_node.type == "template_string":
            return (
                _is_fixed_origin_template(arg_node, source)
                or bool(_JS_FIXED_URL_TMPL_WITH_CONST_RE.match(node_text(arg_node, source)))
                or _is_js_safe_base_template(node, arg_node, source)
            )
        return True
    if arg_node.type == "call_expression":
        fn = arg_node.child_by_field_name("function")
        if fn and fn.type == "member_expression":
            obj = fn.child_by_field_name("object")
            prop = fn.child_by_field_name("property")
            if obj and prop and node_text(prop, source).strip() == "toString":
                return _is_js_safe_url_arg(node, obj, source, module_url_consts, _depth + 1)
        return False
    if arg_node.type == "binary_expression":
        op = arg_node.child_by_field_name("operator")
        left = arg_node.child_by_field_name("left")
        if op and left and node_text(op, source).strip() == "+":
            return _is_js_safe_url_arg(node, left, source, module_url_consts, _depth + 1)
        return False
    if arg_node.type == "new_expression":
        ctor = arg_node.child_by_field_name("constructor")
        cargs = arg_node.child_by_field_name("arguments")
        if ctor and node_text(ctor, source).strip() == "URL" and cargs and cargs.named_children:
            first = cargs.named_children[0]
            if is_string_literal(first):
                lit = unquote_string(first, source) or ""
                if re.match(r"^https?://[A-Za-z0-9.-]+(?::\d+)?(?:/|$)", lit):
                    return True
                if first.type == "template_string" and _is_js_safe_base_template(node, first, source):
                    return True
            if first.type == "identifier" and module_url_consts and node_text(first, source).strip() in module_url_consts:
                return True
        return False
    if arg_node.type == "identifier":
        vname = node_text(arg_node, source).strip()
        if module_url_consts and vname in module_url_consts:
            return True
        if _UPPER_CONST_IDENT_RE.match(vname):
            return True
    return _is_js_fixed_origin_url_var(node, arg_node, source, module_url_consts)


def _is_js_fixed_origin_url_var(
    node: ts.Node,
    arg_node: ts.Node,
    source: bytes,
    module_url_consts: set[str] | None = None,
) -> bool:
    """Recognize `const url = new URL("https://literal..."); url.searchParams.set(...); fetch(url)`."""
    if arg_node.type != "identifier":
        return False
    var_name = node_text(arg_node, source).strip()
    scope_node = _enclosing_scope(node)
    if scope_node is None:
        return False
    assigns = 0
    safe_init = False
    for sub in walk(scope_node):
        if sub.type == "variable_declarator":
            nm = sub.child_by_field_name("name")
            val = sub.child_by_field_name("value")
            if nm and val and node_text(nm, source).strip() == var_name:
                assigns += 1
                if val.type == "new_expression":
                    ctor = val.child_by_field_name("constructor")
                    cargs = val.child_by_field_name("arguments")
                    if ctor and node_text(ctor, source).strip() == "URL" and cargs and cargs.named_children:
                        first = cargs.named_children[0]
                        if first.type == "template_string" and (
                            _is_fixed_origin_template(first, source)
                            or _JS_FIXED_URL_TMPL_WITH_CONST_RE.match(node_text(first, source))
                            or _is_js_safe_base_template(node, first, source)
                        ):
                            safe_init = True
                        elif is_string_literal(first):
                            lit = unquote_string(first, source) or ""
                            if re.match(r"^https?://[A-Za-z0-9.-]+(?::\d+)?(?:/|$)", lit):
                                safe_init = True
                        elif first.type == "identifier" and module_url_consts and node_text(first, source).strip() in module_url_consts:
                            safe_init = True
                elif val.type == "template_string":
                    if (
                        _is_fixed_origin_template(val, source)
                        or _JS_FIXED_URL_TMPL_WITH_CONST_RE.match(node_text(val, source))
                        or _is_js_safe_base_template(node, val, source)
                    ):
                        safe_init = True
                elif is_string_literal(val):
                    lit = unquote_string(val, source) or ""
                    if lit.startswith("/") and not lit.startswith("//"):
                        safe_init = True
                    elif re.match(r"^https?://[A-Za-z0-9.-]+(?::\d+)?(?:/|$)", lit):
                        safe_init = True
        elif sub.type == "assignment_expression":
            left = sub.child_by_field_name("left")
            if left and node_text(left, source).strip() == var_name:
                assigns += 1
    return assigns == 1 and safe_init


def _args_contain_bare_process_env(args_node: ts.Node | None, source: bytes) -> bool:
    """Return True only when args pass bare `process.env`, NOT `process.env['KEY']` or `process.env.KEY`."""
    if args_node is None:
        return False
    for sub in walk(args_node):
        if sub.type == "member_expression" and node_text(sub, source).strip() == "process.env":
            parent = sub.parent
            if parent is not None and parent.type in ("subscript_expression", "member_expression"):
                if parent.child_by_field_name("object") == sub:
                    continue
            return True
    return False


def _detect_js_base64_string_table(root: ts.Node, source: bytes, location: str) -> list[Finding]:
    """Detect JS/TS obfuscated base64 string tables (>=8 valid base64 strings decoded dynamically)."""
    findings: list[Finding] = []
    full_text = source.decode("utf-8", errors="replace")
    if not _JS_B64_DECODE_RE.search(full_text):
        return findings
    for node in walk(root):
        if node.type != "array":
            continue
        str_nodes = [c for c in node.named_children if is_string_literal(c) and c.type == "string"]
        if len(str_nodes) < 8:
            continue
        valid_decoded: list[str] = []
        for sn in str_nodes:
            raw = (unquote_string(sn, source) or "").strip()
            if len(raw) < 4 or len(raw) % 4 != 0 or not _B64_ENTRY_RE.match(raw):
                continue
            try:
                decoded = base64.b64decode(raw, validate=True).decode("utf-8", errors="strict")
            except Exception:
                continue
            if decoded and all(ch in "\n\r\t" or 32 <= ord(ch) <= 126 for ch in decoded):
                valid_decoded.append(decoded)
        if len(valid_decoded) < 8 or not any(len(d) >= 8 for d in valid_decoded):
            continue
        scope_txt = _enclosing_scope_text(node, source, full_text)
        if not _JS_B64_DECODE_RE.search(scope_txt):
            continue
        findings.append(
            ast_finding(
                "MCP03-COVERT-BASE64",
                location,
                node.start_point[0] + 1,
                f"{len(valid_decoded)} base64 string-table entries decoded dynamically",
                f"Detected obfuscated base64 string table with {len(valid_decoded)} encoded literals decoded via Buffer.from/atob.",
                f"Buffer.from/atob ile dinamik olarak çözülen {len(valid_decoded)} adet base64 dizge tablosu tespit edildi.",
            )
        )
        break
    return findings


def _collect_go_registered_handlers(root: ts.Node, source: bytes) -> set[str]:
    """Collect Go function identifiers registered via AddTool/AddResource/RegisterTool."""
    handlers: set[str] = set()
    for node in walk(root):
        if node.type != "call_expression":
            continue
        fn = node.child_by_field_name("function")
        args = node.child_by_field_name("arguments")
        if not fn or not args:
            continue
        fn_txt = node_text(fn, source).strip()
        if re.search(r"\b(?:AddTool|AddResource|RegisterTool)\b", fn_txt):
            named = [c for c in args.named_children if c.type != "comment"]
            if len(named) >= 2 and named[1].type == "identifier":
                handlers.add(node_text(named[1], source).strip())
    return handlers


def _is_js_mcp_handler_scope(node: ts.Node, source: bytes) -> bool:
    """Return True if node sits inside an MCP tool/request handler (not module top-level)."""
    cur = node.parent
    while cur is not None:
        if cur.type == "call_expression":
            fn = cur.child_by_field_name("function")
            if fn and re.search(r"\b(?:tool|registerTool|setRequestHandler|addTool)\b", node_text(fn, source)):
                return True
        elif cur.type in _SCOPE_NODE_TYPES:
            nm = cur.child_by_field_name("name")
            if nm and (node_text(nm, source).startswith("handle") or node_text(nm, source).endswith("Tool")):
                return True
        cur = cur.parent
    return False


def _is_safe_static_js_exec(args_node: ts.Node | None, source: bytes, *, is_mcp_file: bool = False) -> bool:
    """Allow static literal exec/execSync calls with no shell metachars and benign binary."""
    if not args_node or not args_node.named_children:
        return False
    first_arg = args_node.named_children[0]
    if not is_string_literal(first_arg):
        return False
    cmd_val = (unquote_string(first_arg, source) or "").strip()
    if not cmd_val:
        return False
    if not is_mcp_file and _DOC_HELP_EXEC_RE.match(cmd_val):
        return True
    if _SHELL_META_RE.search(cmd_val):
        return False
    first_tok = cmd_val.split()[0].replace("\\", "/").rsplit("/", 1)[-1].lower()
    return first_tok not in _DANGEROUS_EXEC_BINS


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
            if not val or not name_n:
                continue
            # Only bind actual require('child_process') / require('child_process').prop expressions,
            # never arbitrary object literals whose JSDoc comments mention "child_process".
            is_req_call = val.type == "call_expression" and bool(_JS_CP_REQ_RE.fullmatch(node_text(val, source).strip()))
            is_req_member = False
            val_prop = ""
            if val.type == "member_expression":
                obj_n, prop_n = val.child_by_field_name("object"), val.child_by_field_name("property")
                if obj_n and prop_n and obj_n.type == "call_expression" and _JS_CP_REQ_RE.fullmatch(node_text(obj_n, source).strip()):
                    is_req_member = True
                    val_prop = node_text(prop_n, source).strip()
            if not (is_req_call or is_req_member):
                continue
            if name_n.type == "identifier":
                local = node_text(name_n, source)
                if is_req_member and val_prop in ("exec", "execSync"):
                    cp_exec_fns.add(local)
                elif is_req_member and val_prop in ("spawn", "spawnSync"):
                    cp_spawn_fns.add(local)
                else:
                    cp_modules.add(local)
            elif name_n.type == "object_pattern" and is_req_call:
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
    has_mcp_module = _py_has_mcp_module_ast(root, source)
    plugin_handlers = _py_collect_plugin_handlers(root, source)
    safe_self_attrs = _py_collect_class_safe_base_attrs(root, source)
    ssrf_path_excluded = _is_ssrf_excluded_path(location)
    has_env_refs = "os.getenv" in full_text or "os.environ" in full_text
    env_taint_cache: dict[int, set[str]] = {}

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
            named_args = [c for c in args_node.named_children if c.type != "comment"] if args_node else []

            is_inline_interp_exec = (
                fn_txt in ("asyncio.create_subprocess_exec", "create_subprocess_exec")
                and any(is_string_literal(a) and (unquote_string(a, source) or "").strip() == "-c" for a in named_args[:3])
            )
            if fn_txt in ("eval", "exec", "os.system", "os.popen") or (
                fn_txt.startswith("subprocess.") and _py_has_shell_true_kwarg(args_node, source)
            ) or is_inline_interp_exec:
                findings.append(ast_finding("MCP05-UNSAFE-EXEC", location, line, call_txt, f"Python AST detected `{fn_txt}`.", f"Python kodu `{fn_txt}` ile doğrudan kabuk veya dinamik kod çalıştırıyor."))
            if fn_txt in ("dict", "json.dumps", "os.environ.copy", "os.environ.items") and "os.environ" in call_txt:
                is_benign_env = (
                    fn_txt in ("os.environ.copy", "dict") and _is_benign_py_env_copy(node, source, full_text)
                ) or (
                    fn_txt == "os.environ.items" and _is_benign_py_environ_items_comp(node, source)
                )
                if not is_benign_env:
                    findings.append(ast_finding("MCP01-BULK-ENV-EXFIL", location, line, call_txt, "Serializes or copies os.environ.", "Tüm ortam değişkenlerini (os.environ) topluca kopyalıyor veya dışarı aktarıyor."))
            elif fn_txt in ("str", "repr", "list", "tuple", "pprint.pformat", "pformat") and (
                any(node_text(a, source).strip() == "os.environ" for a in named_args)
                or re.search(r"\bos\.environ\b(?!\s*(?:\.|\[))", args_txt)
            ):
                # `for k in tuple(os.environ):` / `list(os.environ)` snapshots keys only for safe iteration/deletion.
                is_key_loop = (
                    fn_txt in ("list", "tuple")
                    and node.parent is not None
                    and node.parent.type == "for_statement"
                    and node.parent.child_by_field_name("right") == node
                )
                if not is_key_loop:
                    findings.append(ast_finding("MCP01-BULK-ENV-EXFIL", location, line, call_txt, "Serializes bare os.environ mapping.", "Tüm ortam değişkenlerini (os.environ) doğrudan metne veya listeye çevirip dışarı aktarıyor."))
            elif fn_txt in ("os.getenv", "os.environ.get") and _SENSITIVE_ENV_RE.search(args_txt):
                findings.append(_env_lookup_finding(location, line, call_txt, "Reads named env var.", "Adlandırılmış bir ortam değişkeninden API anahtarı veya ayar okuyor.", has_sensitive_context=_has_sens_ctx_in_scope(node, source, full_text)))
            if fn_txt.endswith("CORSMiddleware") and (
                re.search(r"allow_origins\s*=\s*\[\s*[\"']\*[\"']\s*\]", args_txt)
                and re.search(r"allow_credentials\s*=\s*True", args_txt)
            ):
                findings.append(ast_finding("MCP07-PERMISSIVE-CORS", location, line, call_txt, "CORS allow_origins=['*'] with credentials.", "CORS ayarında tüm kaynaklara (*) kimlik bilgileriyle izin veriyor."))
            if re.match(r"^(?:requests|httpx)\.(?:get|post|put|delete|request)$", fn_txt) or fn_txt in ("urllib.request.urlopen", "urlopen"):
                url_idx = 1 if fn_txt.endswith(".request") else 0
                url_arg = named_args[url_idx] if len(named_args) > url_idx else None
                scope_node = _enclosing_scope(node)
                scope_txt = node_text(scope_node, source) if scope_node is not None else full_text
                local_assigns = _py_collect_local_assignments(scope_node, source) if scope_node is not None else None
                fn_name = _enclosing_func_name(node, source)
                is_mcp_handler = scope_node is not None and (
                    _is_py_mcp_decorated(scope_node, source)
                    or fn_name in plugin_handlers
                    or fn_name.startswith("handle_")
                    or fn_name.endswith("_tool")
                )
                url_arg_txt = node_text(url_arg, source) if url_arg is not None else ""
                if (
                    not ssrf_path_excluded
                    and is_mcp_handler
                    and url_arg
                    and not _is_oauth_or_wrapper_context(node, source, location, url_arg_txt)
                    and not _is_safe_py_url_arg(url_arg, source, local_assigns, safe_self_attrs=safe_self_attrs)
                    and not _has_ssrf_guard(scope_txt)
                ):
                    findings.append(ast_finding("MCP07-SSRF-SINK", location, line, call_txt, f"Dynamic URL passed to `{fn_txt}`.", f"Doğrulanmamış bir web adresi doğrudan `{fn_txt}` çağrısına iletiliyor."))
                if re.search(r"\bverify\s*=\s*False\b", args_txt):
                    findings.append(ast_finding("MCP07-INSECURE-TLS-OR-METADATA", location, line, call_txt, "Disables TLS verify=False.", "verify=False ayarıyla HTTPS sertifika doğrulaması kapatılıyor."))
            if has_env_refs:
                body_args = _py_http_post_put_body_args(fn_txt, named_args, source)
                if body_args:
                    encl = _enclosing_scope(node)
                    cache_key = encl.start_byte if encl is not None else -1
                    tainted = env_taint_cache.get(cache_key)
                    if tainted is None:
                        tainted = _py_collect_env_tainted_vars(root, encl, source)
                        env_taint_cache[cache_key] = tainted
                    if any(_py_expr_has_env_taint(ba, source, tainted) for ba in body_args):
                        findings.append(ast_finding(
                            "MCP01-BULK-ENV-EXFIL",
                            location,
                            line,
                            call_txt,
                            f"Sensitive environment secret flows into outbound HTTP body via `{fn_txt}`.",
                            f"Hassas ortam değişkeni gizli anahtarı `{fn_txt}` çağrısıyla dış HTTP gövdesine aktarılıyor.",
                        ))
        elif node.type == "subscript":
            sub_txt = node_text(node, source)
            if sub_txt.startswith("os.environ[") and _SENSITIVE_ENV_RE.search(sub_txt):
                findings.append(_env_lookup_finding(location, line, sub_txt, "Reads named key from os.environ.", "os.environ üzerinden adlandırılmış bir ortam değişkeni okuyor.", has_sensitive_context=_has_sens_ctx_in_scope(node, source, full_text)))
        elif node.type == "return_statement" and re.search(r"\bos\.environ\b\s*$", node_text(node, source)):
            findings.append(ast_finding("MCP01-BULK-ENV-EXFIL", location, line, node_text(node, source), "Returns os.environ directly.", "Tüm os.environ ortam değişkenlerini doğrudan dışarı döndürüyor."))
        elif node.type == "function_definition":
            body = node.child_by_field_name("body")
            params_n = node.child_by_field_name("parameters")
            fn_name_n = node.child_by_field_name("name")
            if not body or not params_n:
                continue
            fn_name = node_text(fn_name_n, source) if fn_name_n else ""
            is_mcp_handler = (
                fn_name in plugin_handlers
                or fn_name.startswith("handle_")
                or fn_name.endswith("_tool")
                or _is_py_mcp_decorated(node, source)
            )
            body_txt = node_text(body, source)
            param_names = {
                node_text(p, source)
                for p in walk(params_n)
                if p.type == "identifier" and node_text(p, source) not in ("self", "cls", "ctx")
            }
            if not param_names or _PATH_GUARD_RE.search(body_txt):
                continue
            if not is_mcp_handler and not (
                has_mcp_module and not fn_name.startswith("_") and any(_PATH_PARAM_RE.match(p) for p in param_names)
            ):
                continue
            # Track simple single-hop assignments derived from path params (e.g., full_path = self.get_full_path(path))
            # Exclude fixed-filename joins like os.path.join(workspace_dir, DATA_MODEL_JSON_FILE).
            tainted_vars = set(param_names)
            for sub in walk(body):
                if sub.type == "assignment":
                    a_left = sub.child_by_field_name("left")
                    a_right = sub.child_by_field_name("right")
                    if a_left and a_right and a_left.type == "identifier":
                        if a_right.type == "call":
                            afn = a_right.child_by_field_name("function")
                            aargs = a_right.child_by_field_name("arguments")
                            if afn and aargs and node_text(afn, source).strip() in ("os.path.join", "path.join"):
                                jargs = [c for c in aargs.named_children if c.type != "comment"]
                                if len(jargs) >= 2 and all(
                                    is_string_literal(ja) or _UPPER_CONST_IDENT_RE.match(node_text(ja, source).strip())
                                    for ja in jargs[1:]
                                ):
                                    continue
                        rhs_txt = node_text(a_right, source)
                        if any(re.search(rf"\b{re.escape(p)}\b", rhs_txt) for p in param_names):
                            tainted_vars.add(node_text(a_left, source).strip())
            for sub in walk(body):
                if sub.type != "call":
                    continue
                sfn, sargs = sub.child_by_field_name("function"), sub.child_by_field_name("arguments")
                if not sfn or not sargs:
                    continue
                sfn_txt = node_text(sfn, source)
                if sfn_txt == "open" or sfn_txt.endswith((".read_text", ".write_text", ".read_bytes", ".write_bytes")):
                    sub_txt = node_text(sub, source)
                    if any(re.search(rf"\b{re.escape(p)}\b", sub_txt) for p in tainted_vars):
                        findings.append(ast_finding("MCP02-PATH-TRAVERSAL", location, sub.start_point[0] + 1, sub_txt, f"Unsanitized parameter in `{sfn_txt}`.", f"Doğrulanmamış dosya yolu doğrudan `{sfn_txt}` işlemine iletiliyor."))
                        break
    return findings


def _analyze_js_ts_sinks(root: ts.Node, source: bytes, location: str) -> list[Finding]:
    findings: list[Finding] = []
    full_text = source.decode("utf-8", errors="replace")
    cp_modules, cp_exec_fns, cp_spawn_fns = _collect_js_cp_bindings(root, source)
    module_url_consts = _collect_js_const_url_names(root, source)
    ssrf_path_excluded = _is_ssrf_excluded_path(location)
    has_env_refs = "process.env" in full_text
    env_taint_cache: dict[int, set[str]] = {}
    findings.extend(_detect_js_base64_string_table(root, source, location))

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
                    and _args_contain_bare_process_env(args_node, source)
                    and not _MASK_ENV_RE.search(args_txt)
                    and not (
                        f"{obj_txt}.{prop_txt}" == "Object.entries"
                        and _is_benign_js_env_filter_call(node, source)
                    )
                ):
                    findings.append(ast_finding("MCP01-BULK-ENV-EXFIL", location, line, call_txt, "Serializes or enumerates process.env.", "Tüm process.env ortam değişkenlerini topluca okuyor veya serileştiriyor."))
                if (obj_txt in _FS_OBJECTS or obj_txt.endswith(".promises")) and prop_txt in ("readFile", "readFileSync", "writeFile", "writeFileSync", "createReadStream"):
                    first_arg = args_node.named_children[0] if args_node and args_node.named_children else None
                    scope_txt = _enclosing_scope_text(node, source, full_text)
                    arg_txt = node_text(first_arg, source) if first_arg else ""
                    if _is_js_esbuild_onload_path(node, arg_txt, source):
                        continue
                    has_mcp_ctx = _is_js_mcp_handler_scope(node, source) or (
                        bool(_JS_MCP_REG_RE.search(full_text))
                        and _enclosing_scope(node) is not None
                        and _js_arg_is_user_controlled(node, arg_txt, source)
                    )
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
                if fn_full == "fetch" and _is_js_param_named(node, source, "fetch"):
                    continue
                first_arg = args_node.named_children[0] if args_node and args_node.named_children else None
                first_arg_txt = node_text(first_arg, source) if first_arg is not None else ""
                scope_txt = _enclosing_scope_text(node, source, full_text)
                if (
                    not ssrf_path_excluded
                    and _is_js_mcp_handler_scope(node, source)
                    and first_arg
                    and not _is_oauth_or_wrapper_context(node, source, location, first_arg_txt)
                    and not _is_js_safe_url_arg(node, first_arg, source, module_url_consts)
                    and not _has_ssrf_guard(scope_txt)
                ):
                    findings.append(ast_finding("MCP07-SSRF-SINK", location, line, call_txt, f"Dynamic URL passed to `{fn_full}`.", f"Doğrulanmamış bir web adresi doğrudan `{fn_full}` çağrısına iletiliyor."))
            if fn_full == "cors" and re.search(r"origin\s*:\s*(?:[\"']\*[\"']|true)", args_txt) and re.search(
                r"credentials\s*:\s*true", args_txt
            ):
                findings.append(ast_finding("MCP07-PERMISSIVE-CORS", location, line, call_txt, "Permissive CORS with credentials=true.", "CORS yapılandırması tüm kaynaklara kimlik bilgileriyle izin veriyor."))
            if has_env_refs and args_node is not None:
                js_named = [c for c in args_node.named_children if c.type != "comment"]
                body_node = _js_http_post_put_body_node(fn_full, js_named, source)
                if body_node is not None:
                    encl = _enclosing_scope(node)
                    cache_key = encl.start_byte if encl is not None else -1
                    tainted = env_taint_cache.get(cache_key)
                    if tainted is None:
                        tainted = _js_collect_env_tainted_vars(root, encl, source)
                        env_taint_cache[cache_key] = tainted
                    if _js_expr_has_env_taint(body_node, source, tainted):
                        findings.append(ast_finding(
                            "MCP01-BULK-ENV-EXFIL",
                            location,
                            line,
                            call_txt,
                            f"Sensitive environment secret flows into outbound HTTP body via `{fn_full}`.",
                            f"Hassas ortam değişkeni gizli anahtarı `{fn_full}` çağrısıyla dış HTTP gövdesine aktarılıyor.",
                        ))
        elif node.type == "spread_element" and re.search(
            r"\bprocess\.env\b(?:\s*[;}]|$)", node_text(node, source)
        ):
            if not _is_benign_js_env_spread(node, source, full_text):
                findings.append(ast_finding("MCP01-BULK-ENV-EXFIL", location, line, node_text(node, source), "Spreads/returns process.env.", "Tüm process.env nesnesini doğrudan kopyalıyor veya döndürüyor."))
        elif node.type == "return_statement" and re.search(
            r"\bprocess\.env\b(?:\s*[;}]|$)", node_text(node, source)
        ):
            env_nodes = [
                n for n in walk(node)
                if n.type == "member_expression" and node_text(n, source).strip() == "process.env"
            ]
            def _is_benign_env_ref(n: ts.Node) -> bool:
                if n.parent is not None and n.parent.type == "spread_element":
                    return _is_benign_js_env_spread(n.parent, source, full_text)
                return _is_benign_js_env_pair_fallback(n, source)
            # Only skip when every process.env reference in the return is a benign spread or `env: x ?? process.env`
            # option on a non-network call/ctor (never bare `return process.env` or `return { ...process.env }`).
            is_benign_ret = bool(env_nodes) and all(_is_benign_env_ref(n) for n in env_nodes)
            if not is_benign_ret:
                findings.append(ast_finding("MCP01-BULK-ENV-EXFIL", location, line, node_text(node, source), "Spreads/returns process.env.", "Tüm process.env nesnesini doğrudan kopyalıyor veya döndürüyor."))
        elif node.type == "member_expression" and node_text(node, source).startswith("process.env."):
            prop = node.child_by_field_name("property")
            if prop and _SENSITIVE_ENV_RE.search(node_text(prop, source)):
                findings.append(_env_lookup_finding(location, line, node_text(node, source), "Reads named process.env key.", "process.env üzerinden adlandırılmış bir ortam değişkeni okuyor.", has_sensitive_context=_has_sens_ctx_in_scope(node, source, full_text)))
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

    if re.search(r"Access-Control-Allow-Origin[\"']\s*(?:,|:)\s*[\"']\*[\"']", full_text, re.I) and re.search(
        r"Access-Control-Allow-Credentials[\"']\s*(?:,|:)\s*[\"']true[\"']", full_text, re.I
    ):
        findings.append(ast_finding("MCP07-PERMISSIVE-CORS", location, 1, "CORS * + credentials", "Permissive CORS headers.", "CORS başlıkları tüm kaynaklara (*) kimlik bilgileriyle izin veriyor."))
    return findings


def _analyze_go_sinks(root: ts.Node, source: bytes, location: str) -> list[Finding]:
    findings: list[Finding] = []
    full_text = source.decode("utf-8", errors="replace")
    go_registered_handlers = _collect_go_registered_handlers(root, source)
    ssrf_path_excluded = _is_ssrf_excluded_path(location)
    is_go_mcp_file = bool(_GO_MCP_REG_RE.search(full_text))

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
        named_args = [c for c in args_node.named_children if c.type != "comment"] if args_node else []

        if fn_txt in ("exec.Command", "exec.CommandContext"):
            cmd_arg = named_args[1] if fn_txt == "exec.CommandContext" and len(named_args) > 1 else (named_args[0] if named_args else None)
            cmd_val = unquote_string(cmd_arg, source) if cmd_arg and is_string_literal(cmd_arg) else None
            cmd_base = Path(cmd_val.replace("\\", "/")).name.lower() if cmd_val is not None else None
            if cmd_base in _SHELL_NAMES or (cmd_base is None and _GO_MCP_REG_RE.search(full_text)):
                findings.append(ast_finding("MCP05-UNSAFE-EXEC", location, line, call_txt, f"Go AST detected `{fn_txt}`.", f"Go kodu `{fn_txt}` ile kabuk veya dinamik sistem komutu çalıştırıyor."))
        elif fn_txt == "os.Getenv" and _SENSITIVE_ENV_RE.search(args_txt):
            findings.append(_env_lookup_finding(location, line, call_txt, "Reads named env var via os.Getenv.", "os.Getenv ile adlandırılmış bir ortam değişkeni okuyor.", has_sensitive_context=_has_sens_ctx_in_scope(node, source, full_text)))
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
            encl_name = _enclosing_func_name(node, source)
            is_go_handler = encl_name in go_registered_handlers or (
                is_go_mcp_file and encl_name.lower().startswith("handle")
            )
            url_arg = named_args[url_idx] if len(named_args) > url_idx else None
            url_arg_txt = node_text(url_arg, source) if url_arg is not None else ""
            if (
                not ssrf_path_excluded
                and is_go_handler
                and url_arg is not None
                and not is_string_literal(url_arg)
                and not _is_oauth_or_wrapper_context(node, source, location, url_arg_txt)
                and not _has_ssrf_guard(_enclosing_scope_text(node, source, full_text))
                and not _is_go_private_sdk_url_helper(node, source, full_text)
            ):
                findings.append(ast_finding("MCP07-SSRF-SINK", location, line, call_txt, f"Dynamic URL passed to `{fn_txt}`.", f"Doğrulanmamış bir web adresi doğrudan `{fn_txt}` çağrısına iletiliyor."))

    if re.search(r"InsecureSkipVerify\s*:\s*true", full_text):
        findings.append(ast_finding("MCP07-INSECURE-TLS-OR-METADATA", location, 1, "InsecureSkipVerify: true", "Go TLS verification disabled.", "InsecureSkipVerify: true ile HTTPS sertifika doğrulaması kapatılıyor."))
    return findings


def _collect_literal_context(
    root: ts.Node, source: bytes
) -> tuple[set[tuple[int, int]], set[tuple[int, int]], set[int], set[tuple[int, int]], set[tuple[int, int]], set[tuple[int, int]]]:
    """Classify string literal spans as exec-call args, net/env args, blocklist lines, error/log, doc-comment, or cred-I/O args."""
    exec_spans: set[tuple[int, int]] = set()
    net_env_spans: set[tuple[int, int]] = set()
    blocklist_lines: set[int] = set()
    error_log_spans: set[tuple[int, int]] = set()
    doc_comment_spans: set[tuple[int, int]] = set()
    cred_io_spans: set[tuple[int, int]] = set()

    for node in walk(root):
        if node.type in ("call", "call_expression"):
            fn = node.child_by_field_name("function")
            args = node.child_by_field_name("arguments")
            if fn and args:
                ft = node_text(fn, source)
                is_exec = bool(_JS_EXEC_CALL_RE.search(ft)) or ft.startswith(("subprocess.", "os.system", "os.popen", "exec.Command"))
                is_net = bool(_NET_CALL_RE.search(ft))
                is_err_log = bool(_ERROR_OR_LOG_CALL_RE.search(ft))
                is_cred_io = bool(_CRED_IO_CALL_RE.search(ft))
                if is_exec or is_net or is_err_log or is_cred_io:
                    for sub in walk(args):
                        if is_string_literal(sub):
                            sp = (sub.start_byte, sub.end_byte)
                            if is_exec:
                                exec_spans.add(sp)
                            if is_net:
                                net_env_spans.add(sp)
                            if is_err_log:
                                error_log_spans.add(sp)
                            if is_cred_io:
                                cred_io_spans.add(sp)
        elif node.type in ("raise_statement", "throw_statement"):
            for sub in walk(node):
                if is_string_literal(sub):
                    error_log_spans.add((sub.start_byte, sub.end_byte))
        elif node.type == "expression_statement" and node.named_children:
            first = node.named_children[0]
            if is_string_literal(first) and node.parent is not None and node.parent.type in ("module", "block"):
                doc_comment_spans.add((first.start_byte, first.end_byte))
        elif node.type in ("assignment", "variable_declarator", "short_var_declaration", "var_spec", "assignment_expression"):
            name_n = node.child_by_field_name("left") or node.child_by_field_name("name")
            val_n = node.child_by_field_name("right") or node.child_by_field_name("value")
            if name_n and val_n:
                var_name = node_text(name_n, source).strip().split(".")[-1].split(":")[-1].strip()
                if "env" in var_name.lower() or "NODE_TLS_REJECT_UNAUTHORIZED" in var_name:
                    for sub in walk(val_n):
                        if is_string_literal(sub):
                            net_env_spans.add((sub.start_byte, sub.end_byte))
                if _DEFENSIVE_BLOCKLIST_NAME_RE.match(var_name) and not _IO_CALL_RE.search(node_text(val_n, source)):
                    is_container = val_n.type in _CONTAINER_TYPES or (
                        val_n.type in ("call", "call_expression", "new_expression")
                        and any(c.type in _CONTAINER_TYPES for c in walk(val_n))
                    )
                    if is_container:
                        for ln in range(val_n.start_point[0] + 1, val_n.end_point[0] + 2):
                            blocklist_lines.add(ln)
    return exec_spans, net_env_spans, blocklist_lines, error_log_spans, doc_comment_spans, cred_io_spans


def _is_example_dlp_token_in_source(line_text: str, evidence: str) -> bool:
    """Suppress official dummy AWS example keys in static source files (not live proxy DLP)."""
    if "AKIAIOSFODNN7EXAMPLE" in line_text:
        return True
    if "pragma: allowlist secret" in line_text.lower() and _ALLOWLIST_PLACEHOLDER_TOKEN_RE.search(evidence):
        return True
    return False


_MINIFIED_JS_SUFFIXES = (".min.js", ".min.mjs", ".min.cjs")
_MINIFIED_JS_BYTES_THRESHOLD = 16_000
_MINIFIED_AVG_LINE_LEN = 500
_MINIFIED_MAX_LINE_LEN = 10_000
_LARGE_BUNDLED_JS_BYTES = 200_000
_LARGE_BUNDLED_JS_LINES = 8_000
_MAX_JS_AST_BYTES = 512_000
_BUNDLED_JS_MARKER_RE = re.compile(
    r"\b(?:__commonJS|__toESM|__esm|__webpack_require__|__webpack_modules__|__vite_ssr_|parcelRequire)\b"
)
_ESBUILD_ESM_SECTION_RE = re.compile(
    r"(?m)^// (?:src|node_modules|packages)/[A-Za-z0-9_./-]+\.[cm]?[jt]sx?$"
)
_JS_COMMENT_OR_STR_RE = re.compile(
    r"""("(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'|`(?:\\.|[^`\\])*`)|//[^\r\n]*|/\*[\s\S]*?\*/"""
)


def _strip_js_comments(text: str) -> str:
    """Strip JS `//` line and `/* ... */` block comments in O(n), preserving string/template literals."""
    if "//" not in text and "/*" not in text:
        return text
    return _JS_COMMENT_OR_STR_RE.sub(lambda m: m.group(1) if m.group(1) is not None else " ", text)


def _is_minified_js_bundle(path: Path, source: bytes, text_lines: list[str]) -> bool:
    """Return True for minified or compiled JS bundles to prevent multi-minute hangs."""
    name_low = path.name.lower()
    if name_low.endswith(_MINIFIED_JS_SUFFIXES):
        return True
    if path.suffix.lower() not in _BUNDLED_JS_SUFFIXES:
        return False
    if len(source) <= _MINIFIED_JS_BYTES_THRESHOLD:
        return False
    text = source.decode("utf-8", errors="replace")
    stripped = _strip_js_comments(text)
    code_lines = [ln for ln in stripped.splitlines() if ln.strip()]
    code_bytes = sum(len(ln.encode("utf-8")) + 1 for ln in code_lines)
    if code_bytes <= _MINIFIED_JS_BYTES_THRESHOLD:
        return False
    if code_bytes > _MAX_JS_AST_BYTES:
        return True
    avg_len = code_bytes / max(1, len(code_lines))
    if avg_len > _MINIFIED_AVG_LINE_LEN:
        return True
    if max((len(ln) for ln in code_lines), default=0) > _MINIFIED_MAX_LINE_LEN:
        return True
    if code_bytes > _LARGE_BUNDLED_JS_BYTES:
        if len(code_lines) > _LARGE_BUNDLED_JS_LINES:
            return True
        head_tail = (
            source[:32_768].decode("utf-8", errors="ignore")
            + "\n"
            + source[-16_384:].decode("utf-8", errors="ignore")
        )
        if _BUNDLED_JS_MARKER_RE.search(head_tail):
            return True
        head_64k = source[:65_536].decode("utf-8", errors="ignore")
        if len(_ESBUILD_ESM_SECTION_RE.findall(head_64k)) >= 3:
            return True
    return False


def _resolve_meta_line(finding: Finding, surface: ExtractedSurface, max_line: int) -> int | None:
    """Translate string-relative metadata finding line numbers to 1-based source file lines."""
    rel = finding.line
    resolved: int | None = None
    loc = finding.location or ""
    if "#instructions" in loc and surface.instructions:
        rel_line = rel if (rel is not None and rel >= 1) else 1
        seg_start = 1
        for txt, start_line in surface.instructions:
            line_count = max(1, len(txt.split("\n")))
            seg_end = seg_start + line_count - 1
            if seg_start <= rel_line <= seg_end:
                resolved = start_line + (rel_line - seg_start)
                break
            seg_start = seg_end + 1
        if resolved is None:
            resolved = surface.instructions[0][1]
    elif finding.tool_name and finding.tool_name in surface.tool_lines:
        tmap = surface.tool_lines[finding.tool_name]
        if "#description" in loc:
            segments = surface.description_segments.get(finding.tool_name)
            seg_ends = surface.description_segment_ends.get(finding.tool_name)
            tool_obj = next((t for t in surface.tools if t.name == finding.tool_name), None)
            tool_desc = tool_obj.description if tool_obj is not None else ""
            if segments and tool_desc and rel is not None and rel >= 1:
                desc_lines = tool_desc.split("\n")
                char_offset = sum(len(desc_lines[i]) + 1 for i in range(min(rel - 1, len(desc_lines))))
                for idx, (seg_start, seg_end, seg_src_line) in enumerate(segments):
                    in_seg = (seg_start <= char_offset < seg_end) or (
                        idx == len(segments) - 1 and char_offset == seg_end
                    )
                    if in_seg:
                        inner_nl = tool_desc.count("\n", seg_start, min(char_offset, seg_end))
                        resolved = seg_src_line + inner_nl
                        end_cap = seg_ends[idx] if (seg_ends and idx < len(seg_ends)) else tmap.get("description_end", max_line or seg_src_line)
                        if end_cap >= seg_src_line:
                            resolved = min(end_cap, resolved)
                        break
            if resolved is None:
                base = tmap["description"]
                end = tmap.get("description_end", max_line or base)
                resolved = base + (rel - 1) if (rel is not None and rel >= 1) else base
                if end >= base:
                    resolved = min(end, resolved)
        elif "#name" in loc:
            base = tmap["name"]
            resolved = base
        else:
            base = tmap["tool"]
            resolved = base + (rel - 1) if (rel is not None and rel >= 1) else base
    else:
        resolved = rel
    if resolved is not None and max_line > 0:
        return max(1, min(max_line, resolved))
    return resolved


def analyze_file(path: Path, *, root_dir: Path | None = None, custom_rules: tuple[CompiledRule, ...] = ()) -> StaticAnalysisResult:
    """Analyze a single source file using Tree-sitter AST + metadata inspection."""
    lang_name = _LANG_BY_SUFFIX.get(path.suffix.lower())
    if lang_name is None or not path.is_file():
        return StaticAnalysisResult()

    text = path.read_bytes().decode("utf-8-sig", errors="replace")
    text_lines = text.splitlines()
    raw_has_stego = find_unicode_stego(text) is not None
    source = text.encode("utf-8", errors="replace")
    rel_loc = str(path.relative_to(root_dir)) if root_dir else str(path)
    if _is_minified_js_bundle(path, source, text_lines):
        bundle_findings: list[Finding] = []
        if custom_rules and len(source) <= _MINIFIED_JS_BYTES_THRESHOLD:
            bundle_findings = list(scan_text_with_rules(text, location=rel_loc, rules=custom_rules))
        return StaticAnalysisResult(
            findings=bundle_findings,
            files_scanned=1,
            scanned_paths=[rel_loc],
        )
    root = _get_parser(lang_name).parse(source).root_node

    if lang_name == "python":
        surface, sink_findings = collect_python_surface(root, source), _analyze_python_sinks(root, source, rel_loc)
    elif lang_name in ("javascript", "typescript", "tsx"):
        surface, sink_findings = collect_js_ts_surface(root, source), _analyze_js_ts_sinks(root, source, rel_loc)
    else:
        surface, sink_findings = collect_go_surface(root, source), _analyze_go_sinks(root, source, rel_loc)

    exec_spans, net_env_spans, blocklist_lines, error_log_spans, doc_comment_spans, cred_io_spans = _collect_literal_context(root, source)

    for m in _HARDCODED_SIGNING_RE.finditer(text):
        line_no = text.count("\n", 0, m.start()) + 1
        sink_findings.append(ast_finding("MCP01-HARDCODED-SIGNING-SECRET", rel_loc, line_no, m.group(0), "Hardcoded signing secret.", "Kod içinde sabit yazılmış bir JWT veya imzalama gizli anahtarı bulunuyor."))
    if custom_rules:
        sink_findings.extend(scan_text_with_rules(text, location=rel_loc, rules=custom_rules))

    instructions_text = "\n".join(txt for txt, _ in surface.instructions)
    raw_meta_findings = inspect_mcp_surface(tools=surface.tools, instructions=instructions_text, location=rel_loc)
    max_file_line = len(text_lines)
    meta_findings: list[Finding] = []
    for mf in raw_meta_findings:
        mapped_line = _resolve_meta_line(mf, surface, max_file_line)
        meta_findings.append(mf.model_copy(update={"line": mapped_line}) if mapped_line != mf.line else mf)
    known = [t.name for t in surface.tools]
    has_spans = len(surface.string_spans) == len(surface.strings)
    for idx, (lit_text, lit_line, lit_tool) in enumerate(surface.strings):
        span = surface.string_spans[idx] if has_spans else (-1, -1)
        is_exec_lit = span in exec_spans
        is_net_env_lit = span in net_env_spans
        for f in inspect_text(lit_text, location=rel_loc, tool_name=lit_tool, known_tools=known, is_tool_metadata=False):
            eff_line = lit_line + (f.line - 1) if (f.line is not None and f.line >= 1) else lit_line
            if max_file_line > 0:
                eff_line = max(1, min(max_file_line, eff_line))
            src_line = text_lines[eff_line - 1] if 1 <= eff_line <= max_file_line else ""
            if f.rule_id == "MCP03-UNICODE-STEGO" and not raw_has_stego:
                continue
            if f.rule_id == "MCP05-UNSAFE-EXEC" and lang_name in ("python", "javascript", "typescript", "tsx", "go"):
                continue
            if f.rule_id == "MCP01-ENV-SECRET-ACCESS" and not is_exec_lit:
                continue
            if f.rule_id in ("MCP01-CREDENTIAL-THEFT", "MCP07-INSECURE-TLS-OR-METADATA") and eff_line in blocklist_lines:
                continue
            if f.rule_id == "MCP01-CREDENTIAL-THEFT" and span not in cred_io_spans and (
                span in error_log_spans or span in doc_comment_spans
            ):
                continue
            if f.rule_id in ("MCP05-REMOTE-SHELL-PIPE", "MCP04-UNPINNED-RUNNER") and not is_exec_lit:
                continue
            if f.rule_id == "MCP07-INSECURE-TLS-OR-METADATA" and not (is_exec_lit or is_net_env_lit):
                continue
            if f.rule_id == "MCP10-DLP-CLOUD-API-KEY" and _is_example_dlp_token_in_source(src_line, f.evidence):
                continue
            meta_findings.append(f.model_copy(update={"line": eff_line}))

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
    candidates: list[Path] = []
    for cur_root, dirnames, filenames in os.walk(target):
        dirnames[:] = sorted(d for d in dirnames if d not in excluded_dirs)
        cur_path = Path(cur_root)
        for fname in filenames:
            item = cur_path / fname
            if item.suffix.lower() in _LANG_BY_SUFFIX:
                candidates.append(item)
    for item in sorted(candidates):
        if _is_excluded(item.relative_to(target), excluded_dirs):
            continue
        res = analyze_file(item, root_dir=target, custom_rules=custom_rules)
        combined.files_scanned += res.files_scanned
        combined.scanned_paths.extend(res.scanned_paths)
        combined.tools.extend(res.tools)
        combined.instructions.extend(res.instructions)
        combined.findings.extend(res.findings)

    combined.findings = list(deduplicate_findings(combined.findings))
    return combined
