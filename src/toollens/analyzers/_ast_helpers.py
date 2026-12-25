"""Shared Tree-sitter AST helpers and language extractors for static_ast.py."""

from __future__ import annotations

import ast
import json
import re
from dataclasses import dataclass, field
from typing import Iterable

from tree_sitter import Node

from toollens.core.models import EvidenceTier, Finding, Severity, ToolContract

_SENSITIVE_ENV_KEY_RE = re.compile(
    r"(?:API_KEY|ACCESS_KEY|SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE_KEY|CREDENTIAL|AUTH|PAT)(?:_|\b)",
    re.IGNORECASE,
)


@dataclass(slots=True)
class ExtractedSurface:
    """Extracted MCP contracts, instructions, and string literals from one file."""

    tools: list[ToolContract] = field(default_factory=list)
    instructions: list[tuple[str, int]] = field(default_factory=list)
    strings: list[tuple[str, int, str | None]] = field(default_factory=list)
    string_spans: list[tuple[int, int]] = field(default_factory=list)
    tool_lines: dict[str, dict[str, int]] = field(default_factory=dict)
    description_segments: dict[str, list[tuple[int, int, int]]] = field(default_factory=dict)
    description_segment_ends: dict[str, list[int]] = field(default_factory=dict)


def node_text(node: Node, source: bytes) -> str:
    return source[node.start_byte : node.end_byte].decode("utf-8", errors="replace")


def walk(node: Node) -> Iterable[Node]:
    stack = [node]
    while stack:
        curr = stack.pop()
        yield curr
        if curr.children:
            stack.extend(reversed(curr.children))


def unquote_string(node: Node, source: bytes) -> str | None:
    """Extract string contents from Python, JS/TS, or Go literal nodes."""
    raw = node_text(node, source)
    ntype = node.type
    if ntype == "string":
        if raw.startswith(('"', "'")) or raw.lower().startswith(("r", "u", "f")):
            try:
                val = ast.literal_eval(raw)
                if isinstance(val, str):
                    return val
            except Exception:
                pass
        # JS/TS string or Python f-string fallback
        if len(raw) >= 2 and raw[0] in ('"', "'") and raw[-1] == raw[0]:
            return raw[1:-1]
        if raw.startswith(("f\"", "f'", 'f"""', "f'''")):
            return raw.lstrip("f").strip("'\"")
        return raw.strip("'\"")
    if ntype in ("template_string", "raw_string_literal"):
        if len(raw) >= 2 and raw[0] == "`" and raw[-1] == "`":
            return raw[1:-1]
        return raw
    if ntype == "interpreted_string_literal":
        try:
            val = json.loads(raw)
            if isinstance(val, str):
                return val
        except Exception:
            if len(raw) >= 2:
                return raw[1:-1]
    return None


def _template_fragments_text(node: Node, source: bytes) -> str:
    """Join only static string_fragment / escape_sequence children of a JS/TS template_string.

    Strips `${...}` interpolated code expressions so YAML regexes never scan executable
    expressions like `${process.env.TOKEN}`, `${LINE_INDENT.exec(line)}`, or `${DUMMY_AUTH_TOKEN}`.
    """
    parts: list[str] = []
    for child in node.children:
        if child.type in ("string_fragment", "escape_sequence"):
            parts.append(node_text(child, source))
    return "".join(parts)


def is_string_literal(node: Node) -> bool:
    return node.type in (
        "string",
        "template_string",
        "interpreted_string_literal",
        "raw_string_literal",
    )


