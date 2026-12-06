//! The helper CLI's endpoint transport (AGENTS.md rule 7): a named pipe
//! `\\.\pipe\<exePrefix>-cli-<pid>` on Windows, a Unix socket `cli-<pid>.sock` inside a
//! per-user directory created with mode 0700 elsewhere (never a predictable shared `/tmp`
//! name). Unlike the hook endpoint, the app learns which process connected (the pipe
//! client's / socket peer's pid), because that process's ancestors name the calling pane.
//! `cli_server` only sees [`CliListener::accept`] and a bidirectional [`CliConnection`].
//! `agenthub-cli` gets the path through `AGENTHUB_CLI_ENDPOINT`, so it builds no names.

use std::io;

pub use self::os::CliConnection;

/// The endpoint for the Kotilo process `pid` (passed to every pane as `AGENTHUB_CLI_ENDPOINT`).
pub fn endpoint_name(pid: u32) -> String {
    os::endpoint_name(pid)
}

/// Removes what the endpoint leaves on disk (the Unix socket file); call on app exit.
pub fn remove(name: &str) {
    os::remove(name);
}

/// One accepted client: the stream and the client process's id when the OS reports it.
pub struct Accepted {
    pub conn: CliConnection,
    pub peer_pid: Option<u32>,
}

/// Accepts CLI connections on one endpoint. Never panics: failures come back from
/// [`CliListener::accept`] so the caller can log and retry with a backoff.
pub struct CliListener(os::Listener);

impl CliListener {
    pub fn new(name: &str) -> Self {
        Self(os::Listener::new(name))
    }

    pub async fn accept(&mut self) -> io::Result<Accepted> {
        self.0.accept().await
    }
}

#[cfg(windows)]
mod os {
    use std::io;
    use std::os::windows::io::AsRawHandle;

    use tokio::net::windows::named_pipe::{NamedPipeServer, ServerOptions};
    use windows::Win32::Foundation::HANDLE;
    use windows::Win32::System::Pipes::GetNamedPipeClientProcessId;

    use super::Accepted;

    pub type CliConnection = NamedPipeServer;

    pub fn endpoint_name(pid: u32) -> String {
        format!(r"\\.\pipe\{}-cli-{pid}", crate::brand::EXE_PREFIX)
    }

    pub fn remove(_name: &str) {}

    /// The process id of the client connected to `pipe`.
    fn client_pid(pipe: &NamedPipeServer) -> Option<u32> {
        let mut pid = 0u32;
        // SAFETY: the handle is a live pipe server handle owned by `pipe`; `pid` is a valid out pointer.
        unsafe { GetNamedPipeClientProcessId(HANDLE(pipe.as_raw_handle()), &mut pid) }
            .ok()
            .map(|()| pid)
            .filter(|p| *p != 0)
    }

    pub struct Listener {
        name: String,
        /// The instance the next client connects to (see `hook_endpoint`): stood up before a
        /// connection is handed off so a second client never finds no free instance.
        next: Option<NamedPipeServer>,
    }

    impl Listener {
        pub fn new(name: &str) -> Self {
            let mut listener = Self { name: name.to_string(), next: None };
            listener.next = listener.create(true).ok();
            listener
        }

        /// `first` is true whenever no instance of ours is known to exist: the name must then
        /// not be held by another process, so we never silently join someone else's pipe.
        fn create(&self, first: bool) -> io::Result<NamedPipeServer> {
            ServerOptions::new().first_pipe_instance(first).create(&self.name)
        }

