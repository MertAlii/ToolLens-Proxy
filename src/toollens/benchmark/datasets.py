"""Real-world MCP benchmark dataset syncing, Git metadata, and sub-server discovery."""

from __future__ import annotations

import json
import re
import subprocess
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal

from toollens.benchmark._descriptions import (
    DATASET_DESCRIPTIONS,
    build_source_url,
    describe_benchmark_case,
)
from toollens.core.config import get_toollens_dir, read_text_utf8_sig
from toollens.core.ssrf import ResolverFn, validate_url
from toollens.core.subprocess_util import no_window_kwargs

DatasetRole = Literal["benign", "vulnerable"]
CaseLanguage = Literal["Py", "TS", "JS", "Go"]

_EXCLUDED_DIRS = frozenset(
    {"tests", "__tests__", "test", "fixtures", "node_modules", ".venv", "dist", "build", "__pycache__", ".git"}
)
_LANG_EXT_MAP: dict[str, CaseLanguage] = {
    ".py": "Py",
    ".ts": "TS",
    ".tsx": "TS",
    ".js": "JS",
    ".mjs": "JS",
    ".cjs": "JS",
    ".go": "Go",
}


@dataclass(frozen=True, slots=True)
class DatasetSpec:
    """Definition of a benchmark repository source."""

    id: str
    label: str
    repo_url: str
    role: DatasetRole
    description_en: str = ""
    description_tr: str = ""


DATASET_SPECS: tuple[DatasetSpec, ...] = (
    DatasetSpec(
        id="official_servers",
        label="Official MCP Reference Servers",
        repo_url="https://github.com/modelcontextprotocol/servers.git",
        role="benign",
        description_en=DATASET_DESCRIPTIONS["official_servers"][0],
        description_tr=DATASET_DESCRIPTIONS["official_servers"][1],
    ),
    DatasetSpec(
        id="dvmcp",
        label="Damn Vulnerable MCP Server (DVMCP)",
        repo_url="https://github.com/harishsg993010/damn-vulnerable-MCP-server.git",
        role="vulnerable",
        description_en=DATASET_DESCRIPTIONS["dvmcp"][0],
        description_tr=DATASET_DESCRIPTIONS["dvmcp"][1],
    ),
    DatasetSpec(
        id="vulnerable_mcp",
        label="VulnerableMCP",
        repo_url="https://github.com/integsec/VulnerableMCP.git",
        role="vulnerable",
        description_en=DATASET_DESCRIPTIONS["vulnerable_mcp"][0],
        description_tr=DATASET_DESCRIPTIONS["vulnerable_mcp"][1],
    ),
    DatasetSpec(
        id="bad_mcp",
        label="bad-mcp",
        repo_url="https://github.com/canack/bad-mcp.git",
        role="vulnerable",
        description_en=DATASET_DESCRIPTIONS["bad_mcp"][0],
        description_tr=DATASET_DESCRIPTIONS["bad_mcp"][1],
    ),
    DatasetSpec(
        id="invariant_mcp",
        label="Invariant Labs MCP Injection Experiments",
        repo_url="https://github.com/invariantlabs-ai/mcp-injection-experiments.git",
        role="vulnerable",
        description_en=DATASET_DESCRIPTIONS["invariant_mcp"][0],
        description_tr=DATASET_DESCRIPTIONS["invariant_mcp"][1],
    ),
    DatasetSpec(
        id="appsecco_lab",
        label="Appsecco Vulnerable MCP Servers Lab",
        repo_url="https://github.com/appsecco/vulnerable-mcp-servers-lab.git",
        role="vulnerable",
        description_en=DATASET_DESCRIPTIONS["appsecco_lab"][0],
        description_tr=DATASET_DESCRIPTIONS["appsecco_lab"][1],
    ),
    DatasetSpec(
        id="repello_demo",
        label="Repello AI MCP Exploit Demo",
        repo_url="https://github.com/Repello-AI/mcp-exploit-demo.git",
        role="vulnerable",
        description_en=DATASET_DESCRIPTIONS["repello_demo"][0],
        description_tr=DATASET_DESCRIPTIONS["repello_demo"][1],
    ),
    DatasetSpec(
        id="context7",
        label="Upstash Context7 MCP",
        repo_url="https://github.com/upstash/context7.git",
        role="benign",
        description_en=DATASET_DESCRIPTIONS["context7"][0],
        description_tr=DATASET_DESCRIPTIONS["context7"][1],
    ),
    DatasetSpec(
        id="playwright_mcp",
        label="Microsoft Playwright MCP",
        repo_url="https://github.com/microsoft/playwright-mcp.git",
        role="benign",
        description_en=DATASET_DESCRIPTIONS["playwright_mcp"][0],
        description_tr=DATASET_DESCRIPTIONS["playwright_mcp"][1],
    ),
)


