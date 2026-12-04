import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryAdapter, memoryStore, StorageUnavailableError, type GameStore } from "@verticopolis/storage";
import { FakeIndexedDb } from "../tests/fakeIndexedDb";
import { chooseDesktopSaves, MOVED_KEY, MOVED_LOCAL, openDesktopSaves } from "./desktopSaves";
import { closeFileSpaceForTests, fileSpace, folderSettled } from "./fileSpace";
import { SLOTS_COPIED } from "./fileSpaceDb";
import { VERSION_GAP_MS } from "./fileVersions";
import { STORE_MAGIC, toBase64 } from "./saveCompression";
import { decodeSaveValue } from "./saveFileCodec";
import { SAVE_STORE_KEYS } from "./SaveGame";
import { closeSaveStoreForTests, openSaveStore, saveStore, type OpenOptions } from "./saveStore";

const AUTO = "verticopolis-save";
const SLOT_1 = "simtower-clone-slot-1";
const SLOT_3 = "simtower-clone-slot-3";
const STASH = "simtower-clone-unreadable";

const towerFile = (path: string) => new Uint8Array(readFileSync(new URL(path, import.meta.url)));
/** The stored value (`VCZ1:` and base64) a game-written text `.vctower` holds. */
const storedValueOf = (file: Uint8Array) => STORE_MAGIC + new TextDecoder().decode(file.subarray(9)).trim();

const LARGE = towerFile("../tests/perfCompare/towers/large.vctower");
const WINNING = towerFile("../tests/goldens/card-text/classic-winning-tower.vctower");
const MODERN = towerFile("../tests/goldens/card-text/modern-lobby-distance.vctower");

/** An adapter whose puts fail from the `failAt`th on, as a shell cut off mid-move. */
class FailingAdapter extends MemoryAdapter {
  puts = 0;
  failAt = Infinity;
  override put(key: string, value: Uint8Array, rotate: boolean, ifCurrent?: string): Promise<boolean> {
    this.puts++;
    if (this.puts >= this.failAt) return Promise.reject(new Error("cut off"));
    return super.put(key, value, rotate, ifCurrent);
  }
}

/** A shell that does not answer. */
const noShell = (): GameStore => {
  const s = memoryStore();
  return { ...s, read: () => Promise.reject(new StorageUnavailableError()), close: () => Promise.resolve() };
};

let fake: FakeIndexedDb;
let adapter: FailingAdapter;
let store: GameStore;
let opts: OpenOptions;
/** Each launch opens its own store on the shell's one folder (`adapter`); `store` reads it. */
let shell: () => GameStore;
const deps = () => ({ openStore: shell, factory: fake.asFactory(), now: () => 42 });

/** The player's saves in the browser, as a build before this one left them. */
async function seedBrowser(): Promise<{ towerId: string; tdtId: string }> {
  expect(await openSaveStore(SAVE_STORE_KEYS, opts)).toBe(true);
  saveStore.set(AUTO, storedValueOf(LARGE));
  saveStore.set(SLOT_1, storedValueOf(WINNING));
  saveStore.set(STASH, '{"not":"a tower"}');
  await saveStore.settled();
  closeSaveStoreForTests();
  expect(await fileSpace.open(fake.asFactory())).toBe(true);
  const tower = await fileSpace.add("Harmony Tower", "tower", MODERN, 1000);
  await fileSpace.overwrite(tower.id, WINNING, 1000 + VERSION_GAP_MS);
  const tdt = await fileSpace.add("TOWER1", "tdt", new Uint8Array([1, 2, 3, 4]), 500);
  await fileSpace.addOnce(SLOTS_COPIED, []);
  closeFileSpaceForTests();
  return { towerId: tower.id, tdtId: tdt.id };
}

const same = (a: Uint8Array | null, b: Uint8Array) => a !== null && Buffer.from(a).equals(Buffer.from(b));

