import type {
  ControlIcon,
  ControlItem,
  ControlPanelOptions,
} from "@verticopolis/components/windows/desk/deskControlPanel";
import type { StartItem } from "@verticopolis/components/windows/desk/deskTaskbar";
import { trackAppAction } from "../../analyticsActions";
import { trackDeskClose } from "./deskAnalytics";
import { leaveForShell, SHELL_EXIT_ITEM, shellExitOffered } from "./shellExit";

/**
 * What the game puts on the 1994 desk the components package draws: the
 * Start menu's items, the Control Panel's icons and the game menu item
 * each runs, and the tower window's name.
 *
 * Cost: nothing runs per frame; the names are read when the taskbar redraws.
 */

/** The Start menu's Control Panel item, which the desk opens itself. */
export const CONTROL_PANEL_ITEM = "desk-control-panel";

/** The Start menu: each item runs the game's menu item with its id, so it
 *  does exactly what its menu twin does. A null is a separator. It holds no
 *  command another menu holds: the manual and About live in Help, Settings
 *  in Options, the screen saver in the Control Panel, and closing the tower
 *  belongs to its window (#2600). Exit, last, shows only when a desktop
 *  shell offers it (shellExit.ts), and its separator goes with it. */
const START_ITEMS: readonly (StartItem | null)[] = [
  { id: "btn-new", label: "New…" },
  { id: "mb-import", label: "Open…" },
  null,
  { id: CONTROL_PANEL_ITEM, label: "Control Panel…" },
  null,
  { id: SHELL_EXIT_ITEM, label: "Exit" },
];

/** The menu's items, the same over the title screen and a tower. */
export function startItems(): (StartItem | null)[] {
  return [...START_ITEMS];
}

/** Whether the Start menu shows `id` now: the Control Panel always, Exit
 *  when the shell offers it, and the rest while their menu twin shows. */
export function startItemShown(doc: Document, id: string): boolean {
  if (id === CONTROL_PANEL_ITEM) return true;
  if (id === SHELL_EXIT_ITEM) return shellExitOffered();
  return doc.getElementById(id)?.hidden !== true;
}

/** Runs a Start menu pick and counts it: the Control Panel opens with
 *  `openControl`, Exit asks the shell, and the rest click their menu twin. */
export function runStartItem(doc: Document, id: string, openControl: () => void): void {
  trackAppAction("desk_start", id);
  if (id === CONTROL_PANEL_ITEM) openControl();
  else if (id === SHELL_EXIT_ITEM) void leaveForShell();
  else doc.getElementById(id)?.click();
}

/** The game menu item each Control Panel icon runs: Display opens the Screen
 *  Saver dialog, Appearance the Appearance dialog, Sounds turns the sound on
 *  or off, Settings opens the game's Settings. */
export const CONTROL_ITEM: Record<ControlIcon, string> = {
  display: "mb-screensaver",
  appearance: "mb-appearance",
  sounds: "mb-sound",
  settings: "btn-settings",
};

/** The Control Panel's icons, in the order they sit. */
export const CONTROL_ITEMS: readonly ControlItem[] = [
  { icon: "display", label: "Display", hint: "Screen saver" },
  { icon: "appearance", label: "Appearance", hint: "Windows, menus and buttons" },
  { icon: "sounds", label: "Sounds", hint: "Sound on or off" },
  { icon: "settings", label: "Settings", hint: "Game settings" },
];

/** The Control Panel's icons, what each runs, and the analytics of a press
 *  and of its ✕: the same panel over the title screen and a tower. */
export function controlPanelOptions(doc: Document): ControlPanelOptions {
  return {
    items: CONTROL_ITEMS,
    closeLabel: "Close Control Panel",
    picked: (icon) => {
      trackAppAction("desk_control", icon);
      doc.getElementById(CONTROL_ITEM[icon])?.click();
    },
    closed: () => trackDeskClose("control"),
  };
}

/** The tower's name from the status bar ("Tower One · Classic"). */
export function towerName(doc: Document): string {
  const text = doc.getElementById("sb-tower")?.textContent ?? "";
  return text.split(" · ")[0]?.trim() || "Verticopolis";
}

/** The body attribute holding the name of the file the live tower is, which
 *  the game keeps current (`towerFileName.ts`). */
export const TOWER_FILE_ATTR = "data-tower-file";

/** The open document's name: its file's, or the tower's while it has none. */
export function documentName(doc: Document): string {
  return doc.body?.getAttribute(TOWER_FILE_ATTR)?.trim() || towerName(doc);
}

/** The tower window's title, in the period's "Document - Program" form. */
export function towerTitleText(doc: Document): string {
  const name = documentName(doc);
  return name === "Verticopolis" ? name : `${name} - Verticopolis`;
}
