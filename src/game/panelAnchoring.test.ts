import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { kindFacts } from "../tests/catalogKinds";
import { positionPanels, selectedScreenRect } from "./panelAnchoring";
import type { GameApp } from "../main";
import * as moves from "./movableWindows";
import * as personFocus from "@verticopolis/components/render/excalibur/personFocus";

/**
 * Unit coverage for the world-anchoring of the DOM panels. Both functions are
 * free functions over the app, so we hand-build a fake `GameApp` with vi.fn
 * stubs for the `ui` façade and a linear `engine` projection, then assert which
 * anchor calls fire and the exact screen rect that comes back.
 */

/** Linear world->screen projection so expected coordinates are easy to derive:
 *  x doubles, floor triples. */
const worldToScreenX = (x: number): number => x * 2;
const worldToScreenY = (f: number): number => f * 3;

interface FakeParts {
  matches?: boolean;
  selected?: GameApp["selected"];
  inspectAnchor?: { x: number; left: number; floor: number } | null;
  isEditorOpen?: boolean;
  isInspectorOpen?: boolean;
  buildRefusalShowing?: boolean;
  unit?: { x: number; width: number; floor: number; kind: string } | null;
  transport?: { x: number; width: number; top: number } | null;
  /** The person the person card is open on (#2092). */
  personOpen?: number | null;
}

function makeApp(parts: FakeParts = {}) {
  const ui = {
    clearEditorAnchor: vi.fn(),
    clearInspectorAnchor: vi.fn(),
    anchorEditor: vi.fn(),
    anchorInspector: vi.fn(),
    isEditorOpen: vi.fn(() => parts.isEditorOpen ?? false),
    isInspectorOpen: vi.fn(() => parts.isInspectorOpen ?? false),
  };
  const app = {
    mobileMq: { matches: parts.matches ?? false },
    ui,
    engine: { viewWidth: 800, viewHeight: 600, worldToScreenX, worldToScreenY },
    selected: parts.selected ?? null,
    inspectAnchor: parts.inspectAnchor ?? null,
    buildRefusalShowing: parts.buildRefusalShowing ?? false,
    // The engine the catalog handle reads unit heights from (#921).
    enginePort: {},
    reader: { header: { mode: "classic" } },
    selectedUnit: () => parts.unit ?? null,
    selectedTransport: () => parts.transport ?? null,
    personCard: { openId: parts.personOpen ?? null },
  };
  return { app: app as unknown as GameApp, ui };
}