        pub async fn accept(&mut self) -> io::Result<Accepted> {
            let server = match self.next.take() {
                Some(server) => server,
                // No idle instance (an earlier `next` failed and its connection has been
                // served since): start over as the first owner. This fails while a connection
                // of ours is still open, and the serve loop retries.
                None => self.create(true)?,
            };
            server.connect().await?;
            // `server` is an instance of ours, so the next one needs no ownership check.
            match self.create(false) {
                Ok(next) => self.next = Some(next),
                // The next `accept` tries again.
                Err(err) => log::warn!("failed to create the next CLI pipe instance: {err}"),
            }
            let peer_pid = client_pid(&server);
            Ok(Accepted { conn: server, peer_pid })
        }
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn endpoint_name_matches_expected_format() {
            assert_eq!(endpoint_name(1234), format!(r"\\.\pipe\{}-cli-1234", crate::brand::EXE_PREFIX));
        }

        #[tokio::test]
        async fn accept_reports_the_connecting_process_id() {
            let name = format!(r"\\.\pipe\agenthub-test-cli-peer-{}", std::process::id());
            let mut listener = Listener::new(&name);
            let client_name = name.clone();
            let client = tokio::task::spawn_blocking(move || {
                std::fs::OpenOptions::new().read(true).write(true).open(client_name)
            });
            let accepted = listener.accept().await.unwrap();
            assert_eq!(accepted.peer_pid, Some(std::process::id()));
            let _ = client.await;
        }

        #[tokio::test]
        async fn a_second_owner_of_the_same_name_fails_without_panicking() {
            let name = format!(r"\\.\pipe\agenthub-test-cli-dup-{}", std::process::id());
            let first = Listener::new(&name);
            assert!(first.next.is_some());
            let second = Listener::new(&name);
            assert!(second.next.is_none());
        }
    }
}

#[cfg(not(windows))]
mod os {
    use std::io;
    use std::os::unix::fs::{DirBuilderExt, MetadataExt, PermissionsExt};
    use std::path::{Path, PathBuf};

    use tokio::net::{UnixListener, UnixStream};

    use super::Accepted;

    pub type CliConnection = UnixStream;

    /// `$XDG_RUNTIME_DIR/<slug>` (already per-user and 0700 on Linux), else the app's local
    /// data folder `<data>/<slug>/run`, else `<tmp>/<slug>-<uid>`; always a per-user folder.
    pub fn socket_dir(env: &dyn Fn(&str) -> Option<String>, uid: u32) -> PathBuf {
        if let Some(runtime) = env("XDG_RUNTIME_DIR").filter(|d| !d.is_empty()) {
            return PathBuf::from(runtime).join(crate::brand::SLUG);
        }
        match crate::platform::local_data_root(env) {
            Some(root) => root.join(crate::brand::SLUG).join("run"),
            None => PathBuf::from("/tmp").join(format!("{}-{uid}", crate::brand::SLUG)),
        }
    }

    fn current_uid() -> u32 {
        // SAFETY: `geteuid` has no preconditions and cannot fail.
        unsafe { libc::geteuid() }
    }

    pub fn endpoint_name(pid: u32) -> String {
        let dir = socket_dir(&|k| std::env::var(k).ok(), current_uid());
        dir.join(format!("cli-{pid}.sock")).to_string_lossy().into_owned()
    }

    pub fn remove(name: &str) {
        let _ = std::fs::remove_file(name);
    }

    /// Creates `dir` (and parents) with the last component at mode 0700, or checks an existing
    /// one: it must be ours and closed to everyone else, otherwise the socket must not go there.
    pub fn ensure_private_dir(dir: &Path, uid: u32) -> io::Result<()> {
        if let Some(parent) = dir.parent() {
            std::fs::create_dir_all(parent)?;
        }
        match std::fs::DirBuilder::new().mode(0o700).create(dir) {
            Ok(()) => {}
            Err(err) if err.kind() == io::ErrorKind::AlreadyExists => {}
            Err(err) => return Err(err),
        }
        let meta = std::fs::symlink_metadata(dir)?;
        if !meta.is_dir() || meta.uid() != uid {
            return Err(io::Error::other("CLI socket folder is not a folder owned by this user"));
        }
        if meta.permissions().mode() & 0o077 != 0 {
            std::fs::set_permissions(dir, std::fs::Permissions::from_mode(0o700))?;
        }
        Ok(())
    }

