mod backend;
mod tray_sse;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

use serde::Serialize;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, RunEvent, Url, WebviewWindow, WebviewWindowBuilder, WindowEvent};

use crate::backend::BackendHandle;

struct DesktopState {
    backend: Arc<BackendHandle>,
    tray_close_enabled: AtomicBool,
    quitting: AtomicBool,
    shutdown: Arc<AtomicBool>,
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

fn apply_native_vibrancy(window: &WebviewWindow) {
    #[cfg(target_os = "windows")]
    {
        if window_vibrancy::apply_mica(window, None).is_err() {
            let _ = window_vibrancy::apply_acrylic(window, Some((18, 18, 22, 180)));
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
        let _ = window;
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
                let state = app.state::<DesktopState>();
                state.quitting.store(true, Ordering::SeqCst);
                state.shutdown.store(true, Ordering::SeqCst);
                state.backend.shutdown();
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

fn build_main_window(app: &AppHandle, token: &str) -> tauri::Result<WebviewWindow> {
    let token_json = serde_json::to_string(token).unwrap_or_else(|_| "\"\"".to_string());
    let init_script = format!("window.__TOLLENS_TOKEN__ = {token_json};");

    let window = if let Some(win_cfg) = app.config().app.windows.first() {
        WebviewWindowBuilder::from_config(app, win_cfg)?
            .initialization_script(&init_script)
            .build()?
    } else {
        WebviewWindowBuilder::new(app, "main", tauri::WebviewUrl::default())
            .title("ToolLens")
            .inner_size(1280.0, 820.0)
            .min_inner_size(960.0, 640.0)
            .transparent(true)
            .initialization_script(&init_script)
            .build()?
    };

    apply_native_vibrancy(&window);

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
            set_background_tray
        ])
        .setup(|app| {
            let backend = Arc::new(
                BackendHandle::spawn().map_err(|e| std::io::Error::other(e))?,
            );
            let shutdown = Arc::new(AtomicBool::new(false));

            app.manage(DesktopState {
                backend: Arc::clone(&backend),
                tray_close_enabled: AtomicBool::new(true),
                quitting: AtomicBool::new(false),
                shutdown: Arc::clone(&shutdown),
            });

            let handle = app.handle().clone();
            let window = build_main_window(&handle, &backend.token)?;
            build_system_tray(&handle)?;

            let startup_backend = Arc::clone(&backend);
            let startup_shutdown = Arc::clone(&shutdown);
            let startup_handle = handle.clone();

            tauri::async_runtime::spawn(async move {
                match startup_backend.wait_for_health(Duration::from_secs(25)).await {
                    Ok(()) => {
                        let base_url = startup_backend.base_url();
                        if let Ok(url) = Url::parse(&base_url) {
                            let _ = window.navigate(url);
                        }
                        tray_sse::spawn_sse_monitor(
                            startup_handle,
                            base_url,
                            startup_backend.token.clone(),
                            startup_shutdown,
                        );
                    }
                    Err(err) => {
                        let escaped = serde_json::to_string(&err).unwrap_or_else(|_| "\"Backend failed\"".into());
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
            let state = app_handle.state::<DesktopState>();
            state.quitting.store(true, Ordering::SeqCst);
            state.shutdown.store(true, Ordering::SeqCst);
            state.backend.shutdown();
        }
        _ => {}
    });
}
