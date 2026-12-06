//! The helper CLI an AI agent runs inside a Kotilo pane (`<exePrefix>-cli`): argument
//! parsing by hand (cold start matters, no clap), one JSON line to the app's CLI endpoint,
//! one JSON line back, printed for the agent that reads it. See `help_text` for the manual.
//! Platform-specific connect code lives in [`platform`].

use std::io::{self, Write};

use agenthub_proto::cli::{
    code, decode_response, encode_request, CliCommand, CliRequest, CliResponse, HelperInfo, DEFAULT_READ_LINES,
    DEFAULT_WAIT_SECS, MAX_READ_LINES,
};

pub mod platform;

/// What a successful reply looks like on stdout.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum View {
    /// The reply's message.
    Message,
    /// `ls`: an aligned table of helpers.
    Table,
    /// `read`: the terminal text, untouched.
    Raw,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Action {
    Help,
    Request(CliCommand, View),
}

/// The executable's name as the agent types it (`kotilo-cli` for the current brand).
pub fn exe_name() -> String {
    format!("{}-cli", agenthub_proto::brand::EXE_PREFIX)
}

/// Positionals, `(flag, value)` pairs and the bool flags seen, from [`split`].
type Split<'a> = (Vec<&'a str>, Vec<(&'static str, &'a str)>, Vec<&'static str>);

/// Splits `args` (without the program name) into flag values and positionals. `value_flags`
/// take a value (`--name x` or `--name=x`), `bool_flags` do not; `--` ends flag parsing.
fn split<'a>(
    args: &'a [String],
    value_flags: &[&'static str],
    bool_flags: &[&'static str],
) -> Result<Split<'a>, String> {
    let mut positional = Vec::new();
    let mut values = Vec::new();
    let mut bools = Vec::new();
    let mut iter = args.iter().map(String::as_str);
    while let Some(arg) = iter.next() {
        if arg == "--" {
            positional.extend(iter.by_ref());
            break;
        }
        let Some(flag) = arg.strip_prefix("--") else {
            positional.push(arg);
            continue;
        };
        let (name, inline) = match flag.split_once('=') {
            Some((name, value)) => (name, Some(value)),
            None => (flag, None),
        };
        if let Some(known) = value_flags.iter().find(|f| **f == name) {
            let value = match inline {
                Some(v) => v,
                None => iter.next().ok_or_else(|| format!("--{known} needs a value"))?,
            };
            values.push((*known, value));
        } else if let Some(known) = bool_flags.iter().find(|f| **f == name) {
            if inline.is_some() {
                return Err(format!("--{known} takes no value"));
            }
            bools.push(*known);
        } else {
            return Err(format!("unknown option --{name}"));
        }
    }
    Ok((positional, values, bools))
}

fn flag<'a>(values: &[(&'static str, &'a str)], name: &str) -> Option<&'a str> {
    values.iter().rev().find(|(n, _)| *n == name).map(|(_, v)| *v)
}

fn number(name: &str, text: &str) -> Result<u32, String> {
    text.parse::<u32>().map_err(|_| format!("--{name} needs a whole number, got '{text}'"))
}

