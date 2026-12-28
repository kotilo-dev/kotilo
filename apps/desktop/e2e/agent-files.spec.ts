import { expect, test, type Page } from "@playwright/test";
import { waitForApp } from "./app";
import { startAtFixtureTime } from "./clock";

startAtFixtureTime(test);

// D-098: the files of a finished turn open in Kotilo; one outside the workspace is read-only
// until the user says otherwise. Invented demo data only (agentFilesFixtures).
async function openDone(page: Page, theme = "dark", lang = "en"): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (e) => {
    // Monaco times every key press; under Playwright's fake clock `performance.measure` returns nothing.
    if (!e.message.includes("reading 'duration'")) errors.push(e.message);
  });
  await page.goto(`/?theme=${theme}&lang=${lang}&panes=pane-claude&files=done`);
  await waitForApp(page);
  await page.keyboard.press("Alt+1");
  await page.getByRole("button", { name: lang === "tr" ? "Yeni terminal" : "New terminal" }).first().click();
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__e2e.pushHubSnapshot());
  return errors;
}

/** Counts `pty_resize` calls from now on. */
async function countResizes(page: Page): Promise<() => Promise<number>> {
  await page.evaluate(() => {
    const w = window as unknown as { __resizes: number; __TAURI_INTERNALS__: { invoke: (cmd: string, ...rest: unknown[]) => unknown } };
    w.__resizes = 0;
    const invoke = w.__TAURI_INTERNALS__.invoke;
    w.__TAURI_INTERNALS__.invoke = (cmd, ...rest) => {
      if (cmd === "pty_resize") w.__resizes += 1;
      return invoke(cmd, ...rest);
    };
  });
  return () => page.evaluate(() => (window as unknown as { __resizes: number }).__resizes);
}

