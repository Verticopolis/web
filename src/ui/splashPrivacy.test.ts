import { afterEach, describe, expect, it, vi } from "vitest";
import { html, render } from "lit-html";
import { splashTemplate, type SplashHandlers } from "./splashTemplate";
import { drawElement } from "./testing/litTestUtils";

/** The title screen's Privacy link under the small print (the studio's
 *  Privacy window, 2026-12-23), rendered on its own with spy handlers. */

function mount(onPrivacy?: () => void): HTMLElement {
  const h: SplashHandlers = {
    onContinue: vi.fn(),
    onLoadTower: vi.fn(),
    onNewTower: vi.fn(),
    onHelp: vi.fn(),
    onPrivacy,
  };
  const host = drawElement<HTMLDivElement>(html`<div></div>`);
  render(splashTemplate(true, "premise", false, false, false, h), host);
  document.body.appendChild(host);
  return host;
}

afterEach(() => document.body.replaceChildren());

describe("the title screen's Privacy link", () => {
  it("sits in the small print, after the attribution, and opens the window when pressed", () => {
    const open = vi.fn();
    const attrib = mount(open).querySelector<HTMLElement>(".splash-attrib")!;
    expect(attrib.textContent).toMatch(/^An unofficial, from-scratch homage to SimTower.*Privacy$/);
    attrib.querySelector<HTMLButtonElement>('[data-act="privacy"]')!.click();
    expect(open).toHaveBeenCalledOnce();
  });

  it("is left out with no handler, as in the desktop build", () => {
    const attrib = mount().querySelector<HTMLElement>(".splash-attrib")!;
    expect(attrib.querySelector('[data-act="privacy"]')).toBeNull();
    expect(attrib.textContent).not.toContain("Privacy");
  });
});
