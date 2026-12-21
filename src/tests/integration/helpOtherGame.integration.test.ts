// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mountAppDom, makeUI } from "../uiFixture";
import { patchTopBar } from "../../ui/topBar";
import type { TopBarSpeed } from "@verticopolis/components/windows/bars/topBar";
import { trackAppAction } from "../../analytics";
import { OTHER_GAME_NAME, OTHER_GAME_TRAILER_URL, OTHER_GAME_URL } from "../../ui/otherGameLink";

/**
 * The window about our other game (src/ui/uiHelp.ts `showOtherGame`) on the
 * real UI, with the game's callbacks as spies: it opens from the Help menu's
 * item and from the title screen's news line, pauses the tower like the other
 * Help windows, and See it on itch.io opens the store page in a new tab and
 * holds the pause until the player is back. Opening counts
 * `other_game_open` and the store button `other_game_click`, each with where
 * the window came from.
 */

vi.mock("../../analytics", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  trackAppAction: vi.fn(),
}));

const dialog = (): HTMLDialogElement => document.getElementById("modal") as HTMLDialogElement;
const inDialog = <T extends Element>(sel: string): T => {
  const el = dialog().querySelector<T>(sel);
  expect(el, `expected ${sel} in the dialog`).not.toBeNull();
  return el!;
};
const live = (): string => document.getElementById("a11y-live")!.textContent ?? "";
const onLine = Object.getOwnPropertyDescriptor(Navigator.prototype, "onLine");

function speedAt(start: number) {
  let speed = start;
  const onSpeed = vi.fn((s: number) => {
    speed = s;
    patchTopBar({ speed: s as TopBarSpeed });
  });
  return { onSpeed, getSpeed: () => speed, now: () => speed };
}

function openWindow(source: "menu" | "title", start = 2) {
  const speed = speedAt(start);
  const { ui } = makeUI({ getSpeed: speed.getSpeed, onSpeed: speed.onSpeed });
  ui.showOtherGame(source);
  return { ui, speed };
}

/** Press the store button without letting happy-dom navigate. */
function pressStore(act = "store"): HTMLAnchorElement {
  const a = inDialog<HTMLAnchorElement>(`a[data-act="${act}"]`);
  a.addEventListener("click", (e) => e.preventDefault());
  a.click();
  return a;
}

describe("the window about our other game", () => {
  beforeEach(() => {
    mountAppDom();
    vi.mocked(trackAppAction).mockClear();
  });
  afterEach(() => {
    Reflect.deleteProperty(navigator, "onLine");
    if (onLine) Object.defineProperty(Navigator.prototype, "onLine", onLine);
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  it("shows the cover, what the game is and the store button, pauses the tower, and counts the open", () => {
    const { speed } = openWindow("menu", 2);
    expect(dialog().open).toBe(true);
    expect(inDialog("h2").textContent).toContain(OTHER_GAME_NAME);
    const cover = inDialog<HTMLImageElement>("img");
    expect(cover.alt).toContain(OTHER_GAME_NAME);
    // A 2x screen gets the double-size cover, so the picture stays sharp there.
    expect(cover.getAttribute("srcset")).toMatch(/ 1x, \S+ 2x$/);
    expect(dialog().textContent).toContain("stays free, with nothing locked");
    const store = inDialog<HTMLAnchorElement>('a[data-act="store"]');
    expect([store.href, store.target, store.rel]).toEqual([OTHER_GAME_URL, "_blank", "noopener noreferrer"]);
    expect(speed.now()).toBe(0);
    expect(trackAppAction).toHaveBeenCalledWith("other_game_open", "menu");
    expect(trackAppAction).not.toHaveBeenCalledWith("other_game_click", "menu");
  });

  it("opens from the Help menu's item", () => {
    const speed = speedAt(2);
    makeUI({ getSpeed: speed.getSpeed, onSpeed: speed.onSpeed });
    (document.getElementById("mb-other-game") as HTMLElement).click();
    expect(dialog().open).toBe(true);
    expect(trackAppAction).toHaveBeenCalledWith("other_game_open", "menu");
  });

  it("restores the prior speed once on Close", async () => {
    const { speed } = openWindow("title", 2);
    inDialog<HTMLButtonElement>('[data-act="close"]').click();
    expect(dialog().open).toBe(false);
    expect(speed.now()).toBe(2);
    await vi.waitFor(() => expect(live()).toBe("Back at medium speed"));
  });

  it("opens the store page in a new tab, counts the tap with where the window came from, and holds the pause", () => {
    const { speed } = openWindow("title", 3);
    pressStore();
    expect(trackAppAction).toHaveBeenCalledWith("other_game_open", "title");
    expect(trackAppAction).toHaveBeenCalledWith("other_game_click", "title");
    expect(dialog().open).toBe(false);
    expect(speed.now()).toBe(0);
  });

  it("offline, stays open, says the store page needs the internet, and counts no tap", () => {
    Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false });
    const { speed } = openWindow("menu", 2);
    pressStore();
    expect(dialog().open).toBe(true);
    expect(inDialog(".help-links-status").textContent).toContain("needs an internet connection");
    expect(trackAppAction).not.toHaveBeenCalledWith("other_game_click", "menu");
    expect(speed.now()).toBe(0);
  });

  it("opens the trailer in a new tab, counts the tap with where the window came from, and holds the pause", () => {
    const { speed } = openWindow("menu", 2);
    const trailer = pressStore("trailer");
    expect([trailer.href, trailer.target, trailer.rel]).toEqual([
      OTHER_GAME_TRAILER_URL,
      "_blank",
      "noopener noreferrer",
    ]);
    expect(trackAppAction).toHaveBeenCalledWith("other_game_trailer", "menu");
    expect(trackAppAction).not.toHaveBeenCalledWith("other_game_click", "menu");
    expect(dialog().open).toBe(false);
    expect(speed.now()).toBe(0);
  });

  it("offline, keeps the trailer closed, says it needs the internet, and counts no tap", () => {
    Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false });
    openWindow("title", 2);
    pressStore("trailer");
    expect(dialog().open).toBe(true);
    expect(inDialog(".help-links-status").textContent).toContain("The trailer needs an internet connection");
    expect(trackAppAction).not.toHaveBeenCalledWith("other_game_trailer", "title");
  });
});
