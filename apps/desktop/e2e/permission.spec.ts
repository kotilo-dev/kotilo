import { expect, test, type Page } from "@playwright/test";
import { waitForApp } from "./app";
import { startAtFixtureTime } from "./clock";

startAtFixtureTime(test);

// D-094: a permission is answered from the Agents panel row or the pane header's popover, never
// from a surface that covers the terminal by itself. Invented demo data only.
const DIALOG = [" Bash command", "", "   npm test -- approval", "", " Do you want to proceed?", " ❯ 1. Yes", "   2. No", "", " Esc to cancel"];

async function open(page: Page, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`/?lang=en&panes=pane-claude&${query}`);
  await waitForApp(page);
  await page.keyboard.press("Alt+1");
  await page.getByRole("button", { name: "New terminal" }).first().click();
  // After setup.ts's last fixture snapshot (3 s after load), which would reset the session.
  await page.waitForTimeout(2200);
  // Counts the resizes a real pane would get from here on.
  await page.evaluate(() => {
    const w = window as unknown as { __TAURI_INTERNALS__: { invoke: (cmd: string, ...rest: unknown[]) => unknown }; __resizes: number };
    const invoke = w.__TAURI_INTERNALS__.invoke;
    w.__resizes = 0;
    w.__TAURI_INTERNALS__.invoke = (cmd, ...rest) => {
      if (cmd === "pty_resize") w.__resizes++;
      return invoke(cmd, ...rest);
    };
  });
  return errors;
}

const resizes = (page: Page) => page.evaluate(() => (window as unknown as { __resizes: number }).__resizes);
const keys = (page: Page) => page.evaluate(() => window.__e2eCompanion.keys);
const card = (page: Page) => page.getByRole("region", { name: "Permission request" });
const pill = (page: Page) => page.locator("[data-permission-pill]");

async function writeScreen(page: Page, text: string): Promise<void> {
  await page.evaluate(async (t) => {
    const registry = await import("/src/features/terminal/terminalRegistry.ts");
    for (const entry of registry.allEntries()) if (entry.paneId === "pane-claude") entry.term.write(t);
  }, text);
}

async function claudeAsks(page: Page): Promise<void> {
  await writeScreen(page, `${DIALOG.join("\r\n")}\r\n`);
  await page.evaluate(async () => {
    const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
    const fx = await import("/src/e2e/fixtures.ts");
    const since = new Date(Date.now() - 9_000).toISOString();
    await emit("agents:changed", [
      { id: "a1", paneId: "pane-claude", workspaceId: "ws-demo", kind: "claude", adapterId: "claude-code", state: "blocked", sinceMs: Date.now() - 9_000, source: "hook", sessionId: "demo-claude-1" },
    ]);
    await emit("hub:status", { connected: true });
    await emit("hub:event", {
      type: "sessions",
      data: fx.sessions.map((s) =>
        s.sessionId === "demo-claude-1"
          ? { ...s, state: "WaitingPermission", stateSince: since, pendingPermission: { tool: "Bash", command: "npm test -- approval", path: null, risk: null, since } }
          : s,
      ),
    });
  });
}

/** Clears the dialog the way an agent does; the hub still reports the wait. */
const dialogCloses = (page: Page) => writeScreen(page, "\x1b[2J\x1b[H● Bash(npm test -- approval)\r\n  Running…\r\n");

for (const theme of ["dark", "light"] as const) {
  test(`permission answered from the row, terminal untouched · ${theme}`, async ({ page }) => {
    const errors = await open(page, `theme=${theme}`);
    const terminal = page.locator("[data-agent-pane] .xterm").first();
    const before = await terminal.boundingBox();
    await claudeAsks(page);
    await expect(card(page)).toHaveCount(1);
    await expect(page.locator("[data-agent-pane]").getByRole("region", { name: "Permission request" })).toHaveCount(0);
    // The header strip appears with the agent and sizes the terminal once; count from here.
    await page.waitForTimeout(600);
    const sized = await resizes(page);
    const during = await terminal.boundingBox();
    expect(before).not.toBeNull();
    await card(page).getByRole("button", { name: "Details" }).click();
    await page.screenshot({ path: `test-results/screens/permission-row-details-${theme}.png` });
    await card(page).getByRole("button", { name: /^Allow/ }).click();
    await expect(page.getByRole("status").filter({ hasText: "Allow sent" })).toBeVisible();
    await page.screenshot({ path: `test-results/screens/permission-row-sent-${theme}.png` });
    await dialogCloses(page);
    await expect(page.getByRole("status").filter({ hasText: "Allowed, confirmed" })).toBeVisible();
    await page.waitForTimeout(400);
    expect(await keys(page)).toEqual([{ paneId: "pane-claude", keys: "1" }]);
    expect(await resizes(page)).toBe(sized);
    expect(await terminal.boundingBox()).toEqual(during);
    expect(errors, errors.join("\n")).toEqual([]);
  });

  test(`permission answered from the header with the left column hidden · ${theme}`, async ({ page }) => {
    const errors = await open(page, `theme=${theme}`);
    await page.keyboard.press("Control+Shift+B");
    await claudeAsks(page);
    await expect(pill(page)).toBeVisible();
    await page.waitForTimeout(400);
    await expect(card(page)).toHaveCount(0);
    const sized = await resizes(page);
    await pill(page).click();
    await expect(card(page)).toBeVisible();
    await page.waitForTimeout(400); // the rise animation
    await page.screenshot({ path: `test-results/screens/permission-popover-${theme}.png` });
    await card(page).getByRole("button", { name: "Allow" }).click();
    await dialogCloses(page);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(pill(page)).toHaveCount(0);
    expect(await keys(page)).toEqual([{ paneId: "pane-claude", keys: "1" }]);
    expect(await resizes(page)).toBe(sized);
    expect(errors, errors.join("\n")).toEqual([]);
  });
}

