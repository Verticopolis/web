import { addPlayerTextSource, nameAndStem } from "../analyticsPlayerText";
import { fileSpace } from "../storage/fileSpace";
import { linkedFolder } from "../storage/linkedFolder";
import type { SimView } from "@verticopolis/engine/port/view";
import { recentTowers, type RecentTower } from "../storage/recentTowers";
import { catalogOf } from "./portAccess";

/**
 * Tell the error reporter's scrubber (`analyticsPlayerText.ts`, #607) where the
 * player's own names live, so an error that quotes one is sent without it:
 * - the open tower's name, from the engine and from the name box on screen
 *   (an engine that trapped throws on every call, and its tower's name must
 *   still be known);
 * - every file in My Towers and in the linked folder;
 * - every tower in File > Open Recent;
 * - every room the player named (a label that is not its kind's catalog name).
 *
 * Each source is read only when a report is about to be sent (a few times a page
 * life at most) or, while a play recording runs, when the recording's mask
 * rebuilds (at most once a second), never on a pump, tick or frame. A file name is listed with and
 * without its extension, since a message may quote either.
 */

/** The narrow piece of the app this reads: the open tower's name, from the
 *  engine and from the name box the UI shows. The UI is assigned after the
 *  controllers are wired, so it may not be there yet. */
export interface PlayerTextApp {
  readonly enginePort: { towerName(): string | undefined };
  readonly ui?: { readonly el: { readonly towerName: { readonly value: string } } };
}

/** The open tower's room labels and the catalog's kind names, or null before a
 *  tower is up. */
export type RoomNames = () => { readonly labels: Iterable<string>; readonly kindNames: Iterable<string> } | null;

/** The open tower's room labels and kind names, read from the app each call
 *  so a tower swap is followed. */
export function roomNamesOf(app: { readonly enginePort: object; readonly reader?: SimView | null }): RoomNames {
  return () => {
    const reader = app.reader;
    if (!reader) return null;
    return {
      labels: reader.rooms.map((room) => room.label),
      kindNames: catalogOf({ enginePort: app.enginePort, reader }).facilities.map((f) => f.name),
    };
  };
}

/** The labels a player gave rooms: every label that is not one of the
 *  catalog's kind names (the label an unnamed room carries). */
export function* namedRooms(labels: Iterable<string>, kindNames: Iterable<string>): Iterable<string> {
  const plain = new Set(kindNames);
  for (const label of labels) if (!plain.has(label)) yield label;
}

/** Every name in a list of files or recent towers, with its stem. */
function* namesOf(entries: Iterable<{ readonly name: string }>): Iterable<string> {
  for (const e of entries) yield* nameAndStem(e.name);
}

/** A recent tower's shown name, and for a linked folder file its name on disk
 *  (its id), each with its stem. */
function* recentNames(list: readonly RecentTower[]): Iterable<string> {
  for (const t of list) {
    yield* nameAndStem(t.name);
    if (t.place === "folder") yield* nameAndStem(t.id);
  }
}

let unwire: (() => void) | null = null;

/** Register the game's sources once; a second call replaces the first. */
export function wirePlayerTextSources(app: PlayerTextApp, rooms: RoomNames = () => null): void {
  unwire?.();
  const off = [
    addPlayerTextSource(() => [app.enginePort.towerName()]),
    addPlayerTextSource(() => [app.ui?.el.towerName.value]),
    addPlayerTextSource(() => namesOf(fileSpace.list())),
    addPlayerTextSource(() => namesOf(linkedFolder.list())),
    addPlayerTextSource(() => recentNames(recentTowers())),
    addPlayerTextSource(() => {
      const now = rooms();
      return now ? namedRooms(now.labels, now.kindNames) : null;
    }),
  ];
  unwire = () => off.forEach((remove) => remove());
}
