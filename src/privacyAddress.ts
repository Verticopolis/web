import { tabCountChoice, type CountMode } from "./countRules";
import { DESKTOP_BUILD } from "./deployTarget";
import { helpUrl } from "./helpAddress";
import { fromGameHref, type GameHelpSource } from "./ui/fromGame";

/**
 * Where the game's Privacy links go. One studio policy covers the game and its
 * help, docs and components sites, so a web build links it directly. The
 * desktop build keeps the manual's own Privacy page, which it carries on disk
 * and which other consumers' desktop builds fill with their own notice, so
 * that link still opens with no connection.
 */

/** The studio's privacy policy. */
export const STUDIO_PRIVACY_URL = "https://gumlark.com/privacy";

/** The address a player is told to type when the policy cannot open. */
export const STUDIO_PRIVACY_ADDRESS = "gumlark.com/privacy";

/** The Privacy link for a place in the game: the studio policy, or in the
 *  desktop build the manual's page, marked as opened from `via`. A tab opened
 *  with `?count=off` or `?count=test` passes it on, since the studio's site
 *  reads the same mark. */
export function privacyHref(
  via: GameHelpSource,
  desktop: boolean = DESKTOP_BUILD,
  count: CountMode | null = tabCountChoice(),
): string {
  if (desktop) return fromGameHref(helpUrl("/help/privacy/"), via, undefined, count);
  return studioPrivacyHref(count);
}

/** The studio policy, passing on this tab's `?count=` mark. */
export function studioPrivacyHref(count: CountMode | null = tabCountChoice()): string {
  return count ? `${STUDIO_PRIVACY_URL}?count=${count}` : STUDIO_PRIVACY_URL;
}
