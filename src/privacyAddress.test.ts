import { describe, expect, it } from "vitest";
import { privacyHref, STUDIO_PRIVACY_ADDRESS, STUDIO_PRIVACY_URL } from "./privacyAddress";

describe("privacyHref", () => {
  it("links the studio's policy from a web build", () => {
    expect(privacyHref("about", false, null)).toBe("https://gumlark.com/privacy");
    expect(STUDIO_PRIVACY_URL).toBe(`https://${STUDIO_PRIVACY_ADDRESS}`);
  });

  it("passes the tab's count choice on to the studio's site", () => {
    expect(privacyHref("about", false, "off")).toBe("https://gumlark.com/privacy?count=off");
    expect(privacyHref("recordings_prompt", false, "test")).toBe("https://gumlark.com/privacy?count=test");
  });

  it("keeps the desktop build on the manual's own page, marked as opened by the game", () => {
    const href = privacyHref("about", true, null);
    expect(href.startsWith("/help/privacy/?")).toBe(true);
    const params = new URL(href, "https://x.test").searchParams;
    expect(params.get("from")).toBe("game");
    expect(params.get("via")).toBe("about");
    expect(params.has("count")).toBe(false);
    expect(new URL(privacyHref("about", true, "off"), "https://x.test").searchParams.get("count")).toBe("off");
  });
});
