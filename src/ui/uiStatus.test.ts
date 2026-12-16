import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PortCodes } from "@verticopolis/engine/port/portCodes";
import type { SimView } from "@verticopolis/engine/port/view";
import { catalogFor } from "../tests/catalogFixture";
import { mockPort, record } from "../tests/portKit/mockPort";
import { clearToasts, resetLog, setHistoryButtons, toast, update, type HudSource } from "./uiStatus";
import type { Catalog } from "@verticopolis/engine/catalog/catalogTypes";
import type { GameMode } from "@verticopolis/engine/model/types";
import type { UI } from "./UI";
import { useGermanDefaultLocale } from "../tests/localeStub";
import { SAVE_WARNING_ID, showSaveWarning } from "./saveWarning";
import { buildPalette } from "./toolsWindow";

import { html } from "lit-html";
import { mountPage, drawElement } from "./testing/litTestUtils";
// The lock scan asks the Tools window to refit when it shows or hides a tool.
// The fit itself reads layout, which jsdom does not have; the components
// package tests it. Here a spy stands in for the window's refit.
const refit = vi.hoisted(() => vi.fn());
vi.mock("@verticopolis/components/windows/palette/paletteFit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@verticopolis/components/windows/palette/paletteFit")>()),
  PaletteFit: class {
    refit = refit;
  },
}));

/**
 * Toast-rail timer lifecycle. `toast()` only touches `ui.el.toast`, so a bare
 * element behind a cast is enough. Fake timers let us assert that a toast pruned
 * below the TOAST_MAX cap cancels its pending hold/fade timer (issue #368)
 * instead of leaving it to fire on a node already detached from the rail.
 */

const TOAST_MAX = 5; // mirrors the cap in uiStatus.ts

function makeUI(): { ui: UI; rail: HTMLElement } {
  const rail = drawElement<HTMLDivElement>(html`<div></div>`);
  const ui = { el: { toast: rail } } as unknown as UI;
  return { ui, rail };
}

