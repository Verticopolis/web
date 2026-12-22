import { describe, it, expect, vi } from "vitest";
import { GameApp } from "../main";
import { standsIn } from "./towerFollow";

// Loading main.ts boots the game at module scope; this test only needs the
// class, so the boot is stubbed out.
vi.mock("../bootstrap", () => ({ bootGame: vi.fn() }));

/**
 * The hover card belongs to the Inspect tool (#2742): `GameApp.handleSelectTool`
 * takes it away when another tool is picked, keeping its ✕ latch. We call the
 * real method on a stand-in app that carries only the members it touches.
 */
function standIn() {
  return {
    tool: { type: "inspect" } as { type: string; kind?: string },
    keyboard: { resetAnchor: vi.fn() },
    paintAnchor: null,
    buildAnchor: null,
    transportStart: null,
    build: { clearPaint: vi.fn() },
    engine: { preview: null, transportPreview: null },
    buildRefusalShowing: false,
    inspector: { hide: vi.fn() },
  };
}

describe("picking a tool and the hover card", () => {
  it("another tool takes the hover card away", () => {
    for (const tool of [{ type: "bulldoze" }, { type: "build", kind: "office" }] as const) {
      const app = standIn();
      GameApp.prototype.handleSelectTool.call(app as unknown as GameApp, tool as never);
      expect(app.inspector.hide, tool.type).toHaveBeenCalledTimes(1);
    }
  });

  it("the Inspect tool keeps it", () => {
    const app = standIn();
    app.tool = { type: "bulldoze" };
    GameApp.prototype.handleSelectTool.call(app as unknown as GameApp, { type: "inspect" } as never);
    expect(app.inspector.hide).not.toHaveBeenCalled();
  });
});

describe("standsIn", () => {
  it("answers whether a room or shaft is still in the tower the reader holds", () => {
    const tower = {
      getUnit: (id: number) => (id === 1 ? { id } : undefined),
      getTransport: (id: number) => (id === 2 ? { id } : undefined),
    };
    const stands = standsIn({ reader: { tower } } as never);
    expect(stands({ type: "unit", id: 1 })).toBe(true);
    expect(stands({ type: "unit", id: 2 })).toBe(false);
    expect(stands({ type: "transport", id: 2 })).toBe(true);
    expect(stands({ type: "transport", id: 9 }), "a sold shaft").toBe(false);
  });
});
