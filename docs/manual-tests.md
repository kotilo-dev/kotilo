# Manual tests

Checks that need the real desktop, a microphone or another program's window (AGENTS.md rule 6: automated tests never send global input or sound). Run them before a release and after changing the code they name.

## Dictation (M2b, `src-tauri/src/platform/dictation/`)

Preparation: `npm --prefix apps/desktop run tauri dev`; download a speech model in Dictation; keep Settings → Dictation at its defaults unless a step says otherwise.

| # | Steps | Expected |
|---|---|---|
| D1 | Notepad focused, hold `Ctrl+Alt+D`, say a sentence, release | Overlay at the bottom of Notepad's monitor (no focus change, Notepad's caret keeps blinking), level bars move, then "Transcribing…", text appears in Notepad, overlay says inserted and hides after ~1.6 s; start/stop sounds play |
| D2 | Tap `Ctrl+Alt+D`, speak, tap again | Same as D1; the overlay says "Press the shortcut again to finish" while recording |
| D3 | Start dictating, press `Esc`; again, click ✕ during "Transcribing…" | "Cancelled", nothing inserted; Esc works normally in other programs afterwards |
| D4 | Copy an image to the clipboard, dictate into Notepad (paste mode) | Text pasted; after ~0.5 s the image is back on the clipboard; Win+V history does not show the dictated text |
| D5 | Windows Terminal and an agent pane in Kotilo, dictate two lines | Pasted with Shift+Insert, no stray characters; in type mode a new line arrives as Shift+Enter (no message sent early) |
| D6 | Notepad started "as administrator", dictate into it | Overlay: "the window runs as administrator – text is on the clipboard"; Ctrl+V pastes it |
| D7 | Microphone muted / privacy setting off, dictate | Overlay: no sound heard (with the privacy hint), error sound |
| D8 | Delete the model, dictate | Overlay: model missing, nothing recorded |
| D9 | Another program registers `Ctrl+Alt+D` first (e.g. set the same key in a second Kotilo profile), open Dictation | Warning naming the shortcut as taken; change it in Settings → Dictation, save – works at once without restart |
| D10 | Dictate, then `Ctrl+Alt+Shift+D` in another field | The last text is inserted again |
| D11 | AI cleanup on (Settings → Dictation), dictate with filler words | "AI is cleaning up…", cleaned text inserted; with the claude CLI missing: raw text inserted and the overlay notes the cleanup failed |
| D12 | File output on, dictate | Entry with a `## yyyy-MM-dd HH:mm` heading appended to the file |
| D13 | Close the main window while idle | The app exits (the hidden overlay window does not keep it running) |
| D14 | Two monitors with different scaling, dictate into a window on each | Overlay is centred at the bottom of the right monitor at the right size |

## Agents (M3, `adapters/*`, `hub/Hub.Infrastructure/{Copilot,OpenCode,Gemini,Qwen,Droid,Cursor}/`)

Preparation: `npm --prefix apps/desktop run tauri dev`; the agent installed and signed in; Settings → Agents → Install for that agent; start the agent from "New agent" in a workspace. Common checks for every agent (A0): the card turns "Installed and up to date"; the pane header shows the agent; prompt → Working, turn end → Idle/Done; a permission prompt raises the card and its keys land on the right option; closing the tab exits the agent cleanly; Uninstall removes only Kotilo's entries (diff the backup next to the config file).