/// Parses the arguments after the program name. The error is a one-line usage message.
pub fn parse(args: &[String]) -> Result<Action, String> {
    let Some((command, rest)) = args.split_first() else {
        return Ok(Action::Help);
    };
    match command.as_str() {
        "help" | "--help" | "-h" => Ok(Action::Help),
        "run" => {
            let (pos, values, _) = split(rest, &["name", "task"], &[])?;
            let [agent] = pos[..] else {
                return Err("run needs exactly one agent id: run <agent> [--name N] [--task TEXT]".into());
            };
            Ok(Action::Request(
                CliCommand::Run {
                    agent: agent.to_string(),
                    name: flag(&values, "name").map(str::to_string),
                    task: flag(&values, "task").map(str::to_string),
                },
                View::Message,
            ))
        }
        "send" => {
            let (pos, _, bools) = split(rest, &[], &["force"])?;
            let Some((target, words)) = pos.split_first().filter(|(_, w)| !w.is_empty()) else {
                return Err("send needs a target and text: send <name|parent> <text> [--force]".into());
            };
            Ok(Action::Request(
                CliCommand::Send { target: target.to_string(), text: words.join(" "), force: bools.contains(&"force") },
                View::Message,
            ))
        }
        "wait" => {
            let (pos, values, _) = split(rest, &["timeout"], &[])?;
            let [target] = pos[..] else {
                return Err("wait needs exactly one helper name: wait <name> [--timeout SECS]".into());
            };
            let timeout_secs = match flag(&values, "timeout") {
                Some(t) => number("timeout", t)?,
                None => DEFAULT_WAIT_SECS,
            };
            Ok(Action::Request(CliCommand::Wait { target: target.to_string(), timeout_secs }, View::Message))
        }
        "read" => {
            let (pos, values, _) = split(rest, &["lines"], &[])?;
            let [target] = pos[..] else {
                return Err("read needs exactly one helper name: read <name> [--lines N]".into());
            };
            let lines = match flag(&values, "lines") {
                Some(l) => number("lines", l)?,
                None => DEFAULT_READ_LINES,
            };
            if lines == 0 {
                return Err("--lines must be at least 1".into());
            }
            Ok(Action::Request(CliCommand::Read { target: target.to_string(), lines: lines.min(MAX_READ_LINES) }, View::Raw))
        }
        "ls" => {
            let (pos, _, _) = split(rest, &[], &[])?;
            if !pos.is_empty() {
                return Err("ls takes no arguments".into());
            }
            Ok(Action::Request(CliCommand::Ls, View::Table))
        }
        other => Err(format!("unknown command '{other}' (try: run, send, wait, read, ls, help)")),
    }
}

/// How long the process may wait for the app before giving up (a backstop behind the app's
/// own timeouts): the `wait` timeout plus slack, otherwise a minute.
pub fn watchdog_secs(args: &[String]) -> u64 {
    match parse(args) {
        Ok(Action::Request(CliCommand::Wait { timeout_secs, .. }, _)) => u64::from(timeout_secs) + 30,
        // `run --task` waits for the helper to come up before typing the task.
        Ok(Action::Request(CliCommand::Run { .. }, _)) => 90,
        _ => 60,
    }
}

/// The manual `help` prints. Written for the AI agent that runs it.
pub fn help_text() -> String {
    let exe = exe_name();
    let product = agenthub_proto::brand::NAME;
    format!(
        "{exe} - start other AI agents as helpers inside {product}, and talk to them.\n\
\n\
You are running in a {product} terminal pane. A helper is another agent {product} starts in\n\
a new tab next to yours. The user can see it and take over at any time. You can give a\n\
helper work, wait for it to finish and read what it did.\n\
\n\
COMMANDS\n\
  {exe} run <agent> [--name N] [--task TEXT]\n\
      Start a helper. <agent> is the id of an agent defined in {product} (for example\n\
      codex, gemini, claude-code); nothing else can be started. --name picks the helper's\n\
      name (lowercase letters, digits, - and _; default: the agent id). --task types TEXT\n\
      into the helper as its first prompt once it is ready.\n\
  {exe} send <name|parent> <text> [--force]\n\
      Type text into a helper's prompt and press Enter. 'parent' is the agent that\n\
      started you; your text is then prefixed with \"[helper <your name>] \". If the target\n\
      is waiting for the user (exit code 2) nothing is typed unless you pass --force.\n\
  {exe} wait <name> [--timeout SECS]\n\
      Block until the helper has finished the work you sent it (default {wait} s).\n\
  {exe} read <name> [--lines N]\n\
      Print the last N lines of the helper's terminal (default {read}, at most {max}).\n\
  {exe} ls\n\
      List your helpers with their state.\n\
\n\
EXAMPLE\n\
  {exe} run codex --task \"review my diff; when done run: {exe} send parent '<summary>'\"\n\
  {exe} wait codex\n\
  {exe} read codex\n\
\n\
Helpers are yours alone: you only see and reach helpers you started, plus your own parent.\n\
Text you send or read is never stored by {product}.\n\
\n\
EXIT CODES\n\
  0    ok (for wait: the helper is done)\n\
  1    error (the message says what)\n\
  2    the helper is blocked and needs the user (a permission or a question)\n\
  3    the helper exited\n\
  4    the helper reports no state, so wait cannot tell when it is done: use read\n\
  64   usage error\n\
  124  wait timed out; the helper keeps running, wait again or read\n",
        wait = DEFAULT_WAIT_SECS,
        read = DEFAULT_READ_LINES,
        max = MAX_READ_LINES,
    )
}

