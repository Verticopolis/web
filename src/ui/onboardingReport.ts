import type { ONBOARDING_FLAG } from "./Onboarding";

/** The id of each Getting Started step, in checklist order. */
export type OnboardStepId = keyof typeof ONBOARDING_FLAG;

/** How a checklist closed: on the step it was skipped at, `finished` when every
 *  step was done, or `swapped` when a swap brought in a tower that had them all. */
export type OnboardCloseAt = OnboardStepId | "finished" | "swapped";

/** The checklist's progress, as it happens: opened on a step, each step the
 *  player did, and one close. */
export interface OnboardingReport {
  opened(at: OnboardStepId, replay: boolean): void;
  step(id: OnboardStepId, index: number): void;
  closed(at: OnboardCloseAt): void;
}

/** Passes a checklist's progress to its report, each step at most once per
 *  opening, so a step that comes undone and is done again counts once. */
export class OnboardingTally {
  private readonly done = new Set<number>();

  constructor(
    private readonly report: () => OnboardingReport | undefined,
    private readonly ids: readonly { id: OnboardStepId }[],
  ) {}

  opened(step: number, replay: boolean): void {
    this.done.clear();
    this.report()?.opened(this.ids[step].id, replay);
  }

  /** The steps from `from` up to `to` are done. Only play advances them: a
   *  swapped-in tower's steps are never the player's. */
  advanced(from: number, to: number): void {
    for (let i = from; i < to; i++) {
      if (this.done.has(i)) continue;
      this.done.add(i);
      this.report()?.step(this.ids[i].id, i);
    }
  }

  closed(at: OnboardCloseAt): void {
    this.report()?.closed(at);
  }
}
