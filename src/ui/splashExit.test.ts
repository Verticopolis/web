import { describe, it, expect, vi, afterEach } from "vitest";
import { OnboardingController } from "./Onboarding";
import { askShellExit, resetShellExit, SHELL_EXIT_PATH, shellExitAnswer } from "./desk/shellExit";
import { titlePickOf } from "../game/titlePicks";

/**
 * The title screen's Exit: shown last only when a desktop shell offers Exit
 * (`shellExit.ts`), drawn in when the shell's answer comes back after the
 * title screen is up, and pressing it asks the shell to close the game.
 * These drive the real `showSplash` against happy-dom with a stand-in fetch.
 */

type Answer = { status: number; ok: boolean };

function mountSplash(): HTMLElement {
  const ctl = new OnboardingController({
    mq: { matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as MediaQueryList,
    showHelp: vi.fn(),
    pauseForSplash: vi.fn(),
    chime: vi.fn(),
    setMusicProgram: vi.fn(),
  });
  ctl.showSplash({ hasSave: true, onContinue: vi.fn(), onLoadTower: vi.fn(), onNewTower: vi.fn() });
  return document.getElementById("splash")!;
}

const actions = (el: HTMLElement) =>
  Array.from(el.querySelectorAll<HTMLElement>(".splash-actions button")).map((b) => b.dataset.splash);

afterEach(() => {
  resetShellExit();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe("the title screen's Exit", () => {
  it("is not shown when the shell was never asked, as in the web game", () => {
    expect(actions(mountSplash())).not.toContain("exit");
  });

  it("is not shown when the shell does not offer Exit", async () => {
    await askShellExit(
      vi.fn(async () => ({ status: 404, ok: false })),
      true,
    );
    expect(actions(mountSplash())).not.toContain("exit");
  });

  it("appears last once the shell's late answer offers it, and asks the shell to close the game", async () => {
    let reply: (a: Answer) => void = () => {};
    const ask = vi.fn(() => new Promise<Answer>((r) => (reply = r)));
    void askShellExit(ask, true);
    const el = mountSplash();
    expect(actions(el)).not.toContain("exit");

    reply({ status: 204, ok: true });
    await shellExitAnswer();
    await Promise.resolve();
    const shown = actions(el);
    expect(shown[shown.length - 1]).toBe("exit");

    const post = vi.fn(async () => ({ status: 204, ok: true }));
    vi.stubGlobal("fetch", post);
    el.querySelector<HTMLElement>('[data-splash="exit"]')!.click();
    expect(post).toHaveBeenCalledWith(SHELL_EXIT_PATH, { method: "POST" });
  });

  it("counts as the title pick exit", () => {
    const el = document.createElement("div");
    el.id = "splash";
    el.innerHTML = '<button data-splash="exit">Exit</button>';
    document.body.appendChild(el);
    expect(titlePickOf(el.querySelector("button"))).toBe("exit");
  });
});
