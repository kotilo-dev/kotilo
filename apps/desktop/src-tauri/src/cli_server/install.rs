//! Getting `kotilo-cli` onto an agent's PATH: the bundled sidecar is copied into
//! `<local data>/<slug>/bin` at startup (a stable folder, whatever the install location),
//! and every pane gets that folder appended to its PATH plus `AGENTHUB_CLI_ENDPOINT`.
//! Pure functions apart from the copy; failures only log.

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use crate::pty::ShellKind;

/// `<local data>/<slug>/bin`: where the CLI is installed for panes.
pub fn bin_dir() -> Option<PathBuf> {
    crate::platform::local_data_dir().map(|root| root.join(crate::brand::SLUG).join("bin"))
}

/// The CLI's file name in the bundle and in [`bin_dir`] (`<exePrefix>-cli`, `.exe` on Windows).
pub fn cli_exe_name() -> String {
    crate::platform::exe_name(&format!("{}-cli", crate::brand::EXE_PREFIX))
}

/// Size and modification time of a file.
pub type FileStamp = (u64, SystemTime);

/// Whether the installed copy must be replaced: missing, another size, or older than the
/// bundled one. (`fs::copy` keeps the time on Windows but not on Unix, where the copy ends up
/// newer, so "differs" is read as "bundled is newer".)
pub fn needs_copy(bundled: FileStamp, installed: Option<FileStamp>) -> bool {
    match installed {
        None => true,
        Some((size, modified)) => size != bundled.0 || modified < bundled.1,
    }
}

fn stamp(path: &Path) -> Option<FileStamp> {
    let meta = std::fs::metadata(path).ok()?;
    Some((meta.len(), meta.modified().ok()?))
}

/// Where the bundled CLI is: next to the app's own executable (the installed sidecar, and what
/// `tauri dev` copies beside the debug exe) or, in debug builds, the sidecar the build script
/// left in `src-tauri/binaries` (`<exePrefix>-cli-<target triple>[.exe]`).
pub fn locate_bundled(app_exe_dir: Option<&Path>) -> Option<PathBuf> {
    let exe = cli_exe_name();
    if let Some(found) = app_exe_dir.map(|d| d.join(&exe)).filter(|p| p.is_file()) {
        return Some(found);
    }
    if cfg!(debug_assertions) {
        let prefix = format!("{}-cli-", crate::brand::EXE_PREFIX);
        let binaries = Path::new(env!("CARGO_MANIFEST_DIR")).join("binaries");
        return std::fs::read_dir(binaries)
            .ok()?
            .flatten()
            .map(|e| e.path())
            .find(|p| p.is_file() && p.file_name().is_some_and(|n| n.to_string_lossy().starts_with(&prefix)));
    }
    None
}

/// Copies the bundled CLI into `bin_dir` when it differs. Returns whether a copy was made.
pub fn install_into(bundled: &Path, bin_dir: &Path) -> std::io::Result<bool> {
    let Some(bundled_stamp) = stamp(bundled) else {
        return Err(std::io::Error::other("bundled CLI is not readable"));
    };
    let target = bin_dir.join(cli_exe_name());
    if !needs_copy(bundled_stamp, stamp(&target)) {
        return Ok(false);
    }
    std::fs::create_dir_all(bin_dir)?;
    std::fs::copy(bundled, &target)?;
    Ok(true)
}

/// Startup entry point (call from a background thread): never panics, only logs.
pub fn install_bundled_cli(app_exe_dir: Option<&Path>) {
    let (Some(bin), Some(bundled)) = (bin_dir(), locate_bundled(app_exe_dir)) else {
        log::info!("helper CLI: no bundled copy or no data folder, not installed");
        return;
    };
    match install_into(&bundled, &bin) {
        Ok(true) => log::info!("helper CLI: installed into the data folder"),
        Ok(false) => log::debug!("helper CLI: already up to date"),
        // E.g. an agent is running it right now (Windows locks a running exe): next start retries.
        Err(err) => log::warn!("helper CLI: install failed: {err}"),
    }
}

/// `existing` PATH with `dir` appended, or `None` when it is already on it (or cannot be
/// joined, e.g. a folder name holding the separator).
pub fn path_with_dir(existing: Option<&OsString>, dir: &Path) -> Option<OsString> {
    let mut entries: Vec<PathBuf> = existing.map(|p| std::env::split_paths(p).collect()).unwrap_or_default();
    if entries.iter().any(|e| e == dir) {
        return None;
    }
    entries.push(dir.to_path_buf());
    std::env::join_paths(entries).ok()
}