describe("toast rail", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it("caps the rail at TOAST_MAX, pruning the oldest", () => {
    const { ui, rail } = makeUI();
    for (let i = 0; i < TOAST_MAX + 3; i++) toast(ui, `t${i}`);
    expect(rail.children.length).toBe(TOAST_MAX);
    // The oldest three were pruned, so the survivors are the newest.
    expect(rail.firstElementChild?.textContent).toBe("t3");
    expect(rail.lastElementChild?.textContent).toBe(`t${TOAST_MAX + 2}`);
  });

  it("cancels a pruned toast's pending timer (no leak past the DOM)", () => {
    const { ui, rail } = makeUI();
    for (let i = 0; i < TOAST_MAX + 4; i++) toast(ui, `t${i}`);
    // One pending hold timer per SURVIVING toast; the pruned ones were cleared,
    // so the count is TOAST_MAX, not TOAST_MAX + 4.
    expect(vi.getTimerCount()).toBe(TOAST_MAX);
    // ...and the survivors are the newest, so the cleared timers really were
    // the pruned (oldest) ones, not some other TOAST_MAX of them.
    expect(rail.firstElementChild?.textContent).toBe("t4");
    expect(rail.lastElementChild?.textContent).toBe(`t${TOAST_MAX + 3}`);
  });

  it("cancels a pruned toast's removal timer even when it is pruned mid-fade", () => {
    const { ui, rail } = makeUI();
    for (let i = 0; i < TOAST_MAX; i++) toast(ui, `t${i}`);
    vi.advanceTimersByTime(3600); // every toast enters its fade; removal timers now pending
    expect(vi.getTimerCount()).toBe(TOAST_MAX); // TOAST_MAX removal timers, none fired yet
    const fading = rail.firstElementChild; // t0, mid-fade
    toast(ui, "overflow"); // pushes past the cap, pruning t0 while it is still fading
    // t0's 300ms removal timer was cleared on prune. If it had leaked, the count
    // would be TOAST_MAX + 1 (its stale removal timer plus the new toast's hold).
    expect(vi.getTimerCount()).toBe(TOAST_MAX);
    expect(rail.contains(fading!)).toBe(false);
    expect(rail.firstElementChild?.textContent).toBe("t1");
  });

  it("never counts or prunes the sticky save-failure notice", () => {
    const { ui, rail } = makeUI();
    showSaveWarning(rail, "storage blocked", () => {});
    for (let i = 0; i < TOAST_MAX + 2; i++) toast(ui, `t${i}`);
    expect(rail.firstElementChild?.id).toBe(SAVE_WARNING_ID);
    expect(rail.children.length).toBe(TOAST_MAX + 1);
    vi.advanceTimersByTime(3600 + 300);
    expect(rail.children.length).toBe(1); // the notice outlasts every toast
  });

  it("a surviving toast holds, fades, then removes itself", () => {
    const { ui, rail } = makeUI();
    toast(ui, "solo");
    const node = rail.firstElementChild as HTMLElement;
    expect(node.style.opacity).toBe("");
    vi.advanceTimersByTime(3600); // hold elapses, fade begins
    expect(node.style.opacity).toBe("0");
    expect(rail.children.length).toBe(1); // still present, mid-fade
    vi.advanceTimersByTime(300); // fade elapses, node removes itself
    expect(rail.children.length).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clearToasts empties the rail and its timers but keeps the sticky notice", () => {
    const { ui, rail } = makeUI();
    showSaveWarning(rail, "storage blocked", () => {});
    toast(ui, "a");
    toast(ui, "b");
    vi.advanceTimersByTime(3600); // "a" and "b" are mid-fade, removal timers pending
    toast(ui, "c");
    clearToasts(ui);
    expect(Array.from(rail.children, (n) => n.id)).toEqual([SAVE_WARNING_ID]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("runs only the survivors' timers to completion (pruned timers are gone)", () => {
    const { ui, rail } = makeUI();
    for (let i = 0; i < TOAST_MAX + 2; i++) toast(ui, `t${i}`);
    // TOAST_MAX survivors, each with one hold timer; the two pruned toasts left
    // no timer behind. Run the clock out: every survivor holds, fades, removes,
    // and nothing is left pending.
    expect(vi.getTimerCount()).toBe(TOAST_MAX);
    vi.advanceTimersByTime(3600 + 300);
    expect(rail.children.length).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  // The rail is polite (role="status" on #toast-wrap); only a genuine error
  // interrupts, via its own role="alert" (#541 / AUD-020).
  it("marks a 'bad' toast role=alert so errors still interrupt the polite rail", () => {
    const { ui, rail } = makeUI();
    toast(ui, "quota full", "bad");
    expect((rail.lastElementChild as HTMLElement).getAttribute("role")).toBe("alert");
  });

  it("keeps engine text as text in a toast, swapping only a known leading emoji for its icon (#721)", () => {
    const { ui, rail } = makeUI();
    toast(ui, "🔥 <b>Fire</b> on 3", "bad");
    const t = rail.lastElementChild as HTMLElement;
    expect(t.className).toBe("toast bad");
    expect(t.getAttribute("role")).toBe("alert");
    expect(t.querySelector("svg")?.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(t.querySelector("b")).toBeNull();
    expect(t.textContent).toContain("<b>Fire</b> on 3");
  });

  it("leaves routine good/info toasts polite (no assertive role)", () => {
    const { ui, rail } = makeUI();
    toast(ui, "saved", "good");
    toast(ui, "heads up", "info");
    for (const node of Array.from(rail.children)) {
      expect(node.getAttribute("role")).toBeNull();
    }
  });
});

/** The header the HUD reads: a 1-star Classic tower at 07:00 on day one. */
const HEADER = {
  money: 2_000_000,
  revision: 0,
  star: 1,
  mode: "classic",
  logSeq: 0,
  minutes: 420,
  day: 0,
  dayOfWeek: 0,
  isWeekend: false,
  quarter: 0,
  year: 0,
  weekDays: 7,
  weekendDays: 2,
};

/** A HUD source over a mock port: the strip, the log and the steps it answers,
 *  and a reader whose header a test states. */
function source(
  header: Partial<typeof HEADER> = {},
  strip: Record<string, number> = { population: 6 },
  depths: number[] = [0, 0],
) {
  const port = mockPort({
    statsStrip: () => record("statsStrip", strip),
    logAfter: () => new Float64Array(0),
    undoDepths: () => Float64Array.from(depths),
  });
  const reader = {
    header: { ...HEADER, ...header },
    tower: { towerName: "Tower One" },
    structure: [] as unknown[],
  } as unknown as Pick<SimView, "header" | "tower" | "structure">;
  const src: HudSource = { reader, port, codes: new PortCodes(port) };
  return { src, port };
}

/** A UI whose elements are made on demand. The palette, catalog and log keys
 *  already match `header`, so only the status bar, the mode badge, the stats
 *  grid and the Undo and Redo buttons draw. */
function hud(header: Partial<typeof HEADER> = {}) {
  const made: Record<string, HTMLElement> = {};
  const el = new Proxy(made, {
    get: (target, key: string) => (target[key] ??= drawElement<HTMLDivElement>(html`<div></div>`)),
  });
  const h = { ...HEADER, ...header };
  const catalog = catalogFor("classic");
  const ui = {
    el,
    cb: { getCatalog: () => catalog },
    paletteCatalog: catalog,
    lastLogSeq: h.logSeq,
    tool: { type: "inspect" },
    setTowerName: () => {},
    lobbyPicker: () => undefined,
  } as unknown as UI;
  return { ui, el };
}

describe("resetLog", () => {
  it("opens the Bulletin with the arrival line on top of an empty engine log, and shows it in the status bar", () => {
    mountPage(html`<footer id="statusbar"></footer>`);
    const { ui, el } = hud();
    resetLog(ui, source().src, "Loaded Skyspire.");
    expect(el.log.textContent).toBe("Loaded Skyspire.");
    expect(el.log.firstElementChild!.className).toBe("log-line info");
    expect(ui.lastLogSeq).toBe(0); // the engine's cursor, untouched by the game's line
    expect(document.getElementById("sb-news")!.textContent).toBe("Loaded Skyspire.");
    resetLog(ui, source().src);
    expect(el.log.childElementCount).toBe(0); // an undo step adds no line
    document.body.replaceChildren();
  });

  it("keeps engine text as text in a bulletin line, swapping only a known leading emoji for its icon (#721)", () => {
    const { ui, el } = hud();
    const { src } = source();
    const port = { ...src.port, logAfter: () => Float64Array.from([3, 0, 60]), logText: () => "🔥 <b>Fire</b> on 3" };
    resetLog(ui, { ...src, port } as HudSource);
    const line = el.log.firstElementChild as HTMLElement;
    expect(line.className).toBe("log-line info");
    expect(line.querySelector("svg")?.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(line.querySelector("b")).toBeNull();
    expect(line.textContent).toContain("<b>Fire</b> on 3");
  });

  it("leaves a log the engine already wrote (a new tower's welcome) as its own words", () => {
    const { ui, el } = hud();
    const { src } = source();
    const port = {
      ...src.port,
      logAfter: () => Float64Array.from([7, 0, 420]),
      logText: () => "Welcome! Lay a lobby.",
    };
    resetLog(ui, { ...src, port } as HudSource, "Skyspire is open for business.");
    expect(el.log.textContent).toBe("Welcome! Lay a lobby.");
    expect(ui.lastLogSeq).toBe(7);
  });

  /** A tower whose log holds only the founding prompt, with or without a lobby. */
  function promptOnly(open: boolean) {
    const { src } = source();
    const port = { ...src.port, logAfter: () => Float64Array.from([1, 0, 0]), logText: () => "Welcome! Lay a lobby." };
    const reader = { ...src.reader, structure: open ? [{}] : [] } as unknown as HudSource["reader"];
    return { ...src, port, reader } as HudSource;
  }

  it("puts the arrival line over a lone founding prompt once the tower has its lobby", () => {
    mountPage(html`<footer id="statusbar"></footer>`);
    const { ui, el } = hud();
    resetLog(ui, promptOnly(true), "Welcome back to Tower One.");
    expect(el.log.firstElementChild!.textContent).toBe("Welcome back to Tower One.");
    expect(document.getElementById("sb-news")!.textContent).toBe("Welcome back to Tower One.");
    expect(el.log.childElementCount).toBe(2);
    document.body.replaceChildren();
  });

  it("adds nothing over a longer log in an open tower, and takes the revision it read", () => {
    const { ui, el } = hud();
    const { src } = source({ revision: 9 });
    const port = {
      ...src.port,
      logAfter: () => Float64Array.from([1, 0, 0, 2, 1, 60]),
      logText: (seq: number) => (seq === 1 ? "Welcome! Lay a lobby." : "Office leased."),
    };
    const reader = { ...src.reader, structure: [{}] } as unknown as HudSource["reader"];
    resetLog(ui, { ...src, port, reader } as HudSource, "Loaded Tower One.");
    expect(el.log.childElementCount).toBe(2);
    expect(el.log.firstElementChild!.textContent).toBe("Office leased.");
    expect(ui.lastRevision).toBe(9);
    expect(ui.towerOpen).toBe(true);
  });

  it("says the tower is open over the founding prompt on an undo or redo with no arrival line", () => {
    const { ui, el } = hud();
    resetLog(ui, promptOnly(true));
    expect(el.log.firstElementChild!.textContent).toBe("Tower One is open for business.");
    resetLog(ui, promptOnly(false));
    expect(el.log.textContent).toBe("Welcome! Lay a lobby.");
  });
});

describe("update", () => {
  /** The Information bar's cell `id`, drawn by the status pass. */
  const cell = (id: string) => document.getElementById(id)!;

  beforeEach(() => {
    mountPage(html`<header id="topbar"></header>`);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it("reads the stats strip once and labels the population from it", () => {
    const header = { money: 123_456_789 };
    const { ui } = hud(header);
    // A population big enough to need a separator, so the grouping shows.
    const { src, port } = source(header, { population: 12_345 });
    // A German default would group with dots; the English UI groups the US way.
    useGermanDefaultLocale();
    update(ui, src);
    expect(port.statsStrip).toHaveBeenCalledOnce();
    expect(cell("stat-pop").textContent).toBe("12,345");
    // Funds are in the hundreds of millions here, so they carry separators.
    expect(cell("stat-money").textContent!.trim()).toBe("$123,456,789");
  });

  it("shows funds that round to zero as $0 in the funds color, and a bad value as NaN", () => {
    // A fresh HUD and bar per value, so the reader takes the new funds.
    const shown = (money: number) => {
      mountPage(html`<header id="topbar"></header>`);
      const { ui } = hud({ money });
      update(ui, source({ money }).src);
      const funds = cell("stat-money");
      return { text: funds.textContent!.trim(), color: funds.style.color };
    };
    expect(shown(-0.3)).toEqual({ text: "$0", color: "var(--money)" });
    expect(shown(-0.6)).toEqual({ text: "$-1", color: "var(--bad)" });
    expect(shown(NaN).text).toBe("$NaN");
  });

  it("says the tower is open once, when its first lobby goes down, and again only after an undo empties it", () => {
    mountPage(html`<footer id="statusbar"></footer>`);
    const { ui, el } = hud();
    const { src } = source();
    let reads = 0;
    const at = (revision: number, open: boolean) =>
      ({
        ...src,
        reader: {
          ...src.reader,
          header: { ...src.reader.header, revision },
          get structure() {
            reads++;
            return open ? [{}] : [];
          },
        },
      }) as unknown as HudSource;
    const opened = () => [...el.log.children].filter((l) => l.textContent === "Tower One is open for business.").length;
    update(ui, at(1, false));
    expect(opened()).toBe(0);
    update(ui, at(2, true));
    expect(opened()).toBe(1);
    expect(el.log.firstElementChild!.className).toBe("log-line good");
    expect(document.getElementById("sb-news")!.textContent).toBe("Tower One is open for business.");
    update(ui, at(3, true)); // a second room: already open
    const before = reads;
    update(ui, at(3, true)); // same revision: not read again
    expect(reads).toBe(before);
    expect(opened()).toBe(1);
    update(ui, at(4, false)); // undo back to the empty lot
    update(ui, at(5, true));
    expect(opened()).toBe(2);
  });

  it("grays out Undo and Redo from the engine's steps on every pump", () => {
    // What the engine holds after an edit, an undo, a redo and a load is its
    // own (src/sim_undo_tests.rs); the HUD shows whatever it answers.
    const { ui } = hud();
    const grayed = () => [cell("btn-undo"), cell("btn-redo")].map((b) => b.getAttribute("aria-disabled") === "true");
    const pumped: boolean[][] = [];
    for (const depths of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 0],
      [0, 0],
    ]) {
      const { src, port } = source({}, { population: 6 }, depths);
      update(ui, src);
      expect(port.undoDepths).toHaveBeenCalledOnce();
      pumped.push(grayed());
    }
    expect(pumped).toEqual([
      [true, true],
      [false, true],
      [true, false],
      [false, true],
      [true, true],
    ]);
  });
});

describe("the Undo and Redo buttons", () => {
  /** A port holding `depths` steps, [undo, redo]. */
  const holding = (depths: number[]) => ({ undoDepths: () => Float64Array.from(depths) });

  const buttons = () => {
    mountPage(html`<header id="topbar"></header>`);
    setHistoryButtons(holding([1, 1]));
    const undo = document.getElementById("btn-undo") as HTMLButtonElement;
    const redo = document.getElementById("btn-redo") as HTMLButtonElement;
    return { undo, redo };
  };
  const grayed = (...bs: HTMLButtonElement[]) => bs.map((b) => b.getAttribute("aria-disabled") === "true");

  afterEach(() => {
    document.body.replaceChildren();
  });

  it("gray out while the engine holds no step that way, and come back when it does", () => {
    const { undo, redo } = buttons();
    setHistoryButtons(holding([0, 0]));
    expect(grayed(undo, redo), "a new tower has no steps").toEqual([true, true]);
    setHistoryButtons(holding([1, 0]));
    expect(grayed(undo, redo), "after an edit").toEqual([false, true]);
    setHistoryButtons(holding([0, 1]));
    expect(grayed(undo, redo), "after its undo").toEqual([true, false]);
    setHistoryButtons(holding([0, 0]));
    expect(grayed(undo, redo), "no step either way again").toEqual([true, true]);
  });

  it("keep the focus when they gray out, so Enter or Space stays on the button", () => {
    const { undo } = buttons();
    undo.focus();
    setHistoryButtons(holding([0, 0]));
    expect(undo.disabled, "a disabled button would drop the focus to the page").toBe(false);
    expect(document.activeElement).toBe(undo);
  });

  it("write the page only when a state flips", () => {
    const { undo } = buttons();
    const set = vi.spyOn(undo, "setAttribute");
    const clear = vi.spyOn(undo, "removeAttribute");
    for (const depths of [
      [0, 0],
      [0, 0],
      [1, 0],
      [1, 0],
    ])
      setHistoryButtons(holding(depths));
    expect([set.mock.calls.length, clear.mock.calls.length]).toEqual([1, 1]);
  });

  it("leave a page without the bar alone", () => {
    document.body.replaceChildren();
    expect(() => setHistoryButtons(holding([1, 1]))).not.toThrow();
  });
});

describe("the palette's lock scan", () => {
  // The catalog's `available` decides whether the tower's mode builds a kind,
  // the engine's own rule, so a Modern-only venue stays hidden in Classic at
  // any star and shows in Modern once the star allows it.
  const lockScan = (mode: GameMode, edit: (catalog: Catalog) => Catalog = (c) => c) => {
    const base = catalogFor(mode);
    let catalog = edit(base);
    mountPage(html`<aside id="palette"><div id="palette-tabs"></div><div id="palette-scroll"></div></aside>`);
    const palette = document.getElementById("palette-scroll")!;
    const made: Record<string, HTMLElement> = { palette, paletteTabs: document.getElementById("palette-tabs")! };
    const el = new Proxy(made, {
      get: (target, key: string) => (target[key] ??= drawElement<HTMLDivElement>(html`<div></div>`)),
    });
    const ui = {
      el,
      cb: { getCatalog: () => catalog },
      paletteCatalog: null,
      lastLogSeq: 0,
      tool: { type: "inspect" },
      setTowerName: () => {},
      lobbyPicker: () => undefined,
    } as unknown as UI;
    ui.selectTool = (tool) => {
      ui.tool = tool;
    };
    buildPalette(ui);
    const pump = () => update(ui, source({ mode, star: 5, money: 1e9 }).src);
    pump();
    const node = (kind: string) => palette.querySelector(`[data-kind="${kind}"]`);
    return {
      ui,
      node,
      locked: (kind: string) => node(kind)!.classList.contains("locked"),
      /** Hand the UI a new catalog, then pump again. */
      swap: (next: (catalog: Catalog) => Catalog) => {
        catalog = next(base);
        pump();
      },
    };
  };
  const withoutOffice = (c: Catalog): Catalog => ({
    ...c,
    facilities: c.facilities.map((f) => (f.key === "office" ? { ...f, available: false } : f)),
  });

  afterEach(() => {
    document.body.replaceChildren();
  });

  for (const mode of ["classic", "modern"] as const) {
    it(`${mode}: the Food Hall is ${mode === "classic" ? "locked" : "unlocked"} at five stars`, () => {
      const { locked } = lockScan(mode);
      expect(locked("foodHall")).toBe(mode === "classic");
      expect(locked("office")).toBe(false);
    });
  }

  it("locks a kind the catalog says the mode does not build, whatever the kind's own flags", () => {
    const { locked } = lockScan("modern", withoutOffice);
    expect(locked("office")).toBe(true);
    expect(locked("foodHall")).toBe(false);
  });

  it("rewrites the locks whenever a new catalog arrives, on the same buttons", () => {
    const { node, locked, swap } = lockScan("modern");
    const office = node("office");
    swap(withoutOffice);
    expect(node("office")).toBe(office);
    expect(locked("office")).toBe(true);
    swap((c) => ({ ...c }));
    expect(node("office")).toBe(office);
    expect(locked("office")).toBe(false);
  });

  it("refits the Tools window when a tool is shown or hidden, and not when only affordability moves", () => {
    const { ui, node } = lockScan("modern");
    const pump = (star: number, money: number) => update(ui, source({ mode: "modern", star, money }).src);
    refit.mockClear();
    // Five stars to one: the Food Hall (three stars) is hidden.
    pump(1, 1e9);
    expect(node("foodHall")!.classList.contains("locked")).toBe(true);
    expect(refit).toHaveBeenCalledTimes(1);
    // Broke: the scan reruns and dims the office, but nothing is shown or hidden.
    pump(1, 0);
    expect(node("office")!.classList.contains("unaffordable")).toBe(true);
    expect(refit).toHaveBeenCalledTimes(1);
    // Back to five stars: the Food Hall shows again.
    pump(5, 0);
    expect(node("foodHall")!.classList.contains("locked")).toBe(false);
    expect(refit).toHaveBeenCalledTimes(2);
  });

  it("drops a build tool whose kind a new catalog withholds", () => {
    const { ui, swap } = lockScan("modern");
    swap((c) => ({ ...c }));
    ui.tool = { type: "build", kind: "office" };
    swap(withoutOffice);
    expect(ui.tool).toEqual({ type: "inspect" });
  });
});
