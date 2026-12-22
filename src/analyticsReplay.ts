import type { PostHogConfig } from "posthog-js";
import { knownPlayerText, playerTextMatcher, scrubPlayerText, type PlayerTextMatcher } from "./analyticsPlayerText";
import { setRelayLink } from "./analyticsRelay";
import { POSTHOG_API_HOST, POSTHOG_PUBLIC_KEY, POSTHOG_UI_HOST } from "./posthogSetup";

/**
 * Play recordings for a player who said OK (`analyticsConsent.ts`): the
 * windows, menus and clicks, never the tower's canvas or anything typed.
 * posthog-js loads on the first start, keeps one first-party cookie (its
 * visitor id), and records; turning recordings off stops them, deletes that
 * cookie and keeps none again. The anonymous counts keep going through the
 * relay either way; while recording, each count carries the recording's id
 * so the two line up in PostHog.
 */

/** The part of the posthog-js client this module drives. */
export interface ReplayClient {
  init(token: string, config: Partial<PostHogConfig>): unknown;
  register(props: Record<string, unknown>): void;
  set_config(config: Partial<PostHogConfig>): void;
  startSessionRecording(): void;
  stopSessionRecording(): void;
  get_session_id(): string;
}

/** Loads the client. The default pulls the recording chunk. */
export type ReplayLoader = () => Promise<ReplayClient>;

const loadVendor: ReplayLoader = async () => (await import("./replayVendor")).default as unknown as ReplayClient;

/** How long a compiled list of player text is reused while masking. */
export const MASK_REFRESH_MS = 1000;

let matcher: { at: number; value: PlayerTextMatcher } | null = null;

/** `text` with every piece of player text the game knows (tower, file and
 *  room names) replaced, for a recording. The list is rebuilt at most once a
 *  second, since recording masks every text change the page makes. */
export function maskPlayerText(text: string, now: number = Date.now()): string {
  if (!text) return text;
  if (!matcher || now - matcher.at >= MASK_REFRESH_MS)
    matcher = { at: now, value: playerTextMatcher(knownPlayerText()) };
  return scrubPlayerText(text, matcher.value);
}

/** The posthog-js settings: recordings only, nothing captured on its own. */
export function replayConfig(): Partial<PostHogConfig> {
  return {
    api_host: POSTHOG_API_HOST,
    ui_host: POSTHOG_UI_HOST,
    persistence: "cookie",
    cross_subdomain_cookie: false,
    person_profiles: "never",
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: false,
    capture_exceptions: false,
    capture_heatmaps: false,
    capture_dead_clicks: false,
    capture_performance: false,
    enable_recording_console_log: false,
    disable_surveys: true,
    disable_external_dependency_loading: true,
    save_referrer: false,
    save_campaign_params: false,
    session_recording: {
      maskAllInputs: true,
      // Every text node goes through maskPlayerText, which leaves the game's
      // own words alone and replaces only what a player named.
      maskTextSelector: "*",
      maskTextFn: (text: string) => maskPlayerText(text),
      // The tower's canvas is left out: capturing a WebGL canvas costs frames.
      blockSelector: "canvas",
      recordHeaders: false,
      recordBody: false,
    },
  };
}

type State = "off" | "loading" | "on";

let client: ReplayClient | null = null;
let state: State = "off";
/** Set while loading when an Off comes in before the client is ready. */
let wantOff = false;

/** The cookie posthog-js keeps with `persistence: "cookie"`. */
export const REPLAY_COOKIE = `ph_${POSTHOG_PUBLIC_KEY}_posthog`;

function link(c: ReplayClient): void {
  setRelayLink(() => {
    const id = c.get_session_id();
    return id ? { $session_id: id } : null;
  });
}

/** Start recording (loading the client the first time). Never throws; a
 *  load that fails leaves recordings off for this page. */
export async function startRecordings(load: ReplayLoader = loadVendor): Promise<void> {
  wantOff = false;
  if (state !== "off") return;
  try {
    if (client) {
      client.set_config({ disable_persistence: false });
      client.startSessionRecording();
      state = "on";
      link(client);
      return;
    }
    state = "loading";
    const c = await load();
    c.init(POSTHOG_PUBLIC_KEY, replayConfig());
    // The relay never asks PostHog to place an IP; neither do recordings.
    c.register({ $geoip_disable: true });
    client = c;
    state = "on";
    link(c);
    if (wantOff) stopRecordings();
  } catch {
    state = "off";
  }
}

/** Stop recording, forget the visitor id and delete its cookie. Never throws. */
export function stopRecordings(doc: Pick<Document, "cookie"> | null = globalThis.document ?? null): void {
  setRelayLink(null);
  if (state === "loading") {
    wantOff = true;
    return;
  }
  try {
    if (client && state === "on") {
      client.stopSessionRecording();
      client.set_config({ disable_persistence: true });
    }
  } catch {
    /* best-effort: the cookie still goes below */
  }
  state = "off";
  try {
    if (doc) doc.cookie = `${REPLAY_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`;
  } catch {
    /* cookies blocked: there is no cookie to delete */
  }
}

/** Whether recordings run on this page. */
export function recordingsRunning(): boolean {
  return state === "on";
}

/** Forget the module's state (tests only). */
export function resetReplayForTest(): void {
  client = null;
  state = "off";
  wantOff = false;
  matcher = null;
  setRelayLink(null);
}
