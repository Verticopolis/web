/**
 * Stack frames for PostHog Error Tracking, parsed from an error's stack text
 * (`analyticsErrors.ts`). PostHog turns each frame's file, line and column back
 * into the source through the build's source maps, so an error report reads as
 * the code that threw. Chrome and Edge (`at name (file:line:col)`), Firefox and
 * Safari (`name@file:line:col`) are read; a line in any other shape is skipped.
 */

/** One frame as PostHog's `$exception_list[].stacktrace.frames` takes it. */
export interface ExceptionFrame {
  readonly platform: "web:javascript";
  readonly filename: string;
  readonly function: string;
  readonly lineno: number;
  readonly colno: number;
  readonly in_app: boolean;
}

/** Most frames one report carries, so a deep stack stays inside the relay's 8 KB body cap. */
export const MAX_FRAMES = 12;
/** Longest file name or function name kept (characters). */
const MAX_NAME = 200;

const CHROME = /^\s*at (?:(.+?) \()?((?:https?|app|file|blob):[^\s)]+?):(\d+):(\d+)\)?\s*$/;
const GECKO = /^\s*(.*?)@((?:https?|app|file|blob):\S+?):(\d+):(\d+)\s*$/;

/** The frames in `stack`, oldest call first and the throw site last, as
 *  PostHog orders them. `origin` marks which files are the game's own. */
export function stackFrames(stack: string, origin: string): ExceptionFrame[] {
  const frames: ExceptionFrame[] = [];
  for (const line of stack.split("\n")) {
    const m = CHROME.exec(line) ?? GECKO.exec(line);
    if (!m) continue;
    const filename = m[2].slice(0, MAX_NAME);
    frames.push({
      platform: "web:javascript",
      filename,
      function: m[1]?.trim().slice(0, MAX_NAME) || "?",
      lineno: Number(m[3]),
      colno: Number(m[4]),
      in_app: origin !== "" && filename.startsWith(origin),
    });
    if (frames.length >= MAX_FRAMES) break;
  }
  return frames.reverse();
}
