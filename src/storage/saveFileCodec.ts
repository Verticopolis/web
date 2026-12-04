import { fromBase64, STORE_MAGIC, toBase64 } from "./saveCompression";

/**
 * How the desktop build keeps each save as a file (`desktopSaves.ts`): the
 * file each save key goes to, and the bytes a stored value becomes. A
 * compressed save (`VCZ1:` and base64) is written as the binary `.vctower`
 * Save As writes (`VCTOWER2`, a newline, then the same deflate bytes), so the
 * autosave on disk opens in Open… like any tower file; anything else (a save
 * from before compression, a value kept aside as unreadable) is its UTF-8
 * text. Every value reads back as the very string that was stored.
 */

/** The file each save key is kept in. */
const FILE_KEYS: Readonly<Record<string, string>> = {
  "verticopolis-save": "saves/autosave.vctower",
  "simtower-clone-save": "saves/old-autosave.vctower",
  "simtower-clone-slot-1": "saves/slot-1.vctower",
  "simtower-clone-slot-2": "saves/slot-2.vctower",
  "simtower-clone-slot-3": "saves/slot-3.vctower",
  "simtower-clone-unreadable": "saves/unreadable.dat",
};

/** The file `key` is kept in, or null for a key the desktop build keeps no file for. */
export function saveFileKey(key: string): string | null {
  return Object.prototype.hasOwnProperty.call(FILE_KEYS, key) ? FILE_KEYS[key] : null;
}

const HEAD = new TextEncoder().encode("VCTOWER2\n");

function startsWithHead(bytes: Uint8Array): boolean {
  if (bytes.length < HEAD.length) return false;
  for (let i = 0; i < HEAD.length; i++) if (bytes[i] !== HEAD[i]) return false;
  return true;
}

/** A value the game never stores, so its file could not give it back. */
export class SaveFileFormError extends Error {
  constructor() {
    super("This save can't be kept as a file.");
    this.name = "SaveFileFormError";
  }
}

/** The deflate bytes `value` carries, when they give back the very same text. */
function packedOf(value: string): Uint8Array | null {
  const b64 = value.slice(STORE_MAGIC.length);
  try {
    const packed = fromBase64(b64);
    return toBase64(packed) === b64 ? packed : null;
  } catch {
    return null;
  }
}

/**
 * The file bytes for a stored `value`. `packed`, when given, must be the
 * deflate bytes `value` carries (as `saveStore.set` takes them). Throws
 * {@link SaveFileFormError} for a text that would not read back as itself:
 * one that starts like a binary tower file, or holds a lone surrogate.
 */
export function encodeSaveValue(value: string, packed?: Uint8Array): Uint8Array {
  if (value.startsWith(STORE_MAGIC)) {
    const deflated = packed ?? packedOf(value);
    if (deflated) {
      const file = new Uint8Array(HEAD.length + deflated.length);
      file.set(HEAD);
      file.set(deflated, HEAD.length);
      return file;
    }
  }
  const text = new TextEncoder().encode(value);
  if (startsWithHead(text) || decodeSaveValue(text) !== value) throw new SaveFileFormError();
  return text;
}

/** The stored value a save file holds, or null when its bytes are not one. */
export function decodeSaveValue(bytes: Uint8Array): string | null {
  if (startsWithHead(bytes)) return STORE_MAGIC + toBase64(bytes.subarray(HEAD.length));
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}
