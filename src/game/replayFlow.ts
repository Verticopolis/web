import { trackAppAction } from "../analyticsActions";
import { consentAnswer, setConsentAnswer, type ConsentAnswer } from "@verticopolis/components/consent/answer";
import { recordingsOffered } from "../analyticsConsent";
import { startRecordings, stopRecordings } from "../analyticsReplay";
import type { PromptAnswer } from "@verticopolis/components/consent/prompt";
import { openPrivacyWindow } from "../ui/privacyWindow";
import { showRecordingsPrompt } from "../ui/replayPrompt";

/**
 * When the recordings question shows and what each answer does. A player who
 * said OK records from boot; one who has not answered sees the question
 * {@link PROMPT_DELAY_MS} into the page; one who said no is never asked again.
 * Where recordings are not offered (`recordingsOffered`) nothing records and
 * nothing is asked.
 */

/** How long after the game starts the question shows, so the first look at
 *  the game is the game. */
export const PROMPT_DELAY_MS = 20_000;

/** What the flow reaches, so a test can stand in for each part. */
export interface RecordingsDeps {
  offered(): boolean;
  read(): ConsentAnswer | null;
  save(answer: ConsentAnswer): void;
  start(): void;
  stop(): void;
  ask(onAnswer: (a: PromptAnswer) => void): () => void;
  later(run: () => void, ms: number): void;
  count(action: "recordings_answer" | "recordings_switch", detail: string): void;
}

const liveDeps: RecordingsDeps = {
  offered: () => recordingsOffered(),
  read: () => consentAnswer(),
  save: (a) => setConsentAnswer(a),
  start: () => void startRecordings(),
  stop: () => stopRecordings(),
  ask: (onAnswer) => showRecordingsPrompt(onAnswer, () => openPrivacyWindow("recordings_prompt")),
  later: (run, ms) => void setTimeout(run, ms),
  count: (action, detail) => trackAppAction(action, detail),
};

/** This page's answer when storage would not keep one. */
let pageAnswer: ConsentAnswer | null = null;
let closePrompt: (() => void) | null = null;

function answerNow(deps: RecordingsDeps): ConsentAnswer | null {
  return deps.read() ?? pageAnswer;
}

function keep(answer: ConsentAnswer, deps: RecordingsDeps): void {
  pageAnswer = answer;
  deps.save(answer);
}

/** Run at boot, once the game exists. Never throws. */
export function startRecordingsFlow(deps: RecordingsDeps = liveDeps): void {
  try {
    const answer = answerNow(deps);
    // Not offered (Don't count me, say) or a no: make sure no cookie
    // from an earlier OK is left behind.
    if (!deps.offered() || answer === "no") deps.stop();
    else if (answer === "yes") deps.start();
    else
      deps.later(() => {
        if (answerNow(deps) !== null) return;
        closePrompt = deps.ask((a) => {
          closePrompt = null;
          deps.count("recordings_answer", a);
          keep(a === "yes" ? "yes" : "no", deps);
          if (a === "yes") deps.start();
        });
      }, PROMPT_DELAY_MS);
  } catch {
    /* recordings are best-effort; the game runs on without them */
  }
}

/** Whether Options > Share Play Recordings shows checked. */
export function recordingsChecked(deps: RecordingsDeps = liveDeps): boolean {
  return deps.offered() && answerNow(deps) === "yes";
}

/** Options > Share Play Recordings: flip the answer, start or stop, and take
 *  down the question if it is up. Returns the new check. */
export function toggleRecordings(deps: RecordingsDeps = liveDeps): boolean {
  if (!deps.offered()) return false;
  const on = answerNow(deps) !== "yes";
  closePrompt?.();
  closePrompt = null;
  keep(on ? "yes" : "no", deps);
  deps.count("recordings_switch", on ? "on" : "off");
  if (on) deps.start();
  else deps.stop();
  return on;
}

/** The Privacy window kept a new answer (`ui/privacyWindow.ts`): follow it
 *  on this page and take down the question if it is up. */
export function followPrivacyAnswer(answer: ConsentAnswer, deps: RecordingsDeps = liveDeps): void {
  closePrompt?.();
  closePrompt = null;
  pageAnswer = answer;
  deps.count("recordings_switch", answer === "yes" ? "on" : "off");
  if (answer === "yes" && deps.offered()) deps.start();
  else deps.stop();
}

/** Don't count me was chosen: stop recording and never ask on this page. */
export function stopRecordingsForPrivacy(deps: RecordingsDeps = liveDeps): void {
  closePrompt?.();
  closePrompt = null;
  pageAnswer = "no";
  deps.stop();
}

/** Forget the page's state (tests only). */
export function resetRecordingsFlowForTest(): void {
  pageAnswer = null;
  closePrompt = null;
}
