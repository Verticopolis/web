/**
 * My Towers on the desktop shell's files (`desktopSaves.ts`), for the
 * desktop build: the same folder `fileSpace.ts` keeps in IndexedDB, one file
 * per tower. The list is `towers/index.json`; each tower is
 * `towers/<id>.vctower` (a 1994 tower `towers/<id>.tdt`), its bytes exactly
 * as the player's disk would hold them; its versions are
 * `versions/<id>/<version>.vctower` with their list in
 * `versions/<id>/list.json`; the folder's flags are `towers/flags.json`.
 *
 * The files have no transaction across two of them, so each write puts the
 * bodies first and the list last: a write cut short leaves the old list,
 * plus at most a body no list names, which the next open lists as a
 * recovered tower rather than lose. The shell runs one window per game and
 * answers its requests one at a time, so the plans here read the list this
 * window holds.
 */

import { isKey, StorageFullError, type GameStore } from "@verticopolis/storage";
import { freeName } from "./fileNames";
import { readVersions, type TowerVersion } from "./fileVersions";
import { FileGoneError, FileSpaceFullError, readIndex, type TowerFileEntry, type TowerFileKind } from "./fileSpaceDb";
import {
  newId,
  planAdd,
  planDuplicate,
  planOverwrite,
  planRename,
  planSave,
  type Change,
  type WriteOver,
} from "./fileSpacePlans";

const INDEX_KEY = "towers/index.json";
const FLAGS_KEY = "towers/flags.json";
/** The name an unlisted tower comes back under. */
export const RECOVERED_NAME = "Recovered tower";
const BODY = /^towers\/([a-z0-9][a-z0-9-]*)\.(vctower|tdt)$/;

/** The file a tower's bytes are kept in. */
export function bodyKey(id: string, kind: TowerFileKind): string {
  return `towers/${id}.${kind === "tdt" ? "tdt" : "vctower"}`;
}

/** The file a version's bytes are kept in (`v:<id>:<rest>` as `versions/<id>/<rest>.vctower`). */
export function versionFileKey(key: string): string {
  const [, id, rest] = key.split(":");
  return `versions/${id}/${rest}.vctower`;
}

function versionsListKey(id: string): string {
  return `versions/${id}/list.json`;
}

const encoder = new TextEncoder();
const json = (value: unknown) => encoder.encode(JSON.stringify(value));

function parse(bytes: Uint8Array | null): unknown {
  if (!bytes) return undefined;
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return undefined;
  }
}

function sameBytes(a: Uint8Array | null, b: Uint8Array): boolean {
  return a !== null && a.length === b.length && a.every((v, i) => v === b[i]);
}

/** A failed write as the player's reason: a full disk, or the error itself. */
function asWriteError(err: unknown): unknown {
  return err instanceof StorageFullError ? new FileSpaceFullError() : err;
}

/** Everything My Towers holds, as the move into files copies it. */
export interface FolderSnapshot {
  readonly entries: readonly TowerFileEntry[];
  readonly bodies: ReadonlyMap<string, Uint8Array>;
  readonly versions: ReadonlyMap<string, readonly TowerVersion[]>;
  readonly versionBodies: ReadonlyMap<string, Uint8Array>;
  readonly flags: readonly string[];
}

/** Every key `snapshot` writes, with its bytes; the list and flags last. */
function snapshotFiles(snapshot: FolderSnapshot): [string, Uint8Array][] {
  const files: [string, Uint8Array][] = [];
  for (const e of snapshot.entries) {
    const bytes = snapshot.bodies.get(e.id);
    if (bytes) files.push([bodyKey(e.id, e.kind), bytes]);
  }
  for (const [id, list] of snapshot.versions) {
    for (const v of list) {
      const bytes = snapshot.versionBodies.get(v.key);
      if (bytes) files.push([versionFileKey(v.key), bytes]);
    }
    files.push([versionsListKey(id), json(list)]);
  }
  files.push([INDEX_KEY, json(snapshot.entries)], [FLAGS_KEY, json(snapshot.flags)]);
  return files;
}

/**
 * Copy `snapshot` into `store`, read every file back and compare it, and
 * remove any tower or version file the snapshot does not hold (left by a
 * move cut short). Runs only before the game plays on the files, so the
 * snapshot is the whole truth. Rejects, with the files not yet in use, when a
 * key is not one the store can keep or a file does not read back the same.
 */
