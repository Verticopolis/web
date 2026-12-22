import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakePath, fakeCanvas } from "../../tests/fakeCanvas";
import { forgetOutlines } from "./art";
import { BUBBLE_LIFT } from "./bubbleLift";
import { INTRO_CLASS, type IntroHost } from "./player";
import {
  INTRO_SEEN_KEY,
  introLength,
  introStart,
  latchIntro,
  SHORT_INTRO_AFTER_POP,
  gumlarkIntroOnPage,
  startGumlarkIntro,
  type IntroPage,
} from "./start";

beforeEach(() => {
  forgetOutlines();
  vi.stubGlobal("Path2D", FakePath);
  document.body.innerHTML = "";
});
afterEach(() => vi.unstubAllGlobals());

const store = (seen: boolean) => {
  const kept = new Map<string, string>(seen ? [[INTRO_SEEN_KEY, "1"]] : []);
  return {
    getItem: vi.fn((k: string) => kept.get(k) ?? null),
    setItem: vi.fn((k: string, v: string) => void kept.set(k, v)),
  } as unknown as Storage;
};
const blocked = () => {
  throw new Error("blocked");
};

describe("introLength", () => {
  it("plays the whole intro until it has played here, then its end", () => {
    expect(introLength({ automated: false, forced: false, storage: () => store(false) })).toBe("full");
    expect(introLength({ automated: false, forced: false, storage: () => store(true) })).toBe("short");
  });

  it("plays none under automation, and the whole one for a preview", () => {
    expect(introLength({ automated: true, forced: false, storage: () => store(false) })).toBe("none");
    expect(introLength({ automated: true, forced: true, storage: () => store(true) })).toBe("full");
  });

  it("plays the short one when storage is blocked, since the latch could never be set", () => {
    expect(introLength({ automated: false, forced: false, storage: blocked })).toBe("short");
  });

  it("starts the short one just after the pop", () => {
    expect(introStart("full")).toBe(0);
    expect(introStart("short")).toBe(BUBBLE_LIFT.pop + SHORT_INTRO_AFTER_POP);
    expect(introStart("short")).toBeLessThan(BUBBLE_LIFT.duration);
  });

  it("latches without throwing even when storage is blocked", () => {
    const s = store(false);
    latchIntro(() => s);
    expect(s.setItem).toHaveBeenCalledWith(INTRO_SEEN_KEY, "1");
    expect(() => latchIntro(blocked)).not.toThrow();
  });
});

describe("startGumlarkIntro", () => {
  const page = (over: Partial<IntroPage>): IntroPage => {
    const canvas = fakeCanvas();
    const host: IntroHost = {
      now: () => 0,
      frame: () => 1,
      cancelFrame: () => {},
      later: () => {},
      context: () => canvas,
      audio: () => null,
    };
    return {
      doc: document,
      search: "",
      automated: false,
      storage: () => store(false),
      muted: false,
      reducedMotion: false,
      host,
      ...over,
    };
  };
  const skip = () => document.querySelector(`.${INTRO_CLASS}`)!.dispatchEvent(new Event("pointerdown"));

  it("latches once the whole intro has played, even when it was skipped", async () => {
    const s = store(false);
    const done = startGumlarkIntro(page({ storage: () => s }));
    skip();
    await done;
    expect(s.setItem).toHaveBeenCalledWith(INTRO_SEEN_KEY, "1");
  });

  it("never latches for a preview", async () => {
    const s = store(false);
    const done = startGumlarkIntro(page({ storage: () => s, search: "?debug=intro" }));
    skip();
    await done;
    expect(s.setItem).not.toHaveBeenCalled();
  });

  it("shows nothing under automation", async () => {
    await startGumlarkIntro(page({ automated: true }));
    expect(document.querySelector(`.${INTRO_CLASS}`)).toBeNull();
  });

  it("asks for no sound when the game is muted", async () => {
    const audio = vi.fn(() => null);
    const p = page({ muted: true });
    const done = startGumlarkIntro({ ...p, host: { ...p.host, audio } });
    skip();
    await done;
    expect(audio).not.toHaveBeenCalled();
  });
});

describe("gumlarkIntroOnPage", () => {
  it("reads the browser and plays nothing under automation", async () => {
    const win = { ...window, navigator: { webdriver: true }, document, location: window.location } as unknown as Window;
    await gumlarkIntroOnPage(win);
    expect(document.querySelector(`.${INTRO_CLASS}`)).toBeNull();
  });
});
