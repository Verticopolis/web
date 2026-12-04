import { afterEach, describe, expect, it, vi } from "vitest";
import { MANUAL_PAGE_TYPE } from "@verticopolis/components/windows/desk/deskManualProtocol";
import { MANUAL_TITLE } from "@verticopolis/components/windows/desk/deskManual";
import { HELP_LIMITS } from "@verticopolis/components/windows/desk/deskGeometry";

const trackAppAction = vi.fn();
const trackDeskClose = vi.fn();
const sponsorOffered = vi.fn(() => true);
vi.mock("../../analyticsActions", () => ({ trackAppAction: (...a: unknown[]) => trackAppAction(...a) }));
vi.mock("./deskAnalytics", () => ({ trackDeskClose: (...a: unknown[]) => trackDeskClose(...a) }));
vi.mock("../splashTemplate", () => ({
  SPONSOR_URL: "https://sponsor.example/",
  sponsorOffered: () => sponsorOffered(),
}));

const { REPORT_URL, addDeskManual, buildDeskManual, deskManual, removeDeskManual, setDeskManual } =
  await import("./deskHelpWindow");

/** The game's manual window on the page, its frame's window stood in for by a spy. */
function placed(bringUp = vi.fn()) {
  const win = buildDeskManual(document, bringUp);
  document.body.append(win.frame.root);
  const frameWin = { location: { replace: vi.fn() }, postMessage: vi.fn() };
  Object.defineProperty(win.frame.page, "contentWindow", { value: frameWin, configurable: true });
  return { win, frameWin, bringUp };
}

/** The page in `frameWin` saying it shows `path`. */
function says(frameWin: unknown, path: string): void {
  const event = new MessageEvent("message", {
    data: { type: MANUAL_PAGE_TYPE, path, title: "Page", look: "auto" },
    origin: location.origin,
  });
  Object.defineProperty(event, "source", { value: frameWin });
  window.dispatchEvent(event);
}

/** The window menu's item reporting `code`. */
const menuItem = (root: HTMLElement, code: string) =>
  root.querySelector<HTMLElement>(`.desk-help-menu [data-help-item="${code}"]`);

/** The Help menu's item codes the window offers, in order. */
const helpItems = (root: HTMLElement) =>
  ["whats_new", "report", "sponsor"].filter((code) => menuItem(root, code) !== null);

afterEach(() => {
  removeDeskManual();
  document.body.replaceChildren();
  vi.clearAllMocks();
  sponsorOffered.mockReturnValue(true);
});

describe("buildDeskManual", () => {
  it("shows the game's manual pages under /help, and brings the window up", () => {
    const { win, frameWin, bringUp } = placed();
    win.show("/help/rooms/?from=game&via=help_key");
    expect(win.frame.page.getAttribute("src")).toBe("/help/rooms/?from=game&via=help_key");
    expect(bringUp).toHaveBeenCalledOnce();
    says(frameWin, "/rooms/hotels/");
    menuItem(win.frame.root, "whats_new")!.click();
    expect(frameWin.location.replace).toHaveBeenLastCalledWith("/help/changelog/");
  });

  it("opens the page showing in a browser tab at the game's own manual address", () => {
    const { win, frameWin } = placed();
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    win.show("/help/");
    says(frameWin, "/rooms/hotels/");
    menuItem(win.frame.root, "open_browser")!.click();
    expect(open).toHaveBeenCalledWith("/help/rooms/hotels/", "_blank", expect.stringContaining("noopener"));
    open.mockRestore();
  });

  it("offers What's New, Report a Problem… and the sponsor link in Help, and drops the sponsor link where the game offers none", () => {
    const { win } = placed();
    expect(helpItems(win.frame.root)).toEqual(["whats_new", "report", "sponsor"]);
    expect(menuItem(win.frame.root, "report")!.getAttribute("href")).toBe(REPORT_URL);
    expect(menuItem(win.frame.root, "sponsor")!.getAttribute("href")).toBe("https://sponsor.example/");
    expect(menuItem(win.frame.root, "sponsor")!.textContent).toContain("Sponsor Verticopolis");
    sponsorOffered.mockReturnValue(false);
    const without = placed().win;
    expect(helpItems(without.frame.root)).toEqual(["whats_new", "report"]);
    without.dispose();
  });

  it("reports the window's close and its menu picks", () => {
    const { win } = placed();
    win.show("/help/");
    menuItem(win.frame.root, "exit")!.click();
    expect(trackAppAction).toHaveBeenCalledWith("desk_help_menu", "exit");
    expect(trackDeskClose).toHaveBeenCalledWith("help");
    expect(win.isOpen()).toBe(false);
  });
});

describe("addDeskManual", () => {
  it("puts the closed window on the desk as its help slot, and is the desk's manual until the desk comes down", () => {
    const desk = document.createElement("div");
    document.body.append(desk);
    const bringUp = vi.fn();
    const slot = addDeskManual(document, desk, bringUp);
    const win = deskManual()!;
    expect(win.frame.root.parentElement).toBe(desk);
    expect(slot).toMatchObject({ id: "help", el: win.frame.root, layer: "tool", limits: HELP_LIMITS, canMax: true });
    expect(slot.label()).toBe(MANUAL_TITLE);
    expect(slot.isOpen()).toBe(false);
    win.show("/help/");
    expect(slot.isOpen()).toBe(true);
    expect(bringUp).toHaveBeenCalledOnce();
    slot.close?.();
    expect(win.isOpen()).toBe(false);
    removeDeskManual();
    expect(deskManual()).toBeNull();
  });

  it("lets the game set and clear the desk's manual", () => {
    const { win } = placed();
    setDeskManual(win);
    expect(deskManual()).toBe(win);
    setDeskManual(null);
    expect(deskManual()).toBeNull();
    win.dispose();
  });
});
