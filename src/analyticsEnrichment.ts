import { APP_VERSION } from "./appVersion";
import type { EventProps } from "./analyticsAdapter";
import { DESKTOP_BUILD } from "./deployTarget";

/**
 * On-device, cookieless enrichment for the gameplay analytics events (S4). Every
 * value here is a COARSE, ANONYMOUS bucket computed once at boot from state the
 * device already holds: the URL the app launched with, the loaded tower's
 * in-game age, and the autosave's write time. Nothing
 * here is an identifier, and nothing crosses a session or a device, so this
 * stays inside the migration's cookieless / banner-free invariant. The one thing
 * kept is the session's `returning` answer, in this tab's `sessionStorage`
 * beside the session id (see {@link keptSessionReturning}). `analytics.ts`
 * merges the result into every event.
 *
 * The Tier 3 persistent, save-derived `distinct_id` that would LEAVE the device
 * (true per-cohort return curves) is deliberately NOT here: it is a persistent
 * online identifier that re-triggers consent (GDPR/ePrivacy, Apple ATT) and is
 * parked at the E4 monetization gate (see the epic's S4 plan).
 */

/**
 * The RUNTIME SURFACE a session is played on (resolves AUD-036, closes #710):
 * the browser game, the Android TWA, which loads the same live site with a
 * `?src=twa` start-URL marker, or the desktop build (src/build/desktopBuild.ts).
 * Closed set; {@link PLATFORM_LABELS} is its
 * runtime twin, pinned against this union in `analyticsEnrichment.test.ts`.
 */
export type PlatformLabel = "web" | "twa" | "desktop";

/** Every {@link PlatformLabel}, for the tests that pin the set closed. */
export const PLATFORM_LABELS = ["web", "twa", "desktop"] as const;

/**
 * The COMMERCIAL CHANNEL a session arrived through, emitted as
 * `distribution_channel`. Every surface the browser game runs on is its own
 * channel, so the values mirror {@link PlatformLabel}; the dimension stays so
 * the dashboards that break down by it keep working.
 *
 * Named DISTRIBUTION channel because PostHog already ships a built-in
 * `$channel_type` ("Channel type": direct / organic / paid / referral), and a
 * bare `channel` would read as marketing attribution.
 */
export type DistributionChannelLabel = PlatformLabel;

/** Every {@link DistributionChannelLabel}; see {@link PLATFORM_LABELS}. */
export const DISTRIBUTION_CHANNEL_LABELS = PLATFORM_LABELS;

/**
 * Resolve the platform label: the desktop build reads `desktop`; otherwise the
 * launch URL's TWA start-URL marker (`?src=twa`) reads `twa`, everything else
 * `web`. Pure, so it is unit-testable without faking the location.
 */
export function resolvePlatformLabel(search: string, desktopBuild = false): PlatformLabel {
  if (desktopBuild) return "desktop";
  try {
    if (new URLSearchParams(search).get("src") === "twa") return "twa";
  } catch {
    /* a malformed query string is not a TWA marker; fall through to web */
  }
  return "web";
}

/**
 * The live platform dimension: the launch URL's query string through
 * {@link resolvePlatformLabel}. The `?src=twa` marker rides the TWA's start-URL
 * launch navigation, which is exactly the boot moment this is computed at.
 * Best-effort: a missing `window` reads as `web`.
 */
export function platformLabel(): PlatformLabel {
  let search = "";
  try {
    search = window.location.search;
  } catch {
    /* no window (server-side / worker): treat as the plain web default */
  }
  return resolvePlatformLabel(search, DESKTOP_BUILD);
}

/** The live distribution-channel dimension. Takes the platform the caller
 *  already resolved, so the two dimensions are computed from one read and
 *  cannot disagree. */
export function distributionChannelLabel(platform: PlatformLabel): DistributionChannelLabel {
  return platform;
}

/**
 * Coarse tenure bucket from the loaded tower's in-game age in whole days (the
 * clock's `day`, 0 on a fresh tower). An anonymous on-device progression signal,
 * never an id. A missing, non-finite, or negative value reads as `unknown`.
 */
export function tenureBucket(day: number | undefined): string {
  if (day === undefined || !Number.isFinite(day) || day < 0) return "unknown";
  if (day < 1) return "d0";
  if (day < 7) return "d1-6";
  if (day < 30) return "d7-29";
  return "d30+";
}

/**
 * Coarse return-recency bucket (Tier 2) from the wall-clock milliseconds since
 * the last autosave write. Answers "came back within 1d / 7d / 30d" while the
 * interval is computed on-device and emitted only as a bucket: no timestamp and
 * no id leave the device, so the retention-shaped signal stays cookieless. A
 * missing, non-finite, or negative delta (no save, or a clock skew) reads as
 * `unknown`.
 */
export function recencyBucket(msSinceSave: number | undefined): string {
  if (msSinceSave === undefined || !Number.isFinite(msSinceSave) || msSinceSave < 0) return "unknown";
  const days = msSinceSave / 86_400_000;
  if (days < 1) return "1d";
  if (days < 7) return "7d";
  if (days < 30) return "30d";
  return "30d+";
}

/**
 * Coarse display-mode bucket: whether the app is running installed
 * (`standalone`) or in a browser tab (`browser`). An anonymous on-device
 * signal that lets the install-affordance's reach be read without any
 * player-facing telemetry (SPEC-pwa-install CAP-4). The impure standalone
 * probe (matchMedia / navigator.standalone) lives in `pwaInstall.ts`; this
 * takes the resolved boolean so it stays a pure, unit-testable mapping.
 */
