//! `wait`'s decision, kept pure: given a helper's registry entry and the tracker's record
//! for its pane, is the helper done, blocked, gone, unreadable or still busy? Only records
//! from a hook or the program's own status report count (`trusted`); a heuristic guess does
//! not, because "no output for a while" is not "finished what you sent".

use crate::agents::AgentState;

use super::registry::{Helper, HelperRegistry};

/// A helper with no trusted record this long after it started makes `wait` answer
/// "reports no state" (exit code 4) instead of waiting for nothing.
pub const NO_STATE_AFTER_MS: u64 = 20_000;

/// The part of a tracker record `wait` needs.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AgentView {
    pub pane_id: String,
    pub state: AgentState,
    pub since_ms: u64,
    /// The record comes from a hook or the program's status report, not a heuristic.
    pub trusted: bool,
    /// An agent's record (hook or heuristic), not a program status report: those outlive
    /// the script that wrote them, so they say nothing about what runs in the tab now.
    pub agent: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Decision {
    Pending,
    /// Finished; the text is the reply message.
    Done(&'static str),
    Blocked,
    Exited,
    NoState,
}

/// Decides one `wait` poll for `helper` (`record` = its pane's tracker record, if any).
pub fn decide(helper: &Helper, record: Option<&AgentView>, pane_alive: bool, now_ms: u64) -> Decision {
    if helper.gone || !pane_alive {
        return Decision::Exited;
    }
    let Some(record) = record.filter(|r| r.trusted) else {
        return if now_ms.saturating_sub(helper.started_ms) >= NO_STATE_AFTER_MS { Decision::NoState } else { Decision::Pending };
    };
    match record.state {
        AgentState::Blocked => Decision::Blocked,
        AgentState::Done if record.since_ms > helper.last_send_ms => Decision::Done("done"),
        AgentState::Idle if helper.worked_since_send => Decision::Done("done"),
        // Nothing was ever typed in: there is no work to wait for. (The startup idle of a
        // helper that was sent something does NOT land here, `last_send_ms` is set.)
        AgentState::Idle | AgentState::Done if helper.last_send_ms == 0 => Decision::Done("idle (nothing sent yet)"),
        _ => Decision::Pending,
    }
}

/// One observer tick: a helper seen `Working` (trusted) after its last send is flagged, so a
/// later `Idle` counts as done.
pub fn observe(registry: &mut HelperRegistry, agents: &[AgentView], now_ms: u64) {
    for helper in registry.all_mut().filter(|h| !h.gone) {
        let working = agents
            .iter()
            .any(|a| a.pane_id == helper.pane_id && a.trusted && a.state == AgentState::Working);
        if working && now_ms >= helper.last_send_ms {
            helper.worked_since_send = true;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cli_server::registry::test_helper;

    fn view(state: AgentState, since_ms: u64, trusted: bool) -> AgentView {
        AgentView { pane_id: "h1".into(), state, since_ms, trusted, agent: true }
    }

    fn helper(started: u64, last_send: u64, worked: bool) -> Helper {
        let mut h = test_helper("h1", Some("boss"), "codex");
        h.started_ms = started;
        h.last_send_ms = last_send;
        h.worked_since_send = worked;
        h
    }

    #[test]
    fn a_dead_pane_or_helper_is_exited_before_anything_else() {
        let rec = view(AgentState::Done, 9000, true);
        assert_eq!(decide(&helper(0, 100, true), Some(&rec), false, 10_000), Decision::Exited);
        let mut gone = helper(0, 100, true);
        gone.gone = true;
        assert_eq!(decide(&gone, Some(&rec), true, 10_000), Decision::Exited);
    }

    #[test]
    fn blocked_wins_over_everything_else_that_is_trusted() {
        let rec = view(AgentState::Blocked, 5000, true);
        assert_eq!(decide(&helper(0, 100, true), Some(&rec), true, 6000), Decision::Blocked);
    }

    #[test]
    fn done_counts_only_when_it_is_newer_than_the_last_send() {
        let h = helper(0, 5000, false);
        assert_eq!(decide(&h, Some(&view(AgentState::Done, 4000, true)), true, 9000), Decision::Pending, "an old Done");
        assert_eq!(decide(&h, Some(&view(AgentState::Done, 6000, true)), true, 9000), Decision::Done("done"));
        assert_eq!(decide(&h, Some(&view(AgentState::Done, 5000, true)), true, 9000), Decision::Pending, "same instant is not newer");
    }

    #[test]
    fn startup_idle_does_not_count_but_idle_after_work_does() {
        // Sent at 5000, helper idle since startup, never seen working: still pending.
        let before_work = helper(0, 5000, false);
        assert_eq!(decide(&before_work, Some(&view(AgentState::Idle, 100, true)), true, 9000), Decision::Pending);
        // The observer saw it work: now Idle means it finished.
        let after_work = helper(0, 5000, true);
        assert_eq!(decide(&after_work, Some(&view(AgentState::Idle, 8000, true)), true, 9000), Decision::Done("done"));
        // Still working: pending.
        assert_eq!(decide(&after_work, Some(&view(AgentState::Working, 6000, true)), true, 9000), Decision::Pending);
    }

    #[test]
    fn nothing_sent_and_idle_answers_idle_immediately() {
        let h = helper(0, 0, false);
        assert_eq!(decide(&h, Some(&view(AgentState::Idle, 100, true)), true, 9000), Decision::Done("idle (nothing sent yet)"));
        assert_eq!(decide(&h, Some(&view(AgentState::Working, 100, true)), true, 9000), Decision::Pending);
    }

    #[test]
    fn a_heuristic_record_is_no_state_after_the_grace_period() {
        let h = helper(1000, 0, false);
        let guess = view(AgentState::Done, 9000, false);
        assert_eq!(decide(&h, Some(&guess), true, 1000 + NO_STATE_AFTER_MS - 1), Decision::Pending, "still starting up");
        assert_eq!(decide(&h, Some(&guess), true, 1000 + NO_STATE_AFTER_MS), Decision::NoState);
        assert_eq!(decide(&h, None, true, 1000 + NO_STATE_AFTER_MS), Decision::NoState);
        // A trusted record arriving in time cancels the verdict.
        let hook = view(AgentState::Idle, 2000, true);
        assert_eq!(decide(&h, Some(&hook), true, 1000 + NO_STATE_AFTER_MS), Decision::Done("idle (nothing sent yet)"));
    }

    #[test]
    fn the_observer_flags_only_trusted_working_records() {
        let mut reg = HelperRegistry::default();
        reg.add(helper(0, 100, false));
        observe(&mut reg, &[view(AgentState::Working, 200, false)], 300);
        assert!(!reg.by_pane("h1").unwrap().worked_since_send, "a heuristic guess is ignored");
        observe(&mut reg, &[view(AgentState::Idle, 200, true)], 300);
        assert!(!reg.by_pane("h1").unwrap().worked_since_send);
        observe(&mut reg, &[view(AgentState::Working, 200, true)], 300);
        assert!(reg.by_pane("h1").unwrap().worked_since_send);
    }
}
