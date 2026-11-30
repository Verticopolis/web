/**
 * Writes the player's manual's third-party notices,
 * `dist/help/third-party-notices.txt`, from what the manual's build shipped
 * (the rules are in src/build/helpNotices.ts; scripts/gen-help-notices.ts runs
 * this after the manual's build). It reads the build's hidden sourcemaps and
 * its stylesheet record, adds the packages every page ships and the files a
 * tool writes without a map, then removes the maps and the record so neither
 * ships. It throws, naming each problem, when a script or stylesheet has no
 * map and no rule, a map is malformed or names a file outside the
 * repository, or a package lacks a name, version, allowed license or license
 * text, so an incomplete notices file never ships.
 *
 * Keep this file ERASABLE (see screenshot-env.ts) so `node` runs it directly.
 */
import { existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import {
  declaredLicense,
  noticeProblem,
  packageDirFromSource,
  packageNameFromDir,
  renderNotices,
  sourceToPath,
  type NoticePackage,
} from "../src/build/thirdPartyNotices.ts";
import {
  HELP_ALWAYS_SHIPS,
  HELP_CODE_FILE,
  HELP_LICENSE_FROM,
  HELP_NOTICES_FILE,
  HELP_NOTICES_SUBJECT,
  HELP_STYLESHEET_RECORD,
  PAGEFIND_BUNDLE,
  RUST_STD_NAME,
  RUST_STD_RECORD,
  unmappedPackages,
  virtualSourcePackage,
} from "../src/build/helpNotices.ts";
import { readLicenseFiles } from "./license-files.ts";

export interface HelpNoticesOptions {
  /** The manual's built output (dist/help). */
  dist: string;
  /** The repository root: a map's own sources must lie inside it. */
  root: string;
  /** The `node_modules` folders a package name resolves in, nearest first. */
  lookup: readonly string[];
}

const slash = (p: string): string => p.replace(/\\/g, "/");

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const p = join(dir, entry.name);
    return entry.isDirectory() ? filesUnder(p) : [p];
  });
}

const isFile = (p: string): boolean => existsSync(p) && statSync(p).isFile();
const isDir = (p: string): boolean => existsSync(p) && statSync(p).isDirectory();

/** A package's license and notice files; a `LICENSE` folder (Pagefind ships one) is read too. */
function licenseFiles(dir: string): ReturnType<typeof readLicenseFiles> {
  const own = readLicenseFiles(dir);
  if (own.hasLicenseFile || own.problems.length > 0 || !isDir(join(dir, "LICENSE"))) return own;
  return readLicenseFiles(join(dir, "LICENSE"));
}

function readManifest(
  dir: string,
): { name?: unknown; version?: unknown; license?: unknown; licenses?: unknown } | null {
  try {
    const parsed: unknown = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    return typeof parsed === "object" && parsed !== null ? parsed : null;
  } catch {
    return null;
  }
}

/** The Rust standard library's notices, from the engine's record of its crates. */
function rustStdText(root: string): string | null {
  try {
    const record = JSON.parse(readFileSync(join(root, RUST_STD_RECORD), "utf8")) as { crates?: unknown };
    const std = Array.isArray(record.crates)
      ? (record.crates as { name?: unknown; licenseText?: unknown }[]).find((c) => c.name === RUST_STD_NAME)
      : undefined;
    return typeof std?.licenseText === "string" && std.licenseText.trim() !== "" ? std.licenseText : null;
  } catch {
    return null;
  }
}

/** Adds what Pagefind's prebuilt files carry from other projects (`PAGEFIND_BUNDLE`), for the version it was checked at. */
function pagefindBundle(version: string | undefined, root: string, problems: string[], out: NoticePackage[]): void {
  if (version !== PAGEFIND_BUNDLE.version) {
    problems.push(
      `pagefind@${version}: what its prebuilt files bundle was checked for ${PAGEFIND_BUNDLE.version} (PAGEFIND_BUNDLE in src/build/helpNotices.ts); check the new version's bundle and update the table and its texts`,
    );
    return;
  }
  for (const b of PAGEFIND_BUNDLE.packages) {
    let licenseText: string | null;
    if (b.file === null) licenseText = rustStdText(root);
    else {
      try {
        licenseText = readFileSync(join(root, PAGEFIND_BUNDLE.dir, b.file), "utf8");
      } catch {
        licenseText = null;
      }
    }
    if (licenseText === null || licenseText.trim() === "") {
      const from = b.file === null ? RUST_STD_RECORD : `${PAGEFIND_BUNDLE.dir}/${b.file}`;
      problems.push(`${b.name}@${b.version} (in Pagefind): no license text in ${from}`);
      continue;
    }
    const problem = noticeProblem({ ...b, licenseText, hasLicenseFile: true });
    if (problem) problems.push(problem);
    else out.push({ name: b.name, version: b.version, license: b.license, licenseText });
  }
}

