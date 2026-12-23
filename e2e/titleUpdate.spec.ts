import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";
import { storedSaves } from "./helpers";

/**
 * An update found while the title screen is up. The update message never
 * opens by itself over the title screen: an Update button shows in its top
 * row and opens it. There Later writes no save, and Update now saves nothing
 * and comes back to the title screen (no resume flag), with or without a
 * tower saved.
 */
test.setTimeout(90_000);

const OLD: Record<string, string> = JSON.parse(
  readFileSync(new URL("./fixtures/storage-4.2.json", import.meta.url), "utf8"),
);

/** Put a player's saves in place before the game boots. */
async function seed(page: Page): Promise<void> {
  await page.addInitScript((seeded) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    for (const [key, value] of Object.entries(seeded)) localStorage.setItem(key, value);
  }, OLD);
}

/** Announce a new build the way the PWA layer does; its activate only counts. */
async function announceUpdate(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { updatesApplied: number };
    w.updatesApplied = 0;
    window.game.onUpdateAvailable(
      async () => {
        w.updatesApplied++;
      },
      { version: "9.9.9", sha: "abc1234", notes: ["A sample note."] },
    );
  });
}

for (const withSave of [false, true]) {
  test(`the title screen's Update button, ${withSave ? "with" : "without"} a saved tower`, async ({ page }) => {
    if (withSave) await seed(page);
    await page.goto("/");
    await page.waitForFunction(() => !!window.game && !!window.__vcEngine?.status?.hosted, undefined, {
      timeout: 30_000,
    });
    const title = page.locator("#splash");
    await expect(title.locator(withSave ? '[data-splash="continue"]' : '[data-splash="new"]')).toBeVisible();
    await expect(title.locator('[data-splash="update"]')).toHaveCount(0);

    await announceUpdate(page);
    const update = title.locator('[data-splash="update"]');
    await expect(update).toBeVisible();
    // Several turns of the auto-pop poll pass, and the message stays shut.
    await page.waitForTimeout(1500);
    await expect(page.locator("#modal[open]")).toHaveCount(0);
    // What the boot wrote has settled by now; nothing below may add to it.
    const before = await storedSaves(page);

    await update.click();
    const box = page.locator("#modal[open]");
    await expect(box).toContainText("brings you back to this screen");
    await expect(box).not.toContainText("saves your tower");
    await box.locator('[data-act="later"]').click();
    await expect(page.locator("#modal[open]")).toHaveCount(0);
    await expect(update, "Update stays until the update is in").toBeVisible();
    expect(await storedSaves(page), "Later writes no save").toEqual(before);

    await update.click();
    await page.locator('#modal[open] [data-act="update"]').click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { updatesApplied: number }).updatesApplied))
      .toBe(1);
    expect(
      await page.evaluate(() => sessionStorage.getItem("vc-resume-after-update")),
      "the reload comes back to the title screen",
    ).toBeNull();
    await expect(title).toBeVisible();
    expect(await storedSaves(page), "Update now saves nothing here").toEqual(before);
  });
}
