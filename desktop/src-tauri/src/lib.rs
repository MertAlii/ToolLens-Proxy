mod backend;
mod tray_sse;

use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

use serde::Serialize;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::window::Color;
use tauri::{AppHandle, Manager, RunEvent, Theme, Url, WebviewWindow, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_notification::NotificationExt;
use tauri_runtime::ResizeDirection;
use tokio::sync::Notify;

use crate::backend::BackendHandle;

struct DesktopState {
    backend: Arc<BackendHandle>,
    tray_close_enabled: AtomicBool,
    quitting: AtomicBool,
    shutdown: Arc<AtomicBool>,
    shutdown_notify: Arc<Notify>,
}

#[derive(Serialize)]
struct BackendInfo {
    base_url: String,
    port: u16,
    mode: String,
    tray_close_enabled: bool,
}

#[tauri::command]
fn get_backend_info(state: tauri::State<'_, DesktopState>) -> BackendInfo {
    BackendInfo {
        base_url: state.backend.base_url(),
        port: state.backend.port,
        mode: state.backend.mode.clone(),
        tray_close_enabled: state.tray_close_enabled.load(Ordering::Relaxed),
    }
}

#[tauri::command]
fn set_background_tray(state: tauri::State<'_, DesktopState>, enabled: bool) -> bool {
    state.tray_close_enabled.store(enabled, Ordering::Relaxed);
    enabled
}

#[tauri::command]
fn win_minimize(window: WebviewWindow) {
    let _ = window.minimize();
}

#[tauri::command]
fn win_toggle_maximize(window: WebviewWindow) -> bool {
    let currently_max = window.is_maximized().unwrap_or(false);
    if currently_max {
        let _ = window.unmaximize();
    } else {
        let _ = window.maximize();
    }
    window.is_maximized().unwrap_or(!currently_max)
}

#[tauri::command]
fn win_is_maximized(window: WebviewWindow) -> bool {
    window.is_maximized().unwrap_or(false)
}

#[tauri::command]
fn win_close(window: WebviewWindow) {
    let _ = window.close();
}

#[tauri::command]
fn win_start_dragging(window: WebviewWindow) {
    let _ = window.start_dragging();
}

#[tauri::command]
fn win_start_resize(window: WebviewWindow, direction: String) {
    let dir = match direction.as_str() {
        "North" => Some(ResizeDirection::North),
        "South" => Some(ResizeDirection::South),
        "East" => Some(ResizeDirection::East),
        "West" => Some(ResizeDirection::West),
        "NorthEast" => Some(ResizeDirection::NorthEast),
        "NorthWest" => Some(ResizeDirection::NorthWest),
        "SouthEast" => Some(ResizeDirection::SouthEast),
        "SouthWest" => Some(ResizeDirection::SouthWest),
        _ => None,
    };
    if let Some(d) = dir {
        let _ = window.as_ref().window().start_resize_dragging(d);
    }
}

#[tauri::command]
fn win_set_theme(window: WebviewWindow, theme: String) {
    match theme.as_str() {
        "dark" => {
            let _ = window.set_theme(Some(Theme::Dark));
            apply_native_vibrancy(&window, Some(true));
        }
        "light" => {
            let _ = window.set_theme(Some(Theme::Light));
            apply_native_vibrancy(&window, Some(false));
        }
        _ => {
            let _ = window.set_theme(None);
            apply_native_vibrancy(&window, None);
        }
    }
}

#[tauri::command]
fn save_export_file(app: AppHandle, filename: String, content: String) -> Result<String, String> {
    let safe_name = sanitize_export_filename(&filename);
    let base_downloads = app
        .path()
        .download_dir()
        .ok()
        .or_else(fallback_downloads_dir)
        .ok_or_else(|| "Unable to resolve user Downloads directory".to_string())?;

    let export_dir = base_downloads.join("ToolLens");
    std::fs::create_dir_all(&export_dir)
        .map_err(|e| format!("Failed to create export directory '{}': {e}", export_dir.display()))?;

    let target_path = export_dir.join(&safe_name);
    std::fs::write(&target_path, content.as_bytes())
        .map_err(|e| format!("Failed to write export file '{}': {e}", target_path.display()))?;

    Ok(target_path.to_string_lossy().into_owned())
}

fn truncate_utf8_chars(text: &str, max_chars: usize) -> String {
    let trimmed = text.trim();
    if trimmed.chars().count() <= max_chars {
        return trimmed.to_string();
    }
    let mut out: String = trimmed.chars().take(max_chars.saturating_sub(1)).collect();
    out.push('…');
    out
}

#[tauri::command]
fn send_native_notification(
    app: tauri::AppHandle,
    title: String,
    body: String,
) -> Result<bool, String> {
    let safe_title = truncate_utf8_chars(&title, 100);
    let safe_body = truncate_utf8_chars(&body, 200);
    let final_title = if safe_title.is_empty() {
        "ToolLens".to_string()
    } else {
        safe_title
    };
    app.notification()
        .builder()
        .title(final_title)
        .body(safe_body)
        .show()
        .map(|_| true)
        .map_err(|e| format!("Failed to display native notification: {e}"))
}

#[tauri::command]
async fn pick_local_path(window: WebviewWindow, mode: String) -> Result<Option<String>, String> {
    let pick_file = mode.eq_ignore_ascii_case("file");
    let title = if pick_file {
        "Select File for ToolLens"
    } else {
        "Select Folder for ToolLens"
    };

    tauri::async_runtime::spawn_blocking(move || {
        let dialog = rfd::FileDialog::new()
            .set_title(title)
            .set_parent(&window);
        let picked = if pick_file {
            dialog.pick_file()
        } else {
            dialog.pick_folder()
        };
        Ok(picked.map(|p| p.to_string_lossy().into_owned()))
    })
    .await
    .map_err(|e| format!("Path picker task failed: {e}"))?
}

fn sanitize_export_filename(raw: &str) -> String {
    let normalized = raw.replace('\\', "/");
    let leaf = Path::new(&normalized)
        .components()
        .filter_map(|c| match c {
            Component::Normal(seg) => Some(seg.to_string_lossy().into_owned()),
            _ => None,
        })
        .next_back()
        .unwrap_or_default();

    let cleaned: String = leaf
        .chars()
        .filter(|ch| !matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') && !ch.is_control())
        .collect();
    let trimmed = cleaned.trim().trim_matches('.');
    if trimmed.is_empty() || trimmed == "." || trimmed == ".." {
        "toollens-export.txt".to_string()
    } else {
        trimmed.to_string()
    }
}

fn fallback_downloads_dir() -> Option<PathBuf> {
    std::env::var_os("USERPROFILE")
        .or_else(|| std::env::var_os("HOME"))
        .map(|home| PathBuf::from(home).join("Downloads"))
}

fn apply_native_vibrancy(window: &WebviewWindow, dark: Option<bool>) {
    let is_light = match dark {
        Some(false) => true,
        Some(true) => false,
        None => matches!(window.theme(), Ok(Theme::Light)),
    };
    if is_light {
        let _ = window.set_background_color(Some(Color(250, 250, 250, 255)));
    } else {
        let _ = window.set_background_color(Some(Color(0, 0, 0, 255)));
    }

    #[cfg(target_os = "windows")]
    {
        if is_light {
            if window_vibrancy::apply_mica(window, Some(false)).is_err() {
                let _ = window_vibrancy::apply_acrylic(window, Some((245, 245, 247, 225)));
            }
        } else {
            let _ = window_vibrancy::clear_mica(window);
            let _ = window_vibrancy::clear_acrylic(window);
        }
    }

    #[cfg(target_os = "macos")]
    {
        use window_vibrancy::{
            apply_liquid_glass, apply_vibrancy, NSGlassEffectViewStyle, NSVisualEffectMaterial,
        };
        if apply_liquid_glass(window, NSGlassEffectViewStyle::Regular, None, Some(16.0)).is_err() {
            let _ = apply_vibrancy(window, NSVisualEffectMaterial::HudWindow, None, Some(16.0));
        }
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        let _ = (window, dark);
    }
}

fn open_external_url(url: &Url) {
    let raw = url.as_str();
    if !matches!(url.scheme(), "https" | "http") {
        return;
    }
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        use std::process::{Command, Stdio};
        let _ = Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", raw])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .creation_flags(0x0800_0000)
            .spawn();
    }
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open").arg(raw).spawn();
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let _ = std::process::Command::new("xdg-open").arg(raw).spawn();
    }
}

