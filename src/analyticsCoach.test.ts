import { describe, it, expect, vi, beforeEach } from "vitest";

const trackEvent = vi.fn();
vi.mock("./analyticsCore", () => ({ trackEvent: (...a: unknown[]) => trackEvent(...a) }));

const { coachReport } = await import("./analyticsCoach");

describe("coachReport", () => {
  beforeEach(() => trackEvent.mockClear());

  it("sends coach_opened with the step and the replay flag only", () => {
    coachReport.opened("lobby", true);
    expect(trackEvent).toHaveBeenCalledExactlyOnceWith("coach_opened", { at: "lobby", replay: true });
  });

  it("sends coach_step with the step id and its index only", () => {
    coachReport.step("connect", 3);
    expect(trackEvent).toHaveBeenCalledExactlyOnceWith("coach_step", { step: "connect", index: 3 });
  });

  it("sends coach_closed with where it closed only", () => {
    coachReport.closed("finished");
    expect(trackEvent).toHaveBeenCalledExactlyOnceWith("coach_closed", { at: "finished" });
  });
});
