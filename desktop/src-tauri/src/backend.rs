use std::env;
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use uuid::Uuid;

#[cfg(target_os = "windows")]
use std::os::windows::io::AsRawHandle;
#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(unix)]
use std::os::unix::process::CommandExt as UnixCommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[cfg(target_os = "windows")]
mod win_job {
    use std::ffi::c_void;
    use std::mem::{size_of, zeroed};
    use std::ptr::null_mut;

    type Handle = *mut c_void;
    const JOB_OBJECT_EXTENDED_LIMIT_INFORMATION_CLASS: u32 = 9;
    const JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE: u32 = 0x0000_2000;

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct IoCounters {
        read_operation_count: u64,
        write_operation_count: u64,
        other_operation_count: u64,
        read_transfer_count: u64,
        write_transfer_count: u64,
        other_transfer_count: u64,
    }

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct JobObjectBasicLimitInformation {
        per_process_user_time_limit: i64,
        per_job_user_time_limit: i64,
        limit_flags: u32,
        minimum_working_set_size: usize,
        maximum_working_set_size: usize,
        active_process_limit: u32,
        affinity: usize,
        priority_class: u32,
        scheduling_class: u32,
    }

    #[repr(C)]
    #[derive(Clone, Copy)]
    struct JobObjectExtendedLimitInformation {
        basic_limit_information: JobObjectBasicLimitInformation,
        io_info: IoCounters,
        process_memory_limit: usize,
        job_memory_limit: usize,
        peak_process_memory_used: usize,
        peak_job_memory_used: usize,
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn CreateJobObjectW(lp_job_attributes: *mut c_void, lp_name: *const u16) -> Handle;
        fn SetInformationJobObject(
            h_job: Handle,
            job_object_info_class: u32,
            lp_job_object_info: *const c_void,
            cb_job_object_info_length: u32,
        ) -> i32;
        fn AssignProcessToJobObject(h_job: Handle, h_process: Handle) -> i32;
        fn TerminateJobObject(h_job: Handle, u_exit_code: u32) -> i32;
        fn CloseHandle(h_object: Handle) -> i32;
    }

    pub struct JobGuard(Handle);

    // Win32 job handles are kernel objects safe to close/terminate from another thread under Mutex.
    unsafe impl Send for JobGuard {}

    impl JobGuard {
        pub fn new_kill_on_close() -> Option<Self> {
            unsafe {
                let handle = CreateJobObjectW(null_mut(), null_mut());
                if handle.is_null() {
                    return None;
                }
                let mut info: JobObjectExtendedLimitInformation = zeroed();
                info.basic_limit_information.limit_flags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
                let ok = SetInformationJobObject(
                    handle,
                    JOB_OBJECT_EXTENDED_LIMIT_INFORMATION_CLASS,
                    &info as *const _ as *const c_void,
                    size_of::<JobObjectExtendedLimitInformation>() as u32,
                );
                if ok == 0 {
                    CloseHandle(handle);
                    return None;
                }
                Some(Self(handle))
            }
        }

        pub fn assign_process(&self, process_handle: *mut c_void) -> bool {
            unsafe { AssignProcessToJobObject(self.0, process_handle) != 0 }
        }

        pub fn terminate(&self) {
            unsafe {
                let _ = TerminateJobObject(self.0, 1);
            }
        }
    }

    impl Drop for JobGuard {
        fn drop(&mut self) {
            unsafe {
                let _ = CloseHandle(self.0);
            }
        }
    }
}

#[cfg(unix)]
mod unix_proc {
    extern "C" {
        fn kill(pid: i32, sig: i32) -> i32;
    }

    pub const SIGTERM: i32 = 15;
    pub const SIGKILL: i32 = 9;

    pub fn kill_process_group(pgid: u32, signal: i32) {
        if pgid > 0 && pgid <= i32::MAX as u32 {
            unsafe {
                let _ = kill(-(pgid as i32), signal);
            }
        }
    }
}

/// Running local ToolLens FastAPI backend process managed by the desktop shell.
pub struct BackendHandle {
    pub port: u16,
    pub token: String,
    pub mode: String,
    launch_spec: Mutex<LaunchSpec>,
    child: Mutex<Option<Child>>,
    #[cfg(target_os = "windows")]
    job: Mutex<Option<win_job::JobGuard>>,
}

