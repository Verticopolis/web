import { describe, it, expect } from "vitest";
import { catalogFor } from "../tests/catalogFixture";
import { classifyToolGesture, isPaintKind } from "@verticopolis/components/render/touchBuild";
import type { Tool } from "../ui/UI";
import type { FacilityKind } from "@verticopolis/engine/model/types";

const CAT = catalogFor("classic");

const build = (kind: FacilityKind): Tool => ({ type: "build", kind });
const TOUCH = true;
const MOUSE = false;

describe("classifyToolGesture: the pan-vs-act routing matrix", () => {
  it("paint tools (floor/lobby/parking) drag-paint on touch AND mouse — mobile can lay a run", () => {
    for (const k of ["floor", "lobby", "parking"] as const) {
      expect(classifyToolGesture(CAT, build(k), 0, TOUCH, false)).toBe("action");
      expect(classifyToolGesture(CAT, build(k), 0, MOUSE, false)).toBe("action");
    }
  });

  it("drag-sized transports (elevators) own the drag on touch", () => {
    for (const k of ["elevatorStandard", "elevatorService", "elevatorExpress"] as const) {
      expect(classifyToolGesture(CAT, build(k), 0, TOUCH, false)).toBe("action");
    }
  });

  it("fixed-span transports (stairs/escalator) tap-place on touch, drag on mouse", () => {
    for (const k of ["stairs", "escalator"] as const) {
      expect(classifyToolGesture(CAT, build(k), 0, TOUCH, false)).toBe("pan"); // finger-down can still pan
      expect(classifyToolGesture(CAT, build(k), 0, MOUSE, false)).toBe("action");
    }
  });

  it("non-paint rooms own the one-finger touch drag now (offset ghost, place on release), still act on mouse", () => {
    for (const k of ["office", "shop", "parkingRamp"] as const) {
      expect(classifyToolGesture(CAT, build(k), 0, TOUCH, false)).toBe("action");
      expect(classifyToolGesture(CAT, build(k), 0, MOUSE, false)).toBe("action");
    }
  });

  it("bulldoze pans+taps on touch, drags on mouse", () => {
    expect(classifyToolGesture(CAT, { type: "bulldoze" }, 0, TOUCH, false)).toBe("pan");
    expect(classifyToolGesture(CAT, { type: "bulldoze" }, 0, MOUSE, false)).toBe("action");
  });

  it("inspect always pans; a non-left button or held pan key always pans", () => {
    expect(classifyToolGesture(CAT, { type: "inspect" }, 0, TOUCH, false)).toBe("pan");
    expect(classifyToolGesture(CAT, { type: "inspect" }, 0, MOUSE, false)).toBe("pan");
    expect(classifyToolGesture(CAT, build("floor"), 1, TOUCH, false)).toBe("pan"); // middle button
    expect(classifyToolGesture(CAT, build("floor"), 0, MOUSE, true)).toBe("pan"); // Space/Shift held
  });

  it("the pan key (Space or Shift) beats every drag-owning gesture on mouse", () => {
    // The whole point of the modifier: it is the escape hatch out of the
    // tools that otherwise own left-drag (paint runs, drag-sized shafts,
    // bulldoze sweeps). Nothing may place, size, or demolish under it.
    expect(classifyToolGesture(CAT, build("lobby"), 0, MOUSE, true)).toBe("pan"); // paint run
    expect(classifyToolGesture(CAT, build("parking"), 0, MOUSE, true)).toBe("pan"); // paint run
    expect(classifyToolGesture(CAT, build("elevatorStandard"), 0, MOUSE, true)).toBe("pan"); // drag-sized shaft
    expect(classifyToolGesture(CAT, build("office"), 0, MOUSE, true)).toBe("pan"); // room
    expect(classifyToolGesture(CAT, build("stairs"), 0, MOUSE, true)).toBe("pan"); // fixed flight
    expect(classifyToolGesture(CAT, { type: "bulldoze" }, 0, MOUSE, true)).toBe("pan");
    // Touch with the key held (hybrid device): still pans, same rule.
    expect(classifyToolGesture(CAT, build("elevatorStandard"), 0, TOUCH, true)).toBe("pan");
  });

  it("isPaintKind covers floor, lobby and parking (not the ramp)", () => {
    for (const k of ["floor", "lobby", "parking"] as const) expect(isPaintKind(k)).toBe(true);
    for (const k of ["office", "parkingRamp", "stairs", "elevatorStandard"] as const) {
      expect(isPaintKind(k)).toBe(false);
    }
  });
});
