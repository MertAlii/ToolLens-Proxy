"""Cross-platform subprocess helpers (suppress flashing console windows on Windows)."""

from __future__ import annotations

import subprocess
import sys
from typing import Any

_CREATE_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0x08000000)


def no_window_kwargs() -> dict[str, Any]:
    """Return kwargs that prevent a visible console window on Windows, else empty."""
    if sys.platform == "win32":
        return {"creationflags": _CREATE_NO_WINDOW}
    return {}
