import { expect, test, type Page } from "@playwright/test";
import { waitForApp } from "./app";
import { startAtFixtureTime } from "./clock";

startAtFixtureTime(test);

// D-100: the layout of a new install, the panel shortcuts around a focused terminal, the focus mark.
const LEFT = '[data-panel-id="left"]';

async function open(page: Page, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/?lang=en&${query}`);
  await waitForApp(page);
  await page.evaluate(() => window.__e2e.pushHubSnapshot());
  return errors;
}

const width = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!.width;

for (const theme of ["dark", "light"] as const) {
  test(`a new install gives the room to the terminal · ${theme}`, async ({ page }) => {
    const errors = await open(page, `theme=${theme}&fresh`);
    await expect(page.getByTestId("timeline-rail")).toHaveCount(0);
    expect(await width(page, '[data-panel-id="viewer"]')).toBe(0);
    expect(await width(page, '[data-panel-id="terminal"]')).toBeGreaterThanOrEqual(950);
    await page.getByRole("button", { name: "New terminal" }).first().click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `test-results/screens/layout-new-install-${theme}.png` });

    // The viewer opens with a file.
    await page.getByText("README.md", { exact: true }).first().dblclick();
    await expect.poll(() => width(page, '[data-panel-id="viewer"]')).toBeGreaterThan(300);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `test-results/screens/layout-new-install-viewer-${theme}.png` });
    expect(errors, errors.join("\n")).toEqual([]);
  });
}

test("Ctrl+B and Ctrl+J reach a focused terminal; the Shift forms toggle the columns everywhere", async ({ page }) => {
  const errors = await open(page, "theme=dark");
  await page.getByRole("button", { name: "New terminal" }).first().click();
  await page.waitForTimeout(800);
  await page.locator(".xterm-helper-textarea").first().focus();
  const writes = () => page.evaluate(() => window.__e2eCli.writes.map((w) => w.data).join(""));

  await page.keyboard.press("Control+b");
  await expect(page.getByText("Ctrl+B now goes to the terminal.")).toBeVisible();
  await page.keyboard.press("Control+j");
  expect(await writes()).toContain("\x02\n");
  await expect(page.getByText("now goes to the terminal.")).toHaveCount(1); // said once
  expect(await width(page, LEFT)).toBeGreaterThan(0);

  await page.keyboard.press("Control+Shift+B");
  await expect.poll(() => width(page, LEFT)).toBe(0);
  await page.keyboard.press("Control+Shift+B");
  await expect.poll(() => width(page, LEFT)).toBeGreaterThan(0);
  await page.keyboard.press("Control+Shift+J");
  await expect.poll(() => width(page, '[data-panel-id="terminal"]')).toBe(0);
  await page.keyboard.press("Control+Shift+J");
  await expect.poll(() => width(page, '[data-panel-id="terminal"]')).toBeGreaterThan(0);

  // Outside a terminal the plain keys work as before.
  await page.getByLabel("Filter agents").or(page.getByPlaceholder("Filter", { exact: true })).first().focus();
  await page.keyboard.press("Control+j");
  await expect.poll(() => width(page, '[data-panel-id="terminal"]')).toBe(0);
  expect(errors, errors.join("\n")).toEqual([]);
});
