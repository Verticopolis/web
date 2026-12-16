import type { SimView } from "@verticopolis/engine/port/view";

/**
 * The line that answers a new tower's founding prompt. A tower is founded
 * with one engine line, "Welcome! Lay a lobby on the ground line to open your
 * tower.", and nothing in the engine speaks again when the lobby goes down,
 * so that prompt stayed the newest line in the Bulletin and the status bar
 * long after the tower opened (QA, 2026-12-16). Like the arrival line, this
 * one is the game's: it is shown, never saved and never sent to the engine.
 *
 * Cost: one array length, read only when the header's revision moves (a
 * build, a bulldoze, an undo), never per frame.
 */

/** A tower is open once it has a lobby: nothing else can be laid before
 *  one, so any structure at all means the lobby is down. */
export function towerIsOpen(reader: Pick<SimView, "structure">): boolean {
  return reader.structure.length > 0;
}

/** The game's line for a tower that has just opened, or opened with only the
 *  founding prompt in its log. The name is plain text. */
export function openingLine(towerName: string): string {
  return `${towerName.trim() || "Your tower"} is open for business.`;
}
