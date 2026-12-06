//! OS-specific pieces of the helper CLI (AGENTS.md rule 7): connecting to the desktop app's
//! CLI endpoint (named pipe / Unix socket) and the one-line exchange over it.

#[cfg(windows)]
mod windows;
#[cfg(windows)]
pub use self::windows::exchange;

#[cfg(not(windows))]
mod other;
#[cfg(not(windows))]
pub use self::other::exchange;
