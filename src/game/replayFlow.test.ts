import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ConsentAnswer } from "@verticopolis/components/consent/answer";
import type { PromptAnswer } from "@verticopolis/components/consent/prompt";
import {
  followPrivacyAnswer,
  stopRecordingsForPrivacy,
  PROMPT_DELAY_MS,
  recordingsChecked,
  resetRecordingsFlowForTest,
  startRecordingsFlow,
  toggleRecordings,
  type RecordingsDeps,
} from "./replayFlow";

/** Fake parts: a kept answer, a prompt that hands back its answer callback,
 *  and a timer the test runs by hand. */
function fakeDeps(opts: { offered?: boolean; stored?: ConsentAnswer | null; storeWorks?: boolean } = {}) {
  let stored = opts.stored ?? null;
  let timer: (() => void) | null = null;
  let answerPrompt: ((a: PromptAnswer) => void) | null = null;
  const closePrompt = vi.fn();
  const deps = {
    offered: vi.fn(() => opts.offered ?? true),
    read: vi.fn(() => stored),
    save: vi.fn((a: ConsentAnswer) => {
      if (opts.storeWorks !== false) stored = a;
    }),
    start: vi.fn(),
    stop: vi.fn(),
    ask: vi.fn((onAnswer: (a: PromptAnswer) => void) => {
      answerPrompt = onAnswer;
      return closePrompt;
    }),
    later: vi.fn((run: () => void) => {
      timer = run;
    }),
    count: vi.fn(),
  } satisfies RecordingsDeps;
  return {
    deps,
    closePrompt,
    runTimer: () => timer?.(),
    answer: (a: PromptAnswer) => answerPrompt?.(a),
    setStored: (a: ConsentAnswer | null) => {
      stored = a;
    },
  };
}

beforeEach(() => resetRecordingsFlowForTest());

describe("startRecordingsFlow", () => {
  it("starts recording at boot for a player who said OK, and asks nothing", () => {
    const f = fakeDeps({ stored: "yes" });
    startRecordingsFlow(f.deps);
    expect(f.deps.start).toHaveBeenCalledTimes(1);
    expect(f.deps.later).not.toHaveBeenCalled();
  });

  it("asks nothing and clears any cookie for a player who said no", () => {
    const f = fakeDeps({ stored: "no" });
    startRecordingsFlow(f.deps);
    expect(f.deps.stop).toHaveBeenCalledTimes(1);
    expect(f.deps.start).not.toHaveBeenCalled();
    expect(f.deps.later).not.toHaveBeenCalled();
  });

  it("where recordings are not offered, never starts or asks even after an earlier OK", () => {
    const f = fakeDeps({ offered: false, stored: "yes" });
    startRecordingsFlow(f.deps);
    expect(f.deps.stop).toHaveBeenCalledTimes(1);
    expect(f.deps.start).not.toHaveBeenCalled();
    expect(f.deps.later).not.toHaveBeenCalled();
  });

  it("asks a new player after the delay, and an OK keeps yes, counts it and starts", () => {
    const f = fakeDeps();
    startRecordingsFlow(f.deps);
    expect(f.deps.later).toHaveBeenCalledWith(expect.any(Function), PROMPT_DELAY_MS);
    expect(f.deps.ask).not.toHaveBeenCalled();
    f.runTimer();
    expect(f.deps.ask).toHaveBeenCalledTimes(1);
    f.answer("yes");
    expect(f.deps.save).toHaveBeenCalledWith("yes");
    expect(f.deps.count).toHaveBeenCalledWith("recordings_answer", "yes");
    expect(f.deps.start).toHaveBeenCalledTimes(1);
  });

  it.each(["no", "close"] as const)("reads %s as No thanks: keeps no and starts nothing", (a) => {
    const f = fakeDeps();
    startRecordingsFlow(f.deps);
    f.runTimer();
    f.answer(a);
    expect(f.deps.save).toHaveBeenCalledWith("no");
    expect(f.deps.count).toHaveBeenCalledWith("recordings_answer", a);
    expect(f.deps.start).not.toHaveBeenCalled();
  });

  it("skips the question when the player answered through Options before the delay ran out", () => {
    const f = fakeDeps();
    startRecordingsFlow(f.deps);
    f.setStored("no");
    f.runTimer();
    expect(f.deps.ask).not.toHaveBeenCalled();
  });

  it("never throws when a part fails", () => {
    const f = fakeDeps();
    f.deps.read.mockImplementation(() => {
      throw new Error("boom");
    });
    expect(() => startRecordingsFlow(f.deps)).not.toThrow();
  });
});

