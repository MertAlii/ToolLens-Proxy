# syntax=docker/dockerfile:1

# Stage 1: Build the React/Vite frontend bundle
FROM node:22-slim AS frontend-builder
WORKDIR /build/frontend

COPY frontend/package.json frontend/package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

COPY frontend/ ./
RUN npm run build

# Stage 2: Minimal Python 3.12 non-root runtime serving ToolLens API + SPA
FROM python:3.12-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    TOOLLENS_HOME=/home/toollens/.toollens \
    TOOLLENS_ALLOWED_HOSTS="127.0.0.1,localhost"
# Recommended run (local-only with IPC token):
#   docker run --rm -p 127.0.0.1:8765:8765 -e TOOLLENS_IPC_TOKEN=<secret> toollens
# Override TOOLLENS_ALLOWED_HOSTS only when placing ToolLens behind a trusted reverse proxy.

WORKDIR /app

RUN groupadd --system toollens \
    && useradd --system --gid toollens --create-home --home-dir /home/toollens toollens

COPY pyproject.toml LICENSE ./
COPY src/ ./src/
COPY --from=frontend-builder /build/frontend/dist/ ./src/toollens/web/static/

RUN pip install --no-cache-dir . \
    && mkdir -p /home/toollens/.toollens \
    && chown -R toollens:toollens /home/toollens /app

USER toollens
WORKDIR /home/toollens

EXPOSE 8765

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD python -c "import os, urllib.request; tok = os.environ.get('TOOLLENS_IPC_TOKEN', ''); req = urllib.request.Request('http://127.0.0.1:8765/api/system/health', headers={'X-ToolLens-Token': tok} if tok else {}); urllib.request.urlopen(req, timeout=3)" || exit 1

ENTRYPOINT ["toollens"]
CMD ["serve", "--host", "0.0.0.0", "--port", "8765"]
