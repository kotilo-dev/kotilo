//! `fs_outside_*`: the viewer's access to single files outside the workspaces, addressed by
//! absolute path and limited to what the user opened (`crate::outside`, D-098).

use serde::Serialize;
use tauri::State;

use super::fs::{self, FileStat, ReadOnlyReason, TextFile, WriteResult};
use crate::error::{AppError, AppResult};
use crate::outside::{expand_home, OutsideGrants};
use crate::textfile::{Eol, TextEncoding};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OutsideFile {
    /// The real path; every later call uses it.
    pub path: String,
}

/// The user clicked this file: allow it, read-only at first.
#[tauri::command(async)]
pub fn fs_outside_open(grants: State<'_, OutsideGrants>, path: String) -> AppResult<OutsideFile> {
    let home = crate::platform::home_dir(&|k| std::env::var(k).ok());
    let real = grants.open(&expand_home(&path, home.as_deref()))?;
    Ok(OutsideFile { path: real.to_string_lossy().into_owned() })
}

/// "Enable editing" / "Lock again" for one opened file, until the app closes.
#[tauri::command(async)]
pub fn fs_outside_set_editing(grants: State<'_, OutsideGrants>, path: String, editing: bool) -> AppResult<()> {
    grants.set_editing(&path, editing)
}

#[tauri::command(async)]
pub fn fs_outside_read_text(grants: State<'_, OutsideGrants>, path: String) -> AppResult<TextFile> {
    read_text(&grants, &path)
}

fn read_text(grants: &OutsideGrants, path: &str) -> AppResult<TextFile> {
    let (target, editing) = grants.resolve(path)?;
    if !target.exists() {
        return Err(AppError::not_found(format!("not found: {path}")));
    }
    let mut file = fs::read_text_file(&target, path)?;
    if !editing && !file.read_only {
        file.read_only = true;
        file.read_only_reason = Some(ReadOnlyReason::OutsideWorkspace);
    }
    Ok(file)
}

#[tauri::command(async)]
pub fn fs_outside_write_text(
    grants: State<'_, OutsideGrants>,
    path: String,
    text: String,
    encoding: TextEncoding,
    eol: Eol,
    expected_hash: Option<String>,
) -> AppResult<WriteResult> {
    write_text(&grants, &path, &text, encoding, eol, expected_hash.as_deref())
}

fn write_text(
    grants: &OutsideGrants,
    path: &str,
    text: &str,
    encoding: TextEncoding,
    eol: Eol,
    expected_hash: Option<&str>,
) -> AppResult<WriteResult> {
    let (target, editing) = grants.resolve(path)?;
    if !editing {
        return Err(AppError::outside_workspace("editing is not enabled for this file"));
    }
    let (Some(dir), Some(name)) = (target.parent(), target.file_name().and_then(|n| n.to_str())) else {
        return Err(AppError::invalid_name("not a file path"));
    };
    fs::write_text_file(dir, name, text, encoding, eol, expected_hash)
}

#[tauri::command(async)]
pub fn fs_outside_stat(grants: State<'_, OutsideGrants>, path: String) -> AppResult<FileStat> {
    let (target, _) = grants.resolve(&path)?;
    if !target.exists() {
        return Err(AppError::not_found(format!("not found: {path}")));
    }
    fs::stat_file(&target)
}

#[tauri::command(async)]
pub fn fs_outside_exists(grants: State<'_, OutsideGrants>, path: String) -> AppResult<bool> {
    Ok(grants.resolve(&path)?.0.is_file())
}

#[tauri::command(async)]
pub fn fs_outside_read_bytes(grants: State<'_, OutsideGrants>, path: String) -> AppResult<tauri::ipc::Response> {
    fs::read_bytes_file(&grants.resolve(&path)?.0, &path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::error::ErrorCode;

    #[test]
    fn a_file_is_saved_only_while_editing_is_on() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("plan.md");
        std::fs::write(&file, "old\n").unwrap();
        let path = file.to_string_lossy().into_owned();
        let grants = OutsideGrants::default();
        let save = |text: &str| write_text(&grants, &path, text, TextEncoding::Utf8, Eol::Lf, None);

        assert_eq!(read_text(&grants, &path).unwrap_err().code, ErrorCode::OutsideWorkspace);
        grants.open(&path).unwrap();
        let read = read_text(&grants, &path).unwrap();
        assert_eq!((read.read_only, read.read_only_reason), (true, Some(ReadOnlyReason::OutsideWorkspace)));
        assert_eq!(save("new\n").unwrap_err().code, ErrorCode::OutsideWorkspace);
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "old\n");

        grants.set_editing(&path, true).unwrap();
        assert!(!read_text(&grants, &path).unwrap().read_only);
        save("new\n").unwrap();
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "new\n");

        grants.set_editing(&path, false).unwrap();
        assert!(save("again\n").is_err());
    }
}
