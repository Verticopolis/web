import { afterEach, describe, expect, it } from "vitest";
import {
  COUNT_KEY,
  automatedBrowser,
  countDecision,
  countProperties,
  pageCounting,
  resetCountingForTest,
  stopCountingHere,
  tabCountMode,
  type TabStore,
} from "./countRules";
import { pageEnvironment } from "./pageEnvironment";

/** A tab's sessionStorage, as a map. */
function memoryTab(initial: Record<string, string> = {}): TabStore & { map: Map<string, string> } {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
  };
}

/** A tab whose storage throws, as when the browser blocks it. */
const blockedTab: TabStore = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
  removeItem: () => {
    throw new Error("blocked");
  },
};

describe("pageEnvironment", () => {
  it("names the live site and its help site production", () => {
    for (const host of ["verticopolis.com", "www.verticopolis.com", "help.verticopolis.com", "VERTICOPOLIS.COM."]) {
      expect(pageEnvironment(host)).toBe("production");
    }
  });

  it("names the staging site staging", () => {
    expect(pageEnvironment("staging.verticopolis.com")).toBe("staging");
  });

  it("names every other build a preview", () => {
    for (const host of [
      "verticopolis-git-branch.vercel.app",
      "branch.preview.verticopolis.com",
      "localhost",
      "verticopolis.com.evil.example",
      "",
    ]) {
      expect(pageEnvironment(host)).toBe("preview");
    }
  });
});

describe("automatedBrowser", () => {
  const chrome =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";

  it("reads an ordinary browser as a person", () => {
    expect(automatedBrowser({ webdriver: false, userAgent: chrome })).toBe(false);
    expect(automatedBrowser(undefined)).toBe(false);
  });

  it("reads navigator.webdriver as automated", () => {
    expect(automatedBrowser({ webdriver: true, userAgent: chrome })).toBe(true);
  });

  it("reads a bot, crawler, spider, headless or Lighthouse user agent as automated", () => {
    for (const agent of [
      "Googlebot/2.1",
      "SomeCrawler/1.0",
      "Baiduspider",
      "HeadlessChrome/141.0.0.0",
      "Chrome-Lighthouse",
    ]) {
      expect(automatedBrowser({ webdriver: false, userAgent: agent })).toBe(true);
    }
  });
});

describe("tabCountMode", () => {
  it("keeps ?count=off and ?count=test for the tab", () => {
    for (const mode of ["off", "test"] as const) {
      const tab = memoryTab();
      expect(tabCountMode(`?count=${mode}`, tab)).toBe(mode);
      expect(tab.map.get(COUNT_KEY)).toBe(mode);
      expect(tabCountMode("", tab)).toBe(mode);
    }
  });

  it("clears the tab's choice on ?count=on", () => {
    const tab = memoryTab({ [COUNT_KEY]: "off" });
    expect(tabCountMode("?count=on", tab)).toBeNull();
    expect(tab.map.has(COUNT_KEY)).toBe(false);
  });

  it("ignores any other value, and leaves a kept choice alone", () => {
    const tab = memoryTab({ [COUNT_KEY]: "test" });
    expect(tabCountMode("?count=maybe", tab)).toBe("test");
    expect(tabCountMode("?count=", memoryTab())).toBeNull();
    expect(tabCountMode("", memoryTab({ [COUNT_KEY]: "junk" }))).toBeNull();
  });

  it("still follows the address for this page when storage is blocked or missing", () => {
    expect(tabCountMode("?count=off", blockedTab)).toBe("off");
    expect(tabCountMode("?count=test", undefined)).toBe("test");
    expect(tabCountMode("", blockedTab)).toBeNull();
  });
});

describe("countDecision", () => {
  const person = { automated: false, mode: null, refused: false } as const;

  it("counts a person on the live site and staging, and sends nothing from a preview", () => {
    expect(countDecision({ ...person, environment: "production" })).toEqual({
      send: true,
      test: false,
      environment: "production",
    });
    expect(countDecision({ ...person, environment: "staging" }).send).toBe(true);
    expect(countDecision({ ...person, environment: "preview" }).send).toBe(false);
  });

  it("sends nothing from an automated browser", () => {
    expect(countDecision({ environment: "production", automated: true, mode: null, refused: false }).send).toBe(false);
  });

  it("sends nothing from a ?count=off tab anywhere", () => {
    for (const environment of ["production", "staging", "preview"] as const) {
      expect(countDecision({ environment, automated: false, mode: "off", refused: false }).send).toBe(false);
    }
  });

  it("counts a ?count=test tab as a test, even automated or on a preview, with its true environment", () => {
    expect(countDecision({ environment: "preview", automated: true, mode: "test", refused: false })).toEqual({
      send: true,
      test: true,
      environment: "preview",
    });
  });
  it("sends nothing for a visitor who asked not to be counted, even on ?count=test", () => {
    for (const mode of [null, "test"] as const) {
      expect(countDecision({ ...person, environment: "production", mode, refused: true })).toEqual({
        send: false,
        test: false,
        environment: "production",
      });
    }
  });
});

describe("countProperties", () => {
  it("carries the environment, and is_test only on a counting check", () => {
    expect(countProperties({ send: true, test: false, environment: "staging" })).toEqual({ environment: "staging" });
    expect(countProperties({ send: true, test: true, environment: "production" })).toEqual({
      environment: "production",
      is_test: true,
    });
  });
});

describe("pageCounting on the live page", () => {
  afterEach(() => {
    window.location.href = "http://localhost:3000/";
    sessionStorage.clear();
    Object.defineProperty(navigator, "webdriver", { value: false, configurable: true });
    Object.defineProperty(navigator, "doNotTrack", { value: null, configurable: true });
    document.cookie = "vc-dont-count=; Max-Age=0; Path=/";
    resetCountingForTest();
  });

  it("decides from the address and the browser", () => {
    window.location.href = "https://staging.verticopolis.com/";
    expect(pageCounting()).toEqual({ send: true, test: false, environment: "staging" });
    Object.defineProperty(navigator, "webdriver", { value: true, configurable: true });
    expect(pageCounting().send).toBe(false);
  });

  it("keeps ?count=off for the rest of the tab", () => {
    window.location.href = "https://verticopolis.com/?count=off";
    expect(pageCounting().send).toBe(false);
    expect(sessionStorage.getItem(COUNT_KEY)).toBe("off");
    window.location.href = "https://verticopolis.com/towers";
    expect(pageCounting().send).toBe(false);
  });

  it("sends nothing after Don't count me on any of our sites, and from the moment it is chosen here", () => {
    window.location.href = "https://verticopolis.com/";
    document.cookie = "vc-dont-count=yes; Path=/";
    expect(pageCounting().send).toBe(false);
    document.cookie = "vc-dont-count=; Max-Age=0; Path=/";
    resetCountingForTest();
    expect(pageCounting().send).toBe(true);
    stopCountingHere();
    expect(pageCounting().send).toBe(false);
  });

  it("sends nothing from a browser that sends Do Not Track", () => {
    window.location.href = "https://verticopolis.com/";
    Object.defineProperty(navigator, "doNotTrack", { value: "1", configurable: true });
    expect(pageCounting().send).toBe(false);
  });

  it("counts an automated browser on ?count=test, marked as a test", () => {
    Object.defineProperty(navigator, "webdriver", { value: true, configurable: true });
    window.location.href = "https://verticopolis.com/?count=test&utm_source=setup_check";
    expect(pageCounting()).toEqual({ send: true, test: true, environment: "production" });
  });
});
