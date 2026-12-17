"""Best-effort OS notification helper honoring TOLLENS_NO_OS_NOTIFY=1."""

from __future__ import annotations

import os
import shutil
import subprocess
import sys

from toollens.core.subprocess_util import no_window_kwargs


def os_notify_disabled() -> bool:
    """Return True if OS notifications are suppressed via TOLLENS_NO_OS_NOTIFY."""
    val = os.environ.get("TOLLENS_NO_OS_NOTIFY", "").strip().lower()
    return val in ("1", "true", "yes", "on")


def _ps_escape(text: str) -> str:
    return text.replace("'", "''").replace("\r", " ").replace("\n", " ")


def send_os_notification(
    title: str,
    message: str,
    *,
    severity: str = "high",
    timeout_s: float = 3.0,
) -> bool:
    """Send a best-effort desktop notification without ever raising on failure."""
    if os_notify_disabled():
        return False

    clean_title = (title or "ToolLens Alert")[:120]
    clean_msg = (message or "")[:300]
    try:
        if sys.platform == "win32":
            ps_script = (
                "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, "
                "ContentType = WindowsRuntime] > $null; "
                "$xml = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent(1); "
                "$nodes = $xml.GetElementsByTagName('text'); "
                f"$nodes.Item(0).AppendChild($xml.CreateTextNode('{_ps_escape(clean_title)}')) > $null; "
                f"$nodes.Item(1).AppendChild($xml.CreateTextNode('{_ps_escape(clean_msg)}')) > $null; "
                "$toast = [Windows.UI.Notifications.ToastNotification]::new($xml); "
                "[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('ToolLens').Show($toast)"
            )
            res = subprocess.run(
                ["powershell", "-NoProfile", "-NonInteractive", "-Command", ps_script],
                capture_output=True,
                timeout=timeout_s,
                check=False,
                **no_window_kwargs(),
            )
            return res.returncode == 0

        if sys.platform == "darwin":
            osa = (
                f'display notification "{clean_msg.replace(chr(34), chr(39))}" '
                f'with title "{clean_title.replace(chr(34), chr(39))}"'
            )
            res = subprocess.run(
                ["osascript", "-e", osa],
                capture_output=True,
                timeout=timeout_s,
                check=False,
                **no_window_kwargs(),
            )
            return res.returncode == 0

        notify_send = shutil.which("notify-send")
        if notify_send:
            urgency = "critical" if severity in ("critical", "high") else "normal"
            res = subprocess.run(
                [notify_send, "-u", urgency, clean_title, clean_msg],
                capture_output=True,
                timeout=timeout_s,
                check=False,
                **no_window_kwargs(),
            )
            return res.returncode == 0
    except Exception:
        return False

    return False
