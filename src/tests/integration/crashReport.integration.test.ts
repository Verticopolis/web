import { describe, expect, it, vi } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { SaveGame } from "../../storage/SaveGame";
import { readImport } from "../fixtures/saveText";
import { buildCrashDetails, buildCrashReportZip, bugReportUrl } from "../../game/crashReport";
import type { CrashDescription } from "../../game/crashReport";
import { crashTower } from "../../game/crashReport.fixture";

const CRASH: CrashDescription = {
  kind: "webgl-context-lost",
  repeat: false,
  saveFlushed: true,
  behindSplash: false,
  recoveryFailed: false,
};

describe("crash report packaging", () => {
  it("buildCrashDetails captures the build, the tower summary, and the frame-error trail", () => {
    const tower = crashTower({ towerName: "Crash Test Tower", money: 424_242, units: 5 });
    const details = buildCrashDetails(tower, CRASH, {
      version: "9.9.9",
      speed: 3,
      frameErrors: [{ at: "2026-07-12T00:00:00.000Z", message: "boom" }],
    });
    expect(details.report).toBe("verticopolis-crash");
    expect(details.version).toBe("9.9.9");
    expect(details.crash).toEqual(CRASH);
    expect(details.tower?.name).toBe("Crash Test Tower");
    expect(details.tower?.money).toBe(424_242);
    expect(details.tower?.units).toBe(5);
    expect(details.tower?.speed).toBe(3);
    expect(details.recentFrameErrors).toEqual([{ at: "2026-07-12T00:00:00.000Z", message: "boom" }]);
    // createdAt must be a real ISO timestamp; it becomes the zip's filename stamp.
    expect(new Date(details.createdAt).toISOString()).toBe(details.createdAt);
  });

  it("keeps only the browser tokens of a page opened inside another app", () => {
    vi.stubGlobal("navigator", {
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Some Shell App/2.3.4 Chrome/134.0.6998.205 Electron/35.1.2 Safari/537.36",
    });
    try {
      const details = buildCrashDetails(crashTower({}), CRASH, { version: "1.2.3", speed: 1, frameErrors: [] });
      expect(details.userAgent).toBe(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.6998.205 Safari/537.36",
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("the zip holds crash-report.json and a .vctower save the import path reads back", async () => {
    const tower = crashTower({ money: 314_159 });
    const details = buildCrashDetails(tower, CRASH, { version: "1.2.3", speed: 2, frameErrors: [] });
    const { filename, bytes } = await buildCrashReportZip(tower, details);
    expect(filename).toMatch(/^verticopolis-crash-report-[\d-]+\.zip$/);
    const files = unzipSync(bytes);
    expect(Object.keys(files).sort()).toEqual(["crash-report.json", "tower.vctower"]);
    const report = JSON.parse(strFromU8(files["crash-report.json"]));
    expect(report.version).toBe("1.2.3");
    expect(report.tower.money).toBe(314_159);
    // The save inside the zip is a first-class .vctower: the normal import
    // path must accept it and read back the tower's save.
    const imported = await readImport(strFromU8(files["tower.vctower"]));
    expect(imported.money).toBe(314_159);
    expect(tower.port.serialize).toHaveBeenCalledTimes(1); // one read of the engine
  });

  it("falls back to raw tower.json when the .vctower container can't be built", async () => {
    const tower = crashTower({ money: 271_828 });
    // Simulate a browser without CompressionStream: SaveGame.export throws.
    const original = SaveGame.export;
    SaveGame.export = () => Promise.reject(new Error("no CompressionStream"));
    try {
      const details = buildCrashDetails(tower, CRASH, { version: "1.2.3", speed: 0, frameErrors: [] });
      const { bytes } = await buildCrashReportZip(tower, details);
      const files = unzipSync(bytes);
      expect(Object.keys(files).sort()).toEqual(["crash-report.json", "tower.json"]);
      const save = JSON.parse(strFromU8(files["tower.json"]));
      expect(save.money).toBe(271_828);
    } finally {
      SaveGame.export = original;
    }
  });

  it("still builds the report when the engine cannot be read, with the reason in place of the tower", async () => {
    const trapped = (): never => {
      throw new Error("unreachable executed");
    };
    const view = {
      get header(): never {
        return trapped();
      },
      get tower(): never {
        return trapped();
      },
    };
    const tower = { view, port: { serialize: trapped } };
    const details = buildCrashDetails(tower, CRASH, { version: "1.2.3", speed: 1, frameErrors: [] });
    expect(details.tower).toBeNull();
    expect(details.towerError).toBe("unreachable executed");
    const files = unzipSync((await buildCrashReportZip(tower, details)).bytes);
    expect(Object.keys(files).sort()).toEqual(["crash-report.json", "tower-unavailable.txt"]);
    expect(strFromU8(files["tower-unavailable.txt"])).toContain("unreachable executed");
  });

  it("bugReportUrl targets the bug-report form with the version and attach instructions prefilled", () => {
    const url = new URL(bugReportUrl({ version: "1.20.0", crash: { ...CRASH, repeat: true } }));
    expect(url.origin + url.pathname).toBe("https://github.com/gumlark/verticopolis-web/issues/new");
    expect(url.searchParams.get("template")).toBe("bug_report.yml");
    expect(url.searchParams.get("version")).toBe("1.20.0");
    const what = url.searchParams.get("what-happened")!;
    expect(what).toContain("graphics context was lost");
    expect(what).toContain("The graphics reset twice within 90 seconds.");
    expect(what).toContain("attaching it to this issue");
  });
});
