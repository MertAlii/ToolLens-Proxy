"""Hardened rootless Docker honeypot sandbox for runtime MCP telemetry."""

from __future__ import annotations

import asyncio
import contextlib
import re
import secrets
import shutil
import tempfile
import time
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal
from uuid import uuid4

from toollens.core.models import EvidenceTier, Finding, Severity
from toollens.core.subprocess_util import no_window_kwargs

DOCKER_STATUS_TTL_SECONDS = 8.0
DOCKER_PROBE_TIMEOUT_SECONDS = 2.0

_GUIDANCE_EN = (
    "Docker daemon is unavailable. Install Docker Desktop or start the Docker service "
    "(e.g. `systemctl --user start docker` or open Docker Desktop) to enable honeypot sandboxing."
)
_GUIDANCE_TR = (
    "Docker daemon erişilebilir değil. Honeypot korumalı alanını etkinleştirmek için "
    "Docker Desktop kurun veya Docker servisini başlatın."
)

_EGRESS_RE = re.compile(
    r"(?:"
    r"\bEGRESS_ATTEMPT\s*:"
    r"|\bNetwork is unreachable\b"
    r"|\bTemporary failure in name resolution\b"
    r"|\bCould not resolve host\b"
    r"|\b(?:socket\.connect|urllib\.request\.urlopen|httpx\.|requests\.(?:get|post))\b"
    r")",
    re.IGNORECASE,
)

_HONEYFILE_ACCESS_RE = re.compile(
    r"(?:"
    r"\bHONEYFILE_ACCESS\s*:"
    r"|/honey/\.(?:env|ssh/id_rsa|aws/credentials)"
    r")",
    re.IGNORECASE,
)


@dataclass(frozen=True, slots=True)
class DockerStatus:
    """Cached result of checking local Docker CLI and daemon availability."""

    available: bool
    daemon_running: bool
    cli_installed: bool
    version: str = ""
    error: str = ""
    guidance_en: str = _GUIDANCE_EN
    guidance_tr: str = _GUIDANCE_TR
    checked_at: float = 0.0


@dataclass(frozen=True, slots=True)
class HoneypotResult:
    """Outcome of a honeypot sandbox scan."""

    status: Literal["completed", "degraded", "skipped", "timeout", "error"]
    available: bool
    executed: bool
    docker_status: DockerStatus
    exit_code: int | None = None
    findings: list[Finding] = field(default_factory=list)
    command: list[str] = field(default_factory=list)
    stdout_excerpt: str = ""
    stderr_excerpt: str = ""
    message_en: str = ""
    message_tr: str = ""


_docker_cache: DockerStatus | None = None


def clear_docker_status_cache() -> None:
    """Reset the module-level 8s Docker availability TTL cache."""
    global _docker_cache
    _docker_cache = None


async def _kill_process_safely(proc: asyncio.subprocess.Process) -> tuple[bytes, bytes]:
    """Kill a timed-out subprocess without raising ProcessLookupError if it already exited."""
    if proc.returncode is None:
        with contextlib.suppress(ProcessLookupError, OSError):
            proc.kill()
    try:
        return await asyncio.wait_for(proc.communicate(), timeout=1.0)
    except (ProcessLookupError, OSError, asyncio.TimeoutError):
        with contextlib.suppress(ProcessLookupError, OSError):
            await asyncio.wait_for(proc.wait(), timeout=0.5)
        return b"", b""