/** Writes the notices and returns how many packages they list; throws on any problem. */
export function writeHelpNotices({ dist, root, lookup }: HelpNoticesOptions): number {
  const ROOT = slash(root);
  if (!isDir(dist)) throw new Error(`${dist} does not exist; build the manual first`);
  const problems: string[] = [];
  const dirs = new Set<string>();
  const names = new Set<string>(HELP_ALWAYS_SHIPS);

  const recordPath = join(dist, HELP_STYLESHEET_RECORD);
  let record: unknown;
  try {
    record = JSON.parse(readFileSync(recordPath, "utf8"));
  } catch {
    throw new Error(
      `${HELP_STYLESHEET_RECORD} is missing or not valid JSON, so the manual's package stylesheets cannot be listed (help-site/astro.config.mjs writes it)`,
    );
  }
  if (!Array.isArray(record) || record.some((d) => typeof d !== "string" || packageDirFromSource(d) !== slash(d))) {
    throw new Error(`${HELP_STYLESHEET_RECORD} is not a list of package folders`);
  }
  for (const d of record as string[]) dirs.add(d);

  const files = filesUnder(dist).filter((f) => f !== recordPath);
  const maps = files.filter((f) => f.endsWith(".map"));
  for (const map of maps) {
    const where = slash(relative(dist, map));
    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(map, "utf8"));
    } catch {
      problems.push(`${where} is not valid JSON`);
      continue;
    }
    const { sources, sourceRoot } = (parsed ?? {}) as { sources?: unknown; sourceRoot?: unknown };
    if (!Array.isArray(sources) || sources.some((s) => typeof s !== "string")) {
      problems.push(`${where} has no list of sources`);
      continue;
    }
    for (const source of sources as string[]) {
      // Astro names a component's script by the component file and a query (`Header.astro?astro&type=script`).
      const path = sourceToPath(source.replace(/\?.*$/s, ""), slash(dirname(map)), sourceRoot);
      const pkg = packageDirFromSource(path ?? "");
      if (path !== null && pkg !== null && path.startsWith(`${ROOT}/`) && isFile(path)) dirs.add(pkg);
      else if (path !== null && pkg === null && path.startsWith(`${ROOT}/`) && isFile(path)) continue;
      else if (virtualSourcePackage(source)) names.add(virtualSourcePackage(source)!);
      else problems.push(`${where} lists ${JSON.stringify(source)}, which is not a file in the repository`);
    }
  }

  for (const file of files.filter((f) => HELP_CODE_FILE.test(f) && !isFile(`${f}.map`))) {
    const where = slash(relative(dist, file));
    const packages = unmappedPackages(where, readFileSync(file, "utf8"));
    if (packages === null) {
      problems.push(`${where} has no sourcemap and no rule in src/build/helpNotices.ts names its packages`);
    } else for (const p of packages) names.add(p);
  }

  const resolveName = (name: string): string | null =>
    lookup.map((nm) => slash(join(nm, name))).find((d) => isFile(join(d, "package.json"))) ?? null;
  for (const name of names) {
    const dir = resolveName(name);
    if (dir) dirs.add(dir);
    else problems.push(`${name} ships in the manual but is not installed`);
  }

  const packages: NoticePackage[] = [];
  for (const dir of [...dirs].sort()) {
    const manifest = readManifest(dir);
    if (!manifest) {
      problems.push(`${relative(root, dir)}: no valid package.json`);
      continue;
    }
    const name = typeof manifest.name === "string" ? manifest.name : packageNameFromDir(dir);
    const version = typeof manifest.version === "string" ? manifest.version : undefined;
    let read = licenseFiles(dir);
    const donor = HELP_LICENSE_FROM[name];
    if (!read.hasLicenseFile && read.problems.length === 0 && donor) {
      const donorDir = resolveName(donor);
      const donorVersion = donorDir ? readManifest(donorDir)?.version : undefined;
      if (!donorDir || donorVersion !== version) {
        problems.push(
          `${name}@${version}: its license comes from ${donor}, which is not installed at the same version`,
        );
        continue;
      }
      read = licenseFiles(donorDir);
    }
    if (read.problems.length > 0) {
      problems.push(...read.problems.map((p) => `${relative(root, p.file)} ${p.reason}`));
      continue;
    }
    const pkg = { name, version, license: declaredLicense(manifest), ...read };
    const problem = noticeProblem(pkg);
    if (problem) problems.push(problem);
    else packages.push({ name, version: version!, license: pkg.license!, licenseText: read.licenseText });
    if (name === "pagefind") pagefindBundle(version, root, problems, packages);
  }

  if (problems.length > 0) throw new Error(problems.join("; "));
  writeFileSync(join(dist, HELP_NOTICES_FILE), renderNotices(packages, HELP_NOTICES_SUBJECT));
  for (const map of maps) rmSync(map);
  rmSync(recordPath);
  return packages.length;
}
