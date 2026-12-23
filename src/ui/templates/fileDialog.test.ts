import { describe, expect, it, vi } from "vitest";
import { html, render } from "lit-html";
import {
  fileDialogTemplate,
  fileSizeText,
  usageText,
  type FileDialogHandlers,
  type FileDialogView,
} from "./fileDialog";
import { drawElement } from "../testing/litTestUtils";

const handlers = new Proxy({}, { get: () => vi.fn() }) as FileDialogHandlers;
const view = (over: Partial<FileDialogView> = {}): FileDialogView => ({
  mode: "open",
  rows: [
    { id: "auto", name: "Auto-save (Sky)", type: "auto", modified: 0 },
    { id: "a", name: "Spire", type: "tower", size: 2048, modified: 0 },
    { id: "b", name: "OLD", type: "tdt", size: 300, modified: 0 },
  ],
  selected: null,
  name: "",
  filter: "all",
  sort: { key: "modified", down: true },
  usage: { count: 2, bytes: 2348 },
  loading: false,
  line: null,
  ask: null,
  renaming: null,
  menu: null,
  busy: false,
  dropping: false,
  canPaste: false,
  kept: false,
  place: "local",
  linked: null,
  canLink: false,
  folders: true,
  canPickFolder: false,
  canVersions: false,
  where: "computer",
  lookOpen: false,
  ...over,
});
const draw = (v: FileDialogView) => {
  const el = drawElement<HTMLDivElement>(html`<div></div>`);
  render(fileDialogTemplate(v, handlers), el);
  return el;
};

describe("the Open and Save As windows' text", () => {
  it("stacks Cancel above the go-ahead, in the page's order", () => {
    const row = (mode: FileDialogView["mode"]) =>
      [...draw(view({ mode })).querySelectorAll(".fd-fields .btn")].map((b) => b.textContent);
    expect(row("open")).toEqual(["Cancel", "Open"]);
    expect(row("saveAs")).toEqual(["Cancel", "Save"]);
  });

  it("asks with the way out first and the go-ahead last", () => {
    const asked = (ask: NonNullable<FileDialogView["ask"]>) =>
      [...draw(view({ ask })).querySelectorAll(".fd-ask .btn")].map((b) => b.textContent);
    expect(asked({ kind: "delete", name: "Sky" })).toEqual(["Cancel", "Delete"]);
    expect(asked({ kind: "replace", name: "Sky" })).toEqual(["Cancel", "Replace"]);
    expect(asked({ kind: "replace", name: "Sky", alt: "Sky (2)" })).toEqual(["Cancel", "Keep Both", "Replace"]);
  });

  it("gives sizes in KB under a megabyte and MB above", () => {
    expect([fileSizeText(300), fileSizeText(2048), fileSizeText(50 * 1024), fileSizeText(3 * 1024 * 1024)]).toEqual([
      "0.3 KB",
      "2.0 KB",
      "50 KB",
      "3.0 MB",
    ]);
  });

  it("sums up the folder", () => {
    expect([
      usageText({ count: 0, bytes: 0 }),
      usageText({ count: 1, bytes: 2048 }),
      usageText({ count: 12, bytes: 2 * 1024 * 1024 }),
    ]).toEqual(["No towers yet", "1 tower, 2.0 KB", "12 towers, 2.0 MB"]);
  });

  it("names each row and its type for a screen reader, and draws one icon per row", () => {
    const el = draw(view());
    const options = [...el.querySelectorAll('[role="option"]')];
    expect(options.map((o) => o.getAttribute("aria-label"))).toEqual([
      "Auto-save (Sky)",
      "Spire, Tower",
      "OLD, SimTower 1994",
    ]);
    expect(options.every((o) => o.querySelectorAll("svg").length === 1)).toBe(true);
    expect(el.querySelector(".fd-where")!.textContent).toContain("Look in:");
    expect(el.querySelector(".fd-usage")!.textContent).toBe("2 towers, 2.3 KB");
  });

  it("grays the file buttons until a file is picked, and the Auto-save is not a file", () => {
    const disabled = (v: FileDialogView) =>
      [...draw(v).querySelectorAll<HTMLButtonElement>(".fd-tools .btn")]
        .filter((b) => b.disabled)
        .map((b) => b.textContent);
    expect(disabled(view())).toEqual(["Rename", "Duplicate", "Delete"]);
    expect(disabled(view({ selected: "auto" }))).toEqual(["Rename", "Duplicate", "Delete"]);
    expect(disabled(view({ selected: "a" }))).toEqual([]);
  });

  it("offers Previous versions… on a My Towers tower's right-click menu only", () => {
    const items = (id: string, over: Partial<FileDialogView> = {}) =>
      [
        ...draw(view({ canVersions: true, menu: { id, x: 0, y: 0 }, ...over })).querySelectorAll(
          ".fd-menu [role=menuitem]",
        ),
      ].map((b) => b.textContent!.trim());
    expect(items("a")).toContain("Previous versions…");
    expect(items("b"), "a 1994 file has none").not.toContain("Previous versions…");
    expect(items("a", { canVersions: false })).not.toContain("Previous versions…");
    expect(items("a", { place: "linked" }), "the linked folder's files have none").not.toContain("Previous versions…");
  });

  it("marks the sorted column and offers Save in Save As", () => {
    const el = draw(view({ mode: "saveAs", sort: { key: "name", down: false } }));
    expect(el.querySelector(".fd-col-name")!.textContent).toBe("Name ▲");
    expect(el.querySelector(".fd-col-modified")!.textContent).toBe("Modified");
    expect(el.querySelector(".fd-primary")!.textContent).toBe("Save");
    expect(el.querySelector(".fd-where")!.textContent).toContain("Save in:");
  });
});

describe("the Look in menu in a build without folders", () => {
  it("says nothing of linking a folder", () => {
    const el = draw(view({ lookOpen: true, folders: false }));
    const menu = el.querySelector(".fd-look-pop")!;
    expect(menu.textContent).toContain("My Towers");
    expect(menu.textContent).not.toMatch(/folder/i);
    expect(menu.querySelector(".fd-look-sep")).toBeNull();
  });

  it("keeps the quiet line where the build offers folders but the browser can't link one", () => {
    const el = draw(view({ lookOpen: true, folders: true }));
    expect(el.querySelector(".fd-look-pop")!.textContent).toContain("This browser can't link a folder");
  });
});
