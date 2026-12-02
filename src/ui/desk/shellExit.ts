import { DESKTOP_BUILD } from "../../deployTarget";

/**
 * The Start menu's Exit, for a desktop shell with a screen of its own to go
 * back to. In the desktop build the game asks its own host, once as it
 * starts, whether the shell offers one: a GET of {@link SHELL_EXIT_PATH}
 * answered 204 says it does, and any other answer (a 404 from a shell that
 * knows nothing of it, a failed request) says it does not. Picking Exit
 * POSTs to the same path, and the shell closes the game the ordinary way, so
 * the page's own save on hiding runs first. The web build never asks, so the
 * item never shows there.
 *
 * Cost: one local request as the game starts, in the desktop build only.
 */

/** Where the game asks (GET) and leaves (POST), on its own host. */
export const SHELL_EXIT_PATH = "/api/exit";
/** The Start menu item's id. */
export const SHELL_EXIT_ITEM = "desk-shell-exit";

/** The part of `fetch` that the asks use. */
export type ShellFetch = (path: string, init?: RequestInit) => Promise<Pick<Response, "status" | "ok">>;

let offered = false;

/** Whether the shell offers Exit: false until its answer says so. */
export function shellExitOffered(): boolean {
  return offered;
}

/**
 * Asks the shell whether it offers Exit, in the desktop build only, and
 * remembers the answer. Resolves to it; never rejects.
 */
export async function askShellExit(fetcher: ShellFetch = fetch, desktop = DESKTOP_BUILD): Promise<boolean> {
  if (!desktop) return (offered = false);
  try {
    offered = (await fetcher(SHELL_EXIT_PATH, { cache: "no-store" })).status === 204;
  } catch {
    offered = false;
  }
  return offered;
}

/** Asks the shell to close the game, if it offered to. Resolves to whether it took the ask. */
export async function leaveForShell(fetcher: ShellFetch = fetch): Promise<boolean> {
  if (!offered) return false;
  try {
    return (await fetcher(SHELL_EXIT_PATH, { method: "POST" })).ok;
  } catch {
    return false;
  }
}

/** Forgets the answer, for tests. */
export function resetShellExit(): void {
  offered = false;
}
