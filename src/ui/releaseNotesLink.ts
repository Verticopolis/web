import type { UI } from "./UI";
import { fromGameHref, type GameHelpSource } from "./fromGame";
import { HELP_ADDRESS, helpUrl } from "../helpAddress";
import { MANUAL_NOT_SAVED, manualOutOfReach, openPageInTab } from "./uiHelp";
import { releaseNotesPath } from "./templates/helpContent";

/**
 * The version number as a link to the release notes (the What's new page in
 * the manual), on the title screen and in About this game. A press opens the
 * page the way Help does: in the Player's Manual window on the desk, else in a
 * new tab with the tower paused until the player is back. Offline with no
 * saved manual it says where the page is instead.
 */

/** The link's own address, which a middle-click or a copied link follows. */
export function releaseNotesLinkHref(version: string | undefined, source: GameHelpSource): string {
  return fromGameHref(helpUrl(releaseNotesPath(version)), source);
}

/** A press on a version link. A Ctrl or Cmd press opens a background tab and
 *  leaves the tower running, as the Help links do. */
export function openReleaseNotes(ui: UI, version: string | undefined, source: GameHelpSource, e: MouseEvent): void {
  e.preventDefault();
  if (manualOutOfReach()) {
    ui.sayVisibly(MANUAL_NOT_SAVED);
    return;
  }
  openPageInTab(
    ui,
    releaseNotesPath(version),
    source,
    () => ui.sayVisibly(`The release notes could not open. They are at ${HELP_ADDRESS}/changelog.`),
    e,
  );
}

/** This build's version, the section the links open at. */
export function thisVersion(): string | undefined {
  return typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : undefined;
}

/** Wire About this game's version link, once the window is open. */
export function wireAboutVersionLink(ui: UI): void {
  ui.el.modal
    .querySelector<HTMLAnchorElement>('a[data-act="version-notes"]')
    ?.addEventListener("click", (e) => openReleaseNotes(ui, thisVersion(), "about", e));
}
