//! The CLI endpoint's logic, independent of Tauri: [`CliService`] answers one
//! [`CliRequest`] given a [`Host`] (panes, tracker records, the webview round trips). Tests
//! drive it with a fake host; `host.rs` is the real one.

use std::collections::HashSet;
use std::future::Future;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use agenthub_proto::cli::{
    code, decode_request, encode_response, CliCommand, CliRequest, CliResponse, HelperInfo, CLI_PROTOCOL_VERSION,
    MAX_READ_LINES, MAX_REQUEST_BYTES,
};
use tokio::io::{AsyncBufReadExt, AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt, BufReader};

use crate::agents::AgentState;
use crate::pty::PaneSummary;

use super::registry::{authorize, Helper, HelperRegistry, Target};
use super::wait::{decide, observe, AgentView, Decision, NO_STATE_AFTER_MS};

/// `run --task` waits this long for the helper to report a state before typing the task anyway.
const TASK_READY_WAIT: Duration = Duration::from_secs(20);
/// A client has this long to send its request line.
const READ_TIMEOUT: Duration = Duration::from_secs(10);
/// `wait` re-checks the helper this often.
const POLL: Duration = Duration::from_millis(250);
/// The longest a `wait` may hold a connection, whatever the client asked for.
pub const MAX_WAIT_SECS: u32 = 3600;

fn clamp_wait(timeout_secs: u32) -> u32 {
    timeout_secs.min(MAX_WAIT_SECS)
}

/// What the service needs from the app. The Tauri implementation is `host::TauriHost`.
pub trait Host: Send + Sync + 'static {
    /// `agents.helperCli`; off answers every request with an error.
    fn helper_cli_enabled(&self) -> bool;
    fn now_ms(&self) -> u64;
    /// Every live pane.
    fn panes(&self) -> Vec<PaneSummary>;
    /// The tracker's records.
    fn agents(&self) -> Vec<AgentView>;
    /// `pid` and its ancestors, nearest first.
    fn ancestors(&self, pid: u32) -> Vec<u32>;
    /// Ids of the agents `run` may start (defined, with a launch command).
    fn launchable_agents(&self) -> Vec<String>;
    /// Starts a helper tab for `caller_pane`; returns the new pane's id.
    fn run(&self, caller_pane: &str, agent: &str, name: &str) -> impl Future<Output = Result<String, String>> + Send;
    /// Types `text` into a pane like the composer does.
    fn send(&self, pane_id: &str, text: &str) -> impl Future<Output = Result<(), String>> + Send;
    /// The last `lines` lines of a pane's terminal.
    fn read(&self, pane_id: &str, lines: u32) -> impl Future<Output = Result<String, String>> + Send;
}

pub struct CliService<H: Host> {
    host: H,
    registry: Mutex<HelperRegistry>,
    poll: Duration,
    /// [`TASK_READY_WAIT`]; shorter in tests.
    task_ready_wait: Duration,
}

fn fail(code: i32, message: impl Into<String>) -> CliResponse {
    CliResponse::fail(code, message)
}

fn state_name(state: AgentState) -> &'static str {
    match state {
        AgentState::Working => "working",
        AgentState::Idle => "idle",
        AgentState::Done => "done",
        AgentState::Blocked => "blocked",
    }
}

impl<H: Host> CliService<H> {
    pub fn new(host: H) -> Self {
        Self { host, registry: Mutex::new(HelperRegistry::default()), poll: POLL, task_ready_wait: TASK_READY_WAIT }
    }

    fn reg(&self) -> std::sync::MutexGuard<'_, HelperRegistry> {
        self.registry.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// The pane the connecting process runs in: its ancestor chain's nearest pane shell. The
    /// pane id from the client's environment is only a fallback, and only for a live pane.
    fn resolve_caller(&self, peer_pid: Option<u32>, env_pane: Option<&str>) -> Option<PaneSummary> {
        let panes = self.host.panes();
        if let Some(pid) = peer_pid {
            let chain = self.host.ancestors(pid);
            if let Some(pane) = crate::ipc_server::pane_for_chain(&panes, &chain) {
                return Some(pane.clone());
            }
        }
        env_pane.and_then(|id| panes.iter().find(|p| p.pane_id == id)).cloned()
    }

    fn pane_alive(&self, pane_id: &str) -> bool {
        self.host.panes().iter().any(|p| p.pane_id == pane_id)
    }

    fn record(&self, pane_id: &str) -> Option<AgentView> {
        self.host.agents().into_iter().find(|a| a.pane_id == pane_id)
    }

