import { describe, expect, it, vi } from "vitest";
import { html, type TemplateResult } from "lit-html";
import type { RenderCatalog } from "@verticopolis/components/render/renderModel";
import { LAYOUT_TEXT } from "../tests/portKit/mockPort";
import { createPortUnitDiagnostics, createPortUnitParts, createUnitFacts } from "./portUnitDiagnostics";
import { renderToFragment } from "../ui/testing/litTestUtils";

/**
 * The room card's problem lines over a mock port: the `unitFacts` record read
 * into named facts, and the wiring around the components card kit (the
 * catalog rules read once a card, the service sections in their place, the
 * Help links into the manual). The words of each line are the components'
 * (`windows/problemLines`, held by its tests); the lines on the Rust engine
 * are in `portUnitDiagnostics.integration.test.ts` and the card goldens.
 */

/** The engine's view layout (the checked-in fixture), with the tables these tests code by. */
type CodeTable = "vacateReasons" | "bindings" | "accessLines" | "noRateLines" | "kinds";
const VIEW_LAYOUT = JSON.parse(LAYOUT_TEXT) as { records: { unitFacts: string[] } } & Record<CodeTable, string[]>;
const slots = VIEW_LAYOUT.records.unitFacts;
function facts(changes: Record<string, number>): Float64Array {
  const record = new Float64Array(slots.length).fill(NaN);
  record[slots.indexOf("id")] = 73;
  for (const [name, value] of Object.entries(changes)) {
    const slot = slots.indexOf(name);
    if (slot < 0) throw new Error(`unknown facts field: ${name}`);
    record[slot] = value;
  }
  return record;
}
function code(table: CodeTable, value: string): number {
  const at = VIEW_LAYOUT[table].indexOf(value);
  if (at < 0) throw new Error(`${table} has no ${value}`);
  return at;
}
const port = (record: Float64Array) => ({ viewLayout: () => LAYOUT_TEXT, unitFacts: vi.fn(() => record) });
const read = (record: Float64Array, id = 73) => createUnitFacts(port(record))(id);

/** A catalog that names the express elevator and the fitness club. */
const CATALOG = {
  facilities: [
    { key: "elevatorExpress", name: "Express Elevator" },
    { key: "fitnessClub", name: "Fitness Club" },
  ],
} as unknown as RenderCatalog;
const MODERN_RULES = () => ({ quotesLobbyDistance: true, advisesFixes: true });
function text(lines: readonly TemplateResult[]): string {
  return lines.map((line) => (renderToFragment(line).textContent ?? "").trim()).join("\n");
}

describe("createUnitFacts", () => {
  it("reads a quiet room as no problems", () => {
    expect(read(facts({ access: code("accessLines", "reachable") }))).toEqual({
      access: "reachable",
      noRate: null,
      farWalk: false,
      lobby: null,
      gripe: null,
      wontLease: null,
      notice: null,
      amenity: null,
    });
  });

  it("reads nothing for a short record or one about another room", () => {
    expect(read(new Float64Array(0))).toBeUndefined();
    expect(read(facts({}), 74)).toBeUndefined();
  });

  it("reads a congestion gripe with the roomiest elevator, and the lease gripe from its own slots", () => {
    const record = facts({
      gripe: 1,
      gripeCause: code("vacateReasons", "congestion"),
      gripeBinding: code("bindings", "elevator"),
      gripeElevatorHere: 1,
      gripeShaftKind: code("kinds", "elevatorExpress"),
      gripeShaftBottom: -1,
      gripeShaftTop: 15,
      gripeShaftCars: 3,
      gripeShaftMaxCars: 8,
      wontLease: 1,
      carry: 1200,
      leaseGripe: 1,
      leaseGripeCause: code("vacateReasons", "unmetDemand"),
      leaseGripeCoverage: 0,
      leaseGripeFloorReachable: 1,
    });
    const f = read(record)!;
    expect(f.gripe).toEqual({
      cause: "congestion",
      binding: "elevator",
      elevatorHere: true,
      adjacent: false,
      club: false,
      coverage: null,
      floorReachable: false,
      roomyShaft: { kind: "elevatorExpress", bottom: -1, top: 15, cars: 3, maxCars: 8 },
    });
    expect(f.wontLease).toEqual({
      carry: 1200,
      gripe: {
        cause: "unmetDemand",
        binding: null,
        elevatorHere: false,
        adjacent: false,
        club: false,
        coverage: 0,
        floorReachable: true,
        roomyShaft: null,
      },
    });
  });

  it("reads the lobby block, No Rate, a long walk, a notice and the amenity", () => {
    const f = read(
      facts({
        noRate: code("noRateLines", "occupied"),
        farWalk: 1,
        lobby: 1,
        sinking: 1,
        lobbyDistance: 13,
        slot: 1,
        slotFloor: 75,
        needsSupport: 1,
        notice: 1,
        noticeReason: code("vacateReasons", "noise"),
        minutesLeft: 90,
        noticeSatisfaction: 0.01,
        keepAt: 0.35,
        amenity: code("kinds", "fitnessClub"),
        amenityLift: 0.12,
      }),
    )!;
    expect(f).toMatchObject({
      noRate: "occupied",
      farWalk: true,
      lobby: { distance: 13, sinking: true, slotFloor: 75, onSlot: false, needsSupport: true, clearFirst: false },
      notice: { reason: "noise", minutesLeft: 90, satisfaction: 0.01, keepAt: 0.35 },
      amenity: { kind: "fitnessClub", lift: 0.12 },
    });
    // No slot floor without the slot flag; no notice without a reason; no
    // amenity that lifts nothing.
    const bare = read(facts({ lobby: 1, slot: 0, slotFloor: 3, notice: 1, amenity: 2, amenityLift: 0 }))!;
    expect([bare.lobby?.slotFloor, bare.notice, bare.amenity]).toEqual([null, null, null]);
  });
});

