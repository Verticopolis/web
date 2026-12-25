// @ts-check
// The player help site at help.verticopolis.com: the player's manual, written
// in src/content/docs/. The game shows one of its pages itself, the Classic and
// Modern summary when you found a tower (src/ui/templates/compare.ts, compiled by
// src/build/helpMarkdown.ts), so the two never disagree. The look is the
// docs sites' shared Starlight theme, title bar and title screen from
// @verticopolis/components (the engine docs draw the same), over the game's
// retro-tokens.css, with a few help-only rules in src/styles/help.css.
//
// It builds into the game's dist/help/ (scripts/vercel-build.sh runs it after
// the game's own build), so the manual ships with every deploy of the game.
// A production build puts it at the root of help.verticopolis.com
// (VC_HELP_ORIGIN, site.mjs), which vercel.json serves from dist/help/; every
// other build keeps it under /help on the game's own host. The game's service
// worker leaves /help/ alone; the manual has its own (dist/help/sw.js, written
// after the build by scripts/manual-worker.ts), which saves it for offline
// reading.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import starlight from "@astrojs/starlight";
import { satteri } from "@astrojs/markdown-satteri";
import { GITHUB } from "./site.mjs";
import { isDesktopBuild } from "../src/build/desktopBuild.ts";
import { HELP_STYLESHEET_RECORD, stylesheetPackageDir } from "../src/build/helpNotices.ts";
import {
  HELP_BASE,
  OLD_ANCHORS,
  SITE_ORIGIN,
  oldAnchorRedirects,
  schemeBootScript,
  sharedHead,
  sidebarFor,
  siteLinks,
} from "./site.mjs";

/** Whether this is the desktop build (VC_DESKTOP=1, src/build/desktopBuild.ts). */
const desktop = isDesktopBuild(process.env);

const site = dirname(fileURLToPath(import.meta.url));
const repo = resolve(site, "..");
const components = join(repo, "node_modules/@verticopolis/components");

/** The same compile-time constants the game's Vite build defines, for the
 *  game modules the site shares (telemetry and the from-game link handling). */
const appVersion = JSON.parse(readFileSync(join(repo, "package.json"), "utf8")).version;
let appSha = "unknown";
try {
  appSha = execSync("git rev-parse --short HEAD", { cwd: repo, stdio: ["ignore", "pipe", "ignore"] })
    .toString()
    .trim();
} catch {
  // Outside a checkout the build still works; the SHA reads "unknown".
}

/**
 * What the manual's third-party notices need from its build
 * (scripts/gen-help-notices.ts, src/build/helpNotices.ts): hidden sourcemaps,
 * which list the packages in each script and which that step reads and then
 * removes, and a record of the package stylesheets the build loaded, since
 * Vite writes no CSS sourcemap.
 * @returns {import("astro").AstroIntegration}
 */
function noticesRecord() {
  /** @type {Set<string>} */
  const stylesheets = new Set();
  return {
    name: "verticopolis-notices-record",
    hooks: {
      "astro:config:setup": ({ updateConfig }) => {
        updateConfig({
          vite: {
            build: { sourcemap: "hidden" },
            plugins: [
              {
                name: "verticopolis-package-stylesheets",
                enforce: "pre",
                transform(_code, id) {
                  const dir = stylesheetPackageDir(id);
                  if (dir) stylesheets.add(dir);
                },
              },
            ],
          },
        });
      },
      "astro:build:done": ({ dir }) => {
        writeFileSync(join(fileURLToPath(dir), HELP_STYLESHEET_RECORD), JSON.stringify([...stylesheets].sort()));
      },
    },
  };
}

export default defineConfig({
  site: SITE_ORIGIN,
  base: HELP_BASE,
  outDir: join(repo, "dist", "help"),
  trailingSlash: "ignore",
  // Astro keeps rendered pages in its cache and does not re-render them when
  // only the desktop switch changes, so the desktop build keeps its own.
  ...(desktop ? { cacheDir: "./node_modules/.astro-desktop" } : {}),
  // Starlight adds its own plugins (asides, heading links) to this processor.
  markdown: { processor: satteri({ hastPlugins: [siteLinks(desktop)] }) },
  vite: {
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
      __APP_SHA__: JSON.stringify(appSha),
      // The help site is never a tooling build (no window.game handle).
      __TOOLING_BUILD__: "false",
      __HELP_ORIGIN__: JSON.stringify(process.env.VC_HELP_ORIGIN ?? ""),
      // The desktop build (VC_DESKTOP=1, src/build/desktopBuild.ts): the
      // manual then offers no Sponsor item, saves no offline worker and sends
      // no analytics, like the game it ships with.
      __DESKTOP_BUILD__: JSON.stringify(desktop),
    },
    server: { fs: { allow: [repo] } },
  },
  integrations: [
    // Starlight adds its own site map when the config has none. This one leaves
    // out the Privacy page: the web sends its address on to the studio's policy
    // (vercel.json), and a site map lists only pages that answer themselves.
    sitemap({ filter: (page) => new URL(page).pathname !== `${HELP_BASE}/privacy/` }),
    starlight({
      title: "Verticopolis™ Help",
      description: "How to build, run and grow a tower in Verticopolis, the free tower building game in your browser.",
      logo: { src: "./src/assets/logo.png", alt: "Verticopolis" },
      favicon: "/favicon.png",
      // The title bar draws GitHub on a wide screen; on a phone Starlight puts
      // this link at the foot of the menu.
      social: [{ icon: "github", label: "GitHub", href: GITHUB }],
      // The site-wide "Page not found" page is the game's own (src/404.html).
      disable404Route: true,
      components: {
        Head: "./src/components/Head.astro",
        Header: "./src/components/Header.astro",
        Hero: "./src/components/Hero.astro",
      },
      customCss: [
        // The game's chrome tokens, the docs sites' theme (with the title
        // screen and its skyline), the title bar and the menu bar, from the
        // components package the game installs (the help site builds after
        // the game's npm ci).
        join(components, "lib/styles/retro-tokens.css"),
        join(components, "lib/styles/starlight-theme.css"),
        join(components, "lib/styles/title-bar.css"),
        join(components, "lib/styles/menu-bar.css"),
        "./src/styles/help.css",
        "./src/styles/help-schemes.css",
      ],
      // The components put their CSS in the `vc` layer; Starlight's goes in `starlight`.
      // This order statement comes first, before any components sheet (a window
      // module's import lands ahead of customCss), so the components win over Starlight.
      head: [
        { tag: "style", content: "@layer starlight, vc;" },
        ...sharedHead,
        { tag: /** @type {const} */ ("script"), content: schemeBootScript() },
        {
          tag: /** @type {const} */ ("script"),
          content: oldAnchorRedirects(OLD_ANCHORS),
        },
      ],
      sidebar: sidebarFor(desktop),
    }),
    noticesRecord(),
  ],
});
