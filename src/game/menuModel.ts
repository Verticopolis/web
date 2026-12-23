/**
 * The game's Win95 menu bar as a model the components' MenuBar draws
 * (menuWiring.ts mounts it into index.html's `#menubar-host`).
 *
 * Every game command that lived in the old right sidebar is an item here;
 * the ids the dialogs and tests know (btn-new, btn-settings, btn-stats,
 * btn-help, btn-about, btn-install-menu) moved with them. A menu stays
 * hidden until its title opens it. On a phone the bar takes the logo's row
 * and shows the logo as a compact badge at its left end. With no tower open
 * (the title screen) the bar shows only File, Options and Help, and they
 * leave out what needs a tower: the menus and items named in menuWiring.ts's
 * TOWER_ONLY lists (party 2026-11-15).
 *
 * The bar is drawn once. menuWiring.ts and the modules it calls then set the
 * items' check marks, grayed and hidden states on the drawn elements by id,
 * as a menu opens.
 */
import type {
  MenuBarModel,
  MenuEntryModel,
  MenuItemModel,
  MenuSeparatorModel,
} from "@verticopolis/components/windows/menuBar";
import { BASEBALL_GAME_NAME, BASEBALL_GAME_URL, OTHER_GAME_NAME, STUDIO_NAME, STUDIO_URL } from "../ui/otherGameLink";

const sep = (id?: string, className?: string, hidden?: boolean): MenuSeparatorModel => ({
  kind: "separator",
  ...(id ? { id } : {}),
  ...(className ? { className } : {}),
  ...(hidden ? { hidden } : {}),
});

/** One of Open Recent's five lines, filled in as the File menu opens. */
const recentLine = (n: number): MenuItemModel => ({
  id: `mb-recent-${n}`,
  label: "",
  className: "mb-recent",
  hidden: true,
});

/** A Window menu item: brings its desk window up, checked while it is open. */
const deskItem = (id: string, win: string, label: string, checked: boolean): MenuItemModel => ({
  id,
  label,
  checked,
  data: { "desk-win": win },
});

/** What the bar needs from the page: where Sponsor goes, if it is offered
 *  at all, what its pick reports, and whether our other games' items show. */
export interface GameMenuOptions {
  /** GitHub Sponsors, or null where Sponsor is left out (the Android app). */
  readonly sponsorUrl: string | null;
  readonly onSponsor: () => void;
  /** Whether the items for our other games and the studio show (the window
   *  about Blueprints and the links to the baseball game and gumlark.com):
   *  all are left out wherever Sponsor is. */
  readonly otherGameOffered: boolean;
  /** Whether Options > Share Play Recordings shows (not in the desktop
   *  build, on a host that sends nothing, or for a visitor who asked not to
   *  be counted). */
  readonly recordingsOffered: boolean;
  /** Whether Help > Privacy… shows (not in the desktop build, which has its
   *  own terms; About's privacy link stays there). */
  readonly privacyOffered: boolean;
  /** The pick handler for item `id`: menuBarHost.ts runs the actions the
   *  game registered for it. */
  readonly pick: (id: string) => (event: MouseEvent) => void;
}

/** Give every item with an id and no pick or link of its own the page's
 *  pick handler, submenus included. */
function withPicks<E extends MenuEntryModel>(entries: readonly E[], pick: GameMenuOptions["pick"]): E[] {
  return entries.map((entry) => {
    if (entry.kind === "separator") return entry;
    if (entry.kind === "submenu") return { ...entry, items: withPicks(entry.items, pick) };
    if (!entry.id || entry.onPick || entry.href) return entry;
    return { ...entry, onPick: pick(entry.id) };
  });
}

/** The bar as the page first draws it. */
export function gameMenuModel({ pick, ...links }: GameMenuOptions): MenuBarModel {
  const model = gameMenus(links);
  return { ...model, menus: model.menus.map((menu) => ({ ...menu, items: withPicks(menu.items, pick) })) };
}

