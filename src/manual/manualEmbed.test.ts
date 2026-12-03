import { describe, expect, it, vi } from "vitest";
import { MANUAL_PAGE_TYPE } from "@verticopolis/components/windows/desk/deskManualProtocol";
import { IDLE_LIMIT_MS, boundIdle, embeddedClick, gameOriginFor, pageMessage } from "./manualEmbed";

describe("gameOriginFor", () => {
  it("posts to the production game from the manual's own host, else to the page's own origin", () => {
    expect(gameOriginFor("help.verticopolis.com", "https://help.verticopolis.com")).toBe("https://verticopolis.com");
    expect(gameOriginFor("staging.verticopolis.com", "https://staging.verticopolis.com")).toBe(
      "https://staging.verticopolis.com",
    );
  });
});

describe("pageMessage", () => {
  it("names the page under the base with its query and hash, and drops the site's suffix from the title", () => {
    const at = (pathname: string, search = "", hash = "") => ({ pathname, search, hash });
    expect(
      pageMessage(at("/help/rooms/hotels/", "?q=1", "#rent"), "/help", "Hotels | Verticopolis™ Help", "dark"),
    ).toEqual({ type: MANUAL_PAGE_TYPE, path: "/rooms/hotels/?q=1#rent", title: "Hotels", look: "dark" });
    expect(pageMessage(at("/rooms/"), "", "Rooms | Verticopolis Help", "auto").title).toBe("Rooms");
    expect(pageMessage(at("/"), "", "", "auto").title).toBe("Player's Manual");
  });
});

describe("boundIdle", () => {
  it("gives idle callbacks a deadline unless they name their own", () => {
    const idle = vi.fn(() => 7);
    const win = { requestIdleCallback: idle as unknown as Window["requestIdleCallback"] };
    boundIdle(win, IDLE_LIMIT_MS);
    const cb = () => {};
    expect(win.requestIdleCallback(cb)).toBe(7);
    expect(idle).toHaveBeenLastCalledWith(cb, { timeout: IDLE_LIMIT_MS });
    win.requestIdleCallback(cb, { timeout: 50 });
    expect(idle).toHaveBeenLastCalledWith(cb, { timeout: 50 });
  });

  it("leaves a browser without idle callbacks alone", () => {
    const win = {} as Pick<Window, "requestIdleCallback">;
    boundIdle(win, IDLE_LIMIT_MS);
    expect(win.requestIdleCallback).toBeUndefined();
  });
});

describe("embeddedClick", () => {
  const HERE = "https://help.example/help/rooms/";
  const click = { button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, defaultPrevented: false };
  const link = (href: string, target = "", download = false) => ({
    href,
    target,
    hasAttribute: (name: string) => name === "download" && download,
  });

  it("replaces the page on a plain click on a link to another manual page", () => {
    expect(embeddedClick(click, link("https://help.example/help/rooms/hotels/"), HERE, "/help")).toEqual({
      replace: "https://help.example/help/rooms/hotels/",
    });
    expect(embeddedClick(click, link("https://help.example/help/rooms/?q=hotel"), HERE, "/help")).toEqual({
      replace: "https://help.example/help/rooms/?q=hotel",
    });
    expect(embeddedClick(click, link("https://help.example/help/rooms/#offices"), HERE, "/help")).toEqual({
      replace: "https://help.example/help/rooms/#offices",
    });
  });

  it("opens a plain click on a link out of the manual in a browser tab", () => {
    expect(embeddedClick(click, link("https://github.com/x"), HERE, "/help")).toEqual({ open: "https://github.com/x" });
    expect(embeddedClick(click, link("https://help.example/"), HERE, "/help")).toEqual({
      open: "https://help.example/",
    });
  });

  it("leaves other clicks and links to the browser", () => {
    const manualPage = link("https://help.example/help/rooms/hotels/");
    expect(embeddedClick({ ...click, button: 1 }, manualPage, HERE, "/help")).toBeNull();
    expect(embeddedClick({ ...click, ctrlKey: true }, manualPage, HERE, "/help")).toBeNull();
    expect(embeddedClick({ ...click, defaultPrevented: true }, manualPage, HERE, "/help")).toBeNull();
    expect(embeddedClick(click, null, HERE, "/help")).toBeNull();
    expect(embeddedClick(click, link("https://help.example/help/rooms/hotels/", "_blank"), HERE, "/help")).toBeNull();
    expect(embeddedClick(click, link("https://help.example/help/catalog.json", "", true), HERE, "/help")).toBeNull();
    expect(embeddedClick(click, link("mailto:someone@example.com"), HERE, "/help")).toBeNull();
  });
});
