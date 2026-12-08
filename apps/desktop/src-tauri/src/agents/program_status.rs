//! D-086: OSC 7501 program status. A program running in a pane reports what it is doing with
//! `ESC ] 7501 ; state=working : app=My tool BEL` (BEL or `ESC \` terminated). The streaming
//! scanner that finds these sequences in the raw PTY output is `crate::pty::osc` (D-090: it also
//! reads the shell's working directory); this module decodes a payload.

/// Longest accepted payload (the bytes between `7501;` and the terminator).
pub const MAX_PAYLOAD_BYTES: usize = 256;
/// Longest `app` label, in characters.
pub const MAX_LABEL_CHARS: usize = 32;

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

/// `key=value` pairs separated by `:`; only `state` and `app` are read. `None` when the payload
/// carries no usable `state` (an unknown state value is ignored, an empty one clears).
pub(crate) fn parse_payload(payload: &[u8]) -> Option<ProgramStatus> {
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

    #[test]
    fn app_label_is_sanitized() {
        assert_eq!(sanitize_label("  Build \t"), Some("Build".to_string()));
        assert_eq!(sanitize_label("a\u{1b}b\u{7}c"), Some("abc".to_string()));
        assert_eq!(sanitize_label("   "), None);
        assert_eq!(sanitize_label(&"x".repeat(100)).map(|s| s.chars().count()), Some(MAX_LABEL_CHARS));
        assert_eq!(sanitize_label(&"é".repeat(40)).map(|s| s.chars().count()), Some(MAX_LABEL_CHARS));
    }
}
