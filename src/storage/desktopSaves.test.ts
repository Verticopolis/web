import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MemoryAdapter, memoryStore, StorageUnavailableError, type GameStore } from "@verticopolis/storage";
import { FakeIndexedDb } from "../tests/fakeIndexedDb";
import { chooseDesktopSaves, MOVED_KEY, MOVED_LOCAL, openDesktopSaves } from "./desktopSaves";
import { closeFileSpaceForTests, fileSpace } from "./fileSpace";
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

  it("clears tower files a move cut short left behind for a tower since deleted", async () => {
    const { tdtId } = await seedBrowser();
    // Cut off after both towers' bodies, before the list and the marker.
    adapter.failAt = 8;
    expect((await chooseDesktopSaves(SAVE_STORE_KEYS, opts, deps())).where).toBe("browser");
    expect(await store.read(MOVED_KEY)).toBeNull();
    expect(await store.read(`towers/${tdtId}.tdt`)).not.toBeNull();
    expect(await fileSpace.open(fake.asFactory())).toBe(true);
    await fileSpace.remove(tdtId);
    closeFileSpaceForTests();
    adapter.failAt = Infinity;
    await chooseDesktopSaves(SAVE_STORE_KEYS, opts, deps());
    expect(await store.read(`towers/${tdtId}.tdt`)).toBeNull();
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
