import { describe, it, expect, vi } from "vitest";
import { HelpPause, type HelpPausePorts } from "./helpPause";
import { holdForSystemDialog, holdUntilClosed, NO_DIALOG_MS, PAUSED_FOR_FILES, type HoldTimer } from "./filePause";

/** Spied ports around a speed the test controls. */
function ports(start: number) {
  let speed = start;
  const p = {
    getSpeed: vi.fn(() => speed),
    setSpeed: vi.fn((s: number) => {
      speed = s;
    }),
    announce: vi.fn<(t: string) => void>(),
    markToolbar: vi.fn<(held: boolean) => void>(),
  } satisfies HelpPausePorts;
  return { p, playerSets: (s: number) => (speed = s), speed: () => speed };
}

/** A window and document whose focus the test moves, firing the listeners. */
function tab() {
  const listeners = new Map<string, Set<() => void>>();
  const on = (type: string, fn: () => void) => {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type)!.add(fn);
  };
  const off = (type: string, fn: () => void) => listeners.get(type)?.delete(fn);
  const state = { focused: true };
  const fire = (type: string) => [...(listeners.get(type) ?? [])].forEach((fn) => fn());
  const target = {
    win: { addEventListener: vi.fn(on), removeEventListener: vi.fn(off) },
    doc: {
      addEventListener: vi.fn(on),
      removeEventListener: vi.fn(off),
      hasFocus: () => state.focused,
      visibilityState: "visible" as DocumentVisibilityState,
    },
  };
  return {
    target: target as never,
    dialogOpens: () => {
      state.focused = false;
      fire("blur");
    },
    dialogCloses: () => {
      state.focused = true;
      fire("focus");
    },
    count: () => [...listeners.values()].reduce((n, s) => n + s.size, 0),
  };
}

/** A timer the test fires by hand. */
function timer() {
  let pending: (() => void) | null = null;
  const t = {
    set: vi.fn((fn: () => void, _ms: number) => {
      pending = fn;
      return 1;
    }),
    clear: vi.fn(() => {
      pending = null;
    }),
  } satisfies HoldTimer;
  return { t, fire: () => pending?.() };
}

/** A dialog element. Its close event runs each listener added before it
 *  fired once, as the DOM does, and the event can fire after the window has
 *  opened again, since the DOM queues it. */
function dialog() {
  let listeners: (() => void)[] = [];
  const el = {
    open: true,
    addEventListener: vi.fn((_type: string, fn: () => void) => {
      listeners.push(fn);
    }),
  };
  const fireClose = () => {
    const now = listeners;
    listeners = [];
    now.forEach((fn) => fn());
  };
  return {
    el: el as never,
    /** The window closes and its close event fires at once. */
    close: () => {
      el.open = false;
      fireClose();
    },
    /** The window closes; its close event waits in the queue. */
    shut: () => {
      el.open = false;
    },
    reopen: () => {
      el.open = true;
    },
    fireClose,
  };
}

describe("the file pause while the game's Open or Save As window is up", () => {
  it("pauses with its own line, and comes back at the same speed when the window closes", () => {
    const { p, speed } = ports(3);
    const pause = new HelpPause(p, PAUSED_FOR_FILES);
    const d = dialog();
    holdUntilClosed(pause, d.el);
    expect(speed()).toBe(0);
    expect(p.announce).toHaveBeenCalledWith(PAUSED_FOR_FILES);
    expect(p.markToolbar).toHaveBeenCalledWith(true);
    d.close();
    expect(speed()).toBe(3);
    expect(p.announce).toHaveBeenLastCalledWith("Back at fast speed");
  });

  it("stays paused while the system's Save dialog the window led to is still open", () => {
    const { p, speed } = ports(2);
    const pause = new HelpPause(p, PAUSED_FOR_FILES);
    const d = dialog();
    const t = tab();
    const clock = timer();
    holdUntilClosed(pause, d.el);
    holdForSystemDialog(pause, t.target, NO_DIALOG_MS, clock.t);
    t.dialogOpens();
    d.close();
    expect(speed(), "the system dialog still holds the pause").toBe(0);
    t.dialogCloses();
    expect(speed()).toBe(2);
  });

  it("stays paused when the window opens again before the last close event fires", () => {
    const { p, speed } = ports(2);
    const pause = new HelpPause(p, PAUSED_FOR_FILES);
    const d = dialog();
    holdUntilClosed(pause, d.el);
    d.shut();
    d.reopen();
    holdUntilClosed(pause, d.el);
    d.fireClose();
    expect(speed(), "the late close belongs to the first window").toBe(0);
    d.close();
    expect(speed()).toBe(2);
  });

  it("keeps a speed the player picked while the window was up", () => {
    const { p, speed, playerSets } = ports(1);
    const pause = new HelpPause(p, PAUSED_FOR_FILES);
    const d = dialog();
    holdUntilClosed(pause, d.el);
    playerSets(3);
    pause.release();
    d.close();
    expect(speed()).toBe(3);
  });
});

describe("the file pause while a system file dialog is open", () => {
  it("comes back once the page has its focus again after the dialog took it", () => {
    const { p, speed } = ports(2);
    const pause = new HelpPause(p, PAUSED_FOR_FILES);
    const t = tab();
    const clock = timer();
    holdForSystemDialog(pause, t.target, NO_DIALOG_MS, clock.t);
    t.dialogCloses(); // a focus event before any dialog showed is not a return
    expect(speed()).toBe(0);
    t.dialogOpens();
    clock.fire(); // the dialog showed, so the no-dialog timer lets nothing go
    expect(speed()).toBe(0);
    t.dialogCloses();
    expect(speed()).toBe(2);
    expect(t.count(), "every listener is removed").toBe(0);
    expect(clock.t.clear).toHaveBeenCalled();
  });

  it("comes back when the picker answers, even if the page never lost focus", () => {
    const { p, speed } = ports(2);
    const pause = new HelpPause(p, PAUSED_FOR_FILES);
    const t = tab();
    const answered = holdForSystemDialog(pause, t.target, null, timer().t);
    answered();
    answered();
    expect(speed()).toBe(2);
    expect(p.setSpeed).toHaveBeenCalledTimes(2);
    expect(t.count()).toBe(0);
  });

  it("lets go after a while when no dialog ever took the page's focus", () => {
    const { p, speed } = ports(1);
    const pause = new HelpPause(p, PAUSED_FOR_FILES);
    const clock = timer();
    holdForSystemDialog(pause, tab().target, NO_DIALOG_MS, clock.t);
    expect(clock.t.set).toHaveBeenCalledWith(expect.any(Function), NO_DIALOG_MS);
    expect(speed()).toBe(0);
    clock.fire();
    expect(speed()).toBe(1);
  });

  it("waits for a picker's answer however long its dialog takes to show", () => {
    const { p, speed } = ports(2);
    const pause = new HelpPause(p, PAUSED_FOR_FILES);
    const clock = timer();
    const answered = holdForSystemDialog(pause, tab().target, null, clock.t);
    expect(clock.t.set, "no no-dialog timer for a picker").not.toHaveBeenCalled();
    expect(speed()).toBe(0);
    answered();
    expect(speed()).toBe(2);
    expect(clock.t.clear).not.toHaveBeenCalled();
  });

  it("leaves an already paused tower paused and says nothing", () => {
    const { p, speed } = ports(0);
    const pause = new HelpPause(p, PAUSED_FOR_FILES);
    const answered = holdForSystemDialog(pause, tab().target, null, timer().t);
    answered();
    expect(speed()).toBe(0);
    expect(p.announce).not.toHaveBeenCalled();
  });
});
