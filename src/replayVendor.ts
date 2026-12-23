/**
 * The recording client, in its own chunk: loaded only after a player says OK
 * to recordings (`analyticsReplay.ts`), so no other player downloads it. The
 * build without external loading plus its bundled recorder means nothing is
 * fetched from a third-party script host; the chunk stays out of the offline
 * precache (vite.config.ts) since recordings need a connection anyway.
 */
import posthog from "posthog-js/dist/module.no-external";
import "posthog-js/dist/posthog-recorder";

export default posthog;