function gameMenus({
  sponsorUrl,
  onSponsor,
  otherGameOffered,
  recordingsOffered,
  privacyOffered,
}: Omit<GameMenuOptions, "pick">): MenuBarModel {
  return {
    id: "menubar",
    label: "Game menu",
    brand: true,
    menus: [
      {
        id: "mb-file",
        label: "File",
        mnemonic: 0,
        items: [
          { id: "btn-new", label: "New…" },
          { id: "mb-import", label: "Open…", shortcut: "Ctrl+O" },
          // Open Recent: the last five towers opened or saved, newest first
          // and numbered, filled in as the File menu opens (recentMenu.ts).
          {
            kind: "submenu",
            id: "mb-recent",
            label: "Open Recent",
            items: [
              ...[1, 2, 3, 4, 5].map(recentLine),
              { id: "mb-recent-none", label: "No recent towers", disabled: true },
            ],
          },
          sep("mb-save-sep"),
          { id: "mb-quick-save", label: "Save", shortcut: "Ctrl+S" },
          { id: "mb-export", label: "Save As…", shortcut: "Ctrl+Shift+S" },
          // The passive home of the install offer: present only when the app
          // can be installed and is not already (the controller shows it).
          sep("mb-install-sep", "mb-install-sep", true),
          { id: "btn-install-menu", label: "Install app", hidden: true },
          // Close comes last, below its own line, as a program's Exit does.
          sep("mb-close-sep"),
          { id: "mb-close", label: "Close" },
        ],
      },
      {
        id: "mb-edit",
        label: "Edit",
        mnemonic: 0,
        items: [
          { id: "mb-undo", label: "Undo", shortcut: "Ctrl+Z" },
          { id: "mb-redo", label: "Redo", shortcut: "Ctrl+Y" },
        ],
      },
      {
        id: "mb-tower",
        label: "Tower",
        mnemonic: 0,
        items: [
          { id: "mb-win-tower", label: "Tower Info", checked: false },
          { id: "mb-win-map", label: "Map", checked: false },
          { id: "mb-win-bulletin", label: "Bulletin", checked: false },
          sep("mb-tower-win-sep"),
          { id: "btn-stats", label: "Statistics…" },
          { id: "mb-rename", label: "Rename Tower…" },
          sep(),
          // Grayed unless a fire burns; the exterminator is Modern only,
          // grayed unless a hotel room is infested and no crew is booked
          // (towerCallItems.ts, read as the menu opens).
          { id: "mb-fire-rescue", label: "Call Fire Rescue…" },
          { id: "mb-exterminator", label: "Call Exterminator…", hidden: true },
          sep(),
          { id: "mb-rules", label: "This Tower's Rules…" },
        ],
      },
      // The 1994 desk's Window menu (src/ui/desk/, owner 2026-11-15): each
      // item brings its window up, closed or minimized, and is checked while
      // it is open. On the desk, Status Bar and Full Screen move in here from
      // Options below the separator; off the desk the menu is left out and
      // Options keeps them.
      {
        id: "mb-window",
        label: "Window",
        mnemonic: 0,
        className: "mb-desk-only",
        items: [
          deskItem("mb-dw-tools", "tools", "Tools", true),
          deskItem("mb-dw-info", "info", "Info", true),
          deskItem("mb-dw-map", "map", "Map", false),
          deskItem("mb-dw-bulletin", "bulletin", "Bulletin", false),
          deskItem("mb-dw-tower-info", "towerInfo", "Tower Info", false),
          sep("mb-window-sep"),
        ],
      },
      {
        id: "mb-options",
        label: "Options",
        mnemonic: 0,
        items: [
          { id: "btn-settings", label: "Settings…" },
          { id: "mb-sound", label: "Sound", checked: true },
          // Play recordings on or off (owner, 2026-12-22), wherever they are
          // offered (src/analyticsConsent.ts).
          {
            id: "mb-recordings",
            label: "Share Play Recordings",
            checked: false,
            ...(recordingsOffered ? {} : { hidden: true }),
          },
          { id: "mb-screensaver", label: "Screen Saver…" },
          { id: "mb-appearance", label: "Appearance…" },
          // On the desk, Screen Saver and Appearance live in the Control
          // Panel, and Options opens it from here (deskMenus.ts, #2600).
          sep("mb-control-sep", undefined, true),
          { id: "mb-control-panel", label: "Control Panel…", hidden: true },
          sep("mb-display-sep"),
          // Tools and Status Bar exist on a computer's layout only; the Window
          // menu that held them was folded in here (owner, 2026-11-15). Full
          // Screen is left out of the installed app on a phone
          // (fullScreenItem.ts).
          { id: "mb-win-tools", label: "Tools", checked: true },
          { id: "mb-win-statusbar", label: "Status Bar", checked: true, className: "mb-desktop-only" },
          { id: "mb-fullscreen", label: "Full Screen", checked: false },
        ],
      },
      {
        id: "mb-help",
        label: "Help",
        mnemonic: 0,
        items: [
          // Player's Manual opens the manual: in its own window on the full
          // desk, otherwise in a new tab.
          { id: "btn-help", label: "Player's Manual" },
          { id: "mb-compare", label: "Classic vs Modern" },
          { id: "mb-replay", label: "Replay Getting Started" },
          sep(),
          // Sponsor opens GitHub Sponsors in a new tab, everywhere but the
          // Android app.
          {
            id: "mb-sponsor",
            label: "Sponsor Verticopolis",
            ...(sponsorUrl === null ? { hidden: true } : { href: sponsorUrl, onPick: onSponsor }),
            target: "_blank",
            rel: "noopener noreferrer",
          },
          // The window about our other game (UI.showOtherGame), wherever
          // Sponsor shows.
          { id: "mb-other-game", label: `${OTHER_GAME_NAME}…`, ...(otherGameOffered ? {} : { hidden: true }) },
          // Our baseball game, a plain link that opens it in a new tab,
          // wherever Sponsor shows.
          {
            id: "mb-baseball-game",
            label: BASEBALL_GAME_NAME,
            ...(otherGameOffered ? { href: BASEBALL_GAME_URL } : { hidden: true }),
            target: "_blank",
            rel: "noopener noreferrer",
          },
          // The studio that makes the game, a plain link that opens
          // gumlark.com in a new tab, wherever Sponsor shows (owner, 2026-12-23).
          {
            id: "mb-gumlark",
            label: STUDIO_NAME,
            ...(otherGameOffered ? { href: STUDIO_URL } : { hidden: true }),
            target: "_blank",
            rel: "noopener noreferrer",
          },
          // The studio's Privacy window: what is recorded and counted, the
          // recording answer and Don't count me.
          { id: "mb-privacy", label: "Privacy…", ...(privacyOffered ? {} : { hidden: true }) },
          // About opens About this game: the version, the diagnostics,
          // Report a problem and the privacy link.
          { id: "btn-about", label: "About Verticopolis…" },
        ],
      },
    ],
  };
}
