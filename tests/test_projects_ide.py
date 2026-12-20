"""Tests for safe jailed read-only Project Mini-IDE backend API and GitHub workspace snapshot."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

import httpx
import pytest

from toollens.analyzers.orchestrator import scan_target, workspace_cache_key_for_url
from toollens.core.models import EvidenceTier, Finding, ScanReport, Severity, Verdict
from toollens.core.store import ToolLensStore
from toollens.web.app import create_app


@pytest.fixture(autouse=True)
def _isolated_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    home = tmp_path / "toollens_home"
    home.mkdir(parents=True, exist_ok=True)
    monkeypatch.setenv("TOOLLENS_HOME", str(home))
    monkeypatch.setenv("TOOLLENS_DISABLE_AUTOSTART_REG", "1")
    monkeypatch.setenv("TOOLLENS_DISABLE_SCAN_AI_TRIAGE", "1")
    monkeypatch.setenv("TOLLENS_NO_OS_NOTIFY", "1")
    return home


def _make_sample_project(base: Path) -> Path:
    proj = base / "demo_mcp"
    (proj / "src").mkdir(parents=True)
    (proj / ".git").mkdir()
    (proj / "node_modules" / "pkg").mkdir(parents=True)
    (proj / "__pycache__").mkdir()
    (proj / "dist").mkdir()

    (proj / "src" / "server.py").write_text(
        "import os\n\ndef run(cmd: str):\n    return os.system(cmd)\n",
        encoding="utf-8",
    )
    (proj / "README.md").write_text("# Demo MCP\n\nSafe docs.\n", encoding="utf-8")
    (proj / "src" / "large.txt").write_text("A" * (270 * 1024), encoding="utf-8")
    (proj / "logo.png").write_bytes(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR")
    (proj / "blob.bin").write_bytes(b"hello\x00world")

    # Secret files (must be excluded from /files and blocked on /file)
    (proj / ".env").write_text("SECRET_KEY=topsecret\n", encoding="utf-8")
    (proj / ".env.local").write_text("TOKEN=abc\n", encoding="utf-8")
    (proj / "credentials.json").write_text('{"api_key":"secret"}', encoding="utf-8")
    (proj / "id_rsa").write_text("PRIVATE KEY DATA", encoding="utf-8")
    (proj / "cert.pem").write_text("PEM DATA", encoding="utf-8")
    (proj / "priv.key").write_text("KEY DATA", encoding="utf-8")

    # Excluded directories
    (proj / ".git" / "config").write_text("[core]\n", encoding="utf-8")
    (proj / "node_modules" / "pkg" / "index.js").write_text("module.exports = {};\n", encoding="utf-8")
    (proj / "__pycache__" / "server.cpython-312.pyc").write_bytes(b"\x00\x01")
    (proj / "dist" / "bundle.js").write_text("console.log(1)\n", encoding="utf-8")
    return proj


def _seed_project_with_report(proj_dir: Path, *, kind: str = "directory", target: str | None = None, metadata: dict[str, Any] | None = None) -> str:
    rep = ScanReport(
        target=target or str(proj_dir),
        target_type=kind,
        score=68,
        verdict=Verdict.HIGH_RISK,
        files_scanned=2,
        tools_inspected=1,
        findings=[
            Finding(
                rule_id="MCP01-CMD-INJECTION",
                owasp_mcp="MCP01",
                title="Command Injection",
                title_tr="Komut Enjeksiyonu",
                description="os.system called with untrusted arg",
                description_tr="os.system güvenilmeyen argümanla çağrıldı",
                remediation="Use subprocess.run without shell=True",
                remediation_tr="shell=True olmadan subprocess.run kullanın",
                severity=Severity.HIGH,
                evidence_tier=EvidenceTier.CONFIRMED,
                location="src/server.py:4",
                evidence="os.system(cmd)",
            ),
            Finding(
                rule_id="MCP03-LOW-NOTE",
                owasp_mcp="MCP03",
                title="Info Note",
                title_tr="Bilgi Notu",
                description="Readme check",
                description_tr="Readme kontrolü",
                remediation="Review docs",
                remediation_tr="Belgeleri inceleyin",
                severity=Severity.LOW,
                evidence_tier=EvidenceTier.HEURISTIC,
                location=str((proj_dir / "README.md").resolve()) + ":1",
                evidence="Safe docs",
            ),
        ],
        metadata=metadata or {},
    )
    with ToolLensStore() as store:
        store.save_scan(rep)
        row = store.upsert_project(
            name=proj_dir.name,
            kind=kind,
            target=target or str(proj_dir),
            last_scan_id=rep.scan_id,
        )
    return str(row["id"])


async def test_project_detail_files_and_file_content_with_findings(tmp_path: Path) -> None:
    proj = _make_sample_project(tmp_path)
    pid = _seed_project_with_report(proj)

    web_app = create_app(ipc_token="tok-ide-1")
    transport = httpx.ASGITransport(app=web_app)
    headers = {"X-ToolLens-Token": "tok-ide-1"}

    async with httpx.AsyncClient(transport=transport, base_url="http://127.0.0.1:8765") as client:
        detail = await client.get(f"/api/projects/{pid}", headers=headers)
        assert detail.status_code == 200
        d = detail.json()
        assert d["has_files"] is True
        assert d["files_root_kind"] == "local"
        assert d["latest_report"]["score"] == 68
        assert len(d["latest_report"]["findings"]) == 2

        files_resp = await client.get(f"/api/projects/{pid}/files", headers=headers)
        assert files_resp.status_code == 200
        data = files_resp.json()
        assert data["available"] is True
        assert data["root_kind"] == "local"
        paths = [f["path"] for f in data["files"]]
        assert "src/server.py" in paths
        assert "README.md" in paths
        assert "src/large.txt" in paths

        # Excluded dirs, binaries, and secrets must NOT appear
        for forbidden in (
            ".git/config",
            "node_modules/pkg/index.js",
            "dist/bundle.js",
            "logo.png",
            "blob.bin",
            ".env",
            ".env.local",
            "credentials.json",
            "id_rsa",
            "cert.pem",
            "priv.key",
        ):
            assert forbidden not in paths, f"Unexpectedly listed {forbidden}"

        by_path = {f["path"]: f for f in data["files"]}
        assert by_path["src/server.py"]["findings_count"] == 1
        assert by_path["src/server.py"]["max_severity"] == "high"
        assert by_path["README.md"]["findings_count"] == 1
        assert by_path["README.md"]["max_severity"] == "low"

        file_resp = await client.get(
            f"/api/projects/{pid}/file",
            params={"path": "src/server.py"},
            headers=headers,
        )
        assert file_resp.status_code == 200
        f = file_resp.json()
        assert f["path"] == "src/server.py"
        assert f["language"] == "python"
        assert f["line_count"] == 4
        assert f["truncated"] is False
        assert "os.system(cmd)" in f["content"]
        assert len(f["findings"]) == 1
        assert f["findings"][0]["rule_id"] == "MCP01-CMD-INJECTION"

        # Truncation for files > 256 KiB
        big_resp = await client.get(
            f"/api/projects/{pid}/file",
            params={"path": "src/large.txt"},
            headers=headers,
        )
        assert big_resp.status_code == 200
        assert big_resp.json()["truncated"] is True
        assert len(big_resp.json()["content"]) == 256 * 1024


async def test_project_file_security_traversal_secrets_binary_and_symlinks(tmp_path: Path) -> None:
    proj = _make_sample_project(tmp_path)
    outside = tmp_path / "outside_secret.txt"
    outside.write_text("TOP SECRET OUTSIDE", encoding="utf-8")

    # Attempt to create a symlink escaping the root
    symlink_created = False
    escape_link = proj / "escape.txt"
    try:
        os.symlink(outside, escape_link)
        symlink_created = True
    except (OSError, NotImplementedError):
        symlink_created = False

    pid = _seed_project_with_report(proj)
    web_app = create_app(ipc_token="tok-ide-2")
    transport = httpx.ASGITransport(app=web_app)
    headers = {"X-ToolLens-Token": "tok-ide-2"}

    async with httpx.AsyncClient(transport=transport, base_url="http://127.0.0.1:8765") as client:
        # Path traversal & absolute paths rejected
        for bad_path in ("../outside_secret.txt", "src/../../outside_secret.txt", str(outside), "/etc/passwd"):
            r = await client.get(f"/api/projects/{pid}/file", params={"path": bad_path}, headers=headers)
            assert r.status_code in (400, 403), f"Expected rejection for {bad_path}, got {r.status_code}"

        # Secret files blocked with 403
        for secret_path in (".env", ".env.local", "credentials.json", "id_rsa", "cert.pem", "priv.key"):
            r = await client.get(f"/api/projects/{pid}/file", params={"path": secret_path}, headers=headers)
            assert r.status_code == 403, f"Expected 403 for {secret_path}, got {r.status_code}"

        # Binary files rejected with 415
        r_bin = await client.get(f"/api/projects/{pid}/file", params={"path": "blob.bin"}, headers=headers)
        assert r_bin.status_code == 415

        # Excluded dirs blocked with 403
        r_git = await client.get(f"/api/projects/{pid}/file", params={"path": ".git/config"}, headers=headers)
        assert r_git.status_code == 403

        if symlink_created:
            r_sym = await client.get(f"/api/projects/{pid}/file", params={"path": "escape.txt"}, headers=headers)
            assert r_sym.status_code == 403
            listing = (await client.get(f"/api/projects/{pid}/files", headers=headers)).json()
            assert "escape.txt" not in [f["path"] for f in listing["files"]]


async def test_github_workspace_cache_snapshot_served_by_mini_ide(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    repo_url = "https://github.com/octocat/hello-mcp"
    expected_key = workspace_cache_key_for_url("https://github.com/octocat/hello-mcp.git")

    async def _fake_clone(_url: str, dest_dir: Path, **_kwargs: Any) -> Path:
        (dest_dir / ".git").mkdir(parents=True, exist_ok=True)
        (dest_dir / ".git" / "HEAD").write_text("ref: refs/heads/main\n", encoding="utf-8")
        (dest_dir / "node_modules" / "x").mkdir(parents=True, exist_ok=True)
        (dest_dir / "node_modules" / "x" / "a.js").write_text("export default 1;\n", encoding="utf-8")
        (dest_dir / "src").mkdir(parents=True, exist_ok=True)
        (dest_dir / "src" / "main.py").write_text("print('hi')\n", encoding="utf-8")
        (dest_dir / "img.png").write_bytes(b"\x89PNG\x00\x01\x02")
        return dest_dir

    monkeypatch.setattr("toollens.analyzers.orchestrator.clone_github_repo", _fake_clone)

    report = await scan_target(repo_url, persist=True, include_sca=False, include_skills=False)
    assert report.metadata.get("workspace_cache_key") == expected_key

    cache_dir = Path(os.environ["TOOLLENS_HOME"]) / "workspaces" / expected_key
    assert (cache_dir / "src" / "main.py").is_file()
    assert not (cache_dir / ".git").exists()
    assert not (cache_dir / "node_modules").exists()
    assert not (cache_dir / "img.png").exists()

    with ToolLensStore() as store:
        row = store.upsert_project(
            name="octocat/hello-mcp",
            kind="github_url",
            target=repo_url,
            last_scan_id=report.scan_id,
        )
        pid = str(row["id"])

    web_app = create_app(ipc_token="tok-ide-3")
    transport = httpx.ASGITransport(app=web_app)
    headers = {"X-ToolLens-Token": "tok-ide-3"}
    async with httpx.AsyncClient(transport=transport, base_url="http://127.0.0.1:8765") as client:
        files_resp = (await client.get(f"/api/projects/{pid}/files", headers=headers)).json()
        assert files_resp["available"] is True
        assert files_resp["root_kind"] == "github_cache"
        assert [f["path"] for f in files_resp["files"]] == ["src/main.py"]

        f_resp = (await client.get(f"/api/projects/{pid}/file", params={"path": "src/main.py"}, headers=headers)).json()
        assert f_resp["content"].replace("\r\n", "\n") == "print('hi')\n"
        assert f_resp["language"] == "python"


async def test_stdio_script_dir_root_resolution(tmp_path: Path) -> None:
    sdir = tmp_path / "my_stdio_srv"
    sdir.mkdir()
    script = sdir / "mcp_entry.py"
    script.write_text("print('ready')\n", encoding="utf-8")

    pid = _seed_project_with_report(sdir, kind="stdio_cmd", target=f'python "{script}"')

    web_app = create_app(ipc_token="tok-ide-4")
    transport = httpx.ASGITransport(app=web_app)
    headers = {"X-ToolLens-Token": "tok-ide-4"}
    async with httpx.AsyncClient(transport=transport, base_url="http://127.0.0.1:8765") as client:
        detail = (await client.get(f"/api/projects/{pid}", headers=headers)).json()
        assert detail["has_files"] is True
        assert detail["files_root_kind"] == "script_dir"
        listing = (await client.get(f"/api/projects/{pid}/files", headers=headers)).json()
        assert listing["root_kind"] == "script_dir"
        assert [f["path"] for f in listing["files"]] == ["mcp_entry.py"]