describe("toggleRecordings", () => {
  it("turns recordings on from no answer, keeps yes and counts the switch", () => {
    const f = fakeDeps();
    expect(toggleRecordings(f.deps)).toBe(true);
    expect(f.deps.save).toHaveBeenCalledWith("yes");
    expect(f.deps.count).toHaveBeenCalledWith("recordings_switch", "on");
    expect(f.deps.start).toHaveBeenCalledTimes(1);
    expect(recordingsChecked(f.deps)).toBe(true);
  });

  it("turns recordings off from yes and stops them", () => {
    const f = fakeDeps({ stored: "yes" });
    expect(toggleRecordings(f.deps)).toBe(false);
    expect(f.deps.save).toHaveBeenCalledWith("no");
    expect(f.deps.count).toHaveBeenCalledWith("recordings_switch", "off");
    expect(f.deps.stop).toHaveBeenCalledTimes(1);
    expect(recordingsChecked(f.deps)).toBe(false);
  });

  it("takes down a question that is still up", () => {
    const f = fakeDeps();
    startRecordingsFlow(f.deps);
    f.runTimer();
    toggleRecordings(f.deps);
    expect(f.closePrompt).toHaveBeenCalledTimes(1);
  });

  it("remembers the answer for the page when storage keeps nothing", () => {
    const f = fakeDeps({ storeWorks: false });
    expect(toggleRecordings(f.deps)).toBe(true);
    expect(recordingsChecked(f.deps)).toBe(true);
    expect(toggleRecordings(f.deps)).toBe(false);
    expect(f.deps.stop).toHaveBeenCalledTimes(1);
  });

  it("does nothing where recordings are not offered", () => {
    const f = fakeDeps({ offered: false });
    expect(toggleRecordings(f.deps)).toBe(false);
    expect(f.deps.save).not.toHaveBeenCalled();
    expect(f.deps.start).not.toHaveBeenCalled();
    expect(recordingsChecked(f.deps)).toBe(false);
  });
});

describe("answers from the Privacy window", () => {
  it("a yes there takes the question down, counts the switch and starts recording", () => {
    const f = fakeDeps();
    startRecordingsFlow(f.deps);
    f.runTimer();
    followPrivacyAnswer("yes", f.deps);
    expect(f.closePrompt).toHaveBeenCalledTimes(1);
    expect(f.deps.count).toHaveBeenCalledWith("recordings_switch", "on");
    expect(f.deps.start).toHaveBeenCalledTimes(1);
    expect(f.deps.stop).not.toHaveBeenCalled();
    // The window keeps the answer itself; this only follows it for the page.
    expect(f.deps.save).not.toHaveBeenCalled();
    expect(recordingsChecked(f.deps)).toBe(true);
  });

  it("a no there counts the switch off and stops", () => {
    const f = fakeDeps();
    followPrivacyAnswer("no", f.deps);
    expect(f.deps.count).toHaveBeenCalledWith("recordings_switch", "off");
    expect(f.deps.stop).toHaveBeenCalledTimes(1);
    expect(f.deps.start).not.toHaveBeenCalled();
  });

  it("a yes where recordings are not offered still stops", () => {
    const f = fakeDeps({ offered: false });
    followPrivacyAnswer("yes", f.deps);
    expect(f.deps.start).not.toHaveBeenCalled();
    expect(f.deps.stop).toHaveBeenCalledTimes(1);
  });

  it("Don't count me stops recording, takes the question down and never asks again on the page", () => {
    const f = fakeDeps();
    startRecordingsFlow(f.deps);
    f.runTimer();
    stopRecordingsForPrivacy(f.deps);
    expect(f.closePrompt).toHaveBeenCalledTimes(1);
    expect(f.deps.stop).toHaveBeenCalledTimes(1);
    expect(f.deps.count).not.toHaveBeenCalled();
    expect(recordingsChecked(f.deps)).toBe(false);
    startRecordingsFlow(f.deps);
    expect(f.deps.ask).toHaveBeenCalledTimes(1);
  });
});
