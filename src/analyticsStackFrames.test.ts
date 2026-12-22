import { afterEach, describe, expect, it } from "vitest";
import { MAX_FRAMES, stackFrames } from "./analyticsStackFrames";

const ORIGIN = "https://verticopolis.com";

const stamps = globalThis as { _posthogChunkIds?: Record<string, string> };
afterEach(() => {
  delete stamps._posthogChunkIds;
});

describe("stackFrames", () => {
  it("reads Chrome's frames, throw site last, and marks the game's own files", () => {
    const stack = [
      "TypeError: cannot read x",
      "    at boom (https://verticopolis.com/assets/main-abc.js:5:9)",
      "    at https://verticopolis.com/assets/main-abc.js:7:1",
      "    at ext (chrome-extension://id/x.js:1:1)",
      "    at load (https://cdn.example.com/lib.js:2:3)",
    ].join("\n");
    expect(stackFrames(stack, ORIGIN)).toEqual([
      {
        platform: "web:javascript",
        filename: "https://cdn.example.com/lib.js",
        function: "load",
        lineno: 2,
        colno: 3,
        in_app: false,
      },
      {
        platform: "web:javascript",
        filename: "https://verticopolis.com/assets/main-abc.js",
        function: "?",
        lineno: 7,
        colno: 1,
        in_app: true,
      },
      {
        platform: "web:javascript",
        filename: "https://verticopolis.com/assets/main-abc.js",
        function: "boom",
        lineno: 5,
        colno: 9,
        in_app: true,
      },
    ]);
  });

  it("reads Firefox and Safari frames", () => {
    const stack =
      "boom@https://verticopolis.com/assets/main-abc.js:5:9\n@https://verticopolis.com/assets/main-abc.js:7:1";
    const frames = stackFrames(stack, ORIGIN);
    expect(frames.map((f) => [f.function, f.lineno, f.colno])).toEqual([
      ["?", 7, 1],
      ["boom", 5, 9],
    ]);
  });

  it("keeps at most MAX_FRAMES frames, the ones nearest the throw", () => {
    const lines = Array.from(
      { length: MAX_FRAMES + 5 },
      (_, i) => `    at f${i} (https://verticopolis.com/a.js:${i + 1}:1)`,
    );
    const frames = stackFrames(lines.join("\n"), ORIGIN);
    expect(frames).toHaveLength(MAX_FRAMES);
    expect(frames[frames.length - 1].function).toBe("f0");
  });

  it("leaves out file: frames, whose path can name the player's account", () => {
    const stack = "    at a (file:///home/someone/game/main.js:1:2)\n    at b (app://verticopolis/assets/main.js:3:4)";
    expect(stackFrames(stack, "app://verticopolis").map((f) => f.function)).toEqual(["b"]);
  });

  it("names the uploaded map's id for a chunk posthog-cli stamped", () => {
    stamps._posthogChunkIds = {
      "Error\n    at app://blueprints/assets/main-abc.js:1:10": "chunk-main",
      "Error\n    at app://blueprints/assets/vendor-def.js:1:10": "chunk-vendor",
    };
    const stack = [
      "Error: x",
      "    at boom (app://blueprints/assets/main-abc.js:5:9)",
      "    at lib (app://blueprints/assets/other.js:2:2)",
    ].join("\n");
    const frames = stackFrames(stack, "app://blueprints");
    expect(frames.map((f) => [f.function, f.chunk_id])).toEqual([
      ["lib", undefined],
      ["boom", "chunk-main"],
    ]);
    stamps._posthogChunkIds["Error\n    at app://blueprints/assets/other.js:1:1"] = "chunk-other";
    expect(stackFrames(stack, "app://blueprints")[0].chunk_id).toBe("chunk-other");
  });

  it("sends no chunk id when nothing is stamped", () => {
    const frames = stackFrames("    at boom (https://verticopolis.com/a.js:1:1)", ORIGIN);
    expect(frames[0]).not.toHaveProperty("chunk_id");
  });

  it("returns no frames for an empty stack or one with no locations", () => {
    expect(stackFrames("", ORIGIN)).toEqual([]);
    expect(stackFrames("Error: x\n    at <anonymous>", ORIGIN)).toEqual([]);
  });
});
