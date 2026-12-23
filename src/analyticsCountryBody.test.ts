import { describe, expect, it } from "vitest";
import {
  buildCaptureBody,
  countryCode,
  INGEST_BROWSER_LABELS,
  INGEST_DEVICE_LABELS,
  INGEST_SYSTEM_LABELS,
} from "./analyticsIngest";
import { BROWSER_LABELS, DEVICE_LABELS, SYSTEM_LABELS } from "./analyticsVisitor";

/** The relay's half of the visitor facts: the country it adds, and the
 *  language, browser, system and device labels it holds to their lists. */
describe("buildCaptureBody: country", () => {
  it("adds the edge's country to a web or Android app event", () => {
    for (const platform of ["web", "twa"]) {
      const body = buildCaptureBody({ event: "boot", properties: { platform } }, "production", "DE");
      expect(body.properties.country).toBe("DE");
      // Still no location of PostHog's own from the relay's address.
      expect(body.properties.$geoip_disable).toBe(true);
    }
  });

  it("adds no country to the desktop build's events, or to one with no platform yet", () => {
    expect(
      "country" in
        buildCaptureBody({ event: "boot", properties: { platform: "desktop" } }, "production", "DE").properties,
    ).toBe(false);
    expect("country" in buildCaptureBody({ event: "boot" }, "production", "DE").properties).toBe(false);
  });

  it("drops a country the client sent, with or without one from the edge", () => {
    const forged = { event: "boot", properties: { platform: "web", country: "FR" } };
    expect(buildCaptureBody(forged, "production", "DE").properties.country).toBe("DE");
    expect("country" in buildCaptureBody(forged, "production").properties).toBe(false);
  });

  it("forwards only a two-letter uppercase code", () => {
    expect(countryCode("US")).toBe("US");
    for (const bad of [undefined, "", "us", "USA", "U1", "1.2.3.4"]) expect(countryCode(bad)).toBeUndefined();
    const body = buildCaptureBody({ event: "boot", properties: { platform: "web" } }, "production", "1.2.3.4");
    expect("country" in body.properties).toBe(false);
  });
});

describe("buildCaptureBody: visitor labels", () => {
  it("restates the client's browser, system and device lists exactly", () => {
    expect([...INGEST_BROWSER_LABELS].sort()).toEqual([...BROWSER_LABELS].sort());
    expect([...INGEST_SYSTEM_LABELS].sort()).toEqual([...SYSTEM_LABELS].sort());
    expect([...INGEST_DEVICE_LABELS].sort()).toEqual([...DEVICE_LABELS].sort());
  });

  it("forwards known labels unchanged", () => {
    const properties = { language: "pt", browser: "firefox", system: "android", device: "tablet" };
    expect(buildCaptureBody({ event: "boot", properties }, "production").properties).toMatchObject(properties);
  });

  it("rewrites a value outside its list, and leaves an absent one absent", () => {
    const body = buildCaptureBody(
      { event: "boot", properties: { language: "en-US", browser: "Chrome 131", system: 7, device: "watch" } },
      "production",
    );
    expect(body.properties).toMatchObject({ language: "other", browser: "other", system: "other", device: "unknown" });
    const bare = buildCaptureBody({ event: "boot", properties: {} }, "production");
    for (const key of ["language", "browser", "system", "device"]) expect(key in bare.properties).toBe(false);
  });
});