/// Formats `ls` rows as an aligned table.
pub fn format_table(rows: &[HelperInfo]) -> String {
    if rows.is_empty() {
        return format!("No helpers. Start one with: {} run <agent>\n", exe_name());
    }
    let width = |header: &str, f: fn(&HelperInfo) -> &str| rows.iter().map(|r| f(r).chars().count()).chain([header.len()]).max().unwrap_or(0);
    let (w_name, w_agent) = (width("NAME", |r| &r.name), width("AGENT", |r| &r.agent));
    let mut out = format!("{:<w_name$}  {:<w_agent$}  STATE\n", "NAME", "AGENT");
    for r in rows {
        out.push_str(&format!("{:<w_name$}  {:<w_agent$}  {}\n", r.name, r.agent, r.state));
    }
    out
}

/// What a reply prints: `(stdout, stderr)`. A failed reply prints its message on stderr.
pub fn render(view: View, resp: &CliResponse) -> (String, String) {
    if !resp.ok {
        let text = resp.message.clone().unwrap_or_else(|| format!("failed (code {})", resp.code));
        return (String::new(), format!("{text}\n"));
    }
    let with_newline = |mut s: String| {
        if !s.ends_with('\n') {
            s.push('\n');
        }
        s
    };
    match view {
        View::Table => {
            let rows: Vec<HelperInfo> = resp.data.clone().and_then(|d| serde_json::from_value(d).ok()).unwrap_or_default();
            (format_table(&rows), String::new())
        }
        View::Raw => {
            let text = resp.data.as_ref().and_then(|d| d.as_str()).map(str::to_string).or_else(|| resp.message.clone()).unwrap_or_default();
            (with_newline(text), String::new())
        }
        View::Message => (resp.message.clone().map(with_newline).unwrap_or_default(), String::new()),
    }
}

/// Sends one request line and returns the reply line.
pub type Transport<'a> = &'a dyn Fn(&str, &[u8]) -> io::Result<String>;

