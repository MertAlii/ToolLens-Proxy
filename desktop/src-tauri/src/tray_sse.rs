use std::collections::{HashSet, VecDeque};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

use futures_util::StreamExt;
use serde::Deserialize;
use serde_json::Value;
use tauri::AppHandle;
use tauri_plugin_notification::NotificationExt;
use tokio::sync::Notify;

const CODE_RUG_PULL: i64 = -32099;
const CODE_SECURITY_BLOCK: i64 = -32098;
const MAX_SEEN_IDS: usize = 256;
const MAX_SSE_BUFFER_BYTES: usize = 1024 * 1024; // 1 MiB safety cap

#[derive(Debug, Deserialize)]
struct FindingStub {
    #[serde(default)]
    rule_id: String,
}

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
    synthetic: bool,
    #[serde(default)]
    findings: Vec<FindingStub>,
    #[serde(default)]
    metadata: Value,
}

#[derive(Debug, Deserialize)]
struct SystemNotificationPayload {
    #[serde(default, alias = "notification_id")]
    id: String,
    #[serde(default, alias = "category", alias = "type")]
    kind: String,
    #[serde(default)]
    title: String,
    #[serde(default)]
    title_tr: String,
    #[serde(default)]
    title_en: String,
    #[serde(default, alias = "message")]
    body: String,
    #[serde(default)]
    body_tr: String,
    #[serde(default)]
    body_en: String,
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

/// Spawn background Tokio tasks streaming `/api/guard/events/stream` and
/// `/api/system/notifications/stream` to fire instant native OS notifications
/// even when the window is hidden in the system tray.
pub fn spawn_sse_monitor(
    app: AppHandle,
    base_url: String,
    token: String,
    shutdown: Arc<AtomicBool>,
    shutdown_notify: Arc<Notify>,
) {
    let guard_url = format!("{base_url}/api/guard/events/stream?replay=0");
    spawn_sse_loop(
        app.clone(),
        guard_url,
        token.clone(),
        Arc::clone(&shutdown),
        Arc::clone(&shutdown_notify),
        process_guard_sse_block,
    );

    let notif_url = format!("{base_url}/api/system/notifications/stream?replay=0");
    spawn_sse_loop(
        app,
        notif_url,
        token,
        shutdown,
        shutdown_notify,
        process_notification_sse_block,
    );
}

fn spawn_sse_loop(
    app: AppHandle,
    url: String,
    token: String,
    shutdown: Arc<AtomicBool>,
    shutdown_notify: Arc<Notify>,
    handler: fn(&AppHandle, &str, &mut SeenEvents),
) {
    tauri::async_runtime::spawn(async move {
        let client = match reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(5))
            .build()
        {
            Ok(c) => c,
            Err(_) => return,
        };

        let mut seen = SeenEvents::new();
        let mut backoff_secs = 1u64;

        while !shutdown.load(Ordering::Relaxed) {
            let send_fut = tokio::time::timeout(
                Duration::from_secs(10),
                client
                    .get(&url)
                    .header("X-ToolLens-Token", &token)
                    .header("Accept", "text/event-stream")
                    .send(),
            );

            let resp_opt = tokio::select! {
                _ = shutdown_notify.notified() => break,
                res = send_fut => res.ok().and_then(|r| r.ok()),
            };

            if let Some(response) = resp_opt {
                if response.status().is_success() {
                    backoff_secs = 1;
                    consume_sse_stream(
                        &app,
                        response,
                        &shutdown,
                        &shutdown_notify,
                        &mut seen,
                        handler,
                    )
                    .await;
                }
            }

            if shutdown.load(Ordering::Relaxed) {
                break;
            }
            tokio::select! {
                _ = shutdown_notify.notified() => break,
                _ = tokio::time::sleep(Duration::from_secs(backoff_secs)) => {}
            }
            backoff_secs = (backoff_secs * 2).min(8);
        }
    });
}

