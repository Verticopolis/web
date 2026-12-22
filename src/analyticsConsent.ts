import { DESKTOP_BUILD } from "./deployTarget";
import { globalPrivacyControl } from "./analyticsVisits";
import { telemetryHostAllowed } from "./telemetry";

/**
 * The player's answer to "Can we record how you play?": a cookie and play
 * recordings only after an OK. The answer is a preference kept in
 * `localStorage` (one word, never sent); with no answer nothing is recorded.
 */

/** What the player said: `yes` to recordings, `no` to them. */
export type RecordingsAnswer = "yes" | "no";

/** The `localStorage` key the answer rides. */
export const RECORDINGS_KEY = "vc-recordings";

/** The storage the answer is read from and written to. */
export type AnswerStore = Pick<Storage, "getItem" | "setItem">;

function liveStore(): AnswerStore | undefined {
  try {
    return typeof localStorage !== "undefined" ? localStorage : undefined;
  } catch {
    return undefined;
  }
}

/** The kept answer, or null when the player has not answered (or storage is
 *  blocked, which reads as no answer and so as no recording). */
export function readRecordingsAnswer(store: AnswerStore | undefined = liveStore()): RecordingsAnswer | null {
  try {
    const value = store?.getItem(RECORDINGS_KEY);
    return value === "yes" || value === "no" ? value : null;
  } catch {
    return null;
  }
}

/** Keep the answer. Blocked storage keeps it for this page only, through the
 *  caller's own state. */
export function saveRecordingsAnswer(answer: RecordingsAnswer, store: AnswerStore | undefined = liveStore()): void {
  try {
    store?.setItem(RECORDINGS_KEY, answer);
  } catch {
    /* private mode or full storage: the answer lasts this page only */
  }
}

/** What decides whether the question is offered at all. */
export interface RecordingsPlace {
  /** The desktop build other games bundle, which has its own privacy terms. */
  readonly desktop: boolean;
  /** A host whose events reach PostHog (production, previews, staging). */
  readonly sending: boolean;
  /** The browser sends Global Privacy Control, which we read as No thanks. */
  readonly objected: boolean;
}

function livePlace(): RecordingsPlace {
  return { desktop: DESKTOP_BUILD, sending: telemetryHostAllowed(), objected: globalPrivacyControl() };
}

/** Whether this page may ask about recordings and record: never in the
 *  desktop build, on a host that sends nothing, or under Global Privacy
 *  Control. */
export function recordingsOffered(place: RecordingsPlace = livePlace()): boolean {
  return !place.desktop && place.sending && !place.objected;
}
