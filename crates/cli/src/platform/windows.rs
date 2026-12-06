//! Windows: the endpoint is a named pipe, opened like a file.

use std::fs::OpenOptions;
use std::io::{self, BufRead, BufReader, Write};
use std::time::{Duration, Instant};

/// `ERROR_PIPE_BUSY`: every server instance is momentarily taken.
const ERROR_PIPE_BUSY: i32 = 231;
const CONNECT_BUDGET: Duration = Duration::from_secs(5);

/// Sends one request line and returns the app's one reply line (without its newline).
/// Retries while the pipe is busy, for up to a few seconds.
pub fn exchange(endpoint: &str, request: &[u8]) -> io::Result<String> {
    let started = Instant::now();
    let pipe = loop {
        match OpenOptions::new().read(true).write(true).open(endpoint) {
            Ok(pipe) => break pipe,
            Err(err) if err.raw_os_error() == Some(ERROR_PIPE_BUSY) && started.elapsed() < CONNECT_BUDGET => {
                std::thread::sleep(Duration::from_millis(25));
            }
            Err(err) => return Err(err),
        }
    };
    let mut reader = BufReader::new(pipe);
    reader.get_mut().write_all(request)?;
    reader.get_mut().flush()?;
    let mut reply = String::new();
    reader.read_line(&mut reply)?;
    Ok(reply.trim_end().to_string())
}
