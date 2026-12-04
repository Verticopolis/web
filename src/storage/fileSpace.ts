/**
 * My Towers: the game's own folder of named tower files (owner, 2026-11-15,
 * layout A of the file space). Every file is kept exactly as it would sit on
 * the player's disk: a `.vctower` as the bytes Save As downloads, a 1994
 * `.TDT` as the bytes the player picked. Nothing here reads a tower; opening
 * one hands those bytes to the same importer a picked file goes to, so this
 * folder adds no save format of its own.
 *
 * It lives in its own IndexedDB database, apart from the autosave's
 * (`./saveStore`), so neither one's upgrades can block the other. The list of
 * files (names, kinds, sizes, times) is one record read once into memory, so
 * the File menu and the dialogs list it without waiting; each file's bytes are
 * read only when it is opened. Writes go to the database in order, and a tab
 * hears another tab's changes over a BroadcastChannel. Each tower file also
 * keeps its earlier versions here (`fileVersions.ts`), out of the list.
 */

import { cleanFileName, freeName, sameName } from "./fileNames";
import { readVersions, versionsKey, type TowerVersion } from "./fileVersions";
import {
  asWriteError,
  committed,
  done,
  FileSpaceFullError,
  readIndex,
  type TowerFileEntry,
  type TowerFileKind,
} from "./fileSpaceDb";
import { newId, planAdd, planDuplicate, planRename, planSave } from "./fileSpacePlans";
import { openFilesFolder, type FilesFolder } from "./fileSpaceFiles";
import { BODIES, INDEX, META, queue, update, writeOver, type Open } from "./fileSpaceIdb";
import type { GameStore } from "@verticopolis/storage";
export {
  FileConflictError,
  FileGoneError,
  FileNameTakenError,
  FileSpaceFullError,
  type TowerFileEntry,
  type TowerFileKind,
} from "./fileSpaceDb";
export { cleanFileName, copyName, FILE_NAME_MAX, freeName } from "./fileNames";

const DB_NAME = "verticopolis-files";
const DB_VERSION = 1;
const CHANNEL = "verticopolis-files";

let open: Open | null = null;
let opening: Promise<boolean> | null = null;
/** The desktop build's choice (`desktopSaves.ts`): the shell's files, "off"
 *  (the files are the player's but the shell does not answer), or null for
 *  IndexedDB. */
let filesSource: GameStore | "off" | null = null;
/** The folder on the shell's files, once open. */
let files: FilesFolder | null = null;

/** The list as it stands, on whichever backend is open. */
function entriesNow(): TowerFileEntry[] {
  return files?.entries ?? open?.entries ?? [];
}

/**
 * Keep My Towers on the desktop shell's files from the next open on, or
 * keep it closed ("off"). The desktop build decides this at boot, before
 * anything opens the folder.
 */
export function useFolderFiles(source: GameStore | "off"): void {
  filesSource = source;
}
const listeners = new Set<() => void>();

async function loadIndex(db: IDBDatabase): Promise<TowerFileEntry[]> {
  const tx = db.transaction(META, "readonly");
  return readIndex(await done(tx.objectStore(META).get(INDEX)));
}

function changed(): void {
  for (const listener of listeners) listener();
}

/** A file to write, for {@link fileSpace.addOnce}. */
export interface NewTowerFile {
  readonly name: string;
  readonly kind: TowerFileKind;
  readonly bytes: Uint8Array;
  readonly modified: number;
}

function need(): Open {
  if (!open) throw new Error("The tower folder isn't open.");
  return open;
}

async function connect(factory: IDBFactory): Promise<boolean> {
  try {
    const req = factory.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BODIES)) db.createObjectStore(BODIES);
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
    };
    const db = await done(req);
    const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL);
    const o: Open = {
      db,
      entries: await loadIndex(db),
      channel,
      pending: Promise.resolve(),
      seen: new Map(),
      notify: changed,
    };
    open = o;
    // A window shown while the folder was still opening fills in now.
    changed();
    if (channel)
      channel.onmessage = () => {
        void loadIndex(db).then((entries) => {
          if (open !== o) return;
          o.entries = entries;
          changed();
        });
      };
    db.onversionchange = () => {
      if (open !== o) return;
      channel?.close();
      db.close();
      open = null;
      opening = null;
      changed();
    };
    return true;
  } catch {
    return false;
  }
}

/** Note `entry`'s write time as this tab's own, and answer it. */
function seen(o: Open, entry: TowerFileEntry): TowerFileEntry {
  o.seen.set(entry.id, entry.modified);
  return entry;
}