describe("the card's lines", () => {
  it("words the facts through the card kit, naming the elevator by the catalog", () => {
    const record = facts({
      access: code("accessLines", "reachable"),
      gripe: 1,
      gripeCause: code("vacateReasons", "congestion"),
      gripeBinding: code("bindings", "elevator"),
      gripeShaftKind: code("kinds", "elevatorExpress"),
      gripeShaftBottom: -1,
      gripeShaftTop: 15,
      gripeShaftCars: 3,
      gripeShaftMaxCars: 8,
    });
    const lines = text(createPortUnitDiagnostics(port(record), MODERN_RULES, () => CATALOG)(73));
    expect(lines).toContain("Access: reachable from the lobby.");
    expect(lines).toContain("The express elevator on floors B2–15 runs 3 of 8 cars");
  });

  it("reads the rules and the catalog once a card, and has no lines for a room with no facts", () => {
    const rules = vi.fn(MODERN_RULES);
    const catalog = vi.fn(() => CATALOG);
    const parts = createPortUnitParts(port(facts({ farWalk: 1 })), rules, catalog);
    parts(73);
    expect([rules.mock.calls.length, catalog.mock.calls.length]).toEqual([1, 1]);
    expect(parts(74).lines).toEqual([]);
    expect(rules).toHaveBeenCalledOnce();
  });

  it("puts a room's service sections and a block read later in their places", () => {
    const service = vi.fn(() => ({ lines: [html`<div>SERVICE</div>`], trailing: [html`<div>RETAIL</div>`] }));
    const reads: string[] = [];
    const onNotice = facts({
      access: code("accessLines", "reachable"),
      notice: 1,
      noticeReason: code("vacateReasons", "rent"),
      minutesLeft: 600,
      noticeSatisfaction: 0.25,
      keepAt: 0.4,
    });
    const p = {
      viewLayout: () => LAYOUT_TEXT,
      unitFacts: () => {
        reads.push("unitFacts");
        return onNotice;
      },
    };
    const block = () => {
      reads.push("recycling");
      return [html`<div>RECYCLING</div>`];
    };
    const lines = text(createPortUnitDiagnostics(p, MODERN_RULES, () => CATALOG, service)(73, block));
    const order = ["Access:", "SERVICE", "RECYCLING", "Giving notice:", "RETAIL"].map((m) => lines.indexOf(m));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(service).toHaveBeenCalledWith(73);
    expect(reads).toEqual(["unitFacts", "recycling"]);
  });

  it("links a problem line to its page in the manual, opened from the inspector", () => {
    const frag = renderToFragment(
      createPortUnitDiagnostics(port(facts({ farWalk: 1 })), MODERN_RULES, () => CATALOG)(73)[0],
    );
    const link = frag.querySelector<HTMLAnchorElement>("a.help-topic")!;
    expect(link.textContent).toBe("Help");
    expect(link.dataset.helpTopic).toBe("farWalk");
    expect(link.getAttribute("aria-label")).toBe("Help on long walks");
    expect(link.getAttribute("href")).toContain(
      "stairs-and-escalators/?from=game&via=inspector#how-far-will-people-walk",
    );
    expect(link.target).toBe("_blank");
  });
});
