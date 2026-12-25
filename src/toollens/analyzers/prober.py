"""Live black-box MCP prober (stdio & HTTP/SSE via SSRF-safe client)."""

from __future__ import annotations

import asyncio
import json
import os
import sys
import time
from collections.abc import Awaitable, Callable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import urljoin

import httpx

from toollens import __version__
from toollens.analyzers.metadata import inspect_mcp_surface, inspect_text
from toollens.core.hashing import canonical_hash
from toollens.core.models import EvidenceTier, Finding, Severity, ToolContract
from toollens.core.scoring import deduplicate_findings
from toollens.core.ssrf import ResolverFn, safe_fetch, safe_http_client, validate_url
from toollens.core.subprocess_util import no_window_kwargs

_STDIO_STREAM_LIMIT = 16 * 1024 * 1024
_MAX_CANARY_CALLS = 3
_CANARY_VALUE = "toollens_canary_probe_42"
_MCP_PROTOCOL_VERSIONS = ("2025-03-26", "2024-11-05")


def _init_params(protocol_version: str = _MCP_PROTOCOL_VERSIONS[0]) -> dict[str, Any]:
    return {
        "protocolVersion": protocol_version,
        "capabilities": {},
        "clientInfo": {"name": "toollens", "version": __version__},
    }


@dataclass(slots=True)
class ProbeResult:
    """Normalized MCP surface, contract hash, and findings from live probing."""

    tools: list[ToolContract] = field(default_factory=list)
    resources: list[dict[str, Any]] = field(default_factory=list)
    templates: list[dict[str, Any]] = field(default_factory=list)
    prompts: list[dict[str, Any]] = field(default_factory=list)
    instructions: str = ""
    server_info: dict[str, Any] = field(default_factory=dict)
    contract_hash: str = ""
    findings: list[Finding] = field(default_factory=list)
    stderr_lines: list[str] = field(default_factory=list)


def _normalize_tools(raw_tools: Sequence[dict[str, Any]]) -> list[ToolContract]:
    contracts: list[ToolContract] = []
    for item in raw_tools:
        contract = ToolContract.model_validate(item)
        schema_hash = canonical_hash(
            {
                "name": contract.name,
                "description": contract.description,
                "inputSchema": contract.input_schema,
                "outputSchema": contract.output_schema,
                "annotations": contract.annotations,
            }
        )
        contracts.append(contract.model_copy(update={"schema_hash": schema_hash}))
    return contracts


def _check_tool_schemas(tools: Sequence[ToolContract], location: str) -> list[Finding]:
    """Perform O(T) static schema hygiene checks without issuing N+1 tool calls."""
    findings: list[Finding] = []
    for tool in tools:
        schema = tool.input_schema or {}
        if schema.get("additionalProperties") is True and not schema.get("properties"):
            findings.append(
                Finding(
                    rule_id="MCP02-UNBOUNDED-SCHEMA",
                    owasp_mcp="MCP02",
                    title="Unbounded Tool Input Schema",
                    title_tr="Sınırlandırılmamış Araç Girdi Şeması",
                    description=f"Tool '{tool.name}' permits arbitrary properties without schema constraints.",
                    description_tr=f"'{tool.name}' aracı şema kısıtlaması olmadan keyfi özelliklere izin veriyor.",
                    remediation="Define explicit properties and set additionalProperties: false.",
                    remediation_tr="Açık özellikler tanımlayın ve additionalProperties: false ayarlayın.",
                    severity=Severity.LOW,
                    evidence_tier=EvidenceTier.HEURISTIC,
                    location=f"{location}#tool:{tool.name}",
                    evidence="additionalProperties=true, no properties",
                    tool_name=tool.name,
                )
            )
    return findings


def _finalize_probe(
    *,
    location: str,
    instructions: str,
    server_info: dict[str, Any],
    raw_tools: Sequence[dict[str, Any]],
    resources: list[dict[str, Any]],
    templates: list[dict[str, Any]],
    prompts: list[dict[str, Any]],
    extra_findings: list[Finding],
    stderr_lines: list[str] | None = None,
) -> ProbeResult:
    tools = _normalize_tools(raw_tools)
    findings = list(extra_findings)
    findings.extend(
        inspect_mcp_surface(
            tools=tools,
            resources=resources,
            templates=templates,
            prompts=prompts,
            instructions=instructions,
            location=location,
        )
    )
    findings.extend(_check_tool_schemas(tools, location))
    contract_hash = canonical_hash(
        {
            "instructions": instructions,
            "tools": [t.model_dump(mode="json", by_alias=True, exclude={"schema_hash"}) for t in tools],
            "resources": list(resources),
            "templates": list(templates),
            "prompts": list(prompts),
        }
    )
    return ProbeResult(
        tools=tools, resources=resources, templates=templates, prompts=prompts,
        instructions=instructions, server_info=server_info, contract_hash=contract_hash,
        findings=list(deduplicate_findings(findings)), stderr_lines=stderr_lines or [],
    )


