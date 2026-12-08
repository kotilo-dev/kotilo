//! The OSC sequences Kotilo reads from a pane's raw output: D-086 program status
//! (`ESC ] 7501 ; state=… BEL`) and D-090 working directory (`ESC ] 9 ; 9 ; "C:\dir" BEL`,
//! as Windows Terminal reads it, and `ESC ] 7 ; file://host/dir BEL`). The scanner is pure and
//! streaming: it is fed the raw PTY chunks and finds the sequences across chunk boundaries. It
//! keeps nothing but the sequence currently being read, drops any other OSC after its first
//! bytes, and caps the length, so a hostile or broken stream costs at most a kilobyte.

use crate::agents::program_status::{self, ProgramStatus};

/// Longest accepted sequence body (the bytes between `ESC ]` and the terminator): room for a
/// long path.
pub const MAX_OSC_BYTES: usize = 1024;

const ESC: u8 = 0x1b;
const BEL: u8 = 0x07;
const PROGRAM: &[u8] = b"7501;";
const CWD_TERMINAL: &[u8] = b"9;9;";
const CWD_URL: &[u8] = b"7;";
const PREFIXES: [&[u8]; 3] = [PROGRAM, CWD_TERMINAL, CWD_URL];
const LONGEST_PREFIX: usize = 5;

/// One decoded sequence.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum OscEvent {
    Program(ProgramStatus),
    /// The shell's current directory: an absolute path, as the shell wrote it.
    Cwd(String),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Phase {
    /// Outside any escape sequence.
    Ground,
    /// Saw `ESC`.
    Esc,
    /// Inside an OSC body that starts (or may still start) with a known prefix.
    Body,
    /// Inside such a body, saw `ESC` (possible ST).
    BodyEsc,
    /// Inside an OSC we ignore (other number, or overlong) until its terminator.
    Skip,
    SkipEsc,
}

#[derive(Debug)]
pub struct OscScanner {
    phase: Phase,
    body: Vec<u8>,
}

impl Default for OscScanner {
    fn default() -> Self {
        Self::new()
    }
}

impl OscScanner {
    pub fn new() -> Self {
        Self { phase: Phase::Ground, body: Vec::new() }
    }

    /// Feeds one chunk; returns every sequence completed inside it, in order.
    pub fn feed(&mut self, chunk: &[u8]) -> Vec<OscEvent> {
        let mut found = Vec::new();
        for &b in chunk {
            self.step(b, &mut found);
        }
        found
    }

    fn start(&mut self) {
        self.body.clear();
        self.phase = Phase::Body;
    }

    fn finish(&mut self, found: &mut Vec<OscEvent>) {
        if let Some(event) = decode(&self.body) {
            found.push(event);
        }
        self.body.clear();
        self.phase = Phase::Ground;
    }

    fn step(&mut self, b: u8, found: &mut Vec<OscEvent>) {
        match self.phase {
            Phase::Ground => {
                if b == ESC {
                    self.phase = Phase::Esc;
                }
            }
            Phase::Esc => match b {
                b']' => self.start(),
                ESC => {}
                _ => self.phase = Phase::Ground,
            },
            Phase::Body => match b {
                BEL => self.finish(found),
                ESC => self.phase = Phase::BodyEsc,
                _ => {
                    self.body.push(b);
                    if self.body.len() > MAX_OSC_BYTES || !may_be_known(&self.body) {
                        self.body.clear();
                        self.phase = Phase::Skip;
                    }
                }
            },
            Phase::BodyEsc => {
                if b == b'\\' {
                    self.finish(found);
                } else {
                    // An ESC inside the body that is not ST aborts the sequence.
                    self.body.clear();
                    match b {
                        b']' => self.start(),
                        // ESC ESC: the second one may start the next sequence.
                        ESC => self.phase = Phase::Esc,
                        _ => self.phase = Phase::Ground,
                    }
                }
            }
            Phase::Skip => match b {
                BEL => self.phase = Phase::Ground,
                ESC => self.phase = Phase::SkipEsc,
                _ => {}
            },
            Phase::SkipEsc => match b {
                b'\\' => self.phase = Phase::Ground,
                b']' => self.start(),
                ESC => {}
                _ => self.phase = Phase::Skip,
            },
        }
    }
}

