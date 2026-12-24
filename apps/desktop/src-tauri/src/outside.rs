//! Files outside every workspace root that the user opened with a click (D-098).
//!
//! `fsguard` keeps the workspace commands inside their root; nothing here loosens it. This is a
//! separate, narrower door: one file at a time, only document and image types ([`ALLOWED_EXTENSIONS`]),
//! never a path that looks like a credential store ([`is_denied`]). The grants live in memory
//! and end with the process. A new grant is read-only; editing is switched on per file.
//!
//! Every access checks the policy again on the **canonical** path, so a harmless-looking symlink
//! cannot lead to a denied file and a file swapped for a link after the click loses its grant.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};

use crate::error::{AppError, AppResult, ErrorCode};

/// Second line of defence behind the deny list: only documents and images.
const ALLOWED_EXTENSIONS: &[&str] = &[
    "md", "markdown", "txt", "log", "json", "yaml", "yml", "toml", "csv", "tsv", "png", "jpg",
    "jpeg", "gif", "webp", "bmp", "ico", "svg", "pdf",
];

/// File names that hold logins, tokens or keys (lower case).
const DENIED_NAMES: &[&str] = &[
    ".credentials.json", "credentials.json", "auth.json", "token.json", ".netrc", "_netrc",
    ".npmrc", ".pypirc", ".git-credentials", "hosts.yml",
];
const DENIED_NAME_PREFIXES: &[&str] = &[".env.", "id_rsa", "id_ed25519", "secrets.", ".claude.json"];
const DENIED_EXTENSIONS: &[&str] = &["pem", "key", "pfx", "p12"];
/// Folders nothing below may be opened from.
const DENIED_DIRS: &[&str] = &[".ssh", ".azure", ".kube"];
/// The same, for a folder inside another one (gcloud: Linux/macOS and Windows places).
const DENIED_NESTED_DIRS: &[(&str, &str)] = &[(".config", "gcloud"), ("roaming", "gcloud")];
/// `(folder, file)`: agent and tool settings that may carry keys or logins.
const DENIED_IN_DIR: &[(&str, &str)] =
    &[(".aws", "credentials"), (".codex", "config.toml"), (".docker", "config.json")];

/// Whether `path` looks like a credential store. Patterns stay narrow on purpose:
/// `design-tokens.md` is an ordinary document.
pub fn is_denied(path: &str) -> bool {
    let lower = path.replace('\\', "/").to_lowercase();
    let parts: Vec<&str> = lower.split('/').filter(|p| !p.is_empty()).collect();
    let Some((&name, dirs)) = parts.split_last() else {
        return true;
    };
    let parent = dirs.last().copied().unwrap_or("");
    let ext = name.rsplit_once('.').map(|(_, e)| e).unwrap_or("");
    DENIED_NAMES.contains(&name)
        || name == ".env"
        || DENIED_NAME_PREFIXES.iter().any(|p| name.starts_with(p))
        || DENIED_EXTENSIONS.contains(&ext)
        || (name.starts_with("oauth") && ext == "json")
        || (parent == ".claude" && name.starts_with("settings") && ext == "json")
        || DENIED_IN_DIR.iter().any(|(d, f)| parent == *d && name == *f)
        || dirs.iter().any(|d| DENIED_DIRS.contains(d))
        || dirs
            .windows(2)
            .any(|w| DENIED_NESTED_DIRS.iter().any(|(a, b)| w[0] == *a && w[1] == *b))
}

fn is_allowed_type(path: &str) -> bool {
    let name = path.rsplit(['/', '\\']).next().unwrap_or(path);
    match name.rsplit_once('.') {
        Some((stem, ext)) => {
            !stem.is_empty() && ALLOWED_EXTENSIONS.contains(&ext.to_lowercase().as_str())
        }
        None => false,
    }
}

/// Policy on the text of a path; asked before the disk is touched and again on the real path.
fn check(path: &str) -> AppResult<()> {
    if is_denied(path) {
        return Err(AppError::new(
            ErrorCode::OutsideDenied,
            "files that may hold credentials are never opened",
        ));
    }
    if !is_allowed_type(path) {
        return Err(AppError::new(
            ErrorCode::OutsideType,
            "this file type cannot be opened outside the workspace",
        ));
    }
    Ok(())
}

/// A local absolute path. A network path is refused before any disk access: merely looking at
/// `\\server\share` from text an agent printed would send the user's Windows login there.
fn local_absolute(path: &str) -> AppResult<PathBuf> {
    let slashes = path.replace('\\', "/");
    let bytes = slashes.as_bytes();
    let drive = bytes.len() >= 3 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' && bytes[2] == b'/';
    // A `:` after the drive names an NTFS alternate data stream.
    let stream = drive && slashes[2..].contains(':');
    if slashes.starts_with("//") || stream || !Path::new(path).is_absolute() {
        return Err(AppError::outside_workspace("not a local absolute path"));
    }
    Ok(PathBuf::from(path))
}

