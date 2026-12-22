import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakePath, fakeCanvas } from "../../tests/fakeCanvas";
import {
  blinking,
  bubble,
  burst,
  CREAM,
  drawFrame,
  easeInOut,
  forgetOutlines,
  lark,
  letter,
  LETTER_COUNT,
  littleBubble,
  NAVY,
  noise,
  overshoot,
  PINK,
  span,
  type IntroClip,
} from "./art";

beforeEach(() => {
  forgetOutlines();
  vi.stubGlobal("Path2D", FakePath);
});
afterEach(() => vi.unstubAllGlobals());

const filledPaths = (c: ReturnType<typeof fakeCanvas>) =>
  c.calls.filter((k) => k.name === "fill" && k.args[0] instanceof FakePath).map((k) => (k.args[0] as FakePath).d);

describe("the easing", () => {
  it("holds a span between 0 and 1", () => {
    expect(span(-1, 0, 2)).toBe(0);
    expect(span(1, 0, 2)).toBe(0.5);
    expect(span(5, 0, 2)).toBe(1);
  });

  it("overshoots past 1 on the way and settles on 1", () => {
    expect(overshoot(0)).toBe(0);
    expect(overshoot(1)).toBe(1);
    expect(overshoot(0.8)).toBeGreaterThan(1);
    expect(easeInOut(0.5)).toBe(0.5);
  });

  it("gives the same noise for the same seed every time", () => {
    expect(noise(7)).toBe(noise(7));
    expect(noise(7)).not.toBe(noise(8));
    expect(noise(7)).toBeGreaterThanOrEqual(0);
    expect(noise(7)).toBeLessThan(1);
  });

  it("blinks for an eighth of a second from each start", () => {
    expect(blinking(1.05, 1)).toBe(true);
    expect(blinking(1.2, 1)).toBe(false);
    expect(blinking(2.01, 1, 2)).toBe(true);
  });

  it("brings the little bubble back from nothing to its size", () => {
    expect(littleBubble(1, 2)).toBe(0);
    expect(littleBubble(3, 2)).toBe(13);
  });
});

describe("the lark", () => {
  it("draws its body and wing, and a bubble only when it has one", () => {
    const c = fakeCanvas();
    lark(c, { x: 100, y: 200, s: 2 });
    expect(filledPaths(c)).toHaveLength(2);
    expect(c.calls.some((k) => k.name === "arc" && k.fill === PINK)).toBe(false);

    const blowing = fakeCanvas();
    lark(blowing, { x: 100, y: 200, s: 2, bubble: 30 });
    expect(blowing.calls.some((k) => k.name === "arc" && k.args[2] === 30)).toBe(true);
  });

  it("stands by its feet, or hangs from its beak tip", () => {
    const feet = fakeCanvas();
    lark(feet, { x: 100, y: 200, s: 2 });
    expect(feet.calls.filter((k) => k.name === "translate")[0]!.args).toEqual([100, 200]);
    expect(feet.calls.filter((k) => k.name === "translate")[1]!.args).toEqual([-41, -93]);

    const beak = fakeCanvas();
    lark(beak, { beakAt: [300, 400], s: 2 });
    expect(beak.calls.filter((k) => k.name === "translate")[1]!.args).toEqual([-76, -38]);
  });

  it("shuts its eye as a stroke and opens it wide with a pupil", () => {
    const shut = fakeCanvas();
    lark(shut, { x: 0, y: 0, s: 1, eye: "shut" });
    expect(shut.calls.some((k) => k.name === "arc" && k.args[2] === 3.6 && k.args[3] === 0.25)).toBe(true);

    const wide = fakeCanvas();
    lark(wide, { x: 0, y: 0, s: 1, eye: "wide" });
    expect(wide.calls.some((k) => k.name === "arc" && k.args[2] === 6)).toBe(true);
    expect(wide.calls.some((k) => k.name === "arc" && k.args[2] === 2.5 && k.fill === NAVY)).toBe(true);
  });

  it("wears popped gum, with a drip once it is more than half there", () => {
    const some = fakeCanvas();
    lark(some, { x: 0, y: 0, s: 1, gum: 0.4 });
    expect(some.calls.some((k) => k.name === "fillRect")).toBe(false);
    const lots = fakeCanvas();
    lark(lots, { x: 0, y: 0, s: 1, gum: 1 });
    expect(lots.calls.filter((k) => k.name === "fillRect")).toHaveLength(1);
  });
});

describe("the wordmark", () => {
  it("fills each letter's own outline in navy", () => {
    const c = fakeCanvas();
    for (let i = 0; i < LETTER_COUNT; i++) letter(c, i, { wordX: 0, baseY: 0, size: 1 });
    const fills = filledPaths(c);
    expect(fills).toHaveLength(7);
    expect(new Set(fills).size).toBe(7);
    expect(c.calls.filter((k) => k.name === "fill").every((k) => k.fill === NAVY)).toBe(true);
  });

  it("skips a letter squashed flat and one past the word's end", () => {
    const c = fakeCanvas();
    letter(c, 0, { wordX: 0, baseY: 0, size: 1, sy: 0 });
    letter(c, LETTER_COUNT, { wordX: 0, baseY: 0, size: 1 });
    expect(c.calls).toHaveLength(0);
  });

  it("draws a letter at the opacity it is given", () => {
    const c = fakeCanvas();
    letter(c, 0, { wordX: 0, baseY: 0, size: 1, alpha: 0 });
    expect(c.calls.find((k) => k.name === "fill")!.alpha).toBe(0);
  });
});

describe("a pop", () => {
  const pop = { at: 1, x: 100, y: 100, radius: 50, bits: 10, speed: 900, seed: 3 };

  it("draws a ring first, then only the flying bits, then nothing", () => {
    const early = fakeCanvas();
    burst(early, 1.05, pop);
    expect(early.calls.filter((k) => k.name === "stroke")).toHaveLength(1);
    expect(early.calls.filter((k) => k.name === "fill")).toHaveLength(10);

    const later = fakeCanvas();
    burst(later, 1.4, pop);
    expect(later.calls.filter((k) => k.name === "stroke")).toHaveLength(0);
    expect(later.calls.filter((k) => k.name === "fill")).toHaveLength(10);

    for (const t of [0.9, 1.8]) {
      const none = fakeCanvas();
      burst(none, t, pop);
      expect(none.calls).toHaveLength(0);
    }
  });

  it("draws a bubble as a pink disc with a shine", () => {
    const c = fakeCanvas();
    bubble(c, 0, 0, 20);
    expect(c.calls.filter((k) => k.name === "fill")[0]!.fill).toBe(PINK);
    expect(c.calls.filter((k) => k.name === "stroke")).toHaveLength(1);
  });
});

describe("a frame", () => {
  it("scales the scene to the canvas, clears it to cream and holds the clip at its end", () => {
    const draw = vi.fn();
    const clip: IntroClip = { id: "test", duration: 4, pop: 2, draw };
    const c = fakeCanvas(2560);
    drawFrame(c, clip, 9);
    expect(c.calls[0]).toMatchObject({ name: "setTransform", args: [2, 0, 0, 2, 0, 0] });
    expect(c.calls[1]).toMatchObject({ name: "fillRect", args: [0, 0, 1280, 720], fill: CREAM });
    expect(draw).toHaveBeenCalledTimes(1);
    expect(draw.mock.calls[0]![0]).toBe(c);
    expect(draw.mock.calls[0]![1]).toBe(4);
  });
});
