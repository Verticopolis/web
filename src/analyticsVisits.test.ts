import { describe, expect, it } from "vitest";
import { DONT_COUNT_COOKIE } from "@verticopolis/components/consent/cookies";
import {
  EARLIER_WEEK,
  SESSION_FACTS_KEY,
  NOTE_MONTHS,
  VISITS_KEY,
  forgetVisitRecord,
  noteExpired,
  parseVisitRecord,
  sessionFacts,
  utcDay,
  utcWeek,
  visitFacts,
  type VisitDeps,
  type VisitStore,
} from "./analyticsVisits";

const DAY = 86_400_000;
/** Wednesday 2026-12-02, 15:00 UTC. */
const WED = Date.UTC(2026, 11, 2, 15);

function fakeStore(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  const store: VisitStore = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
  return { map, store };
}

function deps(device = fakeStore(), session = fakeStore(), sending = true, objected = false) {
  return {
    device,
    session,
    deps: { device: device.store, session: session.store, sending, objected } satisfies VisitDeps,
  };
}

describe("utcDay and utcWeek", () => {
  it("names the UTC day and the Monday that starts its week", () => {
    expect(utcDay(WED)).toBe("2026-12-02");
    expect(utcWeek(WED)).toBe("2026-11-30");
  });

  it("puts a Sunday in the week that began the Monday before, and a Monday in its own", () => {
    expect(utcWeek(Date.UTC(2026, 11, 6, 23, 59))).toBe("2026-11-30");
    expect(utcWeek(Date.UTC(2026, 11, 7, 0, 0))).toBe("2026-12-07");
  });
});

describe("parseVisitRecord", () => {
  it("reads a record the game wrote, including an earlier first week", () => {
    const rec = { first: "2026-11-23", day: "2026-12-01", week: "2026-11-30", made: "2026-11-23" };
    expect(parseVisitRecord(JSON.stringify(rec))).toEqual(rec);
    expect(parseVisitRecord(JSON.stringify({ ...rec, first: EARLIER_WEEK }))?.first).toBe(EARLIER_WEEK);
  });

  it("refuses anything else, so a forged record cannot send an arbitrary string", () => {
    expect(parseVisitRecord(null)).toBeUndefined();
    expect(parseVisitRecord("not json")).toBeUndefined();
    expect(parseVisitRecord("null")).toBeUndefined();
    expect(
      parseVisitRecord(JSON.stringify({ first: "hello", day: "2026-12-01", week: "2026-11-30", made: "2026-11-23" })),
    ).toBeUndefined();
    expect(
      parseVisitRecord(JSON.stringify({ first: "2026-11-23", day: 5, week: "2026-11-30", made: "2026-11-23" })),
    ).toBeUndefined();
    // Impossible days, and weeks that do not start on a Monday, are refused too.
    const good = { first: "2026-11-23", day: "2026-12-01", week: "2026-11-30", made: "2026-11-23" };
    for (const bad of [
      { day: "2026-02-31" },
      { day: "2026-99-99" },
      { made: "2026-13-01" },
      { week: "2026-12-01" },
      { first: "2026-11-24" },
    ]) {
      expect(parseVisitRecord(JSON.stringify({ ...good, ...bad }))).toBeUndefined();
    }
    // A record with no start day cannot expire, so it is not one we wrote.
    expect(
      parseVisitRecord(JSON.stringify({ first: "2026-11-23", day: "2026-12-01", week: "2026-11-30" })),
    ).toBeUndefined();
  });
});

