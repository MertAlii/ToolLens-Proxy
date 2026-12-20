#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]

use std::path::PathBuf;
use std::process::{Command, Stdio};

const CLI_SUBCOMMANDS: &[&str] = &[
    "proxy",
    "mcp",
    "scan",
    "serve",
    "doctor",
    "skills",
    "bench",
    "ai",
    "wrap",
    "pins",
    "watch",
    "--version",
    "--help",
    "-h",
    "-V",
];

fn is_cli_subcommand(arg: &str) -> bool {
    CLI_SUBCOMMANDS.contains(&arg)
}

fn find_sibling_cli() -> Option<PathBuf> {
    let current = std::env::current_exe().ok()?;
    let current_canon = current.canonicalize().unwrap_or_else(|_| current.clone());
    let dir = current.parent()?;

    #[cfg(target_os = "windows")]
    let candidates = [
        dir.join("bin").join("toollens.exe"),
        dir.join("toollens-backend.exe"),
    ];
    #[cfg(not(target_os = "windows"))]
    let candidates = [dir.join("bin").join("toollens"), dir.join("toollens-backend")];

    for cand in candidates {
        if cand.is_file() {
            let cand_canon = cand.canonicalize().unwrap_or_else(|_| cand.clone());
            if cand_canon != current_canon {
                return Some(cand);
            }
        }
    }
    None
}

fn try_forward_cli() {
    let args: Vec<String> = std::env::args().collect();
    let Some(first) = args.get(1) else {
        return;
    };
    if !is_cli_subcommand(first.as_str()) {
        return;
    }

    let Some(cli_bin) = find_sibling_cli() else {
        eprintln!("ToolLens CLI binary not found next to desktop executable.");
        std::process::exit(1);
    };

    let mut cmd = Command::new(&cli_bin);
    cmd.args(&args[1..])
        .stdin(Stdio::inherit())
        .stdout(Stdio::inherit())
        .stderr(Stdio::inherit());

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    match cmd.status() {
        Ok(status) => std::process::exit(status.code().unwrap_or(1)),
        Err(err) => {
            eprintln!("Failed to launch ToolLens CLI '{}': {err}", cli_bin.display());
            std::process::exit(1);
        }
    }
}

#[cfg(target_os = "windows")]
mod single_instance {
    use std::ffi::c_void;
    use std::ptr::{null, null_mut};

    type Handle = *mut c_void;
    type Hwnd = *mut c_void;

    const ERROR_ALREADY_EXISTS: u32 = 183;
    const SW_RESTORE: i32 = 9;

    #[link(name = "kernel32")]
    extern "system" {
        fn CreateMutexW(
            lp_mutex_attributes: *mut c_void,
            b_initial_owner: i32,
            lp_name: *const u16,
        ) -> Handle;
        fn GetLastError() -> u32;
        fn CloseHandle(h_object: Handle) -> i32;
    }

    #[link(name = "user32")]
    extern "system" {
        fn FindWindowW(lp_class_name: *const u16, lp_window_name: *const u16) -> Hwnd;
        fn ShowWindow(h_wnd: Hwnd, n_cmd_show: i32) -> i32;
        fn SetForegroundWindow(h_wnd: Hwnd) -> i32;
    }

    fn to_wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    pub struct InstanceGuard(Handle);

    impl Drop for InstanceGuard {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe {
                    let _ = CloseHandle(self.0);
                }
            }
        }
    }

    pub fn acquire_or_focus_existing() -> Option<InstanceGuard> {
        let mutex_name = to_wide("Local\\ToolLens_Desktop_SingleInstance");
        unsafe {
            let handle = CreateMutexW(null_mut(), 0, mutex_name.as_ptr());
            if handle.is_null() {
                // Fail open if mutex creation unexpectedly fails.
                return Some(InstanceGuard(null_mut()));
            }
            if GetLastError() == ERROR_ALREADY_EXISTS {
                let win_title = to_wide("ToolLens");
                let hwnd = FindWindowW(null(), win_title.as_ptr());
                if !hwnd.is_null() {
                    let _ = ShowWindow(hwnd, SW_RESTORE);
                    let _ = SetForegroundWindow(hwnd);
                }
                let _ = CloseHandle(handle);
                return None;
            }
            Some(InstanceGuard(handle))
        }
    }
}

fn main() {
    try_forward_cli();

    #[cfg(target_os = "windows")]
    let _instance_guard = match single_instance::acquire_or_focus_existing() {
        Some(guard) => guard,
        None => return,
    };

    toollens_desktop_lib::run();
}
