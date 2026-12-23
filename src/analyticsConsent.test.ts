import { afterEach, describe, expect, it } from "vitest";
import {
  CONSENT_COOKIE,
  CONSENT_MAX_AGE_S,
  consentCookieDomain,
  readRecordingsAnswer,
  liveSiteHost,
  recordingsOffered,
  saveRecordingsAnswer,
  type CookiePage,
} from "./analyticsConsent";

/** A page whose cookie reads return `jar` and whose writes are logged. */
function cookiePage(jar: string, hostname = "verticopolis.com"): CookiePage & { writes: string[] } {
  const writes: string[] = [];
  return {
    hostname,
    writes,
    get cookie() {
      return jar;
    },
    set cookie(value: string) {
      writes.push(value);
    },
  };
}

describe("readRecordingsAnswer", () => {
  it("reads yes and no from the vc-consent cookie among others", () => {
    expect(readRecordingsAnswer(cookiePage(`a=1; ${CONSENT_COOKIE}=yes; b=2`))).toBe("yes");
    expect(readRecordingsAnswer(cookiePage(`${CONSENT_COOKIE}=no`))).toBe("no");
  });

  it("reads anything else, no page or a throwing page as no answer", () => {
    expect(readRecordingsAnswer(cookiePage(""))).toBeNull();
    expect(readRecordingsAnswer(cookiePage(`${CONSENT_COOKIE}=maybe`))).toBeNull();
    expect(readRecordingsAnswer(cookiePage(`x${CONSENT_COOKIE}=yes`))).toBeNull();
    expect(readRecordingsAnswer(undefined)).toBeNull();
    const blocked = {
      hostname: "verticopolis.com",
      get cookie(): string {
        throw new Error("SecurityError");
      },
    } as CookiePage;
    expect(readRecordingsAnswer(blocked)).toBeNull();
  });
});

describe("consentCookieDomain", () => {
  it("shares the answer across verticopolis.com and its subdomains", () => {
    expect(consentCookieDomain("verticopolis.com")).toBe("verticopolis.com");
    expect(consentCookieDomain("verticopolis.com.")).toBe("verticopolis.com");
    expect(consentCookieDomain("help.verticopolis.com")).toBe("verticopolis.com");
  });

  it("keeps it on the host anywhere else", () => {
    expect(consentCookieDomain("my-branch.vercel.app")).toBeNull();
    expect(consentCookieDomain("localhost")).toBeNull();
    expect(consentCookieDomain("notverticopolis.com")).toBeNull();
  });
});

describe("saveRecordingsAnswer", () => {
  it("writes a year-long cookie for every verticopolis.com site", () => {
    const page = cookiePage("", "docs.verticopolis.com");
    saveRecordingsAnswer("yes", page);
    expect(page.writes).toEqual([
      `${CONSENT_COOKIE}=yes; Max-Age=${CONSENT_MAX_AGE_S}; Path=/; SameSite=Lax; Domain=verticopolis.com; Secure`,
    ]);
  });

  it("writes a host-only cookie on a preview", () => {
    const page = cookiePage("", "my-branch.vercel.app");
    saveRecordingsAnswer("no", page);
    expect(page.writes).toEqual([`${CONSENT_COOKIE}=no; Max-Age=${CONSENT_MAX_AGE_S}; Path=/; SameSite=Lax`]);
  });

  it("does nothing without a page and swallows a page that refuses the write", () => {
    expect(() => saveRecordingsAnswer("no", undefined)).not.toThrow();
    const refusing = {
      hostname: "verticopolis.com",
      get cookie() {
        return "";
      },
      set cookie(_value: string) {
        throw new Error("SecurityError");
      },
    };
    expect(() => saveRecordingsAnswer("no", refusing)).not.toThrow();
  });
});

describe("recordingsOffered", () => {
  const ordinary = { desktop: false, sending: true, objected: false, automated: false, live: true };

  it("offers on a sending web host with no Global Privacy Control", () => {
    expect(recordingsOffered(ordinary)).toBe(true);
  });

  it("never offers in the desktop build, on a host that sends nothing, or under Global Privacy Control", () => {
    expect(recordingsOffered({ ...ordinary, desktop: true })).toBe(false);
    expect(recordingsOffered({ ...ordinary, sending: false })).toBe(false);
    expect(recordingsOffered({ ...ordinary, objected: true })).toBe(false);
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
  });

  it("reads the page's host, browser and tab", () => {
    window.location.href = "https://verticopolis.com/";
    expect(recordingsOffered()).toBe(true);
    window.location.href = "https://staging.verticopolis.com/";
    expect(recordingsOffered()).toBe(false);
    window.location.href = "https://verticopolis.com/?count=off";
    expect(recordingsOffered()).toBe(false);
  });

  it("never offers in an automated browser, even on a ?count=test tab", () => {
    setWebdriver(true);
    window.location.href = "https://verticopolis.com/?count=test";
    expect(recordingsOffered()).toBe(false);
  });
});
