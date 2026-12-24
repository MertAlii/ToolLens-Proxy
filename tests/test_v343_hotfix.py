"""Regression tests for v3.4.3 fresh-user hotfixes."""

from __future__ import annotations

import time
from pathlib import Path

from toollens.analyzers.static_ast import _is_minified_js_bundle, analyze_file
from toollens.core.config import ToolLensConfig, save_config
from toollens.web.state import load_web_settings


def _make_esbuild_bundle(target_bytes: int = 250_000) -> str:
    header = "var __commonJS = (cb, mod) => () => (mod || cb((mod = { exports: {} }).exports, mod), mod.exports);\n"
    header += "var __toESM = (mod) => mod;\n"
    chunk = "function helperFunc(x) { return x + 1; }\n"
    repeat = max(1, (target_bytes - len(header)) // len(chunk))
    return header + (chunk * repeat)


def test_is_minified_js_bundle_detects_large_multiline_esbuild_and_max_size(tmp_path: Path) -> None:
    esbuild_path = tmp_path / "mcp-server.mjs"
    esbuild_src = _make_esbuild_bundle(240_000)
    assert _is_minified_js_bundle(esbuild_path, esbuild_src.encode("utf-8"), esbuild_src.splitlines()) is True

    huge_path = tmp_path / "huge.mjs"
    huge_src = ("const val = 1;\n" * 40_000)
    assert len(huge_src.encode("utf-8")) > 512_000
    assert _is_minified_js_bundle(huge_path, huge_src.encode("utf-8"), huge_src.splitlines()) is True

    normal_path = tmp_path / "server.mjs"
    normal_src = "import { Server } from '@modelcontextprotocol/sdk/server';\n" + ("export const a = 1;\n" * 200)
    assert _is_minified_js_bundle(normal_path, normal_src.encode("utf-8"), normal_src.splitlines()) is False


def test_analyze_file_skips_ast_on_large_multiline_esbuild_bundle_quickly(tmp_path: Path) -> None:
    bundle = tmp_path / "server.mjs"
    bundle.write_text(_make_esbuild_bundle(260_000), encoding="utf-8")

    t0 = time.perf_counter()
    res = analyze_file(bundle, root_dir=tmp_path)
    elapsed = time.perf_counter() - t0

    assert res.files_scanned == 1
    assert elapsed < 0.5, f"Expected fast bundle skip, took {elapsed:.3f}s"


def test_is_minified_js_bundle_detects_pure_esm_esbuild_sections(tmp_path: Path) -> None:
    header = "// src/a.ts\nexport const a = 1;\n// src/b.ts\nexport const b = 2;\n// src/c.ts\n"
    body = "function itemValue(v) { return v + 1; }\n" * 6_000
    bundle = tmp_path / "esm-bundle.mjs"
    text = header + body
    assert len(text.encode("utf-8")) > 200_000
    bundle.write_text(text, encoding="utf-8")

    assert _is_minified_js_bundle(bundle, text.encode("utf-8"), text.splitlines()) is True
    t0 = time.perf_counter()
    res = analyze_file(bundle, root_dir=tmp_path)
    assert res.files_scanned == 1
    assert (time.perf_counter() - t0) < 1.5


def test_load_web_settings_clears_onboarding_without_terms_or_web_settings(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.setenv("TOOLLENS_HOME", str(tmp_path))
    save_config(ToolLensConfig(onboarding_completed=True, theme="dark", lang="tr"))
    assert not (tmp_path / "web_settings.json").exists()

    loaded = load_web_settings()
    assert loaded.onboarding_completed is False
    assert loaded.terms_accepted is False
