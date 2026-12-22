/**
 * Verticopolis's Gumlark studio intro, "Bubble Lift", as the game opens. It
 * plays over the loading screen while the game loads underneath, so it never
 * holds the game back, and a press, click, tap or key skips to its finished
 * logo. The logo stays until the game's first screen is up and then gives way
 * to it, so the intro is the only loading screen a player sees after it. The first
 * time on a browser it plays in full; after that only its end, the lark
 * landing on the wordmark. Its sound follows the game's mute, and plays only
 * where the browser lets a page play sound before a press. With reduced
 * motion the finished logo shows still for a moment.
 *
 * Browser automation (`navigator.webdriver`: the e2e suites, the screenshot
 * gallery, the visual baselines) never sees it, and neither does the desktop
 * build, whose app has already opened on a studio intro of its own.
 * `?debug=intro` plays it in full on any load without touching the latch, so
 * it can be previewed.
 */
import { BOOT_READY_CLASS } from "../../bootCover";
import { DEBUG_FLAG, debugFlagOn } from "../../debugFlags";
import { DESKTOP_BUILD } from "../../deployTarget";
import { loadPrefs, reducedMotionActive } from "../../storage/Prefs";
import { shellMuted } from "../../storage/shellMute";
import { BUBBLE_LIFT, bubbleLiftSound } from "./bubbleLift";
import { pageHost, playIntro, type IntroHost } from "./player";

/** The localStorage latch, set once the whole intro has played here. */
export const INTRO_SEEN_KEY = "vc-gumlark-intro";
/** The longest the finished logo waits for the game's first screen; past
 *  it, a load that runs very long shows the loading screen and its progress. */
export const INTRO_HOLD_MAX_MS = 15000;
/** How far past the pop the short intro starts, in seconds. */
export const SHORT_INTRO_AFTER_POP = 0.3;

/** Where the decision to play comes from. */
export interface IntroGate {
  /** True under browser automation (`navigator.webdriver`). */
  readonly automated: boolean;
  /** True when `?debug=intro` asks for a preview. */
  readonly forced: boolean;
  /** True in the desktop build, whose app opens on its own studio intro. */
  readonly desktop: boolean;
  /** The profile's storage; a getter that throws counts as blocked. */
  readonly storage: () => Pick<Storage, "getItem">;
}

/** Which intro this load plays: the whole one, its end, or none. */
export type IntroLength = "full" | "short" | "none";

/** Which intro plays. A forced preview plays the whole one; automation and
 *  the desktop build (owner, 2026-12-22) none;
 *  otherwise the whole one until the latch is set, then the short one. With
 *  storage blocked the latch can never be set, so it plays the short one
 *  rather than the whole one every time. */
export function introLength(gate: IntroGate): IntroLength {
  if (gate.forced) return "full";
  if (gate.automated || gate.desktop) return "none";
  try {
    return gate.storage().getItem(INTRO_SEEN_KEY) === "1" ? "short" : "full";
  } catch {
    return "short";
  }
}

/** Where in the clip a load of `length` starts, in seconds. */
export function introStart(length: Exclude<IntroLength, "none">): number {
  return length === "full" ? 0 : BUBBLE_LIFT.pop + SHORT_INTRO_AFTER_POP;
}

/** Sets the latch. Never throws. */
export function latchIntro(storage: () => Pick<Storage, "setItem">): void {
  try {
    storage().setItem(INTRO_SEEN_KEY, "1");
  } catch {
    /* blocked storage: the short intro plays from now on anyway */
  }
}

/** What the page tells the intro. */
export interface IntroPage {
  readonly doc: Document;
  readonly search: string;
  readonly automated: boolean;
  /** True in the desktop build (DESKTOP_BUILD). */
  readonly desktop: boolean;
  readonly storage: () => Storage;
  /** The game's mute: the shell's in the desktop build, else the player's. */
  readonly muted: boolean;
  readonly reducedMotion: boolean;
  readonly host: IntroHost;
  /** Settles when the game's first screen is up (bootCoverDone); the logo
   *  waits for it at most INTRO_HOLD_MAX_MS. */
  readonly ready: () => Promise<unknown>;
}

