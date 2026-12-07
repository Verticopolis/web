import { describe, expect, it } from "vitest";
import { SCHEDULE_HOURS } from "@verticopolis/engine/port/scheduleSlots";
import { catalogFor } from "../tests/catalogFixture";
import { scheduleDialogFacts, scheduleLimits } from "./scheduleDialogFacts";

describe("scheduleLimits", () => {
  it("takes the ranges from the catalog's rules, over the engine's day", () => {
    const { elevatorSchedule } = catalogFor("modern").rules;
    expect(scheduleLimits({ elevatorSchedule })).toEqual({
      hours: SCHEDULE_HOURS,
      waitingCarResponseMax: elevatorSchedule.waitingCarResponseMax,
      floorDepartureMax: elevatorSchedule.floorDepartureMax,
      floorDepartureStep: 2,
      floorDepartureDefault: elevatorSchedule.floorDepartureDefault,
    });
  });

  it("follows the catalog when its ranges change", () => {
    const limits = scheduleLimits({
      elevatorSchedule: { waitingCarResponseMax: 9, floorDepartureMax: 20, floorDepartureDefault: 10 },
    });
    expect(limits).toMatchObject({ waitingCarResponseMax: 9, floorDepartureMax: 20, floorDepartureDefault: 10 });
  });
});

describe("scheduleDialogFacts", () => {
  it("words a Classic express's stops by the 15th-floor rule", () => {
    const facts = scheduleDialogFacts("elevatorExpress", catalogFor("classic").rules);
    expect(facts.isExpress).toBe(true);
    expect(facts.expressRule?.caption).toContain("every 15th floor");
    expect(facts.expressRule?.passes).toContain("every 15th floor");
  });

  it("leaves a Modern express to the dialog's lobby wording, and a standard shaft unworded", () => {
    expect(scheduleDialogFacts("elevatorExpress", catalogFor("modern").rules)).toMatchObject({
      isExpress: true,
      expressRule: undefined,
    });
    expect(scheduleDialogFacts("elevatorStandard", catalogFor("classic").rules)).toMatchObject({
      isExpress: false,
      expressRule: undefined,
    });
  });

  it("shows Modern's helpers and hides them in Classic", () => {
    const modern = scheduleDialogFacts("elevatorStandard", catalogFor("modern").rules).ux;
    const classic = scheduleDialogFacts("elevatorStandard", catalogFor("classic").rules).ux;
    expect(modern).toMatchObject({ presets: true, autoTune: true, advice: true });
    expect(classic).toMatchObject({ presets: false, autoTune: false, advice: false });
  });
});
