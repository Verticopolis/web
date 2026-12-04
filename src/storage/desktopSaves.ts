/**
 * Where the desktop build keeps its saves. A desktop shell that keeps files
 * for the game answers the storage package's route on the game's own host
 * (`@verticopolis/storage/shell`), and then every save and My Towers live in
 * files in the shell's data folder, one per save and one per tower. A shell
 * that does not answer (an older shell, a phone) leaves the saves in the
 * browser's storage, as on the website. The website never runs this file.
 *
 * The first time the route answers, the saves the browser's storage holds
 * are moved in: every save as the game would load it (the newer of IndexedDB
 * and its localStorage mirror), and every My Towers file with its versions,
 * each one read back and compared. Only then does a marker (`moved.json`)
 * say the files are the saves; a move cut short is started over at the next
 * launch, and the game plays on the browser's storage until one finishes.
 * The browser's storage is left as it was, and the localStorage mirror keeps
 * being written, so an older build still finds the slots and the autosave.
 *
 * After the move, a launch whose route does not answer turns saving to files
 * off rather than fall back to the browser's older copies: the saves play on
 * the localStorage mirror (which holds every save as of the last write) and
 * My Towers stays closed.
 */

import { StorageUnavailableError, type GameStore } from "@verticopolis/storage";
import { openShellStore } from "@verticopolis/storage/shell";
import { closeFileSpace, fileSpace, folderSettled, useFolderFiles } from "./fileSpace";
import { SLOTS_COPIED } from "./fileSpaceDb";
import { moveFolderIn, type FolderSnapshot } from "./fileSpaceFiles";
import type { TowerVersion } from "./fileVersions";
import { decodeSaveValue, encodeSaveValue, saveFileKey, SaveFileFormError } from "./saveFileCodec";
import {
  closeSaveStore,
  openSaveStore,
  saveStore,
  type OpenOptions,
  type SaveFiles,
  type SaveStoreKeys,
} from "./saveStore";

/** The file that says the saves were moved in and the files are theirs. */
export const MOVED_KEY = "moved.json";
/** The localStorage key that says the same, for a launch whose route is gone. */
export const MOVED_LOCAL = "vc.savesInFiles";

/** Where this launch keeps the saves. */
export type DesktopSaves = "files" | "browser" | "off";

const closeHooks = new Set<() => void>();

/** Run `hook` (the game's save on hiding) when the shell is about to close
 *  the game, before the last writes drain. Returns the unsubscribe. */
export function onDesktopClose(hook: () => void): () => void {
  closeHooks.add(hook);
  return () => closeHooks.delete(hook);
}

/** The shell's close hook: the game's last save, then every write it queued. */
async function beforeClose(): Promise<void> {
  for (const hook of closeHooks) hook();
  await Promise.all([saveStore.settled().catch(() => undefined), folderSettled()]);
}

function localMarker(): boolean {
  try {
    return localStorage.getItem(MOVED_LOCAL) === "1";
  } catch {
    return false;
  }
}

function setLocalMarker(): void {
  try {
    localStorage.setItem(MOVED_LOCAL, "1");
  } catch {
    /* the marker in the files still says so whenever the route answers */
  }
}

function sameBytes(a: Uint8Array | null, b: Uint8Array): boolean {
  return a !== null && a.length === b.length && a.every((v, i) => v === b[i]);
}

/** Every save as the game would load it now, read through the browser's store. */
async function browserSaves(keys: SaveStoreKeys, opts: OpenOptions): Promise<Map<string, string>> {
  await openSaveStore(keys, { ...opts, files: undefined });
  const values = new Map<string, string>();
  for (const key of keys.managed) {
    const value = saveStore.get(key);
    if (value !== null) values.set(key, value);
  }
  closeSaveStore();
  return values;
}

/** Everything My Towers holds in the browser, or null when it will not open. */
async function browserFolder(factory?: IDBFactory): Promise<FolderSnapshot | null> {
  if (!(await fileSpace.open(factory))) return null;
  try {
    const entries = fileSpace.list();
    const bodies = new Map<string, Uint8Array>();
    const versions = new Map<string, TowerVersion[]>();
    const versionBodies = new Map<string, Uint8Array>();
    for (const e of entries) {
      const bytes = await fileSpace.read(e.id);
      if (bytes) bodies.set(e.id, bytes);
      const kept = await fileSpace.versions(e.id);
      if (kept.length) versions.set(e.id, kept);
      for (const v of kept) {
        const vb = await fileSpace.readVersion(v.key);
        if (vb) versionBodies.set(v.key, vb);
      }
    }
    const flags = (await fileSpace.flag(SLOTS_COPIED)) ? [SLOTS_COPIED] : [];
    return { entries, bodies, versions, versionBodies, flags };
  } finally {
    closeFileSpace();
  }
}

