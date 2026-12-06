//! D-086: OSC 7501 program status -> the hub. The PTY reader thread only hands over what it
//! scanned ([`submit`]); one ordered worker thread applies each report to the desktop tracker
//! and posts the matching protocol event to the hub's `POST /v1/events`, so the reader never
//! blocks on a socket and the hub sees a pane's events in the order they were written.
//!
//! Hub posts are blocking HTTP calls, so they run on a second thread fed through a per-pane
//! [`Outbox`] that keeps only the latest pending event of each pane: the tracker is updated
//! immediately and never waits behind a slow hub.
//!
//! The hub session of a program pane is `pane:<paneId>` under the hidden built-in agent
//! `program`; the program's own `app` label stays on the desktop side. Only state names are
//! ever logged, never labels.

use std::collections::HashMap;
use std::collections::VecDeque;
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender};
use std::sync::{Arc, Condvar, Mutex, OnceLock};
use std::time::Duration;

use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

use super::program_status::{ProgramState, ProgramStatus};
use super::{now_ms, program_session_id, short_pane_id, AgentTracker, ProgramApply, PROGRAM_ADAPTER_ID};
use crate::hub::client::HubClient;
use crate::pty::PtyRegistry;

/// A still-working (or waiting) program re-posts its state this often, so a quiet script's hub
/// session does not go Stale.
const REFRESH_MS: u64 = 5 * 60 * 1000;
/// Worker wake-up cadence for the refresh check while no report arrives.
const TICK: Duration = Duration::from_secs(30);

const SESSION_START: &str = "session-start";
const WORKING: &str = "working";
const WAITING_INPUT: &str = "waiting-input";
const DONE: &str = "done";
const ERROR: &str = "error";
const SESSION_END: &str = "session-end";

/// One scanned report, stamped when the reader found it.
#[derive(Debug, Clone)]
pub struct Report {
    pub pane_id: String,
    pub workspace_id: String,
    pub status: ProgramStatus,
    pub ts_ms: u64,
}

enum Job {
    Status(Report),
    End { pane_id: String },
    /// The program's process is gone without a final report: the hub gets `idle` (stops the refresh).
    Idle { pane_id: String },
}

static SINK: OnceLock<Sender<Job>> = OnceLock::new();

/// Queues one report (starts the worker on first use). Never blocks.
pub fn submit(app: &AppHandle, report: Report) {
    let tx = SINK.get_or_init(|| {
        let (tx, rx) = std::sync::mpsc::channel();
        let app = app.clone();
        std::thread::spawn(move || run(app, rx));
        tx
    });
    let _ = tx.send(Job::Status(report));
}

/// The pane died or a real hook took it over: its hub session ends (a no-op when the pane never
/// reported a program status).
pub fn notify_end(pane_id: &str) {
    if let Some(tx) = SINK.get() {
        let _ = tx.send(Job::End { pane_id: pane_id.to_string() });
    }
}

/// The tracker turned a crashed program's record Idle (a no-op when the pane never reported).
pub fn notify_idle(pane_id: &str) {
    if let Some(tx) = SINK.get() {
        let _ = tx.send(Job::Idle { pane_id: pane_id.to_string() });
    }
}

fn run(app: AppHandle, rx: Receiver<Job>) {
    let hub = Arc::new(Mutex::new(HubSession::default()));
    let outbox = Arc::new(Outbox::default());
    {
        let (hub, outbox) = (hub.clone(), outbox.clone());
        std::thread::spawn(move || post_loop(&hub, &outbox));
    }
    loop {
        match rx.recv_timeout(TICK) {
            Ok(Job::Status(report)) => handle_status(&app, &hub, &outbox, report),
            Ok(Job::End { pane_id }) => {
                let event = lock(&hub).end(&pane_id, now_ms());
                if let Some(event) = event {
                    outbox.push(&pane_id, event);
                }
            }
            Ok(Job::Idle { pane_id }) => {
                // Only for a pane the hub already knows (its workspace id is kept there).
                let event = lock(&hub).idle(&pane_id, now_ms());
                if let Some(event) = event {
                    outbox.push(&pane_id, event);
                }
            }
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => break,
        }
        let due = lock(&hub).refresh_due(now_ms());
        for (pane_id, event) in due {
            outbox.push(&pane_id, event);
        }
    }
}

fn lock(hub: &Mutex<HubSession>) -> std::sync::MutexGuard<'_, HubSession> {
    hub.lock().unwrap_or_else(|e| e.into_inner())
}