/// Runs the CLI: returns the process exit code. `args` exclude the program name; `env` reads
/// environment variables; `transport` is [`platform::exchange`] in the binary.
pub fn run(args: &[String], env: &dyn Fn(&str) -> Option<String>, transport: Transport<'_>, out: &mut dyn Write, err: &mut dyn Write) -> i32 {
    let (cmd, view) = match parse(args) {
        Ok(Action::Help) => {
            let _ = out.write_all(help_text().as_bytes());
            return code::OK;
        }
        Ok(Action::Request(cmd, view)) => (cmd, view),
        Err(message) => {
            let _ = writeln!(err, "{}: {message}\nRun '{} help' for the manual.", exe_name(), exe_name());
            return code::USAGE;
        }
    };
    let Some(endpoint) = env(agenthub_proto::AGENTHUB_CLI_ENDPOINT).filter(|e| !e.is_empty()) else {
        let _ = writeln!(
            err,
            "{}: not running inside a {} terminal pane ({} is not set). This tool only works in a pane {} started.",
            exe_name(),
            agenthub_proto::brand::NAME,
            agenthub_proto::AGENTHUB_CLI_ENDPOINT,
            agenthub_proto::brand::NAME
        );
        return code::ERROR;
    };
    let pane_id = env(agenthub_proto::ENV_PANE_ID).filter(|p| !p.is_empty());
    let line = encode_request(&CliRequest::new(pane_id, cmd));
    // The app rejects a longer line anyway; say so before connecting.
    if line.len() > agenthub_proto::cli::MAX_REQUEST_BYTES {
        let _ = writeln!(err, "{}: request too large (limit {} KiB)", exe_name(), agenthub_proto::cli::MAX_REQUEST_BYTES / 1024);
        return code::USAGE;
    }
    let reply = match transport(&endpoint, &line) {
        Ok(reply) => reply,
        Err(e) => {
            let _ = writeln!(err, "{}: cannot reach {} ({e}). Is the app running?", exe_name(), agenthub_proto::brand::NAME);
            return code::ERROR;
        }
    };
    let Ok(resp) = decode_response(reply.as_bytes()) else {
        let _ = writeln!(err, "{}: unexpected reply from {}", exe_name(), agenthub_proto::brand::NAME);
        return code::ERROR;
    };
    let (stdout, stderr) = render(view, &resp);
    let _ = out.write_all(stdout.as_bytes());
    let _ = err.write_all(stderr.as_bytes());
    resp.code
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(text: &str) -> Vec<String> {
        text.split_whitespace().map(String::from).collect()
    }

    fn cmd(parts: &[&str]) -> CliCommand {
        let a: Vec<String> = parts.iter().map(|s| s.to_string()).collect();
        match parse(&a) {
            Ok(Action::Request(c, _)) => c,
            other => panic!("{other:?}"),
        }
    }

    #[test]
    fn no_arguments_and_help_forms_print_the_manual() {
        for a in [vec![], args("help"), args("--help"), args("-h")] {
            assert_eq!(parse(&a), Ok(Action::Help));
        }
    }

    #[test]
    fn run_parses_agent_name_and_task() {
        assert_eq!(cmd(&["run", "codex"]), CliCommand::Run { agent: "codex".into(), name: None, task: None });
        assert_eq!(
            cmd(&["run", "codex", "--name", "rev", "--task", "review the diff"]),
            CliCommand::Run { agent: "codex".into(), name: Some("rev".into()), task: Some("review the diff".into()) }
        );
        assert_eq!(
            cmd(&["run", "--task=a b", "gemini"]),
            CliCommand::Run { agent: "gemini".into(), name: None, task: Some("a b".into()) }
        );
        assert!(parse(&args("run")).is_err());
        assert!(parse(&args("run a b")).is_err());
        assert!(parse(&args("run a --name")).unwrap_err().contains("needs a value"));
    }

    #[test]
    fn send_joins_words_and_knows_force() {
        assert_eq!(
            cmd(&["send", "parent", "all", "done"]),
            CliCommand::Send { target: "parent".into(), text: "all done".into(), force: false }
        );
        assert_eq!(
            cmd(&["send", "codex", "--force", "go"]),
            CliCommand::Send { target: "codex".into(), text: "go".into(), force: true }
        );
        // After `--` everything is text, even something that looks like a flag.
        assert_eq!(
            cmd(&["send", "codex", "--", "--force", "x"]),
            CliCommand::Send { target: "codex".into(), text: "--force x".into(), force: false }
        );
        assert!(parse(&args("send codex")).is_err());
        assert!(parse(&args("send")).is_err());
    }

    #[test]
    fn wait_and_read_apply_defaults_and_limits() {
        assert_eq!(cmd(&["wait", "x"]), CliCommand::Wait { target: "x".into(), timeout_secs: 100 });
        assert_eq!(cmd(&["wait", "x", "--timeout", "7"]), CliCommand::Wait { target: "x".into(), timeout_secs: 7 });
        assert!(parse(&args("wait x --timeout soon")).unwrap_err().contains("whole number"));
        assert_eq!(cmd(&["read", "x"]), CliCommand::Read { target: "x".into(), lines: 40 });
        assert_eq!(cmd(&["read", "x", "--lines", "5000"]), CliCommand::Read { target: "x".into(), lines: 1000 });
        assert!(parse(&args("read x --lines 0")).is_err());
    }

    #[test]
    fn ls_and_unknown_input_are_validated() {
        assert_eq!(cmd(&["ls"]), CliCommand::Ls);
        assert!(parse(&args("ls extra")).is_err());
        assert!(parse(&args("bogus")).unwrap_err().contains("unknown command"));
        assert!(parse(&args("ls --all")).unwrap_err().contains("unknown option"));
        assert!(parse(&args("send a b --force=1")).is_err());
    }

    #[test]
    fn watchdog_outlasts_the_wait_timeout() {
        assert_eq!(watchdog_secs(&args("wait x --timeout 100")), 130);
        assert_eq!(watchdog_secs(&args("ls")), 60);
        assert_eq!(watchdog_secs(&args("nonsense")), 60);
    }

    #[test]
    fn help_names_the_brand_exe_and_the_example_flow() {
        let help = help_text();
        let exe = exe_name();
        assert!(help.contains(&format!("{exe} run codex --task")));
        assert!(help.contains(&format!("{exe} wait codex")));
        assert!(help.contains(&format!("{exe} read codex")));
        assert!(help.contains("EXIT CODES") && help.contains("124"));
        assert!(help.contains("nothing else can be started"));
    }

    #[test]
    fn table_aligns_columns() {
        let rows = vec![
            HelperInfo { name: "codex".into(), agent: "codex".into(), state: "working".into() },
            HelperInfo { name: "reviewer-2".into(), agent: "gemini".into(), state: "idle".into() },
        ];
        let table = format_table(&rows);
        let lines: Vec<&str> = table.lines().collect();
        assert_eq!(lines[0], "NAME        AGENT   STATE");
        assert_eq!(lines[1], "codex       codex   working");
        assert_eq!(lines[2], "reviewer-2  gemini  idle");
        assert!(format_table(&[]).starts_with("No helpers."));
    }

    #[test]
    fn render_prints_ok_on_stdout_and_failures_on_stderr() {
        let (out, err) = render(View::Message, &CliResponse::ok("started"));
        assert_eq!((out.as_str(), err.as_str()), ("started\n", ""));
        let (out, err) = render(View::Message, &CliResponse::fail(code::BLOCKED, "blocked"));
        assert_eq!((out.as_str(), err.as_str()), ("", "blocked\n"));
        let (out, _) = render(View::Raw, &CliResponse::ok_data(serde_json::json!("line1\nline2")));
        assert_eq!(out, "line1\nline2\n");
        let (out, _) = render(View::Raw, &CliResponse::ok_data(serde_json::json!("done\n")));
        assert_eq!(out, "done\n");
        let rows = serde_json::json!([{"name":"a","agent":"codex","state":"idle"}]);
        let (out, _) = render(View::Table, &CliResponse::ok_data(rows));
        assert!(out.starts_with("NAME") && out.contains("idle"));
    }

    fn env_with(endpoint: bool) -> impl Fn(&str) -> Option<String> {
        move |k: &str| match k {
            "AGENTHUB_CLI_ENDPOINT" if endpoint => Some("ep".to_string()),
            "AGENTHUB_PANE_ID" => Some("pane-9".to_string()),
            _ => None,
        }
    }

    fn run_with(a: &str, endpoint: bool, transport: Transport<'_>) -> (i32, String, String) {
        let (mut out, mut err) = (Vec::new(), Vec::new());
        let code = run(&args(a), &env_with(endpoint), transport, &mut out, &mut err);
        (code, String::from_utf8(out).unwrap(), String::from_utf8(err).unwrap())
    }

    #[test]
    fn outside_a_pane_is_a_clear_error_but_help_still_works() {
        let never = |_: &str, _: &[u8]| -> io::Result<String> { panic!("must not connect") };
        let (code, out, err) = run_with("ls", false, &never);
        assert_eq!(code, 1);
        assert!(out.is_empty() && err.contains("not running inside"));
        let (code, out, _) = run_with("help", false, &never);
        assert_eq!(code, 0);
        assert!(out.contains("EXIT CODES"));
        let (code, _, err) = run_with("run", true, &never);
        assert_eq!(code, 64);
        assert!(err.contains("run needs"));
    }

    #[test]
    fn a_round_trip_sends_the_request_line_and_exits_with_the_reply_code() {
        let seen = std::cell::RefCell::new(String::new());
        let transport = |endpoint: &str, line: &[u8]| -> io::Result<String> {
            *seen.borrow_mut() = format!("{endpoint}|{}", String::from_utf8_lossy(line));
            Ok(r#"{"ok":false,"code":2,"message":"helper is blocked","data":null}"#.to_string())
        };
        let (code, out, err) = run_with("wait codex --timeout 5", true, &transport);
        assert_eq!((code, out.as_str(), err.as_str()), (2, "", "helper is blocked\n"));
        let seen = seen.borrow();
        assert!(seen.starts_with("ep|"));
        assert!(seen.contains(r#""paneId":"pane-9""#) && seen.contains(r#""timeoutSecs":5"#) && seen.ends_with('\n'));
    }

    #[test]
    fn transport_failures_and_garbage_replies_exit_1() {
        let down = |_: &str, _: &[u8]| -> io::Result<String> { Err(io::Error::other("refused")) };
        let (code, _, err) = run_with("ls", true, &down);
        assert_eq!(code, 1);
        assert!(err.contains("cannot reach") && err.contains("refused"));
        let garbage = |_: &str, _: &[u8]| -> io::Result<String> { Ok("<html>".to_string()) };
        let (code, _, err) = run_with("ls", true, &garbage);
        assert_eq!(code, 1);
        assert!(err.contains("unexpected reply"));
    }

    #[test]
    fn an_oversized_request_is_refused_before_connecting() {
        let never = |_: &str, _: &[u8]| -> io::Result<String> { panic!("must not connect") };
        let big = "x".repeat(agenthub_proto::cli::MAX_REQUEST_BYTES);
        let (code, _, err) = run_with(&format!("send codex {big}"), true, &never);
        assert_eq!(code, 64);
        assert!(err.contains("request too large"));
    }
}
