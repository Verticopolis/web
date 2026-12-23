import { afterEach, describe, expect, it, vi } from "vitest";
import { injectPageTelemetry, telemetryHostAllowed } from "./telemetry";
import { injectSpeedInsights } from "@vercel/speed-insights";
import { inject as injectWebAnalytics } from "@vercel/analytics";

// The telemetry SDKs are gated on the host and best-effort; stub them so the
// gate and its catch can be asserted without touching the real endpoints.
vi.mock("@vercel/speed-insights", () => ({ injectSpeedInsights: vi.fn() }));
vi.mock("@vercel/analytics", () => ({ inject: vi.fn() }));

/**
 * The shared, host-gated Vercel telemetry inject. It is called the same way by
 * the game boot, the sprite gallery, and the Help site at /help, so every
 * deployed page reports Core Web Vitals and page views (the kept page-level
 * pair) only where the Vercel endpoints exist
 * (production + preview) and never throws past its caller.
 */
describe("injectPageTelemetry host gate", () => {
  const localhost = "http://localhost:3000/";

  afterEach(() => {
    vi.mocked(injectSpeedInsights).mockReset();
    vi.mocked(injectWebAnalytics).mockReset();
    window.location.href = localhost;
  });

  it("injects on the production host", () => {
    window.location.href = "https://verticopolis.com/";
    injectPageTelemetry();
    expect(injectSpeedInsights).toHaveBeenCalledTimes(1);
    expect(injectWebAnalytics).toHaveBeenCalledTimes(1);
  });

  it("injects on the staging site", () => {
    window.location.href = "https://staging.verticopolis.com/";
    injectPageTelemetry();
    expect(injectSpeedInsights).toHaveBeenCalledTimes(1);
    expect(injectWebAnalytics).toHaveBeenCalledTimes(1);
  });

  it("injects nothing on a preview build (a Vercel URL or a *.preview.verticopolis.com host)", () => {
    for (const href of ["https://feature-branch.vercel.app/", "https://branch.preview.verticopolis.com/"]) {
      window.location.href = href;
      injectPageTelemetry();
    }
    expect(injectSpeedInsights).not.toHaveBeenCalled();
    expect(injectWebAnalytics).not.toHaveBeenCalled();
  });

  it("injects on a preview build opened with ?count=test", () => {
    window.location.href = "https://branch.preview.verticopolis.com/?count=test";
    injectPageTelemetry();
    sessionStorage.clear();
    expect(injectSpeedInsights).toHaveBeenCalledTimes(1);
    expect(injectWebAnalytics).toHaveBeenCalledTimes(1);
  });

  it("injects on the canonical absolute FQDN (trailing dot)", () => {
    window.location.href = "https://verticopolis.com./";
    injectPageTelemetry();
    expect(injectSpeedInsights).toHaveBeenCalledTimes(1);
    expect(injectWebAnalytics).toHaveBeenCalledTimes(1);
  });

  it("skips on any other host (localhost, preview server)", () => {
    window.location.href = localhost;
    injectPageTelemetry();
    expect(injectSpeedInsights).not.toHaveBeenCalled();
    expect(injectWebAnalytics).not.toHaveBeenCalled();
  });

  it("does not name a bare hostname that merely contains the production domain", () => {
    // The gate allows verticopolis.com, its subdomains (`.verticopolis.com`), and
    // `.vercel.app`, so a look-alike host that only ends with the wrong suffix
    // (a phishing mirror, a staging alias) gets no inject: this one ends with
    // `.evil.example`, not `.verticopolis.com`.
    window.location.href = "https://verticopolis.com.evil.example/";
    injectPageTelemetry();
    expect(injectSpeedInsights).not.toHaveBeenCalled();
    expect(injectWebAnalytics).not.toHaveBeenCalled();
  });

  it("does not accept a prefix-glued look-alike (the dot boundary matters)", () => {
    // The leading dot in `.verticopolis.com` is load-bearing: without it,
    // `evilverticopolis.com` would wrongly pass. This locks that boundary so a
    // future edit dropping the dot fails here instead of silently regressing.
    for (const host of ["https://evilverticopolis.com/", "https://notverticopolis.com/"]) {
      window.location.href = host;
      injectPageTelemetry();
      expect(injectSpeedInsights).not.toHaveBeenCalled();
      expect(injectWebAnalytics).not.toHaveBeenCalled();
    }
  });

  it("never lets a telemetry failure throw past the caller", () => {
    window.location.href = "https://verticopolis.com/";
    vi.mocked(injectSpeedInsights).mockImplementationOnce(() => {
      throw new Error("telemetry down");
    });
    expect(() => injectPageTelemetry()).not.toThrow();
  });
});

describe("telemetryHostAllowed reads the host and the counting rules", () => {
  afterEach(() => {
    window.location.href = "http://localhost:3000/";
    sessionStorage.clear();
  });

  it("opens on the live site, its help site and staging, and stays closed elsewhere, with no build-mode input", () => {
    for (const href of [
      "https://verticopolis.com/",
      "https://help.verticopolis.com/",
      "https://staging.verticopolis.com/",
    ]) {
      window.location.href = href;
      expect(telemetryHostAllowed()).toBe(true);
    }
    for (const href of [
      "https://preview.verticopolis.com/",
      "https://verticopolis-git-branch.vercel.app/",
      "http://localhost:3000/",
      "https://verticopolis.com.evil.example/",
    ]) {
      window.location.href = href;
      expect(telemetryHostAllowed()).toBe(false);
    }
  });

  it("closes for the rest of the tab after ?count=off, and opens again after ?count=on", () => {
    window.location.href = "https://verticopolis.com/?count=off";
    expect(telemetryHostAllowed()).toBe(false);
    window.location.href = "https://verticopolis.com/";
    expect(telemetryHostAllowed()).toBe(false);
    window.location.href = "https://verticopolis.com/?count=on";
    expect(telemetryHostAllowed()).toBe(true);
    window.location.href = "https://verticopolis.com/";
    expect(telemetryHostAllowed()).toBe(true);
  });

  it("stays closed with ?count=test on a host the relay does not serve", () => {
    window.location.href = "http://localhost:3000/?count=test";
    expect(telemetryHostAllowed()).toBe(false);
  });
});
