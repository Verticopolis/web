import { afterEach, describe, expect, it } from "vitest";
import { resetCountingForTest } from "./countRules";
import { liveSiteHost, recordingsOffered } from "./analyticsConsent";

describe("recordingsOffered", () => {
  const ordinary = { desktop: false, sending: true, automated: false, live: true };

  it("offers on the live site when the page sends", () => {
    expect(recordingsOffered(ordinary)).toBe(true);
  });

  it("never offers in the desktop build or on a page that sends nothing", () => {
    expect(recordingsOffered({ ...ordinary, desktop: true })).toBe(false);
    expect(recordingsOffered({ ...ordinary, sending: false })).toBe(false);
  });

  it("never offers in an automated browser or anywhere but the live site", () => {
    expect(recordingsOffered({ ...ordinary, automated: true })).toBe(false);
    expect(recordingsOffered({ ...ordinary, live: false })).toBe(false);
  });
});

describe("liveSiteHost", () => {
  it("is the live site only", () => {
    for (const host of ["verticopolis.com", "www.verticopolis.com", "Verticopolis.com", "verticopolis.com."]) {
      expect(liveSiteHost(host)).toBe(true);
    }
    for (const host of [
      "staging.verticopolis.com",
      "verticopolis-git-x-maniator.vercel.app",
      "localhost",
      "notverticopolis.com",
      "",
    ]) {
      expect(liveSiteHost(host)).toBe(false);
    }
  });
});

describe("recordingsOffered on the live page", () => {
  const setWebdriver = (value: boolean) => Object.defineProperty(navigator, "webdriver", { value, configurable: true });

  afterEach(() => {
    window.location.href = "http://localhost:3000/";
    sessionStorage.clear();
    setWebdriver(false);
    Object.defineProperty(navigator, "globalPrivacyControl", { value: undefined, configurable: true });
    document.cookie = "vc-dont-count=; Max-Age=0; Path=/";
    resetCountingForTest();
  });

  it("reads the page's host, browser and tab", () => {
    window.location.href = "https://verticopolis.com/";
    expect(recordingsOffered()).toBe(true);
    window.location.href = "https://staging.verticopolis.com/";
    expect(recordingsOffered()).toBe(false);
    window.location.href = "https://verticopolis.com/?count=off";
    expect(recordingsOffered()).toBe(false);
  });

  it("never offers under Global Privacy Control or after Don't count me", () => {
    window.location.href = "https://verticopolis.com/";
    Object.defineProperty(navigator, "globalPrivacyControl", { value: true, configurable: true });
    expect(recordingsOffered()).toBe(false);
    Object.defineProperty(navigator, "globalPrivacyControl", { value: undefined, configurable: true });
    resetCountingForTest();
    document.cookie = "vc-dont-count=yes; Path=/";
    expect(recordingsOffered()).toBe(false);
  });

  it("never offers in an automated browser, even on a ?count=test tab", () => {
    setWebdriver(true);
    window.location.href = "https://verticopolis.com/?count=test";
    expect(recordingsOffered()).toBe(false);
  });
});
