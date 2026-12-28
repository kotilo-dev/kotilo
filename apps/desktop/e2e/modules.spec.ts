import { expect, test } from "@playwright/test";
import { waitForApp } from "./app";

// D-099 — Settings → Modules. Demo data only; the fake hub keeps what is saved.
const L = {
  en: { settings: "Settings", modules: "Modules", tasks: "Personal tasks", dictation: "Dictation", docs: "Docs check" },
  tr: { settings: "Ayarlar", modules: "Modüller", tasks: "Kişisel görevler", dictation: "Dikte", docs: "Doküman denetimi" },
} as const;

for (const theme of ["dark", "light"] as const) {
  for (const lang of ["en", "tr"] as const) {
    test(`modules · ${theme} · ${lang}`, async ({ page }) => {
      const l = L[lang];
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/?theme=${theme}&lang=${lang}`);
      await waitForApp(page);
      await page.evaluate(() => window.__e2e.pushHubSnapshot());
      const rail = page.getByRole("navigation").first();
      await rail.getByRole("button", { name: l.settings, exact: true }).click();
      await page.getByRole("button", { name: l.modules, exact: true }).click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `test-results/screens/settings-modules-${theme}-${lang}.png` });

      await expect(page.locator('[data-route="tasks"]')).toBeVisible();
      for (const name of [l.tasks, l.dictation, l.docs]) {
        const toggle = page.getByRole("switch", { name, exact: true });
        await toggle.click();
        await expect(toggle).toHaveAttribute("aria-checked", "false");
      }
      await expect(page.locator('[data-route="tasks"]')).toHaveCount(0);
      await expect(page.locator('[data-route="dictation"]')).toHaveCount(0);
      await page.mouse.move(0, 0);
      await page.waitForTimeout(400);
      await page.screenshot({ path: `test-results/screens/settings-modules-off-${theme}-${lang}.png` });

      // Its shortcut is gone too; the other screens keep their numbers.
      await page.keyboard.press("Alt+7");
      await expect(page.locator('[data-route="settings"]')).toHaveAttribute("aria-current", "page");
      await page.keyboard.press("Alt+8");
      await expect(page.locator('[data-route="sessions"]')).toHaveAttribute("aria-current", "page");
      expect(errors, errors.join("\n")).toEqual([]);
    });
  }
}
