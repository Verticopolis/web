/**
 * The toast rail on the desk (#2734). The rail lives in the tower's view
 * (`#stage`), and on the desk the tower is one window under the small ones
 * (Map, Bulletin, Tower Info). A maximized tower window sits under all of them,
 * so a toast at the view's top-right corner was drawn behind the Map and a
 * refused build looked silent. While the desk is up the rail moves onto the
 * desk itself, over every window but an open menu, and lines up with the
 * view's top-right corner each time a toast comes in or the view resizes.
 *
 * Cost: two rectangle reads per toast and per view resize; nothing per frame.
 */

/** Over every desk window (the manager counts up from 100) and under an open
 *  menu, which raises its window to 100000 (desk.css). */
export const DESK_TOAST_LAYER = "99999";

/** The gap between the rail and the view's corner, as `#toast-wrap` keeps it. */
const EDGE_PX = 10;

/** Put the rail at the view's top-right corner, in the desk's coordinates. */
export function placeDeskToasts(rail: HTMLElement, desk: HTMLElement, stage: HTMLElement): void {
  const d = desk.getBoundingClientRect();
  const s = stage.getBoundingClientRect();
  rail.style.top = `${Math.round(s.top - d.top + EDGE_PX)}px`;
  rail.style.right = `${Math.round(d.right - s.right + EDGE_PX)}px`;
}

/** Follow the desk: lift the rail onto it while it is up, and put it back in
 *  the view, with no inline style left, when it goes. `changed` is the event
 *  the desk sends on both, and `up` says which. Call once, before the desk
 *  starts. */
export function wireDeskToasts(doc: Document, changed: string, up: () => boolean): void {
  const rail = doc.getElementById("toast-wrap");
  const home = rail?.parentElement;
  if (!rail || !home) return;
  const next = rail.nextSibling;
  let stop: (() => void) | null = null;
  const sync = () => {
    const desk = doc.getElementById("desk");
    const stage = doc.getElementById("stage");
    if (up() && desk && stage) {
      if (rail.parentElement === desk) return;
      desk.appendChild(rail);
      rail.style.zIndex = DESK_TOAST_LAYER;
      const place = () => placeDeskToasts(rail, desk, stage);
      place();
      const added = new MutationObserver(place);
      added.observe(rail, { childList: true });
      const resized = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
      resized?.observe(stage);
      stop = () => {
        added.disconnect();
        resized?.disconnect();
      };
      return;
    }
    stop?.();
    stop = null;
    if (rail.parentElement !== home) home.insertBefore(rail, next && next.parentNode === home ? next : null);
    rail.style.removeProperty("z-index");
    rail.style.removeProperty("top");
    rail.style.removeProperty("right");
  };
  doc.addEventListener(changed, sync);
  sync();
}
