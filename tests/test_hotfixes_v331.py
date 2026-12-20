"""Focused regression tests for ToolLens v3.3.1 core, updater, and autostart hotfixes."""

from __future__ import annotations

import socket
import sys
from pathlib import Path

import httpx
import pytest

from toollens.core.updater import (
    GITHUB_RELEASE_API,
    GITHUB_RELEASE_LATEST_PAGE,
    OFFICIAL_RELEASE_PREFIX,
    check_for_update,
)
from toollens.proxy._config_io import (
    _is_gui_desktop_exe,
    needs_wrapper_repair,
    resolve_toollens_command,
)
from toollens.web.app import create_app
from toollens.web.routes.system import apply_os_autostart
from toollens.web.state import WebSettings, WebSettingsPatch, load_web_settings


def _public_resolver(host: str, port: int | None) -> list[tuple]:
    return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("140.82.121.4", port or 443))]


@pytest.mark.skipif(sys.platform != "win32", reason="Windows GUI desktop exe detection")
def test_is_gui_desktop_exe_detects_tauri_app_not_cli(tmp_path: Path) -> None:
    app_dir = tmp_path / "Programs" / "ToolLens"
    bin_dir = app_dir / "bin"
    bin_dir.mkdir(parents=True)

    gui_exe = app_dir / "ToolLens.exe"
    gui_exe.write_bytes(b"gui")
    cli_exe = bin_dir / "toollens.exe"

    # Without sibling markers it's not classified as GUI exe
    assert _is_gui_desktop_exe(gui_exe) is False
    assert _is_gui_desktop_exe(cli_exe) is False

    # Case 1: WebView2Loader.dll marker
    wv = app_dir / "WebView2Loader.dll"
    wv.write_bytes(b"dll")
    assert _is_gui_desktop_exe(gui_exe) is True
    assert _is_gui_desktop_exe(cli_exe) is False
    wv.unlink()

    # Case 2: toollens-backend.exe marker
    backend = app_dir / "toollens-backend.exe"
    backend.write_bytes(b"backend")
    assert _is_gui_desktop_exe(gui_exe) is True
    assert _is_gui_desktop_exe(cli_exe) is False
    backend.unlink()

    # Case 3: parent/bin/toollens.exe marker alone
    cli_exe.write_bytes(b"cli")
    assert _is_gui_desktop_exe(gui_exe) is True
    assert _is_gui_desktop_exe(cli_exe) is False


@pytest.mark.skipif(sys.platform != "win32", reason="Windows GUI desktop exe resolution")
def test_resolve_toollens_command_prefers_bin_and_never_returns_gui_exe(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app_dir = tmp_path / "Programs" / "ToolLens"
    bin_dir = app_dir / "bin"
    bin_dir.mkdir(parents=True)
    gui_exe = app_dir / "ToolLens.exe"
    gui_exe.write_bytes(b"gui")
    (app_dir / "WebView2Loader.dll").write_bytes(b"dll")
    cli_exe = bin_dir / "toollens.exe"
    cli_exe.write_bytes(b"cli")

    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path))
    monkeypatch.setattr("shutil.which", lambda _name: str(gui_exe))

    # Must pick LOCALAPPDATA\Programs\ToolLens\bin\toollens.exe first
    resolved = resolve_toollens_command()
    assert Path(resolved) == cli_exe.resolve()

    # Even if bin/toollens.exe is absent and PATH points to GUI ToolLens.exe, never return GUI exe
    cli_exe.unlink()
    monkeypatch.setattr("toollens.proxy._config_io.sys.executable", str(tmp_path / "no_py" / "python.exe"))
    resolved_fallback = resolve_toollens_command()
    assert Path(resolved_fallback).resolve() != gui_exe.resolve()
    assert resolved_fallback == "toollens"

    # When PATH points to a legitimate CLI exe (and LOCALAPPDATA bin is missing), return PATH hit
    other_cli = tmp_path / "other" / "toollens.exe"
    other_cli.parent.mkdir(parents=True)
    other_cli.write_bytes(b"cli")
    monkeypatch.setattr("shutil.which", lambda _name: str(other_cli))
    assert Path(resolve_toollens_command()) == other_cli.resolve()


