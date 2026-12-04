/**
 * My Towers' IndexedDB writes (`fileSpace.ts`): each one in one readwrite
 * transaction that reads the list first, in order, after every write before it.
 */

import { versionsKey } from "./fileVersions";
import { asWriteError, committed, FileGoneError, readIndex, type TowerFileEntry } from "./fileSpaceDb";
import { planOverwrite, type Change, type WriteOver } from "./fileSpacePlans";

export const BODIES = "bodies";
export const META = "meta";
/** The META record that lists every file. */
export const INDEX = "index";

export interface Open {
  readonly db: IDBDatabase;
  entries: TowerFileEntry[];
  readonly channel: BroadcastChannel | null;
  pending: Promise<unknown>;
  /** The write time of each file as this tab last read or wrote it, so a
   *  write over a file another tab wrote since is refused. */
  readonly seen: Map<string, number>;
  /** Tells every listener the list changed. */
  readonly notify: () => void;
}

/** Run `write` after every write before it. Each write sets the new list
 *  itself once its transaction commits. */
export function queue<T>(o: Open, write: () => Promise<T>): Promise<T> {
  const run = o.pending.then(write, write);
  o.pending = run.catch(() => undefined);
  return run;
}

/**
 * Run one write in one readwrite transaction that reads the list first, so
 * the plan always starts from the list as it is on disk: another tab's write
 * that this tab has not heard of yet is kept, never overwritten (#2319
 * review). `bodyOf` also reads that file's bytes for the plan. A plan that
 * throws writes nothing and the write rejects with its error.
 */
export function update<T>(
  o: Open,
  plan: (list: TowerFileEntry[], body: Uint8Array | null) => Change<T>,
  bodyOf?: string,
): Promise<T> {
  return queue(o, async () => {
    const tx = o.db.transaction([META, BODIES], "readwrite");
    const out: { change: Change<T> | null; refused: unknown } = { change: null, refused: null };
    const indexReq = tx.objectStore(META).get(INDEX);
    const bodyReq = bodyOf === undefined ? null : tx.objectStore(BODIES).get(bodyOf);
    // Requests in one transaction answer in order, so the last one's answer
    // comes after every read the plan needs.
    (bodyReq ?? indexReq).onsuccess = () => {
      let change: Change<T>;
      try {
        change = plan(readIndex(indexReq.result), bodyReq?.result instanceof Uint8Array ? bodyReq.result : null);
      } catch (err) {
        out.refused = err;
        return;
      }
      if (change.body?.bytes) tx.objectStore(BODIES).put(change.body.bytes, change.body.id);
      else if (change.body) tx.objectStore(BODIES).delete(change.body.id);
      tx.objectStore(META).put(change.entries, INDEX);
      out.change = change;
    };
    try {
      await committed(tx);
    } catch (err) {
      throw asWriteError(err);
    }
    if (!out.change) throw out.refused ?? new Error("The tower folder's write was aborted.");
    o.entries = out.change.entries;
    o.channel?.postMessage("changed");
    o.notify();
    return out.change.result;
  });
}

/** One {@link fileSpace.overwrite} transaction. A file's first write keeps
 *  what it held as its original, always; `newVersion` also keeps the new
 *  bytes as a version when one is due. */
export async function writeOver(o: Open, w: WriteOver, newVersion: boolean): Promise<TowerFileEntry> {
  const tx = o.db.transaction([META, BODIES], "readwrite");
  const meta = tx.objectStore(META);
  const bodies = tx.objectStore(BODIES);
  const out: { entries: TowerFileEntry[] | null; entry: TowerFileEntry | null; refused: Error | null } = {
    entries: null,
    entry: null,
    refused: null,
  };
  const indexReq = meta.get(INDEX);
  const versionsReq = meta.get(versionsKey(w.id));
  // The body is read only for a file with no versions yet: its original,
  // kept on every first write, the full-device retry too.
  const write = (oldBody: unknown) => {
    const list = readIndex(indexReq.result);
    let plan;
    try {
      plan = planOverwrite(
        list,
        versionsReq.result,
        oldBody instanceof Uint8Array ? oldBody : null,
        o.seen.get(w.id),
        w,
        newVersion,
      );
    } catch (err) {
      out.refused = err as Error;
      return;
    }
    out.entries = plan.entries;
    out.entry = plan.entry;
    if (!plan.writeBody || !plan.entries) return;
    bodies.put(w.bytes, w.id);
    for (const [key, bytes] of plan.puts) bodies.put(bytes, key);
    for (const key of plan.drops) bodies.delete(key);
    if (plan.versions) meta.put(plan.versions, versionsKey(w.id));
    meta.put(plan.entries, INDEX);
  };
  versionsReq.onsuccess = () => {
    if (versionsReq.result !== undefined) return write(null);
    const bodyReq = bodies.get(w.id);
    bodyReq.onsuccess = () => write(bodyReq.result);
  };
  try {
    await committed(tx);
  } catch (err) {
    throw asWriteError(err);
  }
  if (out.refused) throw out.refused;
  if (!out.entries || !out.entry) throw new FileGoneError();
  if (out.entry.modified === w.modified) o.seen.set(w.id, w.modified);
  o.entries = out.entries;
  o.channel?.postMessage("changed");
  o.notify();
  return out.entry;
}
