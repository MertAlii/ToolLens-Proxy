"""SSRF-safe URL validation and manual hop-by-hop HTTP fetching."""

from __future__ import annotations

import ipaddress
import socket
from collections.abc import Callable, Iterable
from typing import Any
from urllib.parse import urljoin, urlparse

import httpx

ALLOWED_SCHEMES = frozenset({"http", "https"})
MAX_REDIRECT_HOPS = 3

_BLOCKED_HOSTNAMES = frozenset(
    {
        "localhost",
        "localhost.localdomain",
        "metadata.google.internal",
        "metadata.goog",
        "metadata.azure.internal",
        "instance-data",
    }
)

_EXTRA_BLOCKED_V4 = (
    ipaddress.IPv4Network("0.0.0.0/8"),
    ipaddress.IPv4Network("10.0.0.0/8"),
    ipaddress.IPv4Network("100.64.0.0/10"),
    ipaddress.IPv4Network("127.0.0.0/8"),
    ipaddress.IPv4Network("169.254.0.0/16"),
    ipaddress.IPv4Network("172.16.0.0/12"),
    ipaddress.IPv4Network("192.168.0.0/16"),
)

_EXTRA_BLOCKED_V6 = (
    ipaddress.IPv6Network("::/128"),
    ipaddress.IPv6Network("::1/128"),
    ipaddress.IPv6Network("fc00::/7"),
    ipaddress.IPv6Network("fe80::/10"),
    ipaddress.IPv6Network("ff00::/8"),
    ipaddress.IPv6Network("fd00:ec2::254/128"),
)

ResolverFn = Callable[[str, int | None], Iterable[tuple[Any, ...]]]


class SSRFError(ValueError):
    """Raised when a URL or redirect target violates SSRF policy."""


def _is_blocked_ip(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    """Check whether an IP (including IPv6-mapped IPv4) is non-public or blocked."""
    if isinstance(ip, ipaddress.IPv6Address):
        if ip.ipv4_mapped is not None:
            return _is_blocked_ip(ip.ipv4_mapped)
        if ip.sixtofour is not None and _is_blocked_ip(ip.sixtofour):
            return True
        if ip.teredo is not None and (
            _is_blocked_ip(ip.teredo[0]) or _is_blocked_ip(ip.teredo[1])
        ):
            return True
        if any(ip in net for net in _EXTRA_BLOCKED_V6):
            return True
    else:
        if any(ip in net for net in _EXTRA_BLOCKED_V4):
            return True

    return (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_reserved
        or ip.is_multicast
        or ip.is_unspecified
        or not ip.is_global
    )


def _default_resolver(host: str, port: int | None) -> list[tuple[Any, ...]]:
    return socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)


def validate_url_with_ips(
    url: str,
    *,
    resolver: ResolverFn | None = None,
) -> tuple[str, tuple[str, ...]]:
    """Validate URL and return (normalized_url, resolved_public_ips) for DNS-rebinding defense."""
    if not isinstance(url, str) or not url.strip():
        raise SSRFError("URL must be a non-empty string.")

    cleaned_url = url.strip()
    parsed = urlparse(cleaned_url)
    scheme = (parsed.scheme or "").lower()
    if scheme not in ALLOWED_SCHEMES:
        raise SSRFError(f"Blocked URL scheme: {scheme or '<empty>'}")

    hostname = parsed.hostname
    if not hostname:
        raise SSRFError("URL is missing a hostname.")

    try:
        port = parsed.port
    except ValueError as exc:
        raise SSRFError(f"Invalid URL port: {exc}") from exc

    host_clean = hostname.rstrip(".").lower()
    if (
        host_clean in _BLOCKED_HOSTNAMES
        or host_clean.endswith(".localhost")
        or host_clean.endswith(".internal")
        or host_clean.endswith(".local")
    ):
        raise SSRFError(f"Blocked internal/metadata hostname: {hostname}")

    if "%" in host_clean:
        raise SSRFError(f"Blocked scoped IPv6 address: {hostname}")

    try:
        literal_ip = ipaddress.ip_address(host_clean)
    except ValueError:
        literal_ip = None

    if literal_ip is not None:
        if _is_blocked_ip(literal_ip):
            raise SSRFError(f"Blocked non-public IP address: {literal_ip}")
        return cleaned_url, (str(literal_ip),)

    resolve_fn = resolver or _default_resolver
    try:
        addr_infos = list(resolve_fn(hostname, port))
    except OSError as exc:
        raise SSRFError(f"DNS resolution failed for {hostname}: {exc}") from exc

    if not addr_infos:
        raise SSRFError(f"DNS resolution returned no addresses for {hostname}")

    resolved_ips: list[str] = []
    for info in addr_infos:
        sockaddr = info[4]
        raw_ip = str(sockaddr[0]).split("%", 1)[0]
        try:
            resolved_ip = ipaddress.ip_address(raw_ip)
        except ValueError as exc:
            raise SSRFError(f"Unparseable resolved IP {raw_ip!r}") from exc
        if _is_blocked_ip(resolved_ip):
            raise SSRFError(
                f"Blocked resolved non-public IP {resolved_ip} for host {hostname}"
            )
        ip_str = str(resolved_ip)
        if ip_str not in resolved_ips:
            resolved_ips.append(ip_str)

    return cleaned_url, tuple(resolved_ips)


