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
  return window.__TAURI_INTERNALS__?.invoke ?? null;
}

export function isDesktopApp(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.__TOLLENS_DESKTOP__ || window.__TAURI_INTERNALS__?.invoke);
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
  await safeInvoke("win_minimize");
}

export async function winToggleMaximize(): Promise<boolean> {
  const res = await safeInvoke<boolean>("win_toggle_maximize");
  return Boolean(res);
}

export async function winIsMaximized(): Promise<boolean> {
  const res = await safeInvoke<boolean>("win_is_maximized");
  return Boolean(res);
}

export async function winClose(): Promise<void> {
  await safeInvoke("win_close");
}

export async function winStartDragging(): Promise<void> {
  await safeInvoke("win_start_dragging");
}

export async function winStartResize(direction: ResizeDirection): Promise<void> {
  await safeInvoke("win_start_resize", { direction });
}

export async function winSetTheme(theme: "light" | "dark" | "system"): Promise<void> {
  await safeInvoke("win_set_theme", { theme });
}
