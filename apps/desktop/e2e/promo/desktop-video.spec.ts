import { expect, test, type Locator, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { waitForApp } from "../app";
import { FIXTURE_NOW } from "../clock";

// Silent promo video of the desktop app (docs/marketing/video-desktop.md): scripted run against the
// e2e build (mocked IPC, invented demo data) with Playwright's own recording and burned-in captions.
// Skipped unless PROMO=1. Re-record + convert: `pwsh apps/desktop/scripts/promo-video.ps1`.
// Output: test-results/promo/desktop-demo.webm (+ offset.txt: seconds to trim from the start).
test.skip(!process.env.PROMO, "promo recording: set PROMO=1 (see scripts/promo-video.ps1)");
test.setTimeout(240_000);

const OUT = path.resolve("test-results/promo");
// Layout viewport = video size (Playwright records CSS pixels; the app has no real zoom in the browser build).
const VW = 1920;
const VH = 1080;
const W = 1920;
const H = 1080;

const CLAUDE_LINES = [
  "\x1b[1;36m●\x1b[0m Read src/approval/approval.ts",
  "\x1b[1;36m●\x1b[0m Edit src/approval/approval.ts \x1b[90m(+12 −3)\x1b[0m",
  "    \x1b[32m+ case ProviderStatus.Cancelled: return Rejected;\x1b[0m",
  "",
  "\x1b[1;36m●\x1b[0m Bash npm test -- approval",
  "    \x1b[32mPASS\x1b[0m approval.test.ts \x1b[90m(14 tests)\x1b[0m",
  "\x1b[33m✻ Running the full suite…\x1b[0m",
];
const CODEX_LINES = [
  "\x1b[1;35m•\x1b[0m Reading the orders gateway project",
  "\x1b[1;35m•\x1b[0m Added migration 20261004_AddCancellationStatus",
  "\x1b[1;35m•\x1b[0m Migration is ready. Applying it needs a database write.",
  "",
  "  Allow command? \x1b[1mdotnet ef database update --project Gateway\x1b[0m",
  "  › 1. Yes  2. Always  3. No",
];

// ---- overlays -------------------------------------------------------------------------------
const OVERLAY_CSS = `
#promo-cursor{position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;
 background:rgba(251,241,199,.92);border:3px solid #d79921;box-shadow:0 2px 10px rgba(0,0,0,.5);
 z-index:2147483647;pointer-events:none;opacity:0;transition:opacity .3s,transform .12s}
#promo-cursor.down{transform:scale(.7)}
#promo-caption{position:fixed;left:50%;bottom:52px;transform:translateX(-50%);max-width:1250px;padding:13px 32px;
 border-radius:999px;background:rgba(29,32,33,.88);color:#ebdbb2;font:500 28px/1.25 var(--font-ui,"Segoe UI",system-ui,sans-serif);
 box-shadow:0 8px 30px rgba(0,0,0,.45);z-index:2147483646;pointer-events:none;opacity:0;transition:opacity .45s;white-space:nowrap}
#promo-caption b{color:#fabd2f;font-weight:700}
.promo-card{position:fixed;inset:0;z-index:2147483645;display:flex;flex-direction:column;align-items:center;justify-content:center;
 gap:18px;color:#ebdbb2;font-family:var(--font-ui,"Segoe UI",system-ui,sans-serif);text-align:center;pointer-events:none;
 opacity:0;transition:opacity .6s;background:#1d2021}
.promo-card h1{margin:0;font-size:96px;font-weight:700;letter-spacing:-2px;color:#fabd2f}
.promo-card p{margin:0;font-size:32px;color:#ebdbb2}
.promo-card em{font-style:normal;color:#8ec07c;font-weight:700}
`;

async function installOverlays(page: Page): Promise<void> {
  await page.evaluate((css) => {
    const style = document.createElement("style");
    style.textContent = css;
    document.head.append(style);
    const dot = document.createElement("div");
    dot.id = "promo-cursor";
    const cap = document.createElement("div");
    cap.id = "promo-caption";
    const title = document.createElement("div");
    title.className = "promo-card";
    title.id = "promo-title";
    title.innerHTML = "<h1>Kotilo</h1><p>a home for your AI coding agents</p>";
    const end = document.createElement("div");
    end.className = "promo-card";
    end.id = "promo-end";
    end.innerHTML = "<h1>Kotilo</h1><p>Free · open source · no telemetry</p><p><em>kotilo.dev</em></p>";
    document.body.append(dot, cap, title, end);
    window.addEventListener("mousemove", (e) => {
      dot.style.left = `${e.clientX}px`;
      dot.style.top = `${e.clientY}px`;
      dot.style.opacity = "1";
    }, true);
    window.addEventListener("mousedown", () => dot.classList.add("down"), true);
    window.addEventListener("mouseup", () => dot.classList.remove("down"), true);
  }, OVERLAY_CSS);
}

async function caption(page: Page, html: string | null): Promise<void> {
  await page.evaluate(async (text) => {
    const cap = document.getElementById("promo-caption")!;
    if (cap.style.opacity === "1") {
      cap.style.opacity = "0";
      await new Promise((r) => setTimeout(r, 450));
    }
    if (text) {
      cap.innerHTML = text;
      cap.style.opacity = "1";
    }
  }, html);
}

const card = (page: Page, id: "promo-title" | "promo-end", opacity: number | string) =>
  page.evaluate(([i, o]) => { document.getElementById(i as string)!.style.opacity = String(o); }, [id, opacity]);

// ---- pointer --------------------------------------------------------------------------------
async function moveTo(page: Page, target: Locator): Promise<void> {
  const box = await target.boundingBox();
  if (!box) throw new Error("no bounding box for pointer target");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 28 });
  await page.waitForTimeout(350);
}
async function clickWithPointer(page: Page, target: Locator): Promise<void> {
  await moveTo(page, target);
  await page.mouse.down();
  await page.waitForTimeout(110);
  await page.mouse.up();
}

