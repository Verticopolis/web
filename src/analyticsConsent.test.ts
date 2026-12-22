import { describe, expect, it } from "vitest";
import {
  CONSENT_COOKIE,
  CONSENT_MAX_AGE_S,
  consentCookieDomain,
  readRecordingsAnswer,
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
  it("offers on a sending web host with no Global Privacy Control", () => {
    expect(recordingsOffered({ desktop: false, sending: true, objected: false })).toBe(true);
  });

  it("never offers in the desktop build, on a host that sends nothing, or under Global Privacy Control", () => {
    expect(recordingsOffered({ desktop: true, sending: true, objected: false })).toBe(false);
    expect(recordingsOffered({ desktop: false, sending: false, objected: false })).toBe(false);
    expect(recordingsOffered({ desktop: false, sending: true, objected: true })).toBe(false);
  });
});
