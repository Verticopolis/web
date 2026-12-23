import { describe, expect, it } from "vitest";
import { browserLabel, deviceLabel, languageLabel, systemLabel, visitorProps } from "./analyticsVisitor";

const UA = {
  chromeWindows:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  edgeWindows:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  operaMac:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 OPR/115.0.0.0",
  samsungAndroid:
    "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
  firefoxLinux: "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0",
  safariIphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  chromeIphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  safariMac:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  chromebook:
    "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  androidWebView:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36",
};

describe("browserLabel", () => {
  it.each([
    [UA.chromeWindows, "chrome"],
    [UA.edgeWindows, "edge"],
    [UA.operaMac, "opera"],
    [UA.samsungAndroid, "samsung"],
    [UA.firefoxLinux, "firefox"],
    [UA.safariIphone, "safari"],
    [UA.chromeIphone, "chrome"],
    [UA.safariMac, "safari"],
    [UA.androidWebView, "chrome"],
    ["curl/8.5.0", "other"],
    ["", "other"],
  ])("%s is %s", (ua, label) => {
    expect(browserLabel(ua)).toBe(label);
  });
});

describe("systemLabel", () => {
  it.each([
    [UA.chromeWindows, 0, "windows"],
    [UA.safariMac, 0, "macos"],
    [UA.safariMac, 5, "ios"], // an iPad asking for the desktop site
    [UA.safariIphone, 5, "ios"],
    [UA.samsungAndroid, 5, "android"],
    [UA.chromebook, 0, "chromeos"],
    [UA.firefoxLinux, 0, "linux"],
    ["", 0, "other"],
  ])("%s with %i touch points is %s", (ua, touch, label) => {
    expect(systemLabel(ua, touch)).toBe(label);
  });
});

describe("deviceLabel", () => {
  it("splits a phone or tablet system on its shorter screen side", () => {
    expect(deviceLabel("ios", 390)).toBe("phone");
    expect(deviceLabel("android", 412)).toBe("phone");
    expect(deviceLabel("ios", 820)).toBe("tablet");
    expect(deviceLabel("android", 0)).toBe("tablet");
  });

  it("calls every other system a computer, whatever its screen", () => {
    for (const system of ["windows", "macos", "linux", "chromeos", "other"] as const) {
      expect(deviceLabel(system, 390)).toBe("computer");
    }
  });
});

describe("languageLabel", () => {
  it("keeps only the main language, lowercase", () => {
    expect(languageLabel("en-US")).toBe("en");
    expect(languageLabel("pt_BR")).toBe("pt");
    expect(languageLabel("FIL")).toBe("fil");
  });

  it("sends anything else as other", () => {
    for (const tag of [undefined, "", "x-klingon", "1234", "e"]) expect(languageLabel(tag)).toBe("other");
  });
});

describe("visitorProps", () => {
  const nav = { userAgent: UA.safariIphone, language: "es-MX", maxTouchPoints: 5 };

  it("reads the four facts from the browser", () => {
    expect(visitorProps(nav, { width: 390, height: 844 }, false)).toEqual({
      language: "es",
      browser: "safari",
      system: "ios",
      device: "phone",
    });
  });

  it("sends none in the desktop build, or with no navigator", () => {
    expect(visitorProps(nav, { width: 390, height: 844 }, true)).toBeUndefined();
    expect(visitorProps(null, null, false)).toBeUndefined();
  });
});