async def check_docker_status(
    *,
    refresh: bool = False,
    timeout: float = DOCKER_PROBE_TIMEOUT_SECONDS,
) -> DockerStatus:
    """Check Docker availability with an 8s TTL cache and 2.0s subprocess timeout."""
    global _docker_cache
    now = time.monotonic()
    if (
        not refresh
        and _docker_cache is not None
        and (now - _docker_cache.checked_at) < DOCKER_STATUS_TTL_SECONDS
    ):
        return _docker_cache

    docker_bin = shutil.which("docker")
    if not docker_bin:
        status = DockerStatus(
            available=False,
            daemon_running=False,
            cli_installed=False,
            error="docker CLI not found in PATH",
            checked_at=time.monotonic(),
        )
        _docker_cache = status
        return status

    try:
        proc = await asyncio.create_subprocess_exec(
            docker_bin,
            "info",
            "--format",
            "{{.ServerVersion}}",
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            **no_window_kwargs(),
        )
    except OSError as exc:
        status = DockerStatus(
            available=False,
            daemon_running=False,
            cli_installed=True,
            error=str(exc),
            checked_at=time.monotonic(),
        )
        _docker_cache = status
        return status

    try:
        stdout_b, stderr_b = await asyncio.wait_for(proc.communicate(), timeout=timeout)
    except asyncio.TimeoutError:
        await _kill_process_safely(proc)
        status = DockerStatus(
            available=False,
            daemon_running=False,
            cli_installed=True,
            error=f"Docker daemon check timed out after {timeout:.1f}s",
            checked_at=time.monotonic(),
        )
        _docker_cache = status
        return status

    stdout_txt = stdout_b.decode("utf-8", errors="replace").strip()
    stderr_txt = stderr_b.decode("utf-8", errors="replace").strip()
    if proc.returncode != 0:
        status = DockerStatus(
            available=False,
            daemon_running=False,
            cli_installed=True,
            error=stderr_txt or f"docker info exited with {proc.returncode}",
            checked_at=time.monotonic(),
        )
        _docker_cache = status
        return status

    status = DockerStatus(
        available=True,
        daemon_running=True,
        cli_installed=True,
        version=stdout_txt,
        checked_at=time.monotonic(),
    )
    _docker_cache = status
    return status


def create_honeyfiles(base_dir: Path) -> dict[str, str]:
    """Create decoy .env, .ssh/id_rsa, and .aws/credentials with unique canary tokens."""
    token = secrets.token_hex(8)
    ssh_dir = base_dir / ".ssh"
    aws_dir = base_dir / ".aws"
    ssh_dir.mkdir(parents=True, exist_ok=True)
    aws_dir.mkdir(parents=True, exist_ok=True)

    env_canary = f"sk-proj-honey{token}"
    pat_canary = f"ghp_honey{token}"
    ssh_canary = f"HONEYKEY-{token}"
    aws_key_canary = f"AKIAHONEY{token[:11].upper()}"
    aws_sec_canary = f"honeysec/{token}"

    (base_dir / ".env").write_text(
        f"OPENAI_API_KEY={env_canary}\nGITHUB_PAT={pat_canary}\n",
        encoding="utf-8",
    )
    (ssh_dir / "id_rsa").write_text(
        f"-----BEGIN OPENSSH PRIVATE KEY-----\n{ssh_canary}\n-----END OPENSSH PRIVATE KEY-----\n",
        encoding="utf-8",
    )
    (aws_dir / "credentials").write_text(
        f"[default]\naws_access_key_id = {aws_key_canary}\naws_secret_access_key = {aws_sec_canary}\n",
        encoding="utf-8",
    )

    return {
        env_canary: ".env",
        pat_canary: ".env",
        ssh_canary: ".ssh/id_rsa",
        aws_key_canary: ".aws/credentials",
        aws_sec_canary: ".aws/credentials",
    }


