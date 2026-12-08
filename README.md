# Kotilo

A home for your AI coding agents: real terminals with live agent status, permission handling, usage, costs and limits in one desktop app.

**Website:** [kotilo.dev](https://kotilo.dev) · **Download:** [latest release](https://github.com/kotilo-dev/kotilo/releases/latest) · **User guide:** [wiki](https://github.com/kotilo-dev/kotilo/wiki)

![Two agents side by side: Codex asks to run a database command, the permission card shows the command and its risk, and one click allows it](docs/images/demo.gif)

Kotilo is Finnish for a snail shell ("koti" means home). It is a portable shell you carry your agents around in. It is free and open source under the Apache License 2.0.

## What it is

Kotilo is a desktop workspace for Windows, Linux and macOS (preview) for people who run several AI coding agents side by side. Each agent runs in a real terminal, unmodified, signed in with your own account. Kotilo listens to the hooks or plugins the agents already provide and shows, for every session, whether it is working, waiting for your permission, waiting for input, done or failed. When an agent asks for permission, you can answer from a card or a notification without hunting for the right window.

Kotilo does not replace or wrap the agents. It does not include them, does not talk to their services on your behalf and never touches their login or token files.

![An agent asks for permission: the card shows the command and its risk; allow once, always allow or deny](docs/images/permission.png)

<table>
  <tr>
    <td width="50%"><img src="docs/images/mission-control.png" alt="Mission control: every agent session with its state, latest output, plan limits and cost"></td>
    <td width="50%"><img src="docs/images/timeline-diff.png" alt="Timeline: the agent's plan and tool calls next to a diff of the files it changed"></td>
  </tr>
  <tr>
    <td align="center"><b>Mission control</b>: every session at a glance</td>
    <td align="center"><b>Timeline and diff</b>: what the agent did and changed</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/themed-terminal.png" alt="The workspace in the Catppuccin Mocha theme: the whole app and the terminal share the theme's colours"></td>
    <td width="50%"><img src="docs/images/themes.png" alt="Settings, Appearance: dark and light theme pickers grouped by family (Catppuccin, Tokyo Night, Rosé Pine, Dracula, Nord and more)"></td>
  </tr>
  <tr>
    <td align="center"><b>Themes</b>: the whole app and its terminals, here Catppuccin Mocha</td>
    <td align="center"><b>28 themes</b>: pick one for dark and one for light mode</td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/images/usage.png" alt="Usage: daily tokens, 5-hour blocks and a breakdown by project, model or agent"></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><b>Usage and cost</b>: tokens and estimated cost by day, block, project, model and agent</td>
  </tr>
</table>

<sub>The animation (0.11.3) and the screenshots (0.11.1) show invented demo data from the end-to-end tests. More, page by page, in the [wiki](https://github.com/kotilo-dev/kotilo/wiki).</sub>

## Features

- **Terminals:** tabs and split panes with real shells, agent CLIs and your own commands; clickable `file:line` links, file tree and viewer, diffs; quick commands (saved shell commands and agent prompts, global or per project); OSC 52 clipboard for tmux/vim/SSH.
- **Workspaces:** your project folders with a live file tree and a viewer for code, Markdown, HTML, images and PDF; sort them into your own collapsible groups.
- **Live agent status:** working / waiting for permission / waiting for input / done / error, per session, including sessions started outside Kotilo; the Agents panel lists them by what needs you.
- **Permission handling:** a card with the tool, the command or file and a risk label; allow once, always allow or deny with one click, or answer in the terminal.
- **Watch rules:** flag risky tool calls (secret files, force push, wide deletes, dropping tables, piping a download into a shell, or your own patterns) on the permission card, the timeline and in a toast; they never block anything.
- **Mission control and timeline:** every running agent on one screen, with a timeline of what each session did.
- **Review loop:** leave notes on lines of a diff and hand them to an agent as one prompt.
- **Worktrees:** run several agents on one repository, each in its own git worktree and branch; compare, merge and clean up from Kotilo.
- **Docs check:** find docs that name paths that no longer exist or cover code that changed since their last review; hand the fix to an agent, or run `kotilo-docs check` in CI.
- **Agent context:** a read-only view of the instruction files, rules, skills and MCP servers an agent picks up in a workspace, with a rough token estimate; MCP secrets stay in the config file.
- **Session history:** every past agent session with model, tokens and cost; resume one in a new tab with the agent's own resume command.
- **Finished work you have not looked at** stays marked as done, with a count on the Kotilo taskbar icon, and one "while you were away" summary when you come back to the computer.
- **Themes:** Kotilo, Catppuccin, Tokyo Night, Rosé Pine, Dracula, Nord, One, Gruvbox, Solarized, GitHub, Kanagawa and Everforest for the whole app; terminals follow the theme or use their own colour scheme, including schemes imported from Windows Terminal. A translucent window background (optionally blurred) like Windows Terminal. Images (sixel) and Nerd Font icons in terminals. Interface scale (90–200 %) and your own interface font.
- **Mascot:** an optional robot snail on the taskbar that shows the combined state of your agents and takes you to the one that needs you.
- **Composer:** write longer prompts with file mentions and saved prompts, then send them to an agent's terminal.
- **Usage, cost and limits:** tokens and estimated cost by day, week, project, model and agent; 5-hour blocks; plan limits where the agent reports them (Codex, and Claude Code through an optional status line helper); today's usage and waiting agents in the tray; CSV/Excel export.
- **Kotilo Deck:** when the [Kotilo Deck](https://github.com/kotilo-dev/kotilo-deck) second-screen app runs on the same computer, it shows your agents and lets you approve or deny from there; local connection only.
- **Tasks and reports:** a personal task list, daily summaries, wait-time and cost reports.
- **Dictation:** push-to-talk speech-to-text with Whisper, running locally on your machine.
- **AI providers:** the app's own AI features (assistant, summaries, dictation cleanup) use either your installed agent CLI, headless, or any OpenAI-compatible endpoint (for example Ollama or LM Studio). API keys are stored in Windows Credential Manager (not yet on Linux or macOS).
- **Custom agents:** add any other agent CLI with an `adapter.json` file, and let it report its state through the Agent Integration Protocol.
- **Auto-updates** from GitHub Releases (can be turned off).
- English and Turkish user interface.

## Supported agents

| Agent | Status source | Usage data | Notes |
|---|---|---|---|
| Claude Code | Hooks (`~/.claude/settings.json`) | Yes, from its transcripts | Plan limits (5-hour, weekly) through an optional status line helper: Settings → Agents → Claude Code → "Show plan limits"; Pro/Max plans only |
| Codex CLI | Hooks (`~/.codex/hooks.json`) | Yes, from its session files | Plan limits from its session files; approve the hooks once in `/hooks` |
| GitHub Copilot CLI | Hooks (`~/.copilot/hooks/`, its own file) | Partial: tokens only after a clean `/exit`, no cost | No plan limits |
| Gemini CLI | Hooks (`~/.gemini/settings.json`) | Yes, from its chat recordings | Hooks run only in trusted folders |
| Qwen Code | Hooks (`~/.qwen/settings.json`) | Yes, from its chat recordings | |
| Factory Droid | Hooks (`~/.factory/hooks.json`) | Yes, from its session files | No permission card keys yet; answer in the terminal |
| OpenCode | Plugin (`~/.config/opencode/plugins/`) | Yes, from its database | Restart OpenCode after installing the plugin |
| Cursor CLI | Hooks (`~/.cursor/hooks.json`) plus screen rules for permission prompts | No data | |
| Antigravity CLI | Hooks (`~/.gemini/config/hooks.json`, a `kotilo` entry) | No data | No permission card yet; answer in the terminal |
| Plain shells | Terminal activity | No | PowerShell, cmd, Git Bash, WSL, … |
| Your own agent | Agent Integration Protocol and/or screen rules | Optional (protocol `usage` events) | See [docs/agent-protocol.md](docs/agent-protocol.md) |

Gemini CLI, Qwen Code, Factory Droid and Antigravity CLI support was built from their documentation and has not yet been checked against a live install. Agents change their hooks and file formats; if something stops working, please open an issue.

Kotilo installs an agent's hooks or plugin only when you click **Install** for that agent. Every install makes a backup of the agent's config file first, keeps everything else in it, and **Uninstall** removes only Kotilo's own entries.

## Install

### Windows

1. Download the latest installer for your machine (`x64` or `arm64`) from [GitHub Releases](https://github.com/kotilo-dev/kotilo/releases).
2. Run it. The installer is per-user (NSIS): it installs into your user profile and needs no administrator rights.
3. Start Kotilo, open **Settings → Agents → Agent integrations** and install the integration for the agents you use.

Requirements: Windows 11 (x64 or ARM64) and the Microsoft Edge WebView2 Runtime, which most Windows 11 machines already have (the installer downloads it from Microsoft if it is missing).

**SmartScreen and Smart App Control:** Windows releases are code-signed from `v0.11.3` on (see [Code signing policy](#code-signing-policy)), so Smart App Control lets them run. The certificate is new, so for a while SmartScreen may still warn on the download; the publisher is shown as "Open Source Developer MUSTAFA SADIK". Choose **More info → Run anyway** if you trust the download. Releases up to `v0.11.2` are unsigned and are blocked by Smart App Control.

### Linux (x64)

Download one package from [GitHub Releases](https://github.com/kotilo-dev/kotilo/releases):

- **Debian, Ubuntu:** `sudo apt install ./Kotilo_<version>_amd64.deb`
- **Fedora, openSUSE:** `sudo dnf install ./Kotilo-<version>-1.x86_64.rpm`
- **Any distribution:** `chmod +x Kotilo_<version>_amd64.AppImage`, then run it

Then start Kotilo and install the agent integrations as above. Requirements: a desktop with WebKitGTK 4.1 (Ubuntu 22.04, Debian 12, Fedora 38 or later); the .deb and .rpm pull it in. Terminals use your login shell (`$SHELL`), then zsh, bash, fish or pwsh.

Not on Linux yet: dictation, the mascot, global hotkeys, the taskbar badge, the back-at-the-desk summary and saving API keys for OpenAI-compatible AI providers (no keyring support yet; the installed agent CLI works). The tray icon needs a desktop with AppIndicator support (on GNOME, the AppIndicator extension).

### macOS (preview)

macOS 14 Sonoma or later. Download `Kotilo_<version>_aarch64.dmg` (Apple Silicon: M1 and later) or `Kotilo_<version>_x64.dmg` (Intel) from [GitHub Releases](https://github.com/kotilo-dev/kotilo/releases), open it and drag Kotilo to Applications. Then start Kotilo and install the agent integrations as above. Terminals use your login shell (`$SHELL`); shortcuts use ⌘ where Windows uses Ctrl, and in a terminal ⌘C/⌘V copy and paste while Ctrl+C and Ctrl+V go to the shell.

**First launch:** macOS builds are not yet signed with an Apple Developer ID, so macOS blocks the first start ("Apple could not verify 'Kotilo' is free of malware…"). Since macOS 15, Control-click → Open no longer skips this. Instead:

1. Double-click Kotilo in Applications and click **Done** in the warning.
2. Open **System Settings → Privacy & Security** and scroll down to **Security**.
3. Next to the message about Kotilo, click **Open Anyway** (shown for about an hour after the blocked start), enter your login password, then click **Open**.

macOS remembers the exception. Not on macOS yet: dictation, the mascot, global hotkeys, the Dock badge, the back-at-the-desk summary and saving API keys for OpenAI-compatible AI providers (the installed agent CLI works).

## Privacy

- **No telemetry.** No analytics, crash reports or tracking of any kind.
- **No transcript content at rest.** Agent prompts and responses are never written to Kotilo's database or logs; only counts and metadata (times, states, token counts, file paths). Dictated audio is never stored; the recognized text is kept in a local dictation history that you can clear or turn off.
- **Never touches agent credentials.** Kotilo does not read, copy, store or send any agent's login or token files.
- **Agent config files stay yours.** Hooks are installed only when you ask, backup-first, and only Kotilo's own entries are ever added or removed.
- **Your data stays local.** Settings, session metadata, usage, tasks and reports live in local folders. AI provider keys live in Windows Credential Manager.

The only network connections are listed under [Code signing policy](#code-signing-policy) and in the [privacy policy](docs/legal/privacy.md).

## Build from source

Prerequisites: Windows 11, [.NET 10 SDK](https://dotnet.microsoft.com/download), [Rust](https://rustup.rs/) stable with the MSVC toolchain, [Node.js](https://nodejs.org/) LTS, Git.

```sh
npm --prefix apps/desktop ci

# UI first: tauri::generate_context! needs apps/desktop/dist to exist before the first cargo build
npm --prefix apps/desktop run build
npm --prefix apps/desktop test

cargo build --workspace
cargo test --workspace
cargo clippy --workspace --all-targets -- -D warnings

dotnet build hub/AgentHub.sln
dotnet test hub/AgentHub.sln

# Optional: Microsoft's ConPTY next to the dev exe, for images (sixel) in terminals
./scripts/fetch-conpty.ps1 -Arch x64 -Into target/debug/conpty

# Run the app in development mode
npm --prefix apps/desktop run tauri dev

# End-to-end UI tests (Playwright, mocked IPC + fake hub)
npm --prefix apps/desktop run e2e
```

A release installer is built with `./scripts/release.ps1 -Arch x64` (or `arm64`); see the script header for details.

## Project layout

```
apps/desktop/      Tauri 2 app: src/ (React + TypeScript), src-tauri/ (Rust core + platform layer), docs/ (in-app help)
crates/hook/       hook sidecar the agents call (agenthub-hook)
crates/proto/      wire types shared by the app and the hook sidecar
hub/               .NET 10 background service: Hub.Core, Hub.Infrastructure, Hub.Service, Hub.Contracts, tests/
adapters/<id>/     built-in agent definitions (adapter.json, fixtures, OpenCode plugin)
schema/            JSON Schemas: adapter definition, hook envelope, Agent Integration Protocol
scripts/           release, signing and notice generation scripts
docs/              protocol and API docs, decisions, legal
```

Design and architecture: [PRD.md](PRD.md), [ARCHITECTURE.md](ARCHITECTURE.md), [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md), [docs/DECISIONS.md](docs/DECISIONS.md).

## Contributing

Bug reports, fixes and new agent adapters are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first; it covers setup, the project's hard rules and how to add an agent. Questions go to [GitHub Discussions](https://github.com/kotilo-dev/kotilo/discussions), bugs and feature requests to [GitHub Issues](https://github.com/kotilo-dev/kotilo/issues). Security issues: see [SECURITY.md](SECURITY.md).

## Code signing policy

Windows releases from `v0.11.3` on are signed with a Certum Open Source Code Signing certificate issued to "Open Source Developer MUSTAFA SADIK" (issuer: Certum Code Signing 2021 CA), with an RFC 3161 timestamp so signatures stay valid after the certificate expires. Releases up to and including `v0.11.2` are unsigned. macOS and Linux packages are not code-signed by this project yet.

- **What is signed:** every executable and library in the Windows installer: the installer and uninstaller, `kotilo.exe`, `kotilo-hub.exe`, `kotilo-hook.exe`, `kotilo-statusline.exe`, `kotilo-docs.exe` (also the standalone release asset), the libraries shipped with the hub (`e_sqlite3.dll`, the Whisper runtime) and the installer's NSIS plugins. Only Microsoft's ConPTY (`conpty.dll`, `OpenConsole.exe`) is shipped with Microsoft's own signature.
- **Builds:** a `v*` tag runs the release workflow on GitHub Actions ([`.github/workflows/release.yml`](.github/workflows/release.yml)), which builds all platforms and a draft release. The Windows installers are then rebuilt from the same tagged commit on the maintainer's machine and signed there ([`scripts/release-windows-signed.ps1`](scripts/release-windows-signed.ps1), [`scripts/release.ps1`](scripts/release.ps1)), because the certificate's key lives in Certum's cloud (SimplySign) and is unlocked with a one-time code from the maintainer's phone. The script refuses to upload unless the tree matches the tag exactly, and checks every signed file before it replaces the draft's unsigned Windows assets.
- **Committers and reviewers:** [@xmsadik](https://github.com/xmsadik). Changes from other contributors are reviewed by a committer before they are merged.
- **Approvers:** [@xmsadik](https://github.com/xmsadik) is the only person who can sign; each signing session needs the one-time code from the phone.
- **Team security:** everyone with write access to the repository uses multi-factor authentication; the signing key never leaves Certum's cloud service and is not a CI secret.

**Privacy:** this program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it. The exceptions, all of which you control:

- **Update check:** asks GitHub Releases (github.com and GitHub's download hosts) whether a new version exists. On by default at startup; can be turned off in **Settings → About & diagnostics**.
- **Whisper model download:** fetches the speech model from Hugging Face, only when you choose a model for dictation.
- **AI providers you configure:** the app's AI features send their request to the provider you chose, either your installed agent CLI or an OpenAI-compatible endpoint you entered, only when such a feature runs.

Details: [docs/legal/privacy.md](docs/legal/privacy.md).

## License

Copyright 2026 The Kotilo Authors. Licensed under the [Apache License, Version 2.0](LICENSE); see also [NOTICE](NOTICE). Third-party components and their licenses are listed in [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES).

## Trademarks

Kotilo works with Claude Code, Codex, GitHub Copilot CLI, Gemini CLI, Qwen Code, Factory Droid, OpenCode, Cursor CLI and Antigravity CLI. It is an independent open-source project, not affiliated with, sponsored by or endorsed by Anthropic, OpenAI, GitHub/Microsoft, Google, Alibaba, Factory, SST/OpenCode or Anysphere. Their product names are trademarks of their respective owners and are used only to describe compatibility. See [docs/legal/trademarks.md](docs/legal/trademarks.md).
