import { describe, expect, it, vi } from "vitest";
import { RECORDINGS_KEY, readRecordingsAnswer, recordingsOffered, saveRecordingsAnswer } from "./analyticsConsent";

function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: vi.fn((k: string) => data.get(k) ?? null),
    setItem: vi.fn((k: string, v: string) => void data.set(k, v)),
  };
}

describe("readRecordingsAnswer", () => {
  it("reads yes and no from the vc-recordings key", () => {
    expect(readRecordingsAnswer(memoryStore({ [RECORDINGS_KEY]: "yes" }))).toBe("yes");
    expect(readRecordingsAnswer(memoryStore({ [RECORDINGS_KEY]: "no" }))).toBe("no");
  });

  it("reads anything else, a missing store or a throwing store as no answer", () => {
    expect(readRecordingsAnswer(memoryStore())).toBeNull();
    expect(readRecordingsAnswer(memoryStore({ [RECORDINGS_KEY]: "maybe" }))).toBeNull();
    expect(readRecordingsAnswer(undefined)).toBeNull();
    const blocked = {
      getItem: vi.fn(() => {
        throw new Error("SecurityError");
      }),
      setItem: vi.fn(),
    };
    expect(readRecordingsAnswer(blocked)).toBeNull();
  });
});

describe("saveRecordingsAnswer", () => {
  it("writes the answer under vc-recordings", () => {
    const store = memoryStore();
    saveRecordingsAnswer("yes", store);
    expect(store.setItem).toHaveBeenCalledWith(RECORDINGS_KEY, "yes");
    expect(readRecordingsAnswer(store)).toBe("yes");
  });

  it("swallows a store that refuses the write", () => {
    const full = {
      getItem: vi.fn(() => null),
      setItem: vi.fn(() => {
        throw new Error("QuotaExceededError");
      }),
    };
    expect(() => saveRecordingsAnswer("no", full)).not.toThrow();
  });
});

describe("recordingsOffered", () => {
  it("offers on a sending web host with no Global Privacy Control", () => {
    expect(recordingsOffered({ desktop: false, sending: true, objected: false })).toBe(true);
  });

  it("never offers in the desktop build, on a host that sends nothing, or under Global Privacy Control", () => {
    expect(recordingsOffered({ desktop: true, sending: true, objected: false })).toBe(false);
    expect(recordingsOffered({ desktop: false, sending: false, objected: false })).toBe(false);
    expect(recordingsOffered({ desktop: false, sending: true, objected: true })).toBe(false);
  });
});
