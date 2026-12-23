import { privacyAsked, showPrivacyWindow } from "@verticopolis/components/consent/privacy";
import { trackAppAction } from "../analyticsActions";
import { forgetVisitRecord } from "../analyticsVisits";
import { stopCountingHere } from "../countRules";
import { DESKTOP_BUILD } from "../deployTarget";
import { followPrivacyAnswer, stopRecordingsForPrivacy } from "../game/replayFlow";
import { studioPrivacyHref } from "../privacyAddress";
import { bottomClearance } from "./replayPrompt";

/**
 * The studio's Privacy window in the game (2026-12-23): what is recorded and
 * counted, the recording answer, and Don't count me. It opens from Help >
 * Privacy…, the title screen's small print, the recording question's Privacy
 * link and `#privacy` in the address. The desktop build other games bundle
 * has its own terms and settings, so it offers none of these; About this
 * game's privacy link stays everywhere.
 */

/** Where the window was opened from, sent as `privacy_open`'s `detail`. */
export type PrivacyVia = "menu" | "title" | "recordings_prompt" | "address";

/** Whether this build offers the Privacy window. */
export function privacyWindowOffered(desktop: boolean = DESKTOP_BUILD): boolean {
  return !desktop;
}

/** Take `#privacy` out of the address once the window it opened is gone, so
 *  the address asks again next time. */
function forgetAddress(): void {
  if (!privacyAsked()) return;
  try {
    history.replaceState(history.state, "", `${location.pathname}${location.search}`);
  } catch {
    /* a sandboxed page: the hash stays, and nothing else depends on it */
  }
}

/** Open the Privacy window, or bring back the one already open. */
export function openPrivacyWindow(via: PrivacyVia, doc: Document = document): void {
  if (!privacyWindowOffered()) return;
  // Counted before the window can stop counting, and only while counting.
  trackAppAction("privacy_open", via);
  showPrivacyWindow(
    {
      place: "in the game",
      policyHref: studioPrivacyHref(),
      bottom: bottomClearance(doc, doc.defaultView?.innerHeight ?? 0),
      onAnswer: (answer) => followPrivacyAnswer(answer),
      // Recording stops first, so its client's last write is cleared after.
      onStop: () => {
        stopRecordingsForPrivacy();
        stopCountingHere();
        forgetVisitRecord();
      },
      // No reload: this page stays uncounted, and the next visit counts.
      onCountAgain: () => {},
      onClose: forgetAddress,
    },
    doc,
  );
}

/** Open the window when the address asks (`#privacy`), now and whenever the
 *  hash changes to it. */
export function wirePrivacyAddress(win: Window = window): void {
  if (!privacyWindowOffered()) return;
  const check = () => {
    if (privacyAsked(win.location.hash)) openPrivacyWindow("address", win.document);
  };
  win.addEventListener("hashchange", check);
  check();
}
