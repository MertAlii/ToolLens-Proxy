export type ResizeDirection =
  | "North"
  | "South"
  | "East"
  | "West"
  | "NorthEast"
  | "NorthWest"
  | "SouthEast"
  | "SouthWest";

function getInvoke() {
  if (typeof window === "undefined") return null;
  return window.__TAURI__?.core?.invoke ?? window.__TAURI_INTERNALS__?.invoke ?? null;
}

function getCurrentTauriWindow() {
  if (typeof window === "undefined") return null;
  return window.__TAURI__?.window?.getCurrentWindow?.() ?? null;
}

export function isDesktopApp(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(
    window.__TOLLENS_DESKTOP__ ||
      window.__TAURI__?.core?.invoke ||
      window.__TAURI_INTERNALS__?.invoke ||
      window.__TAURI__?.window?.getCurrentWindow,
  );
}

async function safeInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T | undefined> {
  const invoke = getInvoke();
  if (!invoke) return undefined;
  try {
    return (await invoke(cmd, args)) as T;
  } catch {
    return undefined;
  }
}

export async function winMinimize(): Promise<void> {
  const res = await safeInvoke("win_minimize");
  if (res === undefined) {
    try { await getCurrentTauriWindow()?.minimize?.(); } catch { /* ignore */ }
  }
}

export async function winToggleMaximize(): Promise<boolean> {
  const res = await safeInvoke<boolean>("win_toggle_maximize");
  if (typeof res === "boolean") return res;
  try {
    const win = getCurrentTauriWindow();
    await win?.toggleMaximize?.();
    return Boolean(await win?.isMaximized?.());
  } catch {
    return false;
  }
}

export async function winIsMaximized(): Promise<boolean> {
  const res = await safeInvoke<boolean>("win_is_maximized");
  if (typeof res === "boolean") return res;
  try {
    return Boolean(await getCurrentTauriWindow()?.isMaximized?.());
  } catch {
    return false;
  }
}

export async function winClose(): Promise<void> {
  const res = await safeInvoke("win_close");
  if (res === undefined) {
    try { await getCurrentTauriWindow()?.close?.(); } catch { /* ignore */ }
  }
}

export async function winStartDragging(): Promise<void> {
  const res = await safeInvoke("win_start_dragging");
  if (res === undefined) {
    try { await getCurrentTauriWindow()?.startDragging?.(); } catch { /* ignore */ }
  }
}

export async function winStartResize(direction: ResizeDirection): Promise<void> {
  await safeInvoke("win_start_resize", { direction });
}

export async function winSetTheme(theme: "light" | "dark" | "system"): Promise<void> {
  const res = await safeInvoke("win_set_theme", { theme });
  if (res === undefined) {
    try {
      await getCurrentTauriWindow()?.setTheme?.(theme === "system" ? null : theme);
    } catch { /* ignore */ }
  }
}

export async function saveExportFile(
  filename: string,
  content: string,
  mime = "text/plain",
): Promise<{ saved: boolean; path?: string; method: "tauri" | "browser" }> {
  const invoke = getInvoke();
  if (isDesktopApp() && invoke) {
    const path = (await invoke("save_export_file", { filename, content })) as string;
    return { saved: true, path, method: "tauri" };
  }
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { saved: true, path: filename, method: "browser" };
}
