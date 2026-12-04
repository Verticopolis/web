import { afterEach, describe, expect, it } from "vitest";
import { MemoryAdapter, memoryStore, StorageFullError, type GameStore } from "@verticopolis/storage";
import {
  closeFileSpaceForTests,
  FileNameTakenError,
  FileSpaceFullError,
  fileSpace,
  folderSettled,
  useFolderFiles,
} from "./fileSpace";
import { RECOVERED_NAME } from "./fileSpaceFiles";
import { VERSION_GAP_MS } from "./fileVersions";

const bytes = (...values: number[]) => new Uint8Array(values);
const text = (b: Uint8Array | null) => (b ? new TextDecoder().decode(b) : null);

/** An adapter whose puts fail from the `failAt`th on, as a disk that fills or a shell cut off. */
class FailingAdapter extends MemoryAdapter {
  puts = 0;
  failAt = Infinity;
  failKey: (key: string) => boolean = () => false;
  error: () => Error = () => new Error("cut off");
  override put(key: string, value: Uint8Array, rotate: boolean, ifCurrent?: string): Promise<boolean> {
    this.puts++;
    if (this.puts >= this.failAt || this.failKey(key)) return Promise.reject(this.error());
    return super.put(key, value, rotate, ifCurrent);
  }
}

let adapter: FailingAdapter;
let store: GameStore;

const openOn = async (s: GameStore) => {
  closeFileSpaceForTests();
  useFolderFiles(s);
  return fileSpace.open();
};

const fresh = () => {
  adapter = new FailingAdapter();
  store = memoryStore({}, adapter);
  return openOn(store);
};

afterEach(() => closeFileSpaceForTests());

