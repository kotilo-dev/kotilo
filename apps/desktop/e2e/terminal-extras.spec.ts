import { expect, test, type Page } from "@playwright/test";
import { startAtFixtureTime } from "./clock";

startAtFixtureTime(test);

// D-068: OSC 52 clipboard writes, Reset terminal / Copy recent output from the tab menu and the
// palette, and the link actions on a plain click. Invented demo text only.
async function openShell(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/?theme=dark&lang=en&panes=none");
  await page.waitForTimeout(1000);
  await page.keyboard.press("Alt+1");
  await page.getByRole("button", { name: "New terminal" }).first().click();
  await page.waitForTimeout(500);
  return errors;
}

async function writeToTerminal(page: Page, data: string): Promise<void> {
  await page.evaluate(async (text) => {
    const registry = await import("/src/features/terminal/terminalRegistry.ts");
    const entry = registry.allEntries()[0]!;
    await new Promise<void>((resolve) => entry.term.write(text, resolve));
  }, data);
}

test("OSC 52 writes reach the clipboard, queries and the off switch are ignored", async ({ page }) => {
  const errors = await openShell(page);
  const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
  await writeToTerminal(page, `\x1b]52;c;${b64("copied from vim ✓")}\x07`);
  await writeToTerminal(page, "\x1b]52;c;?\x07");
  await expect.poll(() => page.evaluate(() => window.__e2eClipboard)).toEqual(["copied from vim ✓"]);

  await page.evaluate(async () => {
    const { useSettingsStore } = await import("/src/stores/settingsStore.ts");
    useSettingsStore.getState().update({ terminal: { osc52Clipboard: false } });
  });
  await writeToTerminal(page, `\x1b]52;c;${b64("blocked")}\x07`);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__e2eClipboard)).toEqual(["copied from vim ✓"]);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("tab menu: copy recent output and reset stuck mouse mode", async ({ page }) => {
  const errors = await openShell(page);
  await writeToTerminal(page, "\r\n\r\nPS C:\src> npm test\r\n42 passed\r\n\x1b[?1000h\x1b[?1006h");
  expect(await page.evaluate(async () => (await import("/src/features/terminal/terminalRegistry.ts")).allEntries()[0]!.term.modes.mouseTrackingMode)).not.toBe("none");

  const tab = page.locator("[data-tab-id]").first();
  await tab.click({ button: "right" });
  await page.screenshot({ path: "test-results/screens/terminal-tab-menu.png" });
  await page.getByRole("menuitem", { name: "Copy recent output" }).click();
  await expect.poll(() => page.evaluate(() => window.__e2eClipboard.at(-1))).toContain("npm test\n42 passed");

  await tab.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Reset terminal" }).click();
  await expect(page.getByText("Terminal modes reset.")).toBeVisible();
  expect(await page.evaluate(async () => (await import("/src/features/terminal/terminalRegistry.ts")).allEntries()[0]!.term.modes.mouseTrackingMode)).toBe("none");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("a plain click on a link offers its actions", async ({ page }) => {
  const errors = await openShell(page);
  await writeToTerminal(page, "\x1b[2J\x1b[HSee https://example.com/docs for details\r\n");
  const rows = page.locator(".xterm-screen");
  const box = (await rows.boundingBox())!;
  const cell = await page.evaluate(async () => {
    const registry = await import("/src/features/terminal/terminalRegistry.ts");
    const term = registry.allEntries()[0]!.term as unknown as { _core: { _renderService: { dimensions: { css: { cell: { width: number; height: number } } } } } };
    return term._core._renderService.dimensions.css.cell;
  });
  // Column 10 of row 1 is inside the URL.
  await page.mouse.move(box.x + cell.width * 10.5, box.y + cell.height * 0.5);
  await page.waitForTimeout(300);
  await page.mouse.click(box.x + cell.width * 10.5, box.y + cell.height * 0.5);
  await expect(page.getByRole("menuitem", { name: "Open in browser" })).toBeVisible();
  await page.screenshot({ path: "test-results/screens/terminal-link-menu.png" });
  await page.getByRole("menuitem", { name: "Copy link" }).click();
  await expect.poll(() => page.evaluate(() => window.__e2eClipboard.at(-1))).toBe("https://example.com/docs");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("Ctrl+click on an OSC 8 link opens it once through the opener, without a confirm", async ({ page }) => {
  const errors = await openShell(page);
  page.on("dialog", (d) => {
    errors.push(`dialog: ${d.message()}`);
    void d.dismiss();
  });
  await writeToTerminal(page, "\x1b[2J\x1b[HSee \x1b]8;;https://example.com/docs\x07the docs page\x1b]8;;\x07 for details\r\n");
  const box = (await page.locator(".xterm-screen").boundingBox())!;
  const cell = await page.evaluate(async () => {
    const registry = await import("/src/features/terminal/terminalRegistry.ts");
    const term = registry.allEntries()[0]!.term as unknown as { _core: { _renderService: { dimensions: { css: { cell: { width: number; height: number } } } } } };
    return term._core._renderService.dimensions.css.cell;
  });
  // Column 8 of row 1 is inside the link text.
  const x = box.x + cell.width * 8.5;
  const y = box.y + cell.height * 0.5;
  await page.mouse.move(x, y);
  await page.waitForTimeout(300);
  await page.keyboard.down("Control");
  await page.mouse.click(x, y);
  await page.keyboard.up("Control");
  await expect.poll(() => page.evaluate(() => window.__e2eOpenedUrls.length)).toBe(1);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__e2eOpenedUrls)).toEqual(["https://example.com/docs"]);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("a program that tracks the mouse owns Ctrl+click on a link; Ctrl+Shift+click opens it here", async ({ page }) => {
  const errors = await openShell(page);
  // Claude Code's fullscreen mode turns on mouse tracking and opens Ctrl+clicked links itself.
  await writeToTerminal(page, "\x1b[2J\x1b[H\x1b[?1000h\x1b[?1006hSee \x1b]8;;https://example.com/docs\x07the docs page\x1b]8;;\x07 for details\r\n");
  const box = (await page.locator(".xterm-screen").boundingBox())!;
  const cell = await page.evaluate(async () => {
    const registry = await import("/src/features/terminal/terminalRegistry.ts");
    const term = registry.allEntries()[0]!.term as unknown as { _core: { _renderService: { dimensions: { css: { cell: { width: number; height: number } } } } } };
    return term._core._renderService.dimensions.css.cell;
  });
  const x = box.x + cell.width * 8.5;
  const y = box.y + cell.height * 0.5;
  await page.mouse.move(x, y);
  await page.waitForTimeout(300);
  await page.keyboard.down("Control");
  await page.mouse.click(x, y);
  await page.keyboard.up("Control");
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__e2eOpenedUrls)).toEqual([]);

  await page.keyboard.down("Control");
  await page.keyboard.down("Shift");
  await page.mouse.move(x + 1, y);
  await page.waitForTimeout(300);
  await page.mouse.click(x + 1, y);
  await page.keyboard.up("Shift");
  await page.keyboard.up("Control");
  await expect.poll(() => page.evaluate(() => window.__e2eOpenedUrls)).toEqual(["https://example.com/docs"]);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("Ctrl+click on a file path opens it in the viewer even while a program tracks the mouse", async ({ page }) => {
  const errors = await openShell(page);
  // Claude Code's fullscreen mode tracks the mouse but does not open plain-text file paths itself.
  await writeToTerminal(page, "\x1b[2J\x1b[H\x1b[?1000h\x1b[?1006hEdited src/app.ts:12 just now\r\n");
  const box = (await page.locator(".xterm-screen").boundingBox())!;
  const cell = await page.evaluate(async () => {
    const registry = await import("/src/features/terminal/terminalRegistry.ts");
    const term = registry.allEntries()[0]!.term as unknown as { _core: { _renderService: { dimensions: { css: { cell: { width: number; height: number } } } } } };
    return term._core._renderService.dimensions.css.cell;
  });
  const x = box.x + cell.width * 10.5;
  const y = box.y + cell.height * 0.5;
  await page.mouse.move(x, y);
  await page.waitForTimeout(300);
  await page.keyboard.down("Control");
  await page.mouse.click(x, y);
  await page.keyboard.up("Control");
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const { useViewerStore } = await import("/src/stores/viewerStore.ts");
        return Object.values(useViewerStore.getState().byWorkspace).flatMap((ws) => ws.tabs.map((t) => ("rel" in t ? t.rel : "")));
      }),
    )
    .toContain("src/app.ts");
  expect(errors, errors.join("\n")).toEqual([]);
});

test("Ctrl+Shift+O lists the existing files the terminal mentions, with a preview and actions", async ({ page }) => {
  const errors = await openShell(page);
  await writeToTerminal(page, "Read src/app.ts:12 and src/missing.ts\r\nEdited src/hub/client.ts\r\nRead src/app.ts again\r\n");
  await page.locator(".xterm-screen").click();
  await page.keyboard.press("Control+Shift+O");

  const dialog = page.getByRole("dialog", { name: "Files in this terminal" });
  await expect(dialog).toBeVisible();
  const rows = dialog.getByRole("option");
  // Newest mention first; the missing file is not listed; app.ts keeps the line it was shown with.
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("app.ts:12");
  await expect(rows.nth(1)).toContainText("client.ts");
  await expect(dialog.getByTestId("terminal-file-preview")).toContainText("export const ready = true;");
  await page.screenshot({ path: "test-results/screens/terminal-files-panel.png" });

  await dialog.getByRole("button", { name: "Copy relative path" }).click();
  await expect.poll(() => page.evaluate(() => window.__e2eClipboard.at(-1))).toBe("src/app.ts");

  await page.keyboard.type("client");
  await expect(rows).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const { useViewerStore } = await import("/src/stores/viewerStore.ts");
        return Object.values(useViewerStore.getState().byWorkspace).flatMap((ws) => ws.tabs.map((t) => ("rel" in t ? t.rel : "")));
      }),
    )
    .toContain("src/hub/client.ts");
  expect(errors, errors.join("\n")).toEqual([]);
});