/** Write every save into its file, read each back, and clear the file of a save there is none of. */
async function moveSavesIn(store: GameStore, keys: SaveStoreKeys, values: Map<string, string>): Promise<void> {
  for (const key of keys.managed) {
    const file = saveFileKey(key);
    if (file === null) throw new Error("A save has no file to go to.");
    const value = values.get(key);
    if (value === undefined) {
      await store.remove(file);
      continue;
    }
    const bytes = encodeSaveValue(value);
    await store.write(file, bytes);
    const back = await store.read(file);
    if (!sameBytes(back, bytes) || decodeSaveValue(back!) !== value)
      throw new Error("A save did not read back the same.");
  }
}

/** The save store's backend on the shell's files: one file per save
 *  (`saveFileCodec.ts`). The store is this module's, which closes it. */
export function saveFiles(store: GameStore): SaveFiles {
  return {
    async readAll(keys) {
      const values = new Map<string, string>();
      for (const key of keys) {
        const file = saveFileKey(key);
        const bytes = file === null ? null : await store.read(file);
        // A file whose bytes are not a stored value is left out, as a
        // database row that is not one is.
        const value = bytes === null ? null : decodeSaveValue(bytes);
        if (value !== null) values.set(key, value);
      }
      return values;
    },
    async write(entries) {
      for (const [key, value, packed] of entries) {
        const file = saveFileKey(key);
        if (file === null) throw new SaveFileFormError();
        if (value === null) await store.remove(file);
        else await store.write(file, encodeSaveValue(value, packed));
      }
    },
    close() {},
  };
}

/** What {@link chooseDesktopSaves} needs; tests pass their own. */
export interface DesktopDeps {
  readonly openStore?: () => GameStore;
  readonly factory?: IDBFactory;
  readonly now?: () => number;
}

/**
 * Pick where this launch keeps the saves, moving them into files the first
 * time the shell keeps files. Answers the store when it is files. Never
 * rejects: anything that goes wrong before the move is marked leaves the
 * saves in the browser's storage for this launch.
 */
export async function chooseDesktopSaves(
  keys: SaveStoreKeys,
  opts: OpenOptions,
  deps: DesktopDeps = {},
): Promise<{ where: DesktopSaves; store?: GameStore }> {
  const store = (deps.openStore ?? (() => openShellStore({ beforeClose })))();
  let marker: Uint8Array | null;
  try {
    marker = await store.read(MOVED_KEY);
  } catch (err) {
    void store.close();
    // Only "no answer" means the shell keeps no files; any other refusal is
    // read the same way, so a broken route never shows the browser's copies
    // of saves that live in files.
    void err;
    return { where: localMarker() ? "off" : "browser" };
  }
  if (marker) {
    setLocalMarker();
    return { where: "files", store };
  }
  try {
    const folder = await browserFolder(deps.factory);
    if (!folder) throw new StorageUnavailableError();
    const values = await browserSaves(keys, opts);
    await moveSavesIn(store, keys, values);
    await moveFolderIn(store, folder);
    const at = (deps.now ?? Date.now)();
    await store.write(MOVED_KEY, new TextEncoder().encode(JSON.stringify({ from: "browser", at })));
    setLocalMarker();
    return { where: "files", store };
  } catch {
    closeFileSpace();
    closeSaveStore();
    void store.close();
    return { where: "browser" };
  }
}

/**
 * The desktop build's `openSaves`: choose where the saves live (above), and
 * open the save store and My Towers there. Resolves as `openSaveStore` does.
 */
export async function openDesktopSaves(
  keys: SaveStoreKeys,
  opts: OpenOptions,
  deps: DesktopDeps = { factory: opts.factory },
): Promise<boolean> {
  const { where, store } = await chooseDesktopSaves(keys, opts, deps);
  if (where === "off") {
    useFolderFiles("off");
    return false;
  }
  if (where === "browser") return openSaveStore(keys, opts);
  useFolderFiles(store!);
  return openSaveStore(keys, { ...opts, files: saveFiles(store!) });
}
