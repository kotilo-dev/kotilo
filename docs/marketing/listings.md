# Kotilo Desktop – curated lists and directories

Checked 2026-12-04 (repo then: 0 stars, created 2026-10-11). Submissions are made by the maintainer, one
at a time, after the launch posts – several lists sort by stars or require a minimum.

| # | List | Fit | How to submit | Rules that matter |
|---|---|---|---|---|
| 1 | [awesome-codex-cli](https://github.com/RoggeOhta/awesome-codex-cli) | "GUI & Desktop Apps" (already lists Tauri apps) | Issue or PR to README.md | Must relate to Codex CLI; maintained (commit < 6 months); star badge. No star minimum. Codex support is checked live. |
| 2 | [awesome-claude-code](https://github.com/hesreallyhim/awesome-claude-code) | Section to choose on the form | **Web UI issue form only** (`recommend-resource.yml`), filed by a human; never a PR or `gh` (risk of a ban) | One resource at a time; one-line plain description, no pitch, no emoji; repo ≥ 14 days with ongoing commits (met). Prefers Claude Code-specific tools; Kotilo is multi-agent, so lead with the Claude Code features (hooks, permission cards, plan limits via status line). |
| 3 | [awesome-gemini-cli](https://github.com/Piebald-AI/awesome-gemini-cli) | "Interfaces" | PR with their template, `- [Name](URL) - Description` | Self-submission fine. Their CONTRIBUTING asks to star the repo first (maintainer's choice). Gemini CLI support is built from docs and not yet checked live – say so or wait until it is. |
| 4 | [awesome-cli-coding-agents](https://github.com/bradAGI/awesome-cli-coding-agents) | "Harnesses & orchestration › Session managers & parallel runners" | PR | Inclusion rule is about agents that run code; Kotilo is a host – borderline. Sorted by stars. |
| 5 | [awesome-opencode](https://github.com/awesome-opencode/awesome-opencode) | `data/projects/` YAML | PR adding a YAML file | Tagline ≤ 120 chars; must state supported OpenCode versions. Weaker fit. |
| 6 | [awesome-ai-devtools](https://github.com/jamesmurdza/awesome-ai-devtools) | "Desktop & Mobile Applications" | PR (template) | Rules not verified; last push 2026-08. |

Not possible now: awesome-tauri (application submissions closed), awesome-windows (needs 100+ stars and
rejects AI-tool submissions), awesome-tuis (Kotilo is not a TUI). Non-GitHub directories (AlternativeTo,
Uneed, …) not checked yet.

## Entry texts

- **Generic one-liner:** `Kotilo` – Desktop workspace that runs AI coding agent CLIs in real terminals with live per-session status, permission cards, timeline and diff, and token/cost tracking. Windows, Linux, macOS beta.
- **awesome-claude-code:** Desktop app that shows the live state of every Claude Code session from its hooks, answers permission requests from a card, and tracks tokens, cost and plan limits per session.
- **awesome-codex-cli:** Tauri desktop app that runs Codex CLI (and other agent CLIs) in real terminals, shows each session's state from Codex hooks, and reads usage and plan limits from Codex session files.
