# User guide

Kotilo is a desktop workspace for AI coding agents: real terminals with live agent
status, permission requests you can answer from a card, usage, costs and plan limits,
project progress, personal tasks and dictation history.

This guide (plus [Keybindings](keybindings.md) and [Troubleshooting](troubleshooting.md))
is also built into the app — press **F1** or click the **?** button in the status bar
to open it any time, no repository access needed. It follows the app's language
(English or Turkish).

## Installation

Kotilo ships as a per-user NSIS installer: `Kotilo_<version>_x64-setup.exe`
(for example `Kotilo_0.11.3_x64-setup.exe`).

- **No administrator rights are needed.** The installer runs in per-user mode
  (`installMode: currentUser`).
- It installs into `%LOCALAPPDATA%\kotilo`, and creates Start Menu and desktop
  shortcuts plus a per-user (`HKCU`) uninstall registry entry.
- It requires the **WebView2 Runtime**. Most Windows 11 machines already have it; if
  not, the installer downloads and installs it for you (it uses WebView2's
  "download bootstrapper" mode).
- Releases from 0.11.3 on are **code-signed** (publisher "Open Source Developer
  MUSTAFA SADIK"). While the certificate is new, Windows SmartScreen may still warn
  the first time you run the installer; click **More info**, then **Run anyway**.

### Upgrading

Download the new installer and run it — installing over an existing install works
without uninstalling first. Your data (workspaces, settings, terminal layout, usage
history) is untouched; it lives outside the program files (see
[Data locations](#data-locations)).

### Uninstalling

1. **Before uninstalling**, remove the agent integrations you installed: open
   **Settings → Agents** and click **Uninstall** on each agent under **Agent
   integrations**. The uninstaller does *not* edit your agents' settings files — see
   [Agent integrations](#agent-integrations).
2. Run the uninstaller (from the Start Menu entry, or via "Apps" in Windows
   Settings).

The uninstaller removes the app, its shortcuts, and its registry entry. Your data
folders stay (see [Data locations](#data-locations)); delete them yourself if you
want a completely clean removal. If you skipped step 1, the hook helper copy in
`%LOCALAPPDATA%\kotilo\hub\bin` keeps your agents' hooks from failing: it always
exits silently.

## Data locations

| File | Contents |
|---|---|
| `%APPDATA%\kotilo\state.json` | Workspace list, active workspace, expanded tree folders, open viewer tabs, panel/window layout, open terminal tabs, UI language. Written atomically (temp file + rename) with a short debounce. |
| `%APPDATA%\kotilo\settings.json` | The app settings (Appearance, Editor, Terminal, Files, Agents, About in [Settings](#settings)) and your saved prompts and quick commands — kept separate from `state.json` so a settings write can never corrupt your layout or vice versa. |
| `%LOCALAPPDATA%\kotilo\logs\kotilo.log` | The desktop app's own log file — see [Logs and diagnostics](#logs-and-diagnostics). |
| `%LOCALAPPDATA%\kotilo\diagnostics\` | Zips written by **Collect diagnostics**. |
| `%LOCALAPPDATA%\kotilo\hub\` | The background service's data: `hub.db` (sessions, usage, tasks, dictation history), `settings.json` (notification, usage, project, task and dictation settings), `pricing.json`, `logs\`, and `bin\kotilo-hook.exe` (the hook helper your agents' hooks call). |

If `state.json` or `settings.json` is corrupted (e.g. hand-edited into invalid JSON),
Kotilo starts with defaults instead of crashing, and renames the bad file to
`state.json.corrupt` / `settings.json.corrupt` so nothing is silently lost.

Prompts, responses and dictated audio are never stored — only counts and metadata
(for example a prompt's length, token counts, tool names). The one exception is a
prompt you save yourself in the [composer](#composer). The agents' recent tool activity
for the [Timeline](#timeline) is kept in the background service's memory only.

## Logs and diagnostics

The desktop app writes a rotating log file to `%LOCALAPPDATA%\kotilo\logs\kotilo.log`
(rotated on startup, kept as up to 5 files of ~1 MB each). It records things like
startup/shutdown, PTY spawn failures, hook errors, and IPC/frontend error
messages — never terminal input/output, clipboard contents, file contents, or agent
prompts/responses. The background service keeps its own daily logs in
`%LOCALAPPDATA%\kotilo\hub\logs` (14 days).

If something goes wrong, use **Collect diagnostics** (Settings → About & diagnostics,
or the command palette's **Help: Collect diagnostics**) to package the logs plus some
non-sensitive app state into a zip under `%LOCALAPPDATA%\kotilo\diagnostics\`
(the 5 most recent are kept) — see
[Reporting a problem](troubleshooting.md#reporting-a-problem) for what to do with
it. **Help: Open logs folder** (or the About section's button) opens the log
folder directly in Explorer.

An unexpected crash shows a recovery screen instead of a blank window, with its
own **Reload** and **Collect diagnostics** buttons — note that **Reload closes all
running terminals and agents** (they're respawned fresh, not resumed).

## Navigation

A rail on the far left switches between the app's screens. Each button's tooltip
shows its shortcut, and `Alt+1` … `Alt+9` work from anywhere (even with a terminal
focused):

| Shortcut | Screen | What it's for |
|---|---|---|
| `Alt+1` | Workspace | Files, terminals, agents, viewer — see [Layout and panels](#layout-and-panels) |
| `Alt+2` | Overview | The active block, today and this week, limits, every live session with its latest output, project progress — see [Overview](#overview) |
| `Alt+3` | Overview | Opened Mission control before it became part of Overview |
| `Alt+4` | Usage | Daily tokens/cost, 5-hour blocks, breakdowns |
| `Alt+5` | Reports | The day's numbers, waits, cost reports with export |
| `Alt+6` | Projects | Todo-file progress, git state, display names and customers |
| `Alt+7` | Tasks | Your own notes and to-dos |
| `Alt+8` | Sessions | Past and running agent sessions; resume one — see [Sessions](#sessions) |
| `Alt+9` | Dictation | Speech models and dictation history |
| `Ctrl+,` | Settings | All settings (at the bottom of the rail) |

`Ctrl+1` … `Ctrl+9` stay reserved for switching workspaces.

## The background service

Usage, costs, limits, notifications, projects, tasks and the agent integrations are
handled by Kotilo's background service. The app starts it (hidden) when it opens
and restarts it if it stops. When it can't be reached, those screens show
**Background service not running**; terminals, files and the viewer keep working.
It listens only on `127.0.0.1` and accepts only requests that carry its access
token (stored in its data folder).

## Layout and panels

The Workspace screen is split into three main columns — **Inbox**/**Workspaces**
(left), **Terminal** (middle), **Viewer** (right) — plus a status bar at the bottom.
The left column itself splits vertically into the agent [inbox](#the-agent-inbox) (top) and
Workspaces | Files | Worktrees (bottom).
On the far right sits the [Timeline](#timeline) rail. On a new install the Viewer and the
Timeline start closed: the Viewer opens with a file, the Timeline with its button in the right strip.
The panel with the keyboard focus has a coloured bar beside its title.

- Drag the gaps between columns (or between the inbox and Workspaces) to resize.
  Sizes persist across restarts.
- Toggle a whole column: `Ctrl+Shift+B` (left column), `Ctrl+Shift+J` (Terminal), `Ctrl+Shift+U`
  (Viewer). Outside a terminal `Ctrl+B` and `Ctrl+J` do the same; a focused terminal gets them itself. A hidden column keeps running in the background (a hidden terminal keeps
  its process and scrollback; a collapsed panel is never unmounted) — toggling it back
  on just makes it visible again.
- The window remembers its position, size, and every panel size/visibility across
  restarts.

## Workspaces

**Adding a workspace:** click **+** in the Workspaces panel header (opens a folder
picker; you can select multiple folders at once), drag a folder from Explorer onto
the window, or use the command palette's **Workspaces: Add workspace…**. The same
folder cannot be added twice. A project on the Projects screen that isn't a
workspace yet has an **Add as workspace** button.

**Switching workspaces:** click a workspace's name, click the **○/●** button next to
it (● = active), or press `Ctrl+1`…`Ctrl+9` to jump to the Nth workspace in the list.
Only the *active* workspace's tree is shown expanded; switching away collapses it in
the UI (its expanded-folder state is remembered and restored when you switch back).
Terminals and viewer tabs are per-workspace and keep running/open in the background
when you switch away.

**Groups:** sort workspaces into your own groups (for example *Work*, *Personal*,
*Games*) on the Workspaces tab. Right-click a workspace → **Move to group…** lists your
groups, **New group…** and **Remove from group**; right-click empty space for **New
group…**. Right-click a group header to rename, delete (its workspaces become
ungrouped) or move it. Click a header (or press Enter, ←/→ on it) to collapse it; the
collapsed state is remembered, and a collapsed group shows a red count when one of its
agents is waiting. Workspaces without a group are listed last under **Ungrouped**. The
quick switcher in the Files header and `Ctrl+1`…`Ctrl+9` follow the same order
(collapsed groups count too). **Move up/down** moves a workspace inside its group.

**The file tree:**
- Folders sort before files, alphabetically, case-insensitively.
- Single-click a file to select it (viewer stays as-is); double-click (or Enter) opens
  it in an *italic* preview tab that gets replaced by the next file you preview.
  `Ctrl`+click (or `Ctrl+Enter`) opens it in a permanent (non-italic) tab instead.
  Typing in a preview tab pins it automatically.
- Keyboard: `↑`/`↓` move selection, `←`/`→` collapse/expand, `Enter` opens (double-click
  equivalent; `Ctrl+Enter` = new pinned tab), `F2` renames, `Delete` deletes.
- Right-click a file or folder for: New File, New Folder, Rename, Delete (moves to the
  Recycle Bin), Copy Path, Copy Relative Path, Reveal in Explorer, **Open terminal
  here** (new terminal tab in that folder, or the file's parent folder), and **Save
  clipboard image here**.
- Right-click a workspace's root row for: Make active, New File/Folder, Rename
  (display name only — doesn't touch the folder on disk), Remove (doesn't delete
  anything from disk; if the workspace has unsaved files it asks to save/discard
  first), Open in Explorer, Save clipboard image here, Move up/Move down.
- **Hidden by default:** `.git`, `node_modules`, `dist`, `target`, `.DS_Store` — edit
  the list in Settings → Files. Patterns are **name-only globs** applied at every
  depth (e.g. `*.log`); a pattern containing `/` or `\`, or starting with `!`, is
  rejected. Turn on **Respect .gitignore** to also hide anything your repo's
  `.gitignore` files (and `.git/info/exclude`) ignore, walking from the workspace root
  downward — `.gitignore` files above the workspace root are not consulted.
- The tree updates live as files change on disk (created by an agent, git operations,
  etc.), typically within a second.
- **Filter box** in the panel header: type part of a filename to fuzzy-search the
  active workspace; click a result to reveal and select it in the tree, `Esc` clears it.
- **Save clipboard image here**: after a screenshot (e.g. `Win+Shift+S`), right-click
  a folder (or the workspace root, or press `Ctrl+V` with a folder selected in the
  tree) and choose **Save clipboard image here**. It's saved as
  `screenshot-YYYYMMDD-HHMMSS.png` (a numeric suffix like `-2` is added on a same-second
  collision), revealed/selected in the tree, and its workspace-relative path is copied
  to the clipboard (so you can paste the path straight into an agent that can't accept
  pasted images) — this can be turned off in Settings → Files. If the clipboard
  has no image, you get a "No image in clipboard" notice and nothing is written.

## Viewer

- Tabs are per-workspace; a dirty (unsaved) tab shows a `●` dot. Middle-click a tab to
  close it; `×` also closes it.
- **Preview vs. pinned tabs:** a preview tab is shown in italics and is replaced by the
  next file you preview; a pinned tab stays open. Editing a preview tab's content pins
  it automatically.
- **Text/code files** open in Monaco: `Ctrl+S` saves. Encoding (UTF-8, UTF-8 BOM,
  UTF-16 LE/BE, or ANSI as a read-only fallback) and line endings (LF/CRLF) are
  detected on open and preserved exactly on save — editing and saving a CRLF file
  never turns it into LF. A file with mixed line endings shows a notice and is saved
  with the dominant ending. `Shift+Alt+F` formats JSON (Monaco's built-in formatter)
  and XML.
  - Files over 5 MB, and files whose encoding can't be decoded losslessly, open
    **read-only** with a notice explaining why; `Ctrl+S` on a read-only file shows a
    toast instead of saving. Files over 50 MB aren't opened as text at all (too large
    even to view); images/PDFs/other binary reads are capped at 100 MB.
  - If the file changes on disk (e.g. an agent edits it): a clean (no local changes)
    document reloads silently; a dirty document shows a banner with **Reload**
    (discard your edits), **Keep mine** (your version wins on the next save), and
    **Compare** (a side-by-side diff against the on-disk version).
- **Markdown** (`.md`): a mode switcher under the tabs toggles **Edit** / **Preview**
  / **Split**. Preview renders GitHub-flavored Markdown (tables, task lists) with
  syntax-highlighted code blocks; relative image paths resolve against the workspace;
  clicking a relative `.md` link opens it in the viewer, an `#anchor` link scrolls to
  that heading, and `https://` links open in your default browser. `Ctrl+Shift+M`
  toggles Edit/Preview.
  - `mermaid` code blocks are drawn as diagrams, and GitHub alerts (`> [!NOTE]`, `TIP`,
    `IMPORTANT`, `WARNING`, `CAUTION`) as coloured boxes.
  - The **Outline** button lists the headings beside the preview; a wide preview shows it by
    itself. Split has no outline.
  - **Note for the agent:** select text in the preview, click **Add note for the agent**,
    write what should change and press Enter. The message box of an agent in this workspace
    then shows **1 note**; a click quotes the notes in the message, and you send it. Notes
    are kept in memory only.
- **CSV and TSV**: **Table** (the first row is the header; comma, semicolon or tab is
  detected) and **Source**.
- **HTML** (`.html`/`.htm`): Source (Monaco) / Preview modes. Preview renders in a
  sandboxed iframe with scripts off by default (a checkbox turns scripts on for that
  tab); relative CSS/image references resolve against the file's folder.
- **Images** (png, jpg, jpeg, gif, webp, bmp, ico) and **SVG**: Fit / 100% / zoom
  (`Ctrl`+scroll wheel or the +/− buttons), checkerboard background behind
  transparency, and a footer showing width × height and file size. SVG also has a
  Source mode (plain text/XML editing).
- **PDF**: page-by-page rendering with lazy loading, a page-number box, zoom controls
  and Fit width, and `Ctrl+F` in-document text search (jumps between matching pages;
  no in-page highlighting).
- **Anything else** (binaries, `.exe`, `.lnk`, unrecognized types, etc.): "No preview
  available" with an **Open with default app** button (suppressed for executables/
  shortcuts — only Reveal in Explorer is offered for those).
- **Read wide** (the arrows button) lays the viewer over the terminal. The terminal keeps its
  size, so its program is not redrawn; **Back to terminal** or `Esc` brings it back.
- **Follow** (the eye button, off by default) shows the workspace file the agent edits, as it
  moves from file to file. It stops when you open another tab or start typing.
- **Files outside the workspace:** a file an agent wrote elsewhere (for example a plan in
  `~/.claude/plans`) opens from its path in the terminal or from the agent's Done row.
  - It opens **read-only**. **Enable editing** switches editing on for that one file until
    Kotilo closes; **Lock again** ends it. Such tabs are not restored after a restart.
  - Only documents and images open: Markdown, plain text, log, JSON, YAML, TOML, CSV, TSV,
    images and PDF.
  - Files that may hold logins or keys (such as `.env`, `auth.json`, `.claude.json`, SSH
    keys and certificates) never open and never become links.
  - Links and images inside such a document do not lead to other files.
- Closing a dirty tab, removing a workspace with dirty tabs, or closing the app with
  any dirty tabs open all ask you to save or discard first.

## Terminals

- Each workspace has its own set of terminal tabs. The **+** button (with a **▾**
  dropdown) opens a new tab using your default shell or any detected profile
  (PowerShell 7 `pwsh`, Windows PowerShell, `cmd`, Git Bash, WSL — whichever are
  actually installed). The **New agent ▶** menu starts a tab running one of your
  configured agent commands (default: `claude`, `codex`); it's hidden if you clear
  the agent command list in Settings → Agents.
- **Agent tabs are not auto-started when the app reopens.** A restored agent tab shows
  a "Start `<command>` / Start shell only" prompt instead of launching the agent
  immediately — click to start it (or just start a plain shell in that tab).
- Switching workspaces or screens doesn't stop background terminals — they keep
  running and keep their scrollback (10,000 lines).
- **Copy/paste** follows Windows Terminal conventions: `Ctrl+C` copies if there is a
  selection (and clears it), otherwise sends SIGINT (interrupt); `Ctrl+V` pastes;
  `Ctrl+Shift+C`/`Ctrl+Shift+V` always copy/paste regardless of selection. Right-click
  copies if there's a selection, otherwise pastes. Turn on **Copy on select** in
  Settings → Terminal to copy a mouse selection to the clipboard automatically.
- **Paste warning:** pasting multi-line text into a plain shell (not a full-screen TUI
  like claude/codex, which use "bracketed paste") shows a "Paste N lines into the
  terminal?" confirmation — Enter pastes, Esc cancels, with a "Don't ask again"
  checkbox. Turn it off in Settings → Terminal.
- **Clickable links:** `Ctrl`+click a file path printed in the terminal output (e.g.
  `src/foo.ts:42`, including the line number) to open it in the viewer at that line
  (a document outside the workspace opens read-only, see [Viewer](#viewer));
  `Ctrl`+click a `https://` URL to open it in your browser. A tooltip on hover tells
  you which. A plain click on a link offers its actions instead (open, or copy the link
  or path); not while a program in the terminal uses the mouse itself.
- **Clipboard from programs (OSC 52):** tmux, vim, an SSH session and other terminal
  programs can put text on the clipboard; they can never read it. Turn it off with
  **Let programs copy to the clipboard** in Settings → Terminal.
- **Tab menu** (right-click a tab, or the command palette for the focused terminal):
  **Copy recent output** copies the last 1,000 lines; **Reset terminal** turns off mouse
  reporting, special key modes and the alternate screen a crashed program left on, without
  restarting the shell.
- In-terminal search: `Ctrl+Shift+F`.
- Closing a tab whose process is still running (something other than the shell
  itself) asks for confirmation and lists the running processes.
- **Prompt icons:** if a Nerd Font is installed (for oh-my-posh, starship and similar
  prompts), terminals use it in front of the default font – the one Windows Terminal
  uses first. Settings → Terminal shows which one; enter a font of your own to override it.
- **Images:** programs that draw pictures in the terminal (sixel, e.g.
  `fastfetch --logo-type sixel`, or iTerm inline images) work. Kotilo ships Microsoft's
  console host (ConPTY, the one Windows Terminal uses) for this, because the one built
  into Windows drops images. If a terminal misbehaves, turn off **Use the bundled console
  host (ConPTY)** in Settings → Terminal and restart Kotilo.
- **Colours:** terminals use the app's theme by default (see
  [Themes and language](#themes-and-language)). Settings → Terminal → **Color scheme** gives
  them a scheme of their own: any theme from the list, Campbell, or one imported from Windows
  Terminal. **Import from Windows Terminal…** lists the schemes Windows Terminal knows (your
  own and its built-in ones such as One Half Dark); tick the ones you want. Their colours are
  copied into Kotilo; Windows Terminal's settings are only read, never changed. Imported
  schemes are listed above the button with **Remove**. A change applies to open tabs at once.

### Split pane

The terminal panel can show two tabs side by side, for example two agents working at
once. Ways to split:

- Right-click a tab and choose **Split right**: that tab opens in the right half, the
  active tab stays on the left.
- Drag a tab onto the right half of the terminal area (a "Drop here to open on the
  right" zone appears while you drag).
- Click the split button in an agent's header strip: that agent stays on the left and
  its neighbouring tab (or a new terminal, when it is the only tab) opens on the right.

Each half has a thin title row, plus its own header strip and composer. To go back to a single pane:

- the **×** in a half's title row takes that half away (its tab stays open as a tab);
- the tab menu's **Close split** keeps the left half;
- the header split button (now **Close split**) takes its own half away;
- closing either half's tab also leaves the other one alone in the panel.

Splitting never closes or duplicates a terminal. The split is remembered across
restarts; the [Timeline](#timeline) follows the half that last had focus. The header split
button exists on agent panes only; plain shell tabs split through the tab menu or by
dragging.

### Quick commands

Quick commands are shell commands and agent prompts you run often, saved once and started
with a click. Manage them in Settings → **Quick commands**: **Add** asks for the type
(**Shell command** or **Agent prompt**), a name, the command or prompt text, and where it
is available (**All workspaces** or one workspace folder). **Edit** and **Delete** sit on
each row. Prompts saved from an agent's message field (see [Composer](#composer)) are the
same list, so they show up here too.

Run one from:

- the **lightning button** in the terminal panel header: commands first, then prompts,
  then **Manage quick commands…**;
- the [command palette](#command-palette-and-quick-open): **Run: <name>** for commands,
  **Prompt: <name>** for prompts. Only the ones available in the active workspace are listed.

Where it goes:

- A **shell command** is typed into the current terminal and run (Enter), when a plain
  shell runs there. If an agent runs in the current tab, or the tab has exited, the
  command starts in a new tab instead, so it never lands in an agent's input. A command
  is one line.
- An **agent prompt** goes into the message field of the current tab's agent (or the
  workspace's first running agent). Nothing is sent: you read it, edit it if needed and
  send it. Prompts are greyed out in the menu while no agent runs in the workspace.

Quick commands are kept with your saved prompts in the app's `settings.json`; diagnostics
zips contain just their number.

## Agents

### Agent states

Every agent has one of these states. Each one differs by shape or motion as well as
color, so they can be told apart without relying on color alone:

| State | Color | Meaning |
|---|---|---|
| Working | Amber, spinning | Actively running |
| Needs permission | Red-orange, pulsing | Waiting for you to allow or deny a tool |
| Waiting for input | Red-orange, pulsing | Finished its turn and asked you something |
| Done | Blue | Finished; you haven't looked at it yet |
| Idle | Green | Finished and you've seen it |
| Error | Red-orange with ⚠ | The turn ended with an error or a limit |

"Waiting for input" and "Error" come from the background service, so they need the
agent's integration (see below).

**Done** also covers sessions started outside Kotilo: the background service remembers
when you last looked at each session, also across restarts. Work counts as seen when you
open the agent's tab, click its row in the [inbox](#the-agent-inbox), or send it a new
prompt.

### The agent inbox

The **Inbox** (top of the left column) lists every agent once: those in Kotilo's terminals,
in all workspaces, and sessions started elsewhere. The line under the title counts them;
the status bar shows the same numbers. Sections, the longest wait first:

- **Needs you**: waits for permission or an answer, or stopped with an error. This section
  cannot be closed. Answer a permission right in the row (see
  [Permission card](#permission-card)); you stay in the workspace you are in.
- **Working**: the running tool and its target.
- **Done, not seen**: one line of the agent's last answer and the names of the files it wrote
  in its last turn (two, the rest as "+n"), or how many commands it ran when it names no file
  (Codex often writes files with a command). A click on a name opens the file and keeps the
  row. **Review** opens the agent with the [Timeline](#timeline) and the first file's diff.
- **Idle** agents are closed behind one line; **Show** opens them.

Click a row to jump to that workspace and terminal tab; finished work then counts as seen.
A session **outside Kotilo** has no answer buttons: answer it in its own terminal. Clicking
its Done row marks it as seen. **Filter** finds agents by project, agent, tab name, branch
or command. The preview line is read from the terminal on screen and is never logged or
stored.

Keyboard: the palette command **Agents: Go to the inbox** moves the focus there, then `J` /
`K` go through the rows, `Enter` allows and `Esc` denies the focused request.
`Ctrl+Shift+A` jumps to the next agent that needs you. Each terminal tab and the workspace
list show a matching state dot.

**How agents are tracked:**
- An agent with its integration installed (see [Supported agents](#supported-agents))
  reports prompts, permission requests and completion through its hooks.
- A custom agent reports through the Agent Integration Protocol (see
  [Custom agents](#custom-agents)).
- Without either, an agent is recognized by its process name (the **Executable
  names** of its definition) and a simple "output means working, ~3s of silence means
  idle" rule; it then shows only `working`/`idle`, unless a screen rule of its
  definition recognizes a prompt on the terminal screen.

**Starting an agent:** **New agent ▶** in the terminal panel and the palette's
**Agents: New …** list every installed agent (its program is found on `PATH`), then
the commands from **Settings → Agents → Agent commands** that no agent already covers.

### Agent header and frame

When an agent runs in a terminal tab, a header strip appears above the terminal: the
agent and project, branch and model, the state with how long it has lasted, how full
the context window is, the session's tokens (and estimated cost when the model has a
price), and the agent's most-used plan limit. A dash means the agent hasn't reported
that value. The terminal also gets a colored frame: a thin amber border while
working, a stronger red-orange border with a glow while it waits for you. The header
never takes focus from the terminal; while the agent waits for permission, its state label
opens the [permission card](#permission-card).

### Permission card

When an agent asks for permission, its row in the **Agents** panel (bottom of the left
column) moves to **Waiting** and shows a card: the command, file or tool, a risk label
when the request looks risky (deletes files, writes to a database, network access,
installs packages, pushes to a remote) and the name of a matching
[watch rule](#watch-rules). You can answer agents of every workspace there without
switching to them. Nothing covers the terminal, and the agent's own question in it works
as usual.

With the left column hidden, click the **Needs permission** label in the agent's header:
the same card opens there. `Esc` or a click elsewhere closes it without answering.

| Button | Sends | Effect |
|---|---|---|
| **Allow** | the agent's own key, e.g. `1` (Claude Code, Codex) | Allows this one request |
| **Deny** | e.g. `Esc` | Rejects it; tell the agent what to do instead |
| **Details** | nothing | Shows the full command, the working directory, the watch rule and, when the agent offers one, its own "always allow" option |
| **Answer in terminal** | nothing | Goes to the terminal; shown for agents whose keys aren't verified and for requests without details |

The keys come from each agent's definition; the table in
[Supported agents](#supported-agents) lists them. For Cursor CLI the card appears when
its prompt is recognized on the terminal screen, without the command details.

The buttons press the agent's own keys in its terminal, so the result is exactly the
same as answering the agent's prompt yourself. Each request is answered once, also when
you use Kotilo Deck. The row then shows what became of the answer:

- **sent**: the key went to the terminal;
- **confirmed**: the agent moved on, or its question left the screen;
- **The agent did not accept the answer**: the same question is still there after about
  four seconds; **Go to terminal** takes you to it.

While focus is inside the card in the panel, `Enter` allows and `Esc` denies. When a watch
rule matched, `Enter` is off and you click **Allow**; a risk label alone doesn't change
the keys. The card takes the focus only when nothing else has it, never from a terminal or
a text field. When an agent asks you a question with choices, the row says **Asks a
question** and takes you to the terminal.

### Composer

Below every agent terminal there is a message field, the composer. You can always type
straight into the terminal as well; the composer is for longer messages, files, images,
dictation and prompts you reuse. It never takes the focus by itself and never catches
keys meant for the terminal.

- `Enter` sends, `Shift+Enter` starts a new line, `Esc` puts the focus back into the
  terminal.
- **Files:** type `@` and part of a file name to get suggestions from the workspace;
  `↑`/`↓` choose, `Enter` or `Tab` insert the workspace-relative path, `Esc` closes the
  list.
- **Images:** paste an image (`Ctrl+V`, for example after `Win+Shift+S`). It is saved
  as a PNG in `.kotilo/attachments/` inside the workspace (the folder is created
  when needed), shown as a chip, and sent as `@<path>` at the end of the message. The
  first time, a hint suggests adding `.kotilo/` to your `.gitignore` so the images
  aren't committed — Kotilo never edits `.gitignore` itself.
- **Microphone:** click the mic to dictate into the message, click again to stop; the
  text lands at the cursor and you can edit it before sending. It uses the speech model
  and settings of [Dictation](#dictation) and works even when the global dictation
  shortcut is off. Nothing is pasted through Windows or the clipboard.
- **Saved prompts:** the bookmark button opens your saved prompts. **Save message as
  prompt** stores the current text (its first line becomes the title); click a prompt to
  insert it at the cursor, filter the list, or delete one with **×**. The list shows the
  prompts available in this workspace; shell commands and folder-limited entries are
  managed in [Quick commands](#quick-commands). Saved prompts are
  your own text and are kept in the app's `settings.json` (see
  [Data locations](#data-locations)) — the only prompt text Kotilo stores, and only
  because you saved it. Diagnostics zips contain just their number.

**How sending works:** the message goes into the agent's terminal as one paste,
followed by `Enter` a moment later — exactly as if you had pasted it and pressed
`Enter`. Agents that understand "bracketed paste" (Claude Code, Codex and other
full-screen TUIs) receive a multi-line message as one block; for a program that
doesn't, a multi-line message shows the usual paste warning first (see
[Terminals](#terminals)).

### Agent integrations

Open **Settings → Agents → Agent integrations**. Each agent has a card with its
avatar, whether its program is on `PATH`, its state (not installed, installed and up
to date, needs an update, settings file can't be read), the path of its settings file,
and **Install** / **Repair** / **Uninstall**. Claude Code's integration can also be
installed from the inbox's **⋯** menu, the banner at the top of that panel, and
the command palette. **Reload definitions** re-reads every agent definition, after you
edited a custom agent's file by hand.

A card can also say why installed hooks may stay silent:
- *The agent runs new hooks only after you approve them* (Codex): open the agent and
  approve the Kotilo hooks (Codex: in `/hooks`). Kotilo never approves them for
  you.
- *Hooks only run in folders you trusted in Gemini*: Gemini CLI runs hooks, also
  user-level ones, only in trusted folders.
- *Hooks are disabled in the agent's settings*: the agent's own switch turns every
  hook off (Gemini `hooksConfig.enabled`, Qwen `disableAllHooks`, Droid
  `hooksDisabled`).

Every entry calls `%LOCALAPPDATA%\kotilo\hub\bin\kotilo-hook.exe`. For every
agent the installer:
- Makes a timestamped backup first (`<file>.kotilo-backup-<timestamp>`, next to the
  real file) before writing anything; the path is shown after install.
- Preserves everything else in the file — your own settings, other tools' hooks for
  the same events, unrelated keys.
- Is idempotent: installing again (or **Update**, after a new Kotilo version)
  replaces only Kotilo's own entries; **Uninstall** removes only Kotilo's
  entries and leaves everything else untouched.
- Refuses to touch the file (and reports it) if it can't be read — it never rewrites
  a file it doesn't understand.

The hook helper always exits silently and never prints anything, so it can't break
an agent. It reports to the background service; sessions started outside Kotilo
show up too (the inbox marks them **Outside Kotilo**). Prompt and response
text is removed before anything is sent; only its length is kept.

### Supported agents

| Agent | Integration writes to | Permission card keys | Usage | Limits |
|---|---|---|---|---|
| Claude Code | `~/.claude/settings.json` | `1` · `2` (always) · `Esc` | From its transcripts | Plan limits through the status line helper: Settings → Agents → Claude Code → **Show plan limits (status line)** (Pro/Max only) |
| Codex CLI | `~/.codex/hooks.json` | `1` · `2` (always, when offered) · `Esc` | From its session files, with plan limits | Approve the hooks in `/hooks`; no "waiting for input" signal |
| GitHub Copilot CLI | `~/.copilot/hooks/agenthub.json` (its own file) | `1` · `Esc` | Only after a clean `/exit`; no cost (Copilot bills premium requests) | No plan limits |
| Gemini CLI | `~/.gemini/settings.json` | `1` · `Esc` | From its chat recordings | Hooks run only in trusted folders; after a deny the card stays until the next prompt |
| Qwen Code | `~/.qwen/settings.json` | `1` · `2` (always) · `Esc` | From its chat recordings | — |
| Factory Droid | `~/.factory/hooks.json` (or the `hooks` of `settings.json`) | none yet — answer in the terminal | From its session settings | A change applies from its next session |
| OpenCode (v2) | a plugin in `~/.config/opencode/plugins/` | `Enter` · `Esc` | From its database | Not linked to a terminal tab yet; restart OpenCode after install |
| Cursor CLI | `~/.cursor/hooks.json` | `y` · `Esc` | No data | Permission prompts are recognized on the screen, without details |

Gemini CLI, Qwen Code, Factory Droid and Cursor CLI were built from their
documentation and have not been checked against a live install yet. If an agent
changed its keys, use **Answer in terminal**.

### Custom agents

Any other agent CLI can be added without code. In **Settings → Agents** choose **Add
custom agent**; the wizard asks for:

1. **Name**: an id (lowercase letters, digits and `-`; it can't be a built-in agent's
   id), a display name, and an avatar letter and colour.
2. **Launch**: the command **New agent** runs, its arguments, and the executable names
   that recognize the agent in a terminal and tell whether it is installed.
3. **Permission keys** (optional): the keys the card sends for **Allow**,
   **Always allow** and **Deny**. Key notation: a character (`y`, `1`), a named key
   (`Enter`, `Esc`, `Tab`, `Space`, `Up`, `Down`, `Left`, `Right`), `Ctrl+<letter>`,
   or several separated by spaces (`Down Enter`). Without keys the card only offers
   **Answer in terminal**.
4. **Screen rules** (optional): a regular expression over the last lines of the
   agent's screen sets a state while it matches — *needs permission*, *waiting for
   input*, *working* or *done* — for prompts the agent doesn't report itself. It can
   end when new output arrives or when you type. Lookaround and backreferences are not
   supported.
5. **Connect**: the commands the agent (or a wrapper script) runs to report its state.

The definition is saved as `%APPDATA%\kotilo\adapters\<id>\adapter.json`; **Edit**
and **Delete** on its card change or remove it. A definition with an error (for example
a hand-edited file) is listed with the error and ignored until it is fixed.

**Agent Integration Protocol.** A custom agent reports with the hook tool that ships
with Kotilo (`%LOCALAPPDATA%\kotilo\hub\bin\kotilo-hook.exe`):

```
kotilo-hook --agent <id> --event <event> [--session <id>] [--json <payload>]
```

| Event | Meaning |
|---|---|
| `session-start` | A session started (`cwd` in the payload sets the project) |
| `working` | The agent works on a turn |
| `waiting-permission` | It needs permission (`tool`, `command` or `path`; the permission card shows them) |
| `waiting-input` | It waits for your answer |
| `done` | The turn finished |
| `error` | The turn failed (`kind`: `usageLimit`, `rateLimit`, `overloaded`, `auth`, `api`) |
| `session-end` | The session ended |
| `usage` | Token counts (`model`, `inputTokens`, `outputTokens`, optional `cachedTokens`, `costUsd`) |

Inside an Kotilo terminal the tool links the events to that tab. It never prints
anything and always succeeds, so it can't break the agent; when the background service
is down it keeps the event and delivers it later. Prompt, answer and question text is
never stored. A program can also post the same events to the background service
directly (`POST /v1/events` with the port and token from `port.json` in its data
folder; both change on every start).

### Program status and helper agents

**Program status.** Any program can show its state on its tab without an adapter by
writing an OSC 7501 escape sequence, for example
`printf '\e]7501;state=working:app=nightly-backup\a'`. States: `working`, `blocked`
(waits for you; notifies), `done`, `idle`, `error`; an empty `state=` clears it.
Working and waiting turn idle once the program has ended (a crashed script). `app`
names it in the agents list. While Claude Code or another agent with Kotilo hooks runs
in the tab, these sequences are ignored. Turn it off in Settings → Terminal → "Let programs report
their status". Details: `docs/agent-protocol.md` §8.

**Helper agents.** An agent can start other agents as helpers with `kotilo-cli`, which
is on the PATH of every Kotilo terminal. Ask your agent, for example: "Run
`kotilo-cli help`, then start a Codex helper to review my diff and report back." The
helper opens in a new tab right after its parent (marked "└" with its name) without
taking focus, and nests under the parent in the agents list; you can watch it or take
over at any time.

| Command | What it does |
|---|---|
| `kotilo-cli run <agent> [--name N] [--task TEXT]` | Starts an agent defined in Kotilo (`codex`, `gemini`, `claude-code`, …) with its normal launch command; nothing else can be started |
| `kotilo-cli send <name\|parent> <text>` | Types text into a helper (or, from a helper, into its parent) and presses Enter; refused while the target waits for you |
| `kotilo-cli wait <name>` | Waits until the helper finishes the work it was sent (exit 0), needs you (2), exits (3); 124 after the timeout |
| `kotilo-cli read <name> [--lines N]` | Prints the end of the helper's terminal |
| `kotilo-cli ls` | Lists your helpers and their state |

An agent only reaches the helpers it started and its own parent. Helper tabs are not
restored after a restart, and become normal tabs when their parent closes. Kotilo
never stores the text sent or read. Turn the command off in Settings → Agents → "Let agents
start helper agents".

### Notifications

While the background service is running, it decides when to notify, using the rules
in **Settings → Notifications** (permission needed, waiting for your answer,
finished, went silent, reminders, errors and limits, completed todo items, context
almost full), quiet hours and **Do not disturb**. The app shows the Windows toast and
flashes the taskbar. No toast is shown when that agent's terminal is visible in the
focused window. **Settings → Agents → Notifications** turns all agent toasts off.

- **Finished work reminder:** with **Remind me about finished work I haven't looked at**
  (Settings → Notifications, off by default) you get one more toast, "<project>: Finished
  work waiting for you", when a finished turn is still unseen after the set time (default
  30 minutes). It comes once per turn, also after a restart.
- **Summary when you're back:** when you return to the computer after at least 10 minutes
  without mouse or keyboard input, one toast sums up what happened, for example "While you
  were away: 2 finished, 1 needs you". It only appears when something is waiting, and not
  during Do not disturb or quiet hours. The single toasts while you were away still go out.
  Turn it off or change the minutes (1–240) with **Summary when I'm back** in Settings →
  Agents.
- **Taskbar badge:** Kotilo's taskbar button shows a count of finished work you haven't
  looked at plus agents that wait for you (permission, an answer or an error), each agent
  counted once. It is orange while something waits, blue when it is only finished work,
  and disappears at 0.

If the background service isn't running, the app falls back to its own rule: a toast
when an agent becomes `blocked` or `done` while the window isn't focused. Clicking a
toast doesn't jump to the pane (Windows notifications don't support that here) — use
`Ctrl+Shift+A` instead.

### Watch rules

Watch rules point out risky tool calls: reading a `.env` file, `git push --force`,
`rm -rf` on an absolute path and the like. They **never block** anything: the agent's
own permission system decides, and the hook always lets the call through, so Kotilo
being closed or misconfigured can never stop an agent. A match shows in three places:

- **Permission card:** a "Rule: <name>" badge above the risk tag when the card is for
  that call; `Enter` does not allow such a request, a click does.
- **Timeline:** a small warning mark on the tool row, with the rule name on hover.
- **Toast:** "<rule> · <tool>" when the call ran without asking you. A call that asks
  for permission gets no second toast; the rule name is added to the permission
  toast instead. At most one toast per rule and session every 5 minutes; quiet hours
  and Do not disturb apply. The command itself is never in the toast.

Rules are checked on every tool call, also the ones your allow list or a "bypass"
mode lets through without asking. Claude Code, Codex, Gemini, Droid, Qwen and OpenCode
report a tool call before it runs, so the warning comes as it starts. Cursor and
GitHub Copilot only report it afterwards, so for them the warning comes after the fact.

**Settings → Notifications → Watch rules** turns the feature off, switches each
built-in rule (secret files, force push, discarding git changes, wide deletes,
dropping database tables, piping a download into a shell) and its toast on or off,
and lets you add your own rules: a name, tool names, a command pattern (regular
expression) and path patterns (globs); all fields you fill must match. **Test a
command** shows which rules a sample command would hit.

A project can bring its own rules in `.kotilo/watch.json`. They are used only after
you turn on **Use this project's rules** for that project in the same settings block,
so a cloned repository cannot start sending you toasts on its own. Project rules can
only add warnings; they cannot turn off yours. Limits: 64 KB, 50 rules.

```json
{
  "rules": [
    { "id": "prod-db", "name": "Production database",
      "command": "psql\\s+.*prod\\.example\\.com", "notify": true },
    { "id": "migrations", "name": "Migration files", "paths": ["db/migrations/**"] }
  ]
}
```

Nothing about a match is stored on disk; the log names only the rule id.

### Kotilo Deck

[Kotilo Deck](https://github.com/kotilo-dev/kotilo-deck) is a separate second-screen
dashboard app. When it runs on the same computer, Kotilo connects to it by itself, with
nothing to set up: the deck's Agent Status widget shows your agents, the permission
requests that wait for you and today's tokens and cost, and you can approve or deny from
the deck. A deck decision goes through exactly the same path as the permission card: it
sends the agent's own "allow" or "deny" key to that terminal, and the agent's row shows the
result. Requests the card can only answer in the terminal (questions, agents without
verified keys) show on the deck as waiting, without buttons. Agents in other terminals
show their state only.

- **Pomodoro:** while a deck timer runs, the status bar shows its phase and countdown.
- **Open Kotilo desktop:** the deck's button opens `kotilo://open`, which brings this window
  to the front.
- **Privacy:** the connection stays on this computer (`127.0.0.1`). Both apps prove they know
  the key in `~/.kotilo/companion.token` without sending it, so no other program can pose as
  the deck. Kotilo needs Kotilo Deck 1.0.1 or later.
- **Settings → Modules → Kotilo Deck and Pomodoro** turns the connection on or off (off on a new
  install); Settings → Agents shows the connection state. Without the deck nothing changes and nothing is reported as an error.

## Timeline

The Timeline rail on the right edge of the Workspace screen shows what the agent in the
focused terminal is doing. It follows the active tab (in a [split](#split-pane), the half
that last had focus); when that tab has no agent session, it shows the most recently
active session of the workspace folder. Hide or show it with the arrow button at its
top or the command palette's **View: Toggle Timeline** (no keyboard shortcut yet); drag
its left edge to resize it. Visibility and width are remembered.

- **Plan:** the agent's current to-do list with its progress (for example `3 / 5`) —
  the list Claude Code keeps with its TodoWrite tool.
- **Activity:** the agent's tool calls, newest first — a letter icon per kind (read,
  edit, write, command, search, sub-task), the file (relative to the project) or the
  command, and whether it is running, done, failed or was denied, with its duration.
  A **New prompt** line marks where each of your prompts started.
- **Changed files:** the workspace's uncommitted git changes compared with `HEAD`
  (modified, added, deleted, renamed, untracked) with `+added −removed` line counts.
  Files the agent edited or wrote are listed first; changes made some other way, also
  by the agent's shell commands, are under **Other changes**. The list refreshes after
  file changes on disk and with the refresh button; a commit or checkout made outside
  the app shows up after the next file change or a manual refresh.

Click a changed file to open a **diff tab** in the viewer, `<name> (diff)`: `HEAD` on
the left, your working copy on the right, read-only. Binary files and `HEAD` versions
larger than 2 MB show a notice instead. Diff tabs are not restored after a restart.

**Review notes:** in a diff tab, hover a line of the working copy and click the **+** in
the margin (or select lines and press **C**, or right-click → **Add review note**), write
what the agent should change and press Enter. Notes stay under their lines and follow them
when the file changes; a note whose lines are gone is marked **Lines changed**. **Resolve**
folds a note away, **Reopen** brings it back. **Send N notes to…** in the diff header lists
the agents running in the workspace's terminals and puts every open note of the workspace
(all files) into that agent's message field as one prompt with the file, lines and code;
you read it and send it. Notes that are still open go along again the next time. The
changed-files list shows each file's open notes. Notes are kept in memory only and are gone
after a restart.

The activity and plan come from the agent's hooks and live in the background
service's memory only: they keep the last 200 tool calls per session, are dropped
10 minutes after the session ends, and are lost when the background service restarts.
File contents and tool output are never part of it. Agents that report tools only after
they finish (Copilot CLI, Cursor CLI) show finished entries only. The changed files
come from running `git` read-only in the workspace, so they need `git` on `PATH`.

## Overview

The Overview screen (`Alt+2`, also `Alt+3`) shows the numbers at a glance: a summary line
(agents, how many need you, are working or are done), the active 5-hour block with its
remaining time, burn rate and projection, today and this week, plan limits, the live
sessions, and project progress from todo files.

Costs are local estimates from the price table (Settings → Usage & costs), not
official figures. Limits are the agent's own most recent report, shown as a local
estimate.

### Live sessions

Every agent of the [inbox](#the-agent-inbox) as a card, those that need you first. This was
the Mission control screen before. The filter shows **All**, **Needs you**, **Working** or
**Done**; **Mark all as seen** (shown while there is unseen work) clears every Done at once.

Each card shows the project, agent and workspace, the state and how long it has lasted, and
a preview: the last five non-empty lines of that agent's terminal, refreshed about once a
second while the screen is open and the window is visible. The preview is read from the
terminal on screen and is never logged or stored. A waiting card has the same Allow / Deny
buttons as the inbox. **Open** goes to the agent's tab.

Sessions started outside Kotilo have no preview and no answer buttons; their card shows what
the background service knows (a pending permission, the agent's last notification or its
current tool).

## Worktrees

Worktrees let several agents work on one repository without touching each other's files.
Each agent gets its own git worktree – a second checkout of the repository on its own
branch – and you compare, merge and clean up from Kotilo. It works with every agent.

**Start one:** **New agent in worktree…** in the workspace's right-click menu, the
**New agent** menu of the terminal, the command palette or the **Worktrees** tab in the left
column. Give it a name and pick the agent. Kotilo creates `.kotilo/worktrees/<name>` on
the branch `kotilo/<name>` (the prefix is in Settings → Terminal), starting from the main
checkout's current commit, and opens a terminal tab there running the agent. The tab, the
agent header and the session's card on Overview show the branch as a badge. Kotilo hides
`.kotilo/` from git through the repository's own `info/exclude` file, except
`.kotilo/docs.toml` (see [Docs check](#docs-check)); your `.gitignore` is not changed. Worktree files stay out of the file tree and quick open.

Worktrees need the workspace to be the repository's top folder and at least one commit.

**Worktrees tab** (left column, beside Workspaces and Files): one row per worktree with its
branch, the agents running in it, uncommitted files, commits ahead of and behind the base
branch, and changed lines. Worktrees created by other tools inside the workspace (for
example `.claude/worktrees/`) are listed for terminals and compare only.

- **Compare** lists the worktree's changes (commits and uncommitted work) against the
  point where it left the base branch; each file opens in the diff view, where review
  notes work as usual.
- **Merge** brings the branch into its base branch in the main checkout, as a merge
  commit or as one squashed commit. Nothing is pushed. It refuses while the main checkout
  or the worktree has uncommitted changes (ask the agent to commit first). If the merge
  has conflicts it is undone and the files are listed; resolve them in a terminal, for
  example by merging the base into the worktree, and try again.
- **Remove** closes the worktree's terminal tabs, then deletes the folder and, if you
  choose, the branch. A worktree with uncommitted changes or unmerged commits needs an
  extra confirmation.

Sessions of worktree agents count under the main project in Usage, Sessions and Projects;
resuming one from Sessions opens the terminal in its worktree.

## Docs check

Docs check finds documentation that no longer matches the code: paths a doc names that do
not exist any more, and docs whose code changed after the doc was last updated or
reviewed. Agent instruction files (`CLAUDE.md`, `AGENTS.md`, …) are listed first, since a
wrong path there misleads every agent.

**Open it:** **Check docs** in the workspace's right-click menu, or **Docs: Check** in the
command palette. The Docs tab opens in the viewer and re-checks by itself when files
change. Doc files with findings get a dot in the file tree: red for missing paths, amber
for stale (turn the dots off in Settings → Files, or the whole
docs check in Settings → [Modules](#modules)).

**What counts as a link:** a relative Markdown link (`[api](../hub/Api.cs)`), a code
block with `file=` in its first line (```` ```ts file=src/api.ts ````), a path in inline
code (`` `src/api.ts` ``, only checked for existence), and the `covers` list of a doc in
`.kotilo/docs.toml`. Links to other Markdown files and paths git ignores are not counted.

```toml
# .kotilo/docs.toml – commit this file, so your team and CI see the same results
[[doc]]
path = "docs/api.md"
covers = ["src/api/**", "schema/api.json"]   # globs, relative to the repository root
reviewed = "3f2c1ab…"                        # written by "Mark reviewed"
```

A doc is **stale** when a covered file changed in a commit after the doc's baseline: the
commit stored by **Mark reviewed**, or else the last commit that changed the doc.
Uncommitted changes do not count. Each stale doc shows why: the commits and the changed
files (click a file for its diff since the baseline).

- **Open doc** opens it; clicking a missing path opens the doc at that line.
- **Mark reviewed** stores the current commit as the doc's `reviewed` value in
  `.kotilo/docs.toml` (the file is created if needed, comments are kept). Commit that
  change like any other.
- **Update with agent…** writes a prompt for one of the workspace's running agents into
  its composer, with the missing paths and the reason the doc is stale. Nothing is sent
  until you send it; the agent's changes show in the timeline.

**On the command line and in CI:** Kotilo installs `kotilo-docs` next to the app
(Windows: `%LOCALAPPDATA%\kotilo\kotilo-docs.exe`); each release also has a standalone copy
per platform. Run `kotilo-docs check` in a repository: it prints one line per finding
(`docs/api.md:12: missing src/old.ts (link)`) and exits with 1 when it finds something, 0
when not, 2 on an error. `--json` prints the full report, `--missing-only` /
`--stale-only` limit it, and `kotilo-docs reviewed <doc>` does what **Mark reviewed**
does.

## Usage

Daily usage for the last 30 days as tokens or cost, filterable by agent; 5-hour
blocks of the last 7 days; and a breakdown of the last 30 days by project, model or
agent. A model without a price (for example Codex models) shows "—"; add it to
`pricing.json` to estimate its cost.

**Days | Weeks** switches the chart to the last 12 weeks (Monday to Sunday; the
current week is partial). Next to it, the change compares this week so far with the
same weekdays of last week.

**Tray.** The tray icon is always there. Its tooltip and menu show today's tokens and
cost, the active 5-hour block and its time left, your plan limits and the agents
waiting for a permission or an answer; click one to open it. The tooltip keeps only
the highest limit (Windows cuts tooltips at 127 characters; Linux trays have no
tooltip, the menu shows the same). Closing the window still quits unless Settings →
About & diagnostics → "Keep running in the tray when the window is closed" is on.

## Agent context

Agent context shows what an agent picks up in a workspace before you type anything: its
instruction files (`CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, …), rule files, skills and MCP
servers, with a rough token estimate. It only reads; nothing is changed.

**Open it:** **Agent context…** in the workspace's right-click menu, **Agent: Show
context** in the command palette, or the **Agent context** button of an agent pane (opens
with that agent). Pick another agent at the top; by default it shows the agent running in
the workspace.

- **Always loaded** files are read at the start of every session, in the order shown;
  `@` imports are listed under the file that imports them. **On demand** files (for
  example a `CLAUDE.md` in a subfolder) are read when the agent works in that folder.
- **Skills** count only their name and description, since that is all an agent loads until
  it uses one.
- **MCP servers** show the transport, the executable name or the server's host, and how
  many secrets are hidden. Secret values (`env`, `headers`, …), arguments and URL paths
  never leave the config file; only key names are shown. A server defined twice is marked
  as shadowed by the one that wins. From `~/.claude.json` only the MCP server lists are
  read.
- Click a file to open it; a file outside the workspace (for example `~/.claude/CLAUDE.md`)
  opens as a read-only preview in the tab.
- The token numbers are characters ÷ 4: good enough to spot a 20 000-token `AGENTS.md`, not
  an exact count. MCP tool definitions are not counted. Codex stops reading instructions
  after 32 KiB; files past that are marked **over limit**.

Which files an agent reads comes from the `context` section of its adapter
(`adapter.json`); a user adapter without one shows "No context data".

## Reports

- **Daily summary**: the day's numbers (active time, sessions, tokens, cost, waiting).
  Kotilo does not write a text summary of the day yet.
- **Waits**: how long you kept agents waiting over the last 7 days — totals, average
  and median, permission vs. input, by hour of day and by project, and the longest
  waits.
- **Cost**: a date range grouped by customer, project, agent or model, with
  **Export CSV** and **Export Excel**. Customer labels are set on the Projects screen.

## Projects

Projects are found from agent activity; **Add project folder…** tracks one that has
no activity yet. Each project shows its todo progress (from files matching the todo
file pattern in Settings → Projects), the next open item, last activity and git
state (branch, changed files, ahead/behind). Selecting a project lists its todo
files; **Open** opens one in the viewer, and clicking an open item opens it at its line
(both only when the project is one of your workspaces). Under **Project
details** you can set a display name, a customer (used by cost reports) and hide the
project.

## Tasks

Personal notes and to-dos, separate from project todo files. Type in **Quick add**
and press Enter; the first line is the title, the rest is detail. Tasks can have a
due date and time, a priority and a project. Filter by open, completed or all, and
search text or project. Overdue and today's tasks are marked.

## Sessions

Every agent session the background service has seen in the last 7, 30 or 90 days, newest
first: the agent, the model, the project folder, when it was last active, tokens, estimated
cost and how long it ran. Search matches the project, folder, model, agent and session ID;
**This workspace** keeps the sessions whose folder is in the active workspace; group by
project, agent or not at all.

**Resume** opens a new terminal tab in the session's folder and runs the agent's own resume
command, for example `claude --resume <id>`, `codex resume <id>`, `gemini --resume <id>`,
`copilot --resume <id>`, `cursor-agent --resume <id>`, `droid --resume <id>`,
`qwen --resume <id>` or `opencode --session <id>`; the button's tooltip shows the exact
command. If the folder is not in a workspace yet, it is added as one. A session that is still
running shows its state instead: **Go to** jumps to it when it runs in one of Kotilo's
terminals; a session running in another terminal cannot be resumed until it ends. **…**
copies the resume command, the session ID or the folder. The list holds metadata only (no
prompts or answers). The folder is the project root Kotilo resolved for the session (the git
root); an agent that keeps its sessions per subfolder may not find a session started deeper
inside the project. Custom agents can offer Resume with `launch.resumeArgs` in their
`adapter.json`.

## Dictation

Dictation turns speech into text on this computer; audio is never stored.

**Live dictation.** Put the cursor where the text should go (an editor, a chat box, a
terminal – in this app or any other) and use the shortcut, `Ctrl+Alt+D` by default:

- **Hold** the shortcut while you speak; release it to finish.
- **Tap** it to start; tap it again to finish.
- `Esc` or the ✕ on the overlay cancels.

A small overlay at the bottom of the screen shows the level, the time and what happens
next (listening, transcribing, AI cleanup, result). It never takes the focus, so the text
goes into the window you started from. Recording stops by itself after the maximum length
in Settings → Dictation (5 minutes by default).

The text is pasted (the clipboard is restored afterwards) or typed, as set in Settings →
Dictation; terminals get Shift+Insert. A window that runs as administrator can't receive
input from this app – the text is then left on the clipboard and the overlay says so.
`Ctrl+Alt+Shift+D` pastes the last dictation again. Optional outputs: the clipboard and a
Markdown file. Turkish and English are recognised (or automatic); words from the
vocabulary list are spelled as written there.

The first dictation needs a speech model: download one on this screen (Large is more
accurate and fast with a graphics card; Small is lighter). The screen also shows the
shortcut and warns when another program already uses it, and keeps the dictation history
(copy, delete, clear; it can be turned off).

## AI providers

Kotilo's own AI jobs – the **assistant** and **dictation
cleanup** – run on a provider you pick in Settings → AI. Each feature has its own
provider and an optional model; leave the model empty to use the provider's default.

- **Agent CLIs.** Your installed agents (Claude Code, Codex, Copilot, OpenCode, …) run
  headless, with tools off, under your own sign-in. These runs use your own subscription
  or quota, and they never show up as sessions. Agents marked **Not verified** have a
  headless command taken from their docs that hasn't been checked against the installed
  version yet. OpenCode needs a configured provider: its free "Console" tier refuses runs
  outside the OpenCode app.
- **OpenAI-compatible endpoints.** Any server that speaks the OpenAI chat API: a local
  model through **Ollama** (`http://127.0.0.1:11434/v1`), **LM Studio**
  (`http://127.0.0.1:1234/v1`) or **llama.cpp** (`http://127.0.0.1:8080/v1`), or a hosted
  API. **Add endpoint…** asks for a name, the base URL (the presets only fill the URL), a
  default model (**Load models** lists what the server offers once the endpoint is saved)
  and an optional API key. Endpoints are saved right away; endpoints on this computer get
  a **Local** badge.

**Keys** go straight into Windows Credential Manager. They are never written to the
settings file or the logs, and the app only shows **Key saved**. **Remove key** deletes it;
deleting an endpoint deletes its key too, and features that used it switch to an agent CLI.

**Test** sends a fixed "Reply with OK" prompt and shows the time it took, or why it failed
(not installed, not signed in, unreachable, key rejected, timed out, …). The answer
itself is never shown or stored; testing an agent CLI uses your own quota.

**Fully local** appears when every AI feature that is on uses an endpoint on this
computer (`localhost`), so nothing leaves it. Speech recognition (Whisper) always runs
locally. Prompts and answers are never logged or stored; the log gets only the provider,
the duration and the outcome.

## Assistant

The assistant is a small chat window for quick everyday questions ("how do I undo the last
commit?", "what does this regex do?"). It is a general-purpose chat: it doesn't see your
sessions, files, terminals or usage, and the AI runs with tools off.

Turn it on in **Settings → [Modules](#modules)** (off on a new install). In **Settings → AI**,
in the **Assistant** row, pick its **Shortcut** (default `Ctrl+Alt+Space`) and save. The shortcut works from any app
and toggles the window; **Open assistant** in the same row opens it too, and so does **Open
assistant** in the mascot's right-click menu. If another app already uses the shortcut, the
field says "Shortcut is used by another app" – pick a different one. It also can't be the
same as the dictation shortcuts. The provider and model come from the same row.

Keys in the window:

| Key | Action |
|---|---|
| `Enter` | Send |
| `Shift+Enter` | New line |
| `↑` (empty message box) | Edit the last question: it and its answer are removed and the text comes back |
| `Esc` | Stop the answer that is being written; otherwise close the window |
| `Ctrl+N` | New chat |

Answers stream in as they are written and support Markdown, tables and highlighted code.
Code blocks and whole answers have a copy button. While an answer runs, **Stop** ends it
and keeps what was written so far. If something goes wrong (agent CLI not installed or not
signed in, endpoint unreachable, timed out, …) the error shows on that question, with a
**Settings → AI** button when the fix lives there.

**Nothing is saved.** Every opening starts a new chat; the conversation exists only while
the window is open and is gone when it closes. Kotilo writes no message, answer or title to
its database, settings or logs (only the provider, the duration, the outcome and character
counts). Each question sends the conversation so far to the provider you picked, as the
footer says ("Nothing is saved · tools off · sent to …").

**Agent CLIs may keep their own copy.** When the assistant runs on an agent CLI, that CLI
may write the chat into its own session files, outside Kotilo's control. Kotilo starts the
CLIs that support it without session files (Claude Code, Codex, Qwen Code) and OpenAI-compatible
endpoints keep nothing on this computer. For the others the footer warns: "… keeps its own
copy of this chat in its session files" (GitHub Copilot CLI, OpenCode, Gemini CLI) or "…
may keep its own copy" when it isn't known (Cursor, Factory Droid). Pick a different
provider for the assistant if that matters to you.

## Mascot

Kotilo's robot snail can sit on your desktop and show your agents' combined state, so you
can see without opening the app whether an agent needs you. It is off by default: turn it on
in **Settings → [Modules](#modules)**, or with **Turn on** in the
one-time suggestion that appears when an agent first starts working.

The snail's core and antennas take the colour of the most urgent state across all agents,
including sessions started outside Kotilo:

| Snail | Meaning |
|---|---|
| Red core with a pulsing halo and "!" | An agent is waiting for your permission |
| Red core and "!" (no halo) | An agent stopped with an error |
| Red core and "?" | An agent is waiting for your answer |
| Amber, with sweat drops | Agents are working and the current 5-hour block is projected to cross your usage threshold |
| Amber, walking | Agents are working |
| Blue, a short hop | An agent finished a longer turn (only with "Celebrate finished work") |
| Blue, standing calmly | Finished work you haven't looked at yet |
| Dimmed, "Zz" | Nothing is running, or do not disturb / quiet hours are on |

**Click** the snail to bring Kotilo up: with a permission, an answer or an error waiting it
opens the agent that has waited longest; while sweating it opens Usage; while it is calm
blue it opens the finished work that has waited longest to be seen. **Right-click** for
**Hide for 1 hour**, **Turn off mascot**, **Mascot settings…** and, while the assistant is
on, **Open assistant**. **Drag** it along the
taskbar to move it; the place is remembered.

Settings: **Size** (Small, Medium, Large), **Placement** ("Walk along the taskbar" or "Sit in
the corner" at the bottom right) and **Celebrate finished work**. While it is hidden the
section shows "Hidden until …" with **Show now**.

The snail walks only while agents work and stands still otherwise, without using CPU. It
stays on the primary monitor, hides while a full-screen app, game or presentation runs, and
does not walk when Windows animation effects are turned off (Settings → Accessibility →
Visual effects).

## Command palette and quick open

- `Ctrl+Shift+P` (or typing `>` in the quick-open box) opens the **command palette**:
  fuzzy-search every registered command, grouped as "Category: Title" with its
  keybinding shown on the right. An empty query shows your most recently used
  commands first.
- `Ctrl+P` opens **quick open** (fuzzy file search in the active workspace). An empty
  query lists the active workspace's currently open tabs, most recently used first.
  `Enter` opens the highlighted file in a preview tab (like a double-click); `Ctrl+Enter`
  opens it pinned. If a search hits an internal index limit, a notice says the results
  may be incomplete.
- Both share one dialog: typing `>` while in file mode switches to command mode, and
  deleting the leading `>` in command mode switches back to file mode.
- **`Ctrl+P` behaves differently with a terminal focused** — see
  [Keybindings](keybindings.md) for the exact scoping rules.
- The palette's **Go** category opens each screen, and its **Help** category opens
  this guide, Keybindings, Troubleshooting, or About (same content as **F1**).
- **Run** and **Prompt** entries are your [quick commands](#quick-commands).

## Status bar

Shows, from left to right: the active workspace's name, its git branch (or a 7-character
short SHA if it's in a detached-HEAD state — nothing is shown if it isn't a git repo),
and on the right, the active document's encoding/line-ending (when a text file is open),
the agent counts per state (hidden entirely when there are no agents) and the **?**
help button. The git branch refreshes when you switch workspaces, when the window
regains focus, and every 5 seconds while the window is focused (polling stops while
unfocused).

## Settings

Open with `Ctrl+,`, the gear at the bottom of the navigation rail, or the
command palette. The section list is on the left.

**App sections — changes apply immediately:**

| Section | Settings |
|---|---|
| Appearance | Theme (Dark, Light, System), Dark theme and Light theme (see [Themes and language](#themes-and-language)), Language (Same as Windows, English, Türkçe), Background opacity (30–100 %: below 100 % the desktop shows through the window background and terminals while text stays solid, like Windows Terminal), Blur the background (acrylic, Windows only), Interface scale (90–200 %: panels, menus and pages grow like Windows display scaling; the terminal and the editor keep their own font size; also **Increase/Decrease/Reset interface scale** in the command palette), Interface font (pick from **Installed fonts…** or type any installed font; empty = the built-in font, which is also used when the name is not found) |
| Editor | Editor font family and size (8–32) for Monaco |
| Terminal | Terminal font family (default Geist Mono) and size (8–32), applied live to every open terminal; default shell ("Automatic" picks pwsh → Windows PowerShell → cmd → Git Bash → WSL); copy on select; warn before pasting multiple lines; color scheme (Same as app, a theme, or an imported one), Import from Windows Terminal…; let programs copy to the clipboard (OSC 52) |
| Quick commands | Saved shell commands and agent prompts, for every workspace or one folder (see [Quick commands](#quick-commands)) |
| Files | Hidden patterns (name-only globs; a pattern with `/`, `\` or a leading `!` is rejected), respect `.gitignore`, copy the path after saving a clipboard image |
| Agents | Agent commands for "New agent ▶", agent notifications on/off, Summary when I'm back (on by default) and its minutes (default 10), [Agent integrations](#agent-integrations), [custom agents](#custom-agents) |
| About & diagnostics | Version and build, license (Apache-2.0), project links (source, issues, discussions – when the build has a repository), contact, **Check for updates**, **Check for updates on start** (on by default: one check a few seconds after launch; a found update shows a prompt with **Install and restart** / **Later**), the open-source licenses list (searchable), **Collect diagnostics**, **Copy version info**, **Open help**, **Verbose logging** (switches the log level from `info` to `debug` — turn it on before reproducing an intermittent problem), **Open logs folder** |

**Background service sections — saved with Save changes:** Notifications (rules,
finished work reminder and its minutes, quiet hours, Do not disturb, notification language), Usage & costs (usage alerts,
price table), Projects (todo file pattern, project folders, git
status), Dictation (model, language, cleanup, outputs,
history) and AI (provider and model per feature, see [AI providers](#ai-providers); endpoints
are saved at once). These edit a draft: **Save changes** sends it and **Discard** drops it; if the
service rejects a value, the field and its section are marked. They need the background
service; without it they show a notice instead.

### Modules

Kotilo's core is agents, permissions and files. **Settings → Modules** switches the rest on and
off, at once and without a restart:

| Module | What it adds | New install |
|---|---|---|
| Personal tasks | The [Tasks](#tasks) page | On |
| Dictation (Windows) | The [Dictation](#dictation) page, the microphone in the message box, `Ctrl+Alt+D` | On |
| Docs check | File tree dots and the [Docs](#docs-check) tab | Off |
| Assistant | The [assistant](#assistant) window, `Ctrl+Alt+Space` | Off |
| Mascot (Windows) | The desktop [snail](#mascot) | Off |
| Kotilo Deck and Pomodoro | The [Kotilo Deck](#kotilo-deck) connection and the timer in the status bar | Off |

A module that is off has no page, no palette command, no shortcut and no background work; its
system-wide shortcut is free for other programs. Its data and options stay and are back when you
turn it on again. **Options** opens the module's settings. The other screens keep their `Alt`
numbers. Updating Kotilo never turns off a module you had.

Logs stay on this computer — nothing is sent automatically by any of the above.

## Themes and language

**Theme:** the mode is Dark (default), Light, or System (follows Windows' app mode).
Below it, pick the theme used in dark mode and the one used in light mode, so System
switches between your two picks with Windows. Themes:

- **Dark:** Kotilo Dark (default), Catppuccin Mocha, Macchiato and Frappé, Tokyo Night,
  Tokyo Night Storm and Moon, Rosé Pine and Rosé Pine Moon, Dracula, Nord, One Dark, Gruvbox
  Dark, Solarized Dark, GitHub Dark, Kanagawa Wave and Dragon, Everforest Dark.
- **Light:** Kotilo Light (default), Catppuccin Latte, Tokyo Night Day, Rosé Pine Dawn, One
  Light, Gruvbox Light, Solarized Light, GitHub Light, Kanagawa Lotus, Everforest Light.

A theme colours the whole app, the editor background and, unless they have a
[scheme of their own](#terminals), the terminals. Kotilo adjusts the app's text and status
colours where needed so they stay readable; terminal colours are used exactly as the theme
defines them. Agent colours and the mascot keep their own colours. Switching (Settings →
Appearance, or the command palette's **Toggle theme**, which has no default keybinding)
applies at once — nothing needs a restart.

**Language:** English or Turkish; "Same as Windows" uses Turkish when Windows prefers
it, English otherwise. The whole UI and this help switch at once. Toasts use the
background service's notification language (Settings → Notifications).
