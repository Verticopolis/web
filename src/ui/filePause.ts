import type { UI } from "./UI";
import type { HelpPause, ReturnWatchTarget } from "./helpPause";
import { towerPause } from "./uiHelp";
import { announceLive } from "../game/liveRegion";
import { DESKTOP_BUILD } from "../deployTarget";

/**
 * Picking a file never costs the player tower time (owner, 2026-12-22). The
 * tower pauses while the game's Open or Save As window is up, and while the
 * system's own file dialog is open (Open from your computer, and the Save
 * dialog the desktop build shows for a tower file), then the speed comes back
 * once. Built like Help's pause ({@link HelpPause}): each window or dialog
 * holds it, the speed returns when the last lets go, and a speed the player
 * picks meanwhile wins.
 */

export const PAUSED_FOR_FILES = "Paused while you pick a file";

/**
 * How long a system dialog has to take the page's focus before the hold lets
 * go: a picker that never showed (a browser that saves a download straight to
 * its folder) must not leave the tower paused.
 */
export const NO_DIALOG_MS = 1500;

const pauses = new WeakMap<UI, HelpPause>();

/** The file pause for `ui`, made on first use. */
function filePause(ui: UI): HelpPause {
  let pause = pauses.get(ui);
  if (!pause) {
    pause = towerPause(ui, PAUSED_FOR_FILES, announceLive);
    pauses.set(ui, pause);
  }
  return pause;
}

/** Hold `pause` until the shared dialog closes: the game's Open or Save As
 *  window, or the window that replaced it on the way (the export choice). */
export function holdUntilClosed(pause: HelpPause, dialog: Pick<HTMLDialogElement, "addEventListener">): void {
  dialog.addEventListener("close", pause.hold(), { once: true });
}

/** A timer the system-dialog hold can be tested with. */
export interface HoldTimer {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

const realTimer: HoldTimer = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/**
 * Hold `pause` while a system file dialog is open. A dialog takes the page's
 * focus, so the hold ends the first time the page is visible and focused
 * after losing it, when the returned function is called (the picker
 * answered), or after {@link NO_DIALOG_MS} if the page never lost focus.
 * Ends once.
 */
export function holdForSystemDialog(
  pause: HelpPause,
  target: ReturnWatchTarget,
  timer: HoldTimer = realTimer,
): () => void {
  const release = pause.hold();
  const { win, doc } = target;
  const here = () => doc.visibilityState === "visible" && doc.hasFocus();
  let left = !here();
  let done = false;
  const check = () => {
    if (!here()) left = true;
    else if (left) finish();
  };
  const handle = timer.set(() => {
    if (!left) finish();
  }, NO_DIALOG_MS);
  function finish(): void {
    if (done) return;
    done = true;
    win.removeEventListener("blur", check);
    win.removeEventListener("focus", check);
    doc.removeEventListener("visibilitychange", check);
    timer.clear(handle);
    release();
  }
  win.addEventListener("blur", check);
  win.addEventListener("focus", check);
  doc.addEventListener("visibilitychange", check);
  return finish;
}

/** Pause while the game's Open or Save As window (or the export choice it
 *  leads to) is on screen. Call once the window is open. */
export function pauseForFileWindow(ui: UI): void {
  holdUntilClosed(filePause(ui), ui.el.modal as HTMLDialogElement);
}

/** Pause while a system file picker is open; call the answer when it answers. */
export function pauseForPicker(ui: UI): () => void {
  return holdForSystemDialog(filePause(ui), { win: window, doc: document });
}

/** Pause while the system's Save dialog for a tower file is open. Only the
 *  desktop build shows one; a browser saves downloads without asking. */
export function pauseForDownload(ui: UI): void {
  if (DESKTOP_BUILD) pauseForPicker(ui);
}