beforeEach(() => {
  localStorage.clear();
  fake = new FakeIndexedDb();
  adapter = new FailingAdapter();
  store = memoryStore({}, adapter);
  shell = () => memoryStore({}, adapter);
  opts = { factory: fake.asFactory(), savedAt: () => undefined };
});

afterEach(() => {
  closeSaveStoreForTests();
  closeFileSpaceForTests();
});

describe("chooseDesktopSaves", () => {
  it("keeps the saves in the browser when the shell keeps no files, and touches nothing", async () => {
    shell = noShell;
    expect(await chooseDesktopSaves(SAVE_STORE_KEYS, opts, deps())).toEqual({ where: "browser" });
    expect(localStorage.getItem(MOVED_LOCAL)).toBeNull();
  });

  it("turns saving to files off, rather than show the browser's older copies, once the saves were moved", async () => {
    localStorage.setItem(MOVED_LOCAL, "1");
    shell = noShell;
    expect(await chooseDesktopSaves(SAVE_STORE_KEYS, opts, deps())).toEqual({ where: "off" });
  });

  it("moves real saves and every My Towers file in, byte for byte, and marks the move", async () => {
    const { towerId, tdtId } = await seedBrowser();
    const choice = await chooseDesktopSaves(SAVE_STORE_KEYS, opts, deps());
    expect(choice.where).toBe("files");
    expect(decodeSaveValue((await store.read("saves/autosave.vctower"))!)).toBe(storedValueOf(LARGE));
    expect(decodeSaveValue((await store.read("saves/slot-1.vctower"))!)).toBe(storedValueOf(WINNING));
    expect(new TextDecoder().decode((await store.read("saves/unreadable.dat"))!)).toBe('{"not":"a tower"}');
    expect(await store.read("saves/slot-2.vctower")).toBeNull();
    expect(same(await store.read(`towers/${towerId}.vctower`), WINNING)).toBe(true);
    expect(same(await store.read(`towers/${tdtId}.tdt`), new Uint8Array([1, 2, 3, 4]))).toBe(true);
    const versions = JSON.parse(new TextDecoder().decode((await store.read(`versions/${towerId}/list.json`))!));
    const original = versions.find((v: { original?: true }) => v.original);
    const [, , rest] = original.key.split(":");
    expect(same(await store.read(`versions/${towerId}/${rest}.vctower`), MODERN)).toBe(true);
    expect(JSON.parse(new TextDecoder().decode((await store.read(MOVED_KEY))!))).toEqual({ from: "browser", at: 42 });
    expect(localStorage.getItem(MOVED_LOCAL)).toBe("1");
  });

  it("leaves the browser's saves and the localStorage mirror exactly as they were", async () => {
    const { towerId } = await seedBrowser();
    await chooseDesktopSaves(SAVE_STORE_KEYS, opts, deps());
    expect(localStorage.getItem(AUTO)).toBe(storedValueOf(LARGE));
    expect(await openSaveStore(SAVE_STORE_KEYS, opts)).toBe(true);
    expect(saveStore.backend()).toBe("indexedDB");
    expect(saveStore.get(SLOT_1)).toBe(storedValueOf(WINNING));
    closeSaveStoreForTests();
    expect(await fileSpace.open(fake.asFactory())).toBe(true);
    expect(same(await fileSpace.read(towerId), WINNING)).toBe(true);
  });

  it("moves nothing twice: the next launch goes straight to the files", async () => {
    await seedBrowser();
    await chooseDesktopSaves(SAVE_STORE_KEYS, opts, deps());
    const puts = adapter.puts;
    expect((await chooseDesktopSaves(SAVE_STORE_KEYS, opts, deps())).where).toBe("files");
    expect(adapter.puts).toBe(puts);
  });

  it("plays on the browser after a move cut short, and finishes the move on the next launch", async () => {
    await seedBrowser();
    adapter.failAt = 5;
    expect((await chooseDesktopSaves(SAVE_STORE_KEYS, opts, deps())).where).toBe("browser");
    expect(await store.read(MOVED_KEY)).toBeNull();
    expect(localStorage.getItem(MOVED_LOCAL)).toBeNull();
    // The browser's store opens as usual after the failed move.
    expect(await openSaveStore(SAVE_STORE_KEYS, opts)).toBe(true);
    saveStore.set(SLOT_3, storedValueOf(MODERN));
    await saveStore.settled();
    closeSaveStoreForTests();
    adapter.failAt = Infinity;
    expect((await chooseDesktopSaves(SAVE_STORE_KEYS, opts, deps())).where).toBe("files");
    expect(decodeSaveValue((await store.read("saves/slot-3.vctower"))!)).toBe(storedValueOf(MODERN));
  });

  it("keeps a tower file a move cut short left behind, even for a tower since deleted", async () => {
    const { tdtId } = await seedBrowser();
    // Cut off after both towers' bodies, before the list and the marker.
    adapter.failAt = 9;
    expect((await chooseDesktopSaves(SAVE_STORE_KEYS, opts, deps())).where).toBe("browser");
    expect(await store.read(MOVED_KEY)).toBeNull();
    expect(await store.read("towers/index.json")).toBeNull();
    expect(await store.read(`towers/${tdtId}.tdt`)).not.toBeNull();
    expect(await fileSpace.open(fake.asFactory())).toBe(true);
    await fileSpace.remove(tdtId);
    closeFileSpaceForTests();
    adapter.failAt = Infinity;
    expect((await chooseDesktopSaves(SAVE_STORE_KEYS, opts, deps())).where).toBe("files");
    // The move removes no file: the body stays, and My Towers lists it as recovered.
    expect(same(await store.read(`towers/${tdtId}.tdt`), new Uint8Array([1, 2, 3, 4]))).toBe(true);
  });

  it("takes a save the browser holds newer than a file a move cut short wrote, and keeps a newer file", async () => {
    await seedBrowser();
    adapter.failAt = 3;
    const times: Record<string, number> = { "t2:": 2, "t3:": 3 };
    const withTimes = { ...opts, savedAt: (v: string) => times[v.slice(0, 3)] ?? 1 };
    expect((await chooseDesktopSaves(SAVE_STORE_KEYS, withTimes, deps())).where).toBe("browser");
    expect(decodeSaveValue((await store.read("saves/autosave.vctower"))!)).toBe(storedValueOf(LARGE));
    // Played on the browser since: a newer autosave there, and a newer slot 1 in the files.
    expect(await openSaveStore(SAVE_STORE_KEYS, withTimes)).toBe(true);
    saveStore.set(AUTO, "t2:played since");
    await saveStore.settled();
    closeSaveStoreForTests();
    adapter.failAt = Infinity;
    await store.write("saves/slot-1.vctower", new TextEncoder().encode("t3:newer in the files"));
    expect((await chooseDesktopSaves(SAVE_STORE_KEYS, withTimes, deps())).where).toBe("files");
    expect(new TextDecoder().decode((await store.read("saves/autosave.vctower"))!)).toBe("t2:played since");
    expect(new TextDecoder().decode((await store.read("saves/slot-1.vctower"))!)).toBe("t3:newer in the files");
  });

  it("gives up on a shell that never answers its first read, and plays on the browser", async () => {
    const silent = memoryStore();
    shell = () => ({ ...silent, read: () => new Promise<never>(() => {}), close: () => Promise.resolve() });
    expect(await chooseDesktopSaves(SAVE_STORE_KEYS, opts, { ...deps(), timeoutMs: 10 })).toEqual({ where: "browser" });
  });

  it("gives up on a shell that answers the marker and then stalls, and keeps the browser's copies hidden", async () => {
    localStorage.setItem(MOVED_LOCAL, "1");
    const stalls = memoryStore();
    const read = vi.fn((key: string) => (key === MOVED_KEY ? Promise.resolve(null) : new Promise<never>(() => {})));
    shell = () => ({ ...stalls, read, close: () => Promise.resolve() });
    expect(await chooseDesktopSaves(SAVE_STORE_KEYS, opts, { ...deps(), timeoutMs: 10 })).toEqual({ where: "off" });
    expect(read.mock.calls.map(([key]) => key)).toEqual([MOVED_KEY, "towers/index.json"]);
  });
});