export const fileSpace = {
  /** Open the folder once; false when IndexedDB is missing or refuses (some
   *  private windows), and the folder stays closed. Never rejects. */
  open(factory?: IDBFactory): Promise<boolean> {
    if (open || files) return Promise.resolve(true);
    if (opening) return opening;
    if (filesSource === "off") return Promise.resolve(false);
    if (filesSource) {
      const attempt: Promise<boolean> = openFilesFolder(filesSource, changed).then(
        (folder) => {
          files = folder;
          changed();
          return true;
        },
        () => {
          if (opening === attempt) opening = null;
          return false;
        },
      );
      opening = attempt;
      return attempt;
    }
    const f = factory ?? (typeof indexedDB === "undefined" ? undefined : indexedDB);
    if (!f) return Promise.resolve(false);
    // A refusal (even one the factory throws at once) clears `opening` after
    // it is set, so the folder never looks as if it is still opening.
    const attempt: Promise<boolean> = connect(f).then((ok) => {
      if (!ok && opening === attempt) opening = null;
      return ok;
    });
    opening = attempt;
    return attempt;
  },
  isOpen(): boolean {
    return open !== null || files !== null;
  },
  /** Whether the folder is still opening (the first open on a device can
   *  take a moment on a phone). */
  isOpening(): boolean {
    return open === null && files === null && opening !== null;
  },
  /** Every file, newest first; empty while the folder is closed. */
  list(): TowerFileEntry[] {
    return [...entriesNow()].sort((a, b) => b.modified - a.modified);
  },
  /** The file called `name`, in any case. */
  find(name: string): TowerFileEntry | undefined {
    return entriesNow().find((e) => sameName(e.name, name));
  },
  get(id: string): TowerFileEntry | undefined {
    return entriesNow().find((e) => e.id === id);
  },
  /** How many files the folder holds and their bytes. */
  usage(): { count: number; bytes: number } {
    const entries = entriesNow();
    return { count: entries.length, bytes: entries.reduce((sum, e) => sum + e.size, 0) };
  },
  /** A file's bytes, or null when it is gone. Notes the write time read. */
  async read(id: string): Promise<Uint8Array | null> {
    if (files) return files.read(id);
    const o = need();
    const tx = o.db.transaction([META, BODIES], "readonly");
    const indexReq = tx.objectStore(META).get(INDEX);
    const bytes = await done(tx.objectStore(BODIES).get(id));
    const entry = readIndex(indexReq.result).find((e) => e.id === id);
    if (entry && bytes instanceof Uint8Array) o.seen.set(id, entry.modified);
    return bytes instanceof Uint8Array ? bytes : null;
  },
  /**
   * Write `bytes` as the file `name`. A file with that name (in any case) is
   * replaced, keeping its place; the caller asks the player first. With
   * `replace` false, a file of that name on disk (one another tab just made,
   * say) rejects with {@link FileNameTakenError} instead. Rejects with
   * {@link FileSpaceFullError} when the device has no room, and nothing
   * changes then.
   */
  save(
    name: string,
    kind: TowerFileKind,
    bytes: Uint8Array,
    modified = Date.now(),
    replace = true,
  ): Promise<TowerFileEntry> {
    const clean = cleanFileName(name);
    if (!clean) return Promise.reject(new Error("Type a name for the tower."));
    if (files) return files.save(clean, kind, bytes, modified, replace);
    const o = need();
    return update(o, (list) => planSave(list, clean, kind, bytes, modified, replace)).then((entry) => seen(o, entry));
  },
  /**
   * Add `bytes` as a new file, under `name` or, when that is taken, the first
   * free "name (2)" and up, so nothing is replaced. The name is picked from
   * the list as the write reads it.
   */
  add(name: string, kind: TowerFileKind, bytes: Uint8Array, modified = Date.now()): Promise<TowerFileEntry> {
    const clean = cleanFileName(name) || "Tower";
    if (files) return files.add(clean, kind, bytes, modified);
    const o = need();
    return update(o, (list) => planAdd(list, clean, kind, bytes, modified)).then((entry) => seen(o, entry));
  },
  /** Give file `id` a new name; rejects with {@link FileNameTakenError} when
   *  another file has it. */
  rename(id: string, name: string): Promise<TowerFileEntry> {
    const clean = cleanFileName(name);
    if (!clean) return Promise.reject(new Error("Type a name for the tower."));
    if (files) return files.rename(id, clean);
    const o = need();
    return update(o, (list) => planRename(list, id, clean));
  },
  /** A copy of file `id` beside it, named "Copy of …" (then "Copy (2) of …"
   *  and up) so it never replaces another file. */
  duplicate(id: string): Promise<TowerFileEntry> {
    if (files) return files.duplicate(id);
    const o = need();
    return update(o, (list, bytes) => planDuplicate(list, id, bytes), id);
  },
  /**
   * Write `bytes` over tower file `id`, keeping its name and place, and keep a
   * version of them when one is due (`fileVersions.ts`; `manual` for a save
   * by hand); the first write over a file also keeps what it held. With
   * `onlyNewer`, a file already written after `modified` (a save by hand
   * while an autosave packed) is left as it is. Rejects with
   * {@link FileGoneError} when there is no such tower file (deleted in another
   * tab), with {@link FileConflictError} when another tab wrote it since this
   * one last read or wrote it, and with {@link FileSpaceFullError} when the
   * device has no room for the file (and, on its first write, its original);
   * nothing changes then. A new version never costs the save: when it
   * doesn't fit, the file is written without it, but never without its
   * original.
   */
  overwrite(
    id: string,
    bytes: Uint8Array,
    modified = Date.now(),
    manual = false,
    onlyNewer = false,
  ): Promise<TowerFileEntry> {
    if (files) return files.overwrite({ id, bytes, modified, manual, onlyNewer });
    const o = need();
    return queue(o, async () => {
      try {
        return await writeOver(o, { id, bytes, modified, manual, onlyNewer }, true);
      } catch (err) {
        if (!(err instanceof FileSpaceFullError)) throw err;
        return writeOver(o, { id, bytes, modified, manual, onlyNewer }, false);
      }
    });
  },
  /** File `id`'s earlier versions, newest first. */
  async versions(id: string): Promise<TowerVersion[]> {
    if (files) return files.versions(id);
    const o = need();
    const tx = o.db.transaction(META, "readonly");
    return readVersions(await done(tx.objectStore(META).get(versionsKey(id)))).sort((a, b) => b.at - a.at);
  },
  /** A version's bytes, or null when it is gone. */
  async readVersion(key: string): Promise<Uint8Array | null> {
    if (files) return files.readVersion(key);
    const o = need();
    const tx = o.db.transaction(BODIES, "readonly");
    const bytes = await done(tx.objectStore(BODIES).get(key));
    return bytes instanceof Uint8Array ? bytes : null;
  },
  /** Delete file `id` and its versions. */
  remove(id: string): Promise<void> {
    if (files) return files.remove(id);
    const o = need();
    return queue(o, async () => {
      const tx = o.db.transaction([META, BODIES], "readwrite");
      const meta = tx.objectStore(META);
      const out: { entries: TowerFileEntry[] | null } = { entries: null };
      const indexReq = meta.get(INDEX);
      const versionsReq = meta.get(versionsKey(id));
      versionsReq.onsuccess = () => {
        for (const v of readVersions(versionsReq.result)) tx.objectStore(BODIES).delete(v.key);
        tx.objectStore(BODIES).delete(id);
        meta.delete(versionsKey(id));
        out.entries = readIndex(indexReq.result).filter((e) => e.id !== id);
        meta.put(out.entries, INDEX);
      };
      try {
        await committed(tx);
      } catch (err) {
        throw asWriteError(err);
      }
      if (out.entries) o.entries = out.entries;
      o.channel?.postMessage("changed");
      changed();
    });
  },
  /**
   * Add `files` (each under a free name) and set the flag `key`, all in one
   * transaction, unless the flag is set already. The flag and the list are
   * read inside that transaction, so two tabs doing this at once add the
   * files once. Resolves to how many files were added.
   */
  addOnce(key: string, adding: readonly NewTowerFile[]): Promise<number> {
    if (files) return files.addOnce(key, adding);
    const o = need();
    return queue(o, async () => {
      const tx = o.db.transaction([META, BODIES], "readwrite");
      const added: { entries: TowerFileEntry[] | null } = { entries: null };
      const meta = tx.objectStore(META);
      const flagReq = meta.get(key);
      flagReq.onsuccess = () => {
        if (flagReq.result === true) return;
        const indexReq = meta.get(INDEX);
        indexReq.onsuccess = () => {
          const list = readIndex(indexReq.result);
          for (const f of adding) {
            const entry: TowerFileEntry = {
              id: newId(),
              name: freeName(f.name, list),
              kind: f.kind,
              size: f.bytes.byteLength,
              modified: f.modified,
            };
            tx.objectStore(BODIES).put(f.bytes, entry.id);
            list.push(entry);
          }
          meta.put(list, INDEX);
          meta.put(true, key);
          added.entries = list;
        };
      };
      try {
        await committed(tx);
      } catch (err) {
        throw asWriteError(err);
      }
      if (!added.entries) return 0;
      o.entries = added.entries;
      o.channel?.postMessage("changed");
      changed();
      return adding.length;
    });
  },
  /** A small flag kept with the folder (the one-time slot copy's). */
  async flag(key: string): Promise<boolean> {
    if (files) return files.flag(key);
    const o = need();
    const tx = o.db.transaction(META, "readonly");
    return (await done(tx.objectStore(META).get(key))) === true;
  },
  setFlag(key: string): Promise<void> {
    if (files) return files.addOnce(key, []).then(() => undefined);
    const o = need();
    return queue(o, async () => {
      const tx = o.db.transaction(META, "readwrite");
      tx.objectStore(META).put(true, key);
      await committed(tx);
    });
  },
  /** Hear every change to the list, this tab's or another's; returns the
   *  unsubscribe. */
  onChange(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

/** Close the IndexedDB folder and forget it, keeping its listeners (the
 *  desktop build's move reads it once and lets it go). */
export function closeFileSpace(): void {
  open?.channel?.close();
  open?.db.close();
  open = null;
  opening = null;
}

/** Settles once every write My Towers has queued on the shell's files has. */
export function folderSettled(): Promise<void> {
  return files ? files.idle() : Promise.resolve();
}

/** Close the folder, for tests. */
export function closeFileSpaceForTests(): void {
  open?.channel?.close();
  open?.db.close();
  open = null;
  opening = null;
  files = null;
  filesSource = null;
  listeners.clear();
}