def validate_url(
    url: str,
    *,
    resolver: ResolverFn | None = None,
) -> str:
    """Validate that a URL uses http/https and resolves only to public global IPs."""
    validated, _ = validate_url_with_ips(url, resolver=resolver)
    return validated


def _verify_response_peer_ip(response: httpx.Response, expected_ips: tuple[str, ...]) -> None:
    """Verify actual connected peer IP on live network streams to prevent DNS rebinding TOCTOU."""
    stream = response.extensions.get("network_stream")
    if stream is None or not hasattr(stream, "get_extra_info"):
        return
    peer = stream.get_extra_info("server_addr") or stream.get_extra_info("peername")
    if not peer or not isinstance(peer, (tuple, list)) or not peer[0]:
        return
    raw_ip = str(peer[0]).split("%", 1)[0]
    try:
        peer_ip = ipaddress.ip_address(raw_ip)
    except ValueError as exc:
        raise SSRFError(f"Unparseable connected peer IP {raw_ip!r}") from exc
    if _is_blocked_ip(peer_ip):
        raise SSRFError(f"Blocked DNS-rebound non-public peer IP: {peer_ip}")
    if expected_ips and str(peer_ip) not in expected_ips:
        raise SSRFError(f"Connected peer IP {peer_ip} does not match validated DNS set {expected_ips}")


def safe_http_client(
    *,
    follow_redirects: bool = False,
    timeout: float = 10.0,
    transport: httpx.BaseTransport | None = None,
    **kwargs: Any,
) -> httpx.Client:
    """Create an httpx.Client with automatic redirects strictly disabled."""
    if follow_redirects:
        raise SSRFError(
            "Automatic redirects are forbidden; use safe_fetch() for validated hops."
        )
    return httpx.Client(
        follow_redirects=False,
        timeout=timeout,
        transport=transport,
        **kwargs,
    )


def safe_fetch(
    url: str,
    *,
    method: str = "GET",
    max_redirects: int = MAX_REDIRECT_HOPS,
    client: httpx.Client | None = None,
    resolver: ResolverFn | None = None,
    timeout: float = 10.0,
    **request_kwargs: Any,
) -> httpx.Response:
    """Fetch a URL with manual hop-by-hop SSRF redirect validation (up to 3 hops)."""
    if max_redirects < 0 or max_redirects > MAX_REDIRECT_HOPS:
        raise ValueError(f"max_redirects must be between 0 and {MAX_REDIRECT_HOPS}")

    if client is not None and client.follow_redirects:
        raise SSRFError("Provided httpx.Client must have follow_redirects=False.")

    owns_client = client is None
    active_client = client or safe_http_client(follow_redirects=False, timeout=timeout)

    current_url, current_ips = validate_url_with_ips(url, resolver=resolver)
    current_method = method.upper()
    kwargs = dict(request_kwargs)

    try:
        for hop in range(max_redirects + 1):
            response = active_client.request(current_method, current_url, **kwargs)
            _verify_response_peer_ip(response, current_ips)
            if not response.is_redirect:
                return response

            location = response.headers.get("location")
            if not location:
                return response

            if hop >= max_redirects:
                raise SSRFError(
                    f"Exceeded maximum redirect hops ({max_redirects}) at {current_url}"
                )

            next_url = urljoin(current_url, location)
            current_url, current_ips = validate_url_with_ips(next_url, resolver=resolver)

            if response.status_code == 303 or (
                response.status_code in (301, 302) and current_method == "POST"
            ):
                current_method = "GET"
                kwargs.pop("content", None)
                kwargs.pop("data", None)
                kwargs.pop("json", None)

        raise SSRFError(f"Exceeded maximum redirect hops ({max_redirects})")
    finally:
        if owns_client:
            active_client.close()
