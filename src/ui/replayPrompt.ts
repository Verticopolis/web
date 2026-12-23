import { html } from "lit-html";
import { privacyLink } from "@verticopolis/components/consent/privacy";
import { showConsentPrompt, type PromptAnswer } from "@verticopolis/components/consent/prompt";

/**
 * The recordings question (owner's pick, 2026-12-22; the studio's words,
 * 2026-12-23): a small window at the bottom right that leaves the game
 * running. OK and No thanks answer it; its ✕ counts as No thanks. It asks
 * once; its Privacy link opens the Privacy window, where the answer can
 * change later, as can Options > Share Play Recordings.
 */

/** The window's element id. */
export const RECORDINGS_PROMPT_ID = "recordings-prompt";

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

/** Show the question, unless it is already up. `onAnswer` runs once, after
 *  the window is gone; `openPrivacy` runs on its Privacy link. Returns a
 *  function that takes it down unanswered. */
export function showRecordingsPrompt(
  onAnswer: (a: PromptAnswer) => void,
  openPrivacy: () => void,
  doc: Document = document,
): () => void {
  return showConsentPrompt(
    {
      id: RECORDINGS_PROMPT_ID,
      title: "Help improve Verticopolis",
      question: "Can we use cookies and record your visit?",
      paragraphs: [
        html`It shows us what works. Under 16? Please choose No thanks. You can change this in the Help menu, under
        ${privacyLink(() => openPrivacy())}.`,
      ],
      onAnswer,
      bottom: bottomClearance(doc, doc.defaultView?.innerHeight ?? 0),
    },
    doc,
  );
}