describe("files already in use", () => {
  const AFTER = new Uint8Array([7, 7, 7]);
  /** Move in, then play on the files: a new tower, and a newer autosave. */
  async function moveAndPlay(): Promise<string> {
    await seedBrowser();
    const times = { ...opts, savedAt: (v: string) => (v.startsWith("t9:") ? 9 : 1) };
    expect(await openDesktopSaves(SAVE_STORE_KEYS, times, deps())).toBe(true);
    saveStore.set(AUTO, "t9:played on the files");
    await saveStore.settled();
    expect(await fileSpace.open()).toBe(true);
    const made = await fileSpace.add("Made after the move", "tower", AFTER, 5000);
    await folderSettled();
    closeSaveStoreForTests();
    closeFileSpaceForTests();
    return made.id;
  }
  const times = () => ({ ...opts, savedAt: (v: string) => (v.startsWith("t9:") ? 9 : 1) });

  it("keeps every save file when localStorage is wiped, and fills the mirror again from them", async () => {
    await moveAndPlay();
    const files = (await store.keys("saves/")).sort();
    localStorage.clear();
    expect(await openDesktopSaves(SAVE_STORE_KEYS, times(), deps())).toBe(true);
    await saveStore.settled();
    expect((await store.keys("saves/")).sort()).toEqual(files);
    expect(saveStore.get(AUTO)).toBe("t9:played on the files");
    expect(saveStore.get(SLOT_1)).toBe(storedValueOf(WINNING));
    expect(localStorage.getItem(AUTO)).toBe("t9:played on the files");
    expect(localStorage.getItem(MOVED_LOCAL)).toBe("1");
  });

  it("never moves again when moved.json is lost but localStorage says the saves moved, and writes it back", async () => {
    const madeId = await moveAndPlay();
    const towers = (await store.keys("towers/")).sort();
    await store.remove(MOVED_KEY);
    const puts = adapter.puts;
    expect(await openDesktopSaves(SAVE_STORE_KEYS, times(), deps())).toBe(true);
    expect(adapter.puts).toBe(puts + 1);
    expect(JSON.parse(new TextDecoder().decode((await store.read(MOVED_KEY))!))).toEqual({ from: "files", at: 42 });
    expect((await store.keys("towers/")).sort()).toEqual(towers);
    expect(await fileSpace.open()).toBe(true);
    expect(same(await fileSpace.read(madeId), AFTER)).toBe(true);
    expect(saveStore.get(AUTO)).toBe("t9:played on the files");
  });

  it("fills cleared files again from the browser and the mirror, though localStorage says the saves moved", async () => {
    await moveAndPlay();
    for (const key of await store.keys("")) await store.remove(key);
    expect(await openDesktopSaves(SAVE_STORE_KEYS, times(), deps())).toBe(true);
    expect(saveStore.get(AUTO)).toBe("t9:played on the files");
    expect(new TextDecoder().decode((await store.read("saves/autosave.vctower"))!)).toBe("t9:played on the files");
    expect(await fileSpace.open()).toBe(true);
    expect(
      fileSpace
        .list()
        .map((e) => e.name)
        .sort(),
    ).toEqual(["Harmony Tower", "TOWER1"]);
    expect(await store.read(MOVED_KEY)).not.toBeNull();
  });

  it("loses nothing when both markers are lost: the move runs again and keeps the newer files", async () => {
    const madeId = await moveAndPlay();
    const towers = (await store.keys("towers/")).sort();
    await store.remove(MOVED_KEY);
    localStorage.clear();
    expect(await openDesktopSaves(SAVE_STORE_KEYS, times(), deps())).toBe(true);
    expect((await store.keys("towers/")).sort()).toEqual(towers);
    expect(await fileSpace.open()).toBe(true);
    expect(
      fileSpace
        .list()
        .map((e) => e.name)
        .sort(),
    ).toEqual(["Harmony Tower", "Made after the move", "TOWER1"]);
    expect(same(await fileSpace.read(madeId), AFTER)).toBe(true);
    expect(saveStore.get(AUTO)).toBe("t9:played on the files");
    expect(new TextDecoder().decode((await store.read("saves/autosave.vctower"))!)).toBe("t9:played on the files");
  });

  it("gives a browser tower whose name the files already use a free name", async () => {
    await moveAndPlay();
    await store.remove(MOVED_KEY);
    localStorage.clear();
    expect(await fileSpace.open(fake.asFactory())).toBe(true);
    const other = await fileSpace.add("Made after the move", "tower", new Uint8Array([5]), 6000);
    closeFileSpaceForTests();
    expect(await openDesktopSaves(SAVE_STORE_KEYS, times(), deps())).toBe(true);
    expect(await fileSpace.open()).toBe(true);
    expect(fileSpace.list().map((e) => e.name)).toContain("Made after the move (2)");
    expect(same(await fileSpace.read(other.id), new Uint8Array([5]))).toBe(true);
  });
});

