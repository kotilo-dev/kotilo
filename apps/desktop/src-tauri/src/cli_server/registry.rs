//! The helper registry: which pane started which helper, unique names, and the one
//! authorization rule (a caller reaches its own helpers, and `send` also its parent). Pure
//! data and functions, no I/O.

use std::collections::HashSet;

use agenthub_proto::cli::code;

/// An agent may run this many helpers at once (a runaway-loop guard, not a product limit).
pub const MAX_HELPERS_PER_PARENT: usize = 8;
/// Helper names are `[a-z][a-z0-9_-]{0,31}`.
pub const NAME_MAX: usize = 32;

/// The word that always means "the agent that started me" in a target.
pub const PARENT: &str = "parent";

#[derive(Debug, Clone, PartialEq)]
pub struct Helper {
    pub pane_id: String,
    /// `None` once the parent pane died.
    pub parent_pane_id: Option<String>,
    pub name: String,
    pub workspace_id: String,
    pub agent_id: String,
    pub started_ms: u64,
    /// When something was last typed into the helper through `send`/`--task`; `0` = never.
    pub last_send_ms: u64,
    /// The observer saw the helper working since `last_send_ms` (an `Idle` record only means
    /// "done" for a helper that worked after the send).
    pub worked_since_send: bool,
    /// The helper's pane died; the entry stays so `wait` can answer "exited".
    pub gone: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Denied {
    pub code: i32,
    pub message: String,
}

impl Denied {
    fn error(message: impl Into<String>) -> Self {
        Self { code: code::ERROR, message: message.into() }
    }
}

/// What an authorized target resolves to.
#[derive(Debug, Clone, PartialEq)]
pub enum Target {
    Helper(Helper),
    /// The caller's parent pane; `from` is the caller's own helper name (the send prefix).
    Parent { pane_id: String, from: String },
}

/// `[a-z][a-z0-9_-]{0,31}`, and not the reserved word `parent`.
pub fn valid_name(name: &str) -> bool {
    let mut chars = name.chars();
    chars.next().is_some_and(|c| c.is_ascii_lowercase())
        && name.len() <= NAME_MAX
        && chars.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-' || c == '_')
        && name != PARENT
}

/// The `n`-th default name for an agent id: the id itself, then `-2`, `-3`, ... (agent ids may
/// start with a digit, which a helper name may not).
pub fn default_name(agent_id: &str, n: u32) -> String {
    let mut base: String = agent_id
        .to_ascii_lowercase()
        .chars()
        .map(|c| if c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-' || c == '_' { c } else { '-' })
        .collect();
    if !base.starts_with(|c: char| c.is_ascii_lowercase()) {
        base.insert(0, 'h');
    }
    let suffix = if n <= 1 { String::new() } else { format!("-{n}") };
    base.truncate(NAME_MAX - suffix.len());
    format!("{base}{suffix}")
}

#[derive(Debug, Default)]
pub struct HelperRegistry {
    helpers: Vec<Helper>,
    /// Names claimed by a `run` still waiting for its window reply `(parent pane, name)`.
    reserved: Vec<(String, String)>,
}

impl HelperRegistry {
    /// A name is taken by a live helper or a pending run; an exited helper's name is free again.
    fn taken(&self, parent: &str, name: &str) -> bool {
        self.helpers.iter().any(|h| !h.gone && h.parent_pane_id.as_deref() == Some(parent) && h.name == name)
            || self.reserved.iter().any(|(p, n)| p == parent && n == name)
    }

    /// Picks the name for a new helper of `parent` and holds it until [`HelperRegistry::add`]
    /// or [`HelperRegistry::release`]. A requested name must be valid and free; without one
    /// the agent id (then `-2`, `-3`, ...) is used.
    pub fn reserve_name(&mut self, parent: &str, requested: Option<&str>, agent_id: &str) -> Result<String, String> {
        if self.own(parent).iter().filter(|h| !h.gone).count() + self.reserved.iter().filter(|(p, _)| p == parent).count()
            >= MAX_HELPERS_PER_PARENT
        {
            return Err(format!("at most {MAX_HELPERS_PER_PARENT} helpers at once; close one first"));
        }
        let name = match requested {
            Some(name) => {
                if !valid_name(name) {
                    return Err(format!(
                        "invalid helper name '{name}': use lowercase letters, digits, '-' or '_', start with a letter, at most {NAME_MAX} characters (and not '{PARENT}')"
                    ));
                }
                if self.taken(parent, name) {
                    return Err(format!("you already have a helper named '{name}'"));
                }
                name.to_string()
            }
            None => (1..=1000)
                .map(|n| default_name(agent_id, n))
                .find(|candidate| !self.taken(parent, candidate))
                .ok_or_else(|| "no free helper name".to_string())?,
        };
        // Reusing the name of an exited helper replaces its entry.
        self.helpers.retain(|h| !(h.gone && h.parent_pane_id.as_deref() == Some(parent) && h.name == name));
        self.reserved.push((parent.to_string(), name.clone()));
        Ok(name)
    }

    /// Gives a reserved name back (the helper never started).
    pub fn release(&mut self, parent: &str, name: &str) {
        self.reserved.retain(|(p, n)| !(p == parent && n == name));
    }

    /// Records a started helper (and ends its name reservation).
    pub fn add(&mut self, helper: Helper) {
        if let Some(parent) = helper.parent_pane_id.clone() {
            self.release(&parent, &helper.name);
        }
        self.helpers.push(helper);
    }

    /// Forgets the exited helpers of `parent`. Exited helpers stay listed only until one `wait`
    /// or `ls` has reported them (simpler than a timer, and nothing lingers in `ls` forever).
    pub fn drop_gone(&mut self, parent: &str) {
        self.helpers.retain(|h| !(h.gone && h.parent_pane_id.as_deref() == Some(parent)));
    }

    /// The helpers `parent` started, oldest first.
    pub fn own(&self, parent: &str) -> Vec<&Helper> {
        self.helpers.iter().filter(|h| h.parent_pane_id.as_deref() == Some(parent)).collect()
    }

    pub fn find_own(&self, parent: &str, name: &str) -> Option<&Helper> {
        self.helpers.iter().find(|h| h.parent_pane_id.as_deref() == Some(parent) && h.name == name)
    }

    pub fn by_pane(&self, pane_id: &str) -> Option<&Helper> {
        self.helpers.iter().find(|h| h.pane_id == pane_id)
    }

    pub fn all_mut(&mut self) -> impl Iterator<Item = &mut Helper> {
        self.helpers.iter_mut()
    }

    /// Marks a send to the helper in `pane_id` at `now_ms`; returns what to restore if the
    /// send fails.
    pub fn begin_send(&mut self, pane_id: &str, now_ms: u64) -> Option<(u64, bool)> {
        let helper = self.helpers.iter_mut().find(|h| h.pane_id == pane_id)?;
        let previous = (helper.last_send_ms, helper.worked_since_send);
        helper.last_send_ms = now_ms;
        helper.worked_since_send = false;
        Some(previous)
    }

    pub fn restore_send(&mut self, pane_id: &str, previous: (u64, bool)) {
        if let Some(helper) = self.helpers.iter_mut().find(|h| h.pane_id == pane_id) {
            (helper.last_send_ms, helper.worked_since_send) = previous;
        }
    }

    /// Pane deaths: a helper whose pane is gone is marked `gone` (and dropped once its parent
    /// is gone too); a helper whose parent died loses the parent link.
    pub fn reconcile(&mut self, live_panes: &HashSet<String>) {
        for helper in &mut self.helpers {
            if !live_panes.contains(&helper.pane_id) {
                helper.gone = true;
            }
            if helper.parent_pane_id.as_ref().is_some_and(|p| !live_panes.contains(p)) {
                helper.parent_pane_id = None;
            }
        }
        self.helpers.retain(|h| !(h.gone && h.parent_pane_id.is_none()));
        self.reserved.retain(|(p, _)| live_panes.contains(p));
    }
}

/// The authorization rule: `target` is one of the caller's own helpers, or (when
/// `allow_parent`) the word `parent`. Anything else, including another agent's helper,
/// answers exactly like an unknown name, so nothing leaks about other panes.
pub fn authorize(registry: &HelperRegistry, caller_pane: &str, target: &str, allow_parent: bool) -> Result<Target, Denied> {
    if target == PARENT {
        if !allow_parent {
            return Err(Denied::error("'parent' can only be used with send"));
        }
        let me = registry.by_pane(caller_pane).filter(|h| !h.gone);
        return match me.and_then(|h| h.parent_pane_id.clone().map(|p| (p, h.name.clone()))) {
            Some((pane_id, from)) => Ok(Target::Parent { pane_id, from }),
            None => Err(Denied::error("this pane has no parent (it was not started with run)")),
        };
    }
    registry
        .find_own(caller_pane, target)
        .cloned()
        .map(Target::Helper)
        .ok_or_else(|| Denied::error(format!("no helper named '{target}' (list yours with ls)")))
}

#[cfg(test)]
pub(crate) fn test_helper(pane: &str, parent: Option<&str>, name: &str) -> Helper {
    Helper {
        pane_id: pane.to_string(),
        parent_pane_id: parent.map(str::to_string),
        name: name.to_string(),
        workspace_id: "ws".to_string(),
        agent_id: "codex".to_string(),
        started_ms: 1000,
        last_send_ms: 0,
        worked_since_send: false,
        gone: false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_follow_the_pattern_and_never_collide_with_parent() {
        for ok in ["codex", "a", "rev-2", "my_helper", "a0"] {
            assert!(valid_name(ok), "{ok}");
        }
        for bad in ["", "Codex", "2fast", "-x", "a b", "parent", &"a".repeat(33), "a.b"] {
            assert!(!valid_name(bad), "{bad}");
        }
        assert!(valid_name(&"a".repeat(32)));
    }

    #[test]
    fn default_names_count_up_and_stay_valid() {
        assert_eq!(default_name("codex", 1), "codex");
        assert_eq!(default_name("codex", 2), "codex-2");
        assert_eq!(default_name("claude-code", 3), "claude-code-3");
        assert_eq!(default_name("9lives", 1), "h9lives");
        let long = default_name(&"x".repeat(60), 12);
        assert_eq!(long.len(), NAME_MAX);
        assert!(long.ends_with("-12") && valid_name(&long));
    }

    #[test]
    fn reserve_picks_unique_names_per_parent_and_includes_pending_runs() {
        let mut reg = HelperRegistry::default();
        assert_eq!(reg.reserve_name("p1", None, "codex").unwrap(), "codex");
        // Not yet added, but reserved: a concurrent run gets the next name.
        assert_eq!(reg.reserve_name("p1", None, "codex").unwrap(), "codex-2");
        // Another parent has its own namespace.
        assert_eq!(reg.reserve_name("p2", None, "codex").unwrap(), "codex");
        reg.release("p1", "codex-2");
        assert_eq!(reg.reserve_name("p1", None, "codex").unwrap(), "codex-2");
        reg.add(test_helper("h1", Some("p1"), "codex"));
        assert_eq!(reg.reserve_name("p1", None, "codex").unwrap(), "codex-3");
    }

    #[test]
    fn the_name_of_an_exited_helper_is_reusable() {
        let mut reg = HelperRegistry::default();
        reg.add(test_helper("h1", Some("p1"), "codex"));
        reg.add(test_helper("h2", Some("p1"), "rev"));
        for h in reg.all_mut() {
            h.gone = true;
        }
        assert_eq!(reg.reserve_name("p1", None, "codex").unwrap(), "codex", "default naming reuses the freed name");
        assert_eq!(reg.reserve_name("p1", Some("rev"), "codex").unwrap(), "rev");
        assert!(reg.by_pane("h1").is_none() && reg.by_pane("h2").is_none(), "the stale entries were replaced");
        assert!(reg.reserve_name("p1", Some("rev"), "codex").is_err(), "now reserved again");
    }

    #[test]
    fn drop_gone_forgets_only_that_parents_exited_helpers() {
        let mut reg = HelperRegistry::default();
        reg.add(test_helper("h1", Some("p1"), "a"));
        reg.add(test_helper("h2", Some("p1"), "b"));
        reg.add(test_helper("h3", Some("p2"), "c"));
        for h in reg.all_mut().filter(|h| h.pane_id != "h2") {
            h.gone = true;
        }
        reg.drop_gone("p1");
        assert!(reg.by_pane("h1").is_none() && reg.by_pane("h2").is_some() && reg.by_pane("h3").is_some());
    }

    #[test]
    fn an_explicit_name_must_be_valid_and_free() {
        let mut reg = HelperRegistry::default();
        reg.add(test_helper("h1", Some("p1"), "rev"));
        assert!(reg.reserve_name("p1", Some("rev"), "codex").unwrap_err().contains("already"));
        assert!(reg.reserve_name("p1", Some("Bad Name"), "codex").unwrap_err().contains("invalid"));
        assert!(reg.reserve_name("p1", Some("parent"), "codex").is_err());
        assert_eq!(reg.reserve_name("p1", Some("other"), "codex").unwrap(), "other");
    }

    #[test]
    fn the_helper_count_is_capped_per_parent() {
        let mut reg = HelperRegistry::default();
        for i in 0..MAX_HELPERS_PER_PARENT {
            let name = reg.reserve_name("p1", None, "codex").unwrap();
            reg.add(test_helper(&format!("h{i}"), Some("p1"), &name));
        }
        assert!(reg.reserve_name("p1", None, "codex").unwrap_err().contains("at most"));
        assert!(reg.reserve_name("p2", None, "codex").is_ok());
    }

    #[test]
    fn authorize_allows_own_helpers_and_the_parent_only() {
        let mut reg = HelperRegistry::default();
        reg.add(test_helper("h1", Some("boss"), "codex"));
        reg.add(test_helper("h2", Some("other"), "secret"));
        // The caller's own helper.
        assert!(matches!(authorize(&reg, "boss", "codex", false), Ok(Target::Helper(h)) if h.pane_id == "h1"));
        // Another agent's helper looks exactly like a missing one.
        let denied = authorize(&reg, "boss", "secret", true).unwrap_err();
        assert_eq!(denied.code, 1);
        assert_eq!(denied.message, "no helper named 'secret' (list yours with ls)");
        // A helper reaches its parent, with its own name as the prefix source.
        assert_eq!(
            authorize(&reg, "h1", "parent", true).unwrap(),
            Target::Parent { pane_id: "boss".into(), from: "codex".into() }
        );
        // Not a helper (a top-level pane) or an orphan has no parent.
        assert!(authorize(&reg, "boss", "parent", true).is_err());
        // `parent` is for send only.
        assert!(authorize(&reg, "h1", "parent", false).is_err());
        // A sibling cannot reach another helper by name either.
        assert!(authorize(&reg, "h1", "secret", true).is_err());
    }

    #[test]
    fn begin_send_marks_the_send_and_can_be_undone() {
        let mut reg = HelperRegistry::default();
        let mut h = test_helper("h1", Some("p"), "codex");
        h.last_send_ms = 10;
        h.worked_since_send = true;
        reg.add(h);
        let previous = reg.begin_send("h1", 500).unwrap();
        assert_eq!(previous, (10, true));
        let now = reg.by_pane("h1").unwrap();
        assert_eq!((now.last_send_ms, now.worked_since_send), (500, false));
        reg.restore_send("h1", previous);
        assert_eq!(reg.by_pane("h1").unwrap().last_send_ms, 10);
        assert!(reg.begin_send("nope", 1).is_none());
    }

    #[test]
    fn reconcile_marks_dead_helpers_and_drops_orphans() {
        let mut reg = HelperRegistry::default();
        reg.add(test_helper("h1", Some("boss"), "a"));
        reg.add(test_helper("h2", Some("boss"), "b"));
        let live: HashSet<String> = ["boss", "h2"].iter().map(|s| s.to_string()).collect();
        reg.reconcile(&live);
        assert!(reg.by_pane("h1").unwrap().gone, "kept so wait can say exited");
        assert!(!reg.by_pane("h2").unwrap().gone);
        // The parent dies: the live helper keeps running without a parent; the dead one goes.
        let live: HashSet<String> = ["h2"].iter().map(|s| s.to_string()).collect();
        reg.reconcile(&live);
        assert!(reg.by_pane("h1").is_none());
        assert_eq!(reg.by_pane("h2").unwrap().parent_pane_id, None);
        assert!(authorize(&reg, "h2", "parent", true).is_err());
    }
}