describe("My Towers on the shell's files", () => {
  it("opens empty, and keeps each tower as its own file with the list beside it", async () => {
    expect(await fresh()).toBe(true);
    expect(fileSpace.isOpen()).toBe(true);
    expect(fileSpace.list()).toEqual([]);
    const tower = await fileSpace.add("Harmony", "tower", bytes(1, 2, 3), 10);
    const tdt = await fileSpace.add("TOWER1", "tdt", bytes(9), 20);
    expect([...(await store.read(`towers/${tower.id}.vctower`))!]).toEqual([1, 2, 3]);
    expect([...(await store.read(`towers/${tdt.id}.tdt`))!]).toEqual([9]);
    expect(JSON.parse(text(await store.read("towers/index.json"))!)).toEqual([tower, tdt]);
    expect([...(await fileSpace.read(tower.id))!]).toEqual([1, 2, 3]);
  });

  it("reads the same towers back after the window opens again", async () => {
    await fresh();
    const a = await fileSpace.add("A", "tower", bytes(1), 1);
    await fileSpace.rename(a.id, "Alpha");
    const copy = await fileSpace.duplicate(a.id);
    await openOn(store);
    expect(fileSpace.list().map((e) => e.name)).toEqual([copy.name, "Alpha"]);
    expect([...(await fileSpace.read(copy.id))!]).toEqual([1]);
  });

  it("replaces a tower of the same name, or refuses when asked not to", async () => {
    await fresh();
    const first = await fileSpace.save("Same", "tower", bytes(1), 1);
    const again = await fileSpace.save("same", "tower", bytes(2), 2);
    expect(again.id).toBe(first.id);
    expect([...(await fileSpace.read(first.id))!]).toEqual([2]);
    await expect(fileSpace.save("SAME", "tower", bytes(3), 3, false)).rejects.toBeInstanceOf(FileNameTakenError);
    expect([...(await fileSpace.read(first.id))!]).toEqual([2]);
  });

  it("moves a tower's bytes to the file of its new kind, and drops the old one", async () => {
    await fresh();
    const t = await fileSpace.save("Mixed", "tower", bytes(1), 1);
    await fileSpace.save("Mixed", "tdt", bytes(2), 2);
    expect(await store.read(`towers/${t.id}.vctower`)).toBeNull();
    expect([...(await store.read(`towers/${t.id}.tdt`))!]).toEqual([2]);
  });

  it("keeps a tower's original and its versions on overwrite, as files", async () => {
    await fresh();
    const t = await fileSpace.add("V", "tower", bytes(1), 1000);
    await fileSpace.overwrite(t.id, bytes(2), 2000);
    await fileSpace.overwrite(t.id, bytes(3), 2000 + VERSION_GAP_MS, true);
    const versions = await fileSpace.versions(t.id);
    expect(versions.map((v) => [v.original ?? false, v.manual ?? false])).toEqual([
      [false, true],
      [false, false],
      [true, false],
    ]);
    const original = versions.find((v) => v.original)!;
    expect([...(await fileSpace.readVersion(original.key))!]).toEqual([1]);
    expect(await store.keys(`versions/${t.id}/`)).toContain(`versions/${t.id}/list.json`);
    expect([...(await fileSpace.read(t.id))!]).toEqual([3]);
  });

  it("leaves a tower written after the autosave began as it is", async () => {
    await fresh();
    const t = await fileSpace.add("N", "tower", bytes(1), 5000);
    const kept = await fileSpace.overwrite(t.id, bytes(2), 4000, false, true);
    expect(kept.modified).toBe(5000);
    expect([...(await fileSpace.read(t.id))!]).toEqual([1]);
  });

  it("deletes a tower with its versions", async () => {
    await fresh();
    const t = await fileSpace.add("Gone", "tower", bytes(1), 1);
    await fileSpace.overwrite(t.id, bytes(2), 2);
    await fileSpace.remove(t.id);
    expect(fileSpace.list()).toEqual([]);
    expect(await store.keys("towers/")).toEqual(["towers/index.json"]);
    expect(await store.keys("versions/")).toEqual([]);
  });

  it("adds the slot copies once, and keeps the flag", async () => {
    await fresh();
    const files = [{ name: "Slot 1", kind: "tower" as const, bytes: bytes(1), modified: 1 }];
    expect(await fileSpace.addOnce("slotsCopied", files)).toBe(1);
    expect(await fileSpace.addOnce("slotsCopied", files)).toBe(0);
    await openOn(store);
    expect(await fileSpace.flag("slotsCopied")).toBe(true);
    expect(fileSpace.list()).toHaveLength(1);
  });

  it("names a full disk as the player's reason, and keeps the save without a version when only that fits", async () => {
    await fresh();
    const t = await fileSpace.add("Full", "tower", bytes(1), 1000);
    await fileSpace.overwrite(t.id, bytes(2), 1000 + VERSION_GAP_MS);
    adapter.error = () => new StorageFullError();
    adapter.failAt = adapter.puts + 1;
    await expect(fileSpace.add("New", "tower", bytes(5), 1)).rejects.toBeInstanceOf(FileSpaceFullError);
    expect(fileSpace.list().map((e) => e.name)).toEqual(["Full"]);
    // Only the new version does not fit: the save lands without it.
    adapter.failAt = Infinity;
    adapter.failKey = (key) => key.startsWith("versions/");
    const before = await fileSpace.versions(t.id);
    const saved = await fileSpace.overwrite(t.id, bytes(3), 1000 + 3 * VERSION_GAP_MS);
    expect(saved.modified).toBe(1000 + 3 * VERSION_GAP_MS);
    expect([...(await fileSpace.read(t.id))!]).toEqual([3]);
    expect(await fileSpace.versions(t.id)).toEqual(before);
  });

  it("lists a tower a write cut short left out of the list as recovered, never dropping it", async () => {
    await fresh();
    await fileSpace.add("Kept", "tower", bytes(1), 1);
    // The body lands, the list write is cut off.
    adapter.failAt = adapter.puts + 2;
    await expect(fileSpace.add("Cut", "tower", bytes(7, 7), 2)).rejects.toThrow("cut off");
    adapter.failAt = Infinity;
    await openOn(store);
    const names = fileSpace.list().map((e) => e.name);
    expect(names).toContain("Kept");
    expect(names).toContain(RECOVERED_NAME);
    const recovered = fileSpace.find(RECOVERED_NAME)!;
    expect([...(await fileSpace.read(recovered.id))!]).toEqual([7, 7]);
    // Listed for good: the next open finds it in the list.
    await openOn(store);
    expect(fileSpace.list().filter((e) => e.name === RECOVERED_NAME)).toHaveLength(1);
  });

  it("stays closed when saving to files is off", async () => {
    closeFileSpaceForTests();
    useFolderFiles("off");
    expect(await fileSpace.open()).toBe(false);
    expect(fileSpace.isOpen()).toBe(false);
  });

  it("settles every queued write before the shell closes", async () => {
    await fresh();
    const t = await fileSpace.add("Close", "tower", bytes(1), 1);
    void fileSpace.overwrite(t.id, bytes(2), 2);
    await folderSettled();
    expect([...(await store.read(`towers/${t.id}.vctower`))!]).toEqual([2]);
  });
});
