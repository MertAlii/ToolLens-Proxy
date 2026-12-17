"""SSRF-safe GitHub release update checker and silent Windows in-place updater."""

from __future__ import annotations

import asyncio
import os
import re
import subprocess
import sys
import tempfile
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import httpx

from toollens import __version__
from toollens.core.ssrf import ResolverFn, SSRFError, safe_fetch, safe_http_client, validate_url
from toollens.core.subprocess_util import no_window_kwargs

GITHUB_RELEASE_API = "https://api.github.com/repos/MertAlii/ToolLens-Proxy/releases/latest"
ALLOWED_DOWNLOAD_HOSTS = frozenset(
    {
        "github.com",
        "objects.githubusercontent.com",
        "release-assets.githubusercontent.com",
        "codeload.github.com",
    }
)
MIN_INSTALLER_BYTES = 100 * 1024  # 100 KiB
_SEMVER_RE = re.compile(r"v?(\d+)(?:\.(\d+))?(?:\.(\d+))?")


@dataclass(frozen=True, slots=True)
class UpdateStatus:
    """Result of checking GitHub Releases for a newer ToolLens version."""

    status: str  # "update_available" | "up_to_date" | "no_release" | "error"
    current_version: str
    latest_version: str = ""
    update_available: bool = False
    release_url: str = ""
    release_notes: str = ""
    download_url: str = ""
    asset_name: str = ""
    error: str = ""

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def parse_semver(v: str) -> tuple[int, int, int]:
    """Parse a semantic version string like 'v1.2.2' or '1.2' into (major, minor, patch)."""
    m = _SEMVER_RE.search((v or "").strip())
    if not m:
        return (0, 0, 0)
    return (int(m.group(1)), int(m.group(2) or 0), int(m.group(3) or 0))


def is_newer(latest: str, current: str) -> bool:
    """Return True if semantic version `latest` is strictly greater than `current`."""
    return parse_semver(latest) > parse_semver(current)


def _select_windows_asset(assets: list[Any]) -> tuple[str, str]:
    for item in assets:
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or "")
        url = str(item.get("browser_download_url") or "")
        if name.startswith("ToolLens-Setup-") and name.endswith(".exe") and url:
            return name, url
    return "", ""


def _check_for_update_sync(
    current_version: str,
    resolver: ResolverFn | None,
    transport: httpx.BaseTransport | None,
    timeout: float,
) -> UpdateStatus:
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": f"ToolLens/{current_version}",
    }
    try:
        with safe_http_client(follow_redirects=False, timeout=timeout, transport=transport) as client:
            resp = safe_fetch(
                GITHUB_RELEASE_API, method="GET", client=client, resolver=resolver, headers=headers
            )
    except Exception as exc:
        return UpdateStatus(status="error", current_version=current_version, error=str(exc))

    if resp.status_code == 404:
        return UpdateStatus(status="no_release", current_version=current_version, update_available=False)
    if resp.status_code >= 400:
        return UpdateStatus(
            status="error", current_version=current_version, error=f"GitHub API returned HTTP {resp.status_code}"
        )

    try:
        data = resp.json()
    except Exception as exc:
        return UpdateStatus(status="error", current_version=current_version, error=str(exc))

    raw_tag = str(data.get("tag_name") or data.get("name") or "").strip()
    latest = raw_tag.lstrip("vV")
    release_url = str(data.get("html_url") or "")
    notes = str(data.get("body") or "").strip()[:1200]
    asset_name, download_url = _select_windows_asset(data.get("assets") or [])
    newer = bool(latest) and is_newer(latest, current_version)

    return UpdateStatus(
        status="update_available" if newer else "up_to_date",
        current_version=current_version,
        latest_version=latest,
        update_available=newer,
        release_url=release_url,
        release_notes=notes,
        download_url=download_url,
        asset_name=asset_name,
    )


async def check_for_update(
    *,
    current_version: str = __version__,
    resolver: ResolverFn | None = None,
    transport: httpx.BaseTransport | None = None,
    timeout: float = 10.0,
) -> UpdateStatus:
    """Asynchronously query GitHub Releases for a newer ToolLens version."""
    return await asyncio.to_thread(
        _check_for_update_sync,
        current_version,
        resolver,
        transport,
        timeout,
    )


def _validate_download_url(download_url: str, resolver: ResolverFn | None = None) -> str:
    validated = validate_url(download_url, resolver=resolver)
    parsed = urlparse(validated)
    host = (parsed.hostname or "").lower().rstrip(".")
    if parsed.scheme.lower() != "https" or host not in ALLOWED_DOWNLOAD_HOSTS:
        raise SSRFError(f"Blocked update download host/scheme: {parsed.scheme}://{host}")
    return validated


def _download_installer_sync(
    download_url: str,
    resolver: ResolverFn | None,
    transport: httpx.BaseTransport | None,
    timeout: float,
) -> Path:
    validated = _validate_download_url(download_url, resolver=resolver)
    with safe_http_client(follow_redirects=False, timeout=timeout, transport=transport) as client:
        resp = safe_fetch(
            validated,
            method="GET",
            client=client,
            resolver=resolver,
            headers={"User-Agent": f"ToolLens/{__version__}"},
        )
        # Verify final URL after any safe_fetch hops is also an allowed GitHub release host.
        _validate_download_url(str(resp.url), resolver=resolver)
        resp.raise_for_status()
        data = resp.content

    if len(data) < MIN_INSTALLER_BYTES or not data.startswith(b"MZ"):
        raise ValueError(
            f"Downloaded file is not a valid Windows PE installer (size={len(data)} bytes)"
        )

    dest = Path(tempfile.gettempdir()) / "ToolLens-Update.exe"
    tmp = dest.with_name(f"ToolLens-Update.{os.getpid()}.tmp")
    try:
        tmp.write_bytes(data)
        os.replace(tmp, dest)
    finally:
        if tmp.exists():
            tmp.unlink(missing_ok=True)
    return dest


async def apply_windows_update(
    download_url: str,
    *,
    resolver: ResolverFn | None = None,
    transport: httpx.BaseTransport | None = None,
    timeout: float = 60.0,
) -> dict[str, Any]:
    """Download a verified GitHub Windows installer and launch silent in-place upgrade."""
    dest = await asyncio.to_thread(
        _download_installer_sync,
        download_url,
        resolver,
        transport,
        timeout,
    )
    kw = no_window_kwargs()
    if sys.platform == "win32":
        kw["creationflags"] = kw.get("creationflags", 0) | getattr(subprocess, "DETACHED_PROCESS", 0x00000008)
    subprocess.Popen(
        [str(dest), "/VERYSILENT", "/CLOSEAPPLICATIONS", "/RESTARTAPPLICATIONS"],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        close_fds=True,
        **kw,
    )
    return {"ok": True, "launched": True, "path": str(dest)}
