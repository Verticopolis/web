/**
 * Stack frames for PostHog Error Tracking, parsed from an error's stack text
 * (`analyticsErrors.ts`). PostHog turns each frame's file, line and column back
 * into the source through the build's source maps, so an error report reads as
 * the code that threw. Chrome and Edge (`at name (file:line:col)`), Firefox and
 * Safari (`name@file:line:col`) are read; a line in any other shape, or a
 * `file:` frame (its path can hold the player's account name), is skipped.
 *
 * A build whose chunks were stamped by `posthog-cli sourcemap process` (a
 * packaged app, whose `app:` files PostHog cannot fetch) carries each chunk's
 * id in `globalThis._posthogChunkIds`, keyed by a stack thrown in that chunk;
 * a frame in such a chunk names its id, so PostHog finds the uploaded map.
 */

/** One frame as PostHog's `$exception_list[].stacktrace.frames` takes it. */
export interface ExceptionFrame {
  readonly platform: "web:javascript";
  readonly filename: string;
  readonly function: string;
  readonly lineno: number;
  readonly colno: number;
  readonly in_app: boolean;
  /** The uploaded map's id, for a chunk `posthog-cli` stamped. */
  readonly chunk_id?: string;
}

/** Most frames one report carries, so a deep stack stays inside the relay's 8 KB body cap. */
export const MAX_FRAMES = 12;
/** Longest file name or function name kept (characters). */
export const MAX_NAME = 200;

const CHROME = /^\s*at (?:(.+?) \()?((?:https?|app|blob):[^\s)]+?):(\d+):(\d+)\)?\s*$/;
const GECKO = /^\s*(.*?)@((?:https?|app|blob):\S+?):(\d+):(\d+)\s*$/;

/** One stack line's frame parts, or null when it is not a frame we read. */
function parseLine(line: string): RegExpExecArray | null {
  return CHROME.exec(line) ?? GECKO.exec(line);
}

/** The stamped chunks' ids by file, read once per set of stamps. */
let chunkCache: { readonly stamps: number; readonly byFile: ReadonlyMap<string, string> } | null = null;

/** Each stamped chunk's file and id, from `globalThis._posthogChunkIds`. */
function chunkIdsByFile(): ReadonlyMap<string, string> | null {
  const stamped = (globalThis as { _posthogChunkIds?: unknown })._posthogChunkIds;
  if (typeof stamped !== "object" || stamped === null) return null;
  const keys = Object.keys(stamped);
  if (chunkCache?.stamps === keys.length) return chunkCache.byFile;
  const byFile = new Map<string, string>();
  for (const key of keys) {
    const id = (stamped as Record<string, unknown>)[key];
    if (typeof id !== "string") continue;
    for (const line of key.split("\n")) {
      const m = parseLine(line);
      if (m) {
        byFile.set(m[2], id);
        break;
      }
    }
  }
  chunkCache = { stamps: keys.length, byFile };
  return byFile;
}

/** UTF-8 bytes of `text`, as a report's body is measured. */
export function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text).length;
}

/** The frames in `stack`, oldest call first and the throw site last, as
 *  PostHog orders them. `origin` marks which files are the game's own. The
 *  frames nearest the throw are kept while their JSON fits in `maxBytes`. */
export function stackFrames(stack: string, origin: string, maxBytes = Infinity): ExceptionFrame[] {
  const frames: ExceptionFrame[] = [];
  let spent = 1; // the list's brackets, less the comma the first frame does not need
  const chunks = chunkIdsByFile();
  for (const line of stack.split("\n")) {
    const m = parseLine(line);
    if (!m) continue;
    const filename = m[2].slice(0, MAX_NAME);
    const chunk = chunks?.get(m[2]);
    const frame: ExceptionFrame = {
      platform: "web:javascript",
      filename,
      function: m[1]?.trim().slice(0, MAX_NAME) || "?",
      lineno: Number(m[3]),
      colno: Number(m[4]),
      in_app: origin !== "" && filename.startsWith(origin),
      ...(chunk ? { chunk_id: chunk } : {}),
    };
    spent += utf8Bytes(JSON.stringify(frame)) + 1;
    if (spent > maxBytes) break;
    frames.push(frame);
    if (frames.length >= MAX_FRAMES) break;
  }
  return frames.reverse();
}
