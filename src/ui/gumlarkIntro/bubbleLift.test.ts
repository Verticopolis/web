import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakePath, fakeCanvas } from "../../tests/fakeCanvas";
import { forgetOutlines, PINK } from "./art";
import { BUBBLE_LIFT, bubbleLiftSound } from "./bubbleLift";
import { LETTERS } from "./letters";
import { SOUND_RATE } from "./synth";

beforeEach(() => {
  forgetOutlines();
  vi.stubGlobal("Path2D", FakePath);
});
afterEach(() => vi.unstubAllGlobals());

const at = (t: number) => {
  const c = fakeCanvas();
  BUBBLE_LIFT.draw(c, t);
  return c;
};
const outlines = new Set(LETTERS.map((l) => l.d));
const letterFills = (c: ReturnType<typeof fakeCanvas>) =>
  c.calls.filter((k) => k.name === "fill" && k.args[0] instanceof FakePath && outlines.has((k.args[0] as FakePath).d));

describe("Bubble Lift's picture", () => {
  it("pops before it ends", () => {
    expect(BUBBLE_LIFT.pop).toBeLessThan(BUBBLE_LIFT.duration);
  });

  it("keeps the letters hidden at the start and shows all seven once they have dropped in", () => {
    expect(letterFills(at(0)).every((k) => k.alpha === 0)).toBe(true);
    const later = letterFills(at(3));
    expect(later).toHaveLength(7);
    expect(later.every((k) => k.alpha === 1)).toBe(true);
  });

  it("hangs the lark from its bubble before the pop and stands it on the word after", () => {
    const hangs = at(1.5).calls.filter((k) => k.name === "translate");
    expect(hangs.some((k) => k.args[0] === -76 && k.args[1] === -38)).toBe(true);
    const stands = at(3.5).calls.filter((k) => k.name === "translate");
    expect(stands.some((k) => k.args[0] === -41 && k.args[1] === -93)).toBe(true);
  });

  it("flings pink gum just after the pop and none by the end", () => {
    const pinkFills = (t: number) => at(t).calls.filter((k) => k.name === "fill" && k.fill === PINK).length;
    expect(pinkFills(BUBBLE_LIFT.pop + 0.1)).toBeGreaterThan(pinkFills(BUBBLE_LIFT.duration));
  });
});

describe("Bubble Lift's sound", () => {
  it("is the same samples every time, a little longer than the picture", () => {
    const a = bubbleLiftSound();
    const b = bubbleLiftSound();
    expect(a.length).toBe(Math.ceil(4.7 * SOUND_RATE));
    expect(a.length / SOUND_RATE).toBeGreaterThan(BUBBLE_LIFT.duration);
    expect(a).toEqual(b);
  });

  it("stays under its ceiling and is loudest around the pop", () => {
    const s = bubbleLiftSound();
    const peak = (from: number, to: number) => {
      let m = 0;
      for (let i = Math.floor(from * SOUND_RATE); i < to * SOUND_RATE; i++) m = Math.max(m, Math.abs(s[i]!));
      return m;
    };
    expect(peak(0, 4.7)).toBeLessThanOrEqual(0.7);
    expect(peak(0, 0.3)).toBe(0);
    expect(peak(2.04, 2.1)).toBeGreaterThan(peak(0.4, 0.5));
  });
});