describe("openDesktopSaves", () => {
  it("opens the saves and My Towers on the files, and writes each save as a tower file and the mirror", async () => {
    const { towerId } = await seedBrowser();
    expect(await openDesktopSaves(SAVE_STORE_KEYS, opts, deps())).toBe(true);
    expect(saveStore.backend()).toBe("files");
    expect(saveStore.get(AUTO)).toBe(storedValueOf(LARGE));
    expect(await fileSpace.open()).toBe(true);
    expect(fileSpace.list().map((e) => e.name)).toEqual(["Harmony Tower", "TOWER1"]);
    expect(same(await fileSpace.read(towerId), WINNING)).toBe(true);

    const next = STORE_MAGIC + toBase64(new Uint8Array([9, 8, 7]));
    saveStore.set(AUTO, next);
    await saveStore.settled();
    expect([...(await store.read("saves/autosave.vctower"))!.subarray(9)]).toEqual([9, 8, 7]);
    expect(localStorage.getItem(AUTO)).toBe(next);
    // The value it replaced is the file's backup.
    expect(decodeSaveValue((await store.readBackup("saves/autosave.vctower"))!)).toBe(storedValueOf(LARGE));
  });

  it("takes the mirror's newer save over the file's at boot, as the browser's store does", async () => {
    await seedBrowser();
    await chooseDesktopSaves(SAVE_STORE_KEYS, opts, deps());
    closeFileSpaceForTests();
    localStorage.setItem(AUTO, "t2:newer");
    const withTimes = { ...opts, savedAt: (v: string) => (v.startsWith("t2:") ? 2 : 1) };
    expect(await openDesktopSaves(SAVE_STORE_KEYS, withTimes, deps())).toBe(true);
    expect(saveStore.get(AUTO)).toBe("t2:newer");
    expect(new TextDecoder().decode((await store.read("saves/autosave.vctower"))!)).toBe("t2:newer");
  });

  it("plays on the localStorage mirror with My Towers closed when saving to files is off", async () => {
    localStorage.setItem(MOVED_LOCAL, "1");
    localStorage.setItem(SLOT_1, "t1:slot");
    shell = noShell;
    expect(await openDesktopSaves(SAVE_STORE_KEYS, opts, deps())).toBe(false);
    expect(saveStore.backend()).toBe("localStorage");
    expect(saveStore.get(SLOT_1)).toBe("t1:slot");
    expect(await fileSpace.open(fake.asFactory())).toBe(false);
  });
});
