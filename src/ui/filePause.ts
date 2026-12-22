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
 * How long the desktop build's Save dialog has to take the page's focus before
 * the hold lets go, so a download saved without asking never leaves the tower
 * paused. Long enough for a slow first dialog of the session to show. The file
 * pickers need no such wait: they always answer.
 */
export const NO_DIALOG_MS = 5000;

const pauses = new WeakMap<UI, HelpPause>();

/** The file pause for `ui`, made on first use. */
function filePause(ui: UI): HelpPause {
  let pause = pauses.get(ui);
  if (!pause) {
    pause = towerPause(ui, PAUSED_FOR_FILES, (text) => {
      // Everything outside an open dialog is inert, so the page's live region
      // would not be read; the Pause button's own label says it meanwhile.
      if (!(ui.el.modal as HTMLDialogElement).open) announceLive(text);
    });
    pauses.set(ui, pause);
  }
  return pause;
}

/** Hold `pause` until the shared dialog closes: the game's Open or Save As
 *  window, or the window that replaced it on the way (the export choice). */
export function holdUntilClosed(pause: HelpPause, dialog: Pick<HTMLDialogElement, "addEventListener" | "open">): void {
  const release = pause.hold();
  const onClose = () => {
    // A close fired after the window opened again is the earlier window's, so
    // this hold waits for the next one.
    if (dialog.open) dialog.addEventListener("close", onClose, { once: true });
    else release();
  };
  dialog.addEventListener("close", onClose, { once: true });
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
 * after losing it, or when the returned function is called (the picker
 * answered). Given `noDialogMs`, it also ends after that long if the page
 * never lost focus. Ends once.
 */
export function holdForSystemDialog(
  pause: HelpPause,
  target: ReturnWatchTarget,
  noDialogMs: number | null,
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
  const handle =
    noDialogMs === null
      ? null
      : timer.set(() => {
          if (!left) finish();
        }, noDialogMs);
  function finish(): void {
    if (done) return;
    done = true;
    win.removeEventListener("blur", check);
    win.removeEventListener("focus", check);
    doc.removeEventListener("visibilitychange", check);
    if (handle !== null) timer.clear(handle);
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
  return holdForSystemDialog(filePause(ui), { win: window, doc: document }, null);
}

/** Pause while the system's Save dialog for a tower file is open. Only the
 *  desktop build shows one; a browser saves downloads without asking. */
export function pauseForDownload(ui: UI): void {
  if (DESKTOP_BUILD) holdForSystemDialog(filePause(ui), { win: window, doc: document }, NO_DIALOG_MS);
}
