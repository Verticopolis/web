/**
 * Keeps Tab inside the title screen, so keyboard players can't reach the game
 * behind it: its buttons are the only focusable controls, so Tab and
 * Shift+Tab cycle among them, and a Tab from outside lands on the first.
 */
export function trapSplashTab(el: HTMLElement): void {
  el.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const items = Array.from(el.querySelectorAll<HTMLElement>("button:not([disabled])"));
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (!el.contains(active)) {
      e.preventDefault();
      first.focus();
    } else if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  });
}
