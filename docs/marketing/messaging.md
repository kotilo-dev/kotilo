# Kotilo Desktop – messaging

Source of truth for launch copy. Every post, video caption and listing takes its wording from here, so the
claims stay consistent and checkable. Facts below are as of v0.11.3 (2026-12-04).

## Goal of this launch

Find the first real users and hear what breaks. Tone: plain, first person, "I built this, try it, tell me".
No superlatives, no "revolutionary", no fake urgency.

## One line

> Kotilo is a free, open-source desktop app that runs your AI coding agents in real terminals and tells you which one needs you.

Short tagline (≤ 60 characters, Product Hunt): **A home for your AI coding agents**

## The problem (in the user's words)

You run two or three agents at once – Claude Code in one terminal, Codex in another. One of them has been waiting for a "yes" for ten minutes and you didn't notice. Another one
finished and you only find out when you tab through every window. You have no idea what today cost.

## Three benefits

1. **Know which agent needs you.** Every session shows whether it is working, waiting for permission,
   waiting for input, done or failed – including sessions started outside Kotilo. Answer permission
   requests from a card or a notification.
2. **Your agents, unmodified.** Each agent runs in a real terminal with your own login. Kotilo listens to
   the hooks the agents already provide; it does not wrap them, proxy them or touch their credentials.
3. **See what they did and what it cost.** A timeline and diff per session, tokens and estimated cost by
   day, project, model and agent, and plan limits where the agent reports them.

## Why not just terminals / an IDE / another tool

- It is a terminal app first: tabs, splits, your own shells, not a chat UI around an agent.
- It works with the agents you already use (8 with built-in adapters, any other through a JSON adapter
  file) instead of locking you to one.
- It is local: no account, no telemetry, no Kotilo server. It reads the agents' own session files to count
  tokens and stores only counts and metadata, never prompt or response text. The only default network call
  is the GitHub update check (can be turned off).
- It sees sessions you start in your usual terminal too, so trying it does not mean changing how you work.
- It is Windows-first (signed installer, no admin rights), with Linux packages and a macOS beta – many
  tools in this space are macOS-only.

Do not name or compare against specific competitors in launch posts.

## Checkable facts (use only these)

| Claim | Where it is backed |
|---|---|
| Free, Apache-2.0 | `LICENSE` |
| Windows 11 x64/ARM64, signed installer from v0.11.3, per-user, no admin | README "Install", release assets |
| Linux .deb/.rpm/AppImage; macOS 14+ beta (unsigned) | README "Install" |
| Built-in: Claude Code, Codex CLI, GitHub Copilot CLI, Gemini CLI, Qwen Code, Factory Droid, OpenCode, Cursor CLI (no usage data) | README "Supported agents" |
| Gemini, Qwen, Droid, Cursor built from docs, not yet checked live | README "Supported agents" – say this if asked |
| No telemetry, no transcript content at rest, never reads credentials | README "Privacy" |
| Hooks installed only on click, backup first, uninstall removes only Kotilo's entries | README "Supported agents" |
| Local Whisper dictation (Windows only) | README "Features" |
| English and Turkish UI | README "Features" |
| Shows sessions started outside Kotilo | README "Features" (live agent status) |
| Signed, but SmartScreen may still warn for a while; publisher "Open Source Developer MUSTAFA SADIK" | README "Install" |
| macOS beta is unsigned: allow it once in Privacy & Security | README "Install" |
| After install: Settings → Agents → Agent integrations → Install (Codex: approve once in `/hooks`) | README "Install", "Supported agents" |
| Windows installer ≈ 48 MB (x64) / 41 MB (arm64), .NET runtime bundled, nothing else to install except WebView2 if missing | v0.11.3 release assets, `scripts/release.ps1` (self-contained hub) |
| Cost is an estimate; Copilot CLI no cost, Cursor CLI no usage data | README "Supported agents" |
| Watch rules flag, never block | README "Features" |

## Answers for skeptical comments

- **Why not tmux / Windows Terminal?** They give panes, not agent state. Kotilo reads the agents' hooks to show each session's state and answers permission prompts from a card. tmux works inside it, and sessions started outside Kotilo show up too.
- **How is this different from <tool>?** Don't compare by name. Terminal-first, 8 built-in agents plus `adapter.json`, local, Windows-first.
- **What does the hook do to my config?** Installed only on click, backup of the config first, only Kotilo's entries added; Uninstall removes only those. The hook is a small signed binary, source in `crates/hook`.
- **Does it see my prompts / credentials?** Never reads login or token files. It reads the agents' session files to count tokens; prompt and response text is never stored.
- **Does it phone home?** No telemetry or crash reports. Network: GitHub update check (on by default, can be off), Whisper model download if you choose one, and an AI provider only if you configure one.
- **Is the risk label a sandbox?** No; watch rules flag, they never block.
- **How accurate is cost?** An estimate from the agents' own files; Copilot CLI has no cost, Cursor CLI no data.
- **Why Rust + .NET?** It grew out of two earlier prototypes (a Tauri app and a .NET service); the .NET runtime ships inside the installer, nothing extra to install.
- **Windows 10?** Not supported; Windows 11, Linux x64, macOS 14+ beta.
- Not answerable from the docs yet (check before launch): what "always allow" writes and where; whether agents inside WSL or over SSH get status; idle memory use.

## Words

- Say "AI coding agents", "agent CLIs", "sessions". Say "works with Claude Code, Codex, …" – never put a
  vendor name into the product name, a logo or a headline as if it were ours (AGENTS.md hard rule 2).
- The name: Finnish for a snail shell ("koti" = home). One sentence, only where there is room.

## Links

- Site: https://kotilo.dev/desktop/
- Download: https://github.com/kotilo-dev/kotilo/releases/latest
- Repo: https://github.com/kotilo-dev/kotilo
- Guide: https://github.com/kotilo-dev/kotilo/wiki
- Issues (where feedback goes): https://github.com/kotilo-dev/kotilo/issues