describe("positionPanels", () => {
  it("on mobile with nothing open, releases both panels' anchors", () => {
    const { app, ui } = makeApp({ matches: true });
    positionPanels(app);

    expect(ui.clearEditorAnchor).toHaveBeenCalledTimes(1);
    expect(ui.clearInspectorAnchor).toHaveBeenCalledTimes(1);
    // Nothing open, so no editor/inspector anchoring is attempted.
    expect(ui.anchorEditor).not.toHaveBeenCalled();
    expect(ui.anchorInspector).not.toHaveBeenCalled();
  });

  it("on mobile, anchors the inspector peek card to its facility (tracks the room like a hover)", () => {
    const { app, ui } = makeApp({
      matches: true,
      inspectAnchor: { x: 20, left: 16, floor: 9 },
      isInspectorOpen: true,
    });
    positionPanels(app);

    expect(ui.anchorInspector).toHaveBeenCalledWith(
      { x: worldToScreenX(16), y: worldToScreenY(9), w: worldToScreenX(20) - worldToScreenX(16) },
      800,
      600,
    );
    expect(ui.clearInspectorAnchor).not.toHaveBeenCalled();
  });

  it("on mobile, keeps the editor docked (never anchors it) even when open with a selection", () => {
    const { app, ui } = makeApp({
      matches: true,
      selected: { type: "unit" } as GameApp["selected"],
      isEditorOpen: true,
      unit: { x: 1, width: 2, floor: 3, kind: "office" },
    });
    positionPanels(app);

    expect(ui.anchorEditor).not.toHaveBeenCalled();
    expect(ui.clearEditorAnchor).toHaveBeenCalledTimes(1);
  });

  it("on mobile, releases the editor's anchor even while the peek card stays anchored", () => {
    // The regression this pins: a desktop-anchored editor crossing into the
    // mobile layout while a peek/hover card is up. A shared released-flag
    // would see "something is still anchored" and leave the editor's stale
    // inline coords fighting the docked CSS layout; per-panel release frees
    // the editor on the same frame the card keeps tracking its room.
    const { app, ui } = makeApp({
      matches: true,
      selected: { type: "unit" } as GameApp["selected"],
      isEditorOpen: true,
      unit: { x: 1, width: 2, floor: 3, kind: "office" },
      inspectAnchor: { x: 20, left: 16, floor: 9 },
      isInspectorOpen: true,
    });
    positionPanels(app);

    expect(ui.anchorInspector).toHaveBeenCalled();
    expect(ui.clearEditorAnchor).toHaveBeenCalledTimes(1);
    expect(ui.clearInspectorAnchor).not.toHaveBeenCalled();
  });

  it("on desktop, anchors the editor beside the selected unit when the editor is open", () => {
    const unit = { x: 15, width: 31, floor: 10, kind: "cinema" };
    const { app, ui } = makeApp({
      selected: { type: "unit" } as GameApp["selected"],
      isEditorOpen: true,
      unit,
    });
    positionPanels(app);

    const topFloor = unit.floor + kindFacts("cinema").floors - 1;
    const expectedRect = {
      x: worldToScreenX(unit.x),
      y: worldToScreenY(topFloor),
      w: worldToScreenX(unit.x + unit.width) - worldToScreenX(unit.x),
    };
    expect(ui.anchorEditor).toHaveBeenCalledWith(expectedRect, 800, 600);
    expect(ui.clearEditorAnchor).not.toHaveBeenCalled();
    expect(ui.anchorInspector).not.toHaveBeenCalled();
  });

  it("on desktop, does NOT anchor the editor when the selection resolves to nothing", () => {
    const { app, ui } = makeApp({
      selected: { type: "unit" } as GameApp["selected"],
      isEditorOpen: true,
      unit: null, // selectedUnit() returns null -> rect is null -> no anchor
    });
    positionPanels(app);

    expect(ui.anchorEditor).not.toHaveBeenCalled();
    expect(ui.clearEditorAnchor).toHaveBeenCalledTimes(1);
  });

  it("on desktop, does NOT anchor the editor when it is closed even with a selection", () => {
    const { app, ui } = makeApp({
      selected: { type: "unit" } as GameApp["selected"],
      isEditorOpen: false,
      unit: { x: 1, width: 2, floor: 3, kind: "office" },
    });
    positionPanels(app);

    expect(ui.anchorEditor).not.toHaveBeenCalled();
  });

  it("on desktop, anchors the inspector at the projected anchor when the inspector is open", () => {
    const { app, ui } = makeApp({
      inspectAnchor: { x: 20, left: 16, floor: 9 },
      isInspectorOpen: true,
    });
    positionPanels(app);

    expect(ui.anchorInspector).toHaveBeenCalledWith(
      { x: worldToScreenX(16), y: worldToScreenY(9), w: worldToScreenX(20) - worldToScreenX(16) },
      800,
      600,
    );
    expect(ui.clearInspectorAnchor).not.toHaveBeenCalled();
    expect(ui.anchorEditor).not.toHaveBeenCalled();
  });

  it("anchors the build-refusal card one floor BELOW its cell so the invalid preview strip stays visible", () => {
    const { app, ui } = makeApp({
      inspectAnchor: { x: 20, left: 16, floor: 9 },
      isInspectorOpen: true,
      buildRefusalShowing: true,
    });
    positionPanels(app);

    // worldToScreenY(floor) is a row's TOP edge, so floor - 1's top is the
    // anchored row's bottom edge: the card hangs under the strip as a caption.
    expect(ui.anchorInspector).toHaveBeenCalledWith(
      { x: worldToScreenX(16), y: worldToScreenY(8), w: worldToScreenX(20) - worldToScreenX(16) },
      800,
      600,
    );
  });

  it("on desktop, does NOT anchor the inspector when it is closed", () => {
    const { app, ui } = makeApp({
      inspectAnchor: { x: 20, left: 16, floor: 9 },
      isInspectorOpen: false,
    });
    positionPanels(app);

    expect(ui.anchorInspector).not.toHaveBeenCalled();
    expect(ui.clearInspectorAnchor).toHaveBeenCalledTimes(1);
  });
});

