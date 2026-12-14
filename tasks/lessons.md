# Lessons

- 2026-11-25 · Turkish case folding: Rust `to_lowercase` turns "İ" into "i" + U+0307, so "İş" ≠ "iş"; CSS
  `uppercase` follows `<html lang>` and turns "iş" into "IŞ" in English. For user-entered names: compare with
  a fold that maps İ/I/ı to i, never CSS-uppercase user text, and add a Turkish-letter case to every
  case-insensitive uniqueness test.
- 2026-11-25 · `tauri dev` does not rebuild the .NET hub: it starts `hub/Hub.Service/bin/Debug/.../kotilo-hub.exe`
  as it is. After any `hub/` change, run `dotnet build hub/AgentHub.sln` (with the dev app closed, the exe
  is locked) before asking the user to try it; UI parts fed by a missing hub route render nothing.
- 2026-11-25 · Never pipe a made-up payload through the real `kotilo-statusline` with the real data dir: it
  posts to the live hub, and a fake later `resets_at` would win the merge over real limits. Use a temp
  `AGENTHUB_DATA_DIR` holding only a copy of `statusline.json`.
- 2026-11-29 · Site design: a hero motif drawn as one uniform stroke (a golden-spiral overlay) or animated
  with a plain zoom reads as a template; the user rejected both. Give the signature element structure and
  material (taper, texture, interaction) and run 2–3 screenshot-critique passes before showing it. To judge
  an opening animation, film it slowed to 0.2× (patch `Element.prototype.animate` and `getAnimations()` in a
  Playwright init script); page load eats the first second of a real-time filmstrip.
- 2026-11-29 · Python on Windows writes CRLF in text mode (`open(p, "w")`), so a scripted edit flips every
  line of an LF repo. Write with `newline="\n"` (or bytes) and run `git ls-files --eol | grep w/crlf` before
  calling an edit done; `git diff --stat` showing whole files changed is the symptom.
- 2026-11-29 · Site CSS: a later rule with the same specificity (the home page's `.intro h1`) silently beats an
  earlier page rule. Scope page rules with the body class (`.desk .intro h1`) and check the computed style,
  not only the screenshot.
- 2026-11-29 · Playwright checks of kotilo.dev: scroll through the page before a full-page screenshot, or
  `loading="lazy"` images come out as black boxes; stub `api.github.com`, or repeated loads hit the rate
  limit and the 403s look like site errors.
- 2026-12-04 · When filtering test output with grep, keep the failure message (`-A12` after `[FAIL]`, or
  `--reporter=line` without heavy filters). A one-off failure (`Body_limit_follows_max_minutes`) could not be
  diagnosed because only the `[FAIL]` line was kept and it never reproduced.
- 2026-12-04 · Before calling an e2e test "pre-existing broken", repeat it under load (`--repeat-each=6
  --workers=6`): the tray test passed alone and failed under load because its only hub snapshot came from
  timers that fire before a slow app listens.
- 2026-12-04 · Before telling the user to `git checkout <tag>` and run a script, check the script exists at
  that tag (`git cat-file -e <tag>:<path>`): `release-windows-signed.ps1` was added after `v0.11.2`, so the
  signed dry run failed with "not recognized". Dry runs (`-NoUpload`) now build the current tree instead.
- 2026-12-04 · Agent shells run with `PSExecutionPolicyPreference=Bypass`, so execution-policy problems never show
  up in my own runs. Before claiming a script "runs under the default policy", test in a child with that variable
  removed. Windows PowerShell 5.1 has its own policy (Undefined = Restricted here), separate from pwsh 7's
  RemoteSigned: Tauri's signCommand now calls `pwsh`, not `powershell`.
- 2026-12-08 · When my own session runs inside the `tauri dev` Kotilo, an edit under `apps/desktop/src` that Vite
  cannot hot-swap (i18n files, stores, module-level state) does a full page reload, and the app answers a reload with
  "reload: killing all panes": every agent in it dies, mine included. Before editing desktop UI code, check where my
  session runs (`kotilo.log` pane of my hook, or ask). If it is the dev app, ask the user to move the session to the
  installed Kotilo or a plain terminal first, or batch UI edits and warn before each.
- 2026-12-08 · Text with backslashes or `$` goes through the Edit tool, never a script. A node
  `String.replace` (2026-12-08) read `$` patterns and broke `promptOptions.ts`. Python heredocs then hit
  `\U`/`\d` escapes three times in one session: Rust raw strings, Windows paths in a TS test, and a Turkish
  report. Shell scripts are fine for plain text without `\` or `$`; anything else uses Edit.
- 2026-12-09 · After every push, wait for CI to finish and read its result before ending the session.
  f9ff4d6 was pushed on 2026-12-08 with a red Windows job (an e2e test caught a real session-binding
  bug), and nobody saw it until the release run the next day. Also: this session runs inside a Kotilo
  terminal, so tests that pick an endpoint from the process chain can reach the live app; inject the
  chain in such tests.
- 2026-12-09 · Never edit an index file with a `sed` address range over blank lines: `0,/^\n/{/^$/d}`
  deleted 188 lines of `tasks/todo.md`. Insert lines with Edit or a script that asserts a single match.
- 2026-12-14 · `gh run list --commit` needs the FULL sha: with a short sha it returns nothing, so my wait
  script found no run three times and exited at once (I first blamed timing). Use
  `--commit $(git rev-parse <rev>)`, and still check that the id is non-empty before `gh run watch`.
  Also: CI cancels an older run on the same branch, so re-running an old run cancels the newest one; after
  a rerun, check the HEAD commit's run and rerun that one.
- 2026-12-14 · Read the CI result before the next push: I pushed 3679b12 while the previous run was already
  red (two e2e flakes), because the wait script had printed `rc=1` and I did not read it first.