/// The real path of an existing file that may be opened.
fn canonical_file(path: &str) -> AppResult<PathBuf> {
    let path = local_absolute(path)?;
    check(&path.to_string_lossy())?;
    let real = dunce::canonicalize(&path).map_err(|_| AppError::not_found("file not found"))?;
    check(&real.to_string_lossy())?;
    if !real.is_file() {
        return Err(AppError::not_a_directory("not a file"));
    }
    Ok(real)
}

/// `~/x` → a path under `home`; other text unchanged.
pub fn expand_home(path: &str, home: Option<&str>) -> String {
    match (path.strip_prefix("~/").or_else(|| path.strip_prefix("~\\")), home) {
        (Some(rest), Some(home)) => format!("{}/{rest}", home.trim_end_matches(['/', '\\'])),
        _ => path.to_string(),
    }
}

/// The real path of a file a terminal line names, if a click on it could open it. Looks at the
/// file's place and type only, never into it, and grants nothing.
pub fn probe(path: &str) -> Option<PathBuf> {
    canonical_file(path).ok()
}

/// Opened files → whether editing is on.
#[derive(Default)]
pub struct OutsideGrants(Mutex<HashMap<PathBuf, bool>>);

impl OutsideGrants {
    fn lock(&self) -> MutexGuard<'_, HashMap<PathBuf, bool>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// The user clicked `path`: allow this one file. Editing stays as it was (off at first).
    pub fn open(&self, path: &str) -> AppResult<PathBuf> {
        let real = canonical_file(path)?;
        self.lock().entry(real.clone()).or_insert(false);
        Ok(real)
    }

    pub fn set_editing(&self, path: &str, on: bool) -> AppResult<()> {
        let (real, _) = self.resolve(path)?;
        self.lock().insert(real, on);
        Ok(())
    }

