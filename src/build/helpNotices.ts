/**
 * Third-party license notices for the player's manual (help-site/, built into
 * dist/help/). The game's notices (scripts/gen-third-party-notices.ts, #951)
 * are written right after the game's own build, before the manual exists, so
 * the manual writes its own `dist/help/third-party-notices.txt` from what its
 * build shipped (scripts/gen-help-notices.ts). These are the pure rules that
 * step reads; scripts/help-notices.ts does the file work.
 *
 * Its build writes hidden sourcemaps, which list the packages in each script.
 * What no sourcemap describes is named here: the pages themselves, which Astro
 * and Starlight render (with Starlight's inline scripts and stylesheets), the
 * package stylesheets the build loaded (recorded by the build, see
 * `HELP_STYLESHEET_RECORD`), and the files a tool writes on its own (Pagefind's
 * search, Expressive Code's code-block script and styles).
 *
 * Keep this file ERASABLE (no enums, namespaces or parameter properties) so
 * `node` can run the script that imports it directly.
 */
import { PACKAGE_STYLESHEET, packageDirFromSource } from "./thirdPartyNotices.ts";

/** What the notices file is about, in its header. */
export const HELP_NOTICES_SUBJECT = "the Verticopolis Player's Manual";

/** The file the manual's build writes, beside its pages. */
export const HELP_NOTICES_FILE = "third-party-notices.txt";

/**
 * The record the manual's build leaves in its output: a JSON array of the
 * package directories whose stylesheets it loaded. Vite writes no CSS
 * sourcemap, so this is how a package stylesheet is attributed. The notices
 * step reads it and removes it, so it never ships.
 */
export const HELP_STYLESHEET_RECORD = ".package-stylesheets.json";

/** Packages every manual page ships: Astro renders each page and Starlight draws it, inline scripts and styles included. */
export const HELP_ALWAYS_SHIPS: readonly string[] = ["astro", "@astrojs/starlight"];

/** A built file that no sourcemap describes, and the packages whose code it carries. */
export interface UnmappedRule {
  /** What the files are, for a reader of this table. */
  what: string;
  /** The file's path inside the manual's output, `/`-separated. */
  path: RegExp;
  /** The packages to list when such a file ships. */
  packages: readonly string[];
}

/**
 * Files a tool writes without a sourcemap. A script, stylesheet or WASM file
 * that has no sourcemap and matches none of these fails the build, so a new
 * tool's code cannot ship unlisted.
 */
export const HELP_UNMAPPED: readonly UnmappedRule[] = [
  {
    what: "Pagefind's search scripts, styles, WASM and index (Starlight's search)",
    path: /^pagefind\//,
    packages: ["pagefind", "@pagefind/default-ui"],
  },
  {
    what: "Expressive Code's code-block script and stylesheet (Starlight's code blocks)",
    path: /^_astro\/ec\.[\w-]+\.(js|css)$/,
    packages: [
      "astro-expressive-code",
      "@expressive-code/core",
      "@expressive-code/plugin-frames",
      "@expressive-code/plugin-text-markers",
    ],
  },
  {
    // Their package parts come from the stylesheet record; the rest is the manual's own CSS.
    what: "The bundled stylesheets",
    path: /^_astro\/[^/]+\.css$/,
    packages: [],
  },
];

/**
 * Packages that ship no license file of their own, and the package of the
 * same project and version whose license covers them.
 */
export const HELP_LICENSE_FROM: Readonly<Record<string, string>> = {
  // Pagefind's UI package: the Pagefind project's MIT license, which the
  // `pagefind` package carries in its LICENSE folder.
  "@pagefind/default-ui": "pagefind",
};

/** Files whose code needs attributing: scripts, stylesheets and WASM (Pagefind names its WASM `*.pagefind`). */
export const HELP_CODE_FILE = /\.([mc]?js|css|wasm|pagefind)$/;

/**
 * A chunk that only imports other chunks (Astro writes one for a component
 * whose script is shared), so it carries no code of its own and needs no map.
 */
export function isImportOnlyChunk(code: string): boolean {
  const statements = code
    .split(/[;\n]/)
    .map((s) => s.trim())
    .filter((s) => s !== "");
  return statements.length > 0 && statements.every((s) => /^import\s*(?:"[^"\\]+"|'[^'\\]+')$/.test(s));
}

/**
 * The packages a built file without a sourcemap carries, or null when no rule
 * covers it. `path` is relative to the manual's output, `/`-separated.
 */
export function unmappedPackages(path: string, code: string): readonly string[] | null {
  const rule = HELP_UNMAPPED.find((r) => r.path.test(path));
  if (rule) return rule.packages;
  if (/^_astro\/[^/]+\.[mc]?js$/.test(path) && isImportOnlyChunk(code)) return [];
  return null;
}

/**
 * Source ids in the manual's sourcemaps that name no file but are known code:
 * Astro's page-script entry (`astro:scripts/page.js`), which is Astro's.
 */
export function virtualSourcePackage(source: string): string | null {
  return /(^|\/)astro:scripts\/[\w.-]+$/.test(source) ? "astro" : null;
}

/**
 * The package directory a stylesheet module id belongs to, or null when it is
 * not a package stylesheet. The build's recorder calls this for every module
 * it loads.
 */
export function stylesheetPackageDir(id: string): string | null {
  if (id.startsWith("\0") || !PACKAGE_STYLESHEET.test(id)) return null;
  return packageDirFromSource(id.replace(/\?.*$/s, "").replace(/\\/g, "/"));
}
