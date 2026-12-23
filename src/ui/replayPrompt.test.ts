import { afterEach, describe, expect, it, vi } from "vitest";
import { RECORDINGS_PRIVACY_HREF, RECORDINGS_PROMPT_ID, bottomClearance, showRecordingsPrompt } from "./replayPrompt";

afterEach(() => {
  document.body.replaceChildren();
});

function prompt(): HTMLElement {
  return document.getElementById(RECORDINGS_PROMPT_ID)!;
}

describe("showRecordingsPrompt", () => {
  it("shows a dialog with the question, the privacy link and both buttons", () => {
    showRecordingsPrompt(vi.fn());
    const box = prompt();
    expect(box.getAttribute("role")).toBe("dialog");
    expect(box.textContent).toContain("Can we record how you play?");
    expect(box.textContent).toContain("deleted after 30 days");
    expect(box.textContent).toContain("Options > Share Play Recordings");
    expect(box.textContent).not.toContain("\u2014");
    const link = box.querySelector("a")!;
    expect(link.getAttribute("href")).toBe(RECORDINGS_PRIVACY_HREF);
    expect(RECORDINGS_PRIVACY_HREF).toBe("https://gumlark.com/privacy");
    expect(box.querySelector('[data-act="yes"]')!.textContent).toBe("OK");
    expect(box.querySelector('[data-act="no"]')!.textContent).toBe("No thanks");
    // The studio's button order: No thanks first, OK last, in the page's own order.
    expect([...box.querySelectorAll("[data-act]")].map((b) => b.getAttribute("data-act"))).toEqual(["no", "yes"]);
    expect(box.querySelector("[autofocus]")).toBeNull();
    // The dialogs' action row, which grows its buttons to a touch target on phones.
    expect(box.querySelector('[data-act="yes"]')!.parentElement!.classList.contains("modal-actions")).toBe(true);
    for (const act of ["yes", "no"]) {
      expect(box.querySelector<HTMLElement>(`[data-act="${act}"]`)!.style.minWidth).toBe("7em");
      expect(box.querySelector<HTMLElement>(`[data-act="${act}"]`)!.style.minHeight).toBe("");
    }
  });

  it("makes both answers 44px tall on a touch screen", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q === "(pointer: coarse)" }));
    try {
      showRecordingsPrompt(vi.fn());
      for (const act of ["yes", "no"]) {
        expect(document.querySelector<HTMLElement>(`[data-act="${act}"]`)!.style.minHeight).toBe("44px");
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each([
    ['[data-act="yes"]', "yes"],
    ['[data-act="no"]', "no"],
    ['[aria-label="Close"]', "close"],
  ] as const)("%s answers %s once and takes the window down", (selector, expected) => {
    const onAnswer = vi.fn();
    showRecordingsPrompt(onAnswer);
    const button = prompt().querySelector<HTMLButtonElement>(selector)!;
    button.click();
    button.click();
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith(expected);
    expect(document.getElementById(RECORDINGS_PROMPT_ID)).toBeNull();
  });

  it("shows one window at a time", () => {
    showRecordingsPrompt(vi.fn());
    showRecordingsPrompt(vi.fn());
    expect(document.querySelectorAll(`#${RECORDINGS_PROMPT_ID}`)).toHaveLength(1);
  });

  it("lets a second show take down the window already up", () => {
    showRecordingsPrompt(vi.fn());
    const close = showRecordingsPrompt(vi.fn());
    close();
    expect(document.getElementById(RECORDINGS_PROMPT_ID)).toBeNull();
  });

  it("takes the window down unanswered through the returned close", () => {
    const onAnswer = vi.fn();
    const close = showRecordingsPrompt(onAnswer);
    close();
    expect(document.getElementById(RECORDINGS_PROMPT_ID)).toBeNull();
    expect(onAnswer).not.toHaveBeenCalled();
  });
});

describe("bottomClearance", () => {
  function bar(cls: string | null, id: string | null, top: number, height: number): HTMLElement {
    const el = document.createElement("div");
    if (cls) el.className = cls;
    if (id) el.id = id;
    el.getBoundingClientRect = () => ({ top, height }) as DOMRect;
    document.body.appendChild(el);
    return el;
  }

  it("sits 6px above the bottom edge when nothing is docked there", () => {
    expect(bottomClearance(document, 800)).toBe(6);
  });

  it("clears the desk's taskbar", () => {
    bar("desk-taskbar", null, 770, 30);
    expect(bottomClearance(document, 800)).toBe(36);
  });

  it("clears whichever bottom bar reaches higher, and ignores a hidden one or one up top", () => {
    bar("desk-taskbar", null, 770, 30);
    const tabs = bar(null, "palette", 700, 100);
    expect(bottomClearance(document, 800)).toBe(106);
    tabs.hidden = true;
    expect(bottomClearance(document, 800)).toBe(36);
    tabs.hidden = false;
    tabs.getBoundingClientRect = () => ({ top: 0, height: 800 }) as DOMRect;
    expect(bottomClearance(document, 800)).toBe(36);
  });
});