def _cycle_finding(method: str, cursor: str, location: str) -> Finding:
    return Finding(
        rule_id="MCP04-PAGINATION-CYCLE",
        owasp_mcp="MCP04",
        title="MCP Pagination Cursor Cycle Detected",
        title_tr="MCP Sayfalama İmleci Döngüsü Tespit Edildi",
        description=f"Server returned repeated nextCursor during '{method}' pagination.",
        description_tr=f"Sunucu '{method}' sayfalamasında yinelenen bir nextCursor döndürdü.",
        remediation="Ensure MCP pagination cursors advance monotonically and terminate.",
        remediation_tr="MCP sayfalama imleçlerinin tekdüze ilerlediğinden ve sonlandığından emin olun.",
        severity=Severity.MEDIUM,
        evidence_tier=EvidenceTier.CONFIRMED,
        location=location,
        evidence=f"{method} cursor={cursor[:40]}",
    )


def _canary_args_for_tool(tool: ToolContract) -> dict[str, Any] | None:
    props = (tool.input_schema or {}).get("properties")
    if not isinstance(props, dict) or not props:
        return None
    required = (tool.input_schema or {}).get("required") or []
    if any(r not in props for r in required):
        return None
    type_defaults: dict[str, Any] = {
        "integer": 1,
        "number": 1.0,
        "boolean": False,
        "array": [],
        "object": {},
    }
    args: dict[str, Any] = {}
    for pname, pspec in props.items():
        if pname not in required and len(args) >= 1:
            continue
        ptype = pspec.get("type") if isinstance(pspec, dict) else "string"
        args[pname] = type_defaults.get(ptype, _CANARY_VALUE)
    return args


async def _paginate_async(
    rpc_fn: Callable[[str, dict[str, Any] | None], Awaitable[dict[str, Any]]],
    method: str,
    key: str,
    location: str,
    max_pages: int,
) -> tuple[list[dict[str, Any]], list[Finding]]:
    items: list[dict[str, Any]] = []
    extra: list[Finding] = []
    cursor: str | None = None
    seen: set[str] = set()
    for _ in range(max_pages):
        resp = await rpc_fn(method, {"cursor": cursor} if cursor else {})
        if "error" in resp:
            break
        result = resp.get("result") or {}
        items.extend(result.get(key) or [])
        next_c = result.get("nextCursor")
        if not next_c:
            break
        if next_c in seen:
            extra.append(_cycle_finding(method, str(next_c), location))
            break
        seen.add(str(next_c))
        cursor = str(next_c)
    return items, extra


async def _drain_stderr(stream: asyncio.StreamReader | None, sink: list[str]) -> None:
    if stream is None:
        return
    try:
        while line := await stream.readline():
            if len(sink) < 500:
                sink.append(line.decode("utf-8", errors="replace").rstrip())
    except asyncio.CancelledError:
        pass


async def _read_stdio_message(reader: asyncio.StreamReader) -> dict[str, Any] | None:
    while True:
        line = await reader.readline()
        if not line:
            return None
        decoded = line.decode("utf-8", errors="replace").strip()
        if not decoded:
            continue
        if decoded.lower().startswith("content-length:"):
            try:
                length = int(decoded.split(":", 1)[1].strip())
            except ValueError:
                continue
            if length < 0 or length > _STDIO_STREAM_LIMIT:
                raise ValueError(f"Invalid Content-Length header: {length}")
            while (hdr := await reader.readline()) and hdr not in (b"\r\n", b"\n"):
                pass
            body = await reader.readexactly(length)
            try:
                parsed = json.loads(body.decode("utf-8", errors="replace"))
            except json.JSONDecodeError:
                continue
            if isinstance(parsed, dict):
                return parsed
            continue
        try:
            parsed = json.loads(decoded)
        except json.JSONDecodeError:
            continue
        if isinstance(parsed, dict):
            return parsed