#[derive(Clone)]
struct LaunchSpec {
    program: PathBuf,
    args: Vec<String>,
    cwd: Option<PathBuf>,
    label: &'static str,
}

impl BackendHandle {
    /// Launch the ToolLens backend using priority resolution:
    /// 1) Bundled PyInstaller sidecar (`toollens-backend`)
    /// 2) Local `.venv` binary or `toollens` on `PATH`
    /// 3) `uv run --python 3.12 toollens serve`
    pub fn spawn() -> Result<Self, String> {
        let token = Uuid::new_v4().to_string();
        let mut last_errors = Vec::new();

        for _attempt in 0..3 {
            let listener = TcpListener::bind("127.0.0.1:0")
                .map_err(|e| format!("Failed to allocate local TCP port: {e}"))?;
            let port = listener
                .local_addr()
                .map_err(|e| format!("Failed to read bound port: {e}"))?
                .port();

            let candidates = resolve_launch_candidates(port);
            if candidates.is_empty() {
                return Err(
                    "No ToolLens backend launcher found (checked sidecar, .venv/PATH toollens, and uv)"
                        .to_string(),
                );
            }

            // Release the ephemeral listener immediately before spawn to minimize port TOCTOU window.
            drop(listener);

            let mut attempt_errors = Vec::new();
            for spec in candidates {
                match spawn_candidate(&spec, &token) {
                    Ok(mut child) => {
                        std::thread::sleep(Duration::from_millis(120));
                        if let Ok(Some(status)) = child.try_wait() {
                            attempt_errors.push(format!(
                                "{}: exited immediately with status {status}",
                                spec.label
                            ));
                            continue;
                        }

                        #[cfg(target_os = "windows")]
                        let job = {
                            let guard = win_job::JobGuard::new_kill_on_close();
                            if let Some(ref j) = guard {
                                let _ = j.assign_process(child.as_raw_handle());
                            }
                            Mutex::new(guard)
                        };

                        return Ok(Self {
                            port,
                            token,
                            mode: spec.label.to_string(),
                            launch_spec: Mutex::new(spec),
                            child: Mutex::new(Some(child)),
                            #[cfg(target_os = "windows")]
                            job,
                        });
                    }
                    Err(err) => {
                        attempt_errors.push(format!("{}: {err}", spec.label));
                    }
                }
            }
            last_errors = attempt_errors;
        }

        Err(format!(
            "Failed to start ToolLens backend via all launchers: {}",
            last_errors.join("; ")
        ))
    }

    pub fn base_url(&self) -> String {
        format!("http://127.0.0.1:{}", self.port)
    }

    /// Poll `GET /api/system/health` until the backend responds HTTP 200 or times out.
    pub async fn wait_for_health(&self, timeout: Duration) -> Result<(), String> {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(2))
            .build()
            .map_err(|e| format!("Failed to construct HTTP client: {e}"))?;

        let url = format!("{}/api/system/health", self.base_url());
        let deadline = Instant::now() + timeout;