    /// Text goes only to a pane where the tracker sees an agent (a hook or a heuristic
    /// record; a program status report does not count, it outlives its script). A tab whose
    /// agent has exited holds a bare shell, which would run the text as a command on Enter
    /// (seen in manual test HC-1: Codex updated itself and quit).
    fn agent_running(&self, pane_id: &str) -> bool {
        self.record(pane_id).is_some_and(|r| r.agent)
    }

    /// One observer tick (every 500 ms): notice dead panes and helpers that worked.
    pub fn observe_tick(&self) {
        let live: HashSet<String> = self.host.panes().into_iter().map(|p| p.pane_id).collect();
        let agents = self.host.agents();
        let now = self.host.now_ms();
        let mut reg = self.reg();
        reg.reconcile(&live);
        observe(&mut reg, &agents, now);
    }

    /// Answers one request from the process `peer_pid` (as the OS reports it).
    pub async fn handle(&self, req: CliRequest, peer_pid: Option<u32>) -> CliResponse {
        if req.v != CLI_PROTOCOL_VERSION {
            return fail(code::ERROR, format!("unsupported protocol version {}", req.v));
        }
        if !self.host.helper_cli_enabled() {
            return fail(code::ERROR, "helper CLI is turned off in Settings");
        }
        let Some(caller) = self.resolve_caller(peer_pid, req.pane_id.as_deref()) else {
            return fail(code::ERROR, format!("not called from a {} terminal pane", crate::brand::NAME));
        };
        match req.cmd {
            CliCommand::Run { agent, name, task } => self.run(&caller, &agent, name.as_deref(), task).await,
            CliCommand::Send { target, text, force } => self.send(&caller, &target, &text, force).await,
            CliCommand::Wait { target, timeout_secs } => self.wait(&caller, &target, timeout_secs).await,
            CliCommand::Read { target, lines } => self.read(&caller, &target, lines).await,
            CliCommand::Ls => self.ls(&caller),
        }
    }

    async fn run(&self, caller: &PaneSummary, agent: &str, name: Option<&str>, task: Option<String>) -> CliResponse {
        let launchable = self.host.launchable_agents();
        if !launchable.iter().any(|id| id == agent) {
            return fail(
                code::ERROR,
                format!("unknown agent '{agent}'; only agents defined in {} can be started: {}", crate::brand::NAME, launchable.join(", ")),
            );
        }
        let reserved = self.reg().reserve_name(&caller.pane_id, name, agent);
        let name = match reserved {
            Ok(name) => name,
            Err(message) => return fail(code::ERROR, message),
        };
        let pane_id = match self.host.run(&caller.pane_id, agent, &name).await {
            Ok(pane_id) => pane_id,
            Err(message) => {
                self.reg().release(&caller.pane_id, &name);
                return fail(code::ERROR, message);
            }
        };
        let started_ms = self.host.now_ms();
        self.reg().add(Helper {
            pane_id: pane_id.clone(),
            parent_pane_id: Some(caller.pane_id.clone()),
            name: name.clone(),
            workspace_id: caller.workspace_id.clone(),
            agent_id: agent.to_string(),
            started_ms,
            last_send_ms: 0,
            worked_since_send: false,
            gone: false,
        });
        if let Some(task) = task.filter(|t| !t.trim().is_empty()) {
            if let Err(message) = self.deliver_task(&pane_id, &task).await {
                return fail(code::ERROR, format!("started helper '{name}' but could not give it the task ({message}); use send"));
            }
            return CliResponse::ok(format!("started helper '{name}' ({agent}) and gave it the task"));
        }
        CliResponse::ok(format!("started helper '{name}' ({agent})"))
    }

    /// Types a `run --task` into a fresh helper: after it reported a trusted state (it is
    /// ready for input) or [`TASK_READY_WAIT`], whichever comes first.
    async fn deliver_task(&self, pane_id: &str, task: &str) -> Result<(), String> {
        let started = Instant::now();
        while started.elapsed() < self.task_ready_wait && self.pane_alive(pane_id) {
            if self.record(pane_id).is_some_and(|r| r.trusted) {
                break;
            }
            tokio::time::sleep(self.poll).await;
        }
        if !self.agent_running(pane_id) {
            return Err("no agent is running in its tab (it exited or has not started); nothing was typed".into());
        }
        let previous = self.reg().begin_send(pane_id, self.host.now_ms());
        let result = self.host.send(pane_id, task).await;
        if result.is_err() {
            if let Some(previous) = previous {
                self.reg().restore_send(pane_id, previous);
            }
        }
        result
    }

