import { afterAll, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import {
  HELP_NOTICES_FILE,
  HELP_STYLESHEET_RECORD,
  PAGEFIND_BUNDLE,
  RUST_STD_NAME,
  RUST_STD_RECORD,
  isImportOnlyChunk,
  stylesheetPackageDir,
  unmappedPackages,
  virtualSourcePackage,
} from "../build/helpNotices";

// The player's manual writes its own third-party notices (the game's are
// written before the manual is built, so they never listed Astro, Starlight or
// Pagefind). These run the real step, scripts/gen-help-notices.ts, against fixture builds.
const SCRIPT = join(resolve(__dirname, "../.."), "scripts/gen-help-notices.ts");
const dirs: string[] = [];
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

function put(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

function pkg(
  nm: string,
  name: string,
  opts: { version?: string; license?: string; text?: string | null } = {},
): string {
  const dir = join(nm, name);
  put(
    join(dir, "package.json"),
    JSON.stringify({ name, version: opts.version ?? "1.0.0", license: opts.license ?? "MIT" }),
  );
  if (opts.text !== null) put(join(dir, "LICENSE"), opts.text ?? `${name} license text`);
  return dir;
}

/** A repository with a built manual: one mapped script, the files tools write, and the stylesheet record. */
function fixture(): { root: string; dist: string; lookup: string[] } {
  const root = mkdtempSync(join(tmpdir(), "help-notices-")).replace(/\\/g, "/");
  dirs.push(root);
  const game = join(root, "node_modules");
  const site = join(root, "help-site", "node_modules");
  pkg(game, "lit-html");
  const cssPkg = pkg(game, "@verticopolis/components", { version: "2.12.0" });
  pkg(site, "astro");
  pkg(site, "@astrojs/starlight");
  const pagefind = pkg(site, "pagefind", { version: "1.6.0", text: null });
  put(join(pagefind, "LICENSE", "LICENSE"), "Pagefind MIT license");
  pkg(site, "@pagefind/default-ui", { version: "1.6.0", text: null });
  for (const p of [
    "astro-expressive-code",
    "@expressive-code/core",
    "@expressive-code/plugin-frames",
    "@expressive-code/plugin-text-markers",
  ]) {
    pkg(site, p);
  }
  put(join(game, "lit-html", "lit-html.js"), "export {}");
  put(join(root, "help-site", "src", "Header.astro"), "---\n---");

  const dist = join(root, "dist", "help");
  put(join(dist, "index.html"), "<!doctype html>");
  put(join(dist, "_astro", "page.js"), "console.log(1)");
  put(
    join(dist, "_astro", "page.js.map"),
    JSON.stringify({
      version: 3,
      sources: [
        "../../../node_modules/lit-html/lit-html.js",
        "../../../help-site/src/Header.astro?astro&type=script&index=0&lang.ts",
        "../../../help-site/astro:scripts/page.js",
      ],
    }),
  );
  put(join(dist, "_astro", "TableOfContents.js"), 'import"./page.js";');
  put(join(dist, "_astro", "middleware.css"), "body{}");
  put(join(dist, "_astro", "ec.abc12.js"), "try{}catch{}");
  put(join(dist, "pagefind", "pagefind-ui.js"), "(()=>{})()");
  put(join(dist, "pagefind", "wasm.en.pagefind"), "\0asm");
  put(join(dist, HELP_STYLESHEET_RECORD), JSON.stringify([cssPkg.replace(/\\/g, "/")]));
  // What Pagefind's prebuilt files carry: texts kept in the repository, and the Rust library's from the engine's record.
  for (const b of PAGEFIND_BUNDLE.packages) {
    if (b.file) put(join(root, PAGEFIND_BUNDLE.dir, b.file), `${b.name} bundled license text`);
  }
  put(
    join(root, RUST_STD_RECORD),
    JSON.stringify({ crates: [{ name: RUST_STD_NAME, version: "1.97.0", licenseText: "Rust std notices" }] }),
  );
  return { root, dist, lookup: [site, game] };
}

/** Runs the step on a fixture; returns its exit status, its error output and the notices it wrote. */
function run(f: { root: string; dist: string }): { status: number | null; stderr: string; notices: string | null } {
  const r = spawnSync(process.execPath, [SCRIPT], {
    env: { ...process.env, VC_HELP_NOTICES_ROOT: f.root },
    encoding: "utf8",
  });
  const out = join(f.dist, HELP_NOTICES_FILE);
  return { status: r.status, stderr: r.stderr, notices: existsSync(out) ? readFileSync(out, "utf8") : null };
}

/** Runs the step on a fixture that should fail, and returns what it said. */
function failure(f: { root: string; dist: string }): string {
  const r = run(f);
  expect(r.status).toBe(1);
  expect(r.notices).toBeNull();
  return r.stderr;
}

describe("the manual's notices step", () => {
  it("lists every package the manual ships and leaves no map or record behind", () => {
    const f = fixture();
    const r = run(f);
    expect(r.stderr).toBe("");
    expect(r.status).toBe(0);
    const notices = r.notices ?? "";
    expect(notices).toContain(`Packages: ${10 + PAGEFIND_BUNDLE.packages.length}`);
    // Everything Pagefind's prebuilt files carry from other projects is listed.
    for (const b of PAGEFIND_BUNDLE.packages)
      expect(notices).toContain(`${b.name}@${b.version}\nLicense: ${b.license}`);
    expect(notices).toContain("svelte bundled license text");
    expect(notices).toContain("minicbor bundled license text");
    expect(notices).toContain("Rust std notices");
    expect(notices).toContain("This build of the Verticopolis Player's Manual includes");
    for (const name of [
      "astro@1.0.0",
      "@astrojs/starlight@1.0.0",
      "lit-html@1.0.0",
      "@verticopolis/components@2.12.0",
      "pagefind@1.6.0",
      "@pagefind/default-ui@1.6.0",
      "astro-expressive-code@1.0.0",
      "@expressive-code/core@1.0.0",
    ]) {
      expect(notices).toMatch(new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m"));
    }
    // Pagefind keeps its license in a LICENSE folder, and its UI package borrows it.
    expect(notices.match(/Pagefind MIT license/g)).toHaveLength(2);
    expect(existsSync(join(f.dist, "_astro", "page.js.map"))).toBe(false);
    expect(existsSync(join(f.dist, HELP_STYLESHEET_RECORD))).toBe(false);
  });

  it("fails on a script with no map that no rule covers, and writes nothing", () => {
    const f = fixture();
    put(join(f.dist, "_astro", "mystery.js"), "window.x=1");
    expect(failure(f)).toMatch(/_astro\/mystery\.js has no sourcemap and no rule/);
    expect(existsSync(join(f.dist, "_astro", "page.js.map"))).toBe(true);
  });

  it("fails without the build's stylesheet record", () => {
    const f = fixture();
    rmSync(join(f.dist, HELP_STYLESHEET_RECORD));
    expect(failure(f)).toMatch(/stylesheets cannot be listed/);
  });

  it("fails on a record that names something other than a package folder", () => {
    const f = fixture();
    put(join(f.dist, HELP_STYLESHEET_RECORD), JSON.stringify([join(f.root, "src")]));
    expect(failure(f)).toMatch(/not a list of package folders/);
  });

  it("fails on a map that lists a file outside the repository", () => {
    const f = fixture();
    put(join(f.dist, "_astro", "page.js.map"), JSON.stringify({ version: 3, sources: ["/elsewhere/x.js"] }));
    expect(failure(f)).toMatch(/lists "\/elsewhere\/x\.js", which is not a file in the repository/);
  });

  it("fails when a package that always ships is not installed", () => {
    const f = fixture();
    rmSync(join(f.lookup[0], "@astrojs", "starlight"), { recursive: true });
    expect(failure(f)).toMatch(/@astrojs\/starlight ships in the manual but is not installed/);
  });

  it("fails when a borrowed license comes from another version", () => {
    const f = fixture();
    pkg(f.lookup[0], "@pagefind/default-ui", { version: "1.7.0", text: null });
    expect(failure(f)).toMatch(/@pagefind\/default-ui@1\.7\.0: its license comes from pagefind/);
  });

  it("fails on a Pagefind version whose bundle nobody has checked", () => {
    const f = fixture();
    const pagefind = pkg(f.lookup[0], "pagefind", { version: "1.7.0", text: null });
    put(join(pagefind, "LICENSE", "LICENSE"), "Pagefind MIT license");
    pkg(f.lookup[0], "@pagefind/default-ui", { version: "1.7.0", text: null });
    expect(failure(f)).toMatch(/pagefind@1\.7\.0: what its prebuilt files bundle was checked for 1\.6\.0/);
  });

  it("fails when a bundled project's license text is missing", () => {
    const f = fixture();
    rmSync(join(f.root, PAGEFIND_BUNDLE.dir, "svelte-4.2.20.txt"));
    expect(failure(f)).toMatch(/svelte@4\.2\.20 \(in Pagefind\): no license text/);
  });

  it("fails when the engine's record has no Rust standard library notices", () => {
    const f = fixture();
    put(join(f.root, RUST_STD_RECORD), JSON.stringify({ crates: [] }));
    expect(failure(f)).toMatch(/Rust standard library@nightly \(in Pagefind\): no license text in src\/public\/engine/);
  });

  it("fails on a package whose license is not on the allowlist", () => {
    const f = fixture();
    pkg(f.lookup[1], "lit-html", { license: "GPL-3.0" });
    expect(failure(f)).toMatch(/lit-html@1\.0\.0: license "GPL-3\.0" is not on the allowlist/);
  });
});

describe("the manual's notice rules", () => {
  it("knows an import-only chunk from one with code", () => {
    expect(isImportOnlyChunk('import"./starlight-toc.D4UDIxQL.js";')).toBe(true);
    expect(isImportOnlyChunk("import './a.js';\nimport \"./b.js\"")).toBe(true);
    expect(isImportOnlyChunk('import"./a.js";window.x=1')).toBe(false);
    expect(isImportOnlyChunk("")).toBe(false);
  });

  it("names the packages in files a tool writes without a map", () => {
    expect(unmappedPackages("pagefind/pagefind-ui.js", "")).toEqual(["pagefind", "@pagefind/default-ui"]);
    expect(unmappedPackages("_astro/ec.0vx5m.css", "")).toContain("astro-expressive-code");
    expect(unmappedPackages("_astro/middleware.CZvbD7fX.css", "")).toEqual([]);
    expect(unmappedPackages("_astro/Toc.js", 'import"./x.js";')).toEqual([]);
    expect(unmappedPackages("_astro/Toc.js", "window.x=1")).toBeNull();
    expect(unmappedPackages("sw.js", "self.x=1")).toBeNull();
  });

  it("attributes Astro's page-script entry and nothing else that names no file", () => {
    expect(virtualSourcePackage("../../../help-site/astro:scripts/page.js")).toBe("astro");
    expect(virtualSourcePackage("virtual:something")).toBeNull();
  });

  it("finds the package a stylesheet module comes from", () => {
    expect(stylesheetPackageDir("/r/help-site/node_modules/@astrojs/starlight/style/props.css")).toBe(
      "/r/help-site/node_modules/@astrojs/starlight",
    );
    expect(stylesheetPackageDir("C:\\r\\node_modules\\pkg\\a.css?inline")).toBe("C:/r/node_modules/pkg");
    expect(stylesheetPackageDir("/r/help-site/src/styles/help.css")).toBeNull();
    expect(stylesheetPackageDir("/r/node_modules/pkg/index.js")).toBeNull();
    expect(stylesheetPackageDir("\0virtual:starlight/user-css.css")).toBeNull();
  });
});