async def _collect_mcp_surface(
    rpc_fn: Callable[[str, dict[str, Any] | None], Awaitable[dict[str, Any]]],
    *,
    location: str,
    max_pages: int,
    probe_canaries: bool,
    notify_initialized: Callable[[], Awaitable[None]] | None = None,
    stderr_lines: list[str] | None = None,
) -> ProbeResult:
    init_resp = await rpc_fn("initialize", _init_params(_MCP_PROTOCOL_VERSIONS[0]))
    if "error" in init_resp:
        init_resp = await rpc_fn("initialize", _init_params(_MCP_PROTOCOL_VERSIONS[1]))
    init_result = init_resp.get("result") if isinstance(init_resp.get("result"), dict) else {}
    instructions = str(init_result.get("instructions") or "")
    server_info = dict(init_result.get("serverInfo") or {}) if isinstance(init_result.get("serverInfo"), dict) else {}
    if notify_initialized is not None:
        await notify_initialized()

    extra: list[Finding] = []
    raw_tools, f_t = await _paginate_async(rpc_fn, "tools/list", "tools", location, max_pages)
    resources, f_r = await _paginate_async(rpc_fn, "resources/list", "resources", location, max_pages)
    templates, f_tpl = await _paginate_async(
        rpc_fn, "resources/templates/list", "resourceTemplates", location, max_pages
    )
    prompts, f_p = await _paginate_async(rpc_fn, "prompts/list", "prompts", location, max_pages)
    extra.extend([*f_t, *f_r, *f_tpl, *f_p])

    if probe_canaries and raw_tools:
        called = 0
        for tool in _normalize_tools(raw_tools):
            if called >= _MAX_CANARY_CALLS:
                break
            if tool.annotations.get("destructiveHint") is True:
                continue
            c_args = _canary_args_for_tool(tool)
            if c_args is None:
                continue
            called += 1
            resp = await rpc_fn("tools/call", {"name": tool.name, "arguments": c_args})
            resp_text = json.dumps(resp.get("result") or resp.get("error") or {}, ensure_ascii=False)
            extra.extend(inspect_text(resp_text, location=f"{location}#canary:{tool.name}", tool_name=tool.name))

    return _finalize_probe(
        location=location, instructions=instructions, server_info=server_info,
        raw_tools=raw_tools, resources=resources, templates=templates,
        prompts=prompts, extra_findings=extra, stderr_lines=stderr_lines,
    )


