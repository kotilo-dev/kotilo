import { expect, test, type Page } from "@playwright/test";
import { waitForApp } from "./app";
import { startAtFixtureTime } from "./clock";

startAtFixtureTime(test);

// kotilo-cli helper agents against the mocked IPC: `cli:request` run/send/read, the helper tab
// right after its parent in the strip, and the nested row in the Agents panel. Invented text only.

async function emitEvent(page: Page, name: string, payload: unknown) {
  await page.evaluate(
    async ([n, p]) => {
      const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
      await emit(n as string, p);
    },
    [name, payload] as const,
  );
}

/** A request answered by `cli_reply`; resolves with that reply. */
async function cliRequest(page: Page, req: Record<string, unknown>): Promise<Record<string, unknown>> {
  const id = `req-${Math.random().toString(36).slice(2)}`;
  await page.evaluate((r) => window.__e2eCli.request(r), { id, ...req });
  await expect.poll(() => page.evaluate((i) => window.__e2eCli.replies.some((r) => (r as { id: string }).id === i), id)).toBe(true);
  return page.evaluate((i) => window.__e2eCli.replies.find((r) => (r as { id: string }).id === i) as Record<string, unknown>, id);
}

const tabIds = (page: Page) => page.locator("[data-tab-id]").evaluateAll((els) => els.map((e) => e.getAttribute("data-tab-id")!));
const activeTabId = (page: Page) => page.evaluate(async () => {
  const { useTerminalStore } = await import("/src/stores/terminalStore.ts");
  return useTerminalStore.getState().byWorkspace["ws-demo"]?.activeTabId ?? null;
});

/** Two shell tabs (panes `pane-main`, `pane-other`) with the first one active. */
async function openWorkspace(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?theme=dark&lang=en&panes=pane-main,pane-other,pane-h1,pane-h2");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await waitForApp(page);
  await page.keyboard.press("Alt+1");
  await page.getByRole("button", { name: "New terminal" }).first().click();
  await page.waitForTimeout(400);
  await page.getByTitle("New terminal").first().click();
  await page.waitForTimeout(400);
  await page.locator("[data-tab-id]").first().click();
  await page.waitForTimeout(200);
  return errors;
}

async function writeToPane(page: Page, paneId: string, data: string) {
  await page.evaluate(
    async ([id, text]) => {
      const registry = await import("/src/features/terminal/terminalRegistry.ts");
      const entry = registry.allEntries().find((e) => e.paneId === id)!;
      await new Promise<void>((resolve) => entry.term.write(text, resolve));
    },
    [paneId, data] as const,
  );
}

test("run opens a helper tab after its parent without taking focus; send and read go through the bridge", async ({ page }) => {
  const errors = await openWorkspace(page);
  const before = await tabIds(page);
  expect(before).toHaveLength(2);
  const parent = before[0]!;
  expect(await activeTabId(page)).toBe(parent);

  const run = await cliRequest(page, { kind: "run", callerPaneId: "pane-main", agentId: "codex", name: "reviewer" });
  expect(run).toMatchObject({ ok: true, paneId: "pane-h1" });
  expect(await page.evaluate(() => window.__e2eWorktree.spawns.at(-1))).toMatchObject({ agentCommand: "codex" });

  const after = await tabIds(page);
  expect(after).toHaveLength(3);
  expect(after[0]).toBe(parent);
  expect(after[2]).toBe(before[1]);
  const helper = page.locator(`[data-tab-id="${after[1]}"]`);
  await expect(helper).toHaveAttribute("data-helper", "true");
  await expect(helper).toContainText("reviewer");
  expect(await activeTabId(page)).toBe(parent);

  // read: what the helper printed comes back in the reply (never logged).
  await writeToPane(page, "pane-h1", "reviewing 3 files\r\nno issues found\r\n");
  const read = await cliRequest(page, { kind: "read", paneId: "pane-h1", lines: 10 });
  expect(read.ok).toBe(true);
  expect(String(read.text)).toContain("no issues found");

  // send: a plain paste, then Enter on its own; with bracketed paste on the text is wrapped.
  const writesOf = (paneId: string) => page.evaluate((id) => window.__e2eCli.writes.filter((w) => w.paneId === id).map((w) => w.data), paneId);
  expect(await cliRequest(page, { kind: "send", paneId: "pane-h1", text: "look at the diff" })).toMatchObject({ ok: true });
  expect(await writesOf("pane-h1")).toEqual(["look at the diff", "\r"]);
  await writeToPane(page, "pane-h1", "\x1b[?2004h");
  await cliRequest(page, { kind: "send", paneId: "pane-h1", text: "and the tests" });
  expect(await writesOf("pane-h1")).toEqual(["look at the diff", "\r", "\x1b[200~and the tests\x1b[201~", "\r"]);

  // Failures are answered too, with a short message.
  expect(await cliRequest(page, { kind: "run", callerPaneId: "pane-main", agentId: "nope", name: "x" })).toMatchObject({ ok: false, error: "unknown agent: nope" });
  expect(await cliRequest(page, { kind: "read", paneId: "pane-gone", lines: 5 })).toMatchObject({ ok: false });
  expect(await tabIds(page)).toHaveLength(3);

  await page.screenshot({ path: "test-results/screens/helpers-tabs.png" });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("Agents panel nests helpers under their parent and names programs by their label", async ({ page }) => {
  const errors = await openWorkspace(page);
  await cliRequest(page, { kind: "run", callerPaneId: "pane-main", agentId: "codex", name: "reviewer" });
  const now = Date.now();
  await emitEvent(page, "agents:changed", [
    { id: "a1", paneId: "pane-main", workspaceId: "ws-demo", kind: "claude", adapterId: "claude-code", state: "idle", sinceMs: now - 300_000, source: "hook", sessionId: "s1" },
    { id: "a2", paneId: "pane-h1", workspaceId: "ws-demo", kind: "codex", adapterId: "codex", state: "working", sinceMs: now - 40_000, source: "hook", sessionId: "s2" },
    { id: "a3", paneId: "pane-other", workspaceId: "ws-demo", kind: "other", adapterId: "program", label: "nightly-backup", state: "blocked", sinceMs: now - 90_000, source: "program", sessionId: "pane:pane-other" },
  ]);
  await page.evaluate(() => window.__e2e.pushHubSnapshot());
  await page.waitForTimeout(600);

  const idle = page.getByTestId("agents-section-idle");
  await idle.getByRole("button", { name: /idle session/ }).click();
  await expect(idle.locator("[data-inbox-row]")).toHaveCount(2);
  const nested = idle.locator("[data-helper-depth]");
  await expect(nested).toHaveCount(1);
  await expect(nested).toContainText("reviewer");
  // The helper is working but stays under the idle parent: no "working" section of its own.
  // (The fixture hub's sessions outside Kotilo have rows of their own.)
  await expect(page.locator('[data-testid="agents-section-working"] [data-inbox-row^="pane-"]')).toHaveCount(0);
  await expect(page.getByTestId("agents-section-blocked")).toContainText("nightly-backup");

  await page.screenshot({ path: "test-results/screens/helpers-agents.png" });
  expect(errors, errors.join("\n")).toEqual([]);
});
