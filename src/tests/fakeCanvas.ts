/**
 * A stand-in 2D context for the intro's unit tests: it records every call and
 * every style it is given, so a test can say what was drawn without a canvas.
 * Test-only; nothing in the game imports it.
 */
import type { IntroCanvas } from "../ui/gumlarkIntro/art";

export interface DrawCall {
  readonly name: string;
  readonly args: readonly unknown[];
  /** The fill style when the call was made. */
  readonly fill: unknown;
  readonly alpha: number;
}

export interface FakeCanvas extends IntroCanvas {
  readonly calls: DrawCall[];
}

/** A recording context over a canvas `width` pixels wide. */
export function fakeCanvas(width = 1280): FakeCanvas {
  const calls: DrawCall[] = [];
  const state: Record<string, unknown> = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    globalAlpha: 1,
  };
  const target = { calls, canvas: { width } } as Record<string, unknown>;
  return new Proxy(target, {
    get(t, key: string) {
      if (key in t) return t[key];
      if (key in state) return state[key];
      return (...args: unknown[]) => {
        calls.push({ name: key, args, fill: state.fillStyle, alpha: state.globalAlpha as number });
      };
    },
    set(_t, key: string, value) {
      state[key] = value;
      return true;
    },
  }) as unknown as FakeCanvas;
}

/** A Path2D that remembers its outline, for a page with none. */
export class FakePath {
  constructor(readonly d = "") {}
}
