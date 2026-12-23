/**
 * Where the play recordings go: the one place that names the analytics
 * address and this project's public key. The anonymous counts take another
 * road (the same-origin `/api/ingest` relay, whose host is the server's
 * `POSTHOG_HOST`).
 */

/** The studio's shared analytics address, PostHog's managed reverse proxy
 *  (posthog-js `api_host`). */
export const POSTHOG_API_HOST = "https://e.gumlark.com";

/** PostHog's app, for the links posthog-js builds (posthog-js `ui_host`). */
export const POSTHOG_UI_HOST = "https://us.posthog.com";

/** The project's public key. It ships in every page that records and can only
 *  send data to the project, never read it. */
export const POSTHOG_PUBLIC_KEY = "phc_oqcJHzUsZBTaXpHkyhuFXFe28T3CJiKc8izPzZTFfUT3";