| # | Agent | Steps | Expected |
|---|---|---|---|
| A1 | Copilot CLI | A0; run a shell command that needs approval; answer `1` and `Esc` from the card | Card shows the command; `1` runs it, `Esc` denies. Note which shell ran the hook (pwsh or powershell.exe, `AGENTHUB_DEBUG=1`) |
| A2 | Copilot CLI | End one session with `/exit`, kill another with the tab's ✕ | Usage row (tokens, no USD) only for the `/exit` session |
| A3 | Copilot CLI | Empty hook output on `permissionRequest` | The agent still shows its own prompt (our hook decides nothing) |
| A4 | OpenCode v2 | A0; restart the service (`opencode service stop`) after install | Plugin loads, events arrive in order; the session has no terminal tab link (D-028); permission card `Enter`/`Esc` |
| A5 | OpenCode v2 | One turn with a priced provider | Usage row with OpenCode's own cost |
| A6 | Gemini CLI (API key) | A0 in an untrusted folder, then in a trusted one | Untrusted: no events and the "folder trust" hint; trusted: states work. Deny a permission → card stays until the next prompt (known gap) |
| A7 | Gemini CLI | Compare the usage row with `/stats` | Same input/output/cached numbers |
| A8 | Qwen Code | A0 from a workspace whose path has spaces | Hooks run (8.3 short path); `1`/`2`/`Esc` land on once/always/deny; context % after a turn; a deny leads to "waiting for input" |
| A9 | Factory Droid | Install with (a) no files, (b) existing `hooks.json`, (c) hooks only in `settings.json` | Entries go to `hooks.json` in (a) and (b), into `settings.json` in (c); existing user hooks keep running |
| A10 | Factory Droid | A0; capture the permission menu (option order and keys) | Card shows the last command; record the keys for `adapter.json` (none shipped yet) |
| A11 | Cursor CLI | A0 | Hooks fire on Windows at all (one report says CLI hooks don't); no tool call is blocked; double fires don't flicker the state |
| A12 | Cursor CLI | Trigger an approval prompt; screenshot it | Pane turns "Needs permission" from the screen rule; `y`/`Esc` from the card work; adjust the regex in `adapters/cursor/adapter.json` if the wording differs |
| A13 | Cursor + Claude Code integration installed | Run Cursor with tool calls | Tool calls are not blocked (D-025 `{}` is neutral); no fake Claude Code session appears |
| A14 | Custom agent | Wizard: add an agent with a screen rule; run `kotilo-hook --agent <id> --event waiting-permission --json "{\"tool\":\"Bash\",\"command\":\"ls\"}"` in its pane | The agent appears in "New agent"; the protocol event raises the permission card |

## AI providers (M3, `hub/Hub.Infrastructure/Ai/`)

| # | Steps | Expected |
|---|---|---|
| P1 | Settings → AI → Test for each installed agent CLI | ok + latency; no files appear in the agent's session list for the test (scratch folder runs are skipped). OpenCode needs a provider other than its free "Console" tier, which refuses headless runs; Qwen and Gemini answer "not signed in" until you sign in once |
| P2 | Add an Ollama endpoint with a dummy key, Test, then Remove key | Key appears in Windows Credential Manager as `agent-hub/ai/<name>` and is gone after removal; `settings.json` and the hub log never contain it |
| P3 | Assistant (if on) and dictation cleanup on the Ollama endpoint | "Fully local" badge; cleanup works with the network cable unplugged |

## Mission control, timeline, composer, split pane (M4, `apps/desktop/src/features/{mission,timeline,composer}/`, `features/terminal/`)

Preparation: `npm --prefix apps/desktop run tauri dev`; Claude Code and Codex integrations installed (Codex hooks approved in `/hooks`); a workspace that is a git repository with a commit; a speech model downloaded for M4-3. Steps send real keys into live agents, so they need the user at the desktop (AGENTS.md rule 6).

| # | Steps | Expected |
|---|---|---|
| M4-1 | Claude Code pane: type a one-line message in the composer, `Enter`; then a three-line message (`Shift+Enter` between lines), `Enter` | Each message arrives as one prompt and is submitted once (no "pasted text" left waiting, no extra empty prompt); the multi-line one keeps its line breaks; the composer clears; focus stays in the composer |
| M4-2 | Same as M4-1 in a Codex pane; then in a plain PowerShell tab (send button) with a multi-line message | Codex: as in M4-1 (the 40 ms Enter delay is enough – note if Enter gets swallowed into the paste). PowerShell: the multi-line paste warning appears first; with "Paste" each line runs |
| M4-3 | Composer mic: click, speak, click again; then start, press `Ctrl+Alt+D` | Text lands at the caret in the composer (not in the terminal, clipboard unchanged); the same overlay as live dictation; the hotkey stops the composer recording. With the global dictation shortcut turned off the mic still works |
| M4-4 | `Win+Shift+S` a region, `Ctrl+V` in the composer, send to Claude Code | `.kotilo/attachments/screenshot-….png` created in the workspace, chip shown, the one-time `.gitignore` hint appears once (never again after "Got it", also after a restart); the agent receives `@.kotilo/attachments/…png` and reads the image; `.gitignore` itself is untouched |
| M4-5 | Composer `@` + part of a file name, `↓`, `Tab`; `Esc` in the composer | Suggestions from the workspace, the relative path inserted; `Esc` returns focus to the terminal and terminal keys work normally |
| M4-6 | Saved prompts: save a message, restart the app, insert it, filter, delete it; then Collect diagnostics | Prompt survives the restart (`%APPDATA%\kotilo\settings.json` → `composer.savedPrompts`); insert puts it at the caret; the diagnostics zip has only `savedPromptCount`, no prompt text |
| M4-7 | Split: Claude Code and Codex tabs side by side (tab menu "Split right", then again by dragging a tab onto the right half, then the header split button); make the window narrow; trigger a permission prompt in the right half and click its "Needs permission" pill | Both agents run and render at the right width (no garbled TUI after resize); the popover stays inside the right half and scrolls; its keys go to the right agent; the timeline switches when you click into each half |
| M4-8 | In a split, close the split with each half's ×, with the tab menu "Close split", and by closing one half's tab; restart the app while split | No terminal closes or restarts except the one whose tab was closed; the split comes back after the restart (agent tabs show their "Start" prompt as usual) |
| M4-9 | Timeline with a live Claude Code session: ask it to read a few files, edit one, run a command, and keep a to-do list (TodoWrite) | Activity rows appear within about a second, newest first, with read/edit/command letters, running → done with durations; a "New prompt" line per prompt; the plan shows the to-do items with `done / total`; a denied permission shows "denied" |
| M4-10 | Same session: open Changed files; click the edited file; edit a file in another editor; `git commit` from an external terminal | Edited file listed under the agent's group with `+n −m`, a Bash-made change under "Other changes"; the diff tab shows HEAD ↔ working copy read-only; the external edit appears after ~1 s; after the external commit the list empties after the next file event or the refresh button |
| M4-11 | Restart the background service (kill `Hub.Service`) during a session | The timeline starts empty and fills again with the next tool call; no activity text in `%LOCALAPPDATA%\kotilo\hub\logs` or `hub.db` |
| M4-12 | Overview (`Alt+2` or `Alt+3`), Live sessions, with two in-app agents and one agent started in an external terminal; switch filters; click a card; minimise the window for a while | Cards show the last 5 lines of each pane, updating about once a second; the external session says it has no preview and has no answer buttons; filter counts match; a click opens the right workspace and tab with the terminal focused; no CPU use from previews while minimised |
| M4-13 | `Alt+1` … `Alt+9` with focus in a terminal, in the composer and on Settings; `Ctrl+,` | Alt+2 and Alt+3 open Overview, Alt+9 Dictation, `Ctrl+,` Settings; the rail tooltips show the same numbers; nothing reaches the agent |

## Mascot (M6, `apps/desktop/src/features/mascot/`, `src-tauri/src/platform/mascot/`)

Preparation: stop any running dev app, `dotnet build hub/AgentHub.sln` (tauri dev does not rebuild the hub), then `npm --prefix apps/desktop run tauri dev`; Claude Code (or Codex) integration installed. Steps click and drag on the real desktop, so they need the user (AGENTS.md rule 6).

| # | Steps | Expected |
|---|---|---|
| M6-1 | Fresh settings (or an older settings file): start the app, start an agent and let it work | The mascot is off; the one-time "Mascot suggestion" card appears once; **No thanks** never shows it again (also after a restart); on a second profile **Turn on** shows the snail |
| M6-2 | Mascot on, taskbar at the bottom: run an agent turn, then let it finish; trigger a permission prompt; answer it; let a turn end with a question | Snail stands asleep (dim, Zz) → walks along the top of the taskbar while working, turns at the screen edges → short hop when the turn ends (with "Celebrate finished work") → stops with red halo and "!" on the permission → "?" when waiting for input; colours change within about a second |
| M6-3 | Click the snail in each state; type in Notepad first, then click | Permission/input/error: Kotilo comes to the front on the agent that waited longest with its terminal focused; sweat: Usage; sleep/work/done: Kotilo comes to the front. The snail window itself never shows in Alt+Tab or the taskbar |
| M6-4 | Right-click the snail; choose each item; also open the menu and click elsewhere | Menu at the cursor with "Hide for 1 hour", "Turn off mascot", "Mascot settings…"; hide → gone, Settings shows "Hidden until …" and **Show now** brings it back; turn off → gone and the toggle is off; settings → Settings → Mascot; clicking elsewhere closes the menu |
| M6-5 | Drag the snail along the taskbar; restart the app | It follows the pointer horizontally only, faces the drag direction, walking pauses while dragging; the position is kept after the restart |
| M6-6 | Settings → Mascot: sizes Small/Medium/Large; placement "Sit in the corner" and back | 32/48/64 px snail, never clipped; corner = bottom right of the work area, no walking or dragging; back to taskbar resumes walking |
| M6-7 | Move the taskbar to the top / left / right (or turn on auto-hide), with an agent working | The snail walks along the bottom of the work area (no climbing); no flicker; returns to the taskbar top edge when the taskbar is back at the bottom |
| M6-8 | Display scale 100 % → 150 % while the snail is visible; with two monitors, change which one is primary | The snail keeps its size in logical px and re-lays out within ~2 s; it stays on the primary monitor |
| M6-9 | Play a video full screen, start a full-screen game, start a PowerPoint slide show | The snail hides within ~2 s and comes back after leaving full screen |
| M6-10 | Windows Settings → Accessibility → Visual effects → Animation effects off, with an agent working; then watch Task Manager with the snail standing | No walking, bobbing or halo pulse (state still shown by colour and bubble); with the snail standing, no measurable CPU from Kotilo's mascot |

## Assistant popup (M7, `apps/desktop/src/features/assistant/`, `src-tauri/src/platform/assistant/`, `hub/Hub.Service/Api/AssistantEndpoints.cs`)

Preparation: stop any running dev app, `dotnet build hub/AgentHub.sln`, then `npm --prefix apps/desktop run tauri dev`; Settings → AI: Assistant on, provider Claude Code (later also Codex and an OpenAI-compatible endpoint such as Ollama). Steps press global hotkeys on the real desktop, so they need the user (AGENTS.md rule 6).

| # | Steps | Expected |
|---|---|---|
| M7-1 | Focus Notepad, press `Ctrl+Alt+Space`; type a question, `Enter` | The popup appears at the bottom right of the monitor under the cursor with rounded corners (no square frame), focus in the message box; the answer streams in; no Alt+Tab entry, no taskbar button |
| M7-2 | Ask a follow-up that needs the first answer ("make it shorter"); ask for code | The assistant uses the earlier turn; code renders highlighted with a copy button that works |
| M7-3 | During a long answer press `Esc`; then `Esc` again; reopen with the hotkey | First `Esc` stops (partial text kept, "stopped"); second closes; reopening shows an empty new chat. Starting a new question right after a stop gives no "busy" error |
| M7-4 | Hotkey while the popup is open and focused; click another app, press it again | Focused → hides; in the background → comes back focused with the chat kept |
| M7-5 | Settings → AI: set the assistant shortcut to the dictation shortcut; then to one another app holds (e.g. one registered by another tool); turn the assistant off in Settings → Modules | Same as dictation → field error on save; taken by another app → "Shortcut is used by another app"; off → the hotkey does nothing |
| M7-6 | Privacy: with Claude Code, chat a few turns; then look at `~/.claude/projects/` for a new folder/file for the buddy folder, `%LOCALAPPDATA%\kotilo\hub\hub.db` (`buddy_chats` gone) and `%LOCALAPPDATA%\kotilo\hub\logs` | No new Claude session file from the chat; no chat text in the database or logs (only provider, duration, outcome, counts). With Gemini/Copilot/OpenCode as provider the footer warns that the agent keeps its own copy |
| M7-7 | Provider not installed / not signed in / Ollama stopped | The turn shows a clear error with "Settings → AI"; that button hides the popup and brings Kotilo up on Settings → AI |
| M7-8 | Mascot on: click it while it sleeps; right-click → "Open assistant"; click during a permission wait. Dictation hotkey (hold and tap), `Esc` cancel and paste-last afterwards | Sleep click and the menu item open the assistant; the permission click still jumps to the agent; dictation hotkeys behave exactly as before |

## Terminal images and fonts (0.2.1, D-055)

Preparation: `./scripts/fetch-conpty.ps1 -Arch x64 -Into target/debug/conpty`, then `npm --prefix apps/desktop run tauri dev` (or install the release build). A PowerShell profile with oh-my-posh and `fastfetch --logo-type sixel` (the user's own setup), Claude Code and Codex installed.

| # | Steps | Expected |
|---|---|---|
| T-1 | Open a PowerShell tab | oh-my-posh prompt icons render (no boxes); Settings → Terminal says which Nerd Font is used; the fastfetch logo appears as a picture |
| T-2 | Settings → Terminal → font family `Consolas`; then back to the default | Consolas everywhere (icons become boxes); default again → the Nerd Font is back, without a restart |
| T-3 | Run Claude Code and Codex in tabs; resize the window, split the pane, scroll back, select and copy, paste multi-line text, type Turkish characters (ğüşıöç) | Same behaviour as before 0.2.1: no garbled TUI after resize, correct wrapping, copy/paste and characters intact |
| T-4 | `%LOCALAPPDATA%\kotilo\logs\kotilo.log` after start | "terminals: bundled ConPTY from …\conpty" |
| T-5 | Turn off **Use the bundled console host (ConPTY)**, restart Kotilo, run fastfetch again | Log says "using the system ConPTY"; terminals work; the logo does not appear (expected) |
| T-6 | Install the 0.2.1 installer (x64, and ARM64 if available) | `conpty\conpty.dll` and `conpty\OpenConsole.exe` next to `kotilo.exe`; uninstall removes them |

## Unseen work and themes (0.3, D-056, D-057)

Preparation: stop any running dev app, `dotnet build hub/AgentHub.sln`, then `npm --prefix apps/desktop run tauri dev`; Claude Code integration installed, a second terminal outside Kotilo (Windows Terminal) for outside sessions, Windows Terminal installed with at least its built-in schemes. Steps need the real taskbar, real idle time and the user's eyes, so they need the user (AGENTS.md rule 6).

| # | Steps | Expected |
|---|---|---|
| U-1 | Run a Claude Code turn in Windows Terminal (outside Kotilo) and let it finish; look at Kotilo without clicking | Inbox and Overview: the session turns blue **Done** and shows under the **Done** filter; the Kotilo taskbar button shows a blue badge with 1 |
| U-2 | Click that outside session's inbox row | It becomes Idle, leaves the **Done** filter; the badge disappears |
| U-3 | Let two outside turns finish; click **Mark all as seen** on Overview | Both sessions Idle, badge gone, the button hides; after a hub restart they stay seen |
| U-4 | Run an agent in a Kotilo pane, switch to another tab and let it finish; then open that tab | Blue Done and badge 1 while away from the tab; opening it clears the badge, and the hub session is Idle on Overview too |
| U-5 | One finished unseen turn plus a pending permission; answer the permission; open the finished one; check with a light and a dark Windows taskbar | Orange badge 2 while the permission waits → blue 1 when only finished work is left → no badge at 0; digits readable on both taskbars (10+ shows 9+); a screen reader reads e.g. "1 finished, 1 needs attention" |
| U-6 | Settings → Agents: **Summary when I'm back** on, minutes 1. Let a turn finish, leave mouse and keyboard alone > 1 min, then move the mouse | Exactly one toast "While you were away: 1 finished" (plus the usual "completed" toast while away); repeat with nothing pending → no toast; repeat with Do not disturb on → no toast |
| U-7 | Settings → Notifications: **Remind me about finished work I haven't looked at** on, 1 minute, Save; let a turn finish and don't look at it; restart the hub after the reminder | One toast "<project>: Finished work waiting for you" about a minute after the turn; no second one for the same turn, also after the restart; a new turn left unseen reminds again |
| U-8 | Mascot on: let a turn finish and do not look at it; then click the snail | After the short hop the snail stays calm blue (no walking) instead of sleeping; the click opens the oldest unseen work; once seen it goes back to sleep; a permission or working agent still wins |
| U-9 | Settings → Appearance: switch the dark theme through Catppuccin Mocha, Tokyo Night, Dracula, Nord, Gruvbox Dark; Light mode with Catppuccin Latte, Solarized Light, GitHub Light | Whole app and every open terminal change at once without reopening tabs; text, faint labels, status pills and buttons stay readable; agent colours and the mascot do not change; the editor background follows the theme |
| U-10 | Mode System, dark theme Tokyo Night, light theme Rosé Pine Dawn; switch Windows between dark and light app mode | Kotilo follows Windows within a moment, using the picked theme for each mode |
| U-11 | Settings → Terminal → **Color scheme**: pick Campbell, then an app theme different from the current one, then **Same as app** | Only the terminals change (background of the whole terminal area included, no stripe); live in open tabs; back to the app theme with **Same as app** |
| U-12 | Settings → Terminal → **Import from Windows Terminal…**; tick One Half Dark and one own scheme from `settings.json`; import; pick it; compare with the same profile in Windows Terminal; remove it | The dialog lists the user's schemes and the built-in ones (One Half Dark, Campbell); colours and selection match Windows Terminal; Windows Terminal's files are unchanged (timestamps); **Remove** drops it and a terminal using it falls back to the app theme. Without Windows Terminal the button is disabled with a hint |
| U-13 | Theme Kotilo Dark (default) and Kotilo Light; compare with 0.2.1 screenshots | Look exactly as before: same colours in the UI, the editor and the terminals |

## Fixes after 0.3.0 (0.3.1, D-058)

Preparation: a build that contains the fixes (0.3.1 installer, or `npm --prefix apps/desktop run tauri dev`); Claude Code installed; a workspace open. For F-1/F-2 add a line that changes the folder to your PowerShell profile (`notepad $PROFILE` → `Set-Location ~`), and remove it afterwards if you don't want it.

| # | Steps | Expected |
|---|---|---|
| F-1 | Profile with `Set-Location ~`: open a **New terminal** (PowerShell 7, then Windows PowerShell via the shell menu); run `pwd` | The prompt is in the workspace folder, not the home folder; the rest of the profile (prompt, aliases) still loaded |
| F-2 | Same profile: **New agent ▶** → claude; in Claude ask "which folder are you in?" (or watch the header/project) | Claude starts in the workspace folder; the session shows under the right project in the inbox |
| F-3 | Workspace whose path contains a space and an apostrophe (e.g. `C:\tmp\o'neil test`): New terminal and New agent | Both open in that folder; no PowerShell parse error |
| F-4 | Start Claude in a tab, close Kotilo while it runs, open Kotilo again; click **Start claude** on the restored tab; repeat with **Start shell only** | The buttons react at once: Claude (or the plain shell) starts in the tab |
| F-5 | Let a terminal exit (`exit`), then use the **Restart** and **Close** buttons on the bar at the top; open search with `Ctrl+Shift+F` and use its arrows/× | All buttons react to the mouse |
| F-6 | Settings → About and diagnostics: **Keep running in the tray…** on; close the window with ✕ while an agent works | Window hides, a Kotilo icon is in the tray (maybe under the ^ overflow); the agent keeps working; notifications still arrive |
| F-7 | Left-click the tray icon; then close again and right-click → **Show Kotilo** | The window comes back in front with its tabs intact each time |
| F-8 | Open a file in the viewer, change it without saving, close the window (hides), then tray → **Quit Kotilo** | The window comes back with the unsaved-changes prompt; Cancel keeps the app running; Discard quits; the agents' processes are gone (Task Manager) |
| F-9 | Turn the setting off | The tray icon disappears at once; closing the window quits the app as before (D13) |
| F-10 | Rebuild/restart the hub first. Ask Claude something that makes it use its question tool ("ask me with AskUserQuestion which of two colours I prefer"); then ask for a plan in plan mode (Shift+Tab) and let it finish | No permission card for either: the pane shows "waiting for input" and the question is answered in the terminal itself (arrows, Tab, Enter work there) |
| F-11 | Click into the terminal, let Claude ask for a real permission (e.g. a Bash command) | The focus stays in the terminal and typing goes to Claude; the card is in the Agents panel (D-094) |
| F-12 | Switch to another app while Claude works; come back after the card appeared | The terminal or composer that had the focus keeps it; text typed there is never moved to the card |
| F-13 | Allow a request from the card | The row says "Allow sent", then "Allowed, confirmed"; nothing covers the terminal |
| F-14 | Add a second workspace; on the **Workspaces** tab click the other one; on **Files** open the "name ▾ branch" switcher, search and pick; Ctrl+1 / Ctrl+2 | Each switches the active workspace (● moves); a click on the list jumps to **Files**, the switcher stays on it; the **Workspaces** tab shows a red number while an agent in another workspace waits for permission |
| F-15 | Copy a line of text; right-click into Claude's prompt, then into a plain PowerShell prompt; in Claude also try Shift+right click | Each pastes the text exactly once; selecting text and right-clicking still copies it |

## Performance and second-machine fixes (0.3.2, D-060)

Preparation: a 0.3.2 build; Claude Code installed; Task Manager → Details sorted by CPU; two or three Claude panes open.

| # | Steps | Expected |
|---|---|---|
| G-1 | In a Claude pane ask for a long-running script (e.g. `python -c "while True: pass"` started in the background); `/exit` Claude but keep the tab | A strip "Agent exited – 1 process still running: python.exe" appears within a few seconds; **Stop** ends the process (Task Manager) and the strip goes away |
| G-2 | Same as G-1, then close the tab instead of pressing Stop | The script process is gone from Task Manager within a few seconds |
| G-3 | Make Claude ask for a command that matches an `ask` rule while auto mode is on (only "1. Yes / 2. No") | The pane turns red (needs permission) even if no hook arrives; the card shows **Allow** and **Deny**, no "Always" option in Details |
| G-4 | A normal Bash permission with the 3-option dialog | **Details** shows a button with Claude's own "don't ask again …" text; pressing it picks option 2 in the terminal |
| G-5 | Let a background subagent run ("Waiting for 1 background agent to finish") | Status stays yellow (Working) with "Background: <name>" until the subagent finishes; only then blue/done and the completed toast |
| G-6 | Opus 5.5 session with ~150k tokens: compare the pane's Context bar with Claude's `/context` | Both show about 15 % (1M window), not 75 % |
| G-7 | After a busy agent turn, leave Kotilo idle and unfocused for 5 minutes | kotilo, kotilo-hub and WebView2 processes stay near 0 % CPU |
| G-8 | Timeline with a long activity list: drag the splitter between Activity and Changed files; restart the app | Both parts scroll on their own; the split is kept after the restart |
| G-9 | Agents list and pane status in each state (working, permission, question, done, idle) | Each state has its own small icon in the state colour; the working icon spins unless reduced motion is on |
| G-10 | Open an image with sixel output (e.g. `img2sixel`), then check the log | The image renders; no "WebAssembly … Content Security Policy" error in the log |
| G-11 | Settings → About → diagnostics zip | Contains `hub-logs/` with the recent hub log; no repeated "taskbar: overlay icon not set" lines in the app log |

## macOS beta (U-3, D-062)

For an outside tester on a real Mac. Preparation: macOS 14 or later; Claude Code installed the usual way (e.g. `npm i -g @anthropic-ai/claude-code` or Homebrew), ideally a second agent (Codex or Gemini) too; the `.dmg` for the Mac's chip (`aarch64` = Apple Silicon, `x64` = Intel). Please note the macOS version, chip and login shell (`echo $SHELL`). Logs: `~/Library/Application Support/kotilo/logs` (app) and `~/Library/Application Support/kotilo/hub/logs` (hub); Settings → About → diagnostics zip collects both.

**Which file:**  → About This Mac shows the processor.

| About This Mac shows | Download |
|---|---|
| **Chip: Apple M1 / M2 / M3 / M4** | `Kotilo_<version>_aarch64.dmg` |
| **Processor: Intel …** | `Kotilo_<version>_x64.dmg` |

The `.app.tar.gz` and `.sig` files are for automatic updates and are not needed. Files are on GitHub → kotilo-dev/kotilo → Releases (a draft release is visible to maintainers only; send the tester the `.dmg` directly in that case).

**First start:** the app is not signed or notarized by Apple yet, so macOS blocks it the first time.

1. Open the `.dmg` and drag Kotilo into **Applications**.
2. Try to open Kotilo; when the warning appears, click **Done**.
3. System Settings → **Privacy & Security**, scroll down, click **Open Anyway** next to Kotilo and confirm.
4. If macOS says "Kotilo is damaged", run this in Terminal and open it again:
   ```
   xattr -dr com.apple.quarantine /Applications/Kotilo.app
   ```

**Smoke test (about 15 minutes; decides whether a public preview goes out):** MAC-1 to MAC-6.

| # | Steps | Expected |
|---|---|---|
| MAC-1 | Open the .dmg, drag Kotilo to Applications, double-click it; on the warning click **Done**, then System Settings → Privacy & Security → **Open Anyway** → password → **Open** | Kotilo opens; later starts need no extra step |
| MAC-2 | Start Kotilo from the Dock or Finder (not from a terminal); open a terminal tab | The terminal opens with your login shell and your normal PATH (`which claude`, `which git` find them); no "install command line developer tools" dialog appears |
| MAC-3 | Settings → Agents → Agent integrations: install the Claude Code integration | Shows installed; Claude Code is listed as detected |
| MAC-4 | Start Claude Code in a tab and give it a small task that needs a permission (e.g. run a shell command) | The pane goes Working → Needs permission (permission card) → Done; **Allow** on the card answers Claude in the terminal |
| MAC-5 | Overview and Usage pages after MAC-4 | The session appears with its project; usage/cost numbers are filled in |
| MAC-6 | Quit with ⌘Q, start Kotilo again | Quits within a few seconds; Activity Monitor shows no leftover `kotilo-hub`, `claude` or `node` from Kotilo; the app reopens normally |

**Full checklist:**

| # | Steps | Expected |
|---|---|---|
| MAC-7 | In a pane: `echo $AGENTHUB_DATA_DIR` | `~/Library/Application Support/kotilo/hub` (expanded) |
| MAC-8 | Install the Codex (or Gemini) integration, run that agent, let it use a tool | The pane status changes as in MAC-4; the hub log has no hook errors. For Codex: approve the hook once in Codex's `/hooks` if it asks |
| MAC-9 | With a slow or unusual shell setup (fish, or a `.zshrc` that takes a few seconds) start Kotilo from the Dock | Kotilo is usable within about 5 s; the app log has a line `login shell PATH: …` |
| MAC-10 | In a plain shell tab run `sleep 1000 &` and `nohup sleep 1000 &`, then close the tab | Both `sleep` processes are gone in Activity Monitor within a few seconds |
| MAC-11 | Close a tab while Claude Code is working | Kotilo asks/waits for the agent to stop; afterwards no `claude`/`node` from that tab remains |
| MAC-12 | In Claude run a long background script, then `/exit` but keep the tab | A strip "Agent exited – 1 process still running" appears; **Stop** ends the script but not the shell |
| MAC-13 | Open a file in the editor, change it without saving, press ⌘Q | The Save / Discard / Cancel prompt appears; Cancel keeps the app open |
| MAC-14 | Settings: turn on "Keep running in the tray"; close the window; click the Dock icon; then ⌘Q | Closing hides the window; the Dock click brings it back; ⌘Q quits (with the prompt if something is unsaved) |
| MAC-15 | Terminal: select text, ⌘C, then ⌘V | Copies and pastes once (not twice) |
| MAC-16 | Terminal: Ctrl+C while a command runs, with and without a selection; Ctrl+V in Claude Code with an image on the clipboard | Ctrl+C always interrupts; Ctrl+V goes to Claude (image paste) |
| MAC-17 | ⌘-click a URL and a file path printed in the terminal | The URL opens in the browser; the file opens in Kotilo's viewer |
| MAC-18 | ⌘⇧P (command palette), ⌘, (settings), ⌘B, ⌘1…⌘9, Option+1…9, Ctrl+Tab, Ctrl+` | Each does what the palette lists next to it; nothing is typed into the terminal; the palette shows ⌘/⇧/⌥ symbols |
| MAC-19 | ⌘W in the editor and in a terminal | Closes the editor tab / does nothing harmful; the main window does not close |
| MAC-20 | Menu bar: Kotilo → About, Hide (⌘H); Edit → Copy/Paste in the editor; View → full screen | All work |
| MAC-21 | Right-click a file in the workspace tree | The menu says "Reveal in Finder" / "Open in Finder" and they work |
| MAC-22 | Notifications: let an agent finish while Kotilo is in the background | A macOS notification appears (allow notifications when asked) |
| MAC-23 | Tray icon (with "Keep running in the tray" on) in light and dark menu bar | Visible in both (a full-colour icon is expected for now) |

## Review loop, sessions, terminal extras, quick commands (0.4.0, D-065…D-069)

Preparation: a 0.4.0 build; Claude Code and Codex installed with Kotilo's hooks; a git workspace with a few uncommitted changes; a shell tab and a Claude tab open.

| # | Steps | Expected |
|---|---|---|
| R-1 | Settings → Appearance → Background opacity 70 %, then Blur the background on and off | The desktop shows through the window and terminals while text stays sharp; blur changes at once; 100 % is solid again |
| R-2 | With 70 % opacity open a file, a diff and a Markdown file in edit mode | Editors show the translucent background, no black blocks; text is readable |
| R-3 | Open a changed file's diff, add notes on one line and on a selection (+, C, right-click), edit one, resolve one | Cards sit under their lines, keyboard reachable; the timeline row shows the open note count |
| R-4 | **Send N notes to…** → the Claude pane | The pane opens and its message field holds one prompt with file:lines, the code and the notes; nothing is sent until you press Enter; Claude can act on it |
| R-5 | Let the agent change the noted lines, reopen the diff | Notes follow moved lines; a note whose lines are gone says "Lines changed" |
| R-6 | Sessions (Alt+8): search, This workspace / All, group by agent, 30 days | Past Claude and Codex sessions are listed with model, tokens and cost; no prompt text anywhere |
| R-7 | **Resume** an ended Claude session and an ended Codex session | A new tab in the session's folder runs `claude --resume <id>` / `codex resume <id>` and the agent shows the old conversation |
| R-8 | In the shell tab run `tmux` (WSL/Git Bash) or `vim`, copy a selection with the program's own copy (OSC 52) | The text is in the Windows clipboard; with the setting off it is not |
| R-9 | Start a TUI (e.g. `htop` in WSL), kill it from another terminal, then tab menu → **Reset terminal** | Mouse clicks and arrow keys behave normally again without restarting the shell |
| R-10 | Tab menu → **Copy recent output**; plain click on a URL and on a `src/foo.ts:12` path | The output is in the clipboard; the click shows Open / Copy; Ctrl+click still opens at once |
| R-11 | Settings → Quick commands: add a shell command (all workspaces) and a prompt limited to this workspace | Both are listed; the prompt also appears in the Claude pane's saved prompts, not in another workspace |
| R-12 | Lightning button → the shell command, with the shell tab active | The command is typed and runs in that shell |
| R-13 | Same with the Claude tab active | The command starts in a new tab; nothing is typed into Claude |
| R-14 | Ctrl+Shift+P → "Prompt: <name>" | The prompt lands in Claude's message field, not sent |

## Claude Code auto mode and background work (D-070, D-071)

Preparation: a build from these changes (stop the dev app, `dotnet build hub/AgentHub.sln`, then `npm --prefix apps/desktop run tauri dev`; `tauri dev` alone keeps the old hub); a Claude tab in auto mode. For S-3, add `"permissions": {"ask": ["Bash(echo kotilo-test*)"]}` to a test project's `.claude/settings.local.json` and remove it afterwards.

| # | Steps | Expected |
|---|---|---|
| S-1 | Ask Claude to run a command that takes a few minutes in the foreground (e.g. a test suite) | The pane and the Agents panel show working throughout; "Needs permission" never appears |
| S-2 | Ask Claude to start a shell of at least 12 minutes in the background, and let the turn end | "Background: …" shows; it stays after 60 seconds and after 10 minutes, with no completed toast. When the shell ends Claude wakes by itself and the toast comes when that turn ends |
| S-3 | Ask Claude to run `echo kotilo-test`, then leave the keyboard alone | After about six seconds "Needs permission" and the permission card show the command; allowing it from the card returns to working. **If the card never appears, this blocks the release** |
| S-4 | On an OSC 8 link in a terminal: Ctrl+click, then plain click and **Open** | The link opens once each time, not twice |
| S-5 | Claude Code in fullscreen mode (`/tui fullscreen`): Ctrl+click a link in its output, then Ctrl+Shift+click it | Each opens the browser once (the first by Claude Code itself, the second by Kotilo). A plain-text file path in the same output opens in the viewer on Ctrl+click |
| S-6 | After Claude Code read and edited a few files, press `Ctrl+Shift+O` in its terminal (also the header button); try each action | The panel lists only existing files, newest first; the preview shows the mentioned line; open in viewer, default app, reveal and both copy actions work; Esc closes and focus returns to the terminal |

## Kotilo Deck companion (0.5, D-072)

Preparation: an installer build from these changes (`./scripts/release.ps1 -Arch x64`; the scheme and single-instance only work in release builds), Kotilo Deck 1.0.1 or later from https://github.com/kotilo-dev/kotilo-deck/releases, its Agent Status widget on a workspace. Log: `%LOCALAPPDATA%\kotilo\logs\kotilo.log` (lines start with `deck:`).

| # | Steps | Expected |
|---|---|---|
| K-1 | Start Kotilo with the deck already running | Within about 2 s the widget shows the open agents with their state; Settings → Agents shows "Connected to Kotilo Deck 1.0.1" (or the installed version) |
| K-2 | Start a Claude tab and ask for a command that needs permission | The deck shows the request (command text) with Approve/Deny; tapping Approve on the deck runs it in Kotilo and the row shows "Allow sent", then "Allowed, confirmed" |
| K-3 | Ask again and answer with the card in Kotilo | The request disappears from the deck at once |
| K-4 | Quit the deck, wait a minute, start it again | Kotilo reconnects within 30 s; the log has `deck:` lines only at info/debug, no warnings or errors |
| K-5 | Start a pomodoro on the deck, pause it, resume it | The status bar shows "Focus" and a countdown, "(paused)" while paused; the chip disappears when the deck quits |
| K-6 | Click "Open Kotilo desktop" on the deck while Kotilo is minimized or in the tray | The Kotilo window comes to the front; no second Kotilo starts |
| K-7 | Turn off Settings → Modules → Kotilo Deck and Pomodoro | The deck shows the desktop as disconnected; turning it on reconnects within a few seconds |
| K-8 | Close the deck and use Kotilo for a while | No dialogs, no errors; `~/.kotilo/companion.token` exists (created by whichever app started first) |

## Worktrees (0.6, D-073)

Preparation: stop the dev app, `dotnet build hub/AgentHub.sln` (the hub has a new migration), then `npm --prefix apps/desktop run tauri dev`. Use a throwaway clone of a small repo as the workspace (workspace root = repo root) with a clean working copy and at least one commit.

| # | Steps | Expected |
|---|---|---|
| W-1 | Start "New agent in worktree…", name `try one`, pick Claude Code | `.kotilo/worktrees/try-one` and branch `kotilo/try-one` exist (`git worktree list`); a new tab runs Claude there and shows a worktree badge; `.kotilo/` does not appear in `git status`; `.gitignore` unchanged |
| W-2 | Start a second worktree agent (`try two`, Codex or another agent) and let both change files | Each agent changes only its own folder; the file tree and Ctrl+P do not list files from `.kotilo/worktrees`; the Worktrees tab (left column) shows both with dirty counts |
| W-3 | Check the agent header, Overview and the Sessions page for the worktree agents | Project = the main repo, branch = the worktree's branch; usage counts under the main project |
| W-4 | Let one agent commit, then **Compare** | Changed files show (committed and uncommitted); a diff opens with the merge base on the left; editing a file in the worktree reloads the open diff |
| W-5 | **Merge** while the worktree still has uncommitted changes | Refused with "commit in the worktree first"; nothing changes in the main checkout |
| W-6 | Commit everything in the worktree, **Merge** (normal) | Merge commit on the base branch in the main checkout; cleanup is offered |
| W-7 | Make both worktrees change the same line, merge one, then merge the other | The second merge reports a conflict with the file list; the main checkout is clean afterwards (`git status`) |
| W-8 | **Squash merge** a worktree with two commits | One commit with the given message on the base branch |
| W-9 | **Remove** a worktree whose agent is still running | Its terminal tabs close first, then the folder and (if chosen) the branch are gone; no "file in use" error |
| W-10 | **Remove** a dirty / unmerged worktree | A second, explicit confirmation is asked; cancelling keeps everything |
| W-11 | Resume a worktree agent's session from the Sessions page | The terminal opens in the worktree folder and the agent finds its session |
| W-12 | Open a workspace that is a subfolder of a repo, and one that is not a repo | The Worktrees panel explains why worktrees are not available; no errors |

## Docs check (0.7, D-074)

Preparation: `npm --prefix apps/desktop run tauri dev` (no hub change). Use a throwaway clone with a few Markdown files and at least one commit; the Kotilo repository itself is a good second test (it has real findings).

| # | Steps | Expected |
|---|---|---|
| DC-1 | **Workspaces** tab → right-click the workspace → **Check docs** | The Docs tab opens with a summary; agent files (`AGENTS.md`, `CLAUDE.md`) come first; doc files with findings get red/amber dots in the file tree |
| DC-2 | In a doc, add `` `src/does-not-exist.ts` `` and a link `[x](src/gone.ts)`, save | Within ~2 s the doc shows both as missing paths with their lines; clicking one opens the doc at that line |
| DC-3 | Add `.kotilo/docs.toml` with a `[[doc]]` that covers a code file, commit, then change and commit that code file | The doc turns stale; "why stale" lists the commit and the file; clicking the file opens its diff since the baseline |
| DC-4 | **Mark reviewed** on the stale doc | Confirmation mentions `.kotilo/docs.toml`; afterwards the doc is no longer stale; docs.toml has `reviewed = "<HEAD>"` and keeps its comments; `git status` shows docs.toml (not other `.kotilo/` files) |
| DC-5 | Break docs.toml (invalid TOML), then **Mark reviewed** | An "invalid docs.toml" error; the file is unchanged; Markdown findings still show |
| DC-6 | Start an agent, then **Update with agent…** on a doc with findings | The agent picker lists the running agent; the prompt appears in its composer and is not sent until you send it |
| DC-7 | Settings → Files: turn off the docs badges | The dots disappear from the tree; the Docs tab still works |
| DC-8 | In a repo created before 0.7 that has a Kotilo worktree, create a new worktree | `.git/info/exclude` now has `.kotilo/*` and `!.kotilo/docs.toml` instead of `.kotilo/`; no duplicate block |
| DC-9 | In a terminal: `"%LOCALAPPDATA%\kotilo\kotilo-docs.exe" check` in the repo (dev build: `target\debug\agenthub-docs.exe`) | One line per finding, summary last, exit code 1 (`echo %ERRORLEVEL%`); `--json` prints the report; in a clean repo exit 0 |
| DC-10 | Turkish UI | The Docs tab, menu entries and confirmation are Turkish |

## Usage extras (0.8, D-075)

Preparation: `npm --prefix apps/desktop run tauri dev` (no hub change). Have at least one agent with some usage today; for the waiting items start an agent and let it ask for a permission.

| # | Steps | Expected |
|---|---|---|
| U8-1 | Start Kotilo with "Keep running in the tray" **off** | The tray icon is there; closing the window still quits the app and removes the icon |
| U8-2 | Hover the tray icon | Tooltip: app name, today's tokens and cost, the block's time left, the highest limit, "n agents waiting" when any |
| U8-3 | Right-click the tray icon | Info lines (today, 5-hour block or "No active 5-hour block", one line per limit) are greyed out; Show/Quit at the bottom |
| U8-4 | Let an agent ask for a permission, then open the tray menu | "Waiting for you" lists it as `project · agent · Needs permission`; clicking it brings the window up on that agent's terminal |
| U8-5 | Work for a few minutes, reopen the menu | Today's numbers moved; the icon does not flicker or rebuild constantly |
| U8-6 | Usage page → **Weeks** | 12 weekly bars ending with the current week; the change vs last week shows next to the switch; Cost and the agent filter work in this view too |
| U8-7 | Turkish UI | Tray lines, tooltip and the Gün/Hafta switch are Turkish; the change reads like `%-14` |
| U8-8 | Linux (VM) | The tray menu shows the same lines (no tooltip on Linux) |


## Agent context (0.9, D-076)

Preparation: `npm --prefix apps/desktop run tauri dev` (no hub change). Use a workspace with a `CLAUDE.md` that imports another file (`@AGENTS.md`), a subfolder with its own `CLAUDE.md`, and a `.mcp.json` with one server that has an `env` token.

| # | Steps | Expected |
|---|---|---|
| CX-1 | Right-click the workspace → **Agent context…** | The "Agent context" tab opens in the viewer; agent = the one running in the workspace (else the first supported) |
| CX-2 | Look at **Always loaded** for Claude Code | `CLAUDE.md` and the imported `AGENTS.md` ("imported by CLAUDE.md"), `~/.claude/CLAUDE.md` if you have one; token totals at the top |
| CX-3 | Look at **On demand** | The subfolder's `CLAUDE.md` is listed as on demand |
| CX-4 | **MCP servers** | The `.mcp.json` server shows transport, executable name and "1 hidden secret"; hovering shows only the key name, never the value; the config files looked at list `~/.claude.json` twice with "user" and "local" |
| CX-5 | Click a file inside the workspace, then `~/.claude/CLAUDE.md` (or another home file) | The workspace file opens in a viewer tab; the home file opens as a read-only preview inside the context tab |
| CX-6 | Switch the agent to Codex, then to a user adapter without a `context` section | Codex lists `AGENTS.md` and its 32 KiB limit; the user adapter shows "No context data" |
| CX-7 | Edit `CLAUDE.md`, then **Refresh** | The size and token numbers change |
| CX-8 | Palette **Agent: Show context**, and the **Agent context** button in an agent pane | Both open the tab; the pane button opens it with that pane's agent |
| CX-9 | Turkish UI | Tab, sections, badges and menu entries are Turkish |


## Claude Code plan limits (D-078)

Preparation: a real Claude Pro or Max login (API-key users get no limit data), Kotilo running with a working Claude Code hook install. Back up `~/.claude/settings.json` first; Kotilo also writes a timestamped backup next to it.

| # | Steps | Expected |
|---|---|---|
| PL-1 | Settings → Agents → Claude Code | A "Show plan limits (status line)" switch, off |
| PL-2 | Without your own `statusLine`: turn it on, start `claude`, send one prompt | `settings.json` has `statusLine.command` pointing at `kotilo-statusline.exe` in `%LOCALAPPDATA%\kotilo\hub\bin`; under the prompt a line like `5h 42% (2h10m) · wk 18% · ctx 37%` |
| PL-3 | Overview, the Claude pane's header strip, tray menu | "Claude Code · 5-hour" and "Weekly" meters with the same percentages (within one render) |
| PL-4 | Turn the switch off | The `statusLine` key is gone, the line under the prompt is empty again; the other settings are untouched |
| PL-5 | With your own `statusLine` (for example `{"type":"command","command":"bash ~/sl.sh","padding":1}`): turn it on | An info line shows your command; Claude's line is yours followed by `· 5h … · wk … · cache …`; limits show in Kotilo; `padding` is kept |
| PL-6 | Turn it off again | Your original command is back in `settings.json`, `padding` included |
| PL-7 | Quit Kotilo, keep Claude running | The status line keeps working (summary or your own line) with no delay |
| PL-8 | Break `settings.json` (invalid JSON), open the settings page | The switch is disabled with a note; the file is not modified |
| PL-9 | Send a prompt, wait; leave the session idle past the cache TTL (5 min or 1 h) | `cache NN% (Xm)` after the reply (the minutes refresh only when Claude re-renders), then `cache NN% cold` at expiry without a new prompt |

## Workspace groups and agent sections (D-080)

Preparation: at least four workspaces, two agents in different states (one waiting for permission helps).

| # | Steps | Expected |
|---|---|---|
| WG-1 | Workspaces tab with no groups | The list looks as before, no headers |
| WG-2 | Right-click a workspace → Move to group… → New group…, type "Work", Enter | A "Work" header with that workspace; the others under "Ungrouped" at the bottom |
| WG-3 | Move a second workspace into "Work"; try a second group named "work" | It joins the group; the duplicate name shows an error in the input |
| WG-4 | Click the "Work" header; restart Kotilo | The group collapses and is still collapsed after the restart |
| WG-5 | With "Work" collapsed, let an agent in it wait for permission | A red count on the header |
| WG-6 | Keyboard on the list: ↑/↓, Enter/Space/←/→ on a header, F2 and Delete on a header | The cursor never lands on a hidden row; F2 renames the group, Delete on a header does nothing (groups are deleted from the header menu; its workspaces become ungrouped) |
| WG-7 | `Ctrl+1`…`Ctrl+4`, quick switcher in the Files header, Worktrees tab | All follow the grouped order |
| WG-8 | Inbox with agents in several states; collapse "Working"; restart | Sections Needs you, Working, Done and the idle line with counts, empty ones hidden; Needs you has no toggle; "Working" stays collapsed |

## Interface scale and font (D-081)

| # | Steps | Expected |
|---|---|---|
| UI-1 | Settings → Appearance → Interface scale 125 % | Panels, menus, tabs and pages grow at once, no restart; the terminal and the editor text keep their size |
| UI-2 | Restart Kotilo | It opens at 125 % without a visible jump from 100 % |
| UI-3 | 150 % and 175 %: look at the terminal and an editor tab | Text is sharp, columns/rows refit, no clipped panel headers |
| UI-4 | Palette: Increase / Decrease / Reset interface scale | Steps through 90…200 % and back to 100 % |
| UI-5 | Interface font "Segoe UI", then a made-up name, then empty | Segoe UI applies at once; the made-up name falls back to the default font; empty restores the default |
| UI-6 | Settings → Appearance, Editor and Terminal: open "Installed fonts…" and pick a font | The list shows the installed families; the pick applies at once and shows in the text field |

## Watch rules (D-083)

Preparation: `tauri dev` after `dotnet build hub/AgentHub.sln` (dev app closed), a test repository, Claude Code with the integration installed.

| # | Steps | Expected |
|---|---|---|
| WR-1 | Create a dummy `.env`, ask the agent to run `cp .env .env.bak` (not `cat .env`: Claude Code auto-allows read-only commands, so it never asks). In auto mode, or with Bash allow-listed, the card only appears with an ask rule: add `"permissions": {"ask": ["Bash(cp .env*)"]}` to `.claude/settings.local.json`. Allow the command | Permission card shows "Rule: Secret file"; no separate watch toast, the permission toast names the rule; the timeline row has the warning mark |
| WR-2 | Allow-list `Bash(git push:*)` in the agent, ask for `git push --force` to a throwaway remote | No card; a toast "Force push · Bash" (unless the pane is visible in the focused window) |
| WR-3 | Ask for `rm -rf node_modules`, then `rm -rf /tmp/x` (or `Remove-Item -Recurse -Force C:\temp\x`) | First: nothing; second: "Wide delete" |
| WR-4 | Trigger the same rule twice within 5 minutes | Only one toast |
| WR-5 | Settings → Notifications → Watch rules: add a user rule (command `npm\s+publish`), type `npm publish` into "Test a command" | The test lists the new rule; the agent running it shows the badge and toast |
| WR-6 | Put a `.kotilo/watch.json` with one rule into the repo | Settings lists the project as not used; no match until "Use this project's rules" is on, then it matches |
| WR-7 | Break the JSON in that file; add a user rule with an invalid regex | Settings shows the problem (with the line for the file); other rules keep working |
| WR-8 | After the runs: search the Kotilo logs and the hub database for the test commands | No command text, only rule ids |

## Program status and helper agents (D-086, D-087)

Preparation: `tauri dev` after `dotnet build hub/AgentHub.sln` (dev app closed), a workspace, Claude Code and Codex installed with the integration. A status lasts only while a child process runs, so each step runs a small script. In PowerShell: `pwsh -NoProfile -c "[Console]::Write([char]27+']7501;state=working:app=demo'+[char]7); Start-Sleep 30"`.

| # | Steps | Expected |
|---|---|---|
| PS-1 | In a plain bash tab: `sh -c "printf '\e]7501;state=working:app=demo\a'; sleep 30"` | The tab dot shows working; the agents list shows "demo"; about 2 s after the sleep ends it turns idle |
| PS-2 | `sh -c "printf '\e]7501;state=blocked\a'; sleep 30"` with the window unfocused | "Waiting for you" state and a notification (ntfy too if set up) |
| PS-3 | `sh -c "printf '\e]7501;state=done\a'"` on a background tab, then `printf '\e]7501;state=\a'` | Done (unseen) mark that stays after the script ends, then the record disappears |
| PS-4 | Start Claude Code in a tab, run the PS-1 command through its shell tool | Claude's own state is unchanged |
| PS-5 | Settings → Terminal → turn "Let programs report their status" off, repeat PS-1 | Nothing changes |
| PS-6 | Windows, ConPTY check without the UI: `cargo test -p agenthub --lib -- --ignored --nocapture conpty_osc_7501` | Passes: the sequence reaches the reader |
| HC-1 | In a Claude Code tab ask: "Run `kotilo-cli help`, then start a Codex helper that reviews my uncommitted diff and reports back to you" | A Codex tab opens right after the Claude tab with the "└" marker and the helper name; focus stays on Claude; the agents list nests it under Claude; the review arrives in Claude prefixed "[helper codex]" |
| HC-2 | Ask Claude to run `kotilo-cli ls`, `kotilo-cli wait codex` and `kotilo-cli read codex --lines 20` | Table with name/agent/state; wait ends with 0 when Codex finishes; read prints the tail |
| HC-3 | Ask Claude to `kotilo-cli send` to a tab it did not start (give a name of another tab) and `kotilo-cli run notepad` | Both refused with a clear message; nothing typed or started |
| HC-4 | Let the helper hit a permission question, then `kotilo-cli send codex "yes"` | Exit code 2, nothing typed |
| HC-5 | Restart Kotilo | The helper tab is not restored; the parent is |
| HC-6 | Close the parent tab while the helper runs | The helper stays as a normal tab without the marker |
| HC-7 | Settings → Agents → turn "Let agents start helper agents" off, run `kotilo-cli ls` | Refused: "turned off in Settings" |
| HC-8 | macOS: repeat HC-1 and HC-2 | Same behavior (socket under the per-user folder) |
| HC-9 | After the runs: search the Kotilo logs and the hub database for the task and review text | Not found |

## Permission answers beside the terminal (D-094, D-095)

Preparation: `npm --prefix apps/desktop run tauri dev` (no hub change), started outside Kotilo; Claude Code and Codex signed in; two workspaces.

| # | Steps | Expected |
|---|---|---|
| PA-1 | Claude Code: ask for a command that needs permission; **Allow** in the inbox row | The command runs; the row says "Allow sent", then "Allowed, confirmed"; the terminal is neither covered nor redrawn |
| PA-2 | Same with a command that takes a minute (e.g. a test suite) | "Allowed, confirmed" within about a second; "did not accept" never shows while the command runs |
| PA-3 | Again, with **Deny** in the row | Claude stops at its prompt; the row leaves "Needs you" |
| PA-4 | Hide the left column (`Ctrl+Shift+B`), ask again, click the "Needs permission" pill, **Allow** | Nothing opens before the click; the answer works |
| PA-5 | Ask again with a command that takes a minute and answer in the terminal itself | The card disappears within about a second, while the command still runs |
| PA-6 | PA-1 and PA-3 with Codex | As with Claude Code |
| PA-7 | Codex or Claude: a command a watch rule matches (e.g. `git push --force` in a scratch repository without a remote); press `Enter` in the card, then click **Allow** | `Enter` allows nothing, the card says why; the click allows |
| PA-8 | An agent asks in workspace A while workspace B is open; **Allow** from the row | Answered and confirmed; workspace B stays open |
| PA-9 | Answer one request from Kotilo Deck | One key is sent; the row shows the answer |

## Agent inbox and Overview (D-096)

Preparation: as for PA-1; start the app outside Kotilo.

| # | Steps | Expected |
|---|---|---|
| IN-1 | Claude Code in workspace A and Codex in workspace B; let A ask for permission while B is open; **Allow** from the inbox | The command runs in A, B stays open; the counters in the inbox and the status bar change together |
| IN-2 | Start Claude Code in Windows Terminal and let it ask for permission | The inbox lists it under Needs you with "Outside Kotilo · answer in its terminal" and no buttons; Overview shows its card without a preview |
| IN-3 | Let an agent edit two files and finish while another tab is open | Done, not seen: one line of its last answer, the names of the two files; **Review** opens its tab with the timeline and the first diff; the row leaves the section |
| IN-4 | The same with Codex | The line is Codex's last message, not its input hint; below it the changed files, or "n commands run" when Codex wrote them with a command, and **Review** |
| IN-5 | Command palette → "Go to the inbox"; `J`, `K`, then `Enter` on a waiting row, `Esc` on another | Focus moves row by row; Enter allows, Esc denies; with a watch rule hit Enter allows nothing |
| IN-6 | One request visible in the inbox and on Overview: answer it on Overview, go back | One key is sent; the inbox shows the answer |
| IN-7 | Two agents wait; `Ctrl+Shift+A` twice from a terminal | Jumps to the longest wait, then to the other |
| IN-8 | `Alt+3`, palette "Mission control", tray "+n more" (more waiting sessions than the menu lists) | Overview opens each time; `Alt+4` … `Alt+9` open the same screens as before |
| IN-9 | Upgrade from 0.14.0 with a changed left split; restart | The inbox is on top and each part keeps its height share |
| IN-10 | Close a tab with `×` while its agent waits for permission | The row and the counters go at once, although the agent takes a few seconds to exit; an idle Codex tab closed the same way does not come back as "Outside Kotilo" |

## Files the agent wrote (D-098)

Preparation: as for PA-1; start the app outside Kotilo.

| # | Steps | Expected |
|---|---|---|
| AF-1 | Claude Code: "Write a short plan with a mermaid flowchart to docs/plan.md"; look at another tab until it is done; click `plan.md` on the Done row | The preview opens with the diagram; the row stays listed |
| AF-2 | **Edit**, change a line, `Ctrl+S` | Saved; the file on disk has the change |
| AF-3 | "Write your notes to notes.md in my user folder"; Ctrl+click the path in the terminal, or its name on the Done row | Opens with "Outside the workspace · read-only"; typing changes nothing |
| AF-4 | **Enable editing**, change a line, `Ctrl+S`, **Lock again**; restart Kotilo | Saved; locked again; the tab is not restored |
| AF-5 | Let the agent print the path of a file named `auth.json` that you made in a scratch folder (`{}`) | No link |
| AF-6 | **Read wide** while the agent works, then `Esc` | The terminal was not redrawn; the next key goes to it |
| AF-7 | Select a sentence in the preview, add a note, click "1 note" in the message box, send | The agent gets the file, the lines, the quote and the note |
| AF-8 | **Follow** (eye) and ask for changes in three files | The viewer moves with the agent; opening another tab stops it |
| AF-9 | The same as AF-1 with Codex | File name or "n commands run"; the path in the terminal opens the file |

## Modules (D-099)

| # | Step | Expected |
|---|---|---|
| MO-1 | Settings → Modules: turn Dictation off, then press `Ctrl+Alt+D` in a program that uses it | The page, the microphone in the message box and the options entry are gone; the other program gets the shortcut |
| MO-2 | Turn Dictation on again | The shortcut dictates without a restart; the history is still there |
| MO-3 | Turn Personal tasks off, restart Kotilo, turn it on | No Tasks icon at any moment during the start; the tasks are back |
| MO-4 | Update an existing install to this version | No module turned itself off |
| MO-5 | First start on a machine (or Windows user) without Kotilo data | Tasks and Dictation are on, the other modules off; the same after a restart |

## Panels and shortcuts (D-100)

| # | Step | Expected |
|---|---|---|
| PN-1 | In a terminal with tmux (e.g. WSL): `Ctrl+B`, then `c` | A new tmux window; the left column stays |
| PN-2 | In Claude Code's prompt: type, `Ctrl+J`, type | A new line in the prompt; the terminal column stays |
| PN-3 | `Ctrl+Shift+B` and `Ctrl+Shift+J` from a focused terminal | The left column / the terminal column hides and comes back |
| PN-4 | Update an existing install to this version | Its panels are open as before; the first `Ctrl+B` in a terminal shows a short note once |
