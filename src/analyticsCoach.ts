import { trackEvent } from "./analyticsCore";
import type { OnboardingReport } from "./ui/onboardingReport";

/**
 * The Getting Started checklist's counts (`coach_opened`, `coach_step`,
 * `coach_closed`): where first-time players stop in it, read as a funnel from
 * the openings. At most seven rows an opening, and only for a player the
 * checklist opens for. Step ids and fixed codes only.
 */
export const coachReport: OnboardingReport = {
  opened: (at, replay) => trackEvent("coach_opened", { at, replay }),
  step: (step, index) => trackEvent("coach_step", { step, index }),
  closed: (at) => trackEvent("coach_closed", { at }),
};