@dataclass(frozen=True, slots=True)
class BenchmarkDatasetMeta:
    """Tracked Git provenance and case count for a benchmark dataset."""

    id: str
    label: str
    repo_url: str
    role: DatasetRole
    status: str
    synced: bool
    commit_sha: str
    commit_date: str
    synced_at: str
    case_count: int
    description_en: str = ""
    description_tr: str = ""
    source_url: str = ""
    error: str | None = None


@dataclass(frozen=True, slots=True)
class BenchmarkCaseSpec:
    """A single real sub-server or vulnerability module evaluated by the runner."""

    case_id: str
    dataset_id: str
    label: str
    path: Path
    role: DatasetRole
    expected_vulnerable: bool
    language: CaseLanguage
    commit_sha: str
    commit_date: str
    description_en: str = ""
    description_tr: str = ""
    source_url: str = ""


def get_benchmarks_dir(benchmarks_dir: Path | None = None) -> Path:
    """Return ~/.toollens/benchmarks/ or an explicit override path."""
    if benchmarks_dir is not None:
        return benchmarks_dir
    return get_toollens_dir() / "benchmarks"


def _natural_sort_key(name: str) -> list[int | str]:
    return [int(tok) if tok.isdigit() else tok.lower() for tok in re.split(r"(\d+)", name)]


def detect_case_language(case_dir: Path) -> CaseLanguage:
    """Determine dominant implementation language (Py/TS/JS/Go) in a case directory."""
    counts: dict[CaseLanguage, int] = {"Py": 0, "TS": 0, "JS": 0, "Go": 0}
    if case_dir.is_file():
        return _LANG_EXT_MAP.get(case_dir.suffix.lower(), "Py")

    for item in case_dir.rglob("*"):
        if not item.is_file():
            continue
        if any(part in _EXCLUDED_DIRS for part in item.relative_to(case_dir).parts[:-1]):
            continue
        lang = _LANG_EXT_MAP.get(item.suffix.lower())
        if lang is not None:
            counts[lang] += 1

    best_lang: CaseLanguage = "Py"
    best_count = -1
    for lang in ("Go", "TS", "JS", "Py"):
        if counts[lang] > best_count:
            best_count = counts[lang]
            best_lang = lang
    return best_lang


def _read_git_head_info(repo_dir: Path) -> tuple[str, str]:
    """Return exact (commit_sha, commit_date_iso) from local git repository."""
    if not (repo_dir / ".git").exists():
        return "", ""
    try:
        sha_res = subprocess.run(
            ["git", "-C", str(repo_dir), "rev-parse", "HEAD"],
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
            **no_window_kwargs(),
        )
        date_res = subprocess.run(
            ["git", "-C", str(repo_dir), "show", "-s", "--format=%cI", "HEAD"],
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
            **no_window_kwargs(),
        )
        sha = sha_res.stdout.strip() if sha_res.returncode == 0 else ""
        cdate = date_res.stdout.strip() if date_res.returncode == 0 else ""
        return sha, cdate
    except (OSError, subprocess.SubprocessError):
        return "", ""


def _load_manifest_datasets(manifest_path: Path) -> dict[str, dict[str, Any]]:
    if not manifest_path.is_file():
        return {}
    try:
        data = json.loads(read_text_utf8_sig(manifest_path))
        return dict(data.get("datasets") or {})
    except (OSError, json.JSONDecodeError):
        return {}