/** One second of 8 kHz, 8-bit mono silence: a valid WAV the player can load, with no sound. */
function silentWav(): Buffer {
  const samples = 8000;
  const wav = Buffer.alloc(44 + samples, 128);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + samples, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16); // fmt chunk size
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(8000, 24); // sample rate
  wav.writeUInt32LE(8000, 28); // byte rate
  wav.writeUInt16LE(1, 32); // block align
  wav.writeUInt16LE(8, 34); // bits per sample
  wav.write("data", 36);
  wav.writeUInt32LE(samples, 40);
  return wav;
}

test("Ctrl+Shift+O shows an audio player for a sound file, loaded from the adfs URL", async ({ page }) => {
  // The fake backend has no adfs server: the route stands in for it. Nothing is played.
  const requested: string[] = [];
  await page.route("http://adfs.localhost/**", (route) => {
    requested.push(new URL(route.request().url()).pathname);
    return route.fulfill({ status: 200, contentType: "audio/wav", body: silentWav() });
  });
  const errors = await openShell(page);
  await writeToTerminal(page, "Saved media/demo.wav\r\n");
  await page.locator(".xterm-screen").click();
  await page.keyboard.press("Control+Shift+O");

  const dialog = page.getByRole("dialog", { name: "Files in this terminal" });
  await expect(dialog.getByRole("option")).toHaveCount(1);
  const player = dialog.getByTestId("media-player");
  await expect(player).toBeVisible();
  await expect.poll(() => player.evaluate((el: HTMLMediaElement) => el.duration)).toBeCloseTo(1, 1);
  await expect(dialog.getByText("This file can't be played here.")).toHaveCount(0);
  expect(requested.some((p) => p.endsWith("/media/demo.wav"))).toBe(true);
  await page.screenshot({ path: "test-results/screens/terminal-files-audio.png" });
  expect(errors, errors.join("\n")).toEqual([]);
});
