import { mayCount } from "@verticopolis/components/consent/counting";
import { playedBefore } from "./analyticsEnrichment";
import { DESKTOP_BUILD } from "./deployTarget";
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
 * starts on Monday. The record lasts {@link NOTE_MONTHS} months from the day it
 * was started, however often the device plays, and then starts over. See
 * `docs/analytics-data-map.md`.
 */

/** The `localStorage` key holding the device's visit record. */
export const VISITS_KEY = "vc-analytics-visits";

/** The `sessionStorage` key holding this tab session's facts, beside the
 *  session id in `analyticsRelay.ts`, and dying with the tab. */
export const SESSION_FACTS_KEY = "vc-analytics-visit";

/** `first_week` for a device that played before the counter existed, so its
 *  real first week is not known. */
export const EARLIER_WEEK = "earlier";

/** How many months a visit record lasts from the day it was started: the cap
 *  CNIL sets for an audience-measurement tracker. A visit never extends it. */
export const NOTE_MONTHS = 13;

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
  /** The UTC day this record was started; it expires {@link NOTE_MONTHS} months later. */
  made: string;
}

/** The visit counter's three fields, all sent or none. */
export interface CounterFacts {
  first_week: string;
  new_day: boolean;
  new_week: boolean;
}

/** What a session sends, fixed at its first boot. The counter's fields are
 *  left out where the visitor objects ({@link VisitDeps.objected}). */
export interface SessionFacts extends Partial<CounterFacts> {
  returning: boolean;
}

/** The storage this module reads and writes; the browser's in the game, a fake
 *  in the tests. */