describe("visitFacts", () => {
  it("starts a new device's first week now, as a new day and a new week", () => {
    const { facts, next } = visitFacts(undefined, WED, false);
    expect(facts).toEqual({ returning: false, first_week: "2026-11-30", new_day: true, new_week: true });
    expect(next).toEqual({ first: "2026-11-30", day: "2026-12-02", week: "2026-11-30", made: "2026-12-02" });
  });

  it("gives a device that played before the counter an earlier first week", () => {
    expect(visitFacts(undefined, WED, true).facts.first_week).toBe(EARLIER_WEEK);
  });

  it("counts a second visit the same day as neither a new day nor a new week", () => {
    const rec = { first: "2026-11-23", day: "2026-12-02", week: "2026-11-30", made: "2026-11-23" };
    expect(visitFacts(rec, WED + 3_600_000, true).facts).toEqual({
      returning: true,
      first_week: "2026-11-23",
      new_day: false,
      new_week: false,
    });
  });

  it("counts the next day as a new day in the same week, and next week as both", () => {
    const rec = { first: "2026-11-23", day: "2026-12-02", week: "2026-11-30", made: "2026-11-23" };
    expect(visitFacts(rec, WED + DAY, true).facts).toMatchObject({ new_day: true, new_week: false });
    const later = visitFacts(rec, WED + 7 * DAY, true);
    expect(later.facts).toMatchObject({ first_week: "2026-11-23", new_day: true, new_week: true });
    expect(later.next).toEqual({ first: "2026-11-23", day: "2026-12-09", week: "2026-12-07", made: "2026-11-23" });
  });

  it("keeps the record's start day across visits, so playing never extends it", () => {
    const rec = { first: "2026-11-23", day: "2026-12-02", week: "2026-11-30", made: "2025-12-10" };
    expect(visitFacts(rec, WED, true).next.made).toBe("2025-12-10");
  });

  it("drops an expired record unread and starts a new one", () => {
    // Started 2025-11-02: 13 months later is 2026-12-02, so on WED it has expired,
    // even though the device played earlier today.
    const rec = { first: "2025-10-27", day: "2026-12-02", week: "2026-11-30", made: "2025-11-02" };
    const { facts, next } = visitFacts(rec, WED, true);
    expect(facts).toEqual({ returning: true, first_week: EARLIER_WEEK, new_day: true, new_week: true });
    expect(next).toEqual({ first: EARLIER_WEEK, day: "2026-12-02", week: "2026-11-30", made: "2026-12-02" });
  });
});

describe("noteExpired", () => {
  it("expires a record 13 calendar months after the day it was started", () => {
    expect(NOTE_MONTHS).toBe(13);
    expect(noteExpired("2025-11-02", Date.UTC(2026, 11, 1, 23, 59))).toBe(false);
    expect(noteExpired("2025-11-02", Date.UTC(2026, 11, 2, 0, 0))).toBe(true);
  });

  it("ends a record started on a long month's last day on a shorter month's last day", () => {
    // 2025-01-31 plus 13 months is February 2026, which has 28 days.
    expect(noteExpired("2025-01-31", Date.UTC(2026, 1, 27, 23, 59))).toBe(false);
    expect(noteExpired("2025-01-31", Date.UTC(2026, 1, 28, 0, 0))).toBe(true);
  });

  it("keeps a record whose start day is ahead of a clock moved backward", () => {
    expect(noteExpired("2026-12-02", Date.UTC(2026, 10, 1))).toBe(false);
  });
});

describe("forgetVisitRecord", () => {
  it("removes the device's visit record and leaves other keys", () => {
    const device = new Map<string, string>([
      [VISITS_KEY, "{}"],
      ["other", "kept"],
    ]);
    const store = {
      getItem: (k: string) => device.get(k) ?? null,
      setItem: (k: string, v: string) => void device.set(k, v),
      removeItem: (k: string) => void device.delete(k),
    };
    forgetVisitRecord(store);
    expect([...device.keys()]).toEqual(["other"]);
  });

  it("does nothing without storage", () => {
    expect(() => forgetVisitRecord(undefined)).not.toThrow();
  });
});

describe("sessionFacts with the live browser", () => {
  it("removes the visit record unread for a visitor who chose Don't count me", () => {
    localStorage.setItem(VISITS_KEY, "{}");
    sessionStorage.clear();
    document.cookie = `${DONT_COUNT_COOKIE}=yes; Path=/`;
    try {
      sessionFacts(true, undefined, Date.UTC(2026, 11, 23));
      expect(localStorage.getItem(VISITS_KEY)).toBeNull();
    } finally {
      document.cookie = `${DONT_COUNT_COOKIE}=; Max-Age=0; Path=/`;
      localStorage.clear();
      sessionStorage.clear();
    }
  });
});

