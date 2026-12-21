import { describe, it, expect, vi, afterEach } from "vitest";
import { html, render } from "lit-html";
import { TWA_SESSION_KEY, splashTemplate, type SplashHandlers } from "./splashTemplate";
import { drawElement } from "./testing/litTestUtils";
import { OTHER_GAME_NAME } from "./otherGameLink";

/**
 * The title screen's news line about our other game (owner's pick,
 * 2026-12-13): its link opens the window about the game through the handler
 * the title screen is given, and the line shows only where the Sponsor link
 * does. The template is rendered on its own with spy handlers.
 */

function mount(onOtherGame?: () => void): HTMLElement {
  const h: SplashHandlers = {
    onContinue: vi.fn(),
    onLoadTower: vi.fn(),
    onNewTower: vi.fn(),
    onHelp: vi.fn(),
    onOtherGame,
  };
  const host = drawElement<HTMLDivElement>(html`<div></div>`);
  render(splashTemplate(true, "premise", false, false, false, h), host);
  document.body.appendChild(host);
  return host;
}

const startUrl = window.location.href;
afterEach(() => {
  document.body.replaceChildren();
  window.history.replaceState(null, "", startUrl);
  sessionStorage.removeItem(TWA_SESSION_KEY);
});

describe("the title screen's news line about our other game", () => {
  it("names the game and opens its window, and nothing else, when its link is pressed", () => {
    const open = vi.fn();
    const host = mount(open);
    const line = host.querySelector<HTMLElement>(".splash-news")!;
    expect(line.textContent).toBe(
      `New from us: ${OTHER_GAME_NAME}, towers to fix or build against a deadline, and a Drafting Table to make your own.`,
    );
    const link = line.querySelector<HTMLButtonElement>('[data-splash="news"]')!;
    expect(link.tagName).toBe("BUTTON");
    link.click();
    expect(open).toHaveBeenCalledOnce();
  });

  it("comes after the buttons and before the corners in the Tab order", () => {
    const host = mount(vi.fn());
    const focusables = [...host.querySelectorAll<HTMLElement>("button, a[href]")].map((el) => el.dataset.splash);
    expect(focusables.indexOf("news")).toBe(focusables.indexOf("help") + 1);
    expect(focusables[focusables.length - 1]).toBe("sponsor");
  });

  it("is left out with no handler to open the window", () => {
    expect(mount().querySelector(".splash-news")).toBeNull();
  });

  it("is left out wherever Sponsor is, as in the Android app", () => {
    window.history.replaceState(null, "", "/?src=twa");
    expect(mount(vi.fn()).querySelector(".splash-news")).toBeNull();
  });
});
