import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addPlayerTextSource, rememberPlayerText, resetPlayerTextForTest } from "./analyticsPlayerText";
import { setRelayLink, type RelayLink } from "./analyticsRelay";
import {
  MASK_REFRESH_MS,
  maskPlayerAttribute,
  REPLAY_COOKIE,
  maskPlayerText,
  recordingsRunning,
  replayConfig,
  resetReplayForTest,
  startRecordings,
  stopRecordings,
  type ReplayClient,
} from "./analyticsReplay";
import { POSTHOG_PUBLIC_KEY } from "./posthogSetup";

vi.mock("./analyticsRelay", () => ({ setRelayLink: vi.fn() }));

function fakeClient(sessionId = "rec-1") {
  return {
    init: vi.fn(),
    register: vi.fn(),
    set_config: vi.fn(),
    startSessionRecording: vi.fn(),
    stopSessionRecording: vi.fn(),
    reset: vi.fn(),
    get_session_id: vi.fn(() => sessionId),
  } satisfies ReplayClient;
}

/** The link most recently handed to the relay. */
function lastLink(): RelayLink | null {
  const calls = vi.mocked(setRelayLink).mock.calls;
  return calls.length ? calls[calls.length - 1][0] : null;
}

beforeEach(() => {
  resetReplayForTest();
  resetPlayerTextForTest();
  vi.mocked(setRelayLink).mockClear();
});
afterEach(() => resetReplayForTest());

describe("replayConfig", () => {
  it("records only, with a first-party cookie, no profiles and nothing captured on its own", () => {
    const c = replayConfig();
    expect(c.persistence).toBe("cookie");
    expect(c.cross_subdomain_cookie).toBe(true);
    expect(c.person_profiles).toBe("never");
    for (const off of [
      "autocapture",
      "capture_pageview",
      "capture_pageleave",
      "capture_exceptions",
      "capture_heatmaps",
      "capture_dead_clicks",
      "capture_performance",
      "enable_recording_console_log",
    ] as const)
      expect(c[off], off).toBe(false);
    expect(c.disable_surveys).toBe(true);
    expect(c.advanced_disable_feature_flags).toBe(true);
    expect(c.disable_external_dependency_loading).toBe(true);
  });

  it("leaves out the canvas and typing, and masks text through the player-text scrubber", () => {
    const rec = replayConfig().session_recording!;
    expect(rec.blockSelector).toBe("canvas");
    expect(rec.maskAllInputs).toBe(true);
    expect(rec.maskTextSelector).toBe("*");
    rememberPlayerText("Glass Spire");
    expect(rec.maskTextFn!("Glass Spire, floor 3")).not.toContain("Glass Spire");
    expect(rec.maskTextFn!("Lobby")).toBe("Lobby");
    const maskAttribute = (rec as { maskAttributeFn: (name: string, value: string) => string }).maskAttributeFn;
    expect(maskAttribute("aria-label", "Open Glass Spire")).not.toContain("Glass Spire");
  });
});

describe("maskPlayerText", () => {
  it("replaces a name the player gave and keeps the game's words", () => {
    rememberPlayerText("Harmony Tower");
    const out = maskPlayerText("Saved Harmony Tower", 0);
    expect(out).not.toContain("Harmony Tower");
    expect(out.startsWith("Saved ")).toBe(true);
  });

  it("picks up a name the game just noted without waiting out the second", () => {
    maskPlayerText("x", 0);
    rememberPlayerText("Fresh Name");
    expect(maskPlayerText("Fresh Name", 1)).not.toContain("Fresh Name");
  });

  it("reuses its list for a second when nothing was noted, then reads the sources again", () => {
    let names = ["First Name"];
    addPlayerTextSource(() => names);
    maskPlayerText("x", 0);
    names = ["Second Name"];
    expect(maskPlayerText("Second Name", MASK_REFRESH_MS - 1)).toBe("Second Name");
    expect(maskPlayerText("Second Name", MASK_REFRESH_MS)).not.toContain("Second Name");
  });
});