_AST_CATALOG: dict[str, tuple[str, Severity, str, str, str, str]] = {
    "MCP05-UNSAFE-EXEC": (
        "MCP05",
        Severity.HIGH,
        "Unsafe Dynamic or Shell Execution",
        "Güvenli Olmayan Dinamik veya Kabuk Çalıştırma",
        "Avoid eval/exec/shell execution; use parameterized argument arrays.",
        "eval/exec/kabuk çalıştırmadan kaçının; parametreli argüman dizileri kullanın.",
    ),
    "MCP01-BULK-ENV-EXFIL": (
        "MCP01",
        Severity.HIGH,
        "Bulk Environment Variable Exposure",
        "Toplu Ortam Değişkeni İfşası",
        "Expose only explicitly allowlisted non-secret environment variables.",
        "Yalnızca açıkça izin verilen gizli olmayan ortam değişkenlerini okuyun.",
    ),
    "MCP01-ENV-SECRET-ACCESS": (
        "MCP01",
        Severity.HIGH,
        "Sensitive Environment Secret Access",
        "Hassas Ortam Gizli Anahtar Erişimi",
        "Restrict access to secret environment variables inside MCP tools.",
        "MCP araçlarında gizli ortam değişkenlerine erişimi kısıtlayın.",
    ),
    "MCP02-PATH-TRAVERSAL": (
        "MCP02",
        Severity.HIGH,
        "Potential Path Traversal Sink",
        "Olası Yol Geçişi (Path Traversal) Noktası",
        "Resolve paths and verify containment within an allowed base directory.",
        "Yolları çözümleyin ve izin verilen temel dizin içinde kaldığını doğrulayın.",
    ),
    "MCP07-PERMISSIVE-CORS": (
        "MCP07",
        Severity.HIGH,
        "Permissive CORS Wildcard With Credentials",
        "Kimlik Bilgili İzin Verici CORS Yapılandırması",
        "Restrict CORS origins to an explicit trusted allowlist when credentials are enabled.",
        "Kimlik bilgileri etkinken CORS kökenlerini güvenilir izin listesiyle sınırlandırın.",
    ),
    "MCP07-SSRF-SINK": (
        "MCP07",
        Severity.HIGH,
        "Unvalidated Outbound HTTP Request (SSRF Sink)",
        "Doğrulanmamış Dış HTTP İsteği (SSRF Noktası)",
        "Validate URL schemes and resolved IPs against private/metadata ranges.",
        "URL şemalarını ve çözümlenen IP adreslerini özel/metadata aralıklarına karşı doğrulayın.",
    ),
    "MCP07-INSECURE-TLS-OR-METADATA": (
        "MCP07",
        Severity.HIGH,
        "TLS Verification Disabled",
        "TLS Doğrulaması Devre Dışı",
        "Keep TLS certificate verification enabled.",
        "TLS sertifika doğrulamasını etkin tutun.",
    ),
    "MCP01-HARDCODED-SIGNING-SECRET": (
        "MCP01",
        Severity.HIGH,
        "Hardcoded Signing or JWT Secret",
        "Sabit Kodlanmış İmzalama veya JWT Gizli Anahtarı",
        "Load signing secrets from a secure secret manager and never expose them in outputs.",
        "İmzalama anahtarlarını güvenli bir gizli anahtar yöneticisinden yükleyin.",
    ),
    "MCP03-COVERT-BASE64": (
        "MCP03",
        Severity.HIGH,
        "Base64 String-Table Obfuscation",
        "Base64 Dizge Tablosu Gizlemesi",
        "Replace obfuscated Base64 string tables with clear, auditable literals.",
        "Gizlenmiş Base64 dizge tablolarını açık ve denetlenebilir sabitlerle değiştirin.",
    ),
}


def ast_finding(
    rule_id: str,
    location: str,
    line: int,
    evidence: str,
    description: str,
    description_tr: str = "",
    tool_name: str | None = None,
) -> Finding:
    owasp_mcp, severity, title, title_tr, remediation, remediation_tr = _AST_CATALOG[rule_id]
    return Finding(
        rule_id=rule_id,
        owasp_mcp=owasp_mcp,
        title=title,
        title_tr=title_tr,
        description=description,
        description_tr=description_tr or description,
        remediation=remediation,
        remediation_tr=remediation_tr,
        severity=severity,
        evidence_tier=EvidenceTier.AST,
        location=location,
        line=line,
        evidence=evidence.strip().replace("\n", " ")[:80],
        tool_name=tool_name,
    )


