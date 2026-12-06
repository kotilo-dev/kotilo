//! Unix: the endpoint is a Unix domain socket path.

use std::io::{self, BufRead, BufReader, Write};
use std::os::unix::net::UnixStream;

/// Sends one request line and returns the app's one reply line (without its newline).
pub fn exchange(endpoint: &str, request: &[u8]) -> io::Result<String> {
    let mut stream = UnixStream::connect(endpoint)?;
    stream.write_all(request)?;
    stream.flush()?;
    let mut reply = String::new();
    BufReader::new(stream).read_line(&mut reply)?;
    Ok(reply.trim_end().to_string())
}
