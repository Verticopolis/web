import { describe, expect, it, vi } from "vitest";

/** The desktop build offers no folders (src/build/desktopBuild.ts); the flag
 *  is replaced through `../deployTarget`. */

const deploy = vi.hoisted(() => ({ desktop: true }));
vi.mock("../deployTarget", () => ({
  get DESKTOP_BUILD() {
    return deploy.desktop;
  },
}));

const { canLinkFolder, foldersOffered } = await import("./linkedFolder");

/** A Chromium page that could link a folder. */
const chromium = (): Window => {
  const w: Record<string, unknown> = { showDirectoryPicker: () => {}, isSecureContext: true };
  w.top = w;
  w.self = w;
  return w as unknown as Window;
};

describe("folders in the desktop build", () => {
  it("are not offered, even where the browser has a picker", () => {
    deploy.desktop = true;
    expect(foldersOffered()).toBe(false);
    expect(canLinkFolder(chromium())).toBe(false);
  });

  it("are offered in the web build", () => {
    deploy.desktop = false;
    expect(foldersOffered()).toBe(true);
    expect(canLinkFolder(chromium())).toBe(true);
  });
});

describe("a folder linked before the desktop build hid folders", () => {
  it("is no folder at all there, so its tower is kept in My Towers", async () => {
    const { linkedFolder } = await import("./linkedFolder");
    localStorage.setItem("verticopolis-linked-folder", "Towers");
    localStorage.setItem("verticopolis-linked-folder-link", "link-1");
    deploy.desktop = true;
    expect(linkedFolder.state()).toBeNull();
    expect(linkedFolder.linkId()).toBeNull();
    deploy.desktop = false;
    expect(linkedFolder.state()).toEqual({ name: "Towers", access: "prompt" });
    expect(linkedFolder.linkId()).toBe("link-1");
    localStorage.clear();
  });
});
