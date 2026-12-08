// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { html } from "lit-html";
import { makeUI, mountAppDom } from "../tests/uiFixture";

/**
 * Small `UI` methods the dialogs and the game call through: emptying the
 * toast rail, building a title-bar ✕, redrawing the open modal in place, and
 * opening the tower's own rules from the mode badge's menu item.
 */

beforeEach(() => {
  mountAppDom();
});

describe("UI shell methods", () => {
  it("clearToasts empties the rail of passing toasts and keeps a sticky notice", () => {
    const { ui } = makeUI();
    ui.toast("Built a condo.");
    ui.toast("Not enough money.", "bad");
    const sticky = document.createElement("div");
    sticky.className = "toast bad toast--sticky";
    ui.el.toast.appendChild(sticky);
    expect(ui.el.toast.children).toHaveLength(3);
    ui.clearToasts();
    expect(Array.from(ui.el.toast.children)).toEqual([sticky]);
  });

  it("titleBarClose builds a labeled ✕ button that runs its handler", () => {
    const { ui } = makeUI();
    const onClick = vi.fn();
    const x = ui.titleBarClose("win-close", onClick);
    expect(x.type).toBe("button");
    expect(x.className).toBe("win-close");
    expect(x.getAttribute("aria-label")).toBe("Close");
    expect(x.textContent).toBe("✕");
    x.click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("renderModal redraws the open modal with the new view", () => {
    const { ui } = makeUI();
    ui.openModal({ title: "First", body: html`<p class="probe">one</p>` });
    ui.renderModal({ title: "Second", body: html`<p class="probe">two</p>` });
    expect(ui.isModalOpen()).toBe(true);
    expect(ui.el.modal.textContent).toContain("Second");
    expect(ui.el.modal.querySelector(".probe")!.textContent).toBe("two");
  });

  it("showTowerRules names the tower and the rules it was founded on", () => {
    const { ui } = makeUI();
    ui.el.modeBadge.dataset.mode = "modern";
    ui.el.towerName.value = "Harmony Tower";
    ui.showTowerRules();
    expect(ui.el.modal.textContent).toContain("This Tower's Rules");
    const lead = ui.el.modal.querySelector(".tower-rules-lead")!;
    expect(lead.textContent).toContain("Harmony Tower plays by");
    expect(ui.el.modal.querySelector(".tower-rules")!.getAttribute("data-rules")).toBe("modern");
  });
});
