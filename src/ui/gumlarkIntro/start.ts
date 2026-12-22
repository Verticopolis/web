/**
 * Verticopolis's Gumlark studio intro, "Bubble Lift", as the game opens. It
 * plays over the loading screen while the game loads underneath, so it never
 * holds the game back, and a press, click, tap or key skips it. The first
 * time on a browser it plays in full; after that only its end, the lark
 * landing on the wordmark. Its sound follows the game's mute, and plays only
 * where the browser lets a page play sound before a press. With reduced
 * motion the finished logo shows still for a moment.
 *
 * Browser automation (`navigator.webdriver`: the e2e suites, the screenshot
 * gallery, the visual baselines) never sees it. `?debug=intro` plays it in
 * full on any load without touching the latch, so it can be previewed.
 */
import { DEBUG_FLAG, debugFlagOn } from "../../debugFlags";
import { loadPrefs, reducedMotionActive } from "../../storage/Prefs";
import { shellMuted } from "../../storage/shellMute";
import { BUBBLE_LIFT, bubbleLiftSound } from "./bubbleLift";
import { pageHost, playIntro, type IntroHost } from "./player";

/** The localStorage latch, set once the whole intro has played here. */
export const INTRO_SEEN_KEY = "vc-gumlark-intro";
/** How far past the pop the short intro starts, in seconds. */
export const SHORT_INTRO_AFTER_POP = 0.3;

/** Where the decision to play comes from. */
export interface IntroGate {
  /** True under browser automation (`navigator.webdriver`). */
  readonly automated: boolean;
  /** True when `?debug=intro` asks for a preview. */
  readonly forced: boolean;
  /** The profile's storage; a getter that throws counts as blocked. */
  readonly storage: () => Pick<Storage, "getItem">;
}

/** Which intro this load plays: the whole one, its end, or none. */
export type IntroLength = "full" | "short" | "none";

/** Which intro plays. A forced preview plays the whole one; automation none;
 *  otherwise the whole one until the latch is set, then the short one. With
 *  storage blocked the latch can never be set, so it plays the short one
 *  rather than the whole one every time. */
export function introLength(gate: IntroGate): IntroLength {
  if (gate.forced) return "full";
  if (gate.automated) return "none";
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
  readonly storage: () => Storage;
  /** The game's mute: the shell's in the desktop build, else the player's. */
  readonly muted: boolean;
  readonly reducedMotion: boolean;
  readonly host: IntroHost;
}

/** Plays the intro this load calls for; resolves when it is over (at once
 *  when there is none). A preview never sets the latch. Never throws. */
export async function startGumlarkIntro(page: IntroPage): Promise<void> {
  try {
    const forced = debugFlagOn(page.search, DEBUG_FLAG.intro);
    const length = introLength({ automated: page.automated, forced, storage: page.storage });
    if (length === "none") return;
    await playIntro(
      page.doc,
      {
        clip: BUBBLE_LIFT,
        from: introStart(length),
        sound: page.muted ? null : bubbleLiftSound,
        reducedMotion: page.reducedMotion,
      },
      page.host,
    );
    if (length === "full" && !forced) latchIntro(page.storage);
  } catch {
    /* an intro must never break boot */
  }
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
    storage: () => win.localStorage,
    muted,
    reducedMotion,
    host: pageHost(win),
  });
}
