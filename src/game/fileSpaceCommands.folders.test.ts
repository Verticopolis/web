import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { GameApp } from "../main";

/** Which folder places the Open and Save As windows get: the linked folder,
 *  From a folder…, or neither in a build without folders. */

const m = vi.hoisted(() => ({ offered: true, canLink: false }));
vi.mock("../storage/linkedFolder", () => ({
  foldersOffered: () => m.offered,
  canLinkFolder: () => m.offered && m.canLink,
  linkedFolder: {},
}));

const { places } = await import("./fileSpaceCommands");
const app = {} as GameApp;

// happy-dom's inputs can't pick a folder; a Chromium or Firefox page's can.
beforeAll(() => {
  Object.defineProperty(HTMLInputElement.prototype, "webkitdirectory", { value: false, configurable: true });
});
afterAll(() => {
  delete (HTMLInputElement.prototype as { webkitdirectory?: boolean }).webkitdirectory;
});

describe("the folder places", () => {
  it("are the linked folder where the browser can link one", () => {
    m.offered = true;
    m.canLink = true;
    const p = places(app);
    expect(p.linked?.canLink).toBe(true);
    expect(p.canPickFolder).toBe(false);
  });

  it("are From a folder… where it can only pick a folder's files", () => {
    m.offered = true;
    m.canLink = false;
    expect(places(app)).toEqual({ linked: null, canPickFolder: true });
  });

  it("are neither in a build without folders", () => {
    m.offered = false;
    m.canLink = true;
    expect(places(app)).toEqual({ linked: null, canPickFolder: false });
  });
});
