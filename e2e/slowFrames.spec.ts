import { test, expect } from "@playwright/test";

import { expectEngineHosted } from "./helpers";

// Every test must end with its tower still on the engine.
test.afterEach(async ({ page }) => expectEngineHosted(page));

/** Game minutes the clock gains over `ms` of wall time. */
async function minutesOver(page: import("@playwright/test").Page, ms: number): Promise<number> {
  const before = await page.evaluate(() => window.game.reader.header.minutes);
  await page.waitForTimeout(ms);
  return (await page.evaluate(() => window.game.reader.header.minutes)) - before;
}

/**
 * A software renderer on a big window draws about 2 frames a second. Excalibur
 * counts any frame over 200 ms as 1 ms, so the game clock all but stopped
 * there; the renderer now hands the game each slow frame's real length.
 */
test("the game clock keeps running at 2 frames a second", async ({ page }) => {
  // Every frame busy-waits about half a second once the test turns it on.
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    const w = window as unknown as { slowFrames: boolean };
    w.slowFrames = false;
    window.requestAnimationFrame = (cb) =>
      raf((t) => {
        if (w.slowFrames) {
          const end = performance.now() + 480;
          while (performance.now() < end) {
            // a slow frame
          }
        }
        cb(t);
      });
  });
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.__vcEngine?.status.hosted && window.game?.sim));
  await page.evaluate(() => {
    document.getElementById("splash")?.remove();
    window.game.setSpeed(2);
  });
  await page.waitForFunction(() => window.game.reader.header.minutes > 0, undefined, { timeout: 30_000 });
  const normal = await minutesOver(page, 4000);
  expect(normal, "the clock runs at a normal frame rate").toBeGreaterThan(0);

  await page.evaluate(() => ((window as unknown as { slowFrames: boolean }).slowFrames = true));
  await page.waitForTimeout(1500); // let the slow frames settle in
  const slow = await minutesOver(page, 4000);
  // About 40% of the normal rate (the engine's per-frame step budget caps it);
  // before the fix it was all but zero.
  expect(slow, `slow frames gained ${slow} game minutes against ${normal}`).toBeGreaterThan(normal * 0.2);
});