// ---- the run --------------------------------------------------------------------------------
test("desktop promo video", async ({ browser }) => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const context = await browser.newContext({
    viewport: { width: VW, height: VH },
    recordVideo: { dir: path.join(OUT, "raw"), size: { width: W, height: H } },
    colorScheme: "dark",
    baseURL: `http://localhost:${Number(process.env.E2E_PORT ?? 1430)}`,
  });
  const created = Date.now();
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`console: ${m.text()}`); });
  await page.clock.install({ time: FIXTURE_NOW });

  await page.goto("/?theme=dark&colorTheme=gruvbox-dark&lang=en");
  await expect(page.locator("html")).toHaveAttribute("data-color-theme", "gruvbox-dark");
  await waitForApp(page);
  await installOverlays(page);
  await card(page, "promo-title", 1); // opaque while the scene is set up (trimmed from the video)
  await page.waitForTimeout(700);

  // Setup: two terminals, Claude working, Codex working too (scene 2).
  await page.keyboard.press("Alt+1");
  await page.getByRole("button", { name: "New terminal" }).first().click();
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__e2e.pushHubSnapshot());
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Split right" }).first().click(); // second terminal beside the first
  await page.waitForTimeout(700);
  await page.getByRole("button", { name: "Hide viewer" }).click(); // wider terminals until scene 5
  await page.waitForTimeout(500);
  /** `next`: a new request with its own start; the fixture's one counts as answered after scene 3. */
  const setSessions = (codexWaiting: boolean, next?: string) =>
    page.evaluate(async ([waiting, command]) => {
      const fx = await import("/src/e2e/fixtures.ts");
      const data = fx.sessions.map((s) =>
        s.sessionId !== "demo-codex-1"
          ? s
          : !waiting
            ? { ...s, state: "Working", pendingPermission: null }
            : command && s.pendingPermission
              ? { ...s, stateSince: new Date().toISOString(), pendingPermission: { ...s.pendingPermission, command, risk: null, since: new Date().toISOString() } }
              : s,
      );
      await window.__e2e.emit("sessions", data);
    }, [codexWaiting, next] as const);
  const setAgents = (codexState: string) =>
    page.evaluate(async (state) => {
      const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
      const now = Date.now();
      await emit("agents:changed", [
        { id: "a1", paneId: "pane-claude", workspaceId: "ws-demo", kind: "claude", state: "working", sinceMs: now - 120_000, source: "hook", sessionId: "demo-claude-1" },
        { id: "a2", paneId: "pane-codex", workspaceId: "ws-demo", kind: "codex", state, sinceMs: now - 40_000, source: "hook", sessionId: "demo-codex-1" },
      ]);
    }, codexState);
  const write = (paneId: string, text: string) =>
    page.evaluate(async ([id, t]) => {
      const registry = await import("/src/features/terminal/terminalRegistry.ts");
      for (const entry of registry.allEntries()) if (entry.paneId === id) entry.term.write(`${t}\r\n`);
    }, [paneId, text]);

  await setAgents("working");
  await setSessions(false);
  await page.waitForTimeout(1200);
  await setSessions(false); // after the setup's own timed pushes
  const t0 = Date.now();
  const at = (sec: number) => page.waitForTimeout(Math.max(0, t0 + sec * 1000 - Date.now()));
  fs.writeFileSync(path.join(OUT, "offset.txt"), String((t0 - created) / 1000 - 0.3));
  const mark = (name: string) => console.log(`scene ${name} @ ${((Date.now() - t0) / 1000).toFixed(1)}s`);

  // 1 · title over the dimmed workspace (0–4 s)
  mark("1");
  await page.evaluate(() => { const c = document.getElementById("promo-title")!; c.style.background = "rgba(29,32,33,.80)"; });
  await at(0.1);
  await caption(page, "<b>Kotilo</b> – a home for your AI coding agents");
  await page.mouse.move(VW * 0.62, VH * 0.6);
  await at(3.8);
  await card(page, "promo-title", 0);

  // 2 · two terminals (4–13 s)
  mark("2");
  await caption(page, null);
  await at(4.3);
  await caption(page, "Your agents run unmodified, in real terminals.");
  const panes = page.locator("[data-agent-pane]");
  await moveTo(page, panes.first());
  for (let i = 0; i < 6; i++) {
    await write("pane-claude", CLAUDE_LINES[i]!);
    if (i < 3) await write("pane-codex", CODEX_LINES[i]!);
    await page.waitForTimeout(750);
  }
  await write("pane-claude", CLAUDE_LINES[6]!);
  await moveTo(page, panes.last());
  await at(12.6);

  // 3 · permission card (13–25 s)
  mark("3");
  await caption(page, null);
  await at(13.1);
  await caption(page, "See which one needs you. Answer from a card.");
  for (const l of CODEX_LINES.slice(3)) await write("pane-codex", l);
  await setAgents("blocked");
  await setSessions(true);
  const permission = page.getByRole("region", { name: "Permission request" });
  await expect(permission).toBeVisible({ timeout: 8000 });
  await at(17.5);
  await moveTo(page, permission);
  await at(20);
  const allow = page.getByRole("button", { name: /^Allow/ });
  await clickWithPointer(page, allow);
  await expect(page.getByRole("status").filter({ hasText: "Allow sent" })).toBeVisible();
  await setAgents("working");
  await setSessions(false);
  await write("pane-codex", "\x1b[1;32m✓\x1b[0m Migration applied, running the gateway tests…");
  await at(24.6);

  // 4 · overview with the live sessions (25–36 s)
  mark("4");
  await caption(page, null);
  await at(25.1);
  await write("pane-codex", "\x1b[1;35m•\x1b[0m Next: run the gateway tests.\r\n  Allow command? \x1b[1mdotnet test Gateway.Tests\x1b[0m\r\n  › 1. Yes  2. Always  3. No");
  await setAgents("blocked"); // a second request, so the "Needs you" filter has something to show
  await setSessions(true, "dotnet test Gateway.Tests");
  await caption(page, "Every session at a glance.");
  await clickWithPointer(page, page.locator('[data-route="overview"]'));
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  // Stay on "All": the full grid reads better than the one-card "Needs you" filter.
  await at(29);
  await moveTo(page, page.getByText("Needs permission").filter({ visible: true }).first());
  await at(33.6);
  await setAgents("working");
  await setSessions(false);
  await write("pane-codex", "\x1b[1;32m✓\x1b[0m Gateway tests passed (42)");
  await at(35.6);

  // 5 · timeline + diff (36–47 s)
  mark("5");
  await caption(page, null);
  await at(36.1);
  await caption(page, "What it did, and what it changed.");
  await clickWithPointer(page, page.locator('[data-route="workspace"]'));
  await page.waitForTimeout(500);
  // Codex is done: close its split so the Claude terminal keeps its width next to the viewer.
  await clickWithPointer(page, page.getByRole("button", { name: "Close split" }).last());
  await page.waitForTimeout(300);
  await clickWithPointer(page, panes.first()); // the Claude pane drives the timeline
  await clickWithPointer(page, page.getByRole("button", { name: "Show viewer" }));
  const rail = page.getByTestId("timeline-rail");
  await expect(rail).toBeVisible({ timeout: 8000 });
  await at(40);
  await clickWithPointer(page, page.getByRole("button", { name: "Show changes in src/approval/approval.ts" }));
  await expect(page.getByTestId("diff-view").locator(".monaco-diff-editor")).toBeVisible({ timeout: 15_000 });
  await at(46.6);

  // 6 · usage (47–57 s)
  mark("6");
  await caption(page, null);
  await at(47.1);
  await caption(page, "Tokens and cost by day, project and model.");
  await clickWithPointer(page, page.locator('[data-route="usage"]'));
  await at(51);
  await page.mouse.move(VW * 0.45, VH * 0.45, { steps: 30 });
  await at(54);
  await page.mouse.move(VW * 0.62, VH * 0.7, { steps: 30 });
  await at(56.6);

  // 7 · themes (57–64 s)
  mark("7");
  await caption(page, null);
  await at(57.1);
  await caption(page, "28 themes, for the whole app.");
  await clickWithPointer(page, page.getByRole("navigation", { name: "Main navigation" }).getByRole("button", { name: "Settings", exact: true }));
  await page.getByRole("navigation", { name: "Settings sections" }).getByRole("button", { name: "Appearance", exact: true }).click();
  await page.waitForTimeout(400);
  const themeRadio = (id: string) => page.locator(`[role="radio"][data-theme-id="${id}"]`);
  await clickWithPointer(page, themeRadio("catppuccin-mocha"));
  await at(59.3);
  await clickWithPointer(page, themeRadio("tokyo-night"));
  await at(61.3);
  await clickWithPointer(page, themeRadio("gruvbox-dark"));
  await at(63.6);

  // 8 · end card (64–70 s)
  mark("8");
  await caption(page, null);
  await page.evaluate(() => { document.getElementById("promo-cursor")!.style.opacity = "0"; document.getElementById("promo-end")!.style.opacity = "1"; });
  await at(70);

  expect(errors, errors.join("\n")).toEqual([]);
  const video = page.video()!;
  await context.close();
  await video.saveAs(path.join(OUT, "desktop-demo.webm"));
  fs.rmSync(path.join(OUT, "raw"), { recursive: true, force: true });
});