        loop {
            if let Some(code) = self.poll_child_exit() {
                return Err(format!(
                    "ToolLens backend ({}) exited prematurely with status {code}",
                    self.mode
                ));
            }

            if let Ok(resp) = client
                .get(&url)
                .header("X-ToolLens-Token", &self.token)
                .send()
                .await
            {
                if resp.status().is_success() {
                    return Ok(());
                }
            }

            if Instant::now() >= deadline {
                return Err(format!(
                    "Timed out waiting for ToolLens backend ({}) at {url}",
                    self.mode
                ));
            }

            tokio::time::sleep(Duration::from_millis(150)).await;
        }
    }

    /// Terminate the managed backend process tree cleanly (including PyInstaller child workers).
    pub fn shutdown(&self) {
        #[cfg(target_os = "windows")]
        if let Ok(mut job_guard) = self.job.lock() {
            if let Some(job) = job_guard.take() {
                job.terminate();
                drop(job);
            }
        }

        if let Ok(mut guard) = self.child.lock() {
            if let Some(mut child) = guard.take() {
                #[cfg(unix)]
                {
                    let pid = child.id();
                    unix_proc::kill_process_group(pid, unix_proc::SIGTERM);
                    std::thread::sleep(Duration::from_millis(120));
                    unix_proc::kill_process_group(pid, unix_proc::SIGKILL);
                }
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    }

    /// Check whether the managed backend child process has exited unexpectedly.
    pub fn is_child_dead(&self) -> bool {
        self.poll_child_exit().is_some()
    }

    /// Re-launch the managed backend process on the same port and IPC token.
    pub fn respawn(&self) -> Result<(), String> {
        let spec = self
            .launch_spec
            .lock()
            .map_err(|_| "Failed to lock backend launch spec".to_string())?
            .clone();

        self.shutdown();

        let mut child = spawn_candidate(&spec, &self.token)?;
        std::thread::sleep(Duration::from_millis(120));
        if let Ok(Some(status)) = child.try_wait() {
            return Err(format!(
                "ToolLens backend ({}) exited immediately on respawn with status {status}",
                spec.label
            ));
        }

        #[cfg(target_os = "windows")]
        if let Ok(mut job_guard) = self.job.lock() {
            let guard = win_job::JobGuard::new_kill_on_close();
            if let Some(ref j) = guard {
                let _ = j.assign_process(child.as_raw_handle());
            }
            *job_guard = guard;
        }

        if let Ok(mut child_guard) = self.child.lock() {
            *child_guard = Some(child);
        }

        Ok(())
    }

    fn poll_child_exit(&self) -> Option<String> {
        let mut guard = self.child.lock().ok()?;
        let child = guard.as_mut()?;
        match child.try_wait() {
            Ok(Some(status)) => Some(status.to_string()),
            _ => None,
        }
    }
}

impl Drop for BackendHandle {
    fn drop(&mut self) {
        self.shutdown();
    }
}

fn serve_args(port: u16) -> Vec<String> {
    // IPC token is passed strictly via TOLLENS_IPC_TOKEN env var, never via CLI argv.
    vec![
        "serve".to_string(),
        "--host".to_string(),
        "127.0.0.1".to_string(),
        "--port".to_string(),
        port.to_string(),
    ]
}

fn resolve_launch_candidates(port: u16) -> Vec<LaunchSpec> {
    let mut specs = Vec::new();
    let args = serve_args(port);

    // 1) Bundled PyInstaller sidecar next to executable or in binaries/
    if let Some(sidecar) = find_bundled_sidecar() {
        specs.push(LaunchSpec {
            program: sidecar,
            args: args.clone(),
            cwd: None,
            label: "sidecar",
        });
    }

    // 2a) Local .venv/Scripts/toollens.exe or .venv/bin/toollens
    if let Some((venv_bin, project_root)) = find_local_venv_toollens() {
        specs.push(LaunchSpec {
            program: venv_bin,
            args: args.clone(),
            cwd: Some(project_root),
            label: "venv-toollens",
        });
    }

    // 2b) `toollens` on PATH
    if let Some(path_bin) = find_on_path(if cfg!(windows) {
        "toollens.exe"
    } else {
        "toollens"
    }) {
        specs.push(LaunchSpec {
            program: path_bin,
            args: args.clone(),
            cwd: find_project_root(),
            label: "path-toollens",
        });
    }

    // 3) `uv run --python 3.12 toollens serve ...`
    if let Some(uv_bin) = find_on_path(if cfg!(windows) { "uv.exe" } else { "uv" }) {
        let mut uv_args = vec![
            "run".to_string(),
            "--python".to_string(),
            "3.12".to_string(),
            "toollens".to_string(),
        ];
        uv_args.extend(args);
        specs.push(LaunchSpec {
            program: uv_bin,
            args: uv_args,
            cwd: find_project_root(),
            label: "uv-run",
        });
    }

    specs
}

fn host_arch_os_prefix() -> &'static str {
    #[cfg(all(target_os = "windows", target_arch = "x86_64"))]
    {
        "toollens-backend-x86_64-pc-windows-"
    }
    #[cfg(all(target_os = "windows", target_arch = "aarch64"))]
    {
        "toollens-backend-aarch64-pc-windows-"
    }
    #[cfg(all(target_os = "macos", target_arch = "aarch64"))]
    {
        "toollens-backend-aarch64-apple-darwin"
    }
    #[cfg(all(target_os = "macos", target_arch = "x86_64"))]
    {
        "toollens-backend-x86_64-apple-darwin"
    }
    #[cfg(all(target_os = "linux", target_arch = "x86_64"))]
    {
        "toollens-backend-x86_64-unknown-linux-"
    }
    #[cfg(all(target_os = "linux", target_arch = "aarch64"))]
    {
        "toollens-backend-aarch64-unknown-linux-"
    }
    #[cfg(not(any(
        all(target_os = "windows", target_arch = "x86_64"),
        all(target_os = "windows", target_arch = "aarch64"),
        all(target_os = "macos", target_arch = "aarch64"),
        all(target_os = "macos", target_arch = "x86_64"),
        all(target_os = "linux", target_arch = "x86_64"),
        all(target_os = "linux", target_arch = "aarch64"),
    )))]
    {
        "toollens-backend-"
    }
}