/// Whether `body` still is, or may become, a sequence with a known prefix. Checked per byte
/// only while the body is no longer than the longest prefix: past that it already started
/// with one.
fn may_be_known(body: &[u8]) -> bool {
    body.len() > LONGEST_PREFIX
        || PREFIXES
            .iter()
            .any(|p| if body.len() <= p.len() { p.starts_with(body) } else { body.starts_with(p) })
}

fn decode(body: &[u8]) -> Option<OscEvent> {
    if let Some(payload) = body.strip_prefix(PROGRAM) {
        if payload.len() > program_status::MAX_PAYLOAD_BYTES {
            return None;
        }
        return program_status::parse_payload(payload).map(OscEvent::Program);
    }
    if let Some(payload) = body.strip_prefix(CWD_TERMINAL) {
        return cwd_from_terminal(payload).map(OscEvent::Cwd);
    }
    if let Some(payload) = body.strip_prefix(CWD_URL) {
        return cwd_from_url(payload).map(OscEvent::Cwd);
    }
    None
}

/// `"C:\dir"` or `C:\dir` (OSC 9;9).
fn cwd_from_terminal(payload: &[u8]) -> Option<String> {
    let text = std::str::from_utf8(payload).ok()?.trim();
    let text = text.strip_prefix('"').and_then(|t| t.strip_suffix('"')).unwrap_or(text);
    absolute_dir(text)
}

/// `file://host/C:/dir`, `file:///home/u/dir`, percent-encoded (OSC 7). The host is ignored:
/// the pane's shell runs on this machine (or its WSL guest).
fn cwd_from_url(payload: &[u8]) -> Option<String> {
    let text = std::str::from_utf8(payload).ok()?.trim();
    let rest = text.strip_prefix("file://")?;
    let path = percent_decode(&rest[rest.find('/')?..])?;
    let b = path.as_bytes();
    let path = if b.len() >= 3 && b[0] == b'/' && b[1].is_ascii_alphabetic() && b[2] == b':' {
        path[1..].to_string()
    } else {
        path
    };
    absolute_dir(&path)
}