    async fn send(&self, caller: &PaneSummary, target: &str, text: &str, force: bool) -> CliResponse {
        if text.trim().is_empty() {
            return fail(code::USAGE, "nothing to send: the text is empty");
        }
        let resolved = authorize(&self.reg(), &caller.pane_id, target, true);
        let (pane_id, label, text) = match resolved {
            Err(denied) => return fail(denied.code, denied.message),
            Ok(Target::Helper(helper)) => {
                if helper.gone {
                    return fail(code::EXITED, format!("helper '{}' has exited", helper.name));
                }
                (helper.pane_id.clone(), format!("helper '{}'", helper.name), text.to_string())
            }
            Ok(Target::Parent { pane_id, from }) => (pane_id, "parent".to_string(), format!("[helper {from}] {text}")),
        };
        if !self.pane_alive(&pane_id) {
            return fail(code::EXITED, format!("{label} has exited"));
        }
        if !self.agent_running(&pane_id) {
            return fail(code::EXITED, format!("no agent is running in the tab of {label} any more; nothing was typed"));
        }
        if !force && self.record(&pane_id).is_some_and(|r| r.state == AgentState::Blocked) {
            return fail(
                code::BLOCKED,
                format!("{label} is waiting for the user (a permission or a question); nothing was typed. Use --force to type anyway"),
            );
        }
        let previous = self.reg().begin_send(&pane_id, self.host.now_ms());
        match self.host.send(&pane_id, &text).await {
            Ok(()) => CliResponse::ok(format!("sent to {label}")),
            Err(message) => {
                if let Some(previous) = previous {
                    self.reg().restore_send(&pane_id, previous);
                }
                fail(code::ERROR, message)
            }
        }
    }

    async fn wait(&self, caller: &PaneSummary, target: &str, timeout_secs: u32) -> CliResponse {
        let resolved = authorize(&self.reg(), &caller.pane_id, target, false);
        let name = match resolved {
            Ok(Target::Helper(helper)) => helper.name,
            Ok(Target::Parent { .. }) => return fail(code::ERROR, "'parent' can only be used with send"),
            Err(denied) => return fail(denied.code, denied.message),
        };
        let timeout_secs = clamp_wait(timeout_secs);
        let deadline = Instant::now() + Duration::from_secs(u64::from(timeout_secs));
        loop {
            let helper = self.reg().find_own(&caller.pane_id, &name).cloned();
            let Some(helper) = helper else {
                return fail(code::EXITED, format!("helper '{name}' has exited"));
            };
            let record = self.record(&helper.pane_id);
            let alive = self.pane_alive(&helper.pane_id);
            match decide(&helper, record.as_ref(), alive, self.host.now_ms()) {
                Decision::Done(message) => return CliResponse::ok(message),
                Decision::Blocked => {
                    return fail(code::BLOCKED, format!("helper '{name}' is waiting for the user (a permission or a question)"))
                }
                Decision::Exited => {
                    // Reported once: the entry (and its name) goes away.
                    self.reg().drop_gone(&caller.pane_id);
                    return fail(code::EXITED, format!("helper '{name}' has exited"));
                }
                Decision::NoState => {
                    return fail(
                        code::NO_STATE,
                        format!("helper '{name}' does not report its state, so there is no way to tell when it is done; use read"),
                    )
                }
                Decision::Pending if Instant::now() >= deadline => {
                    return fail(code::TIMEOUT, format!("timed out after {timeout_secs}s; helper '{name}' is still running"))
                }
                Decision::Pending => tokio::time::sleep(self.poll).await,
            }
        }
    }

    async fn read(&self, caller: &PaneSummary, target: &str, lines: u32) -> CliResponse {
        let resolved = authorize(&self.reg(), &caller.pane_id, target, false);
        let helper = match resolved {
            Ok(Target::Helper(helper)) => helper,
            Ok(Target::Parent { .. }) => return fail(code::ERROR, "'parent' can only be used with send"),
            Err(denied) => return fail(denied.code, denied.message),
        };
        if helper.gone || !self.pane_alive(&helper.pane_id) {
            return fail(code::EXITED, format!("helper '{}' has exited", helper.name));
        }
        match self.host.read(&helper.pane_id, lines.clamp(1, MAX_READ_LINES)).await {
            Ok(text) => CliResponse::ok_data(serde_json::Value::String(text)),
            Err(message) => fail(code::ERROR, message),
        }
    }

