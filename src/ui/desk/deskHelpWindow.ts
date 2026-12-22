import { ManualWindow, MANUAL_TITLE } from "@verticopolis/components/windows/desk/deskManual";
import { HELP_LIMITS } from "@verticopolis/components/windows/desk/deskGeometry";
import type { DeskSlot } from "@verticopolis/components/windows/desk/deskManager";
import { trackAppAction } from "../../analyticsActions";
import { trackDeskClose } from "./deskAnalytics";
import { helpUrl } from "../../helpAddress";
import { SPONSOR_URL, sponsorOffered } from "../splashTemplate";

/**
 * The Player's Manual in its own window on the full desk (owner, 2026-11-20):
 * the components' manual window (`ManualWindow`), told where the game keeps
 * the manual and what its Help menu offers. The window keeps its own pages,
 * Back and Forward, title and menus; the game's Help opens pages in it
 * (src/ui/uiHelp.ts) and holds the tower's pause until it closes.
 *
 * Cost: nothing runs per frame; one message per manual page shown.
 */

/** Where Help > Report a Problem… goes: the game's new-issue chooser. */
export const REPORT_URL = "https://github.com/gumlark/verticopolis-web/issues/new/choose";

/** The desk's Player's Manual window while the desk is up, which the game's
 *  Help opens instead of a tab (src/ui/uiHelp.ts). */
let deskManualWindow: ManualWindow | null = null;

/** Set or clear the desk's manual window (the desk going up or down). */
export function setDeskManual(win: ManualWindow | null): void {
  deskManualWindow = win;
}

/** The desk's manual window, or null when the desk is down. */
export function deskManual(): ManualWindow | null {
  return deskManualWindow;
}

/** The manual window for the game: its pages under the game's /help, Help >
 *  What's New on the changelog, Report a Problem… and, where the game offers
 *  one, the sponsor link. */
export function buildDeskManual(doc: Document, bringUp: () => void): ManualWindow {
  return new ManualWindow(doc, {
    manualHref: (path) => helpUrl(`/help${path}`),
    hooks: {
      closed: () => trackDeskClose("help"),
      shown: bringUp,
      menuPicked: (item) => trackAppAction("desk_help_menu", item),
    },
    whatsNew: "/changelog/",
    report: REPORT_URL,
    sponsor: sponsorOffered() ? { label: "Sponsor Verticopolis", href: SPONSOR_URL } : null,
  });
}

/** Put the Player's Manual window on the full desk, closed until Help opens a
 *  page in it, and give back its slot for the desk's window manager.
 *  `bringUp` brings the window to the front when Help shows a page in it. */
export function addDeskManual(doc: Document, desk: HTMLElement, bringUp: () => void): DeskSlot {
  const manual = buildDeskManual(doc, bringUp);
  desk.appendChild(manual.frame.root);
  setDeskManual(manual);
  return {
    id: "help",
    el: manual.frame.root,
    label: () => MANUAL_TITLE,
    layer: "tool",
    limits: HELP_LIMITS,
    canMax: true,
    isOpen: () => manual.isOpen(),
    close: () => manual.close(),
  };
}

/** Take the manual window off the desk going down. */
export function removeDeskManual(): void {
  deskManualWindow?.dispose();
  setDeskManual(null);
}