    pub struct Listener {
        path: PathBuf,
        listener: Option<UnixListener>,
    }

    impl Listener {
        pub fn new(name: &str) -> Self {
            let mut listener = Self { path: PathBuf::from(name), listener: None };
            if let Err(err) = listener.bind() {
                log::warn!("failed to bind the CLI socket: {err}");
            }
            listener
        }

        fn bind(&mut self) -> io::Result<&UnixListener> {
            if self.listener.is_none() {
                if let Some(dir) = self.path.parent() {
                    ensure_private_dir(dir, current_uid())?;
                }
                // A socket file left by an earlier process with the same pid.
                let _ = std::fs::remove_file(&self.path);
                let listener = UnixListener::bind(&self.path)?;
                std::fs::set_permissions(&self.path, std::fs::Permissions::from_mode(0o600))?;
                self.listener = Some(listener);
            }
            self.listener.as_ref().ok_or_else(|| io::Error::other("CLI socket not bound"))
        }

        pub async fn accept(&mut self) -> io::Result<Accepted> {
            let (stream, _) = self.bind()?.accept().await?;
            // Only this user's processes may call (the folder is 0700 already; belt and braces).
            let cred = stream.peer_cred()?;
            if cred.uid() != current_uid() {
                return Err(io::Error::new(io::ErrorKind::PermissionDenied, "CLI peer belongs to another user"));
            }
            let peer_pid = cred.pid().and_then(|p| u32::try_from(p).ok()).filter(|p| *p != 0);
            Ok(Accepted { conn: stream, peer_pid })
        }
    }

    impl Drop for Listener {
        fn drop(&mut self) {
            if self.listener.is_some() {
                let _ = std::fs::remove_file(&self.path);
            }
        }
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn socket_dir_prefers_the_runtime_dir_then_the_data_folder() {
            let runtime = |k: &str| (k == "XDG_RUNTIME_DIR").then(|| "/run/user/1000".to_string());
            assert_eq!(socket_dir(&runtime, 1000), PathBuf::from("/run/user/1000").join(crate::brand::SLUG));
            let home = |k: &str| (k == "HOME").then(|| "/home/u".to_string());
            let dir = socket_dir(&home, 1000);
            assert!(dir.ends_with(Path::new(crate::brand::SLUG).join("run")));
            assert_eq!(socket_dir(&|_| None, 7), PathBuf::from("/tmp").join(format!("{}-7", crate::brand::SLUG)));
        }

        #[test]
        fn the_socket_folder_is_private_and_a_foreign_one_is_refused() {
            let base = tempfile::tempdir().unwrap();
            let dir = base.path().join("run");
            ensure_private_dir(&dir, current_uid()).unwrap();
            assert_eq!(std::fs::metadata(&dir).unwrap().permissions().mode() & 0o777, 0o700);
            // A looser existing folder of ours is tightened.
            std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o755)).unwrap();
            ensure_private_dir(&dir, current_uid()).unwrap();
            assert_eq!(std::fs::metadata(&dir).unwrap().permissions().mode() & 0o777, 0o700);
            // Someone else's folder is not used.
            assert!(ensure_private_dir(&dir, current_uid() + 1).is_err());
        }

        #[tokio::test]
        async fn accepts_a_client_with_its_pid_and_removes_the_socket_on_drop() {
            let base = tempfile::tempdir().unwrap();
            let path = base.path().join("run").join("cli.sock");
            let mut listener = Listener::new(path.to_str().unwrap());
            assert_eq!(std::fs::metadata(&path).unwrap().permissions().mode() & 0o777, 0o600);
            let client_path = path.clone();
            let client = tokio::spawn(async move { UnixStream::connect(&client_path).await });
            let accepted = listener.accept().await.unwrap();
            assert_eq!(accepted.peer_pid, Some(std::process::id()));
            let _ = client.await;
            drop(listener);
            assert!(!path.exists());
        }
    }
}
