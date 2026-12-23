import { html, render, type TemplateResult } from "lit-html";
import { helpUrl } from "../helpAddress";
import { fromGameHref } from "./fromGame";

/**
 * The recordings question (owner's pick, 2026-12-22): a small window at the
 * bottom right that leaves the game running. OK and No thanks answer it;
 * its ✕ counts as No thanks. It asks once; Options > Share Play Recordings
 * changes the answer later.
 */

/** How the player answered: `yes`, `no`, or `close` (the ✕, read as no). */
export type PromptAnswer = "yes" | "no" | "close";

/** The window's element id. */
export const RECORDINGS_PROMPT_ID = "recordings-prompt";

/** The privacy page, marked as opened from this question. */
export const RECORDINGS_PRIVACY_HREF = fromGameHref(helpUrl("/help/privacy/"), "recordings_prompt");

/** Both answers share one width, and on a touch screen one 44px height, so OK
 *  is as easy to tap as No thanks. */
function actionSize(): string {
  const touch = globalThis.matchMedia?.("(pointer: coarse)").matches ?? false;
  return touch ? "min-width:7em;min-height:44px" : "min-width:7em";
}

/** The window's words and buttons: the way out on the left, OK last on the right. */
export function recordingsPromptTemplate(answer: (a: PromptAnswer) => void): TemplateResult {
  const size = actionSize();
  return html`<div class="win-title">
      <span id="recordings-prompt-title">Help improve Verticopolis</span
      ><button type="button" class="btn xs" aria-label="Close" @click=${() => answer("close")}>✕</button>
    </div>
    <div style="padding:10px 12px 8px">
      <p style="margin:0 0 8px"><b>Can we record how you play?</b></p>
      <p style="margin:0 0 8px">
        With your OK, Verticopolis keeps a cookie so we can see when you come back, here and on our help and docs
        pages, and records the game's windows, menus and clicks while you play. The tower itself and anything you
        type are left out.
      </p>
      <p style="margin:0 0 8px">
        Recordings go to PostHog, the service we use to watch them, and are deleted after 30 days.
      </p>
      <p style="margin:0 0 8px">
        If you pick No thanks, we still send our usual anonymous counts, and the only cookie is the one that remembers
        your answer. One answer covers every Verticopolis page; change it any time under
        Options &gt; Share Play Recordings.
      </p>
      <div class="modal-actions" style="align-items:center;margin-top:4px">
        <a style="margin-right:auto" href=${RECORDINGS_PRIVACY_HREF} target="_blank" rel="noopener noreferrer"
          >Privacy<span class="visually-hidden"> (opens in a new tab)</span></a
        >
        <button type="button" class="btn" style=${size} data-act="no" @click=${() => answer("no")}>No thanks</button>
        <button type="button" class="btn" style=${size} data-act="yes" @click=${() => answer("yes")}>OK</button>
      </div>
    </div>`;
}

/** How far up from the bottom edge the window sits: above the desk's
 *  taskbar, or the phone's tool tabs, whichever reaches higher. */
export function bottomClearance(doc: Document, viewportHeight: number): number {
  let top = viewportHeight;
  for (const el of [doc.querySelector(".desk-taskbar"), doc.getElementById("palette")]) {
    if (!(el instanceof HTMLElement) || el.hidden) continue;
    const rect = el.getBoundingClientRect();
    // Only something along the bottom edge; a docked side panel is left alone.
    if (rect.height > 0 && rect.top > viewportHeight / 2 && rect.top < top) top = rect.top;
  }
  return Math.max(0, viewportHeight - top) + 6;
}

/** Show the window, unless it is already up. `onAnswer` runs once, after the
 *  window is gone. Returns a function that takes it down unanswered. */
export function showRecordingsPrompt(onAnswer: (a: PromptAnswer) => void, doc: Document = document): () => void {
  const existing = doc.getElementById(RECORDINGS_PROMPT_ID);
  if (existing) return () => existing.remove();
  const box = doc.createElement("section");
  box.id = RECORDINGS_PROMPT_ID;
  box.className = "win";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-labelledby", "recordings-prompt-title");
  const view = doc.defaultView;
  const bottom = bottomClearance(doc, view?.innerHeight ?? 0);
  box.setAttribute(
    "style",
    `position:fixed;right:8px;bottom:${bottom}px;width:min(400px, calc(100vw - 16px));z-index:60;font-size:12.5px`,
  );
  let done = false;
  const answer = (a: PromptAnswer) => {
    if (done) return;
    done = true;
    box.remove();
    onAnswer(a);
  };
  render(recordingsPromptTemplate(answer), box);
  doc.body.appendChild(box);
  return () => {
    done = true;
    box.remove();
  };
}