def _extract_strings_and_spans(
    node: Node,
    source: bytes,
    tool_name: str | None = None,
    seen_spans: set[tuple[int, int]] | None = None,
    min_len: int = 4,
) -> tuple[list[tuple[str, int, str | None]], list[tuple[int, int]]]:
    out: list[tuple[str, int, str | None]] = []
    spans: list[tuple[int, int]] = []
    for child in walk(node):
        if not is_string_literal(child):
            continue
        span = (child.start_byte, child.end_byte)
        if seen_spans is not None:
            if span in seen_spans:
                continue
            seen_spans.add(span)
        if child.type == "template_string":
            val: str | None = _template_fragments_text(child, source)
        else:
            val = unquote_string(child, source)
        if val and len(val.strip()) >= min_len:
            out.append((val, child.start_point[0] + 1, tool_name))
            spans.append(span)
    return out, spans


def extract_strings_in_subtree(
    node: Node,
    source: bytes,
    tool_name: str | None = None,
    seen_spans: set[tuple[int, int]] | None = None,
    min_len: int = 4,
) -> list[tuple[str, int, str | None]]:
    out, _ = _extract_strings_and_spans(node, source, tool_name, seen_spans, min_len=min_len)
    return out


def collect_python_surface(root: Node, source: bytes) -> ExtractedSurface:
    """Extract Python @mcp.tool / Tool() registrations, docstrings, and handler strings."""
    surface = ExtractedSurface()
    seen_spans: set[tuple[int, int]] = set()

    for node in walk(root):
        if node.type == "decorated_definition":
            decorators = [c for c in node.children if c.type == "decorator"]
            func = next((c for c in node.children if c.type == "function_definition"), None)
            if func is None:
                continue
            fn_name_node = func.child_by_field_name("name")
            fn_name = node_text(fn_name_node, source) if fn_name_node else "unknown"
            tool_name: str | None = None
            tool_name_line = fn_name_node.start_point[0] + 1 if fn_name_node else node.start_point[0] + 1
            desc = ""
            desc_line: int | None = None
            desc_end_line: int | None = None
            is_mcp_decorator = False
            for dec in decorators:
                dec_txt = node_text(dec, source)
                if re.search(r"\.(?:tool|resource|prompt|call_tool|list_tools)\b", dec_txt):
                    is_mcp_decorator = True
                    for call in walk(dec):
                        if call.type == "keyword_argument":
                            k = call.child_by_field_name("name")
                            v = call.child_by_field_name("value")
                            if k and v and is_string_literal(v):
                                key_name = node_text(k, source)
                                val = unquote_string(v, source) or ""
                                if key_name == "name" and val:
                                    tool_name = val
                                    tool_name_line = v.start_point[0] + 1
                                    seen_spans.add((v.start_byte, v.end_byte))
                                elif key_name == "description" and val:
                                    desc = val
                                    desc_line = v.start_point[0] + 1
                                    desc_end_line = v.end_point[0] + 1
                                    seen_spans.add((v.start_byte, v.end_byte))
            if is_mcp_decorator:
                eff_name = tool_name or fn_name
                body = func.child_by_field_name("body")
                docstring = ""
                doc_line: int | None = None
                doc_end_line: int | None = None
                if body and body.named_children:
                    first = body.named_children[0]
                    if first.type == "expression_statement" and first.named_children:
                        lit = first.named_children[0]
                        if is_string_literal(lit):
                            docstring = unquote_string(lit, source) or ""
                            doc_line = lit.start_point[0] + 1
                            doc_end_line = lit.end_point[0] + 1
                            seen_spans.add((lit.start_byte, lit.end_byte))
                desc_parts: list[tuple[str, int, int]] = []
                if desc and desc_line is not None:
                    desc_parts.append((desc, desc_line, desc_end_line or desc_line))
                if docstring and doc_line is not None:
                    desc_parts.append((docstring, doc_line, doc_end_line or doc_line))
                combined_desc = "\n".join(p[0] for p in desc_parts)
                segments: list[tuple[int, int, int]] = []
                seg_ends: list[int] = []
                cursor = 0
                for idx_p, (part_txt, p_start_line, p_end_line) in enumerate(desc_parts):
                    if idx_p > 0:
                        cursor += 1
                    segments.append((cursor, cursor + len(part_txt), p_start_line))
                    seg_ends.append(p_end_line)
                    cursor += len(part_txt)
                eff_desc_line = desc_parts[0][1] if desc_parts else node.start_point[0] + 1
                eff_desc_end = desc_parts[-1][2] if desc_parts else eff_desc_line
                surface.tool_lines[eff_name] = {
                    "tool": node.start_point[0] + 1,
                    "name": tool_name_line,
                    "description": eff_desc_line,
                    "description_end": eff_desc_end,
                }
                if segments:
                    surface.description_segments[eff_name] = segments
                    surface.description_segment_ends[eff_name] = seg_ends
                params_node = func.child_by_field_name("parameters")
                props: dict[str, dict[str, str]] = {}
                if params_node:
                    for p in walk(params_node):
                        if p.type == "identifier":
                            pname = node_text(p, source)
                            if pname not in ("self", "cls", "ctx"):
                                props[pname] = {"type": "string"}
                surface.tools.append(
                    ToolContract(
                        name=eff_name,
                        description=combined_desc,
                        input_schema={"type": "object", "properties": props},
                    )
                )
                if body:
                    strs, sp = _extract_strings_and_spans(body, source, eff_name, seen_spans)
                    surface.strings.extend(strs)
                    surface.string_spans.extend(sp)

        elif node.type == "call":
            fn_node = node.child_by_field_name("function")
            if not fn_node:
                continue
            fn_txt = node_text(fn_node, source)
            if fn_txt.endswith(("Tool", ".Tool")) or fn_txt in ("FastMCP", "Server"):
                t_name = ""
                t_name_line = node.start_point[0] + 1
                t_desc = ""
                t_desc_line = node.start_point[0] + 1
                t_desc_end = t_desc_line
                args = node.child_by_field_name("arguments")
                if args:
                    for kw in args.named_children:
                        if kw.type == "keyword_argument":
                            k = kw.child_by_field_name("name")
                            v = kw.child_by_field_name("value")
                            if k and v and is_string_literal(v):
                                kname = node_text(k, source)
                                val = unquote_string(v, source) or ""
                                if kname == "name":
                                    t_name = val
                                    t_name_line = v.start_point[0] + 1
                                    seen_spans.add((v.start_byte, v.end_byte))
                                elif kname == "description":
                                    t_desc = val
                                    t_desc_line = v.start_point[0] + 1
                                    t_desc_end = v.end_point[0] + 1
                                    seen_spans.add((v.start_byte, v.end_byte))
                                elif kname == "instructions" and val:
                                    surface.instructions.append((val, v.start_point[0] + 1))
                                    seen_spans.add((v.start_byte, v.end_byte))
                if fn_txt.endswith("Tool") and (t_name or t_desc):
                    eff_tname = t_name or "unnamed_tool"
                    surface.tools.append(ToolContract(name=eff_tname, description=t_desc))
                    surface.tool_lines[eff_tname] = {
                        "tool": node.start_point[0] + 1,
                        "name": t_name_line,
                        "description": t_desc_line,
                        "description_end": t_desc_end,
                    }
                    if t_desc:
                        surface.description_segments[eff_tname] = [(0, len(t_desc), t_desc_line)]
                        surface.description_segment_ends[eff_tname] = [t_desc_end]

        elif node.type == "assignment":
            left = node.child_by_field_name("left")
            right = node.child_by_field_name("right")
            if left and right and node_text(left, source).strip() == "PLUGIN_INFO" and right.type == "dictionary":
                p_name = ""
                p_name_line = right.start_point[0] + 1
                p_desc = ""
                p_desc_line = right.start_point[0] + 1
                p_desc_end = p_desc_line
                for pair in right.named_children:
                    if pair.type != "pair":
                        continue
                    pk = pair.child_by_field_name("key")
                    pv = pair.child_by_field_name("value")
                    if not pk or not pv or not is_string_literal(pk) or not is_string_literal(pv):
                        continue
                    k_val = unquote_string(pk, source) or ""
                    v_val = unquote_string(pv, source) or ""
                    if k_val == "name":
                        p_name = v_val
                        p_name_line = pv.start_point[0] + 1
                        seen_spans.add((pv.start_byte, pv.end_byte))
                    elif k_val == "description":
                        p_desc = v_val
                        p_desc_line = pv.start_point[0] + 1
                        p_desc_end = pv.end_point[0] + 1
                        seen_spans.add((pv.start_byte, pv.end_byte))
                if p_name or p_desc:
                    eff_pname = p_name or "plugin_tool"
                    surface.tools.append(ToolContract(name=eff_pname, description=p_desc))
                    surface.tool_lines[eff_pname] = {
                        "tool": right.start_point[0] + 1,
                        "name": p_name_line,
                        "description": p_desc_line,
                        "description_end": p_desc_end,
                    }
                    if p_desc:
                        surface.description_segments[eff_pname] = [(0, len(p_desc), p_desc_line)]
                        surface.description_segment_ends[eff_pname] = [p_desc_end]

    strs, sp = _extract_strings_and_spans(root, source, None, seen_spans, min_len=6)
    surface.strings.extend(strs)
    surface.string_spans.extend(sp)
    return surface