    fn ls(&self, caller: &PaneSummary) -> CliResponse {
        let helpers: Vec<Helper> = self.reg().own(&caller.pane_id).into_iter().cloned().collect();
        let agents = self.host.agents();
        let now = self.host.now_ms();
        let rows: Vec<HelperInfo> = helpers
            .into_iter()
            .map(|h| {
                let record = agents.iter().find(|a| a.pane_id == h.pane_id).filter(|a| a.trusted);
                let state = if h.gone {
                    "exited"
                } else if let Some(record) = record {
                    state_name(record.state)
                } else if now.saturating_sub(h.started_ms) < NO_STATE_AFTER_MS {
                    "starting"
                } else {
                    "unknown"
                };
                HelperInfo { name: h.name, agent: h.agent_id, state: state.to_string() }
            })
            .collect();
        // Exited helpers are listed once, then forgotten.
        self.reg().drop_gone(&caller.pane_id);
        CliResponse::ok_data(serde_json::to_value(rows).unwrap_or_default())
    }
}

/// Resolves when the peer closed the connection (EOF or error); anything it still sends is ignored.
async fn disconnected<S: AsyncRead + Unpin>(conn: &mut S) {
    let mut buf = [0u8; 256];
    while matches!(conn.read(&mut buf).await, Ok(n) if n > 0) {}
}

/// Reads one request line (capped), answers it, writes the reply line. Never panics; every
/// failure becomes an error reply when the stream still allows one.
pub async fn serve_connection<H: Host, S: AsyncRead + AsyncWrite + Unpin>(service: &CliService<H>, mut conn: S, peer_pid: Option<u32>) {
    let mut line = Vec::new();
    let read = {
        let mut reader = BufReader::new((&mut conn).take(MAX_REQUEST_BYTES as u64 + 1));
        tokio::time::timeout(READ_TIMEOUT, reader.read_until(b'\n', &mut line)).await
    };
    let response = match read {
        Err(_) => fail(code::ERROR, "no request received"),
        Ok(Err(err)) => {
            log::debug!("CLI read error: {err}");
            return;
        }
        Ok(Ok(0)) => return,
        Ok(Ok(_)) if line.len() > MAX_REQUEST_BYTES => {
            fail(code::USAGE, format!("request too large (limit {} KiB)", MAX_REQUEST_BYTES / 1024))
        }
        Ok(Ok(_)) => match decode_request(&line) {
            Ok(req) => {
                // A client that went away (killed, Ctrl-C) must not keep a long `wait` polling.
                tokio::select! {
                    biased;
                    response = service.handle(req, peer_pid) => response,
                    () = disconnected(&mut conn) => return,
                }
            }
            // Never echo the serde error: it can quote the request text.
            Err(_) => fail(code::USAGE, "malformed request"),
        },
    };
    let _ = conn.write_all(&encode_response(&response)).await;
    let _ = conn.flush().await;
}

#[cfg(test)]
pub(crate) mod fake {
    use super::*;
    use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
    use std::sync::Arc;

    type Chains = Arc<Mutex<Vec<(u32, Vec<u32>)>>>;

    /// A scriptable host. Cloning shares state.
    #[derive(Clone, Default)]
    pub struct FakeHost {
        pub enabled: Arc<AtomicBool>,
        pub now: Arc<AtomicU64>,
        pub panes: Arc<Mutex<Vec<PaneSummary>>>,
        pub agents: Arc<Mutex<Vec<AgentView>>>,
        /// pid -> ancestors (nearest first), for `ancestors`.
        pub chains: Chains,
        pub sent: Arc<Mutex<Vec<(String, String)>>>,
        pub started: Arc<Mutex<Vec<(String, String, String)>>>,
        pub run_error: Arc<Mutex<Option<String>>>,
        pub screen: Arc<Mutex<String>>,
    }

    impl FakeHost {
        pub fn new() -> Self {
            let host = Self::default();
            host.enabled.store(true, Ordering::SeqCst);
            host.now.store(100_000, Ordering::SeqCst);
            host
        }

        pub fn pane(&self, pane_id: &str, shell_pid: u32) {
            self.panes.lock().unwrap().push(PaneSummary { pane_id: pane_id.into(), workspace_id: "ws".into(), shell_pid });
        }

        pub fn set_agent(&self, pane_id: &str, state: AgentState, since_ms: u64, trusted: bool) {
            let mut agents = self.agents.lock().unwrap();
            agents.retain(|a| a.pane_id != pane_id);
            agents.push(AgentView { pane_id: pane_id.into(), state, since_ms, trusted, agent: true });
        }
    }