/// The env vars `build_command` adds so an agent in a pane can run the CLI: the endpoint and
/// the bin folder appended to PATH (appended, never prepended, so nothing the user installed
/// is shadowed). A WSL pane gets neither: a Windows pipe and a Windows folder mean nothing there.
pub fn pane_env(shell: ShellKind, endpoint: &str, bin_dir: Option<&Path>, existing_path: Option<&OsString>) -> Vec<(String, String)> {
    if shell == ShellKind::Wsl {
        return Vec::new();
    }
    let mut env = vec![(agenthub_proto::AGENTHUB_CLI_ENDPOINT.to_string(), endpoint.to_string())];
    if let Some(path) = bin_dir.and_then(|dir| path_with_dir(existing_path, dir)) {
        env.push(("PATH".to_string(), path.to_string_lossy().into_owned()));
    }
    env
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    fn at(secs: u64) -> SystemTime {
        SystemTime::UNIX_EPOCH + Duration::from_secs(secs)
    }

    #[test]
    fn copy_is_needed_when_missing_resized_or_older() {
        assert!(needs_copy((10, at(5)), None));
        assert!(!needs_copy((10, at(5)), Some((10, at(5)))));
        assert!(!needs_copy((10, at(5)), Some((10, at(9)))), "a newer installed copy (Unix fs::copy) is current");
        assert!(needs_copy((10, at(5)), Some((11, at(5)))));
        assert!(needs_copy((10, at(5)), Some((10, at(4)))));
    }

    #[test]
    fn install_copies_once_and_again_after_the_bundled_file_changes() {
        let dir = tempfile::tempdir().unwrap();
        let bundled = dir.path().join("bundled.exe");
        let bin = dir.path().join("data").join("bin");
        std::fs::write(&bundled, b"v1").unwrap();
        assert!(install_into(&bundled, &bin).unwrap());
        assert_eq!(std::fs::read(bin.join(cli_exe_name())).unwrap(), b"v1");
        assert!(!install_into(&bundled, &bin).unwrap(), "unchanged: no second copy");
        std::fs::write(&bundled, b"version two").unwrap();
        assert!(install_into(&bundled, &bin).unwrap());
        assert_eq!(std::fs::read(bin.join(cli_exe_name())).unwrap(), b"version two");
        assert!(install_into(&dir.path().join("missing"), &bin).is_err());
    }

    #[test]
    fn locate_bundled_prefers_the_file_next_to_the_app() {
        let dir = tempfile::tempdir().unwrap();
        assert!(locate_bundled(Some(dir.path())).is_none() || cfg!(debug_assertions));
        let exe = dir.path().join(cli_exe_name());
        std::fs::write(&exe, b"x").unwrap();
        assert_eq!(locate_bundled(Some(dir.path())), Some(exe));
    }

    #[test]
    fn the_bin_folder_is_appended_once() {
        let dir = Path::new("data-bin");
        let existing = std::env::join_paths(["first", "second"]).unwrap();
        let joined = path_with_dir(Some(&existing), dir).unwrap();
        let parts: Vec<PathBuf> = std::env::split_paths(&joined).collect();
        assert_eq!(parts, vec![PathBuf::from("first"), PathBuf::from("second"), PathBuf::from("data-bin")]);
        assert_eq!(path_with_dir(Some(&joined), dir), None, "already there");
        assert_eq!(path_with_dir(None, dir).unwrap(), OsString::from("data-bin"));
    }

    #[test]
    fn panes_get_the_endpoint_and_path_but_wsl_gets_neither() {
        let existing = OsString::from("base");
        let env = pane_env(ShellKind::Pwsh, "ep", Some(Path::new("bin")), Some(&existing));
        assert_eq!(env[0], ("AGENTHUB_CLI_ENDPOINT".to_string(), "ep".to_string()));
        assert!(env[1].1.starts_with("base") && env[1].1.ends_with("bin"));
        assert_eq!(pane_env(ShellKind::Pwsh, "ep", None, None).len(), 1, "no bin folder: endpoint only");
        assert!(pane_env(ShellKind::Wsl, "ep", Some(Path::new("bin")), Some(&existing)).is_empty());
    }
}
