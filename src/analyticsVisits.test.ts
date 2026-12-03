import { describe, expect, it } from "vitest";
import {
  EARLIER_WEEK,
  SESSION_FACTS_KEY,
  VISITS_KEY,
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
  };
  return { map, store };
}

function deps(device = fakeStore(), session = fakeStore(), sending = true) {
  return { device, session, deps: { device: device.store, session: session.store, sending } satisfies VisitDeps };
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
    const rec = { first: "2026-11-23", day: "2026-12-01", week: "2026-11-30" };
    expect(parseVisitRecord(JSON.stringify(rec))).toEqual(rec);
    expect(parseVisitRecord(JSON.stringify({ ...rec, first: EARLIER_WEEK }))?.first).toBe(EARLIER_WEEK);
  });

  it("refuses anything else, so a forged record cannot send an arbitrary string", () => {
    expect(parseVisitRecord(null)).toBeUndefined();
    expect(parseVisitRecord("not json")).toBeUndefined();
    expect(parseVisitRecord("null")).toBeUndefined();
    expect(parseVisitRecord(JSON.stringify({ first: "hello", day: "2026-12-01", week: "2026-11-30" }))).toBeUndefined();
    expect(parseVisitRecord(JSON.stringify({ first: "2026-11-23", day: 5, week: "2026-11-30" }))).toBeUndefined();
  });
});

describe("visitFacts", () => {
  it("starts a new device's first week now, as a new day and a new week", () => {
    const { facts, next } = visitFacts(undefined, WED, false);
    expect(facts).toEqual({ returning: false, first_week: "2026-11-30", new_day: true, new_week: true });
    expect(next).toEqual({ first: "2026-11-30", day: "2026-12-02", week: "2026-11-30" });
  });

  it("gives a device that played before the counter an earlier first week", () => {
    expect(visitFacts(undefined, WED, true).facts.first_week).toBe(EARLIER_WEEK);
  });

  it("counts a second visit the same day as neither a new day nor a new week", () => {
    const rec = { first: "2026-11-23", day: "2026-12-02", week: "2026-11-30" };
    expect(visitFacts(rec, WED + 3_600_000, true).facts).toEqual({
      returning: true,
      first_week: "2026-11-23",
      new_day: false,
      new_week: false,
    });
  });

  it("counts the next day as a new day in the same week, and next week as both", () => {
    const rec = { first: "2026-11-23", day: "2026-12-02", week: "2026-11-30" };
    expect(visitFacts(rec, WED + DAY, true).facts).toMatchObject({ new_day: true, new_week: false });
    const later = visitFacts(rec, WED + 7 * DAY, true);
    expect(later.facts).toMatchObject({ first_week: "2026-11-23", new_day: true, new_week: true });
    expect(later.next).toEqual({ first: "2026-11-23", day: "2026-12-09", week: "2026-12-07" });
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
    };
    const d: VisitDeps = { device: throwing, session: undefined, sending: true };
    expect(sessionFacts(true, undefined, WED, d)).toEqual({
      returning: true,
      first_week: EARLIER_WEEK,
      new_day: true,
      new_week: true,
    });
  });

  it("ignores kept session facts it did not write", () => {
    const session = fakeStore({ [SESSION_FACTS_KEY]: JSON.stringify({ returning: "yes" }) });
    expect(sessionFacts(false, undefined, WED, deps(fakeStore(), session).deps).returning).toBe(false);
  });
});
