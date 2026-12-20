"""SSRF-safe GitHub release update checker and silent Windows in-place updater."""

from __future__ import annotations

import asyncio
import hashlib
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
GITHUB_RELEASE_LATEST_PAGE = "https://github.com/MertAlii/ToolLens-Proxy/releases/latest"
OFFICIAL_RELEASE_PREFIX = "https://github.com/MertAlii/ToolLens-Proxy/releases/download/"
ALLOWED_CDN_REDIRECT_HOSTS = frozenset(
    {
        "github.com",
        "objects.githubusercontent.com",
        "release-assets.githubusercontent.com",
    }
)
MIN_INSTALLER_BYTES = 100 * 1024  # 100 KiB
_SEMVER_RE = re.compile(r"v?(\d+)(?:\.(\d+))?(?:\.(\d+))?")
_RELEASE_TAG_PATH_RE = re.compile(r"/releases/tag/v?(\d+(?:\.\d+){0,2})")
_SHA256_RE = re.compile(r"^[0-9a-fA-F]{64}$")


@dataclass(frozen=True, slots=True)
class UpdateStatus:
    """Result of checking GitHub Releases for a newer ToolLens version."""

    status: str  # "update_available" | "up_to_date" | "ahead_of_release" | "no_release" | "error"
    current_version: str
    latest_version: str = ""
    update_available: bool = False
    release_url: str = ""
    release_notes: str = ""
    download_url: str = ""
    asset_name: str = ""
    sha256_url: str = ""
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


def _select_windows_asset(assets: list[Any]) -> tuple[str, str, str]:
    asset_name, download_url, sha256_url = "", "", ""
    for item in assets:
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or "")
        url = str(item.get("browser_download_url") or "")
        if not url:
            continue
        if name.startswith("ToolLens-Setup-") and name.endswith(".exe") and not download_url:
            asset_name, download_url = name, url
        elif name.upper() == "SHA256SUMS.TXT" and not sha256_url:
            sha256_url = url
    return asset_name, download_url, sha256_url


def _build_status_from_version(
    current_version: str,
    latest: str,
    *,
    release_url: str,
    release_notes: str = "",
    asset_name: str = "",
    download_url: str = "",
    sha256_url: str = "",
) -> UpdateStatus:
    latest_ver = parse_semver(latest) if latest else (0, 0, 0)
    current_ver = parse_semver(current_version)
    if latest and latest_ver > current_ver:
        status = "update_available"
        update_available = True
    elif latest and current_ver > latest_ver:
        status = "ahead_of_release"
        update_available = False
    else:
        status = "up_to_date"
        update_available = False

    return UpdateStatus(
        status=status,
        current_version=current_version,
        latest_version=latest,
        update_available=update_available,
        release_url=release_url,
        release_notes=release_notes,
        download_url=download_url,
        asset_name=asset_name,
        sha256_url=sha256_url,
    )