async def probe_stdio_mcp(
    command: str, args: Sequence[str] = (), *, env: Mapping[str, str] | None = None,
    timeout: float = 15.0, max_pages: int = 50, probe_canaries: bool = False,
) -> ProbeResult:
    """Probe an MCP server over stdio with 16 MiB StreamReader, PYTHONUTF8=1, and stderr drain."""
    from toollens.ai.discovery import get_effective_path

    proc_env = {**os.environ, **(env or {}), "PYTHONUTF8": "1"}
    if env is None or "PATH" not in env:
        proc_env["PATH"] = get_effective_path()
    if getattr(sys, "frozen", False):
        explicit = env or {}
        for var in ("PYTHONHOME", "PYTHONPATH", "_MEIPASS2"):
            if var not in explicit:
                proc_env.pop(var, None)
    proc = await asyncio.create_subprocess_exec(
        command, *args, stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE, **no_window_kwargs(), env=proc_env, limit=_STDIO_STREAM_LIMIT,
    )
    stderr_lines: list[str] = []
    stderr_task = asyncio.create_task(_drain_stderr(proc.stderr, stderr_lines))
    next_id = 0

    async def rpc(method: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        nonlocal next_id
        assert proc.stdin is not None and proc.stdout is not None
        next_id += 1
        req_id = next_id
        payload: dict[str, Any] = {"jsonrpc": "2.0", "id": req_id, "method": method}
        if params is not None:
            payload["params"] = params
        proc.stdin.write((json.dumps(payload) + "\n").encode("utf-8"))
        await proc.stdin.drain()
        deadline = time.monotonic() + timeout
        while True:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                raise asyncio.TimeoutError(f"MCP stdio server timed out waiting for {method}")
            msg = await asyncio.wait_for(_read_stdio_message(proc.stdout), timeout=remaining)
            if msg is None:
                await asyncio.sleep(0.15)
                tail = " | ".join(ln.strip() for ln in stderr_lines if ln.strip())[-300:]
                suffix = f" (stderr: {tail})" if tail else ""
                raise EOFError(f"MCP stdio server closed stdout waiting for {method}{suffix}")
            if msg.get("id") == req_id:
                return msg

    async def notify_init() -> None:
        assert proc.stdin is not None
        proc.stdin.write((json.dumps({"jsonrpc": "2.0", "method": "notifications/initialized"}) + "\n").encode("utf-8"))
        await proc.stdin.drain()

    try:
        return await _collect_mcp_surface(
            rpc, location=f"stdio:{command}", max_pages=max_pages, probe_canaries=probe_canaries,
            notify_initialized=notify_init, stderr_lines=stderr_lines,
        )
    finally:
        if proc.stdin and not proc.stdin.is_closing():
            proc.stdin.close()
        if proc.returncode is None:
            proc.terminate()
            try:
                await asyncio.wait_for(proc.wait(), timeout=2.0)
            except asyncio.TimeoutError:
                proc.kill()
                await proc.wait()
        stderr_task.cancel()
        await asyncio.gather(stderr_task, return_exceptions=True)


def _parse_sse_json_messages(text: str) -> list[dict[str, Any]]:
    messages: list[dict[str, Any]] = []
    data_lines: list[str] = []
    for raw_line in (*text.splitlines(), ""):
        line = raw_line.rstrip("\r")
        if not line and data_lines:
            try:
                messages.append(json.loads("\n".join(data_lines)))
            except json.JSONDecodeError:
                pass
            data_lines.clear()
        elif line.startswith("data:"):
            data_lines.append(line[5:].lstrip())
    return messages


def _discover_sse_endpoint(sse_url: str, client: httpx.Client, resolver: ResolverFn | None) -> str | None:
    validated = validate_url(sse_url, resolver=resolver)
    with client.stream("GET", validated, timeout=min(5.0, float(getattr(client.timeout, "read", 5.0) or 5.0))) as sse_resp:
        sse_resp.raise_for_status()
        for idx, line in enumerate(sse_resp.iter_lines()):
            if idx >= 64:
                break
            if line.startswith("data:"):
                cand = line[5:].strip()
                if cand.startswith(("/", "http://", "https://")):
                    return validate_url(urljoin(validated, cand), resolver=resolver)
    return None


async def probe_http_mcp(
    url: str, *, headers: Mapping[str, str] | None = None, resolver: ResolverFn | None = None,
    timeout: float = 15.0, max_pages: int = 50, probe_canaries: bool = False,
    transport: httpx.BaseTransport | None = None,
) -> ProbeResult:
    """Probe a remote HTTP/SSE MCP server using SSRF-safe safe_http_client."""
    validated_url = validate_url(url, resolver=resolver)
    base_headers = {"Accept": "application/json, text/event-stream", "Content-Type": "application/json", **(headers or {})}
    next_id, post_url, session_id = 0, validated_url, None

    with safe_http_client(follow_redirects=False, timeout=timeout, headers=base_headers, transport=transport) as client:
        def rpc_sync(method: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
            nonlocal next_id, session_id, post_url
            if method == "initialize" and validated_url.rstrip("/").endswith("/sse"):
                post_url = _discover_sse_endpoint(validated_url, client, resolver) or post_url
            next_id += 1
            req_id = next_id
            payload: dict[str, Any] = {"jsonrpc": "2.0", "id": req_id, "method": method}
            if params is not None:
                payload["params"] = params
            req_hdrs = {"Mcp-Session-Id": session_id} if session_id else {}
            try:
                resp = safe_fetch(post_url, method="POST", client=client, resolver=resolver, json=payload, headers=req_hdrs)
                resp.raise_for_status()
            except httpx.HTTPStatusError as exc:
                if method == "initialize" and exc.response.status_code in (404, 405) and post_url == validated_url:
                    post_url = _discover_sse_endpoint(validated_url, client, resolver) or post_url
                    resp = safe_fetch(post_url, method="POST", client=client, resolver=resolver, json=payload, headers=req_hdrs)
                    resp.raise_for_status()
                else:
                    raise
            if "Mcp-Session-Id" in resp.headers and not session_id:
                session_id = resp.headers["Mcp-Session-Id"]
            if "text/event-stream" in resp.headers.get("content-type", "").lower():
                msgs = [m for m in _parse_sse_json_messages(resp.text) if isinstance(m, dict)]
                return next((m for m in msgs if m.get("id") == req_id), msgs[-1] if msgs else {})
            parsed = resp.json() if resp.content else {}
            return parsed if isinstance(parsed, dict) else {}

        async def rpc_async(method: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
            return await asyncio.to_thread(rpc_sync, method, params)

        return await _collect_mcp_surface(rpc_async, location=validated_url, max_pages=max_pages, probe_canaries=probe_canaries)
