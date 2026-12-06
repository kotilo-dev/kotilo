//! Thin binary shell around [`agenthub_cli::run`]. Only the process-level side effects live
//! here: reading the real argv/environment, a watchdog thread that gives up if the app never
//! answers, and the exit code.

use std::time::Duration;

fn main() {
    let args: Vec<String> = std::env::args_os().skip(1).map(|a| a.to_string_lossy().into_owned()).collect();

    let limit = agenthub_cli::watchdog_secs(&args);
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(limit));
        eprintln!("{}: no answer from the app", agenthub_cli::exe_name());
        std::process::exit(1);
    });

    let env = |k: &str| std::env::var(k).ok();
    let transport = |endpoint: &str, line: &[u8]| agenthub_cli::platform::exchange(endpoint, line);
    let code = agenthub_cli::run(&args, &env, &transport, &mut std::io::stdout().lock(), &mut std::io::stderr().lock());
    std::process::exit(code);
}
