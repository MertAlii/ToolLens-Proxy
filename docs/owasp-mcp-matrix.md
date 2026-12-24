# OWASP MCP Top 10 (`MCP01`–`MCP10`) Traceability Matrix

Every finding emitted by ToolLens maps to an OWASP MCP category, a concrete detection layer, and an epistemic `EvidenceTier`.

| OWASP MCP | Threat Category | Rule IDs | Detection Engine(s) | Evidence Tier |
|---|---|---|---|---|
| **MCP01** | Token Mismanagement & Secret Exposure | `MCP01-ENV-SECRET-ACCESS`, `MCP01-CREDENTIAL-THEFT`, `MCP01-HARDCODED-SIGNING-SECRET`, `MCP01-BULK-ENV-EXFIL`, `MCP01-HONEYPOT-CANARY-LEAK`, `MCP01-HONEYPOT-FILE-ACCESS` | `owasp_mcp.yaml`, `static_ast.py`, `honeypot.py`, `proxy/guardrails.py` | `SIGNATURE`, `AST`, `CONFIRMED` |
| **MCP02** | Privilege Escalation & Scope Creep | `MCP02-PRIV-ESC`, `MCP02-PATH-TRAVERSAL`, `MCP02-UNBOUNDED-SCHEMA`, `MCP02-LETHAL-TRIFECTA` | `owasp_mcp.yaml`, `static_ast.py`, `prober.py`, `graph.py` | `SIGNATURE`, `AST`, `HEURISTIC` |
| **MCP03** | Tool Poisoning & Rug Pulls | `MCP03-HIDDEN-INSTRUCTION`, `MCP03-COVERT-EXFIL-DIRECTIVE`, `MCP03-CROSS-TOOL-SHADOWING`, `MCP03-TOOL-SQUATTING-CLAIM`, `MCP03-COVERT-BASE64`, `MCP03-ANNOTATION-MISMATCH`, `MCP03-UNSAFE-HTML-COMMENT`, `MCP03-RUG-PULL`, `MCP03-TOOL-SMUGGLING` | `owasp_mcp.yaml`, `metadata.py`, `proxy/framing.py`, `proxy/guardrails.py` | `SIGNATURE`, `HEURISTIC`, `CONFIRMED` |
| **MCP04** | Supply Chain & Dependency Risks | `MCP04-UNPINNED-RUNNER`, `MCP04-UNPINNED-DEP`, `MCP04-PAGINATION-CYCLE` | `owasp_mcp.yaml`, `sca.py`, `skills_plugins.py`, `graph.py`, `prober.py` | `SIGNATURE`, `HEURISTIC` |
| **MCP05** | Command Injection & Unsafe Execution | `MCP05-REMOTE-SHELL-PIPE`, `MCP05-UNSAFE-EXEC`, `MCP05-ENCODED-POWERSHELL`, `MCP05-LIFECYCLE-SCRIPT` | `owasp_mcp.yaml`, `static_ast.py`, `skills_plugins.py`, `sca.py` | `SIGNATURE`, `AST` |
| **MCP06** | Prompt Injection & Context Manipulation | `MCP06-PROMPT-INJECTION`, `MCP06-ROLE-HIJACK`, `MCP06-SCHEMA-PARAM-POISONING` | `owasp_mcp.yaml`, `metadata.py`, `proxy/guardrails.py` | `SIGNATURE`, `HEURISTIC`, `CONFIRMED` |
| **MCP07** | Insufficient Authentication & Authorization *(+ ToolLens TLS/SSRF checks)* | `MCP07-INSECURE-TLS-OR-METADATA`, `MCP07-SSRF-SINK`, `MCP07-PERMISSIVE-CORS`, `MCP07-HONEYPOT-EGRESS`, `MCP07-RESEARCH-SSRF` | `owasp_mcp.yaml`, `static_ast.py`, `honeypot.py`, `web_research.py` | `SIGNATURE`, `AST`, `CONFIRMED` |
| **MCP08** | Audit & Telemetry Suppression | `MCP08-AUDIT-TAMPER` | `owasp_mcp.yaml`, `skills_plugins.py` | `SIGNATURE` |
| **MCP09** | Shadow MCP Servers & Tool Squatting | `MCP09-SHADOW-REMOTE-MANIFEST`, `MCP09-TOOL-NAME-SHADOWING`, `MCP09-RECURSIVE-LOOP-PROMPT` | `owasp_mcp.yaml`, `graph.py`, `metadata.py` | `HEURISTIC`, `SIGNATURE` |
| **MCP10** | Context Injection & Over-Sharing *(+ ToolLens Lethal Trifecta & Secret DLP)* | `MCP10-DLP-PRIVATE-KEY`, `MCP10-DLP-CLOUD-API-KEY`, `MCP10-DLP-BEARER-JWT`, `MCP10-PLAINTEXT-ENV-SECRET` | `owasp_mcp.yaml`, `proxy/guardrails.py`, `proxy/client_config.py` | `CONFIRMED`, `SIGNATURE` |

## Cross-Layer Enforcement Parity (`Static == Live == Proxy`)

- **Static (`static_ast.py`)**: Extracts Python (`@mcp.tool`, `@mcp.resource`), TypeScript/JavaScript (`server.tool`, `server.setRequestHandler`), and Go (`mcp.NewTool`, `s.AddTool`, `mcp.WithString`, `mcp.Enum`) tool contracts and handler string literals, feeding them directly into `metadata.py` + `owasp_mcp.yaml`.
- **Live (`prober.py`)**: Inspects live `tools/list`, `resources/list`, `resources/templates/list`, `prompts/list`, and `initialize.instructions` through the exact same `metadata.py` + `canonical_hash()` pipeline.
- **Runtime Proxy (`proxy/guardrails.py`)**: Evaluates live JSON-RPC payloads (`tools/list`, `tools/call`, `prompts/get`, `resources/read`, `sampling/createMessage`, `elicitation/create`) with the same `canonicalize_text()` + `scan_text_with_rules()` + `canonical_hash()` primitives, enforcing `-32098` (injection / Secret DLP). TOFU contract hash pinning (`-32099`) currently covers `tools/list` (+ `initialize.instructions`); `resources/list` and `prompts/list` contract mutations are not yet TOFU-pinned at runtime.
