import { describe, expect, it } from "vitest";
import { master, pop, SOUND_RATE, track } from "./synth";

const energy = (s: Float32Array) => s.reduce((sum, v) => sum + v * v, 0);

describe("the intro's synth", () => {
  it("writes a pop where it is asked, and a big pop rings longer than a small one", () => {
    const small = track(1);
    pop(small, 0.5, false);
    const big = track(1);
    pop(big, 0.5, true);
    expect(small.samples.subarray(0, Math.floor(0.5 * SOUND_RATE)).every((v) => v === 0)).toBe(true);
    const tail = (t: ReturnType<typeof track>) => energy(t.samples.subarray(Math.floor(0.6 * SOUND_RATE)));
    expect(tail(big)).toBeGreaterThan(tail(small));
  });

  it("softens the peaks under its ceiling", () => {
    const t = track(0.01);
    t.samples.fill(5);
    const out = master(t);
    expect(Math.max(...out)).toBeLessThanOrEqual(0.7);
    expect(out[0]).toBeGreaterThan(0.69);
  });
});
