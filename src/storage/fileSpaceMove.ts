/**
 * Moving My Towers from the browser's storage into the desktop shell's files
 * (`desktopSaves.ts`). The move merges: it never removes a file and never
 * writes over a newer one, so running it again, after a move cut short or
 * over files already in use, loses nothing. Each tower goes in when the
 * files lack it or hold an older copy (by its `modified` time); one the files
 * hold as new or newer (with its bytes) stays as it is, with its versions. A tower only the
 * browser holds whose name the files already use gets a free name
 * ("Name (2)"). Versions and flags are joined. Bodies go first and the list
 * last, and every file written is read back and compared.
 */

import { isKey, type GameStore } from "@verticopolis/storage";
import { freeName, sameName } from "./fileNames";
import { readVersions, type TowerVersion } from "./fileVersions";
import { readIndex, type TowerFileEntry } from "./fileSpaceDb";
import {
  bodyKey,
  FLAGS_KEY,
  INDEX_KEY,
  json,
  parse,
  sameBytes,
  versionFileKey,
  versionsListKey,
} from "./fileSpaceFiles";

/** Everything My Towers holds, as the move into files copies it. */
export interface FolderSnapshot {
  readonly entries: readonly TowerFileEntry[];
  readonly bodies: ReadonlyMap<string, Uint8Array>;
  readonly versions: ReadonlyMap<string, readonly TowerVersion[]>;
  readonly versionBodies: ReadonlyMap<string, Uint8Array>;
  readonly flags: readonly string[];
}

/** `ours` joined with the versions of `theirs` it lacks, newest first, with one original (the oldest). */
function joinVersions(ours: readonly TowerVersion[], theirs: readonly TowerVersion[]): TowerVersion[] {
  const keys = new Set(ours.map((v) => v.key));
  const all = [...ours, ...theirs.filter((v) => !keys.has(v.key))].sort((a, b) => b.at - a.at);
  const originals = all.filter((v) => v.original);
  if (originals.length < 2) return all;
  const kept = originals[originals.length - 1];
  return all.map((v) => {
    if (!v.original || v === kept) return v;
    const { original: _dropped, ...rest } = v;
    return rest;
  });
}

/**
 * Merge `snapshot` into `store` as above. Rejects, having written only whole
 * files and left every file it found, when a key is not one the store can
 * keep or a file does not read back the same.
 */
export async function moveFolderIn(store: GameStore, snapshot: FolderSnapshot): Promise<void> {
  const have = readIndex(parse(await store.read(INDEX_KEY)));
  const bodies = new Set(await store.keys("towers/"));
  const writes: [string, Uint8Array][] = [];
  const entries = [...have];
  for (const e of snapshot.entries) {
    const bytes = snapshot.bodies.get(e.id);
    if (!bytes) continue;
    const at = entries.findIndex((h) => h.id === e.id);
    const kept = at >= 0 && entries[at].modified >= e.modified && bodies.has(bodyKey(entries[at].id, entries[at].kind));
    if (kept) continue;
    const others = entries.filter((h) => h.id !== e.id);
    const name = others.some((h) => sameName(h.name, e.name)) ? freeName(e.name, others) : e.name;
    const entry = name === e.name ? e : { ...e, name };
    if (at >= 0) entries[at] = entry;
    else entries.push(entry);
    writes.push([bodyKey(e.id, e.kind), bytes]);
    const theirs = snapshot.versions.get(e.id) ?? [];
    if (!theirs.length) continue;
    const ours = readVersions(parse(await store.read(versionsListKey(e.id))));
    const joined = joinVersions(ours, theirs);
    for (const v of joined) {
      const vb = snapshot.versionBodies.get(v.key);
      if (vb && !ours.some((o) => o.key === v.key)) writes.push([versionFileKey(v.key), vb]);
    }
    if (joined.length !== ours.length) writes.push([versionsListKey(e.id), json(joined)]);
  }
  const flagsRaw = parse(await store.read(FLAGS_KEY));
  const flags = new Set(Array.isArray(flagsRaw) ? flagsRaw.filter((f): f is string => typeof f === "string") : []);
  const flagCount = flags.size;
  for (const f of snapshot.flags) flags.add(f);
  if (writes.length || entries.length !== have.length) writes.push([INDEX_KEY, json(entries)]);
  if (flags.size !== flagCount) writes.push([FLAGS_KEY, json([...flags])]);
  for (const [key] of writes) if (!isKey(key)) throw new Error("A tower's id can't name a file.");
  for (const [key, bytes] of writes) await store.write(key, bytes);
  for (const [key, bytes] of writes)
    if (!sameBytes(await store.read(key), bytes)) throw new Error("A tower did not read back the same.");
}
