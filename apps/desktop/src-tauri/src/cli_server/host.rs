//! The real [`Host`]: the app's pane registry, agent tracker and settings, plus the round
//! trips to the webview. Helper tabs are created, typed into and read by the webview (it owns
//! the terminals and the tab model), so Rust emits `cli:request` and waits for the webview's
//! `cli_reply` command.

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::Duration;

use serde::Deserialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::sync::oneshot;

use crate::agents::{AgentTracker, Source};
use crate::pty::{PaneSummary, ProcTopologyEntry, PtyRegistry};
use crate::settings::SettingsStore;

use super::service::Host;
use super::wait::AgentView;

/// How long Rust waits for the webview to answer each kind of request.
const RUN_TIMEOUT: Duration = Duration::from_secs(15);
const SEND_READ_TIMEOUT: Duration = Duration::from_secs(5);
/// Ancestors followed from the client's pid; shells nest, but never this deep.
const MAX_CHAIN_DEPTH: usize = 32;

/// The webview's answer to one `cli:request`.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliReply {
    pub ok: bool,
    #[serde(default)]
    pub pane_id: Option<String>,
    #[serde(default)]
    pub text: Option<String>,
    #[serde(default)]
    pub error: Option<String>,
}

/// Requests waiting for the webview, by request id.
#[derive(Default)]
pub struct PendingReplies(Mutex<HashMap<String, oneshot::Sender<CliReply>>>);

impl PendingReplies {
    fn map(&self) -> std::sync::MutexGuard<'_, HashMap<String, oneshot::Sender<CliReply>>> {
        self.0.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn register(&self, id: &str) -> oneshot::Receiver<CliReply> {
        let (tx, rx) = oneshot::channel();
        self.map().insert(id.to_string(), tx);
        rx
    }

    fn forget(&self, id: &str) {
        self.map().remove(id);
    }

    /// Hands the webview's reply to its waiting request; `false` when nobody waits (late).
    pub fn resolve(&self, id: &str, reply: CliReply) -> bool {
        match self.map().remove(id) {
            Some(tx) => tx.send(reply).is_ok(),
            None => false,
        }
    }
}

/// The webview answers a `cli:request` (see `W\features\helpers\cliBridge.ts`).
#[tauri::command]
pub fn cli_reply(
    pending: State<'_, PendingReplies>,
    id: String,
    ok: bool,
    pane_id: Option<String>,
    text: Option<String>,
    error: Option<String>,
) -> bool {
    pending.resolve(&id, CliReply { ok, pane_id, text, error })
}

/// Ancestors of `pid` (itself first), nearest first, from a process topology. Stops at the
/// root, at an unknown pid and at a cycle (pid reuse can make parent links loop).
pub fn ancestor_chain(topology: &[ProcTopologyEntry], pid: u32, max_depth: usize) -> Vec<u32> {
    let parents: HashMap<u32, u32> = topology.iter().map(|p| (p.pid, p.ppid)).collect();
    let mut chain = vec![pid];
    let mut current = pid;
    while chain.len() < max_depth {
        match parents.get(&current) {
            Some(&parent) if parent != 0 && !chain.contains(&parent) => {
                chain.push(parent);
                current = parent;
            }
            _ => break,
        }
    }
    chain
}

/// Only a hook or the program's own status report says what a helper is doing.
pub fn is_trusted(source: Source) -> bool {
    matches!(source, Source::Hook | Source::Program)
}

pub struct TauriHost {
    app: AppHandle,
}

impl TauriHost {
    pub fn new(app: AppHandle) -> Self {
        Self { app }
    }

    /// Emits `cli:request` with `fields` plus its id and `kind`, and waits for the reply.
    async fn call(&self, kind: &str, mut fields: Value, timeout: Duration) -> Result<CliReply, String> {
        let not_ready = || format!("{} window not ready", crate::brand::NAME);
        if self.app.get_webview_window("main").is_none() {
            return Err(not_ready());
        }
        let pending = self.app.state::<PendingReplies>();
        let id = uuid::Uuid::new_v4().to_string();
        let rx = pending.register(&id);
        if let Some(object) = fields.as_object_mut() {
            object.insert("id".into(), json!(id));
            object.insert("kind".into(), json!(kind));
        }
        if self.app.emit("cli:request", fields).is_err() {
            pending.forget(&id);
            return Err(not_ready());
        }
        match tokio::time::timeout(timeout, rx).await {
            Ok(Ok(reply)) if reply.ok => Ok(reply),
            Ok(Ok(reply)) => Err(reply.error.unwrap_or_else(|| "the request failed".to_string())),
            _ => {
                pending.forget(&id);
                Err(not_ready())
            }
        }
    }
}

