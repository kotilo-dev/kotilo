//! The helper CLI endpoint (D-087): a second local endpoint next to the hook endpoint, served
//! to `kotilo-cli` (`crates/cli`) running inside a pane. An agent starts helper agents in new
//! tabs, types into them, waits for them and reads their screen through it.
//!
//! The caller is identified by the OS (the connecting process's pid and its ancestor chain
//! down to a pane's shell), never by what the request claims. Logic lives in [`service`]
//! (testable with a fake [`service::Host`]), the helper bookkeeping in [`registry`], `wait`'s
//! decision in [`wait`], the real app glue in [`host`], CLI installation and the pane
//! environment in [`install`]. Terminal text, prompts and task text are never logged.

pub mod host;
pub mod install;
pub mod registry;
pub mod service;
pub mod wait;

use std::sync::Arc;
use std::time::Duration;

use tauri::AppHandle;

use crate::platform::cli_endpoint::{self, CliListener};

pub use host::PendingReplies;
pub use install::{bin_dir, install_bundled_cli, pane_env};

use host::TauriHost;
use service::{serve_connection, CliService};

/// The endpoint of the Kotilo process `pid` (passed to every pane as `AGENTHUB_CLI_ENDPOINT`).
pub fn endpoint_name(pid: u32) -> String {
    cli_endpoint::endpoint_name(pid)
}

/// Removes what the endpoint leaves on disk; call on app exit.
pub fn remove_endpoint() {
    cli_endpoint::remove(&endpoint_name(std::process::id()));
}

const OBSERVER_TICK: Duration = Duration::from_millis(500);
const ACCEPT_BACKOFF_INITIAL_MS: u64 = 100;
const ACCEPT_BACKOFF_MAX_MS: u64 = 2000;

/// Accepts connections on `listener` forever, serving each on its own task. A failed accept
/// is logged and retried with a bounded backoff.
pub async fn serve<H: service::Host>(service: Arc<CliService<H>>, mut listener: CliListener) {
    let mut backoff_ms = ACCEPT_BACKOFF_INITIAL_MS;
    loop {
        match listener.accept().await {
            Ok(accepted) => {
                backoff_ms = ACCEPT_BACKOFF_INITIAL_MS;
                let service = service.clone();
                tokio::spawn(async move {
                    serve_connection(&service, accepted.conn, accepted.peer_pid).await;
                });
            }
            Err(err) => {
                log::warn!("CLI endpoint accept error: {err}");
                tokio::time::sleep(Duration::from_millis(backoff_ms)).await;
                backoff_ms = (backoff_ms * 2).min(ACCEPT_BACKOFF_MAX_MS);
            }
        }
    }
}

/// Starts the CLI endpoint server in the background (call from `setup` via
/// `tauri::async_runtime::spawn`). Runs until the process exits.
pub async fn run(app: AppHandle) {
    let name = endpoint_name(std::process::id());
    let service = Arc::new(CliService::new(TauriHost::new(app)));

    // The observer: notices helper panes dying and helpers that worked after a send.
    {
        let service = service.clone();
        tauri::async_runtime::spawn(async move {
            let mut ticker = tokio::time::interval(OBSERVER_TICK);
            loop {
                ticker.tick().await;
                service.observe_tick();
            }
        });
    }

    serve(service, CliListener::new(&name)).await;
}

#[cfg(test)]
mod tests {
    use super::*;
    use service::fake::FakeHost;

    /// A real endpoint (named pipe / Unix socket), the real `agenthub-cli` client, a fake host:
    /// `ls` goes over the wire, the caller is found from the peer pid and its ancestors.
    #[tokio::test]
    async fn ls_round_trips_over_a_real_endpoint() {
        let name = test_endpoint_name();
        let host = FakeHost::new();
        // This test process plays the CLI: its own pid sits below the pane "boss".
        host.pane("boss", 1000);
        host.chains.lock().unwrap().push((std::process::id(), vec![std::process::id(), 1000]));
        let service = Arc::new(CliService::new(host.clone()));
        let listener = CliListener::new(&name);
        let server = tokio::spawn(serve(service.clone(), listener));

        let client = |args: &'static [&'static str], endpoint: String| {
            tokio::task::spawn_blocking(move || {
                let args: Vec<String> = args.iter().map(|s| s.to_string()).collect();
                let env = move |k: &str| (k == "AGENTHUB_CLI_ENDPOINT").then(|| endpoint.clone());
                let transport = |ep: &str, line: &[u8]| agenthub_cli::platform::exchange(ep, line);
                let (mut out, mut err) = (Vec::new(), Vec::new());
                let code = agenthub_cli::run(&args, &env, &transport, &mut out, &mut err);
                (code, String::from_utf8(out).unwrap(), String::from_utf8(err).unwrap())
            })
        };

        let (code, out, err) = client(&["ls"], name.clone()).await.unwrap();
        assert_eq!((code, err.as_str()), (0, ""), "{out}");
        assert!(out.starts_with("No helpers."), "{out}");

        let (code, out, _) = client(&["run", "codex", "--name", "rev"], name.clone()).await.unwrap();
        assert_eq!(code, 0);
        assert!(out.contains("'rev'"), "{out}");
        let (code, out, _) = client(&["ls"], name.clone()).await.unwrap();
        assert_eq!(code, 0);
        assert!(out.contains("NAME") && out.contains("rev") && out.contains("codex"), "{out}");

        // An unknown agent is refused with the error code and message on stderr.
        let (code, out, err) = client(&["run", "bogus"], name.clone()).await.unwrap();
        assert_eq!(code, 1);
        assert!(out.is_empty() && err.contains("unknown agent"), "{err}");

        server.abort();
        cli_endpoint::remove(&name);
    }

    #[test]
    fn a_pane_command_carries_the_cli_endpoint_and_a_path_with_the_bin_folder() {
        let profile = crate::pty::ShellProfile {
            id: crate::pty::ShellKind::Pwsh,
            name: "pwsh".to_string(),
            program: "pwsh".to_string(),
            args: Vec::new(),
        };
        let cmd = crate::pty::build_command(&profile, std::path::Path::new("."), None, "p", "w", "hook-endpoint").unwrap();
        let env: std::collections::HashMap<String, String> =
            cmd.iter_full_env_as_str().map(|(k, v)| (k.to_string(), v.to_string())).collect();
        assert_eq!(env.get("AGENTHUB_CLI_ENDPOINT"), Some(&endpoint_name(std::process::id())));
        if let Some(bin) = bin_dir() {
            let path = cmd.get_env("PATH").map(|v| v.to_string_lossy().into_owned()).unwrap_or_default();
            assert!(std::env::split_paths(&path).any(|p| p == bin), "{path}");
            assert!(std::env::split_paths(&path).last() == Some(bin), "appended, not prepended");
        }
    }

    fn test_endpoint_name() -> String {
        let pid = std::process::id();
        if cfg!(windows) {
            format!(r"\\.\pipe\agenthub-test-cli-server-{pid}")
        } else {
            std::env::temp_dir().join(format!("agenthub-test-cli-{pid}")).join("cli.sock").to_string_lossy().into_owned()
        }
    }
}
