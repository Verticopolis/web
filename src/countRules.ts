import { mayCount } from "@verticopolis/components/consent/counting";
import { DESKTOP_BUILD } from "./deployTarget";
import { pageEnvironment, type PageEnvironment } from "./pageEnvironment";

/**
 * Who is counted, shared by every verticopolis.com site and decided before
 * the first send. "Sends nothing" means no events, errors, recordings,
 * Vercel Analytics or Speed Insights.
 *
 * 1. An automated browser (a test runner, a crawler, an agent's browser)
 *    sends nothing.
 * 2. A preview build sends nothing. The live site and staging count an
 *    ordinary person's visit.
 * 3. `?count=off` sends nothing from this tab until it is closed, on every
 *    page of the site; `?count=on` counts the tab again.
 * 4. `?count=test` counts this tab even in an automated browser or a
 *    preview, with the true `environment` and `is_test: true`, to check the
 *    counting itself. It turns on nothing that the visitor's own choices
 *    turn off.
 * 5. A visitor who chose Don't count me on any Verticopolis site, or whose
 *    browser sends Global Privacy Control or Do Not Track, sends nothing,
 *    whatever `?count=` says. The desktop build other games bundle has its
 *    own terms and setting, so this rule is for the web.
 */

/** The tab's choice from `?count=`, kept in `sessionStorage` under this key. */
export const COUNT_KEY = "vc-count";

/** A tab that counts nothing, or counts as a test. */
export type CountMode = "off" | "test";

/** The part of `sessionStorage` the tab's choice needs. */
export interface TabStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function asMode(value: string | null | undefined): CountMode | null {
  return value === "off" || value === "test" ? value : null;
}

/**
 * Take `?count=` from the address into the tab and return the tab's choice.
 * `off` and `test` stay for the tab; `on` clears them. When storage is
 * blocked the address still counts for this page.
 */
export function tabCountMode(search: string, store: TabStore | undefined): CountMode | null {
  let asked: string | null;
  try {
    asked = new URLSearchParams(search).get("count");
  } catch {
    asked = null;
  }
  try {
    const askedMode = asMode(asked);
    if (askedMode) store?.setItem(COUNT_KEY, askedMode);
    else if (asked === "on") store?.removeItem(COUNT_KEY);
    return asMode(store?.getItem(COUNT_KEY)) ?? (store ? null : askedMode);
  } catch {
    return asMode(asked);
  }
}

const AUTOMATED_AGENT = /bot|crawl|spider|headless|lighthouse/i;

/** Whether the browser says it is automated, by `navigator.webdriver` or its
 *  user agent. */
export function automatedBrowser(nav: Pick<Navigator, "webdriver" | "userAgent"> | undefined): boolean {
  if (!nav) return false;
  return nav.webdriver === true || AUTOMATED_AGENT.test(nav.userAgent ?? "");
}

/** What the rules read about the page. */
export interface CountPlace {
  readonly environment: PageEnvironment;
  readonly automated: boolean;
  readonly mode: CountMode | null;
  /** The visitor asked not to be counted (rule 5). */
  readonly refused: boolean;
}

/** What the rules decide: whether anything leaves the page, and whether it
 *  is marked as a test. */
export interface CountDecision {
  readonly send: boolean;
  readonly test: boolean;
  readonly environment: PageEnvironment;
}

/** Apply the rules to a page. */
export function countDecision(place: CountPlace): CountDecision {
  const { environment } = place;
  if (place.refused || place.mode === "off") return { send: false, test: false, environment };
  if (place.mode === "test") return { send: true, test: true, environment };
  return { send: !place.automated && environment !== "preview", test: false, environment };
}

function tabStore(): TabStore | undefined {
  try {
    return typeof sessionStorage !== "undefined" ? sessionStorage : undefined;
  } catch {
    return undefined;
  }
}

/** This tab's `?count=` choice now, for a link that opens another of our
 *  sites, whose own tab storage starts empty. */
export function tabCountChoice(): CountMode | null {
  return tabCountMode(globalThis.location?.search ?? "", tabStore());
}

let decided: { key: string; decision: CountDecision } | undefined;

/** Rule 5 for this page, read once: the cookie and the browser's settings do
 *  not change under a running page except through {@link stopCountingHere}. */
let refusedHere: boolean | undefined;

function visitorRefused(): boolean {
  if (DESKTOP_BUILD) return false;
  try {
    refusedHere ??= !mayCount();
  } catch {
    refusedHere = false;
  }
  return refusedHere;
}

/** Don't count me was just chosen on this page: send nothing from now on. */
export function stopCountingHere(): void {
  refusedHere = true;
  decided = undefined;
}

/** Forget the page's decision (tests only). */
export function resetCountingForTest(): void {
  refusedHere = undefined;
  decided = undefined;
}

/**
 * This page's decision. The first call takes `?count=` into the tab; later
 * calls reuse the answer until the address or the browser changes, since
 * every event asks.
 */
export function pageCounting(): CountDecision {
  const hostname = globalThis.location?.hostname ?? "";
  const search = globalThis.location?.search ?? "";
  const nav = globalThis.navigator as Navigator | undefined;
  const key = `${hostname}|${search}|${String(nav?.webdriver)}|${nav?.userAgent ?? ""}`;
  if (decided?.key === key) return decided.decision;
  const decision = countDecision({
    environment: DESKTOP_BUILD ? "production" : pageEnvironment(hostname),
    automated: automatedBrowser(nav),
    mode: tabCountMode(search, tabStore()),
    refused: visitorRefused(),
  });
  decided = { key, decision };
  return decision;
}

/** The properties every event, error and recording carries: the site, and
 *  `is_test` on a counting check. */
export function countProperties(decision: CountDecision = pageCounting()): {
  environment: PageEnvironment;
  is_test?: true;
} {
  return decision.test ? { environment: decision.environment, is_test: true } : { environment: decision.environment };
}
