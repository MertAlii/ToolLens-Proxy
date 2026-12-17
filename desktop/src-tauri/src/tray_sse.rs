use std::collections::{HashSet, VecDeque};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

use futures_util::StreamExt;
use serde::Deserialize;
use serde_json::Value;
use tauri::AppHandle;
use tauri_plugin_notification::NotificationExt;

const CODE_RUG_PULL: i64 = -32099;
const CODE_SECURITY_BLOCK: i64 = -32098;
const MAX_SEEN_IDS: usize = 256;

#[derive(Debug, Deserialize)]
struct ProxyEventPayload {
    #[serde(default)]
    event_id: String,
    #[serde(default)]
    server_name: String,
    #[serde(default)]
    method: String,
    #[serde(default)]
    tool_name: Option<String>,
    #[serde(default)]
    action: String,
    #[serde(default)]
    reason: String,
    #[serde(default)]
    metadata: Value,
}

struct SeenEvents {
    order: VecDeque<String>,
    set: HashSet<String>,
}

impl SeenEvents {
    fn new() -> Self {
        Self {
            order: VecDeque::with_capacity(MAX_SEEN_IDS),
            set: HashSet::with_capacity(MAX_SEEN_IDS),
        }
    }

    fn insert_if_new(&mut self, id: &str) -> bool {
        if id.is_empty() {
            return true;
        }
        if !self.set.insert(id.to_string()) {
            return false;
        }
        self.order.push_back(id.to_string());
        if self.order.len() > MAX_SEEN_IDS {
            if let Some(oldest) = self.order.pop_front() {
                self.set.remove(&oldest);
            }
        }
        true
    }
}

/// Spawn a background Tokio task streaming `/api/guard/events/stream` and firing
/// instant native OS notifications on -32099 Rug-Pull and -32098 Injection/DLP blocks.
pub fn spawn_sse_monitor(
    app: AppHandle,
    base_url: String,
    token: String,
    shutdown: Arc<AtomicBool>,
) {
    tauri::async_runtime::spawn(async move {
        let client = match reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(5))
            .build()
        {
            Ok(c) => c,
            Err(_) => return,
        };

        let url = format!("{base_url}/api/guard/events/stream?replay=0");
        let mut seen = SeenEvents::new();
        let mut backoff_secs = 1u64;

        while !shutdown.load(Ordering::Relaxed) {
            let resp = client
                .get(&url)
                .header("X-ToolLens-Token", &token)
                .header("Accept", "text/event-stream")
                .send()
                .await;

            match resp {
                Ok(response) if response.status().is_success() => {
                    backoff_secs = 1;
                    consume_sse_stream(&app, response, &shutdown, &mut seen).await;
                }
                _ => {}
            }

            if shutdown.load(Ordering::Relaxed) {
                break;
            }
            tokio::time::sleep(Duration::from_secs(backoff_secs)).await;
            backoff_secs = (backoff_secs * 2).min(8);
        }
    });
}

async fn consume_sse_stream(
    app: &AppHandle,
    response: reqwest::Response,
    shutdown: &Arc<AtomicBool>,
    seen: &mut SeenEvents,
) {
    let mut stream = response.bytes_stream();
    let mut buffer = String::new();
    let mut current_event = String::new();
    let mut data_lines: Vec<String> = Vec::new();

    while !shutdown.load(Ordering::Relaxed) {
        let Some(chunk_res) = stream.next().await else {
            break;
        };
        let Ok(chunk) = chunk_res else {
            break;
        };

        buffer.push_str(&String::from_utf8_lossy(&chunk));

        while let Some(newline_idx) = buffer.find('\n') {
            let line = buffer[..newline_idx].trim_end_matches('\r').to_string();
            buffer.drain(..=newline_idx);

            if line.is_empty() {
                if !data_lines.is_empty() {
                    let payload = data_lines.join("\n");
                    if current_event.is_empty() || current_event == "proxy_event" {
                        handle_proxy_event(app, &payload, seen);
                    }
                    data_lines.clear();
                }
                current_event.clear();
                continue;
            }

            if line.starts_with(':') {
                continue;
            }
            if let Some(ev_name) = line.strip_prefix("event:") {
                current_event = ev_name.trim().to_string();
            } else if let Some(data_part) = line.strip_prefix("data:") {
                data_lines.push(data_part.trim_start().to_string());
            }
        }
    }
}

fn handle_proxy_event(app: &AppHandle, raw_json: &str, seen: &mut SeenEvents) {
    let Ok(ev) = serde_json::from_str::<ProxyEventPayload>(raw_json) else {
        return;
    };
    if !seen.insert_if_new(&ev.event_id) {
        return;
    }

    let code = ev
        .metadata
        .get("code")
        .and_then(|v| v.as_i64())
        .or_else(|| infer_code_from_event(&ev));

    let Some(err_code) = code else {
        return;
    };

    if err_code != CODE_RUG_PULL && err_code != CODE_SECURITY_BLOCK {
        return;
    }

    let server = if ev.server_name.is_empty() {
        "MCP Server".to_string()
    } else {
        ev.server_name.clone()
    };

    let target_label = match &ev.tool_name {
        Some(tool) if !tool.is_empty() => format!("{server} / {tool}"),
        _ if !ev.method.is_empty() => format!("{server} ({})", ev.method),
        _ => server,
    };

    let (title, fallback_reason) = if err_code == CODE_RUG_PULL {
        (
            "ToolLens Guard: Rug-Pull Blocked (-32099)",
            "Cryptographic MCP contract drift detected and blocked.",
        )
    } else {
        (
            "ToolLens Guard: Threat Blocked (-32098)",
            "Prompt injection or sensitive data exfiltration blocked.",
        )
    };

    let reason = if ev.reason.trim().is_empty() {
        fallback_reason.to_string()
    } else {
        truncate_chars(ev.reason.trim(), 180)
    };

    let body = format!("{target_label}: {reason}");
    let _ = app.notification().builder().title(title).body(body).show();
}

fn infer_code_from_event(ev: &ProxyEventPayload) -> Option<i64> {
    if ev.action != "block" {
        return None;
    }
    let lower = ev.reason.to_lowercase();
    if lower.contains("rug-pull") || lower.contains("contract drift") || lower.contains("-32099") {
        Some(CODE_RUG_PULL)
    } else if lower.contains("injection")
        || lower.contains("dlp")
        || lower.contains("exfil")
        || lower.contains("-32098")
    {
        Some(CODE_SECURITY_BLOCK)
    } else {
        None
    }
}

fn truncate_chars(text: &str, max_chars: usize) -> String {
    if text.chars().count() <= max_chars {
        return text.to_string();
    }
    let mut out: String = text.chars().take(max_chars.saturating_sub(1)).collect();
    out.push('…');
    out
}