export async function moveFolderIn(store: GameStore, snapshot: FolderSnapshot): Promise<void> {
  const files = snapshotFiles(snapshot);
  const wanted = new Set(files.map(([key]) => key));
  for (const [key] of files) if (!isKey(key)) throw new Error("A tower's id can't name a file.");
  for (const [key, bytes] of files) await store.write(key, bytes);
  for (const [key, bytes] of files)
    if (!sameBytes(await store.read(key), bytes)) throw new Error("A tower did not read back the same.");
  const stale = [...(await store.keys("towers/")), ...(await store.keys("versions/"))].filter((k) => !wanted.has(k));
  for (const key of stale) await store.remove(key);
}

/** The folder on files, as `fileSpace` drives it. */
export interface FilesFolder {
  entries: TowerFileEntry[];
  read(id: string): Promise<Uint8Array | null>;
  save(
    name: string,
    kind: TowerFileKind,
    bytes: Uint8Array,
    modified: number,
    replace: boolean,
  ): Promise<TowerFileEntry>;
  add(name: string, kind: TowerFileKind, bytes: Uint8Array, modified: number): Promise<TowerFileEntry>;
  rename(id: string, name: string): Promise<TowerFileEntry>;
  duplicate(id: string): Promise<TowerFileEntry>;
  overwrite(w: WriteOver): Promise<TowerFileEntry>;
  versions(id: string): Promise<TowerVersion[]>;
  readVersion(key: string): Promise<Uint8Array | null>;
  remove(id: string): Promise<void>;
  addOnce(
    key: string,
    files: readonly { name: string; kind: TowerFileKind; bytes: Uint8Array; modified: number }[],
  ): Promise<number>;
  flag(key: string): boolean;
  /** Settles once every write queued so far has, landed or not. */
  idle(): Promise<void>;
}

/**
 * Open My Towers on `store`: read the list and flags, and list any tower
 * file the list does not name as a recovered tower. `changed` hears every
 * change to the list.
 */