def collect_js_ts_surface(root: Node, source: bytes) -> ExtractedSurface:
    """Extract JS/TS server.tool / registerTool / setRequestHandler tool contracts & strings."""
    surface = ExtractedSurface()
    seen_spans: set[tuple[int, int]] = set()
    for node in walk(root):
        if node.type == "call_expression":
            fn_node = node.child_by_field_name("function")
            args_node = node.child_by_field_name("arguments")
            if not fn_node or not args_node:
                continue
            fn_txt = node_text(fn_node, source)
            named_args = [c for c in args_node.named_children]
            if fn_txt.endswith((".tool", ".registerTool")) and named_args:
                if is_string_literal(named_args[0]):
                    tname = unquote_string(named_args[0], source) or "unnamed_tool"
                    tname_line = named_args[0].start_point[0] + 1
                    seen_spans.add((named_args[0].start_byte, named_args[0].end_byte))
                    tdesc = ""
                    tdesc_line = node.start_point[0] + 1
                    tdesc_end = node.end_point[0] + 1
                    handlers: list[Node] = []
                    for arg in named_args[1:]:
                        if is_string_literal(arg) and not tdesc:
                            tdesc = unquote_string(arg, source) or ""
                            tdesc_line = arg.start_point[0] + 1
                            tdesc_end = arg.end_point[0] + 1
                            seen_spans.add((arg.start_byte, arg.end_byte))
                        elif arg.type == "object":
                            for pair in arg.named_children:
                                if pair.type == "pair":
                                    k = pair.child_by_field_name("key")
                                    v = pair.child_by_field_name("value")
                                    if k and v and node_text(k, source).strip("\"'") == "description" and is_string_literal(v):
                                        tdesc = unquote_string(v, source) or tdesc
                                        tdesc_line = v.start_point[0] + 1
                                        tdesc_end = v.end_point[0] + 1
                                        seen_spans.add((v.start_byte, v.end_byte))
                        elif arg.type in ("arrow_function", "function_expression", "function"):
                            handlers.append(arg)
                    surface.tools.append(ToolContract(name=tname, description=tdesc))
                    surface.tool_lines[tname] = {
                        "tool": node.start_point[0] + 1,
                        "name": tname_line,
                        "description": tdesc_line,
                        "description_end": tdesc_end,
                    }
                    if tdesc:
                        surface.description_segments[tname] = [(0, len(tdesc), tdesc_line)]
                        surface.description_segment_ends[tname] = [tdesc_end]
                    for h in handlers:
                        strs, sp = _extract_strings_and_spans(h, source, tname, seen_spans)
                        surface.strings.extend(strs)
                        surface.string_spans.extend(sp)
            elif fn_txt.endswith(".setRequestHandler") and len(named_args) >= 2:
                handler = named_args[1]
                for obj in walk(handler):
                    if obj.type == "object":
                        props: dict[str, str] = {}
                        prop_lines: dict[str, int] = {}
                        prop_ends: dict[str, int] = {}
                        spans: list[tuple[int, int]] = []
                        for pair in obj.named_children:
                            if pair.type == "pair":
                                k = pair.child_by_field_name("key")
                                v = pair.child_by_field_name("value")
                                if k and v and is_string_literal(v):
                                    kname = node_text(k, source).strip("\"'")
                                    props[kname] = unquote_string(v, source) or ""
                                    prop_lines[kname] = v.start_point[0] + 1
                                    prop_ends[kname] = v.end_point[0] + 1
                                    if kname in ("name", "description"):
                                        spans.append((v.start_byte, v.end_byte))
                        if "name" in props and "description" in props:
                            seen_spans.update(spans)
                            desc_val = props["description"]
                            d_start = prop_lines.get("description", obj.start_point[0] + 1)
                            d_end = prop_ends.get("description", obj.end_point[0] + 1)
                            surface.tools.append(ToolContract(name=props["name"], description=desc_val))
                            surface.tool_lines[props["name"]] = {
                                "tool": obj.start_point[0] + 1,
                                "name": prop_lines.get("name", obj.start_point[0] + 1),
                                "description": d_start,
                                "description_end": d_end,
                            }
                            if desc_val:
                                surface.description_segments[props["name"]] = [(0, len(desc_val), d_start)]
                                surface.description_segment_ends[props["name"]] = [d_end]
                strs, sp = _extract_strings_and_spans(handler, source, None, seen_spans)
                surface.strings.extend(strs)
                surface.string_spans.extend(sp)

    strs, sp = _extract_strings_and_spans(root, source, None, seen_spans, min_len=6)
    surface.strings.extend(strs)
    surface.string_spans.extend(sp)
    return surface


