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
