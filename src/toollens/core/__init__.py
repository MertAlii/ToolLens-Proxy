"""Core shared models, hashing, normalization, rules, scoring, SSRF, config, store, and i18n."""

from toollens.core.config import (
    ToolLensConfig,
    get_config_path,
    get_db_path,
    get_pins_path,
    get_toollens_dir,
    load_config,
    read_text_utf8_sig,
    save_config,
)
from toollens.core.hashing import canonical_hash, canonical_json
from toollens.core.i18n import (
    CATALOG,
    detect_os_locale,
    localize_finding,
    resolve_lang,
    t,
    verdict_label,
)
from toollens.core.models import (
    BenchmarkCaseResult,
    BenchmarkSummary,
    EvidenceTier,
    Finding,
    PinEntry,
    ProxyEvent,
    ScanReport,
    Severity,
    SkillFinding,
    ToolContract,
    Verdict,
)
from toollens.core.rules import get_default_rules, load_rules, scan_text_with_rules
from toollens.core.scoring import (
    compute_risk_score,
    deduplicate_findings,
    finding_weight,
    score_to_verdict,
)
from toollens.core.ssrf import SSRFError, safe_fetch, safe_http_client, validate_url
from toollens.core.store import ScanDelta, ToolLensStore
from toollens.core.text_norm import canonicalize_text

__all__ = [
    "BenchmarkCaseResult",
    "BenchmarkSummary",
    "CATALOG",
    "EvidenceTier",
    "Finding",
    "PinEntry",
    "ProxyEvent",
    "SSRFError",
    "ScanDelta",
    "ScanReport",
    "Severity",
    "SkillFinding",
    "ToolContract",
    "ToolLensConfig",
    "ToolLensStore",
    "Verdict",
    "canonical_hash",
    "canonical_json",
    "canonicalize_text",
    "compute_risk_score",
    "deduplicate_findings",
    "detect_os_locale",
    "finding_weight",
    "get_config_path",
    "get_db_path",
    "get_default_rules",
    "get_pins_path",
    "get_toollens_dir",
    "load_config",
    "load_rules",
    "localize_finding",
    "read_text_utf8_sig",
    "resolve_lang",
    "safe_fetch",
    "safe_http_client",
    "save_config",
    "scan_text_with_rules",
    "score_to_verdict",
    "t",
    "validate_url",
    "verdict_label",
]