def _check_via_release_redirect(
    current_version: str,
    resolver: ResolverFn | None,
    transport: httpx.BaseTransport | None,
    timeout: float,
) -> UpdateStatus:
    """Fallback checker using the un-rate-limited GitHub /releases/latest 302 Location header."""
    try:
        validated = validate_url(GITHUB_RELEASE_LATEST_PAGE, resolver=resolver)
        with safe_http_client(follow_redirects=False, timeout=timeout, transport=transport) as client:
            resp = client.get(validated, headers={"User-Agent": f"ToolLens/{current_version}"})
    except Exception as exc:
        return UpdateStatus(status="error", current_version=current_version, error=str(exc))

    if resp.status_code == 404:
        return UpdateStatus(status="no_release", current_version=current_version, update_available=False)
    if resp.status_code not in (301, 302, 303, 307, 308):
        return UpdateStatus(
            status="error",
            current_version=current_version,
            error=f"GitHub release redirect returned HTTP {resp.status_code}",
        )

    location = (resp.headers.get("Location") or resp.headers.get("location") or "").strip()
    if location.startswith("/"):
        location = f"https://github.com{location}"
    parsed = urlparse(location)
    if parsed.hostname and parsed.hostname.lower().rstrip(".") != "github.com":
        return UpdateStatus(
            status="error",
            current_version=current_version,
            error=f"Unexpected release redirect host: {parsed.hostname}",
        )
    match = _RELEASE_TAG_PATH_RE.search(parsed.path or location)
    if not match:
        return UpdateStatus(
            status="error",
            current_version=current_version,
            error=f"Could not parse release tag from Location header: {location!r}",
        )

    latest = match.group(1).lstrip("vV")
    release_url = f"https://github.com/MertAlii/ToolLens-Proxy/releases/tag/v{latest}"
    asset_name = f"ToolLens-Setup-{latest}-x64.exe"
    download_url = f"{OFFICIAL_RELEASE_PREFIX}v{latest}/{asset_name}"
    sha256_url = f"{OFFICIAL_RELEASE_PREFIX}v{latest}/SHA256SUMS.txt"
    return _build_status_from_version(
        current_version,
        latest,
        release_url=release_url,
        asset_name=asset_name,
        download_url=download_url,
        sha256_url=sha256_url,
    )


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
        fallback = _check_via_release_redirect(current_version, resolver, transport, timeout)
        if fallback.status != "error":
            return fallback
        return UpdateStatus(status="error", current_version=current_version, error=str(exc))

    if resp.status_code == 404:
        return UpdateStatus(status="no_release", current_version=current_version, update_available=False)
    if resp.status_code in (403, 429) or resp.status_code >= 500:
        fallback = _check_via_release_redirect(current_version, resolver, transport, timeout)
        if fallback.status != "error":
            return fallback
        return UpdateStatus(
            status="error", current_version=current_version, error=f"GitHub API returned HTTP {resp.status_code}"
        )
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
    asset_name, download_url, sha256_url = _select_windows_asset(data.get("assets") or [])
    return _build_status_from_version(
        current_version,
        latest,
        release_url=release_url,
        release_notes=notes,
        asset_name=asset_name,
        download_url=download_url,
        sha256_url=sha256_url,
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


def _validate_download_url(
    download_url: str,
    resolver: ResolverFn | None = None,
    *,
    allow_cdn_redirect: bool = False,
) -> str:
    validated = validate_url(download_url, resolver=resolver)
    parsed = urlparse(validated)
    host = (parsed.hostname or "").lower().rstrip(".")
    if parsed.scheme.lower() != "https":
        raise SSRFError(f"Blocked non-HTTPS update URL: {parsed.scheme}://{host}")
    if allow_cdn_redirect:
        if host not in ALLOWED_CDN_REDIRECT_HOSTS:
            raise SSRFError(f"Blocked update redirect host: {host}")
        if host == "github.com" and not validated.startswith(OFFICIAL_RELEASE_PREFIX):
            raise SSRFError(f"Blocked non-official GitHub release URL: {validated}")
        return validated
    if not validated.startswith(OFFICIAL_RELEASE_PREFIX):
        raise SSRFError(
            f"Update URL must start with official release prefix {OFFICIAL_RELEASE_PREFIX}"
        )
    return validated


def _parse_sha256sums(text: str, asset_name: str) -> str:
    for line in text.splitlines():
        parts = line.strip().split()
        if len(parts) >= 2 and _SHA256_RE.match(parts[0]):
            fname = parts[-1].lstrip("*")
            if Path(fname).name == asset_name:
                return parts[0].lower()
    return ""


def _resolve_expected_sha256(
    download_url: str,
    client: httpx.Client,
    *,
    expected_sha256: str | None,
    sha256_url: str | None,
    resolver: ResolverFn | None,
) -> str:
    if expected_sha256 is not None:
        cleaned = expected_sha256.strip().lower()
        if not _SHA256_RE.match(cleaned):
            raise ValueError("expected_sha256 must be a valid 64-character hex SHA-256 digest.")
        return cleaned

    asset_name = Path(urlparse(download_url).path).name
    sums_url = sha256_url or (download_url.rsplit("/", 1)[0] + "/SHA256SUMS.txt")
    validated_sums = _validate_download_url(sums_url, resolver=resolver)
    resp = safe_fetch(
        validated_sums,
        method="GET",
        client=client,
        resolver=resolver,
        headers={"User-Agent": f"ToolLens/{__version__}"},
    )
    _validate_download_url(str(resp.url), resolver=resolver, allow_cdn_redirect=True)
    if resp.status_code >= 400:
        raise ValueError(f"Missing SHA256SUMS.txt for release asset '{asset_name}' (HTTP {resp.status_code})")
    digest = _parse_sha256sums(resp.text, asset_name)
    if not digest:
        raise ValueError(f"SHA256SUMS.txt does not contain a checksum entry for '{asset_name}'")
    return digest


def _download_installer_sync(
    download_url: str,
    resolver: ResolverFn | None,
    transport: httpx.BaseTransport | None,
    timeout: float,
    expected_sha256: str | None = None,
    sha256_url: str | None = None,
) -> Path:
    validated = _validate_download_url(download_url, resolver=resolver)
    with safe_http_client(follow_redirects=False, timeout=timeout, transport=transport) as client:
        want_sha = _resolve_expected_sha256(
            validated,
            client,
            expected_sha256=expected_sha256,
            sha256_url=sha256_url,
            resolver=resolver,
        )
        resp = safe_fetch(
            validated,
            method="GET",
            client=client,
            resolver=resolver,
            headers={"User-Agent": f"ToolLens/{__version__}"},
        )
        _validate_download_url(str(resp.url), resolver=resolver, allow_cdn_redirect=True)
        resp.raise_for_status()
        data = resp.content

    if len(data) < MIN_INSTALLER_BYTES or not data.startswith(b"MZ"):
        raise ValueError(
            f"Downloaded file is not a valid Windows PE installer (size={len(data)} bytes)"
        )
    actual_sha = hashlib.sha256(data).hexdigest().lower()
    if actual_sha != want_sha:
        raise ValueError(
            f"Installer SHA-256 mismatch: expected {want_sha}, got {actual_sha}"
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
    expected_sha256: str | None = None,
    sha256_url: str | None = None,
    resolver: ResolverFn | None = None,
    transport: httpx.BaseTransport | None = None,
    timeout: float = 60.0,
) -> dict[str, Any]:
    """Download a SHA-256-verified official GitHub Windows installer and launch silent upgrade."""
    dest = await asyncio.to_thread(
        _download_installer_sync,
        download_url,
        resolver,
        transport,
        timeout,
        expected_sha256,
        sha256_url,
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
