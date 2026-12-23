/**
 * Which site a page is on, from its address: `production` on the live site
 * and its help site, `staging` on the staging site, `preview` on any other
 * build. Every event, error and recording carries it as `environment`. It is
 * read from the address and never from the build, because one build serves
 * staging and previews alike. A leaf module with no imports, so the relay
 * (`analyticsIngest.ts`) can share it with the page.
 */

/** The three sites an event can come from. */
export type PageEnvironment = "production" | "staging" | "preview";

const PRODUCTION_HOSTS: ReadonlySet<string> = new Set([
  "verticopolis.com",
  "www.verticopolis.com",
  "help.verticopolis.com",
]);

const STAGING_HOST = "staging.verticopolis.com";

/** The site a host name belongs to. Case and a trailing dot are ignored. */
export function pageEnvironment(hostname: string): PageEnvironment {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (PRODUCTION_HOSTS.has(host)) return "production";
  if (host === STAGING_HOST) return "staging";
  return "preview";
}
