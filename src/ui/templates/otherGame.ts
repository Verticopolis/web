import { html } from "lit-html";
import type { ModalView } from "@verticopolis/components/windows/uiModal";
import cover from "./otherGameCover.jpg";
import cover2x from "./otherGameCover@2x.jpg";
import { OTHER_GAME_NAME } from "../otherGameLink";

/**
 * The window about our other game (owner's pick, 2026-12-13), which the Help
 * menu's item and the title screen's news line open: its cover, two short
 * lines on what it is and that this game stays free, and buttons to its
 * store page and its trailer, each in a new tab. The controller (`showOtherGame` in src/ui/uiHelp.ts) pauses
 * the tower while it is open and wires the actions by `data-act`; this
 * template stays presentational.
 *
 * The cover is a plain JPEG, with a sharper one for 2x screens, that the
 * build emits beside the game. The offline cache takes no JPEG, so it never
 * weighs on the install, and offline the window still opens with the words
 * alone.
 */
export function otherGameTemplate(storeUrl: string, trailerUrl: string): ModalView {
  return {
    title: OTHER_GAME_NAME,
    body: html`
    <img src=${cover} srcset=${`${cover} 1x, ${cover2x} 2x`} width="420" height="333" alt=${`The cover of ${OTHER_GAME_NAME}: two tall towers joined by a sky bridge.`} style="display:block;width:100%;max-width:420px;height:auto;margin:0 auto 10px" />
    <p><b>Our scenario game, made from this one.</b> City jobs and 1930s jobs: towers to fix or build, each with a deadline and a boss who wants change back.</p>
    <p>Make your own jobs at the Drafting Table and share them with a code. Play the ones friends send you, and put your wins on the online Boards.</p>
    <p>A paid game for PC (Windows and Linux) that includes the full Verticopolis game, coming soon to itch.io and Steam. Verticopolis here stays free, with nothing locked.</p>
    <p class="help-links-status" role="status"></p>
    <div class="modal-actions modal-footer"><a class="btn primary" data-act="store" href=${storeUrl} target="_blank" rel="noopener noreferrer" style="text-decoration:none">See it on itch.io<span class="visually-hidden"> (opens in a new tab)</span></a><a class="btn" data-act="trailer" href=${trailerUrl} target="_blank" rel="noopener noreferrer" style="text-decoration:none">Watch the trailer<span class="visually-hidden"> (opens in a new tab)</span></a><button class="btn" data-act="close" autofocus>Close</button></div>
  `,
  };
}
