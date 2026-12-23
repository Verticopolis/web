import { test, expect, type Page } from "@playwright/test";
import { buildToStar, expectEngineHosted } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
test.afterEach(async ({ page }) => expectEngineHosted(page));

/** The current center of the rendered machine room, in page coordinates. */
async function handlePoint(page: Page, shaft: number) {
  await page.waitForFunction((id) => window.game.engine.handleHit.some((h) => h.shaft === id && h.end === "up"), shaft);
  return page.evaluate((id) => {
    const h = window.game.engine.handleHit.find((entry) => entry.shaft === id && entry.end === "up")!;
    const r = document.getElementById("view")!.getBoundingClientRect();
    return { x: r.left + h.art.x + h.art.w / 2, y: r.top + h.art.y + h.art.h / 2 };
  }, shaft);
}

test("touch taps and drags resize an unselected elevator with the elevator tool armed", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => Boolean(window.game));
  await page.evaluate(() => document.getElementById("splash")?.remove());
  await page.evaluate(buildToStar, 2);
  const shaft = await page.evaluate(() => {
    const g = window.game;
    if (!g.sim.buildTransport("elevatorStandard", 186, 1, 3).ok) throw new Error("shaft placement failed");
    const t = g.sim.tower.transportAt(1, 186);
    if (!t) throw new Error("shaft missing");
    g.clearSelection();
    g.tool = { type: "build", kind: "elevatorStandard" };
    g.engine.setCamera(188, 3, 1);
    return t.id;
  });
  const top = () => page.evaluate((id) => window.game.engine.sim.tower.getTransport(id)?.top, shaft);
  const count = () => page.evaluate(() => window.game.engine.sim.tower.transports.length);
  const before = await count();

  const tap = await handlePoint(page, shaft);
  await page.touchscreen.tap(tap.x, tap.y);
  await expect.poll(top).toBe(4);
  expect(await count()).toBe(before);

  const start = await handlePoint(page, shaft);
  const targetY = await page.evaluate(() => {
    const e = window.game.engine;
    const r = document.getElementById("view")!.getBoundingClientRect();
    // The middle of floor 7's row: two floors above the box on floor 5, so the top moves from 4 to 6.
    return r.top + (e.worldToScreenY(7) + e.worldToScreenY(6)) / 2;
  });
  const cdp = await page.context().newCDPSession(page);
  const point = (y: number) => [{ x: start.x, y, id: 1 }];
  try {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(start.y) });
    for (let i = 1; i <= 6; i++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: point(start.y + ((targetY - start.y) * i) / 6),
      });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await cdp.detach();
  }
  await expect.poll(top).toBe(6);
  expect(await count()).toBe(before);
});
