"""FastAPI application factory with TrustedHost, Origin, IPC token, and SPA fallback."""

from __future__ import annotations

import hmac
import os
from pathlib import Path
from urllib.parse import urlparse

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse

from toollens import __version__
from toollens.web.routes import ai, benchmark, guard, projects, scans, settings, skills, system
from toollens.web.state import WebAppState, attach_log_buffer

_ALLOWED_HOSTS = ["127.0.0.1", "localhost", "[::1]", "testserver"]
_LOCAL_ORIGINS = frozenset({"localhost", "127.0.0.1", "::1", "[::1]"})

_FALLBACK_HTML = """<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>ToolLens — UI Setup Guide</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 3rem auto; max-width: 680px; line-height: 1.6; color: #161618; background: #ffffff; padding: 0 1.25rem; }
    code, pre { background: #f5f6f8; padding: 0.2rem 0.45rem; border-radius: 6px; font-family: ui-monospace, monospace; }
    pre { padding: 1rem; overflow-x: auto; }
    .card { border: 1px solid rgba(22,22,24,0.1); border-radius: 16px; padding: 1.5rem; }
  </style>
</head>
<body>
  <div class="card">
    <h1>ToolLens Local API Server</h1>
    <p>The REST/SSE API is running, and no compiled frontend bundle was found in <code>src/toollens/web/static/</code> yet.</p>
    <p>To build and embed the web UI locally:</p>
    <pre>cd frontend
npm install
npm run build</pre>
    <p>Copy <code>frontend/dist/*</code> into <code>src/toollens/web/static/</code> and reload this page.</p>
  </div>
</body>
</html>
"""


def _is_allowed_origin(origin: str) -> bool:
    if origin in ("tauri://localhost", "https://tauri.localhost", "http://tauri.localhost"):
        return True
    parsed = urlparse(origin)
    if parsed.scheme not in ("http", "https"):
        return False
    host = (parsed.hostname or "").lower()
    return host in _LOCAL_ORIGINS


def create_app(
    *,
    ipc_token: str | None = None,
    static_dir: Path | None = None,
) -> FastAPI:
    """Create the local-only ToolLens FastAPI app with security middleware and SPA serving."""
    resolved_token = ipc_token if ipc_token is not None else (os.environ.get("TOLLENS_IPC_TOKEN", "").strip() or None)
    resolved_static = static_dir or (Path(__file__).with_name("static"))

    app = FastAPI(title="ToolLens Local API", version=__version__)
    app.state.web = WebAppState(ipc_token=resolved_token)
    attach_log_buffer()

    app.add_middleware(TrustedHostMiddleware, allowed_hosts=_ALLOWED_HOSTS)
    app.add_middleware(
        CORSMiddleware,
        allow_origin_regex=r"^(https?://(localhost|127\.0\.0\.1|\[::1\])(:\d+)?|tauri://localhost|https?://tauri\.localhost)$",
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def security_guard(request: Request, call_next: object) -> Response:
        origin = request.headers.get("origin")
        if origin and not _is_allowed_origin(origin):
            return JSONResponse({"detail": "Origin not allowed"}, status_code=403)

        token = app.state.web.ipc_token
        if token and request.url.path.startswith("/api/"):
            provided = request.headers.get("x-toollens-token") or request.query_params.get("token") or ""
            if not hmac.compare_digest(provided, token):
                return JSONResponse({"detail": "Unauthorized: invalid or missing X-ToolLens-Token"}, status_code=401)

        return await call_next(request)  # type: ignore[operator]

    app.include_router(system.router)
    app.include_router(settings.router)
    app.include_router(projects.router)
    app.include_router(scans.router)
    app.include_router(guard.router)
    app.include_router(skills.router)
    app.include_router(benchmark.router)
    app.include_router(ai.router)

    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_spa(full_path: str) -> Response:
        index_file = resolved_static / "index.html"
        if not index_file.is_file():
            return HTMLResponse(_FALLBACK_HTML, status_code=200)

        rel = full_path.lstrip("/")
        if rel:
            try:
                base_resolved = resolved_static.resolve()
                candidate = (resolved_static / rel).resolve()
                if candidate.is_file() and candidate.is_relative_to(base_resolved):
                    return FileResponse(candidate)
            except OSError:
                pass
        return FileResponse(index_file)

    return app
