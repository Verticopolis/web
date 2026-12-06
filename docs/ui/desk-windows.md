# The 1994 desk: window rules

On a computer (a window at least 1024 by 600 whose main pointer is a mouse or trackpad, touchscreen laptops included, tablets with a pen or a keyboard trackpad left out; `?desk=on` turns it on on any screen 768 wide or more, such as a phone in its browser's desktop mode) the game runs as a
1994 desktop: each part of the game is its own window on a teal desk with a
taskbar. A touchscreen gets the desk too (owner's pick, 2026-11-20): a
sideways tablet the same desk with touch chrome, a phone or an upright tablet
the pocket desk (below). Small computer windows keep the ordinary layout.
The title screen sits in its own window on the desk, the pocket desk's too
(`DeskTitle.show(pocket)`, owner's pick 2026-11-24). The windows, the window manager (`DeskManager`), the
taskbar, the title screen's window (with a Control Panel of its own, which
the Start menu, the tray and Options > Control Panel… open over it) and the
Control Panel are
`windows/desk/*` from `@verticopolis/components`; `src/ui/desk/` here is the
game's glue: which of the game's elements become windows, the Start
menu's items, what each Control Panel icon runs, and the analytics. The
numbers below live in the components' `src/ui/desk/deskGeometry.ts` and its
tests.

| Window | Moves | Resizes | Minimize | Maximize | Close | Starts at |
| --- | --- | --- | --- | --- | --- | --- |
| Tower (menu bar, tower, status bar) | Title bar | Grip, at least 320 by 240 | Yes | Yes, button or double-click the title | File > Close | Under Info, between Tools and the side column, to the foot of the desk |
| Info (meters, speed and undo buttons) | Title bar | No (the width between Tools and the column, set by the desk) | Yes | No | Never (Window > Info brings it up) | A strip across the top between Tools and the column; it wraps to two lines on a narrow desk |
| Tools | Title bar | Grip, height only, at least 200 | Yes | No | Never (Window > Tools brings it up; a Tools window folded off the desk opens) | Top left, 184 wide |
| Map | Title bar | No | Yes | No | ✕, Window > Map | Top of the right column |
| Bulletin | Title bar | No | Yes | No | ✕, Window > Bulletin | Bottom of the right column (on a desk too short for it under the Map, over the tower's sky at the left, clear of the menu bar, the toasts and the ground line) |
| Tower Info | Title bar | No | Yes | No | ✕, Window > Tower Info | Under Info, left of the column |
| Control Panel | Title bar | No | Yes | No | ✕; opens from the Start menu, the tray and Options > Control Panel… | The middle of the desk (on the title screen, fixed over the middle of its window, under its menus) |
| Help (the Player's Manual) | Title bar | Grip, at least 480 by 360 | Yes | Yes, button or double-click the title | ✕; opens from Help > Player's Manual, F1 and every Help link in the game, with the tower paused until it closes | The middle of the desk, 760 by 560 (shrunk to fit a smaller desk) |

- Windows stack in the order they were pressed, the tower like any other, and
  only the last one pressed has a lit title bar (owner, 2026-11-15). A
  maximized tower fills the desk and stays under the small windows; one over
  its title bar or menus steps down below the menu bar and steps back on
  restore unless the player moved it meanwhile. On restore the tower comes to
  the front.
- Info and Tools never close on the desk (owner, 2026-11-15), so nothing the
  player plays with can be lost. The tower's menu bar has a Window menu on
  the desk (Tools, Info, Map, Bulletin, Tower Info, then Status Bar and Full
  Screen moved in from Options): each item brings its window up, closed or
  minimized, and is checked while it is open. Options drops Tools there,
  and Tower drops Tower Info, Map and Bulletin with the separator under them
  (owner, 2026-11-21; `deskMenus.ts`), so each window has one menu item.
- One home per command (owner, #2600): on the desk Options keeps Settings
  and Sound and gains Control Panel…, and Screen Saver and Appearance live in
  the Control Panel only (`deskOptionStates`, applied as the desk or the title screen's
  window comes up or goes and again each time a menu opens, after Full
  Screen's states). The
  Window menu's line (`mb-window-sep`) follows Options' display line: on a
  phone without Full Screen it goes.
- A right-click on a window's title bar or taskbar button (or Shift+F10 or the
  context menu key on a taskbar button) opens its window menu: Restore,
  Minimize, Maximize (the tower), Close, each grayed when it does not apply.
- A minimized window keeps its layout (it is only hidden), so the tower's
  canvas never re-sizes while it waits on the taskbar.
- A resize draws a dotted outline and sets the size once on release.
- The taskbar has the Start button (New, Open, Control Panel; the same
  on the title screen, and closing a tower belongs to its window, #2600; in
  the desktop build, Exit under a line when the shell around the game offers
  it, below), one button
  per open window (press to bring it up, press the front one to minimize it)
  and the tray (the monitor that opens the Control Panel, sound, clock).
  The Control Panel's Sounds icon reads Sounds: On or Off, and the tray's
  speaker follows a change at once.
- Places and sizes are kept in `vc-desk-places` (the layout before the Info
  strip, `vc-desk-layout`, is no longer read), the maximized tower in
  `vc-desk-max`; `vc-desk` = `off`
  turns the desk off and `any` puts it on any screen 768 wide or more (the
  testing switches `?desk=off` and `?desk=on`; there is no player switch,
  owner 2026-11-15).
- The Bulletin, the Map and Tower Info move with the game's own movers; the
  desk hears those moves too and keeps their places.
- When the browser window gets smaller, every open window is pulled back onto
  the desk (once per frame at most, on `resize` only); a maximized tower
  already fills it.
- Analytics (`app_action`, codes in `src/ui/desk/deskAnalytics.ts`, every
  row in docs/analytics-data-map.md): `desk_shown` is the desk coming up over
  a tower and `desk_title_shown` around the title screen, detail `desk` or
  `pocket` (each once per page life); `desk_window` is a window changing, detail `<window>_<verb>` with
  windows `tower`, `info`, `tools`, `map`, `bulletin`, `tower_info`,
  `control_panel`, `help` and verbs `min`, `restore`, `max`, `unmax`, `resize`,
  `move` (the first move in a page life) and `close` (the tower's, the
  Control Panel's and Help's ✕; the Map, Bulletin and Tower Info ✕ keep their own
  `window_close`, which a window-menu Close does not send), from whichever button, double-click, taskbar press or window menu
  did it; `desk_help_menu` is a pick on the Help window's menu bar, detail the item's
  code (the components' `deskManualMenu`); `desk_task` is a taskbar window button, detail `<window>_front`,
  `_min` or `_restore` (`title` on the title screen); `desk_start_open` is the
  Start button opening its menu (`title` or `tower`) and `desk_start` a
  pick on it, detail the game menu item it ran (`btn-new`, `mb-import`,
  `desk-control-panel`, and `desk-shell-exit` in the desktop build; up to 4.16 also `mb-close`, and before #2600
  `btn-help`, `mb-screensaver`, `btn-settings` and `btn-about`); `desk_tray` is the tray's `display` or `sound`;
  `desk_win_menu_open` is a window menu opening from the `taskbar` or a
  `title_bar`, and `desk_win_menu` its pick, `<window>_<command>`;
  `desk_control` is a Control Panel icon, detail `display`, `appearance`,
  `sounds` or `settings`. The Window menu's picks are `menu_pick` events with `menu`
  `window` and `window_*` item codes. The title screen's own buttons are
  `title_pick` (`src/game/titlePicks.ts`).

## Exit, for a desktop shell

In the desktop build only, the game asks its own host once as it starts
whether the shell around it has a screen of its own to go back to
(`src/ui/desk/shellExit.ts`): a GET of `/api/exit` answered 204 means yes,
and any other answer, or a failed request, means no. When it does, the Start
menu ends with a line and **Exit**, over the title screen and a tower alike;
picking it POSTs to the same path, and the shell closes the game the ordinary
way, so the page's save on hiding runs first. The web build never asks, so
its Start menu is unchanged; a shell that does not answer the path (it gets a
404) shows no Exit either.

## Full Screen, for a desktop shell

A desktop shell keeps full screen on its window (the kind F11 gives) and lets
the page leave the browser's full screen at once, so Esc stays the game's key.
The page then cannot tell by itself that the window fills the screen. So in
the desktop build, each time a menu holding **Full Screen** opens (Options, or
Window on the desk), the game asks its own host (`src/ui/desk/shellFullScreen.ts`):
a GET of `/api/full-screen` answered with JSON `{ "fullScreen": true }` or
`false`. The item ticks from the last answer at once, then from the new one
when it arrives (`refreshFullScreenTick` in `src/game/fullScreenItem.ts`). Any
other answer, or a failed request, falls back to the browser's full screen, as
the web build always reads it; the web build never asks.

## Touchscreens and the pocket desk

The components' `windows/desk/deskPocket` decides the mode (`deskMode`) and
draws the pocket grid (`pocketBody`), and their `desk-pocket.css` lays it out.
`deskController.ts` moves the game's elements into it.

```mermaid
flowchart TD
  A[Screen] --> B{?desk switch}
  B -- off --> N[No desk]
  B -- pocket --> P[Pocket desk]
  B -- on, 768+ wide --> D[Full desk]
  B -- none --> C{Computer, DESK_MQ?}
  C -- yes --> D
  C -- no --> T{Touchscreen?}
  T -- no --> N
  T -- yes --> R{1024 by 600 or more?}
  R -- yes --> DT[Full desk, touch chrome]
  R -- no --> P
```

- **Touch chrome** (`body.desk-touch`, every desk on a touchscreen): a 44 px
  taskbar with 38 px buttons above the home indicator, 44 px rows in the
  Start and window menus, 26 px title bars whose buttons take a 44 px
  touch, and white title text on every window (3:1 or better on the gray).
- **The pocket desk** (`body.desk-pocket`): the tower window fills the desk
  and never moves. Inside it, `.desk-pocket-body` is a grid that holds
  `#topbar` (Info), `#palette` (Tools) and `#stage`: Info across the top,
  Tools along the bottom of an upright phone (one row of tabs, one row of
  tools with their prices, about 76 px), and at the left of a sideways
  phone or an upright tablet. Inspect and Bulldoze sit pinned at the start
  of the strip, and on a phone held upright they show their icons alone.
  There are no Info or Tools windows, so
  the Window menu leaves them out; the status bar is hidden, and the taskbar
  names the tower alone. The tower has no Minimize or Maximize, and its
  taskbar button only brings it to the front.
- The Map stays in `#stage` and is not a desk window: it floats over the
  tower exactly as it does on a phone without the desk (a 150 by 216 card at
  the top-left on a phone, 200 by 288 at the bottom-right on a tablet), with
  its own ✕ and Map pill, and has no taskbar button. It opens with the
  pocket desk, and Window > Map opens it again after its ✕.
- The Bulletin, Tower Info and the Control Panel open across the top of
  the desk at the height of what they hold (a long list scrolls), the
  Bulletin capped at a third of the desk; the tower stays in view under
  them. A drag by the title bar moves any of them, or the Map, inside the
  desk; their width stays the desk's. A Bulletin the game opens by
  itself (news, the welcome note) waits minimized on the taskbar; one the
  player asks for from the Window menu or the taskbar comes up.
- The pocket desk saves no places and runs no resize pass: its stylesheet
  places every window, and a place the player drags to lasts only until the
  page reloads or the desk comes down. Turning a tablet between pocket and full desk takes
  the old desk down and puts the new one up.
- **The title screen** on the pocket desk (`body.desk-title-pocket`, the
  components' `desk-title-pocket.css`): the same window as on a computer,
  menu bar included, filling the screen above the 44 px taskbar and under
  the browser's own bars. Upright, the poster fills its top and the buttons
  (Continue when there is a tower, then Open, New and How to Play) stack in
  the gray bar, two by two on a short screen; held sideways, they stand in
  a gray panel beside the poster. The poster takes the height the buttons
  leave and the premise line is hidden. A window too short even for that
  scrolls, so every control stays reachable (`e2e/desk.spec.ts` checks it
  at 852 by 330 and 411 by 796). Turning a tablet moves the window between
  the two desks.
- `?desk=pocket` puts the pocket desk on any screen, a computer's included
  (`vc-desk` = `pocket`).