fn handle_status(app: &AppHandle, hub: &Mutex<HubSession>, outbox: &Outbox, report: Report) {
    let (Some(tracker), Some(pty)) = (app.try_state::<AgentTracker>(), app.try_state::<PtyRegistry>()) else {
        return;
    };
    let shell_pid = pty.shell_pid(&report.pane_id);
    // The tracker first: nothing below blocks on the network.
    let applied = tracker.apply_program_status(&report.pane_id, &report.workspace_id, shell_pid.is_some(), &report.status, now_ms());
    if applied == ProgramApply::Ignored {
        return;
    }
    let event = lock(hub).status(&report.pane_id, &report.workspace_id, shell_pid, report.status.state, report.ts_ms);
    if let Some(event) = event {
        outbox.push(&report.pane_id, event);
    }
}

/// Posts queued events one at a time; a failed post makes the pane's next report go out again.
fn post_loop(hub: &Mutex<HubSession>, outbox: &Outbox) {
    loop {
        let (pane_id, event) = outbox.pop();
        if !post(&event) {
            lock(hub).forget_last(&pane_id);
        }
    }
}

/// Pending hub events, at most one (the latest) per pane, delivered in the order the panes
/// first queued them. A newer event replaces an older unsent one of the same pane, so a slow
/// hub cannot grow the queue; the replacement is always at least as final (a `session-end`
/// is only ever replaced by the next session's event).
#[derive(Default)]
struct Outbox {
    inner: Mutex<OutboxQueue>,
    ready: Condvar,
}

#[derive(Default)]
struct OutboxQueue {
    order: VecDeque<String>,
    latest: HashMap<String, Value>,
}

impl Outbox {
    fn push(&self, pane_id: &str, event: Value) {
        let mut q = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        if q.latest.insert(pane_id.to_string(), event).is_none() {
            q.order.push_back(pane_id.to_string());
        }
        self.ready.notify_one();
    }

    #[cfg(test)]
    fn try_pop(&self) -> Option<(String, Value)> {
        let mut q = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        Self::take(&mut q)
    }

    fn take(q: &mut OutboxQueue) -> Option<(String, Value)> {
        let pane = q.order.pop_front()?;
        let event = q.latest.remove(&pane)?;
        Some((pane, event))
    }

    fn pop(&self) -> (String, Value) {
        let mut q = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        loop {
            if let Some(item) = Self::take(&mut q) {
                return item;
            }
            q = self.ready.wait(q).unwrap_or_else(|e| e.into_inner());
        }
    }
}

fn post(event: &Value) -> bool {
    let name = event.get("event").and_then(Value::as_str).unwrap_or("?");
    let pane = event.get("paneId").and_then(Value::as_str).unwrap_or("");
    let Some(client) = HubClient::from_env() else {
        return false;
    };
    match client.request_json("POST", "/v1/events", Some(event)) {
        Ok(_) => {
            log::debug!("program status pane={} hub event={name}", short_pane_id(pane));
            true
        }
        Err(e) => {
            log::debug!("program status pane={} hub event={name} not posted: {e}", short_pane_id(pane));
            false
        }
    }
}

// ---------------------------------------------------------------------------------
// Pure core: which envelope (if any) a report produces. Unit-tested without a hub.
// ---------------------------------------------------------------------------------

/// Hub protocol event name for a reported state.
fn event_name(state: ProgramState) -> &'static str {
    match state {
        ProgramState::Working => WORKING,
        ProgramState::Blocked => WAITING_INPUT,
        ProgramState::Done => DONE,
        // `idle` opens/keeps the session without a "finished" notification.
        ProgramState::Idle => SESSION_START,
        ProgramState::Error => ERROR,
    }
}

struct PaneHub {
    workspace_id: String,
    shell_pid: Option<u32>,
    /// The last event posted; `None` after a failed post.
    last: Option<&'static str>,
    last_post_ms: u64,
}

#[derive(Default)]
pub struct HubSession {
    panes: HashMap<String, PaneHub>,
}

impl HubSession {
    /// The envelope for one applied report, or `None` when it repeats the previous event (or
    /// clears a pane the hub never heard of).
    pub fn status(
        &mut self,
        pane_id: &str,
        workspace_id: &str,
        shell_pid: Option<u32>,
        state: Option<ProgramState>,
        ts_ms: u64,
    ) -> Option<Value> {
        let Some(state) = state else {
            return self.end(pane_id, ts_ms);
        };
        let event = event_name(state);
        let pane = self.panes.entry(pane_id.to_string()).or_insert_with(|| PaneHub {
            workspace_id: workspace_id.to_string(),
            shell_pid,
            last: None,
            last_post_ms: ts_ms,
        });
        if pane.last == Some(event) {
            return None;
        }
        pane.workspace_id = workspace_id.to_string();
        pane.shell_pid = shell_pid.or(pane.shell_pid);
        pane.last = Some(event);
        pane.last_post_ms = ts_ms;
        Some(envelope(pane_id, &pane.workspace_id, pane.shell_pid, event, ts_ms))
    }

