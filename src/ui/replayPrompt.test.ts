import { afterEach, describe, expect, it, vi } from "vitest";
import { RECORDINGS_PROMPT_ID, bottomClearance, showRecordingsPrompt } from "./replayPrompt";

afterEach(() => {
  document.body.replaceChildren();
});

function prompt(): HTMLElement {
  return document.getElementById(RECORDINGS_PROMPT_ID)!;
}

describe("showRecordingsPrompt", () => {
  it("asks the studio's question, says where the answer changes, and keeps No thanks before OK", () => {
    showRecordingsPrompt(vi.fn(), vi.fn());
    const box = prompt();
    expect(box.getAttribute("role")).toBe("dialog");
    expect(box.textContent).toContain("Can we use cookies and record your visit?");
    expect(box.textContent!.replace(/\s+/g, " ")).toContain(
      "It shows us what works. Under 16? Please choose No thanks. You can change this in the Help menu, under Privacy.",
    );
    expect(box.textContent).not.toContain("\u2014");
    // The Privacy window holds the policy link now, so the question has no tab-opening link.
    expect(box.querySelector("a")).toBeNull();
    expect([...box.querySelectorAll("[data-act]")].map((b) => b.getAttribute("data-act"))).toEqual([
      "privacy",
      "no",
      "yes",
    ]);
  });

  it("opens the Privacy window from its Privacy link and leaves the question up", () => {
    const onAnswer = vi.fn();
    const openPrivacy = vi.fn();
    showRecordingsPrompt(onAnswer, openPrivacy);
    prompt().querySelector<HTMLButtonElement>('[data-act="privacy"]')!.click();
    expect(openPrivacy).toHaveBeenCalledTimes(1);
    expect(onAnswer).not.toHaveBeenCalled();
    expect(prompt()).not.toBeNull();
  });

  it.each([
    ['[data-act="yes"]', "yes"],
    ['[data-act="no"]', "no"],
    ['[aria-label="Close"]', "close"],
  ] as const)("%s answers %s once and takes the window down", (selector, expected) => {
    const onAnswer = vi.fn();
    showRecordingsPrompt(onAnswer, vi.fn());
    const button = prompt().querySelector<HTMLButtonElement>(selector)!;
    button.click();
    button.click();
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer).toHaveBeenCalledWith(expected);
    expect(document.getElementById(RECORDINGS_PROMPT_ID)).toBeNull();
  });

  it("sits above whatever is docked along the bottom", () => {
    const taskbar = document.createElement("div");
    taskbar.className = "desk-taskbar";
    taskbar.getBoundingClientRect = () => ({ top: window.innerHeight - 30, height: 30 }) as DOMRect;
    document.body.appendChild(taskbar);
    showRecordingsPrompt(vi.fn(), vi.fn());
    expect(prompt().style.bottom).toBe("36px");
  });

  it("takes the window down unanswered through the returned close", () => {
    const onAnswer = vi.fn();
    const close = showRecordingsPrompt(onAnswer, vi.fn());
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
