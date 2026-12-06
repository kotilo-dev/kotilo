//! D-086: OSC 7501 program status. A program running in a pane reports what it is doing with
//! `ESC ] 7501 ; state=working : app=My tool BEL` (BEL or `ESC \` terminated). The scanner here
//! is pure and streaming: it is fed the raw PTY chunks and finds the sequences across chunk
//! boundaries. It never keeps anything but the sequence currently being read, and the payload
//! is capped, so a hostile or broken stream costs a few hundred bytes at most.

/// Longest accepted payload (the bytes between `7501;` and the terminator).
pub const MAX_PAYLOAD_BYTES: usize = 256;
/// Longest `app` label, in characters.
pub const MAX_LABEL_CHARS: usize = 32;

const ESC: u8 = 0x1b;
const BEL: u8 = 0x07;
const PREFIX: &[u8] = b"7501;";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ProgramState {
    Working,
    Blocked,
    Done,
    Idle,
    Error,
}

impl ProgramState {
    fn parse(value: &str) -> Option<Self> {
        match value.to_ascii_lowercase().as_str() {
            "working" => Some(Self::Working),
            "blocked" => Some(Self::Blocked),
            "done" => Some(Self::Done),
            "idle" => Some(Self::Idle),
            "error" => Some(Self::Error),
            _ => None,
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            Self::Working => "working",
            Self::Blocked => "blocked",
            Self::Done => "done",
            Self::Idle => "idle",
            Self::Error => "error",
        }
    }
}

/// One decoded report. `state: None` = an empty `state=` (clear the pane's status).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProgramStatus {
    pub state: Option<ProgramState>,
    pub app: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Phase {
    /// Outside any escape sequence.
    Ground,
    /// Saw `ESC`.
    Esc,
    /// Saw `ESC ]`, matching the `7501;` prefix (`matched` bytes so far).
    Prefix { matched: usize },
    /// Inside a 7501 payload.
    Payload,
    /// Inside a 7501 payload, saw `ESC` (possible ST).
    PayloadEsc,
    /// Inside an OSC we ignore (other number, or an overlong 7501) until its terminator.
    Skip,
    SkipEsc,
}

#[derive(Debug)]
pub struct ProgramStatusScanner {
    phase: Phase,
    payload: Vec<u8>,
}

impl Default for ProgramStatusScanner {
    fn default() -> Self {
        Self::new()
    }
}

impl ProgramStatusScanner {
    pub fn new() -> Self {
        Self { phase: Phase::Ground, payload: Vec::new() }
    }

    /// Forgets any half-read sequence (the feature was switched off mid-stream).
    pub fn reset(&mut self) {
        self.phase = Phase::Ground;
        self.payload.clear();
    }

    /// Feeds one chunk; returns every status completed inside it, in order.
    pub fn feed(&mut self, chunk: &[u8]) -> Vec<ProgramStatus> {
        let mut found = Vec::new();
        for &b in chunk {
            self.step(b, &mut found);
        }
        found
    }

    fn finish(&mut self, found: &mut Vec<ProgramStatus>) {
        if let Some(status) = parse_payload(&self.payload) {
            found.push(status);
        }
        self.payload.clear();
        self.phase = Phase::Ground;
    }

    fn step(&mut self, b: u8, found: &mut Vec<ProgramStatus>) {
        match self.phase {
            Phase::Ground => {
                if b == ESC {
                    self.phase = Phase::Esc;
                }
            }
            Phase::Esc => {
                self.phase = match b {
                    b']' => Phase::Prefix { matched: 0 },
                    ESC => Phase::Esc,
                    _ => Phase::Ground,
                };
            }
            Phase::Prefix { matched } => {
                if b == PREFIX[matched] {
                    self.phase = if matched + 1 == PREFIX.len() {
                        self.payload.clear();
                        Phase::Payload
                    } else {
                        Phase::Prefix { matched: matched + 1 }
                    };
                } else if b == BEL {
                    self.phase = Phase::Ground;
                } else if b == ESC {
                    self.phase = Phase::SkipEsc;
                } else {
                    self.phase = Phase::Skip;
                }
            }
            Phase::Payload => match b {
                BEL => self.finish(found),
                ESC => self.phase = Phase::PayloadEsc,
                _ => {
                    if self.payload.len() >= MAX_PAYLOAD_BYTES {
                        self.payload.clear();
                        self.phase = Phase::Skip;
                    } else {
                        self.payload.push(b);
                    }
                }
            },
            Phase::PayloadEsc => {
                if b == b'\\' {
                    self.finish(found);
                } else {
                    // An ESC inside the payload that is not ST aborts the sequence.
                    self.payload.clear();
                    self.phase = match b {
                        b']' => Phase::Prefix { matched: 0 },
                        // ESC ESC: the second one may start the next sequence.
                        ESC => Phase::Esc,
                        _ => Phase::Ground,
                    };
                }
            }
            Phase::Skip => match b {
                BEL => self.phase = Phase::Ground,
                ESC => self.phase = Phase::SkipEsc,
                _ => {}
            },
            Phase::SkipEsc => {
                self.phase = match b {
                    b'\\' => Phase::Ground,
                    b']' => Phase::Prefix { matched: 0 },
                    ESC => Phase::SkipEsc,
                    _ => Phase::Skip,
                };
            }
        }
    }
}

