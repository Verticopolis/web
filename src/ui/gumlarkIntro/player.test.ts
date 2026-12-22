import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakePath, fakeCanvas } from "../../tests/fakeCanvas";
import { forgetOutlines, type IntroClip } from "./art";
import {
  INTRO_CLASS,
  INTRO_FADE_MS,
  INTRO_STILL_MS,
  pageHost,
  playIntro,
  type IntroAudio,
  type IntroHost,
} from "./player";

beforeEach(() => {
  forgetOutlines();
  vi.stubGlobal("Path2D", FakePath);
  document.body.innerHTML = "";
});
afterEach(() => vi.unstubAllGlobals());

/** A host whose clock, frames and timers the test runs by hand. */
function testHost(opts: { canvas?: boolean; audio?: IntroAudio | null } = {}) {
  let clock = 0;
  let next: ((now: number) => void) | null = null;
  const timers: { run: () => void; ms: number }[] = [];
  const canvas = fakeCanvas();
  const host: IntroHost = {
    now: () => clock,
    frame: vi.fn((step) => {
      next = step;
      return 1;
    }),
    cancelFrame: vi.fn(() => {
      next = null;
    }),
    later: (run, ms) => void timers.push({ run, ms }),
    context: () => (opts.canvas === false ? null : canvas),
    audio: () => opts.audio ?? null,
  };
  return {
    host,
    canvas,
    timers,
    /** Moves the clock to `ms` and runs the waiting frame. */
    tick(ms: number) {
      clock = ms;
      const step = next;
      next = null;
      step?.(ms);
    },
    get waiting() {
      return next !== null;
    },
  };
}

const clip = (draw = vi.fn()): IntroClip => ({ id: "test", duration: 2, pop: 1, draw });
/** The last of `list`. */
const last = <T>(list: readonly T[]): T | undefined => list[list.length - 1];
const layer = () => document.querySelector<HTMLElement>(`.${INTRO_CLASS}`);

