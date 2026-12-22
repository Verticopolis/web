import { describe, expect, it } from "vitest";
import { MAX_FRAMES, stackFrames } from "./analyticsStackFrames";

const ORIGIN = "https://verticopolis.com";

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

  it("returns no frames for an empty stack or one with no locations", () => {
    expect(stackFrames("", ORIGIN)).toEqual([]);
    expect(stackFrames("Error: x\n    at <anonymous>", ORIGIN)).toEqual([]);
  });
});
