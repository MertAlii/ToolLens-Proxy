fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(
            tauri_build::AppManifest::new().commands(&[
                "get_backend_info",
                "set_background_tray",
                "save_export_file",
                "pick_local_path",
                "send_native_notification",
                "win_minimize",
                "win_toggle_maximize",
                "win_is_maximized",
                "win_close",
                "win_start_dragging",
                "win_start_resize",
                "win_set_theme",
            ]),
        ),
    )
    .expect("failed to run tauri-build");
}
