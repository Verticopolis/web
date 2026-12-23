import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const parts = vi.hoisted(() => ({
  show: vi.fn(),
  track: vi.fn(),
  stopCounting: vi.fn(),
  follow: vi.fn(),
  stopRecordings: vi.fn(),
  order: [] as string[],
}));
vi.mock("@verticopolis/components/consent/privacy", async (real) => ({
  ...(await real<typeof import("@verticopolis/components/consent/privacy")>()),
  showPrivacyWindow: parts.show,
}));
vi.mock("../analyticsActions", () => ({ trackAppAction: parts.track }));
vi.mock("../countRules", async (real) => ({
  ...(await real<typeof import("../countRules")>()),
  stopCountingHere: () => {
    parts.order.push("counting");
    parts.stopCounting();
  },
}));
vi.mock("../analyticsVisits", () => ({ forgetVisitRecord: () => parts.order.push("visit record") }));
vi.mock("../game/replayFlow", () => ({
  followPrivacyAnswer: parts.follow,
  stopRecordingsForPrivacy: () => {
    parts.order.push("recordings");
    parts.stopRecordings();
  },
}));

import { openPrivacyWindow, privacyWindowOffered, wirePrivacyAddress } from "./privacyWindow";
import { STUDIO_PRIVACY_URL } from "../privacyAddress";

type Opts = Parameters<typeof parts.show>[0];
const lastOpts = (): Opts => parts.show.mock.lastCall![0];

beforeEach(() => {
  vi.clearAllMocks();
  parts.order = [];
  history.replaceState(null, "", "/");
});
afterEach(() => history.replaceState(null, "", "/"));

describe("openPrivacyWindow", () => {
  it("counts where it opened from, then shows the studio's window in the game with the policy link", () => {
    openPrivacyWindow("menu");
    expect(parts.track).toHaveBeenCalledExactlyOnceWith("privacy_open", "menu");
    expect(parts.track.mock.invocationCallOrder[0]).toBeLessThan(parts.show.mock.invocationCallOrder[0]);
    expect(lastOpts()).toMatchObject({ place: "in the game", policyHref: STUDIO_PRIVACY_URL });
    expect(typeof lastOpts().bottom).toBe("number");
  });

  it("hands the window's recording answer to the recordings flow", () => {
    openPrivacyWindow("address");
    lastOpts().onAnswer("yes");
    expect(parts.follow).toHaveBeenCalledExactlyOnceWith("yes");
  });

  it("Count me again leaves the game running instead of reloading it", () => {
    const reload = vi.fn();
    vi.stubGlobal("location", { ...location, reload });
    try {
      openPrivacyWindow("menu");
      lastOpts().onCountAgain();
      expect(reload).not.toHaveBeenCalled();
      expect(parts.order).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("Don't count me stops recordings first, then counting, then removes the visit record", () => {
    openPrivacyWindow("recordings_prompt");
    lastOpts().onStop();
    expect(parts.order).toEqual(["recordings", "counting", "visit record"]);
  });

  it("takes #privacy out of the address when the window closes, and leaves the rest", () => {
    history.replaceState(null, "", "/play?count=off#privacy");
    openPrivacyWindow("address");
    lastOpts().onClose();
    expect(location.pathname + location.search + location.hash).toBe("/play?count=off");
  });

  it("leaves another hash alone on close", () => {
    history.replaceState(null, "", "/#help");
    openPrivacyWindow("menu");
    lastOpts().onClose();
    expect(location.hash).toBe("#help");
  });
});

describe("privacyWindowOffered", () => {
  it("is offered on the web, never in the desktop build", () => {
    expect(privacyWindowOffered(false)).toBe(true);
    expect(privacyWindowOffered(true)).toBe(false);
  });
});

describe("wirePrivacyAddress", () => {
  it("opens the window for #privacy at boot and whenever the hash turns to it", () => {
    history.replaceState(null, "", "/#privacy");
    wirePrivacyAddress(window);
    expect(parts.track).toHaveBeenCalledExactlyOnceWith("privacy_open", "address");
    history.replaceState(null, "", "/#other");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    expect(parts.show).toHaveBeenCalledTimes(1);
    history.replaceState(null, "", "/#privacy");
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    expect(parts.show).toHaveBeenCalledTimes(2);
  });
});
