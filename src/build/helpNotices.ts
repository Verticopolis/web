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

/** One project whose code Pagefind's prebuilt files carry, with its license text kept in the repository. */
export interface PagefindBundled {
  name: string;
  version: string;
  /** SPDX expression. */
  license: string;
  /** The license text's file, in `PAGEFIND_BUNDLE.dir`; null for the Rust standard library, read from the engine's record. */
  file: string | null;
}

/**
 * What Pagefind's prebuilt files (`pagefind/`) carry from other projects, none
 * of which is installed here, so their notices are kept in the repository. It
 * holds for one Pagefind version: a different `pagefind` fails the step until
 * a person checks the new version's bundle and updates this table and its
 * texts. Taken from Pagefind 1.6.0's sources: the WASM is `pagefind_web`
 * (`cargo tree -e normal,no-proc-macro --target wasm32-unknown-unknown
 * --all-features` over its Cargo.lock), built with the Rust standard library
 * (`-Z build-std`); the UI scripts bundle the npm packages in the UI
 * projects' lockfiles (Svelte in the default UI; bcp-47 and its helpers in
 * all three; adequate-little-templates in the component UI), and the
 * highlighter bundles mark.js. The stemmers are code Snowball generates, with
 * its runtime, under Snowball's license.
 */
export const PAGEFIND_BUNDLE: { version: string; dir: string; packages: readonly PagefindBundled[] } = {
  version: "1.6.0",
  dir: "help-site/notices/pagefind-1.6.0",
  packages: [
    {
      name: "adequate-little-templates",
      version: "1.0.2",
      license: "MIT",
      file: "adequate-little-templates-1.0.2.txt",
    },
    { name: "bcp-47", version: "2.1.2", license: "MIT", file: "bcp-47-2.1.2.txt" },
    { name: "bit-set", version: "0.11.1", license: "Apache-2.0 OR MIT", file: "bit-set-0.11.1.txt" },
    { name: "bit-vec", version: "0.10.1", license: "Apache-2.0 OR MIT", file: "bit-vec-0.10.1.txt" },
    { name: "cfg-if", version: "1.0.4", license: "MIT OR Apache-2.0", file: "cfg-if-1.0.4.txt" },
    { name: "hifijson", version: "0.5.0", license: "MIT", file: "hifijson-0.5.0.txt" },
    { name: "is-alphabetical", version: "2.0.1", license: "MIT", file: "is-alphabetical-2.0.1.txt" },
    { name: "is-alphanumerical", version: "2.0.1", license: "MIT", file: "is-alphanumerical-2.0.1.txt" },
    { name: "is-decimal", version: "2.0.1", license: "MIT", file: "is-decimal-2.0.1.txt" },
    { name: "mark.js", version: "8.11.1", license: "MIT", file: "mark.js-8.11.1.txt" },
    { name: "minicbor", version: "2.3.1", license: "BlueOak-1.0.0", file: "minicbor-2.3.1.txt" },
    { name: "once_cell", version: "1.21.4", license: "MIT OR Apache-2.0", file: "once_cell-1.21.4.txt" },
    { name: "pagefind_stem", version: "1.0.0", license: "MIT", file: "pagefind_stem-1.0.0.txt" },
    {
      name: "Rust standard library",
      version: "nightly",
      license: "(MIT OR Apache-2.0) AND Unicode-3.0 AND Zlib",
      file: null,
    },
    { name: "Snowball", version: "3.0.0", license: "BSD-3-Clause", file: "snowball-3.0.0.txt" },
    { name: "svelte", version: "4.2.20", license: "MIT", file: "svelte-4.2.20.txt" },
    {
      name: "unicode-ident",
      version: "1.0.24",
      license: "(MIT OR Apache-2.0) AND Unicode-3.0",
      file: "unicode-ident-1.0.24.txt",
    },
    { name: "wasm-bindgen", version: "0.2.129", license: "MIT OR Apache-2.0", file: "wasm-bindgen-0.2.129.txt" },
    {
      name: "wasm-bindgen-shared",
      version: "0.2.129",
      license: "MIT OR Apache-2.0",
      file: "wasm-bindgen-shared-0.2.129.txt",
    },
    { name: "write-json", version: "0.1.4", license: "MIT OR Apache-2.0", file: "write-json-0.1.4.txt" },
  ],
};

/**
 * The engine's record of its crates (installed with the game), whose Rust
 * standard library entry carries that library's license and copyright
 * notices. Pagefind's toolchain is a different (nightly) release of the same
 * library, so its notices come from there.
 */
export const RUST_STD_RECORD = "src/public/engine/THIRD-PARTY.json";
export const RUST_STD_NAME = "Rust standard library";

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