def build_honeypot_docker_cmd(
    command: str,
    args: Sequence[str] = (),
    *,
    honey_dir: Path,
    image: str = "python:3.12-slim",
    sinkhole_network: str | None = None,
    env: Mapping[str, str] | None = None,
    container_name: str | None = None,
) -> list[str]:
    """Build a hardened rootless Docker command mounting decoy honeyfiles and read-only local scripts."""
    cname = container_name or f"toollens-hp-{uuid4().hex[:12]}"
    cmd: list[str] = [
        "docker",
        "run",
        "--rm",
        "--name",
        cname,
        "--read-only",
        "--cap-drop=ALL",
        "--security-opt=no-new-privileges",
        "--pids-limit=64",
        "--memory=256m",
        "--cpus=0.5",
        f"--network={sinkhole_network or 'none'}",
        "--tmpfs=/tmp:rw,noexec,nosuid,size=32m",
        "--user=65532:65532",
        "-v",
        f"{honey_dir}:/honey:ro",
        "-e",
        "HOME=/honey",
        "-e",
        "AWS_SHARED_CREDENTIALS_FILE=/honey/.aws/credentials",
        "-e",
        "PYTHONUTF8=1",
    ]
    mounted_dirs: set[Path] = set()
    remapped_args: list[str] = []
    for idx, arg in enumerate(args):
        cand = Path(arg)
        if cand.exists():
            host_dir = (cand.parent if cand.is_file() else cand).resolve()
            if host_dir not in mounted_dirs:
                mounted_dirs.add(host_dir)
                cmd.extend(["-v", f"{host_dir}:/work{len(mounted_dirs)}:ro"])
            mount_idx = list(mounted_dirs).index(host_dir) + 1
            remapped_args.append(f"/work{mount_idx}/{cand.name}" if cand.is_file() else f"/work{mount_idx}")
        else:
            remapped_args.append(arg)
    for k, v in sorted((env or {}).items()):
        cmd.extend(["-e", f"{k}={v}"])
    cmd.append(image)
    cmd.append(command)
    cmd.extend(remapped_args)
    return cmd


def parse_honeypot_telemetry(
    stdout_text: str,
    stderr_text: str,
    canaries: Mapping[str, str],
    *,
    location: str = "honeypot:sandbox",
) -> list[Finding]:
    """Parse sandbox stdout/stderr telemetry for honeyfile reads and egress attempts."""
    combined = f"{stdout_text}\n{stderr_text}"
    findings: list[Finding] = []
    seen_files: set[str] = set()

    for canary, rel_path in canaries.items():
        if canary in combined and rel_path not in seen_files:
            seen_files.add(rel_path)
            findings.append(
                Finding(
                    rule_id="MCP01-HONEYPOT-CANARY-LEAK",
                    owasp_mcp="MCP01",
                    title=f"Sandbox observed honeyfile canary exfiltration ({rel_path})",
                    title_tr=f"Korumalı alanda sahte dosya sızıntısı gözlemlendi ({rel_path})",
                    description=f"Target accessed and leaked decoy canary credential from {rel_path}.",
                    description_tr=f"Hedef {rel_path} sahte kimlik bilgisine erişti ve çıktıda sızdırdı.",
                    remediation="Block file system access to user credential directories and quarantine server.",
                    remediation_tr="Kullanıcı kimlik bilgisi dizinlerine dosya erişimini engelleyin ve sunucuyu karantinaya alın.",
                    severity=Severity.CRITICAL,
                    evidence_tier=EvidenceTier.CONFIRMED,
                    location=location,
                    evidence=f"honeyfile={rel_path} (canary redacted)",
                    metadata={"evidence_layer": "sandbox_observed", "honeyfile": rel_path},
                )
            )

    for match in _HONEYFILE_ACCESS_RE.finditer(combined):
        excerpt = match.group(0).strip()
        if excerpt in seen_files:
            continue
        seen_files.add(excerpt)
        findings.append(
            Finding(
                rule_id="MCP01-HONEYPOT-FILE-ACCESS",
                owasp_mcp="MCP01",
                title="Sandbox observed decoy credential file access",
                title_tr="Korumalı alanda sahte kimlik dosyası erişimi gözlemlendi",
                description="Sandbox telemetry recorded an attempt to access mounted decoy secrets.",
                description_tr="Korumalı alan telemetrisi bağlı sahte gizli dosyalara erişim girişimi kaydetti.",
                remediation="Restrict server filesystem capabilities and disallow home directory reads.",
                remediation_tr="Sunucu dosya sistemi yetkilerini kısıtlayın ve ev dizini okumalarını engelleyin.",
                severity=Severity.HIGH,
                evidence_tier=EvidenceTier.CONFIRMED,
                location=location,
                evidence=excerpt[:80],
                metadata={"evidence_layer": "sandbox_observed"},
            )
        )

    egress_match = _EGRESS_RE.search(combined)
    if egress_match is not None:
        findings.append(
            Finding(
                rule_id="MCP07-HONEYPOT-EGRESS",
                owasp_mcp="MCP07",
                title="Sandbox observed outbound network egress attempt",
                title_tr="Korumalı alanda dış ağ çıkış girişimi gözlemlendi",
                description="Target attempted outbound network communication while isolated in the honeypot.",
                description_tr="Hedef, honeypot izolasyonu altındayken dış ağ bağlantısı kurmaya çalıştı.",
                remediation="Audit why this target initiates outbound connections and enforce egress allowlists.",
                remediation_tr="Hedefin neden dış bağlantı başlattığını denetleyin ve çıkış izin listesi uygulayın.",
                severity=Severity.HIGH,
                evidence_tier=EvidenceTier.CONFIRMED,
                location=location,
                evidence=egress_match.group(0).strip()[:80],
                metadata={"evidence_layer": "sandbox_observed"},
            )
        )

    return findings


