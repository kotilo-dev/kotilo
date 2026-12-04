# Kotilo Desktop – demo video (silent, on-screen captions)

Target: 60–80 s, 1920×1080, no voice, short captions burned into the picture, same calm style as the
existing Zebar Pack and New Tab videos on the channel. Used on YouTube, the README (as a short GIF cut),
kotilo.dev/desktop/, Product Hunt and social posts.

## How it is recorded

Scripted Playwright run against the e2e build (`vite --mode e2e`: mocked IPC, fake hub, invented demo
data), with Playwright's own video recording. Captions are an overlay element the script injects into the
page, so the recording needs no editing; ffmpeg only converts WebM → MP4 and cuts the GIF.
Why this way: it is repeatable for every new version, shows no real projects or prompts, and sends no
input to the live desktop (AGENTS.md hard rule 6). Limit: native Windows parts (toast notifications,
taskbar badge, tray) are not in the browser build and are not shown.

Spec: `apps/desktop/e2e/promo/desktop-video.spec.ts`, skipped unless `PROMO=1`.
Theme: Gruvbox Dark (`?colorTheme=gruvbox-dark`), the shared warm theme of all site screenshots.

## Scenes

| # | Time | Picture | Caption |
|---|---|---|---|
| 1 | 0–4 s | Title card over the dimmed workspace | **Kotilo** – a home for your AI coding agents |
| 2 | 4–13 s | Workspace, two terminals side by side: Claude Code working, Codex printing output | Your agents run unmodified, in real terminals. |
| 3 | 13–25 s | Codex switches to "waiting for permission"; the permission card shows the command and its risk; the cursor clicks **Allow once**; state goes back to working | See which one needs you. Answer from a card. |
| 4 | 25–36 s | Mission control: all sessions with state, latest output, cost; the "Needs you" filter | Every session at a glance. |
| 5 | 36–47 s | Timeline of a session next to the diff of the files it changed | What it did, and what it changed. |
| 6 | 47–57 s | Usage: daily tokens, 5-hour blocks, breakdown by project/model | Tokens and cost by day, project and model. |
| 7 | 57–64 s | Theme switches (Gruvbox → Catppuccin → Tokyo Night → back) | 28 themes, for the whole app. |
| 8 | 64–70 s | End card | Free · open source · no telemetry — **kotilo.dev** |

Pacing: one action at a time, a visible pointer moving between clicks, no fast cuts; every caption stays
at least 3 s.

## Outputs

- `kotilo-desktop-demo.mp4` (H.264, 1080p) – YouTube, Product Hunt, X/Bluesky/LinkedIn.
- `kotilo-desktop-demo.gif` (scenes 2–3 only, ≤ 8 s, ≤ 5 MB) – top of the README.
- YouTube title: "Kotilo Desktop – a home for your AI coding agents"; description from `messaging.md`
  with the links; no vendor name in the title.
- Published 2026-12-04: https://www.youtube.com/watch?v=TfUhKPo_s68 (music cut). Embedded on
  kotilo.dev/desktop/ as a click-to-load player (`assets/video.js`).

## Recording (first cut, 2026-12-04)

- Re-record: `pwsh apps/desktop/scripts/promo-video.ps1` (records, converts, cuts the GIF, extracts one
  still per scene); `-SkipRecord` only re-converts. Without `PROMO=1` the spec is skipped.
- Playwright empties `apps/desktop/test-results/` on every run, also a skipped one: copy the MP4 and GIF
  out right after recording (kept in `%USERPROFILE%\Videos\kotilo-desktop-promo\`).
- Deviations from the table: the two terminals are a "Split right" pair (the e2e default is two tabs);
  the viewer panel is hidden in scenes 2–4 for wider terminals; in scene 4 Codex asks a second permission
  so the "Needs you" filter is not empty; scene 7 recolours the Settings → Appearance page; no 125 %
  interface scale (the browser build cannot zoom without breaking the diff editor), so native 1080p with
  28 px captions.

## Second cut (2026-12-04)

- Music: pumpupthemind – "Hip Hop Beat" (Pixabay Content License), chosen by the maintainer; the script mixes
  it into `kotilo-desktop-demo-music.mp4` (YouTube, Product Hunt). The silent MP4 stays for feeds that
  autoplay muted (Reddit, X, LinkedIn). Credit the track in the YouTube description.
- Scene 4 stays on the "All" grid (three sessions) instead of the one-card "Needs you" filter.
- Scene 5 closes the Codex split first, so the Claude terminal no longer wraps next to the viewer.
- The empty boxes in the diff were a real app bug (Monaco's icon font was never loaded); fixed in
  `monacoSetup.ts`, so the diff now shows its +/− markers.
