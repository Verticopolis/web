/**
 * How My Towers (`fileSpace.ts`) names its files: the characters a name may
 * hold, and the free "Name (2)" and "Copy of …" names a new file takes so it
 * never replaces another. Split out of `fileSpace.ts` at the 500-line guard.
 */

/** Control characters (C0, DEL and C1), the direction marks, embeddings,
 *  overrides and isolates (U+061C, U+200E, U+200F, U+202A to U+202E, U+2066
 *  to U+2069), and the characters a disk refuses in a file name. */
// eslint-disable-next-line no-control-regex
const DROPPED = /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069/\\:*?"<>|]/g;

/** The longest name a file may have. */
export const FILE_NAME_MAX = 60;

/** A name as a file keeps it: control characters, the characters a disk
 *  refuses in a file name and the invisible marks that turn text right to
 *  left (which would flip the rest of a message or list line around it) are
 *  dropped, runs of spaces become one, and it is cut at
 *  {@link FILE_NAME_MAX}. Empty when nothing is left. */
export function cleanFileName(name: string): string {
  const kept = name.replace(DROPPED, "");
  return kept.replace(/\s+/g, " ").trim().slice(0, FILE_NAME_MAX).trim();
}

/** Two names that differ only in case name the same file, as on most disks. */
export const sameName = (a: string, b: string): boolean => a.toLocaleLowerCase() === b.toLocaleLowerCase();

/** Anything with a name: a My Towers file, a file in the linked folder. */
interface Named {
  readonly name: string;
}

/** `name`, or the first of "name (2)", "name (3)" and up that no file has. */
export function freeName(name: string, entries: readonly Named[]): string {
  const clean = cleanFileName(name);
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? "" : ` (${n})`;
    const candidate = cleanFileName(clean.slice(0, FILE_NAME_MAX - suffix.length) + suffix);
    if (!entries.some((e) => sameName(e.name, candidate))) return candidate;
  }
}

/** The first free "Copy of …" name, the way a desktop names a pasted copy. */
export function copyName(name: string, entries: readonly Named[]): string {
  for (let n = 1; ; n++) {
    const prefix = n === 1 ? "Copy of " : `Copy (${n}) of `;
    const candidate = cleanFileName(prefix + name);
    if (!entries.some((e) => sameName(e.name, candidate))) return candidate;
  }
}