    /// `session-start` (idle) for a pane the hub has a session for, unless it is already idle.
    pub fn idle(&mut self, pane_id: &str, ts_ms: u64) -> Option<Value> {
        let workspace_id = self.panes.get(pane_id)?.workspace_id.clone();
        self.status(pane_id, &workspace_id, None, Some(ProgramState::Idle), ts_ms)
    }

    /// `session-end` for a pane the hub has a session for; forgets the pane.
    pub fn end(&mut self, pane_id: &str, ts_ms: u64) -> Option<Value> {
        let pane = self.panes.remove(pane_id)?;
        (pane.last != Some(SESSION_END)).then(|| envelope(pane_id, &pane.workspace_id, pane.shell_pid, SESSION_END, ts_ms))
    }

    /// Re-posts `working` / `waiting-input` every [`REFRESH_MS`].
    pub fn refresh_due(&mut self, now_ms: u64) -> Vec<(String, Value)> {
        let mut due = Vec::new();
        for (pane_id, pane) in &mut self.panes {
            let Some(event) = pane.last.filter(|e| matches!(*e, WORKING | WAITING_INPUT)) else {
                continue;
            };
            if now_ms.saturating_sub(pane.last_post_ms) >= REFRESH_MS {
                pane.last_post_ms = now_ms;
                due.push((pane_id.clone(), envelope(pane_id, &pane.workspace_id, pane.shell_pid, event, now_ms)));
            }
        }
        due
    }

    /// A post failed: drop the dedup memory so the same state is sent again.
    pub fn forget_last(&mut self, pane_id: &str) {
        if let Some(pane) = self.panes.get_mut(pane_id) {
            pane.last = None;
        }
    }
}

fn iso(ts_ms: u64) -> String {
    chrono::DateTime::from_timestamp_millis(ts_ms as i64)
        .unwrap_or_default()
        .format("%Y-%m-%dT%H:%M:%S%.3fZ")
        .to_string()
}

/// Hook envelope v1 (schema/hook-envelope.v1.json). The shell's pid is the "parent": the hub
/// ends the session when that process is gone.
fn envelope(pane_id: &str, workspace_id: &str, shell_pid: Option<u32>, event: &str, ts_ms: u64) -> Value {
    let mut envelope = json!({
        "v": 1,
        "agent": PROGRAM_ADAPTER_ID,
        "event": event,
        "tsMs": ts_ms,
        "receivedAt": iso(ts_ms),
        "paneId": pane_id,
        "workspaceId": workspace_id,
        "hookPid": 0,
        "processChain": [],
        "payload": { "sessionId": program_session_id(pane_id) },
    });
    if let (Some(pid), Some(map)) = (shell_pid, envelope.as_object_mut()) {
        map.insert("parentPid".to_string(), json!(pid));
    }
    envelope
}

#[cfg(test)]
mod tests {
    use super::*;

    fn event_of(v: &Value) -> &str {
        v["event"].as_str().unwrap_or_default()
    }

    #[test]
    fn states_map_to_protocol_events() {
        let mut hub = HubSession::default();
        let mut got = Vec::new();
        for (i, state) in [
            ProgramState::Working,
            ProgramState::Blocked,
            ProgramState::Done,
            ProgramState::Idle,
            ProgramState::Error,
        ]
        .into_iter()
        .enumerate()
        {
            let env = hub.status("p1", "w1", Some(10), Some(state), i as u64).expect("posted");
            got.push(event_of(&env).to_string());
        }
        assert_eq!(got, ["working", "waiting-input", "done", "session-start", "error"]);
    }

    #[test]
    fn envelope_carries_pane_session_and_parent_pid() {
        let mut hub = HubSession::default();
        let env = hub.status("pane-1", "ws-1", Some(4242), Some(ProgramState::Working), 1_700_000_000_123).unwrap();
        assert_eq!(env["v"], 1);
        assert_eq!(env["agent"], "program");
        assert_eq!(env["paneId"], "pane-1");
        assert_eq!(env["workspaceId"], "ws-1");
        assert_eq!(env["parentPid"], 4242);
        assert_eq!(env["tsMs"], 1_700_000_000_123u64);
        assert_eq!(env["receivedAt"], "2023-11-14T22:13:20.123Z");
        assert_eq!(env["payload"]["sessionId"], "pane:pane-1");
        assert!(env["processChain"].as_array().is_some_and(Vec::is_empty));
    }

    #[test]
    fn envelope_without_a_shell_pid_has_no_parent_pid() {
        let mut hub = HubSession::default();
        let env = hub.status("p", "w", None, Some(ProgramState::Idle), 1).unwrap();
        assert!(env.get("parentPid").is_none());
    }