impl Host for TauriHost {
    fn helper_cli_enabled(&self) -> bool {
        self.app.try_state::<SettingsStore>().is_some_and(|s| s.get().agents.helper_cli)
    }

    fn now_ms(&self) -> u64 {
        crate::agents::now_ms()
    }

    fn panes(&self) -> Vec<PaneSummary> {
        self.app.try_state::<PtyRegistry>().map(|p| p.pane_summaries()).unwrap_or_default()
    }

    fn agents(&self) -> Vec<AgentView> {
        self.app
            .try_state::<AgentTracker>()
            .map(|t| {
                t.snapshot()
                    .into_iter()
                    .map(|a| AgentView {
                        pane_id: a.pane_id,
                        state: a.state,
                        since_ms: a.since_ms,
                        trusted: is_trusted(a.source),
                        agent: a.source != Source::Program,
                    })
                    .collect()
            })
            .unwrap_or_default()
    }

    fn ancestors(&self, pid: u32) -> Vec<u32> {
        ancestor_chain(&crate::pty::system_process_topology(), pid, MAX_CHAIN_DEPTH)
    }

    fn launchable_agents(&self) -> Vec<String> {
        let Some(tracker) = self.app.try_state::<AgentTracker>() else {
            return Vec::new();
        };
        tracker
            .definitions()
            .items
            .iter()
            .filter(|d| d.def.launch.is_some() && d.def.id != "program")
            .map(|d| d.def.id.clone())
            .collect()
    }

    async fn run(&self, caller_pane: &str, agent: &str, name: &str) -> Result<String, String> {
        let fields = json!({ "callerPaneId": caller_pane, "agentId": agent, "name": name });
        let reply = self.call("run", fields, RUN_TIMEOUT).await?;
        reply.pane_id.filter(|p| !p.is_empty()).ok_or_else(|| "the window did not report the new pane".to_string())
    }

    async fn send(&self, pane_id: &str, text: &str) -> Result<(), String> {
        // The text goes to the webview and the pane only (rule 5: never logged).
        self.call("send", json!({ "paneId": pane_id, "text": text }), SEND_READ_TIMEOUT).await.map(|_| ())
    }

    async fn read(&self, pane_id: &str, lines: u32) -> Result<String, String> {
        let reply = self.call("read", json!({ "paneId": pane_id, "lines": lines }), SEND_READ_TIMEOUT).await?;
        Ok(reply.text.unwrap_or_default())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn proc(pid: u32, ppid: u32) -> ProcTopologyEntry {
        ProcTopologyEntry { pid, ppid, name: format!("p{pid}") }
    }

    #[test]
    fn ancestor_chain_walks_up_and_stops_at_the_root_unknowns_and_cycles() {
        let topo = [proc(10, 5), proc(5, 2), proc(2, 0)];
        assert_eq!(ancestor_chain(&topo, 10, 32), vec![10, 5, 2]);
        assert_eq!(ancestor_chain(&topo, 10, 2), vec![10, 5]);
        assert_eq!(ancestor_chain(&topo, 99, 32), vec![99]);
        // 7 -> 8 -> 7: pid reuse made a loop.
        assert_eq!(ancestor_chain(&[proc(7, 8), proc(8, 7)], 7, 32), vec![7, 8]);
    }

    #[test]
    fn only_hook_and_program_records_are_trusted() {
        assert!(is_trusted(Source::Hook));
        assert!(is_trusted(Source::Program));
        assert!(!is_trusted(Source::Heuristic));
    }

    #[tokio::test]
    async fn a_reply_reaches_the_waiting_request_once_and_late_ones_are_dropped() {
        let pending = PendingReplies::default();
        let rx = pending.register("a");
        let reply = CliReply { ok: true, pane_id: Some("p".into()), text: None, error: None };
        assert!(pending.resolve("a", reply.clone()));
        assert_eq!(rx.await.unwrap().pane_id.as_deref(), Some("p"));
        assert!(!pending.resolve("a", reply.clone()), "already answered");
        let _rx = pending.register("b");
        pending.forget("b");
        assert!(!pending.resolve("b", reply), "timed out requests are forgotten");
    }

    #[test]
    fn the_reply_payload_uses_camel_case_and_tolerates_missing_fields() {
        let reply: CliReply = serde_json::from_str(r#"{"ok":true,"paneId":"x"}"#).unwrap();
        assert_eq!(reply.pane_id.as_deref(), Some("x"));
        assert!(reply.text.is_none() && reply.error.is_none());
    }
}
