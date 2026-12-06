# Kotilo Desktop – launch posts (drafts)

Drafts for the first launch of v0.11.3. Wording comes from `messaging.md`; do not add claims that are not
in its fact table. Posted by the maintainer from their own accounts. Before posting on any community, read
its current self-promotion rules – they change, and they are not checked here. Never ask for upvotes.

Items marked **[CONFIRM]** need the maintainer's yes before posting.

Order: video and README GIF first, then Show HN, then the rest over the following days. Screenshots used
anywhere get the caption "demo data".

## Schedule (approved 2026-12-04; times are Turkey time, UTC+3)

One channel a day, so every comment gets an answer in the first hours. Main launch done before 18 December;
if Show HN slips past the week of 7 December, move the whole plan to the week of 12 January.

| Date | Channel | Time |
|---|---|---|
| 4–6 Dec | Prep: the [CONFIRM] lines; fresh download and install from the site on a clean machine | – |
| Mon 7 Dec | X / Bluesky + LinkedIn | evening |
| Tue 8 Dec | **Show HN** (keep the evening free for comments) | 17:00 (09:00 New York) |
| Wed 9 Dec | r/ClaudeAI | 17:00 |
| Thu 10 Dec | r/ChatGPTCoding | 17:00 |
| Fri 11 Dec | dev.to article | any |
| 12–14 Dec | Fix what the first week found; 0.11.4 if needed | – |
| Tue 15 Dec | **Product Hunt** | 11:01 (00:01 San Francisco) |
| Wed 16 Dec | r/codex (if active) | 17:00 |

winget: no need to wait for the merge; a short separate post once it lands. Star-gated "awesome" lists after
Show HN.

Standard lines reused below:

- **Agents:** "Claude Code, Codex and other agent CLIs" in headlines. Name only agents checked against a
  live install up front **[CONFIRM: Claude Code and Codex are checked live; are Copilot CLI and OpenCode
  too?]**. Gemini CLI, Qwen Code, Factory Droid and Cursor CLI are built from their docs and not yet
  checked live – say so wherever they are named.
- **Install:** "Windows 11 (signed installer, per-user, no admin – the certificate is new, so SmartScreen
  may still warn: More info → Run anyway; the publisher shows as 'Open Source Developer MUSTAFA SADIK'),
  Linux x64, and an unsigned macOS 14+ beta."
- **After install:** "Settings → Agents → Agent integrations → Install for each agent you use (Codex:
  approve the hooks once in /hooks)."
- **Feedback:** https://github.com/kotilo-dev/kotilo/issues – "tell me which agent and version you ran".

---

## Hacker News – Show HN

**Title** (≤ 80 chars):

> Show HN: Kotilo – a terminal app that shows which AI coding agent needs you

**URL:** https://github.com/kotilo-dev/kotilo

**First comment** (post right after submitting):

> I run a few coding agents in parallel (Claude Code and Codex, mostly) and kept finding one that had been
> sitting on a permission prompt for ten minutes. Kotilo is a terminal app – tabs, splits, your own
> shells – that reads the hooks the agents already provide and shows each session's state: working,
> waiting for permission, waiting for input, done or failed. It also picks up sessions you started in
> your usual terminal, so you can try it without moving your workflow.
>
> Stack: Tauri 2 (Rust + React) for the app and a .NET background service for state and usage parsing;
> the Windows installer is about 48 MB with the runtime bundled. Apache-2.0.
>
> Permission requests can be answered from a card. There's a timeline and diff per session, and tokens and
> estimated cost by day, project and model, read from the agents' own session files. Kotilo never reads
> the agents' credentials, stores no prompt or response text, and has no telemetry. Hooks are installed
> only when you click Install, with a backup of the agent's config first.
>
> Windows 11 is the main platform (signed, but the certificate is new, so SmartScreen may still warn).
> Linux x64 has .deb/.rpm/AppImage; macOS 14+ is an unsigned beta you have to allow once in Privacy &
> Security.
>
> Known gaps: four of the eight agent adapters (Gemini CLI, Qwen Code, Factory Droid, Cursor CLI) are
> built from docs and not yet tested live; cost is an estimate. If a hook install does anything you didn't
> expect to your agent config, that's the bug report I most want:
> https://github.com/kotilo-dev/kotilo/issues

Have the "Answers for skeptical comments" in `messaging.md` open while replying.

---

## Reddit

General rules: one subreddit per day; text post with the video, links at the end; say you are the
developer in the first sentence; reply to every comment in the first hours. Many AI-coding subreddits
allow self-promotion only in specific threads or with a flair – check first.

### r/ClaudeAI

**Title:** I kept missing Claude Code permission prompts in background terminals, so I built an open-source app that shows which session is waiting

