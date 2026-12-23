import { DESKTOP_BUILD } from "./deployTarget";
import { automatedBrowser } from "./countRules";
import { telemetryHostAllowed } from "./telemetry";

/**
 * Where the game asks about play recordings. The answer itself, Don't count
 * me and the shared cookies are the studio's, in `@verticopolis/components`
 * `consent/*`, so one answer covers every Verticopolis site.
 */

/** What decides whether the question is offered at all. */
export interface RecordingsPlace {
  /** The desktop build other games bundle, which has its own privacy terms. */
  readonly desktop: boolean;
  /** Whether this page sends anything (`countRules.ts`): false on a host that
   *  sends nothing, on a `?count=off` tab, after Don't count me, and when the
   *  browser sends Global Privacy Control or Do Not Track. */
  readonly sending: boolean;
  /** An automated browser: a test runner, a crawler or an agent's browser. */
  readonly automated: boolean;
  /** The live site (verticopolis.com). Staging and previews, which only the
   *  team visits, are not offered recordings for now. */
  readonly live: boolean;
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
    automated: automatedBrowser(globalThis.navigator),
    live: liveSiteHost(globalThis.location?.hostname ?? ""),
  };
}

/** Whether this page may ask about recordings and record: never in the
 *  desktop build, on a page that sends nothing, in an automated browser, or
 *  anywhere but the live site. */
export function recordingsOffered(place: RecordingsPlace = livePlace()): boolean {
  return !place.desktop && place.sending && !place.automated && place.live;
}