/// `key=value` pairs separated by `:`; only `state` and `app` are read. `None` when the payload
/// carries no usable `state` (an unknown state value is ignored, an empty one clears).
fn parse_payload(payload: &[u8]) -> Option<ProgramStatus> {
    let text = std::str::from_utf8(payload).ok()?;
    let mut state: Option<Option<ProgramState>> = None;
    let mut app = None;
    for pair in text.split(':') {
        let Some((key, value)) = pair.split_once('=') else { continue };
        match key.trim().to_ascii_lowercase().as_str() {
            "state" => {
                let value = value.trim();
                state = if value.is_empty() {
                    Some(None)
                } else {
                    Some(Some(ProgramState::parse(value)?))
                };
            }
            "app" => app = sanitize_label(value),
            _ => {}
        }
    }
    Some(ProgramStatus { state: state?, app })
}

/// A label for the pane header: printable characters only, trimmed, at most 32 characters.
pub fn sanitize_label(raw: &str) -> Option<String> {
    let cleaned: String = raw.chars().filter(|c| !c.is_control()).collect();
    let label: String = cleaned.trim().chars().take(MAX_LABEL_CHARS).collect();
    let label = label.trim().to_string();
    (!label.is_empty()).then_some(label)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn osc(payload: &str) -> Vec<u8> {
        let mut v = vec![ESC, b']'];
        v.extend_from_slice(b"7501;");
        v.extend_from_slice(payload.as_bytes());
        v.push(BEL);
        v
    }

    fn scan(bytes: &[u8]) -> Vec<ProgramStatus> {
        ProgramStatusScanner::new().feed(bytes)
    }

    fn st(state: ProgramState, app: Option<&str>) -> ProgramStatus {
        ProgramStatus { state: Some(state), app: app.map(str::to_string) }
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
        input.extend_from_slice(b"\x1b]7501;state=done\x1b\\tail");
        for split in 0..=input.len() {
            let mut scanner = ProgramStatusScanner::new();
            let mut got = scanner.feed(&input[..split]);
            got.extend(scanner.feed(&input[split..]));
            assert_eq!(
                got,
                vec![st(ProgramState::Blocked, Some("Deploy")), st(ProgramState::Done, None)],
                "split at {split}"
            );
        }
    }

    #[test]
    fn works_one_byte_at_a_time() {
        let mut scanner = ProgramStatusScanner::new();
        let mut got = Vec::new();
        for b in osc("state=working") {
            got.extend(scanner.feed(&[b]));
        }
        assert_eq!(got, vec![st(ProgramState::Working, None)]);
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
    fn overlong_payload_is_discarded_and_scanner_recovers() {
        let long = format!("state=working:app={}", "a".repeat(MAX_PAYLOAD_BYTES));
        let mut input = osc(&long);
        input.extend(osc("state=idle"));
        assert_eq!(scan(&input), vec![st(ProgramState::Idle, None)]);
    }

    #[test]
    fn payload_at_the_cap_is_accepted() {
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
        input.extend_from_slice(b"\x1b]7;file:///c/x\x1b\\");
        input.extend_from_slice(b"\x1b]75012;state=done\x07");
        input.extend_from_slice(b"\x1b]7500;state=done\x07");
        input.extend(osc("state=idle"));
        assert_eq!(scan(&input), vec![st(ProgramState::Idle, None)]);
    }

    #[test]
    fn garbage_and_truncated_input_never_report() {
        assert!(scan(b"\x1b").is_empty());
        assert!(scan(b"\x1b]").is_empty());
        assert!(scan(b"\x1b]7501").is_empty());
        assert!(scan(b"\x1b]7501;state=done").is_empty()); // never terminated
        assert!(scan(b"\x1b[31mred\x1b[0m 7501;state=done\x07").is_empty());
        assert!(scan(&[0xff, 0xfe, ESC, b']', 0x80]).is_empty());
        let mut bad_utf8 = b"\x1b]7501;state=done:app=".to_vec();
        bad_utf8.extend_from_slice(&[0xff, 0xfe, BEL]);
        assert!(scan(&bad_utf8).is_empty());
    }

    #[test]
    fn esc_inside_payload_aborts_and_a_new_osc_still_works() {
        let mut input = b"\x1b]7501;state=wor\x1b]7501;state=done\x07".to_vec();
        input.extend_from_slice(b"\x1b]7501;state=idle\x1b[0m\x07");
        // First is aborted by the nested OSC (which then completes); the second is aborted by CSI.
        assert_eq!(scan(&input), vec![st(ProgramState::Done, None)]);
    }

    #[test]
    fn app_label_is_sanitized() {
        assert_eq!(sanitize_label("  Build \t"), Some("Build".to_string()));
        assert_eq!(sanitize_label("a\u{1b}b\u{7}c"), Some("abc".to_string()));
        assert_eq!(sanitize_label("   "), None);
        assert_eq!(sanitize_label(&"x".repeat(100)).map(|s| s.chars().count()), Some(MAX_LABEL_CHARS));
        assert_eq!(sanitize_label(&"é".repeat(40)).map(|s| s.chars().count()), Some(MAX_LABEL_CHARS));
    }

    #[test]
    fn app_alone_with_state_clear_keeps_the_label_out() {
        let got = scan(&osc("state=:app=Zed"));
        assert_eq!(got, vec![ProgramStatus { state: None, app: Some("Zed".to_string()) }]);
    }
}