async fn consume_sse_stream(
    app: &AppHandle,
    response: reqwest::Response,
    shutdown: &Arc<AtomicBool>,
    shutdown_notify: &Arc<Notify>,
    seen: &mut SeenEvents,
    handler: fn(&AppHandle, &str, &mut SeenEvents),
) {
    let mut stream = response.bytes_stream();
    let mut raw_buf: Vec<u8> = Vec::with_capacity(4096);

    while !shutdown.load(Ordering::Relaxed) {
        let next_chunk = tokio::select! {
            _ = shutdown_notify.notified() => break,
            chunk = tokio::time::timeout(Duration::from_secs(60), stream.next()) => {
                match chunk {
                    Ok(Some(Ok(bytes))) => bytes,
                    Ok(Some(Err(_))) | Ok(None) => break,
                    Err(_) => continue,
                }
            }
        };

        if raw_buf.len().saturating_add(next_chunk.len()) > MAX_SSE_BUFFER_BYTES {
            raw_buf.clear();
            continue;
        }
        raw_buf.extend_from_slice(&next_chunk);

        while let Some((event_end, sep_len)) = find_sse_event_boundary(&raw_buf) {
            let event_bytes: Vec<u8> = raw_buf.drain(..event_end).collect();
            raw_buf.drain(..sep_len);
            let block = String::from_utf8_lossy(&event_bytes);
            handler(app, &block, seen);
        }
    }
}

fn find_sse_event_boundary(buf: &[u8]) -> Option<(usize, usize)> {
    let mut i = 0;
    while i + 1 < buf.len() {
        if buf[i] == b'\n' && buf[i + 1] == b'\n' {
            return Some((i, 2));
        }
        if i + 3 < buf.len()
            && buf[i] == b'\r'
            && buf[i + 1] == b'\n'
            && buf[i + 2] == b'\r'
            && buf[i + 3] == b'\n'
        {
            return Some((i, 4));
        }
        i += 1;
    }
    None
}

fn parse_sse_block(block: &str) -> Option<(String, String)> {
    let mut current_event = String::new();
    let mut data_lines: Vec<String> = Vec::new();

    for raw_line in block.split('\n') {
        let line = raw_line.trim_end_matches('\r');
        if line.is_empty() || line.starts_with(':') {
            continue;
        }
        if let Some(ev_name) = line.strip_prefix("event:") {
            current_event = ev_name.trim().to_string();
        } else if let Some(data_part) = line.strip_prefix("data:") {
            data_lines.push(data_part.trim_start().to_string());
        }
    }

    if data_lines.is_empty() {
        return None;
    }
    Some((current_event, data_lines.join("\n")))
}

fn process_guard_sse_block(app: &AppHandle, block: &str, seen: &mut SeenEvents) {
    let Some((ev_name, payload)) = parse_sse_block(block) else {
        return;
    };
    if ev_name.is_empty() || ev_name == "proxy_event" {
        handle_proxy_event(app, &payload, seen);
    }
}

fn process_notification_sse_block(app: &AppHandle, block: &str, seen: &mut SeenEvents) {
    let Some((ev_name, payload)) = parse_sse_block(block) else {
        return;
    };
    if !ev_name.is_empty() && ev_name != "notification" && ev_name != "message" {
        return;
    }
    let Ok(item) = serde_json::from_str::<SystemNotificationPayload>(&payload) else {
        return;
    };
    if !matches!(
        item.kind.as_str(),
        "hitl_pending" | "system_test" | "proxy_block" | "rug_pull" | "trifecta" | "scan_alert"
    ) {
        return;
    }
    if !seen.insert_if_new(&item.id) {
        return;
    }

    let fallback_title = match item.kind.as_str() {
        "hitl_pending" => "ToolLens Guard: Approval Required (HITL)",
        "rug_pull" => "ToolLens Guard: Rug-Pull Blocked (-32099)",
        "trifecta" => "ToolLens Guard: Live Lethal Trifecta Alert",
        "proxy_block" => "ToolLens Guard: Threat Blocked (-32098)",
        "scan_alert" => "ToolLens Scan Alert",
        _ => "ToolLens Notification Test",
    };
    let raw_title = if !item.title.trim().is_empty() {
        item.title.trim()
    } else if !item.title_tr.trim().is_empty() {
        item.title_tr.trim()
    } else {
        item.title_en.trim()
    };
    let raw_body = if !item.body.trim().is_empty() {
        item.body.trim()
    } else if !item.body_tr.trim().is_empty() {
        item.body_tr.trim()
    } else {
        item.body_en.trim()
    };
    let title = if raw_title.is_empty() {
        fallback_title.to_string()
    } else {
        truncate_chars(raw_title, 100)
    };
    let body = if raw_body.is_empty() {
        "Open ToolLens to review this alert.".to_string()
    } else {
        truncate_chars(raw_body, 200)
    };
    let _ = app.notification().builder().title(title).body(body).show();
}

