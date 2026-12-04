/**
 * What each My Towers write does to the list, the bodies and a file's
 * versions, as pure plans: `fileSpace.ts` runs them inside one IndexedDB
 * transaction, and `fileSpaceFiles.ts` (the desktop build's files) writes
 * them in order. Each plan starts from the list as it is stored and throws,
 * writing nothing, when the write is refused.
 */

import { copyName, freeName, sameName } from "./fileNames";
import { originalVersion, planVersions, readVersions, type TowerVersion } from "./fileVersions";
import { FileConflictError, FileNameTakenError, type TowerFileEntry, type TowerFileKind } from "./fileSpaceDb";

/** A write's plan: the new list, a body to put (or remove with `null`), and
 *  what the write answers. */
export interface Change<T> {
  readonly entries: TowerFileEntry[];
  readonly body?: { readonly id: string; readonly bytes: Uint8Array | null };
  readonly result: T;
}

export function newId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return c?.randomUUID ? c.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** `fileSpace.save`: replace the file of that name, or add one. */
export function planSave(
  list: TowerFileEntry[],
  clean: string,
  kind: TowerFileKind,
  bytes: Uint8Array,
  modified: number,
  replace: boolean,
): Change<TowerFileEntry> {
  const old = list.find((e) => sameName(e.name, clean));
  if (old && !replace) throw new FileNameTakenError(old.name);
  const entry: TowerFileEntry = { id: old?.id ?? newId(), name: clean, kind, size: bytes.byteLength, modified };
  const entries = old ? list.map((e) => (e.id === old.id ? entry : e)) : [...list, entry];
  return { entries, body: { id: entry.id, bytes }, result: entry };
}

/** `fileSpace.add`: a new file under the first free name. */
export function planAdd(
  list: TowerFileEntry[],
  clean: string,
  kind: TowerFileKind,
  bytes: Uint8Array,
  modified: number,
): Change<TowerFileEntry> {
  const entry: TowerFileEntry = { id: newId(), name: freeName(clean, list), kind, size: bytes.byteLength, modified };
  return { entries: [...list, entry], body: { id: entry.id, bytes }, result: entry };
}

/** `fileSpace.rename`. */
export function planRename(list: TowerFileEntry[], id: string, clean: string): Change<TowerFileEntry> {
  const entry = list.find((e) => e.id === id);
  if (!entry) throw new Error("That tower is gone.");
  if (list.some((e) => e.id !== id && sameName(e.name, clean))) throw new FileNameTakenError(clean);
  const renamed = { ...entry, name: clean };
  return { entries: list.map((e) => (e.id === id ? renamed : e)), result: renamed };
}

/** `fileSpace.duplicate`: a copy beside the file, with its bytes. */
export function planDuplicate(list: TowerFileEntry[], id: string, bytes: Uint8Array | null): Change<TowerFileEntry> {
  const entry = list.find((e) => e.id === id);
  if (!entry || !bytes) throw new Error("That tower is gone.");
  const copy: TowerFileEntry = { ...entry, id: newId(), name: copyName(entry.name, list), modified: Date.now() };
  return { entries: [...list, copy], body: { id: copy.id, bytes }, result: copy };
}

/** One `fileSpace.overwrite`. */
export interface WriteOver {
  readonly id: string;
  readonly bytes: Uint8Array;
  readonly modified: number;
  readonly manual: boolean;
  readonly onlyNewer: boolean;
}

/** What an overwrite writes. `entries` null means the file is gone. */
export interface OverwritePlan {
  readonly entries: TowerFileEntry[] | null;
  readonly entry: TowerFileEntry | null;
  /** Whether the file's own body is written (false: a newer file left as it is). */
  readonly writeBody: boolean;
  /** Version bodies to put (the original, the new version). */
  readonly puts: ReadonlyArray<readonly [key: string, bytes: Uint8Array]>;
  /** Version bodies no longer kept. */
  readonly drops: readonly string[];
  /** The file's new versions list, or undefined to leave it. */
  readonly versions?: TowerVersion[];
}

/**
 * Plan one overwrite of file `w.id` from the list, its stored versions list
 * (`versionsRaw`, undefined when it has none), and, for a file with no
 * versions yet, the bytes it holds (kept as its original). `seenAt` is the
 * write time this tab last read or wrote. Throws {@link FileConflictError}
 * when another tab wrote the file since.
 */
export function planOverwrite(
  list: TowerFileEntry[],
  versionsRaw: unknown,
  oldBody: Uint8Array | null,
  seenAt: number | undefined,
  w: WriteOver,
  newVersion: boolean,
): OverwritePlan {
  const none: OverwritePlan = { entries: null, entry: null, writeBody: false, puts: [], drops: [] };
  const old = list.find((e) => e.id === w.id);
  if (!old || old.kind !== "tower") return none;
  if (seenAt !== undefined && seenAt !== old.modified) throw new FileConflictError();
  if (w.onlyNewer && old.modified > w.modified) return { ...none, entries: list, entry: old };
  const entry: TowerFileEntry = { ...old, size: w.bytes.byteLength, modified: w.modified };
  const puts: [string, Uint8Array][] = [];
  let drops: string[] = [];
  let versions: TowerVersion[] | undefined;
  let kept = readVersions(versionsRaw);
  if (versionsRaw === undefined && oldBody) {
    const original = originalVersion(w.id, old.modified, oldBody.byteLength);
    puts.push([original.key, oldBody]);
    kept = [original];
  }
  if (newVersion) {
    const plan = planVersions(kept, w.id, w.modified, w.bytes.byteLength, w.manual);
    if (plan.put) puts.push([plan.put.key, w.bytes]);
    drops = plan.drop;
    versions = plan.versions;
  } else if (versionsRaw === undefined) {
    versions = kept;
  }
  return { entries: list.map((e) => (e.id === w.id ? entry : e)), entry, writeBody: true, puts, drops, versions };
}
