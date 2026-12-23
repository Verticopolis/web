import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./uiHelp", () => ({
  MANUAL_NOT_SAVED: "The manual needs the internet the first time.",
  manualOutOfReach: vi.fn(() => false),
  openPageInTab: vi.fn(() => true),
}));

import { html, render } from "lit-html";
import { drawElement } from "./testing/litTestUtils";
import type { UI } from "./UI";
import { manualOutOfReach, openPageInTab } from "./uiHelp";
import { openReleaseNotes, releaseNotesLinkHref, wireAboutVersionLink } from "./releaseNotesLink";
import { helpAboutBody, RELEASE_NOTES_TITLE } from "./templates/helpContent";

function fakeUi() {
  const modal = drawElement<HTMLDivElement>(html`<div></div>`);
  document.body.append(modal);
  const sayVisibly = vi.fn();
  return { ui: { el: { modal }, sayVisibly } as unknown as UI, modal, sayVisibly };
}

const press = () => new MouseEvent("click", { cancelable: true });

beforeEach(() => {
  document.body.replaceChildren();
  vi.mocked(openPageInTab).mockClear();
  vi.mocked(manualOutOfReach).mockReturnValue(false);
});

describe("the version link to the release notes", () => {
  it("points at the version's section and says where it came from", () => {
    const href = releaseNotesLinkHref("4.23.0", "title");
    expect(href).toContain("/help/changelog");
    expect(href).toContain("via=title");
    expect(href.endsWith("#4.23.0")).toBe(true);
    expect(releaseNotesLinkHref(undefined, "about")).not.toContain("#");
  });

  it("opens the page the way Help does, at the version's section", () => {
    const { ui } = fakeUi();
    const e = press();
    openReleaseNotes(ui, "4.23.0", "title", e);
    expect(e.defaultPrevented).toBe(true);
    expect(openPageInTab).toHaveBeenCalledWith(ui, "/help/changelog#4.23.0", "title", expect.any(Function), e);
  });

  it("says where the page is when it cannot open in a tab", () => {
    const { ui, sayVisibly } = fakeUi();
    openReleaseNotes(ui, "4.23.0", "title", press());
    const blocked = vi.mocked(openPageInTab).mock.calls[0]![3];
    blocked();
    expect(sayVisibly).toHaveBeenCalledWith(expect.stringContaining("/changelog"));
  });

  it("offline with no saved manual, says so and opens nothing", () => {
    vi.mocked(manualOutOfReach).mockReturnValue(true);
    const { ui, sayVisibly } = fakeUi();
    openReleaseNotes(ui, "4.23.0", "about", press());
    expect(openPageInTab).not.toHaveBeenCalled();
    expect(sayVisibly).toHaveBeenCalledWith("The manual needs the internet the first time.");
  });

  it("wires About this game's version link to open the notes from About", () => {
    const { ui, modal } = fakeUi();
    render(html`<a data-act="version-notes" href="/help/changelog">v1</a>`, modal);
    wireAboutVersionLink(ui);
    modal.querySelector<HTMLAnchorElement>("a")!.click();
    expect(openPageInTab).toHaveBeenCalledTimes(1);
    expect(vi.mocked(openPageInTab).mock.calls[0]![2]).toBe("about");
  });
});

describe("About this game's version line", () => {
  it("is a link to the release notes when given their address, and plain text without", () => {
    const linked = drawElement<HTMLDivElement>(
      html`<div>${helpAboutBody("1.2.3", "", undefined, "/notes#1.2.3")}</div>`,
    );
    const a = linked.querySelector<HTMLAnchorElement>('a[data-act="version-notes"]')!;
    expect([a.getAttribute("href"), a.target, a.title, a.textContent]).toEqual([
      "/notes#1.2.3",
      "_blank",
      RELEASE_NOTES_TITLE,
      "v1.2.3",
    ]);
    const plain = drawElement<HTMLDivElement>(html`<div>${helpAboutBody("1.2.3")}</div>`);
    expect(plain.querySelector('a[data-act="version-notes"]')).toBeNull();
    expect(plain.querySelector(".app-version")!.textContent).toBe("v1.2.3");
  });
});
