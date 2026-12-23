import { DESKTOP_BUILD } from "./deployTarget";
import { globalPrivacyControl } from "./analyticsVisits";
import { telemetryHostAllowed } from "./telemetry";

/**
 * The player's answer to "Can we record how you play?": a cookie and play
 * recordings only after an OK. The answer is one word in its own cookie,
 * shared by every verticopolis.com site so one answer covers them all. It
 * holds no id; with no answer nothing is recorded.
 */

/** What the player said: `yes` to recordings, `no` to them. */
export type RecordingsAnswer = "yes" | "no";

/** The cookie the answer rides. */
export const CONSENT_COOKIE = "vc-consent";

/** How long the answer is kept: a year, in seconds. */
export const CONSENT_MAX_AGE_S = 31_536_000;

/** The page's cookies and host, where the answer is read and written. */
export interface CookiePage {
  cookie: string;
  readonly hostname: string;
}

function livePage(): CookiePage | undefined {
  if (typeof document === "undefined" || typeof location === "undefined") return undefined;
  return {
    get cookie() {
      return document.cookie;
    },
    set cookie(value: string) {
      document.cookie = value;
    },
    hostname: location.hostname,
  };
}

/** The cookie domain that shares the answer across verticopolis.com and its
 *  subdomains, or null on any other host (a Vercel preview, a local build),
 *  where the cookie stays on that host. */
export function consentCookieDomain(hostname: string): string | null {
  const host = hostname.replace(/\.$/, "");
  return host === "verticopolis.com" || host.endsWith(".verticopolis.com") ? "verticopolis.com" : null;
}

/** The kept answer, or null when the player has not answered (or cookies are
 *  blocked, which reads as no answer and so as no recording). */
export function readRecordingsAnswer(page: CookiePage | undefined = livePage()): RecordingsAnswer | null {
  try {
    const prefix = `${CONSENT_COOKIE}=`;
    const pair = page?.cookie
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(prefix));
    const value = pair?.slice(prefix.length);
    return value === "yes" || value === "no" ? value : null;
  } catch {
    return null;
  }
}

/** Keep the answer. Blocked cookies keep it for this page only, through the
 *  caller's own state. */
export function saveRecordingsAnswer(answer: RecordingsAnswer, page: CookiePage | undefined = livePage()): void {
  if (!page) return;
  try {
    const domain = consentCookieDomain(page.hostname);
    const shared = domain ? `; Domain=${domain}; Secure` : "";
    page.cookie = `${CONSENT_COOKIE}=${answer}; Max-Age=${CONSENT_MAX_AGE_S}; Path=/; SameSite=Lax${shared}`;
  } catch {
    /* cookies blocked: the answer lasts this page only */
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
  /** An automated browser: a test runner, a crawler or an agent's browser. */
  readonly automated: boolean;
  /** The live site (verticopolis.com). Staging and previews, which only the
   *  team visits, are not offered recordings for now. */
  readonly live: boolean;
}

const AUTOMATED_AGENT = /bot|crawl|spider|headless|lighthouse/i;

/** Whether the browser says it is automated, by `navigator.webdriver` or its
 *  user agent. */
export function automatedBrowser(nav: Pick<Navigator, "webdriver" | "userAgent"> | undefined): boolean {
  if (!nav) return false;
  return nav.webdriver === true || AUTOMATED_AGENT.test(nav.userAgent ?? "");
}

/** Whether a host is the live site, with or without `www.`. */
export function liveSiteHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return host === "verticopolis.com" || host === "www.verticopolis.com";
}

function livePlace(): RecordingsPlace {
  return {
    desktop: DESKTOP_BUILD,
    sending: telemetryHostAllowed(),
    objected: globalPrivacyControl(),
    automated: automatedBrowser(globalThis.navigator),
    live: liveSiteHost(globalThis.location?.hostname ?? ""),
  };
}

/** Whether this page may ask about recordings and record: never in the
 *  desktop build, on a host that sends nothing, under Global Privacy
 *  Control, in an automated browser, or anywhere but the live site. */
export function recordingsOffered(place: RecordingsPlace = livePlace()): boolean {
  return !place.desktop && place.sending && !place.objected && !place.automated && place.live;
}
