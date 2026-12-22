// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { makeUI, mountAppDom } from "../tests/uiFixture";
import { topBarView } from "./topBar";

/**
 * The mute shows in two places the game draws: the bar's speaker and the
 * check on Options > Sound. The desk's tray speakers and Control Panel read
 * that check, so it must follow a muted start and a mute from the bar, not
 * only a pick of the menu item.
 */

const soundChecked = () => document.getElementById("mb-sound")!.getAttribute("aria-checked");

beforeEach(() => {
  mountAppDom();
});

describe("UI audio glyph", () => {
  it("unchecks Options > Sound on a muted start, with no menu opened", () => {
    makeUI({ isMuted: () => true });
    expect(topBarView().muted).toBe(true);
    expect(soundChecked()).toBe("false");
  });

  it("leaves Options > Sound checked on a start with sound", () => {
    makeUI({ isMuted: () => false });
    expect(topBarView().muted).toBe(false);
    expect(soundChecked()).toBe("true");
  });

  it("moves the Sound check with every mute and unmute, whoever asked", () => {
    const { ui } = makeUI();
    ui.setAudioGlyph(true);
    expect(soundChecked()).toBe("false");
    expect(topBarView().muted).toBe(true);
    ui.setAudioGlyph(false);
    expect(soundChecked()).toBe("true");
    expect(topBarView().muted).toBe(false);
  });
});