fn percent_decode(text: &str) -> Option<String> {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            let hex = std::str::from_utf8(bytes.get(i + 1..i + 3)?).ok()?;
            out.push(u8::from_str_radix(hex, 16).ok()?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

/// A drive path (`C:\`, `C:/`), a UNC path or a Unix path; no control characters.
fn absolute_dir(path: &str) -> Option<String> {
    if path.chars().any(char::is_control) {
        return None;
    }
    let b = path.as_bytes();
    let drive = b.len() >= 2 && b[0].is_ascii_alphabetic() && b[1] == b':' && (b.len() == 2 || matches!(b[2], b'\\' | b'/'));
    let rooted = b.first().is_some_and(|c| matches!(c, b'\\' | b'/'));
    (drive || rooted).then(|| path.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agents::program_status::{ProgramState, MAX_LABEL_CHARS, MAX_PAYLOAD_BYTES};

    fn osc(payload: &str) -> Vec<u8> {
        let mut v = vec![ESC, b']'];
        v.extend_from_slice(b"7501;");
        v.extend_from_slice(payload.as_bytes());
        v.push(BEL);
        v
    }

    fn scan_all(bytes: &[u8]) -> Vec<OscEvent> {
        OscScanner::new().feed(bytes)
    }

    /// The program statuses only (the D-086 tests below predate the cwd sequences).
    fn scan(bytes: &[u8]) -> Vec<ProgramStatus> {
        scan_all(bytes)
            .into_iter()
            .filter_map(|e| match e {
                OscEvent::Program(s) => Some(s),
                OscEvent::Cwd(_) => None,
            })
            .collect()
    }

    fn st(state: ProgramState, app: Option<&str>) -> ProgramStatus {
        ProgramStatus { state: Some(state), app: app.map(str::to_string) }
    }

    fn cwd(path: &str) -> OscEvent {
        OscEvent::Cwd(path.to_string())
    }

    #[test]
    fn reads_state_and_app_with_bel() {
        assert_eq!(scan(&osc("state=working:app=Build")), vec![st(ProgramState::Working, Some("Build"))]);
    }

    #[test]
    fn reads_st_terminator() {
        let mut v = vec![ESC, b']'];
        v.extend_from_slice(b"7501;state=done\x1b\\");
        assert_eq!(scan(&v), vec![st(ProgramState::Done, None)]);
    }

    #[test]
    fn an_esc_inside_a_payload_may_start_the_next_sequence() {
        let mut v = vec![ESC, b']'];
        v.extend_from_slice(b"7501;state=working:app=x");
        v.extend_from_slice(&osc("state=done"));
        assert_eq!(scan(&v), vec![st(ProgramState::Done, None)]);
    }

    #[test]
    fn states_are_case_insensitive_and_all_recognized() {
        for (text, state) in [
            ("working", ProgramState::Working),
            ("BLOCKED", ProgramState::Blocked),
            ("Done", ProgramState::Done),
            ("idle", ProgramState::Idle),
            ("eRRor", ProgramState::Error),
        ] {
            assert_eq!(scan(&osc(&format!("state={text}"))), vec![st(state, None)]);
        }
    }

    #[test]
    fn empty_state_clears() {
        assert_eq!(scan(&osc("state=")), vec![ProgramStatus { state: None, app: None }]);
    }

    #[test]
    fn unknown_state_value_is_ignored() {
        assert!(scan(&osc("state=sleeping")).is_empty());
        assert!(scan(&osc("app=Only")).is_empty());
        assert!(scan(&osc("")).is_empty());
    }

    #[test]
    fn unknown_keys_and_junk_pairs_are_ignored() {
        assert_eq!(scan(&osc("foo=bar:junk:state=idle:x=")), vec![st(ProgramState::Idle, None)]);
    }

    #[test]
    fn works_when_split_at_every_byte() {
        let mut input = b"hello\r\n".to_vec();
        input.extend(osc("state=blocked:app=Deploy"));
        input.extend_from_slice(b"world");
        input.extend_from_slice(b"\x1b]9;9;\"C:\\src\\app\"\x1b\\");
        input.extend_from_slice(b"\x1b]7501;state=done\x1b\\tail");
        for split in 0..=input.len() {
            let mut scanner = OscScanner::new();
            let mut got = scanner.feed(&input[..split]);
            got.extend(scanner.feed(&input[split..]));
            assert_eq!(
                got,
                vec![
                    OscEvent::Program(st(ProgramState::Blocked, Some("Deploy"))),
                    cwd("C:\\src\\app"),
                    OscEvent::Program(st(ProgramState::Done, None)),
                ],
                "split at {split}"
            );
        }
    }

    #[test]
    fn works_one_byte_at_a_time() {
        let mut scanner = OscScanner::new();
        let mut got = Vec::new();
        for b in osc("state=working") {
            got.extend(scanner.feed(&[b]));
        }
        assert_eq!(got, vec![OscEvent::Program(st(ProgramState::Working, None))]);
    }

    #[test]
    fn multiple_sequences_in_one_chunk() {
        let mut input = osc("state=working");
        input.extend(osc("state=done"));
        input.extend(osc("state="));
        assert_eq!(
            scan(&input),
            vec![st(ProgramState::Working, None), st(ProgramState::Done, None), ProgramStatus { state: None, app: None }]
        );
    }

    #[test]
    fn overlong_program_payload_is_discarded_and_scanner_recovers() {
        let long = format!("state=working:app={}", "a".repeat(MAX_PAYLOAD_BYTES));
        let mut input = osc(&long);
        input.extend(osc("state=idle"));
        assert_eq!(scan(&input), vec![st(ProgramState::Idle, None)]);
    }

    #[test]
    fn program_payload_at_the_cap_is_accepted() {
        let head = "state=working:app=";
        let payload = format!("{head}{}", "a".repeat(MAX_PAYLOAD_BYTES - head.len()));
        assert_eq!(payload.len(), MAX_PAYLOAD_BYTES);
        let got = scan(&osc(&payload));
        assert_eq!(got.len(), 1);
        assert_eq!(got[0].app.as_deref().map(str::len), Some(MAX_LABEL_CHARS));
    }

    #[test]
    fn other_osc_sequences_are_untouched() {
        let mut input = b"\x1b]0;window title\x07".to_vec();
        input.extend_from_slice(b"\x1b]75012;state=done\x07");
        input.extend_from_slice(b"\x1b]7500;state=done\x07");
        input.extend_from_slice(b"\x1b]9;4;1;50\x07");
        input.extend_from_slice(b"\x1b]8;;https://x\x1b\\");
        input.extend(osc("state=idle"));
        assert_eq!(scan_all(&input), vec![OscEvent::Program(st(ProgramState::Idle, None))]);
    }

    #[test]
    fn garbage_and_truncated_input_never_report() {
        assert!(scan_all(b"\x1b").is_empty());
        assert!(scan_all(b"\x1b]").is_empty());
        assert!(scan_all(b"\x1b]7501").is_empty());
        assert!(scan_all(b"\x1b]7501;state=done").is_empty()); // never terminated
        assert!(scan_all(b"\x1b[31mred\x1b[0m 7501;state=done\x07").is_empty());
        assert!(scan_all(&[0xff, 0xfe, ESC, b']', 0x80]).is_empty());
        let mut bad_utf8 = b"\x1b]7501;state=done:app=".to_vec();
        bad_utf8.extend_from_slice(&[0xff, 0xfe, BEL]);
        assert!(scan_all(&bad_utf8).is_empty());
    }

    #[test]
    fn esc_inside_payload_aborts_and_a_new_osc_still_works() {
        let mut input = b"\x1b]7501;state=wor\x1b]7501;state=done\x07".to_vec();
        input.extend_from_slice(b"\x1b]7501;state=idle\x1b[0m\x07");
        // First is aborted by the nested OSC (which then completes); the second is aborted by CSI.
        assert_eq!(scan(&input), vec![st(ProgramState::Done, None)]);
    }

    #[test]
    fn app_alone_with_state_clear_keeps_the_label_out() {
        let got = scan(&osc("state=:app=Zed"));
        assert_eq!(got, vec![ProgramStatus { state: None, app: Some("Zed".to_string()) }]);
    }

    #[test]
    fn reads_the_terminal_cwd_sequence_quoted_or_bare() {
        assert_eq!(scan_all(b"\x1b]9;9;\"C:\\Users\\me\\dev\\app\"\x1b\\"), vec![cwd("C:\\Users\\me\\dev\\app")]);
        assert_eq!(scan_all(b"\x1b]9;9;D:\\x\x07"), vec![cwd("D:\\x")]);
        assert_eq!(scan_all(b"\x1b]9;9;\"\\\\server\\share\\a b\"\x07"), vec![cwd("\\\\server\\share\\a b")]);
    }

    #[test]
    fn reads_the_file_url_cwd_sequence() {
        assert_eq!(scan_all(b"\x1b]7;file://PC/C:/Users/me/my%20app\x07"), vec![cwd("C:/Users/me/my app")]);
        assert_eq!(scan_all(b"\x1b]7;file:///home/u/src\x1b\\"), vec![cwd("/home/u/src")]);
        assert_eq!(scan_all("\x1b]7;file://h/C:/d/%C3%A7al\x07".as_bytes()), vec![cwd("C:/d/çal")]);
    }

    #[test]
    fn rejects_relative_empty_and_malformed_cwds() {
        assert!(scan_all(b"\x1b]9;9;\x07").is_empty());
        assert!(scan_all(b"\x1b]9;9;\"relative\\dir\"\x07").is_empty());
        assert!(scan_all(b"\x1b]9;9;C:x\x07").is_empty());
        assert!(scan_all(b"\x1b]7;http://h/C:/x\x07").is_empty());
        assert!(scan_all(b"\x1b]7;file://host-only\x07").is_empty());
        assert!(scan_all(b"\x1b]7;file://h/C:/bad%zz\x07").is_empty());
        assert!(scan_all(b"\x1b]7;file://h/C:/bad%0aline\x07").is_empty());
    }

    #[test]
    fn an_overlong_cwd_is_discarded_and_the_scanner_recovers() {
        let mut input = format!("\x1b]9;9;C:\\{}\x07", "a".repeat(MAX_OSC_BYTES)).into_bytes();
        input.extend_from_slice(b"\x1b]9;9;C:\\ok\x07");
        assert_eq!(scan_all(&input), vec![cwd("C:\\ok")]);
    }
}