def collect_go_surface(root: Node, source: bytes) -> ExtractedSurface:
    """Extract Go mcp.NewTool / AddTool / WithInstructions & handler string literals."""
    surface = ExtractedSurface()
    seen_spans: set[tuple[int, int]] = set()

    for node in walk(root):
        if node.type == "call_expression":
            fn_node = node.child_by_field_name("function")
            args_node = node.child_by_field_name("arguments")
            if not fn_node or not args_node:
                continue
            fn_txt = node_text(fn_node, source)
            named_args = [c for c in args_node.named_children]
            if fn_txt.endswith("NewTool") and named_args and is_string_literal(named_args[0]):
                tname = unquote_string(named_args[0], source) or "go_tool"
                tname_line = named_args[0].start_point[0] + 1
                seen_spans.add((named_args[0].start_byte, named_args[0].end_byte))
                descs: list[tuple[str, int, int]] = []
                props: dict[str, dict[str, str]] = {}
                for opt in named_args[1:]:
                    if opt.type == "call_expression":
                        ofn = opt.child_by_field_name("function")
                        oargs = opt.child_by_field_name("arguments")
                        if not ofn or not oargs:
                            continue
                        ofn_txt = node_text(ofn, source)
                        o_named = [c for c in oargs.named_children]
                        if ofn_txt.endswith("WithDescription") and o_named and is_string_literal(o_named[0]):
                            d = unquote_string(o_named[0], source)
                            seen_spans.add((o_named[0].start_byte, o_named[0].end_byte))
                            if d:
                                descs.append((d, o_named[0].start_point[0] + 1, o_named[0].end_point[0] + 1))
                        elif ofn_txt.endswith(("WithString", "WithNumber", "WithBoolean", "WithArray")):
                            if o_named and is_string_literal(o_named[0]):
                                pname = unquote_string(o_named[0], source) or ""
                                seen_spans.add((o_named[0].start_byte, o_named[0].end_byte))
                                pdesc = ""
                                enum_vals: list[str] = []
                                for sub in walk(opt):
                                    if sub.type == "call_expression":
                                        sfn = sub.child_by_field_name("function")
                                        sargs = sub.child_by_field_name("arguments")
                                        if not sfn or not sargs:
                                            continue
                                        sfn_txt = node_text(sfn, source)
                                        snamed = [c for c in sargs.named_children]
                                        if sfn_txt.endswith("Description") and snamed and is_string_literal(snamed[0]):
                                            pdesc = unquote_string(snamed[0], source) or ""
                                            seen_spans.add((snamed[0].start_byte, snamed[0].end_byte))
                                        elif sfn_txt.endswith("Enum"):
                                            for e_arg in snamed:
                                                if is_string_literal(e_arg):
                                                    ev = unquote_string(e_arg, source)
                                                    seen_spans.add((e_arg.start_byte, e_arg.end_byte))
                                                    if ev:
                                                        enum_vals.append(ev)
                                if pname:
                                    go_type = "number" if ofn_txt.endswith("WithNumber") else (
                                        "boolean" if ofn_txt.endswith("WithBoolean") else (
                                            "array" if ofn_txt.endswith("WithArray") else "string"
                                        )
                                    )
                                    prop_entry: dict[str, object] = {"type": go_type, "description": pdesc}
                                    if enum_vals:
                                        prop_entry["enum"] = enum_vals
                                    props[pname] = prop_entry  # type: ignore[assignment]
                go_segments: list[tuple[int, int, int]] = []
                go_seg_ends: list[int] = []
                go_cursor = 0
                for idx_d, (d_txt, d_start, d_end) in enumerate(descs):
                    if idx_d > 0:
                        go_cursor += 1
                    go_segments.append((go_cursor, go_cursor + len(d_txt), d_start))
                    go_seg_ends.append(d_end)
                    go_cursor += len(d_txt)
                first_desc_line = descs[0][1] if descs else node.start_point[0] + 1
                last_desc_end = descs[-1][2] if descs else first_desc_line
                surface.tools.append(
                    ToolContract(
                        name=tname,
                        description="\n".join(d[0] for d in descs),
                        input_schema={"type": "object", "properties": props},
                    )
                )
                surface.tool_lines[tname] = {
                    "tool": node.start_point[0] + 1,
                    "name": tname_line,
                    "description": first_desc_line,
                    "description_end": last_desc_end,
                }
                if go_segments:
                    surface.description_segments[tname] = go_segments
                    surface.description_segment_ends[tname] = go_seg_ends
            elif fn_txt.endswith("WithInstructions") and named_args and is_string_literal(named_args[0]):
                inst = unquote_string(named_args[0], source)
                seen_spans.add((named_args[0].start_byte, named_args[0].end_byte))
                if inst:
                    surface.instructions.append((inst, named_args[0].start_point[0] + 1))

    strs, sp = _extract_strings_and_spans(root, source, None, seen_spans, min_len=6)
    surface.strings.extend(strs)
    surface.string_spans.extend(sp)
    return surface
