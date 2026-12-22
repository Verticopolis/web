import { describe, expect, it } from "vitest";
import { neutralUserAgent } from "./neutralUserAgent";

const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

describe("neutralUserAgent", () => {
  it("keeps a plain browser's string as it is", () => {
    const browsers = [
      CHROME,
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
      "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.0.0 Mobile/15E148 Safari/604.1",
      "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
    ];
    for (const ua of browsers) expect(neutralUserAgent(ua)).toBe(ua);
  });

  it("leaves out a desktop shell's own app name, version and runtime", () => {
    const shell =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Some Shell App/2.3.4 Chrome/134.0.6998.205 Electron/35.1.2 Safari/537.36";
    const out = neutralUserAgent(shell);
    expect(out).toBe(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.6998.205 Safari/537.36",
    );
    for (const word of ["Some Shell", "Shell App", "2.3.4", "Electron"]) expect(out).not.toContain(word);
  });

  it("drops an unknown product's comment along with it", () => {
    expect(neutralUserAgent(`${CHROME} InApp/9.1 (build 77; channel beta)`)).toBe(CHROME);
  });

  it("gives an empty string for a string with no browser tokens", () => {
    expect(neutralUserAgent("TestBrowser/1.0")).toBe("");
    expect(neutralUserAgent("")).toBe("");
  });
});
