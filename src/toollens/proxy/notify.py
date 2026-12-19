"""Best-effort OS notification helper honoring TOLLENS_NO_OS_NOTIFY=1 (injection-safe)."""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
import threading

from toollens.core.subprocess_util import no_window_kwargs

# Constant PowerShell toast script — reads untrusted title/body strictly from env vars
# so ASCII quotes, Unicode smart quotes (\u2018-\u201b), and metacharacters cannot inject code.
# Uses registered HKCU AppUserModelId `dev.toollens.desktop` (with Windows PowerShell fallback)
# and explicit `<audio>` XML so Windows 11 displays and chimes desktop notifications reliably.
_WIN_TOAST_SCRIPT = (
    "$appId = 'dev.toollens.desktop'; "
    "$fallbackId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe'; "
    "try { "
    "  $regPath = 'HKCU:\\Software\\Classes\\AppUserModelId\\dev.toollens.desktop'; "
    "  if (-not (Test-Path $regPath)) { New-Item -Path $regPath -Force | Out-Null }; "
    "  New-ItemProperty -Path $regPath -Name 'DisplayName' -Value 'ToolLens' -PropertyType String -Force | Out-Null "
    "} catch { $appId = $fallbackId }; "
    "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, "
    "ContentType = WindowsRuntime] > $null; "
    "[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, "
    "ContentType = WindowsRuntime] > $null; "
    "$xml = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent(1); "
    "$nodes = $xml.GetElementsByTagName('text'); "
    "$nodes.Item(0).AppendChild($xml.CreateTextNode($env:TOOLLENS_TOAST_TITLE)) > $null; "
    "$nodes.Item(1).AppendChild($xml.CreateTextNode($env:TOOLLENS_TOAST_BODY)) > $null; "
    "$audio = $xml.CreateElement('audio'); "
    "if ($env:TOOLLENS_TOAST_SILENT -eq '1') { $audio.SetAttribute('silent', 'true') } "
    "else { $audio.SetAttribute('src', $env:TOOLLENS_TOAST_SOUND) }; "
    "$xml.DocumentElement.AppendChild($audio) > $null; "
    "$toast = [Windows.UI.Notifications.ToastNotification]::new($xml); "
    "try { [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($appId).Show($toast) } "
    "catch { [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($fallbackId).Show($toast) }"
)

_MAC_OSASCRIPT_ARGS = (
    "osascript",
    "-e",
    "on run argv",
    "-e",
    "display notification (item 2 of argv) with title (item 1 of argv)",
    "-e",
    "end run",
    "--",
)

_MAC_OSASCRIPT_SOUND_ARGS = (
    "osascript",
    "-e",
    "on run argv",
    "-e",
    'display notification (item 2 of argv) with title (item 1 of argv) sound name "Glass"',
    "-e",
    "end run",
    "--",
)


def os_notify_disabled() -> bool:
    """Return True if OS notifications are suppressed via TOLLENS_NO_OS_NOTIFY."""
    val = os.environ.get("TOLLENS_NO_OS_NOTIFY", "").strip().lower()
    return val in ("1", "true", "yes", "on")


def _sanitize_text(text: str, default: str, max_len: int) -> str:
    cleaned = (text or default).replace("\x00", "").replace("\r", " ").replace("\n", " ")
    return cleaned[:max_len]


def send_os_notification(
    title: str,
    message: str,
    *,
    severity: str = "high",
    sound: bool = True,
    timeout_s: float = 4.0,
) -> bool:
    """Send a best-effort desktop notification without ever interpolating untrusted strings."""
    if os_notify_disabled():
        return False

    clean_title = _sanitize_text(title, "ToolLens Alert", 120)
    clean_msg = _sanitize_text(message, "", 300)
    win_sound = (
        "ms-winsoundevent:Notification.Reminder"
        if severity in ("critical", "high")
        else "ms-winsoundevent:Notification.Default"
    )
    try:
        if sys.platform == "win32":
            env = {
                **os.environ,
                "TOOLLENS_TOAST_TITLE": clean_title,
                "TOOLLENS_TOAST_BODY": clean_msg,
                "TOOLLENS_TOAST_SOUND": win_sound,
                "TOOLLENS_TOAST_SILENT": "0" if sound else "1",
            }
            res = subprocess.run(
                ["powershell", "-NoProfile", "-NonInteractive", "-Command", _WIN_TOAST_SCRIPT],
                capture_output=True,
                timeout=timeout_s,
                check=False,
                env=env,
                **no_window_kwargs(),
            )
            return res.returncode == 0

        if sys.platform == "darwin":
            mac_args = _MAC_OSASCRIPT_SOUND_ARGS if sound else _MAC_OSASCRIPT_ARGS
            res = subprocess.run(
                [*mac_args, clean_title, clean_msg],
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
                [notify_send, "-u", urgency, "--", clean_title, clean_msg],
                capture_output=True,
                timeout=timeout_s,
                check=False,
                **no_window_kwargs(),
            )
            return res.returncode == 0
    except Exception:
        return False

    return False


def send_os_notification_async(
    title: str,
    message: str,
    *,
    severity: str = "high",
    sound: bool = True,
    timeout_s: float = 4.0,
) -> None:
    """Fire-and-forget notification on a daemon thread so the proxy loop never blocks."""
    if os_notify_disabled():
        return
    threading.Thread(
        target=send_os_notification,
        args=(title, message),
        kwargs={"severity": severity, "sound": sound, "timeout_s": timeout_s},
        daemon=True,
    ).start()
