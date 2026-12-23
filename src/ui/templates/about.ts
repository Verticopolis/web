import { html, nothing } from "lit-html";
import type { ModalView } from "@verticopolis/components/windows/uiModal";
import type { DiagnosticsReport } from "../../engineHost/engineDiagnostics";
import { diagnosticsBlock } from "./diagnostics";
import { fromGameHref } from "../fromGame";
import { helpAboutBody, releaseNotesPath } from "./helpContent";
import { helpUrl } from "../../helpAddress";
import { privacyHref } from "../../privacyAddress";

/**
 * About this game, the window the game panel's About… opens: the version, the
 * engine diagnostics with Copy, Report a problem (GitHub's bug form with this
 * window's facts filled in, src/ui/bugReport.ts), a link to the privacy policy,
 * and Replay Getting Started. The controller (src/ui/uiHelp.ts) pauses the tower while it is
 * open and wires the actions by `data-act`; this template stays
 * presentational.
 *
 * Everything else a player might look for here lives on the Help site, which
 * the game panel's Help button opens in a new tab: the release notes, Report a
 * problem and the privacy policy sit in its sidebar under More.
 */

/** The privacy policy (src/privacyAddress.ts). */
export const PRIVACY_HREF = privacyHref("about");

/** The actions About this game binds inline. */
export interface AboutActions {
  /** Replay the Getting Started onboarding (the button is disabled on the title screen). */
  onReplay: () => void;
}

/** The version, the engine diagnostics with Copy, Report a problem (when the
 *  controller passes its prefilled `reportHref`), the privacy link and Replay
 *  Getting Started. */
export function aboutTemplate(
  onSplash: boolean,
  version: string,
  actions: AboutActions,
  engine = "",
  diagnostics?: DiagnosticsReport,
  reportHref?: string,
): ModalView {
  return {
    title: "About this game",
    body: html`
    ${helpAboutBody(version, engine, undefined, fromGameHref(helpUrl(releaseNotesPath(version)), "about"))}
    ${diagnostics ? diagnosticsBlock(diagnostics) : nothing}
    ${
      reportHref
        ? html`<p class="help-report"><a data-act="report" href=${reportHref} target="_blank" rel="noopener noreferrer">Report a problem<span class="visually-hidden"> (opens GitHub in a new tab)</span></a>: GitHub's bug form, with this version, the diagnostics, your browser and the tower's mode filled in.</p>`
        : nothing
    }
    <p class="help-privacy"><a data-act="privacy" href=${PRIVACY_HREF} target="_blank" rel="noopener noreferrer">Privacy<span class="visually-hidden"> (opens in a new tab)</span></a>: what the game counts, what it never collects, and where your saves live.</p>
    <p class="help-links-status" role="status"></p>
    <div class="modal-actions modal-footer"><button class="btn" data-act="replay-onboard" ?disabled=${onSplash} title=${onSplash ? "Start a tower first, then you can replay the intro." : nothing} @click=${actions.onReplay}>Replay Getting Started</button><button class="btn primary" data-act="close" autofocus>Got it</button></div>
  `,
  };
}
