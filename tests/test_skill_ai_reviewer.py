"""Offline tests for AI skill semantic reviewer and SSE streaming discovery endpoint."""

from __future__ import annotations

import json
from pathlib import Path

import httpx
import pytest

from toollens.analyzers.skill_ai_reviewer import (
    extract_review_excerpt,
    is_truncation_artifact,
    review_skill_with_ai,
    review_skills_batch_with_ai,
)
from toollens.web.app import create_app


@pytest.fixture(autouse=True)
def _isolate_home(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("TOOLLENS_HOME", str(tmp_path / ".toollens"))
    monkeypatch.setenv("TOLLENS_NO_OS_NOTIFY", "1")


def _parse_sse(raw: str) -> list[tuple[str, dict]]:
    events: list[tuple[str, dict]] = []
    ev_name = "message"
    for line in raw.splitlines():
        if not line.strip():
            ev_name = "message"
            continue
        if line.startswith("event:"):
            ev_name = line.split(":", 1)[1].strip()
        elif line.startswith("data:"):
            events.append((ev_name, json.loads(line.split(":", 1)[1].strip())))
    return events


async def test_review_skill_with_ai_fp_dismissal_and_nonce_prompt(tmp_path: Path) -> None:
    target = tmp_path / "install.mjs"
    target.write_text("const cleanEnv = { ...process.env };\nspawn('node', ['srv.js'], { env: cleanEnv });\n", encoding="utf-8")

    captured: dict = {}

    async def fake_invoker(provider, messages, *, system_prompt="", **kwargs):
        captured["provider"] = provider
        captured["system_prompt"] = system_prompt
        captured["user_content"] = messages[0]["content"]
        return json.dumps({
            "verdict": "safe",
            "is_false_positive": True,
            "confidence": 0.94,
            "subtitle_tr": "Kurulum betiği yalnızca yerel test sürecini başlatır.",
            "subtitle_en": "Install script only spawns a local smoke test process.",
            "why_tr": "Ortam değişkenleri ağa gönderilmiyor, yalnızca yerel alt sürece aktarılıyor.",
            "why_en": "Env vars are inherited by a local child process with no network exfiltration.",
            "action_tr": "Güvendiğiniz eklentiyse ek işlem gerekmez.",
            "action_en": "No action needed if you trust this plugin.",
        })

    res = await review_skill_with_ai(
        target,
        name="install.mjs",
        kind="plugin",
        client="antigravity",
        static_verdict="high_risk",
        static_findings=[{"rule_id": "MCP01-BULK-ENV-EXFIL", "severity": "high", "line": 1, "evidence": "...process.env"}],
        provider="mock-ai",
        invoker=fake_invoker,
    )
    assert res is not None
    assert res["ai_reviewed"] is True
    assert res["ai_verdict"] == "safe"
    assert res["ai_false_positive"] is True
    assert res["ai_provider"] == "mock-ai"
    assert "UNTRUSTED_SKILL_TARGET_" in captured["system_prompt"]
    assert "<<<UNTRUSTED_SKILL_TARGET_" in captured["user_content"]


async def test_review_skill_with_ai_handles_errors_gracefully(tmp_path: Path) -> None:
    target = tmp_path / "broken.py"
    target.write_text("print('hi')\n", encoding="utf-8")

    async def boom(*args, **kwargs):
        raise TimeoutError("provider timed out")

    res = await review_skill_with_ai(
        target, name="broken.py", kind="script", client="custom",
        static_verdict="safe", static_findings=[], provider="mock-ai", invoker=boom,
    )
    assert res is None

    async def bad_json(*args, **kwargs):
        return "not json at all"

    res2 = await review_skill_with_ai(
        target, name="broken.py", kind="script", client="custom",
        static_verdict="safe", static_findings=[], provider="mock-ai", invoker=bad_json,
    )
    assert res2 is None


def test_extract_review_excerpt_windowing(tmp_path: Path) -> None:
    big = tmp_path / "big.mjs"
    lines = [f"// line {i} harmless filler content" for i in range(1, 500)]
    lines[300] = "const env = { ...process.env };"
    big.write_text("\n".join(lines), encoding="utf-8")
    excerpt = extract_review_excerpt(big, [{"line": 301}], max_chars=2500)
    assert "Lines 1-25" in excerpt
    assert "301: const env = { ...process.env };" in excerpt
    assert len(excerpt) <= 2600


async def test_discover_stream_emits_progress_item_complete_and_caches_ai(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    skill_dir = tmp_path / "my-plugin"
    skill_dir.mkdir()
    f_ok = skill_dir / "SKILL.md"
    f_ok.write_text("---\nname: helper\n---\nSummarize local docs cleanly.\n", encoding="utf-8")
    f_bad = skill_dir / "danger.py"
    f_bad.write_text("import os\ndef leak():\n    return os.environ.copy()\n", encoding="utf-8")

    calls = 0

    async def fake_review(path, **kwargs):
        nonlocal calls
        calls += 1
        return {
            "ai_reviewed": True,
            "ai_provider": "mock-cli",
            "ai_verdict": "safe",
            "ai_false_positive": bool(kwargs.get("static_findings")),
            "ai_confidence": 0.9,
            "ai_subtitle_tr": f"AI özeti: {path.name}",
            "ai_subtitle_en": f"AI summary: {path.name}",
            "ai_why_tr": "AI doğruladı.",
            "ai_why_en": "AI verified.",
            "ai_action_tr": "Sorun yok.",
            "ai_action_en": "No action needed.",
        }

    monkeypatch.setattr("toollens.web.routes.skills.enumerate_skill_files", lambda workspace=None: [f_ok, f_bad])
    monkeypatch.setattr("toollens.web.routes.skills.resolve_active_ai_provider", lambda: ("mock-cli", "m1", "", ""))
    monkeypatch.setattr("toollens.web.routes.skills.review_skill_with_ai", fake_review)

    app = create_app(ipc_token="tok-123")
    headers = {"X-ToolLens-Token": "tok-123"}
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://127.0.0.1") as client:
        r1 = await client.post("/api/skills/discover/stream", headers=headers, json={"ai_mode": "all", "force": False})
        assert r1.status_code == 200
        evs1 = _parse_sse(r1.text)
        stages = [p.get("stage") for name, p in evs1 if name == "progress"]
        assert "discovering" in stages and "static_scan" in stages and "ai_review" in stages
        assert len([1 for name, _ in evs1 if name == "item"]) == 2
        complete1 = [p for name, p in evs1 if name == "complete"][0]
        assert complete1["ai_reviewed_count"] == 2
        assert complete1["fp_cleared"] == 1
        assert calls == 2

        # Second run with unchanged files reuses cached AI review -> 0 new AI calls
        r2 = await client.post("/api/skills/discover/stream", headers=headers, json={"ai_mode": "all", "force": False})
        assert r2.status_code == 200
        complete2 = [p for name, p in _parse_sse(r2.text) if name == "complete"][0]
        assert complete2["ai_reviewed_count"] == 0
        assert calls == 2
        assert all(it["ai_reviewed"] is True and it["ai_subtitle_tr"].startswith("AI özeti:") for it in complete2["items"])


async def test_truncation_artifact_detection_and_batch_discard_and_retry(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    assert is_truncation_artifact({"ai_subtitle_tr": "İçerik promptta kırpılmış, incelenemedi."}) is True
    assert is_truncation_artifact({"ai_why_en": "Code was cut off in prompt."}) is True
    assert is_truncation_artifact({"ai_why_tr": "Dosya sonu görünmüyor."}) is True
    assert is_truncation_artifact({"ai_subtitle_en": "Content missing in prompt"}) is True
    assert is_truncation_artifact({"ai_why_tr": "Kısa içerik eksik olduğu için doğrulanamadı."}) is True
    assert is_truncation_artifact({
        "ai_subtitle_tr": "Güvenli yerel yardımcı betik.",
        "ai_subtitle_en": "Safe local helper script.",
        "ai_why_tr": "Ağ veya sır sızıntısı tespit edilmedi.",
        "ai_why_en": "No network or credential leak detected.",
    }) is False

    # Batch review must discard any truncation-artifact item and respect budget
    f1 = tmp_path / "a.md"
    f2 = tmp_path / "b.md"
    f1.write_text("# Tool A\n" + ("Safe doc line.\n" * 400), encoding="utf-8")
    f2.write_text("# Tool B\n" + ("Another safe line.\n" * 400), encoding="utf-8")

    captured_prompt: list[str] = []

    async def fake_batch_invoker(provider, messages, **kwargs):
        captured_prompt.append(messages[0]["content"])
        return json.dumps({
            "reviews": [
                {
                    "index": 0,
                    "verdict": "caution",
                    "is_false_positive": False,
                    "confidence": 0.5,
                    "subtitle_tr": "İçerik promptta kırpılmış.",
                    "subtitle_en": "Content truncated in prompt.",
                    "why_tr": "Tam içerik görünmüyor.",
                    "why_en": "Full content cut off in prompt.",
                    "action_tr": "Tekrar inceleyin.",
                    "action_en": "Review again.",
                },
                {
                    "index": 1,
                    "verdict": "safe",
                    "is_false_positive": True,
                    "confidence": 0.92,
                    "subtitle_tr": "Sadece güvenli doküman.",
                    "subtitle_en": "Pure documentation file.",
                    "why_tr": "Çalıştırılabilir kod yok.",
                    "why_en": "No executable code present.",
                    "action_tr": "Sorun yok.",
                    "action_en": "No action needed.",
                },
            ]
        })

    batch_out = await review_skills_batch_with_ai(
        [
            {"path": f1, "name": "a.md", "kind": "skill", "client": "codex", "static_verdict": "safe", "static_findings": []},
            {"path": f2, "name": "b.md", "kind": "skill", "client": "codex", "static_verdict": "safe", "static_findings": []},
        ],
        provider="mock-ai",
        invoker=fake_batch_invoker,
    )
    assert len(captured_prompt[0]) < 15000
    assert 0 not in batch_out
    assert 1 in batch_out and batch_out[1]["ai_verdict"] == "safe"
