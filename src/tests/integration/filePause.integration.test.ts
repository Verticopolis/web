import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mountAppDom, makeUI } from "../uiFixture";
import { openImport } from "../../ui/uiImport";
import { PAUSED_FOR_FILES } from "../../ui/filePause";

/**
 * Picking a file pauses the tower (src/ui/filePause.ts), on the real UI with
 * the game's speed callbacks as spies: the system's file picker behind Open
 * from your computer, and the Save dialog the desktop build shows for a tower
 * file. The browser's pickers are stood in by spies.
 */

// The desktop build, whose shell asks where to save a download.
vi.mock("../../deployTarget", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  DESKTOP_BUILD: true,
}));

const pickerWindow = window as { showOpenFilePicker?: unknown };
const pauseButton = (): HTMLElement => document.querySelector<HTMLElement>('#speed button[data-speed="0"]')!;

/** The page loses focus to a system dialog, then gets it back. */
function systemDialog() {
  const focus = vi.spyOn(document, "hasFocus").mockReturnValue(true);
  return {
    opens: () => {
      focus.mockReturnValue(false);
      window.dispatchEvent(new Event("blur"));
    },
    closes: () => {
      focus.mockReturnValue(true);
      window.dispatchEvent(new Event("focus"));
    },
  };
}

beforeEach(() => {
  mountAppDom();
});

afterEach(() => {
  delete pickerWindow.showOpenFilePicker;
  vi.restoreAllMocks();
});

describe("the tower pauses while a file is picked", () => {
  it("the <input> picker pauses the tower and gives the speed back when a file is chosen", () => {
    const { ui, cb } = makeUI();
    cb.onSpeed(3);
    vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    openImport(ui);
    expect(cb.getSpeed()).toBe(0);
    expect(pauseButton().getAttribute("aria-label")).toBe(PAUSED_FOR_FILES);
    const input = document.getElementById("import-file") as HTMLInputElement;
    input.dispatchEvent(new Event("change"));
    expect(cb.getSpeed()).toBe(3);
    expect(pauseButton().getAttribute("aria-label")).toBe("Pause");
  });

  it("the <input> picker gives the speed back when it is cancelled", () => {
    const { ui, cb } = makeUI();
    cb.onSpeed(2);
    vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    openImport(ui);
    expect(cb.getSpeed()).toBe(0);
    (document.getElementById("import-file") as HTMLInputElement).dispatchEvent(new Event("cancel"));
    expect(cb.getSpeed()).toBe(2);
  });

  it("the native picker holds the pause until it answers, closed without a file too", async () => {
    const { ui, cb } = makeUI();
    cb.onSpeed(2);
    let answer!: (reason: unknown) => void;
    pickerWindow.showOpenFilePicker = vi.fn(() => new Promise((_, reject) => (answer = reject)));
    openImport(ui);
    expect(cb.getSpeed()).toBe(0);
    answer(new DOMException("closed", "AbortError"));
    await vi.waitFor(() => expect(cb.getSpeed()).toBe(2));
  });

  it("a tower file's Save dialog in the desktop build holds the pause until the game has focus again", () => {
    const { ui, cb } = makeUI();
    cb.onSpeed(3);
    const dialog = systemDialog();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    expect(ui.downloadFile("Spire.vctower", Uint8Array.of(1, 2, 3))).toBe(true);
    expect(cb.getSpeed()).toBe(0);
    dialog.opens();
    expect(cb.getSpeed()).toBe(0);
    dialog.closes();
    expect(cb.getSpeed()).toBe(3);
  });
});
