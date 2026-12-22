import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BOOT_READY_CLASS } from "../../bootCover";
import { FakePath, fakeCanvas } from "../../tests/fakeCanvas";
import { forgetOutlines } from "./art";
import { BUBBLE_LIFT } from "./bubbleLift";
import { INTRO_CLASS, type IntroHost } from "./player";
import {
  afterGumlarkIntro,
  bootCoverDone,
  INTRO_HOLD_MAX_MS,
  INTRO_SEEN_KEY,
  introLength,
  introStart,
  latchIntro,
  STUDIO_COVER_ID,
  SHORT_INTRO_AFTER_POP,
  gumlarkIntroOnPage,
  soundAllowedAfterIntro,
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
    expect(introLength({ desktop: false, automated: false, forced: false, storage: () => store(false) })).toBe("full");
    expect(introLength({ desktop: false, automated: false, forced: false, storage: () => store(true) })).toBe("short");
  });

  it("plays none under automation or in the desktop build, and the whole one for a preview", () => {
    expect(introLength({ desktop: false, automated: true, forced: false, storage: () => store(false) })).toBe("none");
    expect(introLength({ desktop: false, automated: true, forced: true, storage: () => store(true) })).toBe("full");
    expect(introLength({ desktop: true, automated: false, forced: false, storage: () => store(false) })).toBe("none");
  });

  it("plays the short one when storage is blocked, since the latch could never be set", () => {
    expect(introLength({ desktop: false, automated: false, forced: false, storage: blocked })).toBe("short");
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
      desktop: false,
      storage: () => store(false),
      muted: false,
      reducedMotion: false,
      host,
      ready: () => Promise.resolve(),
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

  it("shows nothing under automation, and holds nothing back", async () => {
    await startGumlarkIntro(page({ automated: true }));
    expect(document.querySelector(`.${INTRO_CLASS}`)).toBeNull();
    await expect(afterGumlarkIntro()).resolves.toBeUndefined();
  });

  it("keeps the finished logo up until the game is ready, for a limited time", async () => {
    const timers: { run: () => void; ms: number }[] = [];
    const p = page({ ready: () => new Promise(() => {}) });
    const done = startGumlarkIntro({ ...p, host: { ...p.host, later: (run, ms) => void timers.push({ run, ms }) } });
    skip();
    await done;
    const layer = () => document.querySelector<HTMLElement>(`.${INTRO_CLASS}`)!;
    expect(layer().style.opacity).toBe("");
    timers.find((t) => t.ms === INTRO_HOLD_MAX_MS)!.run();
    await Promise.resolve();
    await Promise.resolve();
    expect(layer().style.opacity).toBe("0");
  });

  it("takes the cream first screen away once the intro covers the page", async () => {
    const cream = document.createElement("div");
    cream.id = STUDIO_COVER_ID;
    document.body.append(cream);
    const done = startGumlarkIntro(page({}));
    expect(document.getElementById(STUDIO_COVER_ID)).toBeNull();
    expect(document.querySelector(`.${INTRO_CLASS}`)).not.toBeNull();
    skip();
    await done;
  });

  it("takes the cream first screen away at once when there is no intro", async () => {
    const cream = document.createElement("div");
    cream.id = STUDIO_COVER_ID;
    document.body.append(cream);
    await startGumlarkIntro(page({ automated: true }));
    expect(document.getElementById(STUDIO_COVER_ID)).toBeNull();
  });

  it("tells the game when the intro has gone from the screen", async () => {
    const timers: (() => void)[] = [];
    const p = page({});
    const done = startGumlarkIntro({ ...p, host: { ...p.host, later: (run) => void timers.push(run) } });
    let gone = false;
    void afterGumlarkIntro().then(() => (gone = true));
    skip();
    await done;
    await Promise.resolve();
    await Promise.resolve();
    timers.forEach((run) => run());
    expect(gone).toBe(false);
    await Promise.resolve();
    expect(gone).toBe(true);
  });

  it("says the page may play sound after a press, not after a silent intro", async () => {
    const done = startGumlarkIntro(page({}));
    skip();
    await done;
    expect(soundAllowedAfterIntro({} as Navigator)).toBe(false);
    expect(soundAllowedAfterIntro({ userActivation: { hasBeenActive: true } } as unknown as Navigator)).toBe(true);
  });

  it("says the page may play sound after an intro whose sound played", async () => {
    const source = { buffer: null, connect: () => {}, start: () => {}, stop: () => {} };
    const audio = {
      state: "running",
      destination: {} as AudioNode,
      resume: () => Promise.resolve(),
      close: () => Promise.resolve(),
      createBuffer: () => ({ copyToChannel: () => {} }) as unknown as AudioBuffer,
      createBufferSource: () => source as unknown as AudioBufferSourceNode,
    };
    const p = page({});
    const done = startGumlarkIntro({ ...p, host: { ...p.host, audio: () => audio } });
    skip();
    await done;
    expect(soundAllowedAfterIntro({} as Navigator)).toBe(true);
    await startGumlarkIntro(page({ automated: true }));
    expect(soundAllowedAfterIntro({} as Navigator)).toBe(false);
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

describe("bootCoverDone", () => {
  const cover = () => document.getElementById("boot-cover");
  const mount = () => {
    const el = document.createElement("div");
    el.id = "boot-cover";
    document.body.append(el);
    return el;
  };

  it("waits for the loading screen to finish, then takes it away", async () => {
    const el = mount();
    let done = false;
    const ready = bootCoverDone(document).then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(false);
    el.classList.add(BOOT_READY_CLASS);
    await ready;
    expect(cover()).toBeNull();
  });

  it("settles when boot takes the loading screen away for a message", async () => {
    const el = mount();
    const ready = bootCoverDone(document);
    el.remove();
    await expect(ready).resolves.toBeUndefined();
  });

  it("settles at once when there is no loading screen", async () => {
    await expect(bootCoverDone(document)).resolves.toBeUndefined();
  });
});

describe("gumlarkIntroOnPage", () => {
  it("reads the browser and plays nothing under automation", async () => {
    const win = { ...window, navigator: { webdriver: true }, document, location: window.location } as unknown as Window;
    await gumlarkIntroOnPage(win);
    expect(document.querySelector(`.${INTRO_CLASS}`)).toBeNull();
  });
});
