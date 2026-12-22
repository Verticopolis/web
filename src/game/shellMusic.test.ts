import { afterEach, describe, expect, it, vi } from "vitest";
import { CRASH_SCREEN_ID } from "../ui/crashScreen";
import { ENGINE_FAILURE_ID } from "./interactionState";
import { shellBeat, startOpeningSound, startShellSound, startSoundAfterIntro } from "./shellMusic";

const intro = vi.hoisted(() => ({ gone: Promise.resolve() as Promise<void> }));
vi.mock("../ui/gumlarkIntro/start", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../ui/gumlarkIntro/start")>()),
  afterGumlarkIntro: () => intro.gone,
}));

const at = (search: string, hash = "") => ({
  loc: { search, pathname: "/index.html", hash },
  history: { replaceState: vi.fn() },
});

const audio = () => ({ setStyle: vi.fn(), continueMusic: vi.fn(), start: vi.fn() });

describe("shellBeat", () => {
  it("reads the seconds into the theme and when they were read", () => {
    expect(shellBeat("?music=12.345&musicAt=1700000000000")).toEqual({ seconds: 12.345, asOf: 1_700_000_000_000 });
  });

  it("is null unless both are finite numbers that are not negative", () => {
    expect(shellBeat("")).toBeNull();
    expect(shellBeat("?music=12")).toBeNull();
    expect(shellBeat("?musicAt=1700000000000")).toBeNull();
    expect(shellBeat("?music=&musicAt=1700000000000")).toBeNull();
    expect(shellBeat("?music=abc&musicAt=1700000000000")).toBeNull();
    expect(shellBeat("?music=Infinity&musicAt=1700000000000")).toBeNull();
    expect(shellBeat("?music=-2&musicAt=1700000000000")).toBeNull();
  });
});

describe("startShellSound", () => {
  it("starts the theme from the shell's beat and drops the beat from the address", () => {
    const a = audio();
    const address = at("?debug=fps&music=3.5&musicAt=1000", "#top");
    startShellSound(a, address);
    expect(a.continueMusic).toHaveBeenCalledWith(3.5, 1000);
    expect(a.start).toHaveBeenCalledOnce();
    expect(a.continueMusic.mock.invocationCallOrder[0]).toBeLessThan(a.start.mock.invocationCallOrder[0]);
    expect(address.history.replaceState).toHaveBeenCalledWith(null, "", "/index.html?debug=fps#top");
  });

  it("plays the lobby arrangement, chosen before the theme picks up the beat", () => {
    const a = audio();
    startShellSound(a, at("?music=3.5&musicAt=1000"));
    expect(a.setStyle).toHaveBeenCalledWith("lobby");
    expect(a.setStyle.mock.invocationCallOrder[0]).toBeLessThan(a.continueMusic.mock.invocationCallOrder[0]);
    expect(a.setStyle.mock.invocationCallOrder[0]).toBeLessThan(a.start.mock.invocationCallOrder[0]);
  });

  it("starts from the top without a beat, and leaves the address alone", () => {
    const a = audio();
    const address = at("?debug=fps");
    startShellSound(a, address);
    expect(a.continueMusic).not.toHaveBeenCalled();
    expect(a.start).toHaveBeenCalledOnce();
    expect(address.history.replaceState).not.toHaveBeenCalled();
  });

  it("still tidies a beat it cannot read", () => {
    const a = audio();
    const address = at("?music=soon");
    startShellSound(a, address);
    expect(a.continueMusic).not.toHaveBeenCalled();
    expect(address.history.replaceState).toHaveBeenCalledWith(null, "", "/index.html");
  });

  it("starts the sound even where the address cannot be rewritten", () => {
    const a = audio();
    const address = at("?music=1&musicAt=2");
    address.history.replaceState.mockImplementation(() => {
      throw new Error("denied");
    });
    expect(() => startShellSound(a, address)).not.toThrow();
    expect(a.start).toHaveBeenCalledOnce();
  });
});

describe("startSoundAfterIntro", () => {
  const opening = (started = false) => ({ started, start: vi.fn() });
  const page = (o: Partial<{ allowed: boolean; stopped: boolean }> = {}) => {
    let gone = () => {};
    const introGone = new Promise<void>((r) => (gone = r));
    return {
      gone,
      page: { introGone: () => introGone, soundAllowed: () => o.allowed ?? true, stopped: () => o.stopped ?? false },
    };
  };

  it("starts the sound once the intro has gone, where the page may play sound", async () => {
    const a = opening();
    const p = page();
    const done = startSoundAfterIntro(a, p.page);
    await Promise.resolve();
    expect(a.start).not.toHaveBeenCalled();
    p.gone();
    await done;
    expect(a.start).toHaveBeenCalledOnce();
  });

  it("leaves it to the player's first press where the page may not play sound yet", async () => {
    const a = opening();
    const p = page({ allowed: false });
    p.gone();
    await startSoundAfterIntro(a, p.page);
    expect(a.start).not.toHaveBeenCalled();
  });

  it("does nothing once a press has started it, or when the game has stopped", async () => {
    const pressed = opening(true);
    const p = page();
    p.gone();
    await startSoundAfterIntro(pressed, p.page);
    expect(pressed.start).not.toHaveBeenCalled();
    const a = opening();
    const q = page({ stopped: true });
    q.gone();
    await startSoundAfterIntro(a, q.page);
    expect(a.start).not.toHaveBeenCalled();
  });
});

describe("startOpeningSound", () => {
  const opening = () => ({ started: false, start: vi.fn(), setStyle: vi.fn(), continueMusic: vi.fn() });
  const pending = () => {
    let gone = () => {};
    intro.gone = new Promise<void>((r) => (gone = r));
    return gone;
  };
  const pressed = (active: boolean) =>
    Object.defineProperty(window.navigator, "userActivation", {
      value: { hasBeenActive: active },
      configurable: true,
    });
  const settle = () => new Promise((r) => setTimeout(r, 0));

  afterEach(() => {
    delete (window.navigator as { userActivation?: unknown }).userActivation;
    document.getElementById(CRASH_SCREEN_ID)?.remove();
    document.getElementById(ENGINE_FAILURE_ID)?.remove();
    intro.gone = Promise.resolve();
  });

  it("starts the web build's sound as this load's intro goes, once the page has been pressed", async () => {
    pressed(true);
    const gone = pending();
    const a = opening();
    startOpeningSound(a);
    await settle();
    expect(a.start).not.toHaveBeenCalled();
    gone();
    await settle();
    expect(a.start).toHaveBeenCalledOnce();
    expect(a.setStyle).not.toHaveBeenCalled();
  });

  it("waits for a press where the page has had none", async () => {
    pressed(false);
    const a = opening();
    startOpeningSound(a);
    await settle();
    expect(a.start).not.toHaveBeenCalled();
  });

  it("stays quiet behind the crash card or an engine that stopped", async () => {
    pressed(true);
    for (const id of [CRASH_SCREEN_ID, ENGINE_FAILURE_ID]) {
      const card = document.createElement("div");
      card.id = id;
      document.body.append(card);
      const a = opening();
      startOpeningSound(a);
      await settle();
      expect(a.start).not.toHaveBeenCalled();
      card.remove();
    }
  });
});