fn is_allowed_webview_url(url: &Url, allowed_port: u16) -> bool {
    match url.scheme() {
        "tauri" | "about" => true,
        "http" | "https" => {
            let host = url.host_str().unwrap_or("");
            if host == "tauri.localhost" {
                return true;
            }
            url.scheme() == "http"
                && host == "127.0.0.1"
                && url.port_or_known_default() == Some(allowed_port)
        }
        _ => false,
    }
}

fn show_and_focus_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn navigate_main(app: &AppHandle, route_path: &str) {
    show_and_focus_main(app);
    let state = app.state::<DesktopState>();
    let target = format!("{}{}", state.backend.base_url(), route_path);
    if let (Some(window), Ok(url)) = (app.get_webview_window("main"), Url::parse(&target)) {
        let _ = window.navigate(url);
    }
}

fn signal_shutdown(state: &DesktopState) {
    state.quitting.store(true, Ordering::SeqCst);
    state.shutdown.store(true, Ordering::SeqCst);
    state.shutdown_notify.notify_waiters();
    state.backend.shutdown();
}

fn build_system_tray(app: &AppHandle) -> tauri::Result<()> {
    let open_item = MenuItem::with_id(app, "open", "Open ToolLens", true, None::<&str>)?;
    let guard_item = MenuItem::with_id(app, "guard_status", "Guard Status", true, None::<&str>)?;
    let scan_item = MenuItem::with_id(app, "quick_scan", "Quick Scan", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;

    let menu = Menu::with_items(app, &[&open_item, &guard_item, &scan_item, &quit_item])?;

    let mut builder = TrayIconBuilder::with_id("toollens-tray")
        .menu(&menu)
        .tooltip("ToolLens — MCP Security Guard")
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => show_and_focus_main(app),
            "guard_status" => navigate_main(app, "/guard"),
            "quick_scan" => navigate_main(app, "/"),
            "quit" => {
                signal_shutdown(&app.state::<DesktopState>());
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_and_focus_main(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }

    builder.build(app)?;
    Ok(())
}

fn build_main_window(
    app: &AppHandle,
    token: &str,
    allowed_port: u16,
    start_minimized: bool,
) -> tauri::Result<WebviewWindow> {
    let token_json = serde_json::to_string(token).unwrap_or_else(|_| "\"\"".to_string());
    let init_script = format!(
        "window.__TOLLENS_TOKEN__ = {token_json}; window.__TOLLENS_DESKTOP__ = true;"
    );

    let nav_guard = move |url: &Url| -> bool {
        if is_allowed_webview_url(url, allowed_port) {
            true
        } else {
            open_external_url(url);
            false
        }
    };

    let window = if let Some(win_cfg) = app.config().app.windows.first() {
        WebviewWindowBuilder::from_config(app, win_cfg)?
            .visible(!start_minimized)
            .initialization_script(&init_script)
            .on_navigation(nav_guard)
            .build()?
    } else {
        WebviewWindowBuilder::new(app, "main", tauri::WebviewUrl::default())
            .title("ToolLens")
            .inner_size(1340.0, 840.0)
            .min_inner_size(980.0, 640.0)
            .center()
            .decorations(false)
            .shadow(true)
            .transparent(true)
            .visible(!start_minimized)
            .initialization_script(&init_script)
            .on_navigation(nav_guard)
            .build()?
    };

    apply_native_vibrancy(&window, None);
    if start_minimized {
        let _ = window.hide();
    }

    let app_handle = app.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event {
            let state = app_handle.state::<DesktopState>();
            let quitting = state.quitting.load(Ordering::SeqCst);
            let tray_enabled = state.tray_close_enabled.load(Ordering::Relaxed);
            if !quitting && tray_enabled {
                api.prevent_close();
                if let Some(win) = app_handle.get_webview_window("main") {
                    let _ = win.hide();
                }
            }
        }
    });

    Ok(window)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            get_backend_info,
            set_background_tray,
            win_minimize,
            win_toggle_maximize,
            win_is_maximized,
            win_close,
            win_start_dragging,
            win_start_resize,
            win_set_theme,
            save_export_file,
            pick_local_path,
            send_native_notification
        ])
        .setup(|app| {
            let backend = Arc::new(
                BackendHandle::spawn().map_err(|e| std::io::Error::other(e))?,
            );
            let shutdown = Arc::new(AtomicBool::new(false));
            let shutdown_notify = Arc::new(Notify::new());

            app.manage(DesktopState {
                backend: Arc::clone(&backend),
                tray_close_enabled: AtomicBool::new(false),
                quitting: AtomicBool::new(false),
                shutdown: Arc::clone(&shutdown),
                shutdown_notify: Arc::clone(&shutdown_notify),
            });

            let handle = app.handle().clone();
            let start_minimized = std::env::args().any(|a| a == "--minimized");
            let window = build_main_window(&handle, &backend.token, backend.port, start_minimized)?;
            build_system_tray(&handle)?;

            let startup_backend = Arc::clone(&backend);
            let startup_shutdown = Arc::clone(&shutdown);
            let startup_notify = Arc::clone(&shutdown_notify);
            let startup_handle = handle.clone();

            tauri::async_runtime::spawn(async move {
                match startup_backend.wait_for_health(Duration::from_secs(25)).await {
                    Ok(()) => {
                        let base_url = startup_backend.base_url();
                        let navigated = match serde_json::to_string(&base_url) {
                            Ok(url_json) => window
                                .eval(&format!("window.location.replace({url_json});"))
                                .is_ok(),
                            Err(_) => false,
                        };
                        if !navigated {
                            if let Ok(url) = Url::parse(&base_url) {
                                let _ = window.navigate(url);
                            }
                        }
                        tray_sse::spawn_sse_monitor(
                            startup_handle,
                            base_url,
                            startup_backend.token.clone(),
                            Arc::clone(&startup_shutdown),
                            Arc::clone(&startup_notify),
                        );

                        // Background watchdog: auto-restart backend if it exits unexpectedly.
                        let wd_backend = Arc::clone(&startup_backend);
                        let wd_shutdown = Arc::clone(&startup_shutdown);
                        let wd_notify = Arc::clone(&startup_notify);
                        let wd_window = window.clone();
                        tauri::async_runtime::spawn(async move {
                            let mut consecutive_failures: u32 = 0;
                            let backoffs = [1u64, 2, 5, 5, 5];
                            while !wd_shutdown.load(Ordering::Relaxed) {
                                tokio::select! {
                                    _ = wd_notify.notified() => break,
                                    _ = tokio::time::sleep(Duration::from_secs(2)) => {}
                                }
                                if wd_shutdown.load(Ordering::Relaxed) {
                                    break;
                                }
                                if !wd_backend.is_child_dead() {
                                    consecutive_failures = 0;
                                    continue;
                                }
                                if consecutive_failures >= 5 {
                                    break;
                                }
                                let wait_secs = backoffs[consecutive_failures as usize];
                                tokio::select! {
                                    _ = wd_notify.notified() => break,
                                    _ = tokio::time::sleep(Duration::from_secs(wait_secs)) => {}
                                }
                                if wd_shutdown.load(Ordering::Relaxed) {
                                    break;
                                }
                                match wd_backend.respawn() {
                                    Ok(()) => {
                                        if wd_backend
                                            .wait_for_health(Duration::from_secs(15))
                                            .await
                                            .is_ok()
                                        {
                                            consecutive_failures = 0;
                                            let _ = wd_window.eval(
                                                "window.dispatchEvent(new CustomEvent('toollens:backend-restarted'));",
                                            );
                                        } else {
                                            consecutive_failures += 1;
                                        }
                                    }
                                    Err(_) => {
                                        consecutive_failures += 1;
                                    }
                                }
                            }
                        });
                    }
                    Err(err) => {
                        let escaped = serde_json::to_string(&err)
                            .unwrap_or_else(|_| "\"Backend failed\"".into());
                        let _ = window.eval(&format!(
                            "var el = document.getElementById('status'); if (el) el.textContent = {escaped};"
                        ));
                    }
                }
            });

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building ToolLens desktop application");

    app.run(|app_handle, event| match event {
        RunEvent::ExitRequested { .. } | RunEvent::Exit => {
            signal_shutdown(&app_handle.state::<DesktopState>());
        }
        _ => {}
    });
}