function fakeAudio(state: string, resume: () => Promise<void> = () => Promise.resolve()) {
  const source = { buffer: null, connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
  const buffer = { copyToChannel: vi.fn() };
  const audio = {
    state,
    destination: {} as AudioNode,
    resume: vi.fn(resume),
    close: vi.fn(() => Promise.resolve()),
    createBuffer: vi.fn(() => buffer as unknown as AudioBuffer),
    createBufferSource: vi.fn(() => source as unknown as AudioBufferSourceNode),
  };
  return { audio, source, buffer };
}

describe("playIntro", () => {
  it("covers the page, draws the clip frame by frame and ends at its end", async () => {
    const draw = vi.fn();
    const h = testHost();
    let done = false;
    const played = playIntro(document, { clip: clip(draw), from: 0, sound: null, reducedMotion: false }, h.host).then(
      () => (done = true),
    );
    expect(layer()).not.toBeNull();
    expect(last(draw.mock.calls)![1]).toBe(0);
    h.tick(1000);
    expect(last(draw.mock.calls)![1]).toBe(1);
    expect(h.waiting).toBe(true);
    await Promise.resolve();
    expect(done).toBe(false);
    h.tick(2500);
    expect(last(draw.mock.calls)![1]).toBe(2);
    expect(h.waiting).toBe(false);
    await played;
    expect(layer()!.style.opacity).toBe("0");
    expect(last(h.timers)!.ms).toBe(INTRO_FADE_MS);
    last(h.timers)!.run();
    expect(layer()).toBeNull();
  });

  it("starts partway in when asked", () => {
    const draw = vi.fn();
    const h = testHost();
    void playIntro(document, { clip: clip(draw), from: 1.5, sound: null, reducedMotion: false }, h.host);
    h.tick(200);
    expect(last(draw.mock.calls)![1]).toBeCloseTo(1.7);
  });

  it("ends at once on a press and stops drawing", async () => {
    const draw = vi.fn();
    const h = testHost();
    const played = playIntro(document, { clip: clip(draw), from: 0, sound: null, reducedMotion: false }, h.host);
    layer()!.dispatchEvent(new Event("pointerdown"));
    await played;
    expect(h.host.cancelFrame).toHaveBeenCalled();
    expect(h.waiting).toBe(false);
    expect(layer()!.style.opacity).toBe("0");
  });

  it("ends on a key, which goes no further than the intro", async () => {
    const h = testHost();
    const underneath = vi.fn();
    window.addEventListener("keydown", underneath);
    const played = playIntro(document, { clip: clip(), from: 0, sound: null, reducedMotion: false }, h.host);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    await played;
    expect(underneath).not.toHaveBeenCalled();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(underneath).toHaveBeenCalledTimes(1);
    window.removeEventListener("keydown", underneath);
  });

  it("shows the finished logo still with reduced motion, then goes", async () => {
    const draw = vi.fn();
    const h = testHost();
    const played = playIntro(document, { clip: clip(draw), from: 0, sound: null, reducedMotion: true }, h.host);
    expect(draw).toHaveBeenCalledTimes(1);
    expect(draw.mock.calls[0]![1]).toBe(2);
    expect(h.host.frame).not.toHaveBeenCalled();
    expect(h.timers[0]!.ms).toBe(INTRO_STILL_MS);
    h.timers[0]!.run();
    await played;
    expect(layer()!.style.opacity).toBe("0");
  });

  it("keeps the finished logo up until the screen under it is ready", async () => {
    const draw = vi.fn();
    const h = testHost();
    let ready = () => {};
    const played = playIntro(
      document,
      {
        clip: clip(draw),
        from: 0,
        sound: null,
        reducedMotion: false,
        ready: new Promise<void>((r) => (ready = r)),
      },
      h.host,
    );
    h.tick(2500);
    await played;
    expect(last(draw.mock.calls)![1]).toBe(2);
    expect(layer()!.style.opacity).toBe("");
    ready();
    await Promise.resolve();
    expect(layer()!.style.opacity).toBe("0");
  });

  it("skips to the finished logo, which waits for the screen under it too", async () => {
    const draw = vi.fn();
    const h = testHost();
    const played = playIntro(
      document,
      { clip: clip(draw), from: 0, sound: null, reducedMotion: false, ready: new Promise(() => {}) },
      h.host,
    );
    h.tick(500);
    layer()!.dispatchEvent(new Event("pointerdown"));
    await played;
    expect(last(draw.mock.calls)![1]).toBe(2);
    layer()!.dispatchEvent(new Event("pointerdown"));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    await Promise.resolve();
    expect(layer()!.style.opacity).toBe("");
  });

  it("says when the layer has gone", async () => {
    const h = testHost();
    const gone = vi.fn();
    const played = playIntro(document, { clip: clip(), from: 0, sound: null, reducedMotion: false, gone }, h.host);
    layer()!.dispatchEvent(new Event("pointerdown"));
    await played;
    expect(gone).not.toHaveBeenCalled();
    last(h.timers)!.run();
    expect(gone).toHaveBeenCalledTimes(1);
  });

  it("shows nothing where there is no 2D canvas", async () => {
    const h = testHost({ canvas: false });
    const gone = vi.fn();
    await playIntro(document, { clip: clip(), from: 0, sound: null, reducedMotion: false, gone }, h.host);
    expect(layer()).toBeNull();
    expect(gone).toHaveBeenCalledTimes(1);
  });
});

describe("the intro's sound", () => {
  it("plays from where the picture starts when the page may play sound, and stops on a skip", async () => {
    const { audio, source, buffer } = fakeAudio("running");
    const sound = vi.fn(() => new Float32Array(10));
    const heard = vi.fn();
    const h = testHost({ audio });
    const played = playIntro(document, { clip: clip(), from: 1.5, sound, reducedMotion: false, heard }, h.host);
    expect(sound).toHaveBeenCalledTimes(1);
    expect(buffer.copyToChannel).toHaveBeenCalled();
    expect(source.start).toHaveBeenCalledWith(0, 1.5);
    expect(heard).toHaveBeenCalledOnce();
    expect(source.start.mock.invocationCallOrder[0]).toBeLessThan(heard.mock.invocationCallOrder[0]);
    layer()!.dispatchEvent(new Event("pointerdown"));
    await played;
    expect(source.stop).toHaveBeenCalled();
    expect(audio.close).toHaveBeenCalled();
  });

  it("lets the sound ring out when the picture ends on its own", async () => {
    const { audio, source } = fakeAudio("running");
    const h = testHost({ audio });
    const played = playIntro(
      document,
      { clip: clip(), from: 0, sound: () => new Float32Array(10), reducedMotion: false },
      h.host,
    );
    h.tick(2500);
    await played;
    expect(source.stop).not.toHaveBeenCalled();
    expect(audio.close).not.toHaveBeenCalled();
    (source as unknown as { onended: () => void }).onended();
    expect(audio.close).toHaveBeenCalled();
  });

  it("starts in step with the picture once the page lets sound play", async () => {
    let allow = () => {};
    const fake = fakeAudio("suspended", () => new Promise<void>((r) => (allow = r)));
    const h = testHost({ audio: fake.audio });
    void playIntro(
      document,
      { clip: clip(), from: 0, sound: () => new Float32Array(10), reducedMotion: false },
      h.host,
    );
    expect(fake.source.start).not.toHaveBeenCalled();
    h.tick(400);
    (fake.audio as { state: string }).state = "running";
    allow();
    await Promise.resolve();
    expect(fake.source.start).toHaveBeenCalledWith(0, 0.4);
  });

  it("stays silent when the page never lets sound play", async () => {
    const fake = fakeAudio("suspended", () => Promise.reject(new Error("blocked")));
    const sound = vi.fn(() => new Float32Array(10));
    const heard = vi.fn();
    const h = testHost({ audio: fake.audio });
    const played = playIntro(document, { clip: clip(), from: 0, sound, reducedMotion: false, heard }, h.host);
    await Promise.resolve();
    layer()!.dispatchEvent(new Event("pointerdown"));
    await played;
    expect(sound).not.toHaveBeenCalled();
    expect(heard).not.toHaveBeenCalled();
    expect(fake.audio.close).toHaveBeenCalled();
  });

  it("makes no sound when muted", () => {
    const fake = fakeAudio("running");
    const h = testHost({ audio: fake.audio });
    void playIntro(document, { clip: clip(), from: 0, sound: null, reducedMotion: false }, h.host);
    expect(fake.audio.createBufferSource).not.toHaveBeenCalled();
  });
});

describe("pageHost", () => {
  it("uses the window's clock, frames, timers, canvas and audio", () => {
    const Ctx = vi.fn(function (this: object) {
      return this;
    });
    const win = {
      performance: { now: () => 42 },
      requestAnimationFrame: vi.fn(() => 7),
      cancelAnimationFrame: vi.fn(),
      setTimeout: vi.fn(),
      AudioContext: Ctx,
    } as unknown as Window;
    const host = pageHost(win);
    expect(host.now()).toBe(42);
    expect(host.frame(() => {})).toBe(7);
    host.cancelFrame(7);
    expect(win.cancelAnimationFrame).toHaveBeenCalledWith(7);
    const run = () => {};
    host.later(run, 5);
    expect(win.setTimeout).toHaveBeenCalledWith(run, 5);
    expect(host.audio()).toBeInstanceOf(Ctx);
    expect(pageHost({} as Window).audio()).toBeNull();
    const canvas = { getContext: vi.fn(() => null) } as unknown as HTMLCanvasElement;
    expect(host.context(canvas)).toBeNull();
    expect(canvas.getContext).toHaveBeenCalledWith("2d");
  });
});
