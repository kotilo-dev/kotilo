//! Wire types of the helper CLI (`agenthub-cli`, shipped as `<exePrefix>-cli`) and the desktop
//! app's CLI endpoint: one request per connection, one JSON line each way (`\n`-terminated),
//! requests capped at [`MAX_REQUEST_BYTES`]. Deliberately plain `serde` data so the CLI stays
//! cold-start fast.

use serde::{Deserialize, Serialize};

/// `CliRequest::v`.
pub const CLI_PROTOCOL_VERSION: u32 = 1;
/// A request line is read up to this many bytes.
pub const MAX_REQUEST_BYTES: usize = 64 * 1024;
/// `read` returns at most this many lines.
pub const MAX_READ_LINES: u32 = 1000;
/// `read`'s default line count (client side).
pub const DEFAULT_READ_LINES: u32 = 40;
/// `wait`'s default timeout in seconds (client side).
pub const DEFAULT_WAIT_SECS: u32 = 100;

/// Process exit codes of the CLI (the response `code`).
pub mod code {
    pub const OK: i32 = 0;
    pub const ERROR: i32 = 1;
    /// The helper is blocked and needs the user.
    pub const BLOCKED: i32 = 2;
    /// The helper exited.
    pub const EXITED: i32 = 3;
    /// The helper reports no state (no hook or program status), so `wait` cannot tell.
    pub const NO_STATE: i32 = 4;
    pub const USAGE: i32 = 64;
    /// `wait` timed out; the helper keeps running.
    pub const TIMEOUT: i32 = 124;
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliRequest {
    pub v: u32,
    /// The caller's pane id from its environment: only a fallback, the app identifies the
    /// caller from the connection's process id.
    #[serde(default)]
    pub pane_id: Option<String>,
    pub cmd: CliCommand,
}

impl CliRequest {
    pub fn new(pane_id: Option<String>, cmd: CliCommand) -> Self {
        Self { v: CLI_PROTOCOL_VERSION, pane_id, cmd }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "cmd", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum CliCommand {
    Run {
        agent: String,
        #[serde(default)]
        name: Option<String>,
        #[serde(default)]
        task: Option<String>,
    },
    /// `target` is a helper name or `parent`.
    Send {
        target: String,
        text: String,
        #[serde(default)]
        force: bool,
    },
    Wait {
        target: String,
        timeout_secs: u32,
    },
    Read {
        target: String,
        lines: u32,
    },
    Ls,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliResponse {
    pub ok: bool,
    pub code: i32,
    #[serde(default)]
    pub message: Option<String>,
    #[serde(default)]
    pub data: Option<serde_json::Value>,
}

impl CliResponse {
    pub fn ok(message: impl Into<String>) -> Self {
        Self { ok: true, code: code::OK, message: Some(message.into()), data: None }
    }

    pub fn ok_data(data: serde_json::Value) -> Self {
        Self { ok: true, code: code::OK, message: None, data: Some(data) }
    }

    pub fn fail(code: i32, message: impl Into<String>) -> Self {
        Self { ok: code == code::OK, code, message: Some(message.into()), data: None }
    }
}

/// One row of `ls` (the response `data` is an array of these).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HelperInfo {
    pub name: String,
    pub agent: String,
    /// `working`, `idle`, `done`, `blocked`, `starting` (no state yet) or `exited`.
    pub state: String,
}

fn line<T: Serialize>(value: &T) -> Vec<u8> {
    // Plain data structs: serialization cannot fail; an empty buffer keeps this infallible.
    let mut bytes = serde_json::to_vec(value).unwrap_or_default();
    bytes.push(b'\n');
    bytes
}

/// A request as one `\n`-terminated JSON line.
pub fn encode_request(req: &CliRequest) -> Vec<u8> {
    line(req)
}

pub fn decode_request(bytes: &[u8]) -> serde_json::Result<CliRequest> {
    serde_json::from_str(String::from_utf8_lossy(bytes).trim())
}

/// A response as one `\n`-terminated JSON line.
pub fn encode_response(resp: &CliResponse) -> Vec<u8> {
    line(resp)
}

pub fn decode_response(bytes: &[u8]) -> serde_json::Result<CliResponse> {
    serde_json::from_str(String::from_utf8_lossy(bytes).trim())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn roundtrip(cmd: CliCommand) -> CliRequest {
        let req = CliRequest::new(Some("pane-1".into()), cmd);
        let bytes = encode_request(&req);
        assert_eq!(bytes.last(), Some(&b'\n'));
        assert_eq!(bytes.iter().filter(|b| **b == b'\n').count(), 1);
        let back = decode_request(&bytes).unwrap();
        assert_eq!(back, req);
        back
    }

    #[test]
    fn every_command_roundtrips() {
        roundtrip(CliCommand::Run { agent: "codex".into(), name: Some("rev".into()), task: Some("a\nb".into()) });
        roundtrip(CliCommand::Send { target: "parent".into(), text: "done".into(), force: true });
        roundtrip(CliCommand::Wait { target: "codex".into(), timeout_secs: 100 });
        roundtrip(CliCommand::Read { target: "codex".into(), lines: 40 });
        roundtrip(CliCommand::Ls);
    }

    #[test]
    fn wire_shape_is_camel_case_with_a_cmd_tag() {
        let req = CliRequest::new(None, CliCommand::Wait { target: "x".into(), timeout_secs: 5 });
        let v: serde_json::Value = serde_json::from_slice(&encode_request(&req)).unwrap();
        assert_eq!(v, json!({"v":1,"paneId":null,"cmd":{"cmd":"wait","target":"x","timeoutSecs":5}}));
        let ls: serde_json::Value = serde_json::from_slice(&encode_request(&CliRequest::new(None, CliCommand::Ls))).unwrap();
        assert_eq!(ls["cmd"], json!({"cmd":"ls"}));
    }

    #[test]
    fn decode_defaults_optional_fields_and_ignores_unknown_ones() {
        let text = r#"{"v":1,"cmd":{"cmd":"run","agent":"codex","extra":1},"more":true}"#;
        let req = decode_request(text.as_bytes()).unwrap();
        assert_eq!(req.pane_id, None);
        assert_eq!(req.cmd, CliCommand::Run { agent: "codex".into(), name: None, task: None });
        let send = decode_request(br#"{"v":1,"cmd":{"cmd":"send","target":"a","text":"t"}}"#).unwrap();
        assert_eq!(send.cmd, CliCommand::Send { target: "a".into(), text: "t".into(), force: false });
    }

    #[test]
    fn decode_rejects_unknown_commands_and_garbage() {
        assert!(decode_request(br#"{"v":1,"cmd":{"cmd":"rm"}}"#).is_err());
        assert!(decode_request(b"nope").is_err());
        assert!(decode_request(b"").is_err());
    }

    #[test]
    fn response_roundtrips_and_helpers_set_ok_from_the_code() {
        let resp = CliResponse::fail(code::BLOCKED, "blocked");
        assert!(!resp.ok);
        assert_eq!(decode_response(&encode_response(&resp)).unwrap(), resp);
        assert!(CliResponse::ok("fine").ok);
        let data = CliResponse::ok_data(json!([{"name":"a","agent":"codex","state":"idle"}]));
        let back = decode_response(&encode_response(&data)).unwrap();
        let rows: Vec<HelperInfo> = serde_json::from_value(back.data.unwrap()).unwrap();
        assert_eq!(rows[0].name, "a");
        let text = String::from_utf8(encode_response(&CliResponse::ok("x"))).unwrap();
        assert!(text.contains("\"message\"") && text.ends_with('\n'));
    }
}