describe("selectedScreenRect", () => {
  it("returns null when nothing is selected", () => {
    const { app } = makeApp({ selected: null });
    expect(selectedScreenRect(app)).toBeNull();
  });

  it("returns null for a unit selection that resolves to no unit", () => {
    const { app } = makeApp({ selected: { type: "unit" } as GameApp["selected"], unit: null });
    expect(selectedScreenRect(app)).toBeNull();
  });

  it("computes the rect for a selected unit using its catalog height for the top edge", () => {
    const unit = { x: 15, width: 31, floor: 10, kind: "cinema" };
    const { app } = makeApp({ selected: { type: "unit" } as GameApp["selected"], unit });

    const topFloor = unit.floor + kindFacts("cinema").floors - 1; // 10 + 2 - 1 = 11
    expect(selectedScreenRect(app)).toEqual({
      x: worldToScreenX(15), // 30
      y: worldToScreenY(topFloor), // 33
      w: worldToScreenX(15 + 31) - worldToScreenX(15), // 92 - 30 = 62
    });
  });

  it("returns null for a transport selection that resolves to no transport", () => {
    const { app } = makeApp({ selected: { type: "transport" } as GameApp["selected"], transport: null });
    expect(selectedScreenRect(app)).toBeNull();
  });

  it("computes the rect for a selected transport using its top floor", () => {
    const transport = { x: 8, width: 4, top: 25 };
    const { app } = makeApp({ selected: { type: "transport" } as GameApp["selected"], transport });

    expect(selectedScreenRect(app)).toEqual({
      x: worldToScreenX(8), // 16
      y: worldToScreenY(25), // 75
      w: worldToScreenX(8 + 4) - worldToScreenX(8), // 24 - 16 = 8
    });
  });
});

describe("a shaft's card while the shaft grows (QA: Extend up walked the card onto Sell)", () => {
  const open = (transport: { x: number; width: number; top: number }, id = 7) =>
    makeApp({ selected: { type: "transport", id }, isEditorOpen: true, transport });
  const anchoredY = (ui: ReturnType<typeof makeApp>["ui"]) => ui.anchorEditor.mock.lastCall?.[0].y;

  it("stays beside the floor it opened at when Extend up raises the top", () => {
    const transport = { x: 8, width: 4, top: 25 };
    const { app, ui } = open(transport);
    positionPanels(app);
    transport.top = 26;
    positionPanels(app);
    transport.top = 27;
    positionPanels(app);
    expect(anchoredY(ui)).toBe(worldToScreenY(25));
  });

  it("follows the top down when it drops under that floor, such as an undo", () => {
    const transport = { x: 8, width: 4, top: 25 };
    const { app, ui } = open(transport);
    positionPanels(app);
    transport.top = 22;
    positionPanels(app);
    expect(anchoredY(ui)).toBe(worldToScreenY(22));
  });

  it("opens beside the new top once the card closed and opens again", () => {
    const transport = { x: 8, width: 4, top: 25 };
    const parts = { selected: { type: "transport", id: 7 } as GameApp["selected"], isEditorOpen: true, transport };
    const { app, ui } = makeApp(parts);
    positionPanels(app);
    transport.top = 28;
    ui.isEditorOpen.mockReturnValue(false);
    positionPanels(app);
    ui.isEditorOpen.mockReturnValue(true);
    positionPanels(app);
    expect(anchoredY(ui)).toBe(worldToScreenY(28));
  });

  it("opens beside the new top after the card moved to a room and back", () => {
    const transport = { x: 8, width: 4, top: 25 };
    const { app, ui } = makeApp({
      selected: { type: "transport", id: 7 },
      isEditorOpen: true,
      transport,
      unit: { x: 10, width: 9, floor: 4, kind: "office" },
    });
    positionPanels(app);
    app.selected = { type: "unit", id: 1 };
    positionPanels(app);
    transport.top = 28;
    app.selected = { type: "transport", id: 7 };
    positionPanels(app);
    expect(anchoredY(ui)).toBe(worldToScreenY(28));
  });

  it("anchors another shaft at its own top", () => {
    const first = { x: 8, width: 4, top: 25 };
    const { app, ui } = open(first);
    positionPanels(app);
    app.selected = { type: "transport", id: 9 };
    first.top = 30;
    positionPanels(app);
    expect(anchoredY(ui)).toBe(worldToScreenY(30));
  });
});

