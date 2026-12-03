import { playedBefore } from "./analyticsEnrichment";
import { telemetryHostAllowed } from "./telemetry";

/**
 * The on-device visit counter: how many devices play, and how many come back,
 * with no id. The device keeps the week it first played and the day and week
 * it last played, in `localStorage`. A session sends only three facts, worked
 * out at its first boot: the first-play week (`first_week`), and whether this
 * is the device's first session today (`new_day`) or this week (`new_week`).
 * Counting the sessions that carry `new_week: true` gives weekly active
 * devices, and grouping them by `first_week` gives return curves. Nothing ties
 * two sessions together on the relay's side. Days and weeks are UTC; a week
 * starts on Monday. See `docs/analytics-data-map.md`.
 */

/** The `localStorage` key holding the device's visit record. */
export const VISITS_KEY = "vc-analytics-visits";

/** The `sessionStorage` key holding this tab session's facts, beside the
 *  session id in `analyticsRelay.ts`, and dying with the tab. */
export const SESSION_FACTS_KEY = "vc-analytics-visit";

/** `first_week` for a device that played before the counter existed, so its
 *  real first week is not known. */
export const EARLIER_WEEK = "earlier";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

/** What the device keeps between visits. */
export interface VisitRecord {
  /** The Monday (UTC) of the week the device first played, or {@link EARLIER_WEEK}. */
  first: string;
  /** The last UTC day the device played. */
  day: string;
  /** The Monday (UTC) of the last week the device played. */
  week: string;
}

/** What a session sends, fixed at its first boot. */
export interface SessionFacts {
  returning: boolean;
  first_week: string;
  new_day: boolean;
  new_week: boolean;
}

/** The storage this module reads and writes; the browser's in the game, a fake
 *  in the tests. */
export type VisitStore = Pick<Storage, "getItem" | "setItem">;

/** The UTC day of `now`, as `YYYY-MM-DD`. */
export function utcDay(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

/** The Monday (UTC) of the week holding `now`, as `YYYY-MM-DD`. */
export function utcWeek(now: number): string {
  const sinceMonday = (new Date(now).getUTCDay() + 6) % 7;
  return utcDay(now - sinceMonday * DAY_MS);
}

/** A kept visit record, or undefined when it is missing or not one we wrote. */
export function parseVisitRecord(raw: string | null | undefined): VisitRecord | undefined {
  if (typeof raw !== "string") return undefined;
  try {
    const v = JSON.parse(raw) as Partial<VisitRecord> | null;
    if (!v || typeof v !== "object") return undefined;
    const { first, day, week } = v;
    if (typeof first !== "string" || (first !== EARLIER_WEEK && !DATE.test(first))) return undefined;
    if (typeof day !== "string" || !DATE.test(day)) return undefined;
    if (typeof week !== "string" || !DATE.test(week)) return undefined;
    return { first, day, week };
  } catch {
    return undefined;
  }
}

/**
 * This visit's facts and the record to keep afterward. Pure. With no record, a
 * device that played before (`returning`) gets {@link EARLIER_WEEK} as its first
 * week, since it started before the counter did; a new device gets this week.
 * A day or week counts as new whenever it differs from the kept one, so a clock
 * moved backward reads as a new day rather than a lost one.
 */
export function visitFacts(
  record: VisitRecord | undefined,
  now: number,
  returning: boolean,
): { facts: SessionFacts; next: VisitRecord } {
  const day = utcDay(now);
  const week = utcWeek(now);
  const first = record?.first ?? (returning ? EARLIER_WEEK : week);
  return {
    facts: { returning, first_week: first, new_day: record?.day !== day, new_week: record?.week !== week },
    next: { first, day, week },
  };
}

function parseSessionFacts(raw: string | null | undefined): SessionFacts | undefined {
  if (typeof raw !== "string") return undefined;
  try {
    const v = JSON.parse(raw) as Partial<SessionFacts> | null;
    if (!v || typeof v !== "object") return undefined;
    const { returning, first_week, new_day, new_week } = v;
    if (typeof returning !== "boolean" || typeof new_day !== "boolean" || typeof new_week !== "boolean")
      return undefined;
    if (typeof first_week !== "string" || (first_week !== EARLIER_WEEK && !DATE.test(first_week))) return undefined;
    return { returning, first_week, new_day, new_week };
  } catch {
    return undefined;
  }
}

function safeGet(store: VisitStore | undefined, key: string): string | null | undefined {
  try {
    return store?.getItem(key);
  } catch {
    return undefined;
  }
}

function safeSet(store: VisitStore | undefined, key: string, value: string): void {
  try {
    store?.setItem(key, value);
  } catch {
    /* private mode / disabled storage: this boot's answer stands alone */
  }
}

function browserStore(kind: "localStorage" | "sessionStorage"): VisitStore | undefined {
  try {
    return typeof globalThis[kind] !== "undefined" ? globalThis[kind] : undefined;
  } catch {
    return undefined;
  }
}

/** Where {@link sessionFacts} reads and writes; the live browser by default. */
export interface VisitDeps {
  device: VisitStore | undefined;
  session: VisitStore | undefined;
  /** Whether events leave this page. Off (localhost, the e2e server), the
   *  device record is left alone so a local run never moves a real count. */
  sending: boolean;
}

function liveDeps(): VisitDeps {
  return {
    device: browserStore("localStorage"),
    session: browserStore("sessionStorage"),
    sending: telemetryHostAllowed(),
  };
}

/**
 * The session's facts, fixed at its first boot. A session spans reloads in one
 * tab (an "Update now" reload, a WebGL recovery, a refresh); the first boot's
 * facts are kept in `sessionStorage` and every later boot reuses them, so a
 * reload never flips a new player to returning or claims a second new day. Only
 * that first boot reads and moves the device's record. Storage that throws or
 * is missing falls back to this boot's facts, and with no device record every
 * boot reads as a new day and week (private browsing counts high, not low).
 */
export function sessionFacts(
  onboarded: boolean,
  savedAt: number | undefined,
  now: number,
  deps: VisitDeps = liveDeps(),
): SessionFacts {
  const kept = parseSessionFacts(safeGet(deps.session, SESSION_FACTS_KEY));
  if (kept) return kept;
  const record = parseVisitRecord(safeGet(deps.device, VISITS_KEY));
  const { facts, next } = visitFacts(record, now, playedBefore(onboarded, savedAt));
  if (deps.sending) safeSet(deps.device, VISITS_KEY, JSON.stringify(next));
  safeSet(deps.session, SESSION_FACTS_KEY, JSON.stringify(facts));
  return facts;
}
