import { afterEach, describe, expect, it, vi } from "vitest";
import { html } from "lit-html";
import { mountPage } from "../testing/litTestUtils";
import { DESK_TOAST_LAYER, placeDeskToasts, wireDeskToasts } from "./deskToasts";

const CHANGED = "test-desk-change";

/** The tower's view with its toast rail, and a sibling after the rail. */
function page(): { stage: HTMLElement; rail: HTMLElement } {
  mountPage(html`
    <div id="app">
      <div id="stage"><canvas id="view"></canvas><div id="toast-wrap"></div><div id="tool-strip"></div></div>
    </div>
  `);
  return { stage: document.getElementById("stage")!, rail: document.getElementById("toast-wrap")! };
}

/** Puts up a desk the way the desk controller does, and says so. */
function deskUp(stage: HTMLElement): HTMLElement {
  const desk = document.createElement("div");
  desk.id = "desk";
  document.getElementById("app")!.append(desk);
  const tower = document.createElement("section");
  desk.append(tower);
  tower.append(stage);
  return desk;
}

function rect(left: number, top: number, right: number, bottom: number): DOMRect {
  return { left, top, right, bottom, x: left, y: top, width: right - left, height: bottom - top } as DOMRect;
}

afterEach(() => vi.restoreAllMocks());

describe("the toast rail on the desk (#2734)", () => {
  it("lines up with the view's top-right corner, in the desk's coordinates", () => {
    const rail = document.createElement("div");
    const desk = document.createElement("div");
    const stage = document.createElement("div");
    vi.spyOn(desk, "getBoundingClientRect").mockReturnValue(rect(0, 0, 1280, 772));
    vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(rect(4, 47, 1276, 740));
    placeDeskToasts(rail, desk, stage);
    expect(rail.style.top).toBe("57px");
    expect(rail.style.right).toBe("14px");
  });

  it("moves onto the desk over its windows while the desk is up, and back to its place in the view after", () => {
    const { stage, rail } = page();
    let up = false;
    wireDeskToasts(document, CHANGED, () => up);
    expect(rail.parentElement).toBe(stage);

    const desk = deskUp(stage);
    up = true;
    document.dispatchEvent(new Event(CHANGED));
    expect(rail.parentElement).toBe(desk);
    expect(rail.style.zIndex).toBe(DESK_TOAST_LAYER);
    expect(rail.style.top).not.toBe("");

    // The desk goes the way the controller takes it down: the view first, then the desk.
    document.getElementById("app")!.prepend(stage);
    desk.remove();
    up = false;
    document.dispatchEvent(new Event(CHANGED));
    expect(rail.parentElement).toBe(stage);
    expect(rail.nextElementSibling?.id).toBe("tool-strip");
    expect(rail.getAttribute("style") ?? "").toBe("");
  });

  it("finds its place again each time a toast comes in", async () => {
    const { stage, rail } = page();
    const desk = deskUp(stage);
    wireDeskToasts(document, CHANGED, () => true);
    const stageRect = vi.spyOn(stage, "getBoundingClientRect").mockReturnValue(rect(0, 100, 500, 400));
    vi.spyOn(desk, "getBoundingClientRect").mockReturnValue(rect(0, 0, 800, 600));
    stageRect.mockReturnValue(rect(0, 200, 600, 400));
    rail.append(document.createElement("div"));
    await Promise.resolve();
    expect(rail.style.top).toBe("210px");
    expect(rail.style.right).toBe("210px");
  });

  it("stops following the desk once it goes, so a later toast leaves the rail unstyled", async () => {
    const { stage, rail } = page();
    let up = true;
    const desk = deskUp(stage);
    wireDeskToasts(document, CHANGED, () => up);
    expect(rail.parentElement).toBe(desk);

    document.getElementById("app")!.prepend(stage);
    desk.remove();
    up = false;
    document.dispatchEvent(new Event(CHANGED));
    rail.append(document.createElement("div"));
    await Promise.resolve();
    expect(rail.getAttribute("style") ?? "").toBe("");
  });

  it("lifts the rail once when the desk says it is up twice", () => {
    // A document of its own, so no other test's wiring answers the event.
    const doc = document.implementation.createHTMLDocument();
    doc.body.innerHTML = '<div id="desk"><section><div id="stage"><div id="toast-wrap"></div></div></section></div>';
    const desk = doc.getElementById("desk")!;
    const rail = doc.getElementById("toast-wrap")!;
    wireDeskToasts(doc, CHANGED, () => true);
    expect(rail.parentElement).toBe(desk);
    const place = vi.spyOn(desk, "getBoundingClientRect");
    doc.dispatchEvent(new Event(CHANGED));
    expect(rail.parentElement).toBe(desk);
    expect(place).not.toHaveBeenCalled();
  });

  it("does nothing on a page without the rail", () => {
    mountPage(html`<div id="app"></div>`);
    expect(() => wireDeskToasts(document, CHANGED, () => true)).not.toThrow();
  });
});
