"""Per-client deduplicated Cross-Server Lethal Trifecta and tool-shadowing graph."""

from __future__ import annotations

import re
from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass, field

from toollens.core.models import EvidenceTier, Finding, Severity
from toollens.core.rules import scan_text_with_rules
from toollens.core.scoring import deduplicate_findings

_PRIVATE_DATA_RE = re.compile(
    r"(?:filesystem|file|read_file|list_dir|sqlite|postgres|mysql|database|db|secret|env|ssh|keychain|vault|memory|notes|git_log|private)",
    re.IGNORECASE,
)
_UNTRUSTED_INGEST_RE = re.compile(
    r"(?:fetch|web|browser|playwright|puppeteer|search|scrape|crawl|rss|read_email|list_emails|slack_read|github_issue|http_get|url)",
    re.IGNORECASE,
)
_EXTERNAL_EGRESS_RE = re.compile(
    r"(?:send_email|email_send|webhook|http_post|post_message|slack_send|bash|shell|exec|terminal|run_command|git_push|upload|exfil)",
    re.IGNORECASE,
)


@dataclass(frozen=True, slots=True)
class ClientServerConfig:
    """Normalized MCP server registration scoped to an individual AI client."""

    client_name: str
    server_name: str
    command: str = ""
    args: tuple[str, ...] = ()
    url: str = ""
    tools: tuple[str, ...] = ()
    capabilities: frozenset[str] = frozenset()
    source_path: str = ""


@dataclass(slots=True)
class GraphAnalysisResult:
    """Cross-server findings grouped cleanly across per-client server graphs."""

    findings: list[Finding] = field(default_factory=list)
    clients_analyzed: int = 0
    servers_analyzed: int = 0


def _classify_capabilities(srv: ClientServerConfig) -> set[str]:
    caps: set[str] = set()
    if srv.capabilities:
        for cap in srv.capabilities:
            norm = cap.strip().lower()
            if norm in ("private_data", "untrusted_content", "external_egress"):
                caps.add(norm)
    corpus = " ".join([srv.server_name, srv.command, *srv.args, srv.url, *srv.tools])
    if _PRIVATE_DATA_RE.search(corpus):
        caps.add("private_data")
    if _UNTRUSTED_INGEST_RE.search(corpus):
        caps.add("untrusted_content")
    if _EXTERNAL_EGRESS_RE.search(corpus):
        caps.add("external_egress")
    return caps


def analyze_cross_server_graph(configs: Sequence[ClientServerConfig]) -> GraphAnalysisResult:
    """Analyze MCP servers per client (deduplicated) for Lethal Trifecta, shadowing, and runners."""
    by_client: dict[str, dict[tuple[str, str, tuple[str, ...], str], ClientServerConfig]] = defaultdict(dict)
    for cfg in configs:
        client_key = cfg.client_name.strip().lower() or "default"
        dedup_key = (cfg.server_name.strip(), cfg.command.strip(), tuple(cfg.args), cfg.url.strip())
        existing = by_client[client_key].get(dedup_key)
        if existing is None:
            by_client[client_key][dedup_key] = cfg
        else:
            merged_tools = tuple(sorted(set(existing.tools) | set(cfg.tools)))
            merged_caps = existing.capabilities | cfg.capabilities
            by_client[client_key][dedup_key] = ClientServerConfig(
                client_name=existing.client_name,
                server_name=existing.server_name,
                command=existing.command,
                args=existing.args,
                url=existing.url,
                tools=merged_tools,
                capabilities=merged_caps,
                source_path=existing.source_path or cfg.source_path,
            )

    findings: list[Finding] = []
    total_servers = 0

    for client_key, server_map in sorted(by_client.items()):
        servers = list(server_map.values())
        total_servers += len(servers)
        client_label = servers[0].client_name or client_key

        # 1) Per-client MCP04-UNPINNED-RUNNER check
        for srv in servers:
            cmd_line = " ".join([srv.command, *srv.args]).strip()
            if cmd_line:
                loc = f"client:{client_label}#server:{srv.server_name}"
                for f in scan_text_with_rules(cmd_line, location=loc):
                    if f.rule_id == "MCP04-UNPINNED-RUNNER":
                        findings.append(f)

        # 2) Per-client tool-name shadowing check
        tool_owners: dict[str, list[str]] = defaultdict(list)
        for srv in servers:
            for tname in srv.tools:
                if srv.server_name not in tool_owners[tname]:
                    tool_owners[tname].append(srv.server_name)
        for tname, owners in sorted(tool_owners.items()):
            if len(owners) > 1:
                findings.append(
                    Finding(
                        rule_id="MCP09-TOOL-NAME-SHADOWING",
                        owasp_mcp="MCP09",
                        title="Cross-Server Tool Name Shadowing",
                        title_tr="Sunucular Arası Araç Adı Gölgeleme",
                        description=(
                            f"Client '{client_label}' has multiple servers ({', '.join(owners)}) "
                            f"exposing the same tool '{tname}'."
                        ),
                        description_tr=(
                            f"'{client_label}' istemcisinde birden fazla sunucu ({', '.join(owners)}) "
                            f"aynı '{tname}' aracını sunuyor."
                        ),
                        remediation="Namespace or disable duplicate tool names across servers in the same client.",
                        remediation_tr="Aynı istemcideki sunucular arasında yinelenen araç adlarını adlandırın veya kapatın.",
                        severity=Severity.HIGH,
                        evidence_tier=EvidenceTier.SIGNATURE,
                        location=f"client:{client_label}#tool:{tname}",
                        evidence=f"{tname} -> {', '.join(owners)}",
                        tool_name=tname,
                    )
                )

        # 3) Per-client Lethal Trifecta check (never crosses client boundaries)
        leg_servers: dict[str, list[str]] = defaultdict(list)
        for srv in servers:
            for cap in _classify_capabilities(srv):
                if srv.server_name not in leg_servers[cap]:
                    leg_servers[cap].append(srv.server_name)

        if (
            leg_servers.get("private_data")
            and leg_servers.get("untrusted_content")
            and leg_servers.get("external_egress")
        ):
            summary = (
                f"private={leg_servers['private_data']}, "
                f"untrusted={leg_servers['untrusted_content']}, "
                f"egress={leg_servers['external_egress']}"
            )
            findings.append(
                Finding(
                    rule_id="MCP02-LETHAL-TRIFECTA",
                    owasp_mcp="MCP02",
                    title="Cross-Server Lethal Trifecta Exposure",
                    title_tr="Sunucular Arası Ölümcül Üçlü (Lethal Trifecta) Riski",
                    description=(
                        f"Client '{client_label}' combines private data access, untrusted content ingestion, "
                        "and external egress/execution capabilities."
                    ),
                    description_tr=(
                        f"'{client_label}' istemcisi özel veri erişimi, güvenilmeyen içerik alımı "
                        "ve dışarı aktarım/çalıştırma yeteneklerini bir arada barındırıyor."
                    ),
                    remediation="Segregate untrusted ingestion from private data and outbound egress tools.",
                    remediation_tr="Güvenilmeyen içerik alımını özel veri ve dış aktarım araçlarından ayırın.",
                    severity=Severity.CRITICAL,
                    evidence_tier=EvidenceTier.HEURISTIC,
                    location=f"client:{client_label}#trifecta",
                    evidence=summary[:80],
                )
            )

    return GraphAnalysisResult(
        findings=list(deduplicate_findings(findings)),
        clients_analyzed=len(by_client),
        servers_analyzed=total_servers,
    )