describe("sessionFacts", () => {
  it("works out a new device's facts, keeps its record, and keeps the facts for the tab", () => {
    const { device, session, deps: d } = deps();
    expect(sessionFacts(false, undefined, WED, d)).toEqual({
      returning: false,
      first_week: "2026-11-30",
      new_day: true,
      new_week: true,
    });
    expect(parseVisitRecord(device.map.get(VISITS_KEY))).toEqual({
      first: "2026-11-30",
      day: "2026-12-02",
      week: "2026-11-30",
      made: "2026-12-02",
    });
    expect(session.map.has(SESSION_FACTS_KEY)).toBe(true);
  });

  it("reuses the first boot's facts on a reload in the same tab", () => {
    const { device, deps: d } = deps();
    const first = sessionFacts(false, undefined, WED, d);
    // The reload comes after an autosave and the device record now says today.
    expect(sessionFacts(false, WED, WED + 60_000, d)).toEqual(first);
    expect(parseVisitRecord(device.map.get(VISITS_KEY))?.day).toBe("2026-12-02");
  });

  it("reads a new tab the same day as returning, and not a new day", () => {
    const device = fakeStore();
    sessionFacts(false, undefined, WED, deps(device).deps);
    expect(sessionFacts(false, WED, WED + 3_600_000, deps(device).deps)).toEqual({
      returning: true,
      first_week: "2026-11-30",
      new_day: false,
      new_week: false,
    });
  });

  it("leaves the device record alone where nothing is sent", () => {
    const { device, deps: d } = deps(fakeStore(), fakeStore(), false);
    expect(sessionFacts(false, undefined, WED, d).new_week).toBe(true);
    expect(device.map.has(VISITS_KEY)).toBe(false);
  });

  it("falls back to this boot's facts when storage throws or is missing", () => {
    const throwing: VisitStore = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    };
    const d: VisitDeps = { device: throwing, session: undefined, sending: true, objected: false };
    expect(sessionFacts(true, undefined, WED, d)).toEqual({
      returning: true,
      first_week: EARLIER_WEEK,
      new_day: true,
      new_week: true,
    });
  });

  it("removes the device record unread, and sends no counter, where the browser objects", () => {
    const kept = { first: "2026-11-23", day: "2026-12-01", week: "2026-11-30", made: "2026-11-23" };
    const device = fakeStore({ [VISITS_KEY]: JSON.stringify(kept) });
    const reads: string[] = [];
    const watched: VisitStore = {
      getItem: (k) => (reads.push(k), device.store.getItem(k)),
      setItem: device.store.setItem,
      removeItem: device.store.removeItem,
    };
    const session = fakeStore();
    const d: VisitDeps = { device: watched, session: session.store, sending: true, objected: true };
    expect(sessionFacts(false, WED, WED, d)).toEqual({ returning: true });
    expect(reads).toEqual([]);
    expect(device.map.has(VISITS_KEY)).toBe(false);
    // A reload in the same tab keeps the answer, still with no counter.
    expect(sessionFacts(false, undefined, WED + 60_000, d)).toEqual({ returning: true });
  });

  it("drops counter facts kept from before the browser objected, keeping returning", () => {
    const before = { returning: true, first_week: "2026-11-23", new_day: true, new_week: false };
    const session = fakeStore({ [SESSION_FACTS_KEY]: JSON.stringify(before) });
    const device = fakeStore();
    const d = deps(device, session, true, true).deps;
    expect(sessionFacts(false, undefined, WED, d)).toEqual({ returning: true });
    expect(session.map.get(SESSION_FACTS_KEY)).toBe(JSON.stringify({ returning: true }));
    expect(device.map.has(VISITS_KEY)).toBe(false);
  });

  it("reads kept facts with no counter, and refuses kept facts with only part of one", () => {
    const whole = fakeStore({ [SESSION_FACTS_KEY]: JSON.stringify({ returning: true }) });
    expect(sessionFacts(false, undefined, WED, deps(fakeStore(), whole).deps)).toEqual({ returning: true });
    const part = fakeStore({ [SESSION_FACTS_KEY]: JSON.stringify({ returning: true, new_day: false }) });
    expect(sessionFacts(false, undefined, WED, deps(fakeStore(), part).deps)).toMatchObject({
      returning: false,
      first_week: "2026-11-30",
    });
  });

  it("ignores kept session facts whose first week is not a Monday", () => {
    const forged = { returning: true, first_week: "2026-12-02", new_day: false, new_week: false };
    const session = fakeStore({ [SESSION_FACTS_KEY]: JSON.stringify(forged) });
    expect(sessionFacts(false, undefined, WED, deps(fakeStore(), session).deps).first_week).toBe("2026-11-30");
  });

  it("ignores kept session facts it did not write", () => {
    const session = fakeStore({ [SESSION_FACTS_KEY]: JSON.stringify({ returning: "yes" }) });
    expect(sessionFacts(false, undefined, WED, deps(fakeStore(), session).deps).returning).toBe(false);
  });
});