fn has_rule(ev: &ProxyEventPayload, rule_id: &str) -> bool {
    if ev.findings.iter().any(|f| f.rule_id.eq_ignore_ascii_case(rule_id)) {
        return true;
    }
    if ev
        .metadata
        .get("rule_id")
        .and_then(|v| v.as_str())
        .is_some_and(|s| s.eq_ignore_ascii_case(rule_id))
    {
        return true;
    }
    if ev
        .metadata
        .get("rule_ids")
        .and_then(|v| v.as_array())
        .is_some_and(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str())
                .any(|s| s.eq_ignore_ascii_case(rule_id))
        })
    {
        return true;
    }
    ev.reason.to_ascii_uppercase().contains(rule_id)
}

fn handle_proxy_event(app: &AppHandle, raw_json: &str, seen: &mut SeenEvents) {
    let Ok(ev) = serde_json::from_str::<ProxyEventPayload>(raw_json) else {
        return;
    };

    // Never fire native OS notifications for synthetic live-test simulations
    let is_synthetic = ev.synthetic
        || ev.server_name.eq_ignore_ascii_case("live-test-server")
        || ev
            .metadata
            .get("synthetic")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
    if is_synthetic {
        return;
    }

    if !seen.insert_if_new(&ev.event_id) {
        return;
    }

    let alert = if has_rule(&ev, "MCP10-LIVE-TRIFECTA") {
        Some((
            "ToolLens Guard: Live Lethal Trifecta Alert",
            "Private data access, untrusted content, and exfiltration sink chained in one session.",
        ))
    } else if has_rule(&ev, "MCP06-SAMPLING-ABUSE") {
        Some((
            "ToolLens Guard: Sampling Abuse Blocked",
            "Suspicious server-originated sampling/createMessage request was blocked.",
        ))
    } else if has_rule(&ev, "MCP01-ELICITATION-PHISHING") {
        Some((
            "ToolLens Guard: Elicitation Phishing Blocked",
            "Server requested sensitive credentials via elicitation/create and was blocked.",
        ))
    } else {
        let code = ev
            .metadata
            .get("code")
            .and_then(|v| v.as_i64())
            .or_else(|| infer_code_from_event(&ev));
        match code {
            Some(CODE_RUG_PULL) => Some((
                "ToolLens Guard: Rug-Pull Blocked (-32099)",
                "Cryptographic MCP contract drift detected and blocked.",
            )),
            Some(CODE_SECURITY_BLOCK) => Some((
                "ToolLens Guard: Threat Blocked (-32098)",
                "Prompt injection or sensitive data exfiltration blocked.",
            )),
            _ => None,
        }
    };

    let Some((title, fallback_reason)) = alert else {
        return;
    };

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

    let reason = if ev.reason.trim().is_empty() {
        fallback_reason.to_string()
    } else {
        truncate_chars(ev.reason.trim(), 180)
    };

    let body = truncate_chars(&format!("{target_label}: {reason}"), 200);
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
