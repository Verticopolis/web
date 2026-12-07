import type { CatalogRules } from "@verticopolis/engine/catalog/catalogTypes";
import type { FacilityKind } from "@verticopolis/engine/model/types";
import { SCHEDULE_HOURS } from "@verticopolis/engine/port/scheduleSlots";
import {
  scheduleDialogUX,
  type ElevatorScheduleUX,
} from "@verticopolis/components/windows/elevatorSchedule/scheduleRules";
import type { ExpressRuleWords } from "@verticopolis/components/windows/elevatorSchedule/scheduleState";
import type { ScheduleLimits } from "@verticopolis/components/windows/elevatorSchedule/scheduleTypes";

/**
 * What the components' elevator Schedule dialog takes from the game's rules
 * for one shaft: which helpers to show, the ranges its controls keep to, and
 * the words for a Classic express's stops. The numbers are the engine's, from
 * the catalog's `rules.elevatorSchedule` and `SCHEDULE_HOURS`.
 */

/** What one press of the departure stepper moves, in seconds: a choice of
 *  the dialog's, not a rule of the engine's. */
const DEPARTURE_STEP = 2;

/** A Classic express's stop rule, worded for the dialog (the catalog's
 *  `rules.expressStopsOn15thFloors`). */
const CLASSIC_EXPRESS: ExpressRuleWords = {
  caption: "Stops at the ground floor, every 15th floor and every basement; any of those stops can be turned off",
  passes: "An express stops only at the ground floor, every 15th floor and the basements",
};

/** The ranges the dialog's controls keep to. */
export function scheduleLimits(rules: Pick<CatalogRules, "elevatorSchedule">): ScheduleLimits {
  const { waitingCarResponseMax, floorDepartureMax, floorDepartureDefault } = rules.elevatorSchedule;
  return {
    hours: SCHEDULE_HOURS,
    waitingCarResponseMax,
    floorDepartureMax,
    floorDepartureStep: DEPARTURE_STEP,
    floorDepartureDefault,
  };
}

/** The dialog's rule-driven fields for a shaft of `kind`. */
export function scheduleDialogFacts(
  kind: FacilityKind,
  rules: Pick<CatalogRules, "elevatorSchedule" | "expressStopsOn15thFloors" | "scheduleAssist">,
): { ux: ElevatorScheduleUX; limits: ScheduleLimits; isExpress: boolean; expressRule?: ExpressRuleWords } {
  const isExpress = kind === "elevatorExpress";
  return {
    ux: scheduleDialogUX(rules),
    limits: scheduleLimits(rules),
    isExpress,
    expressRule: isExpress && rules.expressStopsOn15thFloors ? CLASSIC_EXPRESS : undefined,
  };
}