@pytest.mark.skipif(sys.platform != "win32", reason="Windows GUI desktop exe repair")
def test_needs_wrapper_repair_flags_gui_desktop_exe(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    app_dir = tmp_path / "Programs" / "ToolLens"
    bin_dir = app_dir / "bin"
    bin_dir.mkdir(parents=True)
    gui_exe = app_dir / "ToolLens.exe"
    gui_exe.write_bytes(b"gui")
    (app_dir / "toollens-backend.exe").write_bytes(b"backend")
    cli_exe = bin_dir / "toollens.exe"
    cli_exe.write_bytes(b"cli")

    assert needs_wrapper_repair(str(gui_exe), ["proxy", "--server-name", "x", "--", "node", "s.js"]) is True
    assert needs_wrapper_repair(str(gui_exe), ["mcp"]) is True
    assert needs_wrapper_repair(str(cli_exe), ["proxy", "--server-name", "x", "--", "node", "s.js"]) is False
    assert needs_wrapper_repair(str(cli_exe), ["mcp"]) is False

    # Bare "toollens.exe" resolving to GUI exe must also trigger repair
    monkeypatch.setattr("shutil.which", lambda _name: str(gui_exe))
    assert needs_wrapper_repair("toollens.exe", ["proxy", "--", "node"]) is True


async def test_updater_403_redirect_fallback_and_ahead_of_release() -> None:
    seen_urls: list[str] = []

    def _make_403_and_redirect(tag: str):
        def _handler(request: httpx.Request) -> httpx.Response:
            seen_urls.append(str(request.url))
            if str(request.url) == GITHUB_RELEASE_API:
                return httpx.Response(403, json={"message": "API rate limit exceeded"})
            if str(request.url) == GITHUB_RELEASE_LATEST_PAGE:
                return httpx.Response(
                    302,
                    headers={
                        "Location": f"https://github.com/MertAlii/ToolLens-Proxy/releases/tag/{tag}"
                    },
                )
            return httpx.Response(404)

        return httpx.MockTransport(_handler)

    # 1) HTTP 403 -> redirect fallback -> update_available
    st_upd = await check_for_update(
        current_version="3.2.0",
        resolver=_public_resolver,
        transport=_make_403_and_redirect("v3.3.1"),
    )
    assert GITHUB_RELEASE_API in seen_urls
    assert GITHUB_RELEASE_LATEST_PAGE in seen_urls
    assert st_upd.status == "update_available"
    assert st_upd.update_available is True
    assert st_upd.latest_version == "3.3.1"
    assert st_upd.release_url == "https://github.com/MertAlii/ToolLens-Proxy/releases/tag/v3.3.1"
    assert st_upd.download_url == f"{OFFICIAL_RELEASE_PREFIX}v3.3.1/ToolLens-Setup-3.3.1-x64.exe"
    assert st_upd.sha256_url == f"{OFFICIAL_RELEASE_PREFIX}v3.3.1/SHA256SUMS.txt"

    # 2) HTTP 429 -> redirect fallback -> up_to_date
    def _handler_429(request: httpx.Request) -> httpx.Response:
        if str(request.url) == GITHUB_RELEASE_API:
            return httpx.Response(429)
        return httpx.Response(
            302,
            headers={"Location": "https://github.com/MertAlii/ToolLens-Proxy/releases/tag/v3.3.1"},
        )

    st_same = await check_for_update(
        current_version="3.3.1",
        resolver=_public_resolver,
        transport=httpx.MockTransport(_handler_429),
    )
    assert st_same.status == "up_to_date"
    assert st_same.update_available is False
    assert st_same.latest_version == "3.3.1"

    # 3) Network exception on API -> redirect fallback -> ahead_of_release
    def _handler_exc(request: httpx.Request) -> httpx.Response:
        if str(request.url) == GITHUB_RELEASE_API:
            raise httpx.ConnectError("API unreachable")
        return httpx.Response(
            302,
            headers={"Location": "https://github.com/MertAlii/ToolLens-Proxy/releases/tag/v3.3.0"},
        )

    st_ahead = await check_for_update(
        current_version="3.3.1",
        resolver=_public_resolver,
        transport=httpx.MockTransport(_handler_exc),
    )
    assert st_ahead.status == "ahead_of_release"
    assert st_ahead.update_available is False
    assert st_ahead.latest_version == "3.3.0"
    assert st_ahead.release_url == "https://github.com/MertAlii/ToolLens-Proxy/releases/tag/v3.3.0"

    # 4) Normal 200 API response with older release -> ahead_of_release
    st_api_ahead = await check_for_update(
        current_version="3.4.0",
        resolver=_public_resolver,
        transport=httpx.MockTransport(
            lambda _req: httpx.Response(
                200,
                json={
                    "tag_name": "v3.3.0",
                    "html_url": "https://github.com/MertAlii/ToolLens-Proxy/releases/tag/v3.3.0",
                    "assets": [],
                },
            )
        ),
    )
    assert st_api_ahead.status == "ahead_of_release"
    assert st_api_ahead.update_available is False
    assert st_api_ahead.latest_version == "3.3.0"
    assert st_api_ahead.release_url == "https://github.com/MertAlii/ToolLens-Proxy/releases/tag/v3.3.0"


async def test_autostart_setting_patch_and_registry_guard(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("TOOLLENS_HOME", str(tmp_path / ".toollens"))
    monkeypatch.setenv("TOOLLENS_DISABLE_AUTOSTART_REG", "1")

    assert WebSettings().autostart_enabled is False
    assert WebSettingsPatch(autostart_enabled=True).autostart_enabled is True
    assert apply_os_autostart(True) is False
    assert apply_os_autostart(False) is False

    calls: list[bool] = []
    monkeypatch.setattr("toollens.web.routes.system.apply_os_autostart", lambda val: calls.append(val) or True)

    web_app = create_app(static_dir=tmp_path / "no_static")
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=web_app), base_url="http://127.0.0.1:8765") as client:
        r_get = await client.get("/api/system/settings")
        assert r_get.status_code == 200
        assert r_get.json()["autostart_enabled"] is False

        # Patching unrelated setting must NOT invoke apply_os_autostart
        r_theme = await client.put("/api/system/settings", json={"theme": "dark"})
        assert r_theme.status_code == 200
        assert calls == []

        # Explicitly patching autostart_enabled invokes apply_os_autostart and persists
        r_on = await client.put("/api/system/settings", json={"autostart_enabled": True})
        assert r_on.status_code == 200
        assert r_on.json()["autostart_enabled"] is True
        assert load_web_settings().autostart_enabled is True
        assert calls == [True]

        r_off = await client.put("/api/system/settings", json={"autostart_enabled": False})
        assert r_off.status_code == 200
        assert r_off.json()["autostart_enabled"] is False
        assert calls == [True, False]
