import { expect, test } from "@playwright/test";
import { mockApi } from "./fixtures";

for (const path of ["/about", "/login"]) {
  for (const width of [390, 1363]) {
    test(`compact language switch on ${path} at ${width}px`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript(() =>
        window.localStorage.setItem("marketlift-locale", "en"),
      );
      await mockApi(page);
      await page.goto(path);

      // SSR defaults to Portuguese; the stored English preference proves
      // client hydration completed before interacting with the Radix trigger.
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      const english = page.getByRole("button", { name: "Language: English" });
      const portuguese = page.getByRole("button", {
        name: "Idioma: Português (Brasil)",
      });
      await expect(english).toBeVisible();
      await expect(english).toHaveAttribute("aria-haspopup", "menu");
      await expect(english).toHaveAttribute("aria-expanded", "false");
      const bounds = await english.boundingBox();
      expect(bounds).not.toBeNull();

      if (width < 1024) {
        // The border/pill is smaller, but the interactive target remains 44px.
        expect(bounds!.width).toBeGreaterThanOrEqual(44);
        expect(bounds!.width).toBeLessThanOrEqual(46);
        expect(bounds!.height).toBeGreaterThanOrEqual(44);
        const pill = await english.getByText("EN", { exact: true }).evaluate(
          (label) => {
            const box = label.parentElement!.getBoundingClientRect();
            return { width: box.width, height: box.height };
          },
        );
        expect(pill.width).toBeLessThanOrEqual(40);
        expect(pill.height).toBeLessThanOrEqual(32);
      } else {
        expect(bounds!.height).toBeLessThanOrEqual(32);
        expect(bounds!.width).toBeLessThanOrEqual(72);
      }

      if (testInfo.project.use.hasTouch) {
        await english.tap();
      } else {
        await english.click();
      }
      await expect(page.getByRole("menu")).toBeVisible();
      await expect(
        page.getByRole("menuitemradio", { name: /EN.*English/ }),
      ).toHaveAttribute("aria-checked", "true");
      const portugueseOption = page.getByRole("menuitemradio", { name: /PT.*Português/ });
      if (testInfo.project.use.hasTouch) {
        await portugueseOption.tap();
      } else {
        await portugueseOption.click();
      }
      await expect(portuguese).toBeVisible();
      await expect(portuguese).toHaveAttribute("aria-expanded", "false");
      await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");

      // Keyboard selection still opens, selects and closes the radio menu.
      await portuguese.focus();
      await portuguese.press("Enter");
      await expect(page.getByRole("menu")).toBeVisible();
      await page.keyboard.press("Home");
      await page.keyboard.press("Enter");
      await expect(english).toBeVisible();
      await expect(english).toHaveAttribute("aria-expanded", "false");
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await expect(english).toBeFocused();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width);
    });
  }
}