let introGone: Promise<void> = Promise.resolve();
/** Whether this load's intro got to play its sound. */
let introHeard = false;

/** Settles once this load's intro has gone from the screen (at once when it
 *  plays none), so what the game opens with on top of its first screen, such
 *  as the welcome window, is never drawn over the intro. */
export function afterGumlarkIntro(): Promise<void> {
  return introGone;
}

/** Whether the page may play sound once the intro has gone without a new
 *  press: its sound played, or the player has pressed on the page before. */
export function soundAllowedAfterIntro(nav: Navigator): boolean {
  return introHeard || (nav as { userActivation?: { hasBeenActive?: boolean } }).userActivation?.hasBeenActive === true;
}

/** Plays the intro this load calls for; resolves when it is over (at once
 *  when there is none). A preview never sets the latch. Never throws. */
export async function startGumlarkIntro(page: IntroPage): Promise<void> {
  let gone = () => {};
  introGone = Promise.resolve();
  introHeard = false;
  try {
    const forced = debugFlagOn(page.search, DEBUG_FLAG.intro);
    const length = introLength({ automated: page.automated, desktop: page.desktop, forced, storage: page.storage });
    if (length === "none") return dropStudioCover(page.doc);
    introGone = new Promise<void>((r) => (gone = r));
    const played = playIntro(
      page.doc,
      {
        clip: BUBBLE_LIFT,
        from: introStart(length),
        sound: page.muted ? null : bubbleLiftSound,
        reducedMotion: page.reducedMotion,
        ready: Promise.race([page.ready(), new Promise<void>((r) => page.host.later(r, INTRO_HOLD_MAX_MS))]),
        gone,
        heard: () => (introHeard = true),
      },
      page.host,
    );
    dropStudioCover(page.doc); // the intro covers the page now
    await played;
    if (length === "full" && !forced) latchIntro(page.storage);
  } catch {
    dropStudioCover(page.doc);
    gone(); // an intro must never break boot, or hold back what follows it
  }
}

/** The loading screen's id in index.html. */
const BOOT_COVER_ID = "boot-cover";
/** The plain cream screen over the loading screen in index.html, so the page
 *  opens on the intro's cream rather than the night sky before the script
 *  runs. The intro takes it away once it covers the page, or at once when
 *  there is no intro; the loading screen is left under it for a load that
 *  outlasts the intro's hold. */
export const STUDIO_COVER_ID = "boot-studio";

/** Takes the cream first screen away. Never throws. */
export function dropStudioCover(doc: Document): void {
  doc.getElementById(STUDIO_COVER_ID)?.remove();
}

/**
 * Settles once the loading screen has finished (the game's first screen is
 * up) or gone (boot stopped with a message), then takes the loading screen
 * away at once, so the intro gives way straight to the game. Watches only the
 * cover's class and its parent's children, and stops watching when done.
 */
export function bootCoverDone(doc: Document): Promise<void> {
  return new Promise<void>((resolve) => {
    const cover = doc.getElementById(BOOT_COVER_ID);
    const parent = cover?.parentNode;
    const done = () => !cover?.isConnected || cover.classList.contains(BOOT_READY_CLASS);
    const finish = () => {
      cover?.remove();
      resolve();
    };
    if (!cover || !parent || done()) return finish();
    const watch = new MutationObserver(() => {
      if (!done()) return;
      watch.disconnect();
      finish();
    });
    watch.observe(cover, { attributes: true, attributeFilter: ["class"] });
    watch.observe(parent, { childList: true });
  });
}

/** The intro for this page, read from the browser. */
export function gumlarkIntroOnPage(win: Window): Promise<void> {
  let muted = false;
  let reducedMotion = false;
  try {
    const prefs = loadPrefs();
    muted = shellMuted(win.location.search) ?? prefs.muted === true;
    reducedMotion = reducedMotionActive(prefs, win.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
  } catch {
    /* defaults: sound on, motion on */
  }
  return startGumlarkIntro({
    doc: win.document,
    search: win.location.search,
    automated: win.navigator.webdriver === true,
    desktop: DESKTOP_BUILD,
    storage: () => win.localStorage,
    muted,
    reducedMotion,
    host: pageHost(win),
    ready: () => bootCoverDone(win.document),
  });
}
