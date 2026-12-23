import { DESKTOP_BUILD } from "./deployTarget";

/**
 * The visitor facts the studio's Privacy window names (2026-12-23): the main
 * language, the browser, the system and the kind of device. Each is a label
 * from a short closed list, read on the device from what the browser already
 * says about itself; no version, no full language tag, no screen size and no
 * id leave it. The country is not here: the relay adds it from Vercel's edge
 * (`analyticsIngest.ts`). The desktop build other games bundle has its own
 * terms, so it sends none of these.
 */

export const BROWSER_LABELS = ["chrome", "edge", "firefox", "safari", "samsung", "opera", "other"] as const;
export type BrowserLabel = (typeof BROWSER_LABELS)[number];

export const SYSTEM_LABELS = ["windows", "macos", "ios", "android", "chromeos", "linux", "other"] as const;
export type SystemLabel = (typeof SYSTEM_LABELS)[number];

export const DEVICE_LABELS = ["phone", "tablet", "computer"] as const;
export type DeviceLabel = (typeof DEVICE_LABELS)[number];

/** A main language: a two- or three-letter primary subtag, lowercase. */
export const LANGUAGE_PATTERN = /^[a-z]{2,3}$/;

/** What a language outside {@link LANGUAGE_PATTERN} is sent as. */
export const LANGUAGE_FALLBACK = "other";

/** The visitor facts every event carries once the game has booted. */
export interface VisitorProps {
  language: string;
  browser: BrowserLabel;
  system: SystemLabel;
  device: DeviceLabel;
}

/** The main language of a tag such as `en-US` or `pt-BR`: `en`, `pt`. */
export function languageLabel(tag: string | undefined): string {
  const primary = (tag ?? "").split(/[-_]/)[0].toLowerCase();
  return LANGUAGE_PATTERN.test(primary) ? primary : LANGUAGE_FALLBACK;
}

/** The browser family a user agent string names. Order matters: Edge, Opera
 *  and Samsung Internet also say Chrome, and Chrome also says Safari. */
export function browserLabel(ua: string): BrowserLabel {
  if (/\bEdg(e|A|iOS)?\//.test(ua)) return "edge";
  if (/\b(OPR|Opera|OPT)\//.test(ua)) return "opera";
  if (/\bSamsungBrowser\//.test(ua)) return "samsung";
  if (/\b(Firefox|FxiOS)\//.test(ua)) return "firefox";
  if (/\b(Chrome|Chromium|CriOS)\//.test(ua)) return "chrome";
  if (/\bSafari\//.test(ua) && /\bVersion\//.test(ua)) return "safari";
  return "other";
}

/** The system a user agent string names. An iPad asking for the desktop site
 *  says Macintosh; its touch points give it away. */
export function systemLabel(ua: string, maxTouchPoints: number): SystemLabel {
  if (/\b(iPhone|iPad|iPod)\b/.test(ua)) return "ios";
  if (/\bMacintosh\b/.test(ua)) return maxTouchPoints > 1 ? "ios" : "macos";
  if (/\bAndroid\b/.test(ua)) return "android";
  if (/\bWindows\b/.test(ua)) return "windows";
  if (/\bCrOS\b/.test(ua)) return "chromeos";
  if (/\bLinux\b/.test(ua)) return "linux";
  return "other";
}

/** The kind of device: a phone or tablet system splits on its shorter screen
 *  side (under 600 CSS pixels is a phone); every other system is a computer. */
export function deviceLabel(system: SystemLabel, shortSide: number): DeviceLabel {
  if (system !== "ios" && system !== "android") return "computer";
  return shortSide > 0 && shortSide < 600 ? "phone" : "tablet";
}

/** The visitor facts for this page, or none in the desktop build. */
export function visitorProps(
  nav: Pick<Navigator, "userAgent" | "language" | "maxTouchPoints"> | null = globalThis.navigator ?? null,
  scr: Pick<Screen, "width" | "height"> | null = globalThis.screen ?? null,
  desktop: boolean = DESKTOP_BUILD,
): VisitorProps | undefined {
  if (desktop || !nav) return undefined;
  const ua = nav.userAgent ?? "";
  const system = systemLabel(ua, nav.maxTouchPoints ?? 0);
  return {
    language: languageLabel(nav.language),
    browser: browserLabel(ua),
    system,
    device: deviceLabel(system, scr ? Math.min(scr.width, scr.height) : 0),
  };
}