describe("positionPanels with a facility card the player moved", () => {
  afterEach(() => vi.restoreAllMocks());
  const office = {
    selected: { type: "unit", id: 1 } as GameApp["selected"],
    isEditorOpen: true,
    unit: { x: 10, width: 9, floor: 4, kind: "office" },
  };

  it("keeps a moved card where the player put it: no anchor, no release", () => {
    vi.spyOn(moves, "editorPlacedByPlayer").mockReturnValue(true);
    const forget = vi.spyOn(moves, "forgetEditorPlacement").mockImplementation(() => {});
    const { app, ui } = makeApp(office);
    positionPanels(app);
    expect(ui.anchorEditor).not.toHaveBeenCalled();
    expect(ui.clearEditorAnchor).not.toHaveBeenCalled();
    expect(forget).not.toHaveBeenCalled();
  });

  it("anchors a card the player has not moved beside its room", () => {
    vi.spyOn(moves, "editorPlacedByPlayer").mockReturnValue(false);
    const { app, ui } = makeApp(office);
    positionPanels(app);
    expect(ui.anchorEditor).toHaveBeenCalledTimes(1);
  });

  it("forgets the moved spot once the card closes or loses its room", () => {
    vi.spyOn(moves, "editorPlacedByPlayer").mockReturnValue(true);
    const forget = vi.spyOn(moves, "forgetEditorPlacement").mockImplementation(() => {});
    const closed = makeApp({ ...office, isEditorOpen: false });
    positionPanels(closed.app);
    const roomless = makeApp({ ...office, selected: null });
    positionPanels(roomless.app);
    expect(forget).toHaveBeenCalledTimes(2);
    expect(closed.ui.clearEditorAnchor).toHaveBeenCalledTimes(1);
    expect(roomless.ui.clearEditorAnchor).toHaveBeenCalledTimes(1);
  });

  it("on a phone, keeps a moved card where the player put it instead of docking it", () => {
    vi.spyOn(moves, "editorPlacedByPlayer").mockReturnValue(true);
    const forget = vi.spyOn(moves, "forgetEditorPlacement").mockImplementation(() => {});
    const { app, ui } = makeApp({ ...office, matches: true });
    positionPanels(app);
    expect(ui.anchorEditor).not.toHaveBeenCalled();
    expect(ui.clearEditorAnchor).not.toHaveBeenCalled();
    expect(forget).not.toHaveBeenCalled();
  });

  it("on a phone, docks a card the player has not moved", () => {
    vi.spyOn(moves, "editorPlacedByPlayer").mockReturnValue(false);
    const forget = vi.spyOn(moves, "forgetEditorPlacement").mockImplementation(() => {});
    const { app, ui } = makeApp({ ...office, matches: true });
    positionPanels(app);
    expect(ui.anchorEditor).not.toHaveBeenCalled();
    expect(ui.clearEditorAnchor).toHaveBeenCalledTimes(1);
    expect(forget).toHaveBeenCalledTimes(1);
  });
});

describe("positionPanels with the person card open (#2092)", () => {
  beforeEach(() => vi.spyOn(moves, "forgetEditorPlacement").mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());
  const rect = { x: 40, y: 90, w: 6 };

  it("on desktop, anchors the card beside the person's figure", () => {
    vi.spyOn(moves, "editorPlacedByPlayer").mockReturnValue(false);
    const spot = vi.spyOn(personFocus, "focusScreenRect").mockReturnValue(rect);
    const { app, ui } = makeApp({ personOpen: 7, isEditorOpen: true });
    positionPanels(app);
    expect(spot).toHaveBeenCalledWith(app.engine);
    expect(ui.anchorEditor).toHaveBeenCalledWith(rect, 800, 600);
    expect(ui.clearEditorAnchor).not.toHaveBeenCalled();
  });

  it("on a phone, keeps the card docked", () => {
    vi.spyOn(moves, "editorPlacedByPlayer").mockReturnValue(false);
    const spot = vi.spyOn(personFocus, "focusScreenRect").mockReturnValue(rect);
    const { app, ui } = makeApp({ personOpen: 7, isEditorOpen: true, matches: true });
    positionPanels(app);
    expect(spot).not.toHaveBeenCalled();
    expect(ui.anchorEditor).not.toHaveBeenCalled();
    expect(ui.clearEditorAnchor).toHaveBeenCalledTimes(1);
  });

  it("keeps a card the player moved where they put it", () => {
    vi.spyOn(moves, "editorPlacedByPlayer").mockReturnValue(true);
    const spot = vi.spyOn(personFocus, "focusScreenRect").mockReturnValue(rect);
    const { app, ui } = makeApp({ personOpen: 7, isEditorOpen: true });
    positionPanels(app);
    expect(spot).not.toHaveBeenCalled();
    expect(ui.anchorEditor).not.toHaveBeenCalled();
    expect(ui.clearEditorAnchor).not.toHaveBeenCalled();
  });

  it("keeps the card where it was once the person has left (no spot to follow)", () => {
    vi.spyOn(moves, "editorPlacedByPlayer").mockReturnValue(false);
    vi.spyOn(personFocus, "focusScreenRect").mockReturnValue(null);
    const { app, ui } = makeApp({ personOpen: 7, isEditorOpen: true });
    positionPanels(app);
    expect(ui.anchorEditor).not.toHaveBeenCalled();
    expect(ui.clearEditorAnchor).not.toHaveBeenCalled();
  });
});