**Body:**

> I'm the developer. I often have a few Claude Code sessions going and kept missing the one waiting for a
> "yes". Kotilo is a terminal workspace where every session shows its live state, including sessions
> you started in your normal terminal.
>
> - Working / waiting for permission / waiting for input / done, per session; approve or deny from a card.
> - Uses Claude Code's own hooks, installed only when you click Install, with a backup of `settings.json`
>   first. Never touches your login or token files.
> - 5-hour and weekly plan limits through an optional status line helper (Pro/Max), plus estimated cost
>   per session.
>
> Windows 11 (signed; SmartScreen may still warn while the certificate is new), Linux, unsigned macOS
> beta. Free, Apache-2.0, no telemetry. Also works with Codex and other agent CLIs.
> **[CONFIRM: add "Built largely with Claude Code itself." – true?]**
>
> After install: Settings → Agents → Agent integrations → Install. What's confusing in the first five
> minutes is exactly what I want to hear.
>
> Download (x64 or arm64 `.exe`): https://github.com/kotilo-dev/kotilo/releases/latest ·
> Issues: https://github.com/kotilo-dev/kotilo/issues

### r/ChatGPTCoding (and similar general AI-coding subreddits)

**Title:** I built an open-source terminal app that shows which of your coding agents (Claude Code, Codex, …) is waiting on you

**Body:** as r/ClaudeAI, with the first paragraph agent-neutral ("a few coding agents in parallel"), the
plan-limit bullet as "plan limits where the agent reports them (Codex, Claude Code)", and the line about
the four adapters not yet checked live.

### r/codex (if active)

As above; first bullet about Codex: hooks in `~/.codex/hooks.json`, approve once in `/hooks`; usage and
plan limits from Codex's session files.

---

## dev.to article

**Title:** Why I built a home for my AI coding agents

**Tags:** `ai`, `opensource`, `productivity`, `windows`

**Outline** (about 1 000 words, first person):

1. The moment: two agents, one forgotten permission prompt, ten minutes lost.
2. What I wanted: not another chat UI, but my terminals plus a status light per session.
3. How it works: hooks the agents already ship → a small signed sidecar → a local service → the app.
   Why not screen-scraping (except as a fallback), why not wrapping the agent.
4. The rules I set myself: never touch credentials, backup-first config edits, no transcript text at
   rest, no telemetry. Why each one.
5. What surprised me: agents change hook formats; Windows code signing as a solo open-source developer.
6. Known gaps and how to help: four adapters untested live, macOS unsigned; try it, open issues, write an
   adapter for your agent.

Screenshots (captioned "demo data"): mission control, permission card, timeline + diff, usage.

---

## Product Hunt

- **Name:** Kotilo
- **Tagline** (≤ 60): A home for your AI coding agents
- **Description** (≤ 260): Run Claude Code, Codex and other agent CLIs in real terminals and see which
  session is working, waiting for you or done. Answer permission requests from a card. See what each
  session did and its estimated cost. Free, open source, no telemetry.
- **Topics:** Developer Tools, Artificial Intelligence, Open Source, Windows
- **Gallery:** video first, then mission control, permission card, timeline + diff, usage, themes
  (captioned "demo data").
- **Maker comment:** the Show HN comment, shortened, with the install and feedback lines.
- Launch day: Tuesday–Thursday, 00:01 Pacific time; be around for the first hours.

---

## X / Bluesky (≤ 280 characters)

> Two agent terminals. One had been waiting ten minutes for a "yes" I never saw.
>
> So I built Kotilo: real terminals for Claude Code, Codex and others, with a live state per session and
> permission cards.
>
> Free, open source. Windows, Linux, macOS beta.
> https://kotilo.dev/desktop/

Attach the video. Thread replies: (1) permission card screenshot, (2) timeline + diff, (3) usage and
estimated cost, (4) "reads the hooks the agents already have, never touches credentials, no telemetry",
(5) the issues link.

## LinkedIn

> I've released Kotilo, a free and open-source desktop workspace for AI coding agents.
> **[CONFIRM: opening such as "After a few months of evenings" – how long did it take?]**
>
> If you use Claude Code, Codex or similar tools, you know the pattern: several sessions, several
> terminals, and one of them has been waiting for your approval for ten minutes. Kotilo shows every
> session's state in one place, lets you approve from a card, and keeps a timeline and estimated cost per
> session. It runs locally, never touches your agent's login, and collects no telemetry.
>
> Windows (signed installer), Linux and a macOS beta: https://kotilo.dev/desktop/
> I'd love to hear what would make it useful for how you work:
> https://github.com/kotilo-dev/kotilo/issues
