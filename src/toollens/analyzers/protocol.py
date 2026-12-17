"""Target protocol detection and SSRF-validated GitHub shallow cloning."""

from __future__ import annotations

import asyncio
import os
import re
import shlex
from dataclasses import dataclass
from pathlib import Path
from typing import Literal
from urllib.parse import urlparse

from toollens.core.ssrf import ResolverFn, SSRFError, validate_url
from toollens.core.subprocess_util import no_window_kwargs

TargetType = Literal["github_url", "http_url", "stdio_cmd", "directory"]

_GITHUB_HOSTS = frozenset({"github.com", "www.github.com"})
_VALID_SEGMENT_RE = re.compile(r"^[A-Za-z0-9._-]+$")
_WINDOWS_ABS_RE = re.compile(r"^[A-Za-z]:[\\/]")
_STDIO_RUNNERS = frozenset(
    {
        "python",
        "python3",
        "py",
        "uv",
        "uvx",
        "node",
        "npx",
        "npm",
        "pnpm",
        "bun",
        "deno",
        "pipx",
        "docker",
        "go",
        "ruby",
        "java",
    }
)


@dataclass(frozen=True, slots=True)
class TargetSpec:
    """Normalized representation of a scan target."""

    target_type: TargetType
    raw: str
    url: str | None = None
    clone_url: str | None = None
    local_path: Path | None = None
    command: str | None = None
    args: tuple[str, ...] = ()


def _parse_github_clone_url(url: str) -> str | None:
    """Return canonical HTTPS .git clone URL for a GitHub repository URL, else None."""
    parsed = urlparse(url.strip())
    host = (parsed.hostname or "").lower()
    if host not in _GITHUB_HOSTS:
        return None
    parts = [p for p in parsed.path.split("/") if p]
    if len(parts) < 2:
        return None
    owner, repo = parts[0], parts[1]
    if repo.endswith(".git"):
        repo = repo[:-4]
    if not owner or not repo:
        return None
    if not (_VALID_SEGMENT_RE.match(owner) and _VALID_SEGMENT_RE.match(repo)):
        raise ValueError(f"Invalid GitHub owner/repository name in URL: {url!r}")
    return f"https://github.com/{owner}/{repo}.git"


def _looks_like_filesystem_path(raw: str) -> bool:
    if raw in (".", "..") or raw.startswith(("./", "../", ".\\", "..\\", "/", "~")):
        return True
    if _WINDOWS_ABS_RE.match(raw):
        return True
    return False


def detect_target(target: str) -> TargetSpec:
    """Classify a target string into github_url, http_url, stdio_cmd, or directory."""
    raw = (target or "").strip()
    if not raw:
        raise ValueError("Scan target must not be empty.")

    # Handle explicit URLs (non-Windows-drive scheme://...)
    if "://" in raw and not _WINDOWS_ABS_RE.match(raw):
        parsed = urlparse(raw)
        scheme = (parsed.scheme or "").lower()
        if scheme not in ("http", "https"):
            raise SSRFError(f"Unsupported or blocked URL scheme: {scheme or '<empty>'}")
        github_clone = _parse_github_clone_url(raw)
        if github_clone is not None:
            return TargetSpec(
                target_type="github_url",
                raw=raw,
                url=raw,
                clone_url=github_clone,
            )
        return TargetSpec(target_type="http_url", raw=raw, url=raw)

    expanded = Path(raw).expanduser()
    if expanded.exists():
        return TargetSpec(
            target_type="directory",
            raw=raw,
            local_path=expanded.resolve(),
        )

    tokens = shlex.split(raw, posix=(os.name != "nt"))
    if tokens:
        head = tokens[0].strip('"').strip("'")
        head_path = Path(head)
        is_runner = head_path.stem.lower() in _STDIO_RUNNERS or head_path.suffix.lower() in (
            ".exe",
            ".cmd",
            ".bat",
            ".sh",
        )
        if is_runner or (len(tokens) > 1 and (head_path.is_file() or not _looks_like_filesystem_path(raw))):
            cleaned = [tok.strip('"').strip("'") if os.name == "nt" else tok for tok in tokens]
            return TargetSpec(
                target_type="stdio_cmd",
                raw=raw,
                command=cleaned[0],
                args=tuple(cleaned[1:]),
            )

    if _looks_like_filesystem_path(raw):
        return TargetSpec(
            target_type="directory",
            raw=raw,
            local_path=expanded,
        )

    return TargetSpec(
        target_type="directory",
        raw=raw,
        local_path=expanded,
    )


async def clone_github_repo(
    url: str,
    dest_dir: Path,
    *,
    resolver: ResolverFn | None = None,
    timeout: float = 60.0,
) -> Path:
    """SSRF-validate a GitHub URL and perform a shallow (--depth=1) clone."""
    validate_url(url, resolver=resolver)
    clone_url = _parse_github_clone_url(url)
    if clone_url is None:
        raise ValueError(f"Not a valid GitHub repository URL: {url!r}")

    validated = validate_url(clone_url, resolver=resolver)
    dest_dir.mkdir(parents=True, exist_ok=True)

    proc = await asyncio.create_subprocess_exec(
        "git",
        "-c",
        "protocol.file.allow=never",
        "-c",
        "core.symlinks=false",
        "clone",
        "--depth=1",
        "--no-local",
        "--",
        validated,
        str(dest_dir),
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        **no_window_kwargs(),
    )
    try:
        _, stderr_bytes = await asyncio.wait_for(proc.communicate(), timeout=timeout)
    except asyncio.TimeoutError as exc:
        proc.kill()
        await proc.wait()
        raise RuntimeError(f"git clone timed out after {timeout}s for {validated}") from exc

    if proc.returncode != 0:
        err_msg = stderr_bytes.decode("utf-8", errors="replace").strip()
        raise RuntimeError(f"git clone failed ({proc.returncode}): {err_msg}")

    return dest_dir
