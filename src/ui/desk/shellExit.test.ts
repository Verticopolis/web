import { afterEach, describe, expect, it, vi } from "vitest";
import {
  askShellExit,
  leaveForShell,
  resetShellExit,
  SHELL_EXIT_PATH,
  shellExitAnswer,
  shellExitOffered,
} from "./shellExit";

const answer = (status: number) => vi.fn(async () => ({ status, ok: status >= 200 && status < 300 }));

afterEach(() => resetShellExit());

describe("askShellExit", () => {
  it("never asks outside the desktop build, so the web game offers no Exit", async () => {
    const fetcher = answer(204);
    expect(await askShellExit(fetcher, false)).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
    expect(shellExitOffered()).toBe(false);
  });

  it("forgets an earlier offer when asked outside the desktop build", async () => {
    await askShellExit(answer(204), true);
    expect(await askShellExit(answer(204), false)).toBe(false);
    expect(shellExitOffered()).toBe(false);
  });

  it("offers Exit when the shell answers 204", async () => {
    const fetcher = answer(204);
    expect(await askShellExit(fetcher, true)).toBe(true);
    expect(fetcher).toHaveBeenCalledWith(SHELL_EXIT_PATH, { cache: "no-store" });
    expect(shellExitOffered()).toBe(true);
  });

  it.each([200, 403, 404])("offers no Exit when the shell answers %i", async (status) => {
    expect(await askShellExit(answer(status), true)).toBe(false);
    expect(shellExitOffered()).toBe(false);
  });

  it("offers no Exit when the ask fails", async () => {
    const fetcher = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await askShellExit(fetcher, true)).toBe(false);
    expect(shellExitOffered()).toBe(false);
  });
});

describe("leaveForShell", () => {
  it("posts nothing when the shell offered no Exit", async () => {
    const fetcher = answer(204);
    expect(await leaveForShell(fetcher)).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("posts to the shell once it offered Exit, and says whether it took the ask", async () => {
    await askShellExit(answer(204), true);
    const fetcher = answer(204);
    expect(await leaveForShell(fetcher)).toBe(true);
    expect(fetcher).toHaveBeenCalledWith(SHELL_EXIT_PATH, { method: "POST" });
    expect(await leaveForShell(answer(409))).toBe(false);
  });

  it("says the shell did not take the ask when the post fails", async () => {
    await askShellExit(answer(204), true);
    const fetcher = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(await leaveForShell(fetcher)).toBe(false);
  });
});

describe("shellExitAnswer", () => {
  it("is false when nothing has asked", async () => {
    expect(await shellExitAnswer()).toBe(false);
  });

  it("follows the latest ask", async () => {
    void askShellExit(answer(204), true);
    expect(await shellExitAnswer()).toBe(true);
    void askShellExit(answer(404), true);
    expect(await shellExitAnswer()).toBe(false);
  });
});
