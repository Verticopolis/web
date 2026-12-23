import { describe, it, expect, vi, afterEach } from "vitest";
import { html, render } from "lit-html";
import { trackAppAction } from "../analytics";
import { STUDIO_CREDIT, TWA_SESSION_KEY, splashTemplate, type SplashHandlers } from "./splashTemplate";
import { STUDIO_URL } from "./otherGameLink";
import { drawElement } from "./testing/litTestUtils";

vi.mock("../analytics", () => ({ trackAppAction: vi.fn() }));

/**
 * The title screen's byline, "A Gumlark game" (owner, 2026-12-22): a link
 * under the tagline to the studio's site, shown where the Sponsor link is.
 * The template is rendered on its own with spy handlers.
 */

function mount(): HTMLElement {
  const h: SplashHandlers = { onContinue: vi.fn(), onLoadTower: vi.fn(), onNewTower: vi.fn(), onHelp: vi.fn() };
  const host = drawElement<HTMLDivElement>(html`<div></div>`);
  render(splashTemplate(true, "premise", false, false, false, h), host);
  document.body.appendChild(host);
  return host;
}

const startUrl = window.location.href;
afterEach(() => {
  vi.mocked(trackAppAction).mockClear();
  document.body.replaceChildren();
  window.history.replaceState(null, "", startUrl);
  sessionStorage.removeItem(TWA_SESSION_KEY);
});

describe("the title screen's byline", () => {
  it("reads A Gumlark game and opens gumlark.com in a new tab", () => {
    const link = mount().querySelector<HTMLAnchorElement>('.splash-credit [data-splash="credit"]')!;
    expect(link.textContent).toBe("A Gumlark game");
    expect(link.textContent).toBe(STUDIO_CREDIT);
    expect(link.getAttribute("href")).toBe("https://gumlark.com/?utm_source=verticopolis");
    expect(link.getAttribute("href")).toBe(STUDIO_URL);
    expect(link.target).toBe("_blank");
    expect(link.rel).toBe("noopener noreferrer");
  });

  it("counts a tap as maker_click from the title screen", () => {
    const link = mount().querySelector<HTMLAnchorElement>('[data-splash="credit"]')!;
    link.addEventListener("click", (e) => e.preventDefault());
    link.click();
    expect(trackAppAction).toHaveBeenCalledExactlyOnceWith("maker_click", "title");
  });

  it("is left out wherever Sponsor is, as in the Android app", () => {
    window.history.replaceState(null, "", "/?src=twa");
    expect(mount().querySelector(".splash-credit")).toBeNull();
  });
});