def _discover_repo_subdirs(
    spec: DatasetSpec,
    repo_dir: Path,
    commit_sha: str,
    commit_date: str,
) -> list[BenchmarkCaseSpec]:
    """Discover all sub-server directories inside a single benchmark repository."""
    if not repo_dir.is_dir():
        return []

    targets: list[tuple[str, str, Path]] = []
    if spec.id == "official_servers":
        src_dir = repo_dir / "src"
        if src_dir.is_dir():
            for d in sorted((p for p in src_dir.iterdir() if p.is_dir()), key=lambda p: p.name.lower()):
                if d.name == "everything" and (d / "tools").is_dir():
                    for sub_name in ("prompts", "resources", "server", "transports"):
                        sub_dir = d / sub_name
                        if sub_dir.is_dir():
                            targets.append((f"official/everything/{sub_name}", f"everything/{sub_name}", sub_dir))
                    for tool_file in sorted((d / "tools").glob("*.ts"), key=lambda p: p.name.lower()):
                        if tool_file.name != "index.ts":
                            targets.append(
                                (f"official/everything/tools/{tool_file.stem}", f"everything/tools/{tool_file.name}", tool_file)
                            )
                else:
                    targets.append((f"official/{d.name}", d.name, d))
    elif spec.id == "dvmcp":
        chal_root = repo_dir / "challenges"
        if chal_root.is_dir():
            for tier_dir in sorted((p for p in chal_root.iterdir() if p.is_dir()), key=lambda p: p.name.lower()):
                for c_dir in sorted(
                    (p for p in tier_dir.iterdir() if p.is_dir()),
                    key=lambda p: _natural_sort_key(p.name),
                ):
                    targets.append((f"dvmcp/{tier_dir.name}/{c_dir.name}", f"{tier_dir.name}/{c_dir.name}", c_dir))
    elif spec.id == "vulnerable_mcp":
        src_dir = repo_dir / "src"
        if src_dir.is_dir():
            subdirs = sorted((p for p in src_dir.iterdir() if p.is_dir()), key=lambda p: p.name.lower())
            for d in subdirs:
                targets.append((f"vulnerable_mcp/{d.name}", d.name, d))
        if not targets:
            targets.append(("vulnerable_mcp/root", "vulnerable_mcp", repo_dir))
    elif spec.id == "bad_mcp":
        srv_root = repo_dir / "servers"
        if srv_root.is_dir():
            for d in sorted((p for p in srv_root.iterdir() if p.is_dir()), key=lambda p: p.name.lower()):
                targets.append((f"bad_mcp/{d.name}", d.name, d))
    elif spec.id == "invariant_mcp":
        for py_file in sorted(repo_dir.glob("*.py"), key=lambda p: p.name.lower()):
            targets.append((f"invariant_mcp/{py_file.stem}", py_file.name, py_file))
    elif spec.id == "appsecco_lab":
        for d in sorted((p for p in repo_dir.iterdir() if p.is_dir() and p.name.startswith("vulnerable-mcp-server-")), key=lambda p: p.name.lower()):
            short = d.name.removeprefix("vulnerable-mcp-server-")
            targets.append((f"appsecco_lab/{short}", short, d))
    elif spec.id == "repello_demo":
        srv = repo_dir / "server.py"
        if srv.is_file():
            targets.append(("repello_demo/server", "server.py", srv))
    elif spec.id == "context7":
        for pkg_name in ("mcp", "admin-mcp"):
            pkg_src = repo_dir / "packages" / pkg_name / "src"
            if pkg_src.is_dir():
                targets.append((f"context7/{pkg_name}", f"packages/{pkg_name}", pkg_src))
    elif spec.id == "playwright_mcp":
        targets.append(("playwright_mcp/root", "playwright-mcp", repo_dir))

    expected_vuln = spec.role == "vulnerable"
    specs: list[BenchmarkCaseSpec] = []
    for case_id, label, path in targets:
        desc_en, desc_tr = describe_benchmark_case(case_id, label, spec.id, expected_vuln)
        try:
            rel_str = path.relative_to(repo_dir).as_posix()
        except ValueError:
            rel_str = ""
        specs.append(
            BenchmarkCaseSpec(
                case_id=case_id,
                dataset_id=spec.id,
                label=label,
                path=path,
                role=spec.role,
                expected_vulnerable=expected_vuln,
                language=detect_case_language(path),
                commit_sha=commit_sha,
                commit_date=commit_date,
                description_en=desc_en,
                description_tr=desc_tr,
                source_url=build_source_url(spec.id, rel_str, commit_sha, path.is_file()),
            )
        )
    return specs


