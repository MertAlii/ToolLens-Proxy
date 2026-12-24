"""FastAPI application factory with TrustedHost, Origin, IPC token, and SPA fallback."""

from __future__ import annotations

import asyncio
import contextlib
import hmac
import logging
import os
from collections.abc import AsyncIterator
from pathlib import Path
from urllib.parse import urlparse

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse

from toollens import __version__
from toollens.core.store import ToolLensStore
from toollens.proxy.hitl import HitlApprovalStore
from toollens.web.notifications import emit_hitl_notification, emit_proxy_event_notification
from toollens.web.routes import ai, benchmark, guard, projects, scans, settings, skills, system
from toollens.web.routes._skills_cache import scan_changed_skills_if_needed
from toollens.web.state import WebAppState, attach_log_buffer, load_web_settings

_log = logging.getLogger("toollens.web.app")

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


def _resolve_allowed_hosts() -> list[str]:
    hosts = list(_ALLOWED_HOSTS)
    extra = os.environ.get("TOOLLENS_ALLOWED_HOSTS", "").strip()
    if extra:
        for item in extra.split(","):
            h = item.strip()
            if h and h not in hosts:
                hosts.append(h)
    return hosts


def _poll_step_sync(store: ToolLensStore, last_rowid: int) -> tuple[int, list[tuple[int, Any]]]:
    """Run one SQLite poll tick on a persistent worker-thread store connection."""
    current_max = store.get_max_proxy_event_rowid()
    if current_max < last_rowid:
        last_rowid = 0
    rows = store.list_proxy_events_after_rowid(last_rowid, limit=100)
    if not rows and current_max > 0:
        rows = store.list_recent_proxy_events_with_rowid(limit=50)
    return last_rowid, rows


async def _poll_proxy_events_loop(app: FastAPI, *, interval: float = 0.5) -> None:
    """Tail SQLite proxy_events written by external `toollens proxy` processes into SSE broker."""
    web_state: WebAppState = app.state.web
    store: ToolLensStore | None = None
    last_rowid = 0
    seen_hitl_ids: set[str] = set()
    hitl_store = HitlApprovalStore()

    def _init_store() -> tuple[ToolLensStore, int, list[str]]:
        s = ToolLensStore()
        max_rid = s.get_max_proxy_event_rowid()
        ids = [ev.event_id for _rid, ev in s.list_recent_proxy_events_with_rowid(limit=200)]
        return s, max_rid, ids

    try:
        try:
            store, last_rowid, initial_ids = await asyncio.to_thread(_init_store)
            for eid in initial_ids:
                web_state.mark_published(eid)
        except Exception:
            store, last_rowid = None, 0

        while True:
            await asyncio.sleep(interval)
            try:
                if store is None:
                    store, last_rowid, initial_ids = await asyncio.to_thread(_init_store)
                    for eid in initial_ids:
                        web_state.mark_published(eid)
                    continue
                last_rowid, rows = await asyncio.to_thread(_poll_step_sync, store, last_rowid)
                for rowid, ev in rows:
                    if rowid > last_rowid:
                        last_rowid = rowid
                    if not web_state.was_published(ev.event_id):
                        web_state.mark_published(ev.event_id)
                        web_state.broker.publish(ev)
                        emit_proxy_event_notification(web_state.notifications, ev)
                pending_hitl = await asyncio.to_thread(hitl_store.list_pending)
                for rec in pending_hitl:
                    aid = str(rec.get("id") or "")
                    if aid and aid not in seen_hitl_ids:
                        seen_hitl_ids.add(aid)
                        emit_hitl_notification(web_state.notifications, rec)
                if len(seen_hitl_ids) > 500:
                    seen_hitl_ids = {str(r.get("id") or "") for r in pending_hitl if r.get("id")}
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                _log.debug("proxy event poll skipped: %s", exc)
    finally:
        if store is not None:
            await asyncio.to_thread(store.close)


async def _watch_skills_loop(*, interval: float = 5.0) -> None:
    """Incrementally scan changed skill/plugin files when `auto_scan_skills` is enabled."""
    while True:
        await asyncio.sleep(interval)
        try:
            if load_web_settings().auto_scan_skills:
                await asyncio.to_thread(scan_changed_skills_if_needed)
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            _log.debug("skills watch tick skipped: %s", exc)


def create_app(
    *,
    ipc_token: str | None = None,
    static_dir: Path | None = None,
) -> FastAPI:
    """Create the local-only ToolLens FastAPI app with security middleware and SPA serving."""
    env_token = (
        os.environ.get("TOOLLENS_IPC_TOKEN", "").strip()
        or os.environ.get("TOLLENS_IPC_TOKEN", "").strip()
        or None
    )
    resolved_token = ipc_token if ipc_token is not None else env_token
    resolved_static = static_dir or (Path(__file__).with_name("static"))

    @contextlib.asynccontextmanager
    async def _lifespan(fastapi_app: FastAPI) -> AsyncIterator[None]:
        proxy_task = asyncio.create_task(_poll_proxy_events_loop(fastapi_app))
        skills_task = asyncio.create_task(_watch_skills_loop())
        try:
            yield
        finally:
            for task in (proxy_task, skills_task):
                task.cancel()
            await asyncio.gather(proxy_task, skills_task, return_exceptions=True)

    app = FastAPI(title="ToolLens Local API", version=__version__, lifespan=_lifespan)
    app.state.web = WebAppState(ipc_token=resolved_token)
    attach_log_buffer()

    app.add_middleware(TrustedHostMiddleware, allowed_hosts=_resolve_allowed_hosts())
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

        # Allow CORS preflight OPTIONS requests through before checking IPC token.
        if request.method == "OPTIONS":
            return await call_next(request)  # type: ignore[operator]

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
        rel = full_path.lstrip("/")
        if rel == "api" or rel.startswith("api/"):
            return JSONResponse({"detail": "Not found"}, status_code=404)

        index_file = resolved_static / "index.html"
        if not index_file.is_file():
            return HTMLResponse(_FALLBACK_HTML, status_code=200)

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