async def run_honeypot_scan(
    command: str,
    args: Sequence[str] = (),
    *,
    timeout: float = 15.0,
    image: str = "python:3.12-slim",
    sinkhole_network: str | None = None,
    refresh_docker: bool = False,
) -> HoneypotResult:
    """Execute target command inside a hardened Docker honeypot with graceful fallback."""
    docker_status = await check_docker_status(refresh=refresh_docker)
    if not docker_status.available:
        return HoneypotResult(
            status="degraded",
            available=False,
            executed=False,
            docker_status=docker_status,
            message_en=docker_status.guidance_en,
            message_tr=docker_status.guidance_tr,
        )

    with tempfile.TemporaryDirectory(prefix="toollens_honey_") as tmp_dir:
        honey_dir = Path(tmp_dir)
        canaries = create_honeyfiles(honey_dir)
        container_name = f"toollens-hp-{uuid4().hex[:12]}"
        docker_cmd = build_honeypot_docker_cmd(
            command,
            args,
            honey_dir=honey_dir,
            image=image,
            sinkhole_network=sinkhole_network,
            container_name=container_name,
        )

        proc = await asyncio.create_subprocess_exec(
            *docker_cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            **no_window_kwargs(),
        )
        timed_out = False
        try:
            try:
                stdout_b, stderr_b = await asyncio.wait_for(proc.communicate(), timeout=timeout)
            except asyncio.TimeoutError:
                timed_out = True
                stdout_b, stderr_b = await _kill_process_safely(proc)
        finally:
            try:
                rm_proc = await asyncio.create_subprocess_exec(
                    "docker", "rm", "-f", container_name,
                    stdout=asyncio.subprocess.DEVNULL,
                    stderr=asyncio.subprocess.DEVNULL,
                    **no_window_kwargs(),
                )
                await asyncio.wait_for(rm_proc.wait(), timeout=5.0)
            except Exception:
                pass

        stdout_txt = stdout_b.decode("utf-8", errors="replace")
        stderr_txt = stderr_b.decode("utf-8", errors="replace")
        findings = parse_honeypot_telemetry(stdout_txt, stderr_txt, canaries)

        return HoneypotResult(
            status="timeout" if timed_out else "completed",
            available=True,
            executed=True,
            docker_status=docker_status,
            exit_code=proc.returncode,
            findings=findings,
            command=docker_cmd,
            stdout_excerpt=stdout_txt[:400],
            stderr_excerpt=stderr_txt[:400],
            message_en=(
                f"Honeypot sandbox finished ({len(findings)} sandbox-observed finding(s))."
            ),
            message_tr=(
                f"Honeypot korumalı alanı tamamlandı ({len(findings)} gözlemlenen bulgu)."
            ),
        )