export function displayModeBucket(standalone: boolean): string {
  return standalone ? "standalone" : "browser";
}

/**
 * Whether this device played before this session began: the player finished or
 * skipped the first-run checklist, or a tower is saved on the device. The game
 * itself treats a saved tower as a returning player (the title screen offers
 * Continue), so a player who comes back without ever finishing the checklist
 * counts as returning too. Before this, only the checklist counted, and about a
 * third of the sessions from devices that had played before read as new.
 * A non-positive `savedAt` is a forged or corrupt stamp and does not count.
 */
export function playedBefore(onboarded: boolean, savedAt: number | undefined): boolean {
  return onboarded || (savedAt !== undefined && Number.isFinite(savedAt) && savedAt > 0);
}

/** The `sessionStorage` key holding this tab session's `returning` answer,
 *  beside the session id in `analyticsRelay.ts`, and dying with the tab. */
export const RETURNING_KEY = "vc-analytics-returning";

/** The storage {@link keptSessionReturning} reads and writes; `sessionStorage`
 *  in the game, a fake in the tests. */
export type ReturningStore = Pick<Storage, "getItem" | "setItem">;

function liveSessionStorage(): ReturningStore | undefined {
  try {
    return typeof sessionStorage !== "undefined" ? sessionStorage : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The session's `returning` answer, fixed at its first boot. A session spans
 * reloads in one tab (an "Update now" reload, a WebGL recovery, a refresh), and
 * by the second boot a new player may have an autosave or a finished checklist,
 * which would flip one session from new to returning halfway through. The first
 * boot's answer is kept in this tab's `sessionStorage` and every later boot of
 * the session reuses it. Unreadable or missing storage falls back to the answer
 * computed now, which is what the game sent before.
 */
export function keptSessionReturning(computed: boolean, store = liveSessionStorage()): boolean {
  try {
    const kept = store?.getItem(RETURNING_KEY);
    if (kept === "1") return true;
    if (kept === "0") return false;
    store?.setItem(RETURNING_KEY, computed ? "1" : "0");
  } catch {
    /* private mode / disabled storage: this boot's answer stands alone */
  }
  return computed;
}

/** The boot flow's `returning` answer: {@link playedBefore}, kept for the tab
 *  session by {@link keptSessionReturning}. */
export function sessionReturning(onboarded: boolean, savedAt: number | undefined): boolean {
  return keptSessionReturning(playedBefore(onboarded, savedAt));
}

/**
 * Assemble the boot-time common props merged into every event. Pure: the boot
 * flow reads the live signals (`platform` and `distributionChannel` from the
 * build and the injected port, `onboarded` from the device, `tenureDay` off the
 * loaded tower, `savedAt` off the autosave, `standalone` off the display mode,
 * `now` the boot clock) and passes them in, so the field mapping and the recency
 * delta are unit-testable without the boot harness. `returning` is the
 * session's kept answer when the boot flow passes one (`keptReturning`, from
 * {@link sessionReturning}), otherwise {@link playedBefore} on the
 * onboarding flag and the save time.
 *
 * The two dimensions ride together because they answer two halves of one
 * question and are useless apart: a `desktop` platform with no channel cannot
 * say which store, and a `steam` channel with no platform loses the surface. The
 * boot flow resolves the channel FROM the platform
 * ({@link distributionChannelLabel}), so the pair cannot disagree.
 */
export function bootCommonProps(input: {
  platform: PlatformLabel;
  distributionChannel: DistributionChannelLabel;
  onboarded: boolean;
  tenureDay: number | undefined;
  savedAt: number | undefined;
  standalone: boolean;
  /** The appearance scheme the page wears (Options > Appearance…). */
  scheme: string;
  now: number;
  /** This tab session's `returning` answer from its first boot, if kept. */
  keptReturning?: boolean;
}): EventProps {
  // A real save time is a positive epoch-ms stamp. A non-positive savedAt is a
  // forged or corrupt value (parseSavedAt admits the whole Date range, including
  // pre-epoch negatives), so treat it as absent: a bare `now - savedAt` on a
  // negative stamp would be an inflated positive delta that lands in a confident
  // "30d+" bucket, whereas a forgery must read as "unknown" (the same
  // forged-reads-as-absent posture the recency source claims).
  const msSinceSave = input.savedAt !== undefined && input.savedAt > 0 ? input.now - input.savedAt : undefined;
  return {
    platform: input.platform,
    distribution_channel: input.distributionChannel,
    // The build the CLIENT is running, read here so no caller can drop or
    // misstate it (#805). It has to come from the client and cannot be stamped
    // server-side like `environment`: the service worker precaches the bundle,
    // so a returning player keeps running an older build until the worker
    // updates. A relay-stamped version would label those sessions with
    // whatever release was deployed at the time. Untrusted, like every other
    // client-supplied dimension here.
    version: APP_VERSION,
    returning: input.keptReturning ?? playedBefore(input.onboarded, input.savedAt),
    tenure: tenureBucket(input.tenureDay),
    recency: recencyBucket(msSinceSave),
    display: displayModeBucket(input.standalone),
    // The player's appearance scheme (`standard`, `skyline` or
    // `high_contrast`), so any event splits by look. Updated in place when the
    // Appearance dialog changes it (`game/appearanceWiring.ts`).
    scheme: input.scheme,
  };
}
