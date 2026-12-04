import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { STORE_MAGIC, toBase64 } from "./saveCompression";
import { decodeSaveValue, encodeSaveValue, saveFileKey, SaveFileFormError } from "./saveFileCodec";
import { SAVE_STORE_KEYS } from "./SaveGame";

/** The stored value (`VCZ1:` and base64) a game-written `.vctower` holds. */
function storedValueOf(path: string): string {
  const file = readFileSync(new URL(path, import.meta.url));
  const head = file.subarray(0, 9).toString("latin1");
  if (head === "VCTOWER2\n") return STORE_MAGIC + toBase64(new Uint8Array(file.subarray(9)));
  expect(head).toBe("VCTOWER1\n");
  return STORE_MAGIC + file.subarray(9).toString("latin1").trim();
}

const REAL = [
  "../tests/perfCompare/towers/large.vctower",
  "../tests/perfCompare/towers/many-unit.vctower",
  "../tests/goldens/card-text/classic-winning-tower.vctower",
  "../tests/goldens/card-text/modern-lobby-distance.vctower",
];

describe("saveFileKey", () => {
  it("gives every save key the game keeps its own file", () => {
    const files = SAVE_STORE_KEYS.managed.map(saveFileKey);
    expect(files).not.toContain(null);
    expect(new Set(files).size).toBe(files.length);
  });

  it("gives no file to a key it does not know, nor to an inherited name", () => {
    expect(saveFileKey("vc.prefs")).toBeNull();
    expect(saveFileKey("toString")).toBeNull();
  });
});

describe("encodeSaveValue and decodeSaveValue", () => {
  it.each(REAL)("write a real compressed save as a binary tower file and read it back exactly (%s)", (path) => {
    const value = storedValueOf(path);
    const bytes = encodeSaveValue(value);
    expect(new TextDecoder("latin1").decode(bytes.subarray(0, 9))).toBe("VCTOWER2\n");
    expect(decodeSaveValue(bytes)).toBe(value);
  });

  it("takes the deflate bytes the writer already has", () => {
    const packed = new Uint8Array([1, 2, 3, 250]);
    const value = STORE_MAGIC + toBase64(packed);
    const bytes = encodeSaveValue(value, packed);
    expect([...bytes.subarray(9)]).toEqual([1, 2, 3, 250]);
    expect(decodeSaveValue(bytes)).toBe(value);
  });

  it("keeps a save from before compression, and a value kept aside, as their text", () => {
    for (const value of ['{"version":3,"floors":[]}', "t1:anything", ""]) {
      const bytes = encodeSaveValue(value);
      expect(new TextDecoder().decode(bytes)).toBe(value);
      expect(decodeSaveValue(bytes)).toBe(value);
    }
  });

  it("keeps a compressed value whose base64 would not come back the same as its text", () => {
    for (const value of [`${STORE_MAGIC}AQID`.replace("D", "E"), `${STORE_MAGIC}not base64!`, `${STORE_MAGIC}AQ`]) {
      const bytes = encodeSaveValue(value);
      expect(decodeSaveValue(bytes)).toBe(value);
    }
  });

  it("refuses a text that would read back as a binary tower file", () => {
    expect(() => encodeSaveValue("VCTOWER2\nhello")).toThrow(SaveFileFormError);
  });

  it("refuses a text holding a lone surrogate, which UTF-8 cannot carry", () => {
    expect(() => encodeSaveValue("a\ud800b")).toThrow(SaveFileFormError);
  });

  it("reads bytes that are not UTF-8 as no value", () => {
    expect(decodeSaveValue(new Uint8Array([0xff, 0xfe, 0x41]))).toBeNull();
  });
});
