import { test, expect, type Page } from "@playwright/test";
import { expectEngineHosted } from "./helpers";

/**
 * The studio's Privacy window in a real browser: Help > Privacy… and `#privacy`
 * on the address open it, and Don't count me sets the studio's cookie and says
 * the game counts nothing. The unit tests drive each piece with spies (src/ui/privacyWindow.test.ts).
 */

test.afterEach(async ({ page }) => expectEngineHosted(page));

async function boot(page: Page, path = "/"): Promise<void> {
  await page.goto(path);
  await page.waitForFunction(() => Boolean((window as unknown as { game?: unknown }).game), undefined, {
    timeout: 30_000,
  });
}

const privacyWindow = (page: Page) => page.locator("#privacy-window");

test("Help > Privacy… opens the window, Don't count me sets the studio's cookie, and Count me again keeps the game", async ({
  page,
}) => {
  await boot(page);
  await page.evaluate(() => document.getElementById("splash")?.remove());
  await page.locator("#mb-help").click();
  await page.locator("#mb-privacy").click();
  const win = privacyWindow(page);
  await expect(win).toBeVisible();
  await win.locator('[data-act="stop"]').click();
  await expect(win.locator('[data-act="again"]')).toBeVisible();
  const cookies = await page.context().cookies();
  expect(cookies.find((c) => c.name === "vc-dont-count")?.value).toBeTruthy();
  // Count me again clears the cookie and leaves the game where it was.
  await page.evaluate(() => ((window as unknown as { samePage?: boolean }).samePage = true));
  await win.locator('[data-act="again"]').click();
  await expect(win).toHaveCount(0);
  const after = await page.context().cookies();
  expect(after.find((c) => c.name === "vc-dont-count")).toBeUndefined();
  expect(await page.evaluate(() => (window as unknown as { samePage?: boolean }).samePage)).toBe(true);
});

test("#privacy on the address opens the window, and closing it takes the hash away", async ({ page }) => {
  await boot(page, "/#privacy");
  const win = privacyWindow(page);
  await expect(win).toBeVisible();
  await win.locator('[data-act="close"]').click();
  await expect(win).toHaveCount(0);
  expect(new URL(page.url()).hash).toBe("");
});