for (const theme of ["dark", "light"] as const) {
  test(`a finished turn's plan opens in the preview, reads wide and comes back · ${theme}`, async ({ page }) => {
    const errors = await openDone(page, theme);
    const row = page.locator("[data-inbox-row=pane-claude]");
    await expect(row.getByRole("button", { name: "approval-plan.md" })).toBeVisible();
    await expect(row.getByRole("button", { name: "cancel-flow.md" })).toBeVisible();
    await expect(row.getByText("+2")).toBeVisible();

    await row.getByRole("button", { name: "approval-plan.md" }).click();
    await expect(page.getByRole("heading", { name: "Approval flow rollout plan" })).toBeVisible();
    // Still listed: reading a file is not looking at the agent.
    await expect(row.getByRole("button", { name: "cancel-flow.md" })).toBeVisible();
    // The first diagram on a cold dev server waits for Vite to serve Mermaid.
    await expect(page.getByTestId("mermaid").locator("img")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("note")).toContainText("Orders already stuck in Pending");

    const resizes = await countResizes(page);
    const terminal = page.locator('[data-panel-id="terminal"]');
    const before = await terminal.boundingBox();
    await page.getByRole("button", { name: "Read wide (over the terminal)" }).click();
    await expect(page.getByRole("button", { name: "Back to terminal · Esc" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Outline" })).toContainText("State mapping");
    await page.waitForTimeout(400);
    const column = (await page.getByTestId("viewer-column").boundingBox())!;
    expect(Math.abs(column.x - before!.x)).toBeLessThan(2);
    expect(await terminal.boundingBox()).toEqual(before);
    await page.screenshot({ path: `test-results/screens/agent-files-wide-${theme}.png` });

    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Read wide (over the terminal)" })).toBeVisible();
    await expect(page.locator(".xterm-helper-textarea").first()).toBeFocused();
    await page.waitForTimeout(400);
    expect(await resizes()).toBe(0);
    await page.screenshot({ path: `test-results/screens/agent-files-${theme}.png` });
    expect(errors, errors.join("\n")).toEqual([]);
  });
}

test("a file outside the workspace is read-only until editing is enabled for it", async ({ page }) => {
  const errors = await openDone(page);
  await page.locator("[data-inbox-row=pane-claude]").getByRole("button", { name: "cancel-flow.md" }).click();
  await expect(page.getByRole("heading", { name: "Cancel flow notes" })).toBeVisible();
  const banner = page.getByTestId("outside-banner");
  await expect(banner).toContainText("Outside the workspace · read-only");
  await expect(page.getByText("Outside workspace · read-only", { exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/screens/agent-files-outside.png" });

  await banner.getByRole("button", { name: "Enable editing" }).click();
  await expect(banner).toContainText("Editing is on until Kotilo closes");
  const editor = page.locator(".monaco-editor .view-lines").first();
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.type("Refund the hold.");
  await expect(banner.getByRole("button", { name: "Lock again" })).toBeDisabled();
  await page.keyboard.press("Control+s");
  await expect(banner.getByRole("button", { name: "Lock again" })).toBeEnabled();
  await page.screenshot({ path: "test-results/screens/agent-files-outside-editing.png" });
  await banner.getByRole("button", { name: "Lock again" }).click();
  await expect(banner).toContainText("read-only");
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(page.getByText("Refund the hold.")).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});

test("a path outside the workspace in the terminal opens with Ctrl+click; a credential file is refused", async ({ page }) => {
  await openDone(page);
  await page.setViewportSize({ width: 1700, height: 900 }); // the path must fit one row: links do not span wrapped rows
  await page.waitForTimeout(400);
  await page.evaluate(async () => {
    const registry = await import("/src/features/terminal/terminalRegistry.ts");
    const entry = registry.allEntries()[0]!;
    await new Promise<void>((resolve) => entry.term.write("\x1b[2J\x1b[HNotes in C:\\Users\\demo\\.claude\\plans\\cancel-flow.md\r\n", resolve));
  });
  const box = (await page.locator(".xterm-screen").first().boundingBox())!;
  const cell = await page.evaluate(async () => {
    const registry = await import("/src/features/terminal/terminalRegistry.ts");
    const term = registry.allEntries()[0]!.term as unknown as { _core: { _renderService: { dimensions: { css: { cell: { width: number; height: number } } } } } };
    return term._core._renderService.dimensions.css.cell;
  });
  await page.mouse.move(box.x + cell.width * 14.5, box.y + cell.height * 0.5);
  await page.waitForTimeout(300);
  await page.keyboard.down("Control");
  await page.mouse.click(box.x + cell.width * 14.5, box.y + cell.height * 0.5);
  await page.keyboard.up("Control");
  await expect(page.getByTestId("outside-banner")).toBeVisible();

  await page.evaluate(async () => {
    const { openOutsideFile } = await import("/src/features/viewer/outsideFiles.ts");
    await openOutsideFile("ws-1", "C:\\Users\\demo\\.codex\\auth.json");
  });
  await expect(page.getByText("This file may hold logins or keys, so it is never opened")).toBeVisible();
});

test("a CSV shows as a table with a source view", async ({ page }) => {
  await openDone(page);
  await page.evaluate(async () => {
    const { useViewerStore } = await import("/src/stores/viewerStore.ts");
    const { useWorkspaceStore } = await import("/src/stores/workspaceStore.ts");
    useViewerStore.getState().openFile(useWorkspaceStore.getState().activeId!, "reports/test-results.csv", { pinned: true });
  });
  const table = page.getByTestId("csv-table");
  await expect(table.getByRole("columnheader").first()).toHaveText("test");
  await expect(table.getByText("maps cancelled, late")).toBeVisible();
  expect(await table.getByRole("row").count()).toBeLessThan(80);
  await page.screenshot({ path: "test-results/screens/agent-files-csv.png" });
  await table.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect(table.getByText("case 500", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Source", exact: true }).click();
  await expect(page.locator(".monaco-editor").first()).toBeVisible();
});

test("text selected in the preview becomes a note in the agent's message box", async ({ page }) => {
  await openDone(page);
  await page.locator("[data-inbox-row=pane-claude]").getByRole("button", { name: "approval-plan.md" }).click();
  const paragraph = page.getByText("Orders already stuck in Pending");
  await paragraph.click({ clickCount: 3 });
  await page.getByRole("button", { name: "Add note for the agent" }).click();
  await page.getByRole("textbox", { name: "Add review note" }).fill("Which script? Name it here.");
  await page.screenshot({ path: "test-results/screens/agent-files-note.png" });
  await page.keyboard.press("Enter");
  const composer = page.getByTestId("composer");
  await composer.getByRole("button", { name: "1 note" }).click();
  const field = composer.getByRole("textbox");
  await expect(field).toHaveValue(/docs\/approval-plan\.md:\d+/);
  await expect(field).toHaveValue(/Orders already stuck in Pending need the one-off backfill script\.\n```\nWhich script\? Name it here\./);
  await expect(composer.getByRole("button", { name: "1 note" })).toHaveCount(0);
});

test("following the agent shows the file it edits until the user opens another", async ({ page }) => {
  await openDone(page, "dark", "tr");
  await page.locator("[data-inbox-row=pane-claude]").getByRole("button", { name: "approval-plan.md" }).click();
  await page.getByRole("button", { name: /ajanını izle/ }).click();
  await expect(page.getByText(/^İzleniyor: /)).toBeVisible();
  await page.evaluate(() =>
    window.__e2e.emit("activity", {
      agent: "claude-code",
      sessionId: "demo-claude-1",
      entries: [{ id: 300, kind: "edit", tool: "Edit", target: "src/approval/approval.ts", startedAt: new Date().toISOString(), status: "running" }],
      plan: null,
    }),
  );
  await expect(page.getByTitle("src/approval/approval.ts", { exact: true }).filter({ hasText: "×" })).toBeVisible();
  await page.screenshot({ path: "test-results/screens/agent-files-follow-tr.png" });
  await page.getByTitle("docs/approval-plan.md", { exact: true }).filter({ hasText: "×" }).click();
  await expect(page.getByText(/^İzleniyor: /)).toHaveCount(0);
});

test("Review opens the diff of the first file in the workspace", async ({ page }) => {
  await openDone(page);
  await page.locator("[data-inbox-row=pane-claude]").getByRole("button", { name: "Review" }).click();
  await expect(page.getByText("approval-plan.md (diff)")).toBeVisible();
});