    #[test]
    fn consecutive_identical_events_are_dropped() {
        let mut hub = HubSession::default();
        assert!(hub.status("p", "w", None, Some(ProgramState::Working), 1).is_some());
        assert!(hub.status("p", "w", None, Some(ProgramState::Working), 2).is_none());
        assert!(hub.status("p", "w", None, Some(ProgramState::Blocked), 3).is_some());
        assert!(hub.status("p", "w", None, Some(ProgramState::Working), 4).is_some());
        // idle and a repeated idle
        assert!(hub.status("p", "w", None, Some(ProgramState::Idle), 5).is_some());
        assert!(hub.status("p", "w", None, Some(ProgramState::Idle), 6).is_none());
        // panes are independent
        assert!(hub.status("q", "w", None, Some(ProgramState::Idle), 7).is_some());
    }

    #[test]
    fn clear_and_end_send_session_end_once() {
        let mut hub = HubSession::default();
        assert!(hub.status("p", "w", Some(1), None, 1).is_none(), "unknown pane: nothing to end");
        hub.status("p", "w", Some(1), Some(ProgramState::Working), 2);
        let env = hub.status("p", "w", Some(1), None, 3).unwrap();
        assert_eq!(event_of(&env), "session-end");
        assert!(hub.end("p", 4).is_none(), "already ended");

        hub.status("q", "w", Some(1), Some(ProgramState::Working), 5);
        assert_eq!(event_of(&hub.end("q", 6).unwrap()), "session-end");
        assert!(hub.end("q", 7).is_none());
        // a new run after the end starts a fresh session
        assert_eq!(event_of(&hub.status("q", "w", Some(1), Some(ProgramState::Working), 8).unwrap()), "working");
    }

    #[test]
    fn working_and_waiting_are_refreshed_every_five_minutes() {
        let mut hub = HubSession::default();
        hub.status("w", "ws", Some(1), Some(ProgramState::Working), 1_000);
        hub.status("b", "ws", Some(1), Some(ProgramState::Blocked), 1_000);
        hub.status("d", "ws", Some(1), Some(ProgramState::Done), 1_000);
        hub.status("i", "ws", Some(1), Some(ProgramState::Idle), 1_000);

        assert!(hub.refresh_due(1_000 + REFRESH_MS - 1).is_empty());
        let mut due = hub.refresh_due(1_000 + REFRESH_MS);
        due.sort_by(|a, b| a.0.cmp(&b.0));
        assert_eq!(due.iter().map(|(p, e)| (p.as_str(), event_of(e))).collect::<Vec<_>>(), [("b", "waiting-input"), ("w", "working")]);
        assert_eq!(due[0].1["tsMs"], 1_000 + REFRESH_MS);
        assert!(hub.refresh_due(1_000 + REFRESH_MS + 1).is_empty(), "the clock restarts after a refresh");
        assert_eq!(hub.refresh_due(1_000 + 2 * REFRESH_MS).len(), 2);
    }

    #[test]
    fn a_failed_post_lets_the_same_state_go_out_again() {
        let mut hub = HubSession::default();
        assert!(hub.status("p", "w", None, Some(ProgramState::Working), 1).is_some());
        hub.forget_last("p");
        assert!(hub.status("p", "w", None, Some(ProgramState::Working), 2).is_some());
    }

    #[test]
    fn a_crashed_program_goes_idle_at_the_hub_and_stops_refreshing() {
        let mut hub = HubSession::default();
        assert!(hub.idle("p", 1).is_none(), "unknown pane");
        hub.status("p", "w", Some(7), Some(ProgramState::Working), 1_000);
        let env = hub.idle("p", 2_000).unwrap();
        assert_eq!((event_of(&env), env["parentPid"].as_u64(), env["workspaceId"].as_str()), ("session-start", Some(7), Some("w")));
        assert!(hub.idle("p", 3_000).is_none());
        assert!(hub.refresh_due(2_000 + REFRESH_MS).is_empty());
    }

    #[test]
    fn the_outbox_keeps_only_the_latest_event_per_pane_in_first_queued_order() {
        let outbox = Outbox::default();
        outbox.push("a", json!({"event": "working"}));
        outbox.push("b", json!({"event": "working"}));
        outbox.push("a", json!({"event": "done"}));
        outbox.push("a", json!({"event": "session-end"}));
        let (p1, e1) = outbox.try_pop().unwrap();
        let (p2, e2) = outbox.try_pop().unwrap();
        assert_eq!((p1.as_str(), event_of(&e1)), ("a", "session-end"), "latest wins, the end is not lost");
        assert_eq!((p2.as_str(), event_of(&e2)), ("b", "working"));
        assert!(outbox.try_pop().is_none());
        // a drained pane queues again
        outbox.push("a", json!({"event": "working"}));
        assert_eq!(outbox.try_pop().unwrap().0, "a");
    }
}