    /// The real path of a granted file and whether editing is on. The file itself may be gone
    /// (saving recreates it); its folder must exist.
    pub fn resolve(&self, path: &str) -> AppResult<(PathBuf, bool)> {
        let path = local_absolute(path)?;
        let real = match dunce::canonicalize(&path) {
            Ok(real) => real,
            Err(_) => {
                let (Some(dir), Some(name)) = (path.parent(), path.file_name()) else {
                    return Err(AppError::not_found("file not found"));
                };
                dunce::canonicalize(dir)
                    .map_err(|_| AppError::not_found("file not found"))?
                    .join(name)
            }
        };
        check(&real.to_string_lossy())?;
        let editing = self.lock().get(&real).copied();
        match editing {
            Some(editing) => Ok((real, editing)),
            None => Err(AppError::outside_workspace("the file was not opened by the user")),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn text(p: &Path) -> String {
        p.to_string_lossy().into_owned()
    }

    #[test]
    fn credential_stores_are_denied() {
        for path in [
            "C:\\Users\\a\\.claude\\.credentials.json",
            "C:/Users/a/.claude.json",
            "C:/Users/a/.claude.json.backup",
            "/home/a/.claude/settings.json",
            "/home/a/.claude/settings.local.json",
            "/home/a/.codex/auth.json",
            "/home/a/.codex/config.toml",
            "/home/a/.docker/config.json",
            "/home/a/.kube/cache/x.json",
            "/home/a/.gemini/oauth_creds.json",
            "/home/a/x/token.json",
            "/home/a/x/credentials.json",
            "C:/Users/a/AppData/Roaming/GitHub CLI/hosts.yml",
            "C:/Users/a/AppData/Roaming/gcloud/application_default_credentials.json",
            "/home/a/.config/gcloud/x.json",
            "/home/a/.aws/credentials",
            "/home/a/.azure/profile.json",
            "/home/a/.ssh/notes.md",
            "/x/.env",
            "/x/.ENV.local",
            "/x/.env.json",
            "/x/.netrc",
            "/x/.npmrc",
            "/x/.pypirc",
            "/x/.git-credentials",
            "/x/id_rsa.txt",
            "/x/id_ed25519",
            "/x/server.PEM",
            "/x/a.key",
            "/x/a.pfx",
            "/x/a.p12",
            "/x/secrets.yaml",
            "",
        ] {
            assert!(is_denied(path), "{path} must be denied");
        }
    }

    #[test]
    fn ordinary_documents_are_not_denied() {
        for path in [
            "/x/design-tokens.md",
            "C:\\Users\\a\\.claude\\plans\\cancel-flow.md",
            "/home/a/.codex/notes.md",
            "/x/config.toml",
            "/x/authors.json",
            "/x/keynote.txt",
            "/x/environment.md",
            "/x/oauth-design.md",
        ] {
            assert!(!is_denied(path), "{path} must open");
        }
    }

    #[test]
    fn only_documents_and_images_have_an_allowed_type() {
        for name in ["/x/a.md", "/x/a.LOG", "/x/a.toml", "/x/a.tsv", "/x/a.PNG", "/x/a.pdf"] {
            assert!(is_allowed_type(name), "{name}");
        }
        for name in ["/x/a.html", "/x/a.ps1", "/x/a.exe", "/x/a.ts", "/x/README", "/x/.md", "/x.md/a"] {
            assert!(!is_allowed_type(name), "{name}");
        }
    }

    #[test]
    fn network_relative_and_stream_paths_are_refused() {
        for path in ["\\\\server\\share\\a.md", "//server/share/a.md", "\\\\?\\C:\\a.md", "a.md", "../a.md", "C:/x/auth:b.md"] {
            assert!(local_absolute(path).is_err(), "{path}");
        }
    }

    #[test]
    fn a_grant_covers_the_clicked_file_only_and_starts_read_only() {
        let dir = tempfile::tempdir().unwrap();
        let (a, b) = (dir.path().join("a.md"), dir.path().join("b.md"));
        fs::write(&a, "a").unwrap();
        fs::write(&b, "b").unwrap();
        let grants = OutsideGrants::default();
        assert_eq!(grants.resolve(&text(&a)).unwrap_err().code, ErrorCode::OutsideWorkspace);

        grants.open(&text(&a)).unwrap();
        assert!(!grants.resolve(&text(&a)).unwrap().1);
        assert_eq!(grants.resolve(&text(&b)).unwrap_err().code, ErrorCode::OutsideWorkspace);

        grants.set_editing(&text(&a), true).unwrap();
        assert!(grants.resolve(&text(&a)).unwrap().1);
        // Clicking the file again does not lock it.
        grants.open(&text(&a)).unwrap();
        assert!(grants.resolve(&text(&a)).unwrap().1);
        grants.set_editing(&text(&a), false).unwrap();
        assert!(!grants.resolve(&text(&a)).unwrap().1);
        assert!(grants.set_editing(&text(&b), true).is_err());
    }

    #[test]
    fn a_grant_survives_the_file_being_deleted() {
        let dir = tempfile::tempdir().unwrap();
        let a = dir.path().join("a.md");
        fs::write(&a, "a").unwrap();
        let grants = OutsideGrants::default();
        grants.open(&text(&a)).unwrap();
        fs::remove_file(&a).unwrap();
        assert!(grants.resolve(&text(&a)).is_ok());
    }

    #[test]
    fn open_refuses_denied_wrong_type_missing_and_folders() {
        let dir = tempfile::tempdir().unwrap();
        let grants = OutsideGrants::default();
        let code = |name: &str| grants.open(&text(&dir.path().join(name))).unwrap_err().code;
        fs::write(dir.path().join("auth.json"), "{}").unwrap();
        fs::write(dir.path().join("a.html"), "").unwrap();
        fs::create_dir(dir.path().join("d.md")).unwrap();
        assert_eq!(code("auth.json"), ErrorCode::OutsideDenied);
        assert_eq!(code("a.html"), ErrorCode::OutsideType);
        assert_eq!(code("none.md"), ErrorCode::NotFound);
        assert_eq!(code("d.md"), ErrorCode::NotADirectory);
        assert!(probe(&text(&dir.path().join("auth.json"))).is_none());
    }

    #[cfg(unix)]
    #[test]
    fn a_link_to_a_denied_file_is_refused() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("auth.json"), "{}").unwrap();
        let link = dir.path().join("notes.md");
        std::os::unix::fs::symlink(dir.path().join("auth.json"), &link).unwrap();
        assert_eq!(OutsideGrants::default().open(&text(&link)).unwrap_err().code, ErrorCode::OutsideDenied);
    }

    #[test]
    fn home_is_expanded_only_as_a_leading_tilde() {
        assert_eq!(expand_home("~/.claude/plans/a.md", Some("/home/a")), "/home/a/.claude/plans/a.md");
        assert_eq!(expand_home("~\\a.md", Some("C:\\Users\\a\\")), "C:\\Users\\a/a.md");
        assert_eq!(expand_home("/x/~/a.md", Some("/home/a")), "/x/~/a.md");
        assert_eq!(expand_home("~/a.md", None), "~/a.md");
    }
}