    impl Host for FakeHost {
        fn helper_cli_enabled(&self) -> bool {
            self.enabled.load(Ordering::SeqCst)
        }
        fn now_ms(&self) -> u64 {
            self.now.load(Ordering::SeqCst)
        }
        fn panes(&self) -> Vec<PaneSummary> {
            self.panes.lock().unwrap().clone()
        }
        fn agents(&self) -> Vec<AgentView> {
            self.agents.lock().unwrap().clone()
        }
        fn ancestors(&self, pid: u32) -> Vec<u32> {
            self.chains.lock().unwrap().iter().find(|(p, _)| *p == pid).map(|(_, c)| c.clone()).unwrap_or_default()
        }
        fn launchable_agents(&self) -> Vec<String> {
            vec!["claude-code".into(), "codex".into()]
        }
        async fn run(&self, caller_pane: &str, agent: &str, name: &str) -> Result<String, String> {
            if let Some(err) = self.run_error.lock().unwrap().clone() {
                return Err(err);
            }
            let pane_id = format!("pane-{name}");
            let count = {
                let mut started = self.started.lock().unwrap();
                started.push((caller_pane.into(), agent.into(), name.into()));
                started.len() as u32
            };
            self.pane(&pane_id, 5000 + count);
            Ok(pane_id)
        }
        async fn send(&self, pane_id: &str, text: &str) -> Result<(), String> {
            self.sent.lock().unwrap().push((pane_id.into(), text.into()));
            Ok(())
        }
        async fn read(&self, _pane_id: &str, lines: u32) -> Result<String, String> {
            Ok(format!("{lines}:{}", self.screen.lock().unwrap()))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::fake::FakeHost;
    use super::*;
    use std::sync::atomic::Ordering;

    const BOSS_PID: u32 = 1000;
    const CALLER_PID: u32 = 4242;

    /// A host with the pane "boss" (shell 1000) and a CLI client (pid 4242) below it.
    fn service() -> (CliService<FakeHost>, FakeHost) {
        let host = FakeHost::new();
        host.pane("boss", BOSS_PID);
        host.chains.lock().unwrap().push((CALLER_PID, vec![CALLER_PID, 3000, BOSS_PID, 1]));
        (CliService::new(host.clone()), host)
    }

    fn req(cmd: CliCommand) -> CliRequest {
        CliRequest::new(None, cmd)
    }

    async fn run_helper(svc: &CliService<FakeHost>, agent: &str) -> CliResponse {
        svc.handle(req(CliCommand::Run { agent: agent.into(), name: None, task: None }), Some(CALLER_PID)).await
    }

    #[tokio::test]
    async fn requests_from_unknown_processes_and_old_protocols_are_rejected() {
        let (svc, host) = service();
        // A process outside every pane, and no pane id in the request.
        let resp = svc.handle(req(CliCommand::Ls), Some(9999)).await;
        assert_eq!((resp.ok, resp.code), (false, 1));
        assert!(resp.message.unwrap().contains("not called from"));
        // The env pane id is only a fallback for a LIVE pane.
        let ghost = CliRequest::new(Some("ghost".into()), CliCommand::Ls);
        assert!(!svc.handle(ghost, Some(9999)).await.ok);
        let live = CliRequest::new(Some("boss".into()), CliCommand::Ls);
        assert!(svc.handle(live, Some(9999)).await.ok);
        // The chain wins over a claimed pane id: this ls lists boss's helpers, not "other"'s.
        host.pane("other", 2000);
        run_helper(&svc, "codex").await;
        let lie = CliRequest::new(Some("other".into()), CliCommand::Ls);
        let rows: Vec<HelperInfo> = serde_json::from_value(svc.handle(lie, Some(CALLER_PID)).await.data.unwrap()).unwrap();
        assert_eq!(rows.len(), 1);
        let mut old = req(CliCommand::Ls);
        old.v = 99;
        assert!(svc.handle(old, Some(CALLER_PID)).await.message.unwrap().contains("protocol"));
    }

    #[tokio::test]
    async fn the_setting_turns_every_request_off() {
        let (svc, host) = service();
        host.enabled.store(false, Ordering::SeqCst);
        let resp = svc.handle(req(CliCommand::Ls), Some(CALLER_PID)).await;
        assert_eq!((resp.ok, resp.code), (false, 1));
        assert!(resp.message.unwrap().contains("turned off"));
    }

    #[tokio::test]
    async fn run_validates_the_agent_names_the_helper_and_registers_it() {
        let (svc, host) = service();
        let resp = run_helper(&svc, "rm -rf").await;
        assert_eq!(resp.code, 1);
        let message = resp.message.unwrap();
        assert!(message.contains("unknown agent") && message.contains("codex"), "{message}");
        assert!(host.started.lock().unwrap().is_empty());

        assert!(run_helper(&svc, "codex").await.message.unwrap().contains("'codex'"));
        assert!(run_helper(&svc, "codex").await.message.unwrap().contains("'codex-2'"));
        assert_eq!(host.started.lock().unwrap()[1], ("boss".to_string(), "codex".to_string(), "codex-2".to_string()));
        let named = |name: &str| {
            svc.handle(req(CliCommand::Run { agent: "codex".into(), name: Some(name.into()), task: None }), Some(CALLER_PID))
        };
        assert!(named("rev").await.ok);
        assert!(!named("rev").await.ok);

        // A webview failure releases the name.
        *host.run_error.lock().unwrap() = Some("window not ready".into());
        assert_eq!(named("late").await.message.as_deref(), Some("window not ready"));
        *host.run_error.lock().unwrap() = None;
        assert!(named("late").await.ok);
    }

    #[tokio::test]
    async fn run_with_a_task_types_it_once_the_helper_reports_state() {
        let (svc, host) = service();
        // The helper pane is created by `run`; give it a trusted record right away.
        host.set_agent("pane-codex", AgentState::Idle, 100, true);
        let resp = svc
            .handle(req(CliCommand::Run { agent: "codex".into(), name: None, task: Some("review my diff".into()) }), Some(CALLER_PID))
            .await;
        assert!(resp.ok, "{resp:?}");
        assert_eq!(host.sent.lock().unwrap().as_slice(), [("pane-codex".to_string(), "review my diff".to_string())]);
        // The task counted as a send: startup idle alone no longer means done.
        let waited = svc.handle(req(CliCommand::Wait { target: "codex".into(), timeout_secs: 0 }), Some(CALLER_PID)).await;
        assert_eq!(waited.code, code::TIMEOUT);
    }

    #[tokio::test]
    async fn run_with_a_task_types_nothing_when_no_agent_runs_in_the_tab() {
        let (mut svc, host) = service();
        svc.task_ready_wait = Duration::from_millis(50);
        let resp = svc
            .handle(req(CliCommand::Run { agent: "codex".into(), name: None, task: Some("review my diff".into()) }), Some(CALLER_PID))
            .await;
        assert!(!resp.ok);
        assert!(resp.message.as_deref().unwrap_or_default().contains("nothing was typed"), "{resp:?}");
        assert!(host.sent.lock().unwrap().is_empty());
    }

    #[tokio::test]
    async fn send_reaches_own_helpers_and_the_parent_and_nobody_else() {
        let (svc, host) = service();
        run_helper(&svc, "codex").await;
        // Another agent's pane and helper.
        host.pane("rival", 2000);
        host.chains.lock().unwrap().push((7777, vec![7777, 2000]));
        svc.handle(req(CliCommand::Run { agent: "codex".into(), name: Some("theirs".into()), task: None }), Some(7777)).await;

        // No agent seen in the tab yet (or any more): a bare shell would run the text.
        let bare = svc.handle(req(CliCommand::Send { target: "codex".into(), text: "hello".into(), force: true }), Some(CALLER_PID)).await;
        assert_eq!(bare.code, code::EXITED);
        // A leftover program status (a script reported done, then ended) is no agent either.
        host.agents.lock().unwrap().push(AgentView {
            pane_id: "pane-codex".into(),
            state: AgentState::Done,
            since_ms: 1,
            trusted: true,
            agent: false,
        });
        let leftover = svc.handle(req(CliCommand::Send { target: "codex".into(), text: "hello".into(), force: true }), Some(CALLER_PID)).await;
        assert_eq!(leftover.code, code::EXITED);
        assert!(host.sent.lock().unwrap().is_empty(), "nothing typed into a bare shell");
        host.agents.lock().unwrap().clear();
        // A heuristic record (agent without hooks) is enough.
        host.set_agent("pane-codex", AgentState::Idle, 1, false);
        host.set_agent("boss", AgentState::Working, 1, true);

        let sent = svc.handle(req(CliCommand::Send { target: "codex".into(), text: "hello".into(), force: false }), Some(CALLER_PID)).await;
        assert!(sent.ok);
        assert_eq!(host.sent.lock().unwrap().last().unwrap(), &("pane-codex".to_string(), "hello".to_string()));

        // Boss cannot touch the rival's helper, by name or any other way.
        let denied = svc.handle(req(CliCommand::Send { target: "theirs".into(), text: "x".into(), force: true }), Some(CALLER_PID)).await;
        assert_eq!((denied.ok, denied.code), (false, 1));
        assert_eq!(host.sent.lock().unwrap().len(), 1, "nothing typed");
        let read = svc.handle(req(CliCommand::Read { target: "theirs".into(), lines: 5 }), Some(CALLER_PID)).await;
        assert!(!read.ok);

        // The helper writes to its parent with a prefix; a top-level pane has no parent.
        host.chains.lock().unwrap().push((8888, vec![8888, 5001]));
        let up = svc.handle(req(CliCommand::Send { target: "parent".into(), text: "all done".into(), force: false }), Some(8888)).await;
        assert!(up.ok, "{up:?}");
        assert_eq!(host.sent.lock().unwrap().last().unwrap(), &("boss".to_string(), "[helper codex] all done".to_string()));
        let none = svc.handle(req(CliCommand::Send { target: "parent".into(), text: "x".into(), force: false }), Some(CALLER_PID)).await;
        assert!(!none.ok);
        let empty = svc.handle(req(CliCommand::Send { target: "codex".into(), text: "  ".into(), force: false }), Some(CALLER_PID)).await;
        assert_eq!(empty.code, code::USAGE);
    }

    #[tokio::test]
    async fn send_to_a_blocked_target_types_nothing_unless_forced() {
        let (svc, host) = service();
        run_helper(&svc, "codex").await;
        host.set_agent("pane-codex", AgentState::Blocked, 5, true);
        let refused = svc.handle(req(CliCommand::Send { target: "codex".into(), text: "go".into(), force: false }), Some(CALLER_PID)).await;
        assert_eq!(refused.code, code::BLOCKED);
        assert!(host.sent.lock().unwrap().is_empty());
        let forced = svc.handle(req(CliCommand::Send { target: "codex".into(), text: "go".into(), force: true }), Some(CALLER_PID)).await;
        assert!(forced.ok);
        // The parent being blocked is refused the same way.
        host.chains.lock().unwrap().push((8888, vec![8888, 5001]));
        host.set_agent("boss", AgentState::Blocked, 5, false);
        let up = svc.handle(req(CliCommand::Send { target: "parent".into(), text: "hi".into(), force: false }), Some(8888)).await;
        assert_eq!(up.code, code::BLOCKED);
    }

    #[tokio::test]
    async fn wait_answers_done_blocked_exited_no_state_and_timeout() {
        let (svc, host) = service();
        run_helper(&svc, "codex").await;
        let wait = |secs| svc.handle(req(CliCommand::Wait { target: "codex".into(), timeout_secs: secs }), Some(CALLER_PID));

        // Nothing sent and idle: done at once, with the explanation.
        host.set_agent("pane-codex", AgentState::Idle, 1, true);
        assert_eq!(wait(0).await.message.as_deref(), Some("idle (nothing sent yet)"));

        // Sent, still idle from startup: times out; helper keeps running.
        svc.handle(req(CliCommand::Send { target: "codex".into(), text: "work".into(), force: false }), Some(CALLER_PID)).await;
        assert_eq!(wait(0).await.code, code::TIMEOUT);

        // The observer sees it work, then it goes idle: done.
        host.set_agent("pane-codex", AgentState::Working, 100_001, true);
        svc.observe_tick();
        host.set_agent("pane-codex", AgentState::Idle, 100_002, true);
        assert_eq!(wait(0).await.message.as_deref(), Some("done"));

        // Blocked.
        host.set_agent("pane-codex", AgentState::Blocked, 100_003, true);
        assert_eq!(wait(0).await.code, code::BLOCKED);

        // A hook Done newer than the send.
        host.set_agent("pane-codex", AgentState::Done, host.now.load(Ordering::SeqCst) + 5, true);
        assert!(wait(0).await.ok);

        // Heuristic-only helper: no state after the grace period (code 4).
        run_helper(&svc, "claude-code").await;
        let wait_cc = |secs| svc.handle(req(CliCommand::Wait { target: "claude-code".into(), timeout_secs: secs }), Some(CALLER_PID));
        host.set_agent("pane-claude-code", AgentState::Done, 100_100, false);
        assert_eq!(wait_cc(0).await.code, code::TIMEOUT, "still within the startup grace");
        host.now.fetch_add(NO_STATE_AFTER_MS, Ordering::SeqCst);
        assert_eq!(wait_cc(0).await.code, code::NO_STATE);

        // The pane dies: exited.
        host.panes.lock().unwrap().retain(|p| p.pane_id != "pane-codex");
        assert_eq!(wait(0).await.code, code::EXITED);
        svc.observe_tick();
        assert_eq!(wait(0).await.code, code::EXITED, "still exited once the registry noticed");
    }

    #[tokio::test]
    async fn read_returns_the_clamped_tail_and_ls_lists_only_own_helpers() {
        let (svc, host) = service();
        run_helper(&svc, "codex").await;
        *host.screen.lock().unwrap() = "hello".into();
        let read = svc.handle(req(CliCommand::Read { target: "codex".into(), lines: 50_000 }), Some(CALLER_PID)).await;
        assert_eq!(read.data, Some(serde_json::json!("1000:hello")));
        let read0 = svc.handle(req(CliCommand::Read { target: "codex".into(), lines: 0 }), Some(CALLER_PID)).await;
        assert_eq!(read0.data, Some(serde_json::json!("1:hello")));

        host.pane("rival", 2000);
        host.chains.lock().unwrap().push((7777, vec![7777, 2000]));
        svc.handle(req(CliCommand::Run { agent: "codex".into(), name: Some("theirs".into()), task: None }), Some(7777)).await;
        host.set_agent("pane-codex", AgentState::Working, 5, true);
        let rows: Vec<HelperInfo> = serde_json::from_value(svc.handle(req(CliCommand::Ls), Some(CALLER_PID)).await.data.unwrap()).unwrap();
        assert_eq!(rows, vec![HelperInfo { name: "codex".into(), agent: "codex".into(), state: "working".into() }]);
    }

    #[tokio::test]
    async fn serve_connection_round_trips_one_line_and_rejects_bad_input() {
        use tokio::io::duplex;
        let (svc, _host) = service();
        let exchange = |bytes: Vec<u8>| {
            let svc = &svc;
            async move {
                let (mut client, server) = duplex(MAX_REQUEST_BYTES * 2);
                client.write_all(&bytes).await.unwrap();
                serve_connection(svc, server, Some(CALLER_PID)).await;
                let mut reply = String::new();
                client.read_to_string(&mut reply).await.unwrap();
                reply
            }
        };
        let ok = exchange(agenthub_proto::cli::encode_request(&req(CliCommand::Ls))).await;
        assert!(ok.ends_with('\n') && agenthub_proto::cli::decode_response(ok.as_bytes()).unwrap().ok);
        let bad = agenthub_proto::cli::decode_response(exchange(b"{secret}\n".to_vec()).await.as_bytes()).unwrap();
        assert_eq!(bad.code, code::USAGE);
        assert!(!bad.message.unwrap().contains("secret"));
        let huge = exchange(vec![b'x'; MAX_REQUEST_BYTES + 10]).await;
        assert_eq!(agenthub_proto::cli::decode_response(huge.as_bytes()).unwrap().code, code::USAGE);
    }

    #[test]
    fn the_wait_timeout_is_clamped_to_an_hour() {
        assert_eq!(clamp_wait(5), 5);
        assert_eq!(clamp_wait(3600), 3600);
        assert_eq!(clamp_wait(u32::MAX), MAX_WAIT_SECS);
    }

    #[tokio::test]
    async fn a_waiting_request_stops_when_the_client_disconnects() {
        use tokio::io::duplex;
        let (svc, host) = service();
        run_helper(&svc, "codex").await;
        host.set_agent("pane-codex", AgentState::Working, 1, true);
        let (mut client, server) = duplex(MAX_REQUEST_BYTES * 2);
        let wait = CliCommand::Wait { target: "codex".into(), timeout_secs: 3600 };
        client.write_all(&agenthub_proto::cli::encode_request(&req(wait))).await.unwrap();
        let serving = serve_connection(&svc, server, Some(CALLER_PID));
        let hang_up = async {
            tokio::time::sleep(Duration::from_millis(300)).await;
            drop(client);
        };
        let finished = tokio::time::timeout(Duration::from_secs(5), async { tokio::join!(serving, hang_up) }).await;
        assert!(finished.is_ok(), "serve_connection kept waiting after the client left");
    }

    #[tokio::test]
    async fn an_exited_helper_is_listed_once_and_its_name_is_free_again() {
        let (svc, host) = service();
        run_helper(&svc, "codex").await;
        host.panes.lock().unwrap().retain(|p| p.pane_id != "pane-codex");
        svc.observe_tick();
        let rows = |resp: CliResponse| serde_json::from_value::<Vec<HelperInfo>>(resp.data.unwrap()).unwrap();
        assert_eq!(rows(svc.handle(req(CliCommand::Ls), Some(CALLER_PID)).await)[0].state, "exited");
        assert!(rows(svc.handle(req(CliCommand::Ls), Some(CALLER_PID)).await).is_empty());
        assert!(run_helper(&svc, "codex").await.message.unwrap().contains("'codex'"));
    }
}
