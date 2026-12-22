/**
 * The browser string as a public report may carry it: the standard browser
 * and engine tokens and the platform in parentheses, and nothing else. A page
 * opened inside another app (a desktop shell, an in-app browser) often adds
 * that app's own name and version to `navigator.userAgent`, and a bug report
 * or a crash zip lands on a public issue, so every token this does not know
 * is left out.
 */

/** Product tokens a browser itself sends, with or without a version. */
const BROWSER_TOKEN =
  /^(Mozilla|AppleWebKit|Gecko|KHTML|Chrome|Chromium|CriOS|Safari|Version|Mobile|Firefox|FxiOS|Edg|EdgA|EdgiOS|Edge|OPR|SamsungBrowser)(\/[\w.]+)?$/;

/** `userAgent` with only the tokens a browser itself sends. A parenthesized
 *  group stays only right after a token that stayed (the platform after
 *  Mozilla, "KHTML, like Gecko" after AppleWebKit), so an unknown product's
 *  comment goes with it. */
export function neutralUserAgent(userAgent: string): string {
  const kept: string[] = [];
  let keepComment = false;
  for (const token of userAgent.match(/\([^)]*\)|[^\s(]+/g) ?? []) {
    if (token.startsWith("(")) {
      if (keepComment) kept.push(token);
      keepComment = false;
    } else {
      keepComment = BROWSER_TOKEN.test(token);
      if (keepComment) kept.push(token);
    }
  }
  return kept.join(" ");
}
