"""Zip-slip and zip-bomb safe archive extraction for ToolLens skill and MCP scanning."""

from __future__ import annotations

import stat
import zipfile
from pathlib import Path

DEFAULT_MAX_FILES = 500
DEFAULT_MAX_BYTES = 50 * 1024 * 1024  # 50 MiB
_CHUNK_SIZE = 64 * 1024
_ZIP_MAGIC = b"PK\x03\x04"


class UnsafeArchiveError(ValueError):
    """Raised when a ZIP archive violates path-traversal, symlink, or size safety bounds."""


def is_zip_path(path: Path) -> bool:
    """Return True if path points to an existing .zip file."""
    return path.is_file() and path.suffix.lower() == ".zip"


def _is_symlink_info(info: zipfile.ZipInfo) -> bool:
    mode = info.external_attr >> 16
    return bool(mode and stat.S_ISLNK(mode))


def _validate_member_path(member_name: str, dest_root: Path) -> Path:
    normalized = member_name.replace("\\", "/")
    if not normalized or normalized.startswith("/") or normalized.startswith("\\"):
        raise UnsafeArchiveError(f"Absolute archive member path blocked: {member_name!r}")
    if ":" in normalized.split("/", 1)[0]:
        raise UnsafeArchiveError(f"Drive-prefixed archive member path blocked: {member_name!r}")
    parts = [p for p in normalized.split("/") if p]
    if any(p == ".." for p in parts):
        raise UnsafeArchiveError(f"Path traversal ('..') in archive member blocked: {member_name!r}")

    target = (dest_root / Path(*parts)).resolve()
    try:
        target.relative_to(dest_root)
    except ValueError as exc:
        raise UnsafeArchiveError(f"Archive member escapes extraction root: {member_name!r}") from exc
    return target


def safe_extract_zip(
    zip_path: Path,
    dest: Path,
    *,
    max_files: int = DEFAULT_MAX_FILES,
    max_bytes: int = DEFAULT_MAX_BYTES,
) -> list[Path]:
    """Safely extract a .zip archive into `dest`, blocking zip-slip, symlinks, and zip bombs.

    Returns the list of extracted regular file paths.
    """
    src = Path(zip_path).resolve()
    if not src.is_file():
        raise UnsafeArchiveError(f"Archive not found: {src}")
    with src.open("rb") as fh:
        magic = fh.read(4)
    if magic[:2] != b"PK":
        raise UnsafeArchiveError(f"Invalid ZIP magic header in {src.name}")

    dest_root = Path(dest).resolve()
    dest_root.mkdir(parents=True, exist_ok=True)
    extracted: list[Path] = []
    total_bytes = 0
    file_count = 0

    try:
        zf_ctx = zipfile.ZipFile(src, "r")
    except zipfile.BadZipFile as exc:
        raise UnsafeArchiveError(f"Corrupt or invalid ZIP archive: {exc}") from exc

    with zf_ctx as zf:
        infos = zf.infolist()
        for info in infos:
            if _is_symlink_info(info):
                raise UnsafeArchiveError(f"Symlink entry blocked in ZIP archive: {info.filename!r}")
            if info.is_dir():
                if info.filename.strip("/\\"):
                    _validate_member_path(info.filename, dest_root)
                continue

            file_count += 1
            if file_count > max_files:
                raise UnsafeArchiveError(f"ZIP archive exceeds maximum file count ({max_files})")
            if info.file_size > max_bytes or (total_bytes + info.file_size) > max_bytes:
                raise UnsafeArchiveError(f"ZIP archive exceeds maximum uncompressed size ({max_bytes} bytes)")

            target = _validate_member_path(info.filename, dest_root)
            target.parent.mkdir(parents=True, exist_ok=True)

            with zf.open(info, "r") as member_fh, target.open("wb") as out_fh:
                while True:
                    chunk = member_fh.read(_CHUNK_SIZE)
                    if not chunk:
                        break
                    total_bytes += len(chunk)
                    if total_bytes > max_bytes:
                        raise UnsafeArchiveError(
                            f"ZIP archive actual uncompressed bytes exceed limit ({max_bytes} bytes)"
                        )
                    out_fh.write(chunk)
            extracted.append(target)

    return extracted
