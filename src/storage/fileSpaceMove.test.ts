import { describe, expect, it } from "vitest";
import { memoryStore } from "@verticopolis/storage";
import type { TowerFileEntry } from "./fileSpaceDb";
import { moveFolderIn, type FolderSnapshot } from "./fileSpaceMove";
import type { TowerVersion } from "./fileVersions";

const bytes = (...values: number[]) => new Uint8Array(values);
const text = (b: Uint8Array | null) => JSON.parse(new TextDecoder().decode(b!));
const json = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));
const entry = (id: string, name: string, modified: number): TowerFileEntry => ({
  id,
  name,
  kind: "tower",
  size: 1,
  modified,
});
const snapshot = (over: Partial<FolderSnapshot>): FolderSnapshot => ({
  entries: [],
  bodies: new Map(),
  versions: new Map(),
  versionBodies: new Map(),
  flags: [],
  ...over,
});

describe("moveFolderIn", () => {
  it("copies a folder into empty files, list and flags last", async () => {
    const store = memoryStore();
    const a = entry("a", "A", 10);
    await moveFolderIn(store, snapshot({ entries: [a], bodies: new Map([["a", bytes(1)]]), flags: ["slotsCopied"] }));
    expect([...(await store.read("towers/a.vctower"))!]).toEqual([1]);
    expect(text(await store.read("towers/index.json"))).toEqual([a]);
    expect(text(await store.read("towers/flags.json"))).toEqual(["slotsCopied"]);
  });

  it("writes nothing when the files already hold everything as new or newer", async () => {
    const store = memoryStore();
    const a = entry("a", "A", 10);
    await moveFolderIn(store, snapshot({ entries: [a], bodies: new Map([["a", bytes(1)]]) }));
    await store.write("towers/a.vctower", bytes(9));
    await store.write("towers/index.json", json([{ ...a, modified: 20 }]));
    await moveFolderIn(store, snapshot({ entries: [a], bodies: new Map([["a", bytes(1)]]) }));
    expect([...(await store.read("towers/a.vctower"))!]).toEqual([9]);
    expect(text(await store.read("towers/index.json"))[0].modified).toBe(20);
  });

  it("takes the browser's copy of a tower the files list but lost the bytes of", async () => {
    const store = memoryStore();
    await store.write("towers/index.json", json([entry("a", "A", 20)]));
    await moveFolderIn(store, snapshot({ entries: [entry("a", "A", 10)], bodies: new Map([["a", bytes(1)]]) }));
    expect([...(await store.read("towers/a.vctower"))!]).toEqual([1]);
    expect(text(await store.read("towers/index.json"))[0].modified).toBe(10);
  });

  it("takes a newer browser tower, joining its versions and keeping one original, the oldest", async () => {
    const store = memoryStore();
    const old: TowerVersion = { key: "v:a:o1", at: 1, size: 1, original: true };
    const mid: TowerVersion = { key: "v:a:5", at: 5, size: 1 };
    await store.write("towers/a.vctower", bytes(1));
    await store.write("towers/index.json", json([entry("a", "A", 10)]));
    await store.write("versions/a/list.json", json([old]));
    await store.write("versions/a/o1.vctower", bytes(0));
    const browserOriginal: TowerVersion = { key: "v:a:o3", at: 3, size: 1, original: true };
    await moveFolderIn(
      store,
      snapshot({
        entries: [entry("a", "A", 30)],
        bodies: new Map([["a", bytes(3)]]),
        versions: new Map([["a", [mid, browserOriginal]]]),
        versionBodies: new Map([
          ["v:a:5", bytes(5)],
          ["v:a:o3", bytes(3)],
        ]),
      }),
    );
    expect([...(await store.read("towers/a.vctower"))!]).toEqual([3]);
    const list = text(await store.read("versions/a/list.json")) as TowerVersion[];
    expect(list.map((v) => [v.key, v.original ?? false])).toEqual([
      ["v:a:5", false],
      ["v:a:o3", false],
      ["v:a:o1", true],
    ]);
    expect([...(await store.read("versions/a/o1.vctower"))!]).toEqual([0]);
    expect([...(await store.read("versions/a/5.vctower"))!]).toEqual([5]);
  });

  it("never removes a file, and names a browser tower clashing with a files tower freely", async () => {
    const store = memoryStore();
    await store.write("towers/b.vctower", bytes(2));
    await store.write("towers/stray.vctower", bytes(4));
    await store.write("towers/index.json", json([entry("b", "Same", 50)]));
    await moveFolderIn(store, snapshot({ entries: [entry("a", "same", 10)], bodies: new Map([["a", bytes(1)]]) }));
    expect((await store.keys("towers/")).sort()).toEqual([
      "towers/a.vctower",
      "towers/b.vctower",
      "towers/index.json",
      "towers/stray.vctower",
    ]);
    expect(text(await store.read("towers/index.json")).map((e: TowerFileEntry) => e.name)).toEqual([
      "Same",
      "same (2)",
    ]);
  });
});
