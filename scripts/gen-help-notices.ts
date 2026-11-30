/**
 * Writes the player's manual's third-party notices,
 * dist/help/third-party-notices.txt, after the manual's build (help-site's
 * `build` script runs it before scripts/manual-worker.ts, so the sourcemaps
 * and the stylesheet record it removes are gone before the manual's offline
 * worker lists the files it saves). See scripts/help-notices.ts.
 *
 *   node scripts/gen-help-notices.ts
 *
 * Keep this file ERASABLE (see screenshot-env.ts) so `node` runs it directly.
 */
// The license texts it gathers are the notices themselves, so it copies no
// package content into code or assets.
// copies-package: none
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { HELP_NOTICES_FILE } from "../src/build/helpNotices.ts";
import { writeHelpNotices } from "./help-notices.ts";

// VC_HELP_NOTICES_ROOT points the step at a fixture repository (src/tests/helpNotices.test.ts).
// Honored only under vitest, so a stray variable in a real build cannot send the notices elsewhere.
const ROOT =
  (process.env.VITEST ? process.env.VC_HELP_NOTICES_ROOT : undefined) ??
  resolve(dirname(fileURLToPath(import.meta.url)), "..");
const HELP = join(ROOT, "dist", "help");

try {
  const count = writeHelpNotices({
    dist: HELP,
    root: ROOT,
    // The manual's own packages first, then the game's (the components package, lit-html).
    lookup: [join(ROOT, "help-site", "node_modules"), join(ROOT, "node_modules")],
  });
  console.log(`gen-help-notices: ${count} packages -> dist/help/${HELP_NOTICES_FILE}`);
} catch (error) {
  process.stderr.write(`gen-help-notices: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
