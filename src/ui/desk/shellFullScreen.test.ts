import { afterEach, describe, expect, it, vi } from "vitest";
import { askShellFullScreen, resetShellFullScreen, SHELL_FULL_SCREEN_PATH, shellFullScreen } from "./shellFullScreen";

const answer = (ok: boolean, body: unknown) => vi.fn(async () => ({ ok, json: async () => body }));

afterEach(() => resetShellFullScreen());

describe("askShellFullScreen", () => {
  it("never asks outside the desktop build, and forgets an earlier answer", async () => {
    await askShellFullScreen(answer(true, { fullScreen: true }), true);
    const fetcher = answer(true, { fullScreen: true });
    expect(await askShellFullScreen(fetcher, false)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
    expect(shellFullScreen()).toBeNull();
  });

  it.each([true, false])("keeps the shell's answer that the window is full screen: %s", async (on) => {
    const fetcher = answer(true, { fullScreen: on });
    expect(await askShellFullScreen(fetcher, true)).toBe(on);
    expect(fetcher).toHaveBeenCalledWith(SHELL_FULL_SCREEN_PATH, { cache: "no-store" });
    expect(shellFullScreen()).toBe(on);
  });

  it.each([
    ["a 404", answer(false, null)],
    ["a body that is not an object", answer(true, "true")],
    ["a body with no boolean", answer(true, { fullScreen: "yes" })],
  ])("leaves the answer unknown on %s", async (_name, fetcher) => {
    await askShellFullScreen(answer(true, { fullScreen: true }), true);
    expect(await askShellFullScreen(fetcher, true)).toBeNull();
    expect(shellFullScreen()).toBeNull();
  });

  it("leaves the answer unknown when the ask or its body fails", async () => {
    const failing = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await askShellFullScreen(failing, true)).toBeNull();
    const badBody = vi.fn(async () => ({
      ok: true,
      json: async () => {
        throw new SyntaxError("bad JSON");
      },
    }));
    expect(await askShellFullScreen(badBody, true)).toBeNull();
  });
});