test("a request answered on Overview is not answered again from the inbox", async ({ page }) => {
  const errors = await open(page, "theme=dark");
  await claudeAsks(page);
  await expect(card(page)).toBeVisible();
  await page.keyboard.press("Alt+3");
  const live = page.locator('[data-session-card="pane-claude"]');
  await live.getByRole("button", { name: "Allow", exact: true }).click();
  await expect(live.getByRole("status")).toContainText("Allow sent");
  await page.keyboard.press("Alt+1");
  await expect(page.locator('[data-inbox-row="pane-claude"]')).toBeVisible();
  await expect(card(page)).toHaveCount(0);
  expect(await keys(page)).toHaveLength(1);
  // The Codex session of the fixture runs outside Kotilo: listed, nothing to press.
  const outside = page.locator('[data-inbox-row^="s:codex:"]');
  await expect(outside).toContainText("Outside Kotilo · answer in its terminal");
  await expect(outside.getByRole("button")).toHaveCount(0);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("permission answered and confirmed for a pane of another workspace", async ({ page }) => {
  const errors = await open(page, "theme=dark&workspaces=2");
  await claudeAsks(page);
  await page.keyboard.press("Control+2");
  await expect(page.getByTestId("files-workspace-name")).toHaveText("billing-api");
  await expect(pill(page)).toBeHidden();
  await card(page).getByRole("button", { name: /^Allow/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Allow sent" })).toBeVisible();
  await dialogCloses(page);
  await expect(page.getByRole("status").filter({ hasText: "Allowed, confirmed" })).toBeVisible();
  // Answering did not switch the workspace.
  await expect(page.getByTestId("files-workspace-name")).toHaveText("billing-api");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("an answer the agent ignores is reported and leads to the terminal", async ({ page }) => {
  const errors = await open(page, "theme=dark");
  await claudeAsks(page);
  await card(page).getByRole("button", { name: /^Allow/ }).click();
  const note = page.getByRole("status").filter({ hasText: "The agent did not accept the answer" });
  await expect(note).toBeVisible({ timeout: 8000 });
  await page.screenshot({ path: "test-results/screens/permission-row-rejected-dark.png" });
  await page.getByRole("button", { name: "Go to terminal" }).click();
  await expect(page.locator(".xterm-helper-textarea").first()).toBeFocused();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("a request never takes the focus from the terminal", async ({ page }) => {
  const errors = await open(page, "theme=dark");
  const input = page.locator(".xterm-helper-textarea").first();
  await input.focus();
  await claudeAsks(page);
  await expect(card(page)).toBeVisible();
  await page.waitForTimeout(600);
  await expect(input).toBeFocused();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(200);
  expect(await keys(page)).toEqual([]);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("a request answered in the terminal closes while the command still runs", async ({ page }) => {
  const errors = await open(page, "theme=dark");
  await claudeAsks(page);
  await expect(card(page)).toBeVisible();
  await page.waitForTimeout(600); // the dialog has been seen on screen
  await dialogCloses(page);
  await expect(card(page)).toHaveCount(0);
  await expect(pill(page)).toHaveCount(0);
  await expect(page.getByTestId("agents-section-working")).toBeVisible();
  await page.screenshot({ path: "test-results/screens/permission-answered-in-terminal-dark.png" });
  expect(await keys(page)).toEqual([]);
  expect(errors, errors.join("\n")).toEqual([]);
});