describe("maskPlayerAttribute", () => {
  it("masks player text in words-bearing attributes", () => {
    rememberPlayerText("Glass Spire");
    for (const name of ["aria-label", "title", "alt", "placeholder", "value", "data-name"])
      expect(maskPlayerAttribute(name, "Glass Spire", 0), name).not.toContain("Glass Spire");
  });

  it("leaves attributes that only shape the page alone", () => {
    rememberPlayerText("win");
    expect(maskPlayerAttribute("class", "win", 0)).toBe("win");
    expect(maskPlayerAttribute("ID", "win", 0)).toBe("win");
    expect(maskPlayerAttribute("aria-hidden", "win", 0)).toBe("win");
  });
});

describe("startRecordings", () => {
  it("loads the client once, starts it with the key and settings, and turns off geo lookup", async () => {
    const c = fakeClient();
    const load = vi.fn(async () => c);
    await startRecordings(load);
    expect(load).toHaveBeenCalledTimes(1);
    expect(c.init).toHaveBeenCalledWith(POSTHOG_PUBLIC_KEY, expect.objectContaining({ persistence: "cookie" }));
    expect(c.register).toHaveBeenCalledWith({ $geoip_disable: true, environment: "preview" });
    expect(recordingsRunning()).toBe(true);
    await startRecordings(load);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("links the relay's counts to the recording while it runs", async () => {
    await startRecordings(async () => fakeClient("rec-42"));
    expect(lastLink()?.()).toEqual({ $session_id: "rec-42" });
  });

  it("restarts an existing client without loading it again", async () => {
    const c = fakeClient();
    const load = vi.fn(async () => c);
    await startRecordings(load);
    stopRecordings(null);
    await startRecordings(load);
    expect(load).toHaveBeenCalledTimes(1);
    expect(c.set_config).toHaveBeenLastCalledWith({ disable_persistence: false });
    expect(c.startSessionRecording).toHaveBeenCalledTimes(1);
    expect(recordingsRunning()).toBe(true);
  });

  it("leaves recordings off when the load fails", async () => {
    await expect(startRecordings(async () => Promise.reject(new Error("offline")))).resolves.toBeUndefined();
    expect(recordingsRunning()).toBe(false);
  });

  it("honors an Off that arrives while the client loads", async () => {
    const c = fakeClient();
    let finish: (v: ReplayClient) => void = () => {};
    const pending = startRecordings(() => new Promise((r) => (finish = r)));
    stopRecordings(null);
    finish(c);
    await pending;
    expect(c.stopSessionRecording).toHaveBeenCalledTimes(1);
    expect(recordingsRunning()).toBe(false);
    expect(lastLink()).toBeNull();
  });
});

describe("stopRecordings", () => {
  it("stops the recording, turns off persistence, unlinks the relay and deletes the cookie", async () => {
    const c = fakeClient();
    await startRecordings(async () => c);
    const doc = { cookie: "" };
    stopRecordings(doc);
    expect(c.stopSessionRecording).toHaveBeenCalledTimes(1);
    expect(c.reset).toHaveBeenCalledTimes(1);
    expect(c.set_config).toHaveBeenLastCalledWith({ disable_persistence: true });
    expect(lastLink()).toBeNull();
    expect(doc.cookie).toBe(`${REPLAY_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`);
    expect(recordingsRunning()).toBe(false);
  });

  it("deletes both the host cookie and the shared one on a verticopolis.com site", () => {
    const writes: string[] = [];
    const doc = {
      set cookie(value: string) {
        writes.push(value);
      },
      get cookie() {
        return "";
      },
    };
    stopRecordings(doc, "help.verticopolis.com");
    expect(writes).toEqual([
      `${REPLAY_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`,
      `${REPLAY_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax; Domain=verticopolis.com`,
    ]);
  });

  it("deletes a stale cookie even when nothing ever started", () => {
    const doc = { cookie: "" };
    stopRecordings(doc);
    expect(doc.cookie.startsWith(`${REPLAY_COOKIE}=;`)).toBe(true);
  });
});