export async function openFilesFolder(store: GameStore, changed: () => void): Promise<FilesFolder> {
  let entries = readIndex(parse(await store.read(INDEX_KEY)));
  const flagsRaw = parse(await store.read(FLAGS_KEY));
  const flags = new Set(Array.isArray(flagsRaw) ? flagsRaw.filter((f): f is string => typeof f === "string") : []);
  const listed = new Set(entries.map((e) => bodyKey(e.id, e.kind)));
  const recovered: TowerFileEntry[] = [];
  for (const key of await store.keys("towers/")) {
    const m = BODY.exec(key);
    if (!m || listed.has(key)) continue;
    const bytes = await store.read(key);
    if (!bytes) continue;
    const kind: TowerFileKind = m[2] === "tdt" ? "tdt" : "tower";
    const list = [...entries, ...recovered];
    recovered.push({
      id: m[1],
      name: freeName(RECOVERED_NAME, list),
      kind,
      size: bytes.byteLength,
      modified: Date.now(),
    });
  }
  if (recovered.length) {
    entries = [...entries, ...recovered];
    await store.write(INDEX_KEY, json(entries));
  }

  const seen = new Map<string, number>();
  let pending: Promise<unknown> = Promise.resolve();
  const queue = <T>(run: () => Promise<T>): Promise<T> => {
    const next = pending.then(run, run);
    pending = next.catch(() => undefined);
    return next;
  };
  const setList = async (list: TowerFileEntry[]) => {
    await store.write(INDEX_KEY, json(list));
    folder.entries = list;
    changed();
  };
  const entryOf = (id: string) => folder.entries.find((e) => e.id === id);

  /** Run a plan on the list: its body first, then the list. */
  const update = <T>(plan: (list: TowerFileEntry[], body: Uint8Array | null) => Change<T>, bodyOf?: string) =>
    queue(async () => {
      const source = bodyOf === undefined ? undefined : entryOf(bodyOf);
      const body = source ? await store.read(bodyKey(source.id, source.kind)) : null;
      const before = folder.entries;
      const change = plan(before, body);
      try {
        const written = change.body?.bytes ? change.entries.find((e) => e.id === change.body!.id) : undefined;
        if (written) await store.write(bodyKey(written.id, written.kind), change.body!.bytes!);
        await setList(change.entries);
        // A file saved over with another kind leaves its old body behind.
        const old = written && before.find((e) => e.id === written.id);
        if (old && old.kind !== written.kind) await store.remove(bodyKey(old.id, old.kind));
      } catch (err) {
        throw asWriteError(err);
      }
      return change.result;
    });

  const writeOver = async (w: WriteOver, newVersion: boolean): Promise<TowerFileEntry> => {
    const old = entryOf(w.id);
    const versionsRaw = parse(await store.read(versionsListKey(w.id)));
    const oldBody = old && versionsRaw === undefined ? await store.read(bodyKey(old.id, old.kind)) : null;
    const plan = planOverwrite(folder.entries, versionsRaw, oldBody, seen.get(w.id), w, newVersion);
    if (!plan.entries || !plan.entry) throw new FileGoneError();
    if (plan.writeBody) {
      // Versions before the body: a write cut short never leaves a file
      // whose original was not kept.
      for (const [key, bytes] of plan.puts) await store.write(versionFileKey(key), bytes);
      if (plan.versions) await store.write(versionsListKey(w.id), json(plan.versions));
      await store.write(bodyKey(w.id, "tower"), w.bytes);
      await setList(plan.entries);
      for (const key of plan.drops) await store.remove(versionFileKey(key));
    }
    if (plan.entry.modified === w.modified) seen.set(w.id, w.modified);
    return plan.entry;
  };

  const folder: FilesFolder = {
    entries,
    async read(id) {
      const entry = entryOf(id);
      const bytes = entry ? await queue(() => store.read(bodyKey(entry.id, entry.kind))) : null;
      if (entry && bytes) seen.set(id, entry.modified);
      return bytes;
    },
    save: (name, kind, bytes, modified, replace) =>
      update((list) => planSave(list, name, kind, bytes, modified, replace)).then((e) => {
        seen.set(e.id, e.modified);
        return e;
      }),
    add: (name, kind, bytes, modified) =>
      update((list) => planAdd(list, name, kind, bytes, modified)).then((e) => {
        seen.set(e.id, e.modified);
        return e;
      }),
    rename: (id, name) => update((list) => planRename(list, id, name)),
    duplicate: (id) => update((list, bytes) => planDuplicate(list, id, bytes), id),
    overwrite: (w) =>
      queue(async () => {
        try {
          return await writeOver(w, true);
        } catch (err) {
          const reason = asWriteError(err);
          if (!(reason instanceof FileSpaceFullError)) throw reason;
          try {
            return await writeOver(w, false);
          } catch (again) {
            throw asWriteError(again);
          }
        }
      }),
    versions: (id) =>
      queue(async () => readVersions(parse(await store.read(versionsListKey(id)))).sort((a, b) => b.at - a.at)),
    readVersion: (key) => queue(() => store.read(versionFileKey(key))),
    remove: (id) =>
      queue(async () => {
        const entry = entryOf(id);
        try {
          // The list first: a remove cut short leaves a body the next open
          // lists as recovered, never a row with nothing behind it.
          await setList(folder.entries.filter((e) => e.id !== id));
          const versions = readVersions(parse(await store.read(versionsListKey(id))));
          for (const v of versions) await store.remove(versionFileKey(v.key));
          await store.remove(versionsListKey(id));
          if (entry) await store.remove(bodyKey(entry.id, entry.kind));
        } catch (err) {
          throw asWriteError(err);
        }
      }),
    addOnce: (key, files) =>
      queue(async () => {
        if (flags.has(key)) return 0;
        const list = [...folder.entries];
        try {
          for (const f of files) {
            const entry: TowerFileEntry = {
              id: newId(),
              name: freeName(f.name, list),
              kind: f.kind,
              size: f.bytes.byteLength,
              modified: f.modified,
            };
            await store.write(bodyKey(entry.id, entry.kind), f.bytes);
            list.push(entry);
          }
          await setList(list);
          flags.add(key);
          await store.write(FLAGS_KEY, json([...flags]));
        } catch (err) {
          throw asWriteError(err);
        }
        return files.length;
      }),
    flag: (key) => flags.has(key),
    idle: () => pending.then(() => undefined),
  };
  return folder;
}
