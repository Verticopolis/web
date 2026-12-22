import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ONBOARDING_FLAG, OnboardingController, type OnboardingPort } from "./Onboarding";
import type { OnboardingReport } from "./onboardingReport";

/**
 * The Getting Started checklist's progress reports (the `coach_*` counts): one
 * opening, each step the player does once per opening, and one close. A
 * `vi.fn` port stands in for the engine's `onboarding()` bits.
 */

const ALL = Object.values(ONBOARDING_FLAG).reduce((a, b) => a | b, 0);

function setup() {
  const report = { opened: vi.fn(), step: vi.fn(), closed: vi.fn() } satisfies OnboardingReport;
  const ctl = new OnboardingController({
    mq: { matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as MediaQueryList,
    showHelp: vi.fn(),
    pauseForSplash: vi.fn(),
    chime: vi.fn(),
    report,
  });
  let bits = 0;
  const port: OnboardingPort = { onboarding: vi.fn(() => bits) };
  const set = (b: number) => {
    bits = b;
  };
  return { ctl, report, port, set };
}

const skip = () => document.querySelector<HTMLElement>('[data-onboard="skip"]')!.click();

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
  localStorage.clear();
});

describe("Getting Started reports", () => {
  it("reports the opening on its first step, and whether a replay opened it", () => {
    const a = setup();
    expect(a.ctl.arm(a.port)).toBe(true);
    expect(a.report.opened).toHaveBeenCalledExactlyOnceWith("lobby", false);

    document.body.replaceChildren();
    localStorage.clear();
    const b = setup();
    b.set(ONBOARDING_FLAG.lobby | ONBOARDING_FLAG.floor);
    expect(b.ctl.arm(b.port, true)).toBe(true);
    expect(b.report.opened).toHaveBeenCalledExactlyOnceWith("office", true);
  });

  it("reports nothing when there is nothing to teach", () => {
    const { ctl, report, port, set } = setup();
    set(ALL);
    expect(ctl.arm(port, true)).toBe(false);
    expect(report.opened).not.toHaveBeenCalled();
    expect(report.step).not.toHaveBeenCalled();
    expect(report.closed).not.toHaveBeenCalled();
  });

  it("reports one step for one advance", () => {
    const { ctl, report, port, set } = setup();
    ctl.arm(port);
    set(ONBOARDING_FLAG.lobby);
    ctl.tick();
    ctl.tick();
    expect(report.step).toHaveBeenCalledExactlyOnceWith("lobby", 0);
  });

  it("reports every step of a jump, in order", () => {
    const { ctl, report, port, set } = setup();
    ctl.arm(port);
    set(ONBOARDING_FLAG.lobby | ONBOARDING_FLAG.floor | ONBOARDING_FLAG.office);
    ctl.tick();
    expect(report.step.mock.calls).toEqual([
      ["lobby", 0],
      ["floor", 1],
      ["office", 2],
    ]);
  });

  it("never reports steps that were done before the opening", () => {
    const { ctl, report, port, set } = setup();
    set(ONBOARDING_FLAG.lobby | ONBOARDING_FLAG.floor);
    ctl.arm(port, true);
    set(ONBOARDING_FLAG.lobby | ONBOARDING_FLAG.floor | ONBOARDING_FLAG.office);
    ctl.tick();
    expect(report.step).toHaveBeenCalledExactlyOnceWith("office", 2);
  });

  it("reports nothing for a swapped-in tower's steps, and a step done twice once", () => {
    const { ctl, report, port, set } = setup();
    ctl.arm(port);
    set(ONBOARDING_FLAG.lobby);
    ctl.tick();
    // An undo takes the lobby away, then a swap brings in a tower with a floor too.
    set(0);
    ctl.adoptSim(port, true);
    set(ONBOARDING_FLAG.lobby);
    ctl.tick();
    set(ONBOARDING_FLAG.lobby | ONBOARDING_FLAG.floor);
    ctl.adoptSim(port, true);
    expect(report.step.mock.calls).toEqual([["lobby", 0]]);
    set(ONBOARDING_FLAG.lobby | ONBOARDING_FLAG.floor | ONBOARDING_FLAG.office);
    ctl.tick();
    expect(report.step.mock.calls).toEqual([
      ["lobby", 0],
      ["office", 2],
    ]);
  });

  it("never reports a later step the tower had done before the opening", () => {
    const { ctl, report, port, set } = setup();
    set(ONBOARDING_FLAG.play);
    ctl.arm(port, true);
    set(ALL & ~ONBOARDING_FLAG.connect);
    ctl.tick();
    set(ALL);
    ctl.tick();
    expect(report.step.mock.calls).toEqual([
      ["lobby", 0],
      ["floor", 1],
      ["office", 2],
      ["connect", 3],
    ]);
  });

  it("never reports a later step a swapped-in tower brought", () => {
    const { ctl, report, port, set } = setup();
    ctl.arm(port);
    set(ONBOARDING_FLAG.lobby | ONBOARDING_FLAG.office);
    ctl.adoptSim(port, true);
    set(ONBOARDING_FLAG.lobby | ONBOARDING_FLAG.floor | ONBOARDING_FLAG.office);
    ctl.tick();
    expect(report.step).toHaveBeenCalledExactlyOnceWith("floor", 1);
  });

  it("reports a swap onto a tower with every step done as swapped", () => {
    const { ctl, report, port, set } = setup();
    ctl.arm(port);
    set(ALL);
    ctl.adoptSim(port, true);
    expect(report.closed).toHaveBeenCalledExactlyOnceWith("swapped");
    expect(report.step).not.toHaveBeenCalled();
  });

  it("reports Skip once, on the step it was skipped at", () => {
    const { ctl, report, port, set } = setup();
    ctl.arm(port);
    set(ONBOARDING_FLAG.lobby);
    ctl.tick();
    skip();
    expect(report.closed).toHaveBeenCalledExactlyOnceWith("floor");
  });

  it("reports finishing once, whatever ends the send-off", () => {
    vi.useFakeTimers();
    const { ctl, report, port, set } = setup();
    ctl.arm(port);
    set(ALL);
    ctl.tick();
    expect(report.step).toHaveBeenCalledTimes(5);
    expect(report.closed).toHaveBeenCalledExactlyOnceWith("finished");
    document.getElementById("onboard")?.click();
    vi.advanceTimersByTime(7000);
    ctl.tick();
    expect(report.closed).toHaveBeenCalledTimes(1);
  });

  it("starts a new count when a replay opens it again", () => {
    const { ctl, report, port, set } = setup();
    ctl.arm(port);
    set(ONBOARDING_FLAG.lobby);
    ctl.tick();
    skip();
    localStorage.clear();
    set(0);
    ctl.arm(port, true);
    set(ONBOARDING_FLAG.lobby);
    ctl.tick();
    expect(report.opened.mock.calls).toEqual([
      ["lobby", false],
      ["lobby", true],
    ]);
    expect(report.step.mock.calls).toEqual([
      ["lobby", 0],
      ["lobby", 0],
    ]);
  });
});