export type VisitStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The UTC day of `now`, as `YYYY-MM-DD`. */
export function utcDay(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

/** The Monday (UTC) of the week holding `now`, as `YYYY-MM-DD`. */
export function utcWeek(now: number): string {
  const sinceMonday = (new Date(now).getUTCDay() + 6) % 7;
  return utcDay(now - sinceMonday * DAY_MS);
}

/** Whether a record started on `made` has expired by `now`: {@link NOTE_MONTHS}
 *  calendar months later, on the same day of the month or the month's last day
 *  when it is shorter. */
export function noteExpired(made: string, now: number): boolean {
  const [year, month, day] = made.split("-").map(Number);
  const target = month - 1 + NOTE_MONTHS;
  const lastDay = new Date(Date.UTC(year, target + 1, 0)).getUTCDate();
  return now >= Date.UTC(year, target, Math.min(day, lastDay));
}

/** Whether `v` is a real UTC day as `YYYY-MM-DD` (so `2026-02-31` is not). */
function isDay(v: unknown): v is string {
  if (typeof v !== "string" || !DATE.test(v)) return false;
  const at = Date.parse(`${v}T00:00:00Z`);
  return Number.isFinite(at) && utcDay(at) === v;
}

/** Whether `v` is a real day that is a Monday, the start of a week. */
function isMonday(v: unknown): v is string {
  return isDay(v) && new Date(`${v}T00:00:00Z`).getUTCDay() === 1;
}

/** A first-play week as the game writes it: a Monday or {@link EARLIER_WEEK}. */
function isFirstWeek(v: unknown): v is string {
  return v === EARLIER_WEEK || isMonday(v);
}

/** A kept visit record, or undefined when it is missing or not one we wrote. */
export function parseVisitRecord(raw: string | null | undefined): VisitRecord | undefined {
  if (typeof raw !== "string") return undefined;
  try {
    const v = JSON.parse(raw) as Partial<VisitRecord> | null;
    if (!v || typeof v !== "object") return undefined;
    const { first, day, week, made } = v;
    if (!isFirstWeek(first) || !isDay(day) || !isMonday(week) || !isDay(made)) return undefined;
    return { first, day, week, made };
  } catch {
    return undefined;
  }
}

/**
 * This visit's facts and the record to keep afterward. Pure. With no record, a
 * device that played before (`returning`) gets {@link EARLIER_WEEK} as its first
 * week, since it started before the counter did; a new device gets this week.
 * A day or week counts as new whenever it differs from the kept one, so a clock
 * moved backward reads as a new day rather than a lost one. An expired record is
 * dropped unread and a new one starts, so on that day the device counts as new
 * for the day and week, and as {@link EARLIER_WEEK} if it played before.
 */
export function visitFacts(
  record: VisitRecord | undefined,
  now: number,
  returning: boolean,
): { facts: SessionFacts & CounterFacts; next: VisitRecord } {
  const day = utcDay(now);
  const week = utcWeek(now);
  const kept = record && !noteExpired(record.made, now) ? record : undefined;
  const first = kept?.first ?? (returning ? EARLIER_WEEK : week);
  return {
    facts: { returning, first_week: first, new_day: kept?.day !== day, new_week: kept?.week !== week },
    next: { first, day, week, made: kept?.made ?? day },
  };
}

function parseSessionFacts(raw: string | null | undefined): SessionFacts | undefined {
  if (typeof raw !== "string") return undefined;
  try {
    const v = JSON.parse(raw) as Partial<SessionFacts> | null;
    if (!v || typeof v !== "object") return undefined;
    const { returning, first_week, new_day, new_week } = v;
    if (typeof returning !== "boolean") return undefined;
    if (first_week === undefined && new_day === undefined && new_week === undefined) return { returning };
    if (typeof new_day !== "boolean" || typeof new_week !== "boolean" || !isFirstWeek(first_week)) return undefined;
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

function safeRemove(store: VisitStore | undefined, key: string): void {
  try {
    store?.removeItem(key);
  } catch {
    /* private mode / disabled storage: nothing kept to remove */
  }
}

function browserStore(kind: "localStorage" | "sessionStorage"): VisitStore | undefined {
  try {
    return typeof globalThis[kind] !== "undefined" ? globalThis[kind] : undefined;
  } catch {
    return undefined;
  }
}

/** Remove the device's visit record at once, for Don't count me chosen
 *  mid-page; a later boot would also remove it unread. */
export function forgetVisitRecord(device: VisitStore | undefined = browserStore("localStorage")): void {
  safeRemove(device, VISITS_KEY);
}

/** Where {@link sessionFacts} reads and writes; the live browser by default. */
export interface VisitDeps {
  device: VisitStore | undefined;
  session: VisitStore | undefined;
  /** Whether events leave this page. Off (localhost, the e2e server), the
   *  device record is left alone so a local run never moves a real count. */
  sending: boolean;
  /** Whether the visitor asked not to be counted: Don't count me, Global
   *  Privacy Control or Do Not Track (`countRules.ts`, rule 5). Nothing is
   *  sent then; the device record is removed unread and never written. */
  objected: boolean;
}

/** Whether the visitor asked not to be counted, on the web. */
function visitorObjects(): boolean {
  try {
    return !DESKTOP_BUILD && !mayCount();
  } catch {
    return false;
  }
}

function liveDeps(): VisitDeps {
  return {
    device: browserStore("localStorage"),
    session: browserStore("sessionStorage"),
    sending: telemetryHostAllowed(),
    objected: visitorObjects(),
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
 * A visitor who objects keeps only `returning` for the tab (counter facts
 * kept from before are dropped), and a device record written before then is
 * removed unread.
 */
export function sessionFacts(
  onboarded: boolean,
  savedAt: number | undefined,
  now: number,
  deps: VisitDeps = liveDeps(),
): SessionFacts {
  const kept = parseSessionFacts(safeGet(deps.session, SESSION_FACTS_KEY));
  if (deps.objected) {
    safeRemove(deps.device, VISITS_KEY);
    const facts: SessionFacts = { returning: kept ? kept.returning : playedBefore(onboarded, savedAt) };
    if (!kept || kept.first_week !== undefined) safeSet(deps.session, SESSION_FACTS_KEY, JSON.stringify(facts));
    return facts;
  }
  if (kept) return kept;
  const record = parseVisitRecord(safeGet(deps.device, VISITS_KEY));
  const { facts, next } = visitFacts(record, now, playedBefore(onboarded, savedAt));
  if (deps.sending) safeSet(deps.device, VISITS_KEY, JSON.stringify(next));
  safeSet(deps.session, SESSION_FACTS_KEY, JSON.stringify(facts));
  return facts;
}
