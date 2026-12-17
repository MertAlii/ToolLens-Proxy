use std::env;
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use uuid::Uuid;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Running local ToolLens FastAPI backend process managed by the desktop shell.
pub struct BackendHandle {
    pub port: u16,
    pub token: String,
    pub mode: String,
    child: Mutex<Option<Child>>,
}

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
        let port = pick_free_port()?;
        let token = Uuid::new_v4().to_string();
        let candidates = resolve_launch_candidates(port, &token);

        if candidates.is_empty() {
            return Err(
                "No ToolLens backend launcher found (checked sidecar, .venv/PATH toollens, and uv)"
                    .to_string(),
            );
        }

        let mut errors = Vec::new();
        for spec in candidates {
            match spawn_candidate(&spec, &token) {
                Ok(child) => {
                    return Ok(Self {
                        port,
                        token,
                        mode: spec.label.to_string(),
                        child: Mutex::new(Some(child)),
                    });
                }
                Err(err) => {
                    errors.push(format!("{}: {err}", spec.label));
                }
            }
        }

        Err(format!(
            "Failed to start ToolLens backend via all launchers: {}",
            errors.join("; ")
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

    /// Terminate the managed backend child process cleanly.
    pub fn shutdown(&self) {
        if let Ok(mut guard) = self.child.lock() {
            if let Some(mut child) = guard.take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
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

fn pick_free_port() -> Result<u16, String> {
    let listener = TcpListener::bind("127.0.0.1:0")
        .map_err(|e| format!("Failed to allocate local TCP port: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("Failed to read bound port: {e}"))?
        .port();
    drop(listener);
    Ok(port)
}

fn serve_args(port: u16, token: &str) -> Vec<String> {
    vec![
        "serve".to_string(),
        "--host".to_string(),
        "127.0.0.1".to_string(),
        "--port".to_string(),
        port.to_string(),
        "--ipc-token".to_string(),
        token.to_string(),
    ]
}

fn resolve_launch_candidates(port: u16, token: &str) -> Vec<LaunchSpec> {
    let mut specs = Vec::new();
    let args = serve_args(port, token);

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

    for dir in &search_dirs {
        for name in exact_names {
            let candidate = dir.join(name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
        // Check target-triple suffixed sidecars (e.g. toollens-backend-x86_64-pc-windows-msvc.exe)
        if let Ok(entries) = std::fs::read_dir(dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if !path.is_file() {
                    continue;
                }
                if let Some(fname) = path.file_name().and_then(|s| s.to_str()) {
                    let matches_prefix = fname.starts_with("toollens-backend-");
                    let matches_ext = if cfg!(windows) {
                        fname.ends_with(".exe")
                    } else {
                        !fname.ends_with(".exe")
                    };
                    if matches_prefix && matches_ext {
                        return Some(path);
                    }
                }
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

    cmd.spawn()
        .map_err(|e| format!("unable to spawn '{}': {e}", spec.program.display()))
}
