/**
 * The desktop build: the game built to be served from local files, which
 * updates only when a new build replaces it.
 *
 * `npm run build:desktop` makes one: the game's build and then the manual's
 * (help-site/), both with `VC_DESKTOP=1`. The page then registers no service
 * worker and polls for no update (src/pwa.ts), offers no Install anywhere
 * (src/pwaInstall.ts `isStandalone`), shows no Sponsor link
 * (src/ui/splashTemplate.ts `sponsorOffered`), and loads no Vercel page
 * scripts while its events still go to `/api/ingest` on whatever host serves
 * it (src/telemetry.ts); the manual offers no Sponsor
 * item (src/ui/helpSiteMenu.ts) and saves no offline worker
 * (src/manual/manualOffline.ts). Its Open and Save As windows offer no folder
 * to link or copy from (src/storage/linkedFolder.ts `foldersOffered`). It asks its host once whether the shell
 * offers the Start menu's Exit (src/ui/desk/shellExit.ts). It keeps its saves and My Towers in
 * files when the shell keeps files for it (src/storage/desktopSaves.ts). Everything else is the
 * same build players get on the web. The page reads
 * the flag through src/deployTarget.ts, and the build's `version.json` carries
 * `"desktop": true` so the app's packaging can refuse a web build.
 *
 * Keep this file ERASABLE (see screenshot-env.ts) so `node` can import it.
 */

/** Whether this build is the desktop build. Fails on a misspelled value
 *  (`VC_DESKTOP=true` would quietly build the web game) and on a Vercel build,
 *  since a deploy with no service worker, Install or page telemetry must never
 *  reach the website. */
export function isDesktopBuild(env: Readonly<Record<string, string | undefined>>): boolean {
  const raw = env.VC_DESKTOP;
  if (raw === undefined || raw === "") return false;
  if (raw !== "1")
    throw new Error(`VC_DESKTOP must be "1" or unset; got "${raw}". Use VC_DESKTOP=1 for a desktop build.`);
  if (env.VERCEL)
    throw new Error(
      "VC_DESKTOP=1 is set in a Vercel build. The desktop build is never deployed to Vercel; remove VC_DESKTOP from the Vercel environment.",
    );
  return true;
}