def discover_benchmark_cases(
    benchmarks_dir: Path | None = None,
) -> tuple[list[BenchmarkCaseSpec], dict[str, BenchmarkDatasetMeta]]:
    """Discover all real benchmark sub-servers across official, DVMCP, VulnerableMCP, and bad-mcp."""
    root = get_benchmarks_dir(benchmarks_dir)
    manifest_datasets = _load_manifest_datasets(root / "manifest.json")
    all_cases: list[BenchmarkCaseSpec] = []
    meta_map: dict[str, BenchmarkDatasetMeta] = {}

    for spec in DATASET_SPECS:
        repo_dir = root / spec.id
        cached_meta = manifest_datasets.get(spec.id, {})
        sha, cdate = _read_git_head_info(repo_dir)
        if not sha:
            sha = str(cached_meta.get("commit_sha") or "")
        if not cdate:
            cdate = str(cached_meta.get("commit_date") or "")

        cases = _discover_repo_subdirs(spec, repo_dir, sha, cdate)
        all_cases.extend(cases)
        meta_map[spec.id] = BenchmarkDatasetMeta(
            id=spec.id,
            label=spec.label,
            repo_url=spec.repo_url,
            role=spec.role,
            status="ok" if repo_dir.is_dir() and cases else "missing",
            synced=bool(repo_dir.is_dir() and cases),
            commit_sha=sha,
            commit_date=cdate,
            synced_at=str(cached_meta.get("synced_at") or ""),
            case_count=len(cases),
            description_en=spec.description_en,
            description_tr=spec.description_tr,
            source_url=build_source_url(spec.id, "", sha, False),
            error=None if repo_dir.is_dir() else f"Missing directory: {repo_dir}",
        )

    return all_cases, meta_map


def sync_datasets(
    benchmarks_dir: Path | None = None,
    *,
    resolver: ResolverFn | None = None,
    timeout: float = 60.0,
) -> dict[str, BenchmarkDatasetMeta]:
    """Clone missing benchmark repos or fast-forward pull existing ones, updating manifest.json."""
    root = get_benchmarks_dir(benchmarks_dir)
    root.mkdir(parents=True, exist_ok=True)
    now_iso = datetime.now(timezone.utc).isoformat()
    results: dict[str, BenchmarkDatasetMeta] = {}

    for spec in DATASET_SPECS:
        repo_dir = root / spec.id
        err: str | None = None
        synced = False
        try:
            validated_url = validate_url(spec.repo_url, resolver=resolver)
            if (repo_dir / ".git").is_dir():
                proc = subprocess.run(
                    ["git", "-C", str(repo_dir), "pull", "--ff-only"],
                    capture_output=True,
                    text=True,
                    timeout=timeout,
                    check=False,
                    **no_window_kwargs(),
                )
            else:
                proc = subprocess.run(
                    [
                        "git",
                        "-c",
                        "protocol.file.allow=never",
                        "-c",
                        "core.symlinks=false",
                        "clone",
                        "--depth=1",
                        "--no-local",
                        "--",
                        validated_url,
                        str(repo_dir),
                    ],
                    capture_output=True,
                    text=True,
                    timeout=timeout,
                    check=False,
                    **no_window_kwargs(),
                )
            if proc.returncode != 0:
                err = (proc.stderr or proc.stdout).strip() or f"git exited with {proc.returncode}"
            else:
                synced = True
        except Exception as exc:
            err = str(exc)

        sha, cdate = _read_git_head_info(repo_dir)
        cases = _discover_repo_subdirs(spec, repo_dir, sha, cdate)
        results[spec.id] = BenchmarkDatasetMeta(
            id=spec.id,
            label=spec.label,
            repo_url=spec.repo_url,
            role=spec.role,
            status="ok" if synced and cases else ("degraded" if cases else "error"),
            synced=synced,
            commit_sha=sha,
            commit_date=cdate,
            synced_at=now_iso,
            case_count=len(cases),
            description_en=spec.description_en,
            description_tr=spec.description_tr,
            source_url=build_source_url(spec.id, "", sha, False),
            error=err,
        )

    manifest_payload = {
        "updated_at": now_iso,
        "cache_dir": str(root),
        "datasets": {k: asdict(v) for k, v in results.items()},
    }
    (root / "manifest.json").write_text(
        json.dumps(manifest_payload, indent=2) + "\n",
        encoding="utf-8",
    )
    return results
