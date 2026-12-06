import { DESKTOP_BUILD } from "../../deployTarget";

/**
 * Whether a desktop shell's window is full screen, for the tick on Options >
 * Full Screen. A desktop shell keeps full screen on its window, the kind F11
 * gives, and lets the page leave the browser's own full screen at once so Esc
 * stays the game's key; so `document.fullscreenElement` never says the window
 * fills the screen there. In the desktop build the game asks its own host
 * instead: a GET of {@link SHELL_FULL_SCREEN_PATH} answered with JSON
 * `{ "fullScreen": true }` or `false`. Any other answer (a 404 from a shell
 * that knows nothing of it, a failed request, other JSON) leaves the answer
 * unknown, and the item reads the browser's full screen as on the web. The
 * web build never asks.
 *
 * Cost: one local request each time a menu holding the item opens, in the
 * desktop build only.
 */

/** Where the game asks, on its own host. */
export const SHELL_FULL_SCREEN_PATH = "/api/full-screen";

/** The part of a response the ask reads. */
type ShellAnswer = Pick<Response, "ok"> & { json(): Promise<unknown> };

let known: boolean | null = null;

/** The shell's last answer: whether its window is full screen, or null when
 *  it has not said (the web build, or a shell that does not answer). */
export function shellFullScreen(): boolean | null {
  return known;
}

/**
 * Asks the shell whether its window is full screen, in the desktop build
 * only, and remembers the answer. Resolves to it (null when unknown); never
 * rejects.
 */
export async function askShellFullScreen(
  fetcher: (path: string, init?: RequestInit) => Promise<ShellAnswer> = fetch,
  desktop = DESKTOP_BUILD,
): Promise<boolean | null> {
  if (!desktop) return (known = null);
  try {
    const answer = await fetcher(SHELL_FULL_SCREEN_PATH, { cache: "no-store" });
    const body = answer.ok ? await answer.json() : null;
    const value = body && typeof body === "object" ? (body as { fullScreen?: unknown }).fullScreen : undefined;
    known = typeof value === "boolean" ? value : null;
  } catch {
    known = null;
  }
  return known;
}

/** Forgets the answer, for tests. */
export function resetShellFullScreen(): void {
  known = null;
}