fn find_bundled_sidecar() -> Option<PathBuf> {
    let exe_dir = env::current_exe().ok()?.parent()?.to_path_buf();
    let mut search_dirs = vec![exe_dir.clone(), exe_dir.join("binaries")];
    if let Some(project_root) = find_project_root() {
        search_dirs.push(project_root.join("desktop").join("src-tauri").join("binaries"));
    }

    let exact_names: &[&str] = if cfg!(windows) {
        &["toollens-backend.exe", "toollens-backend"]
    } else {
        &["toollens-backend"]
    };
    let target_prefix = host_arch_os_prefix();

    for dir in &search_dirs {
        for name in exact_names {
            let candidate = dir.join(name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
        // Match strictly against current OS/arch target triple prefix (sorted for determinism)
        if let Ok(entries) = std::fs::read_dir(dir) {
            let mut matches: Vec<PathBuf> = entries
                .flatten()
                .map(|e| e.path())
                .filter(|path| {
                    if !path.is_file() {
                        return false;
                    }
                    let Some(fname) = path.file_name().and_then(|s| s.to_str()) else {
                        return false;
                    };
                    let matches_ext = if cfg!(windows) {
                        fname.ends_with(".exe")
                    } else {
                        !fname.ends_with(".exe")
                    };
                    fname.starts_with(target_prefix) && matches_ext
                })
                .collect();
            matches.sort();
            if let Some(best) = matches.into_iter().next() {
                return Some(best);
            }
        }
    }
    None
}

fn find_local_venv_toollens() -> Option<(PathBuf, PathBuf)> {
    let rel_bin = if cfg!(windows) {
        Path::new(".venv").join("Scripts").join("toollens.exe")
    } else {
        Path::new(".venv").join("bin").join("toollens")
    };

    for start in search_roots() {
        for ancestor in start.ancestors().take(6) {
            let candidate = ancestor.join(&rel_bin);
            if candidate.is_file() {
                return Some((candidate, ancestor.to_path_buf()));
            }
        }
    }
    None
}

fn find_project_root() -> Option<PathBuf> {
    for start in search_roots() {
        for ancestor in start.ancestors().take(6) {
            if ancestor.join("pyproject.toml").is_file()
                && ancestor.join("src").join("toollens").is_dir()
            {
                return Some(ancestor.to_path_buf());
            }
        }
    }
    None
}

fn search_roots() -> Vec<PathBuf> {
    let mut roots = Vec::new();
    if let Ok(cwd) = env::current_dir() {
        roots.push(cwd);
    }
    if let Ok(exe) = env::current_exe() {
        if let Some(parent) = exe.parent() {
            roots.push(parent.to_path_buf());
        }
    }
    roots
}

fn find_on_path(binary_name: &str) -> Option<PathBuf> {
    let path_var = env::var_os("PATH")?;
    for dir in env::split_paths(&path_var) {
        let candidate = dir.join(binary_name);
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    None
}

fn spawn_candidate(spec: &LaunchSpec, token: &str) -> Result<Child, String> {
    let mut cmd = Command::new(&spec.program);
    cmd.args(&spec.args)
        .env("TOLLENS_IPC_TOKEN", token)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    // Desktop shell delivers native OS notifications via tauri-plugin-notification
    if env::var_os("TOLLENS_NO_OS_NOTIFY").is_none() {
        cmd.env("TOLLENS_NO_OS_NOTIFY", "1");
    }

    if let Some(cwd) = &spec.cwd {
        cmd.current_dir(cwd);
    }

    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    #[cfg(unix)]
    {
        cmd.process_group(0);
    }

    cmd.spawn()
        .map_err(|e| format!("unable to spawn '{}': {e}", spec.program.display()))
}
