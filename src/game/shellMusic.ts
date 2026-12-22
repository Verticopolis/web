import type { MusicStyle } from "@verticopolis/components/audio/Audio";
import { DESKTOP_BUILD } from "../deployTarget";
import type { ShellAddress } from "../storage/shellMute";
import { afterGumlarkIntro, soundAllowedAfterIntro } from "../ui/gumlarkIntro/start";
import { isCrashed, isEngineStopped } from "./interactionState";

/**
 * The desktop build's title theme carried on from a desktop shell's own
 * screen. A shell that played the theme before it opened the game passes
 * where it was in the address: `music`, seconds into the theme's loop, read
 * at `musicAt`, milliseconds since 1970. The game starts the theme from that
 * beat (plus the time since), so it plays on rather than starting over.
 */
export const SHELL_MUSIC_PARAM = "music";
export const SHELL_MUSIC_AT_PARAM = "musicAt";

/** Where another page's theme was, as the audio engine takes it. */
export interface ShellBeat {
  readonly seconds: number;
  readonly asOf: number;
}

/** The beat a shell passed in the address `search`, or null unless both
 *  numbers are there, finite and not negative. */
export function shellBeat(search: string): ShellBeat | null {
  const params = new URLSearchParams(search);
  const seconds = params.get(SHELL_MUSIC_PARAM)?.trim() ?? "";
  const asOf = params.get(SHELL_MUSIC_AT_PARAM)?.trim() ?? "";
  if (seconds === "" || asOf === "") return null;
  const beat = { seconds: Number(seconds), asOf: Number(asOf) };
  if (!Number.isFinite(beat.seconds) || !Number.isFinite(beat.asOf)) return null;
  if (beat.seconds < 0 || beat.asOf < 0) return null;
  return beat;
}

/** The part of the audio engine the theme's start needs. */
export interface ShellMusicAudio {
  setStyle(style: MusicStyle): void;
  continueMusic(seconds: number, asOf: number): void;
  start(): void;
}

/**
 * Starts the sound as the desktop build opens, from the shell's beat when it
 * passed one, and drops the beat from the address so a reload starts the
 * theme afresh. The desktop build plays the game's music in its lobby
 * arrangement (the same tunes on electric piano, vibes, bass and brushes);
 * the theme keeps its tempo and length there, so a beat from the shell still
 * lands in place.
 */
export function startShellSound(audio: ShellMusicAudio, at: ShellAddress): void {
  audio.setStyle("lobby");
  const beat = shellBeat(at.loc.search);
  if (beat) audio.continueMusic(beat.seconds, beat.asOf);
  audio.start();
  const params = new URLSearchParams(at.loc.search);
  if (!params.has(SHELL_MUSIC_PARAM) && !params.has(SHELL_MUSIC_AT_PARAM)) return;
  params.delete(SHELL_MUSIC_PARAM);
  params.delete(SHELL_MUSIC_AT_PARAM);
  const search = params.toString();
  try {
    at.history?.replaceState(null, "", `${at.loc.pathname}${search ? `?${search}` : ""}${at.loc.hash}`);
  } catch {
    // An address that cannot be rewritten only means a reload carries the theme on again.
  }
}

/** The part of the audio engine the start after the intro needs. */
export interface OpeningAudio {
  readonly started: boolean;
  start(): void;
}

/** What the start after the intro reads from the page. */
export interface OpeningPage {
  /** Settles once the studio intro has gone (at once when none played). */
  readonly introGone: () => Promise<unknown>;
  /** Whether the page may play sound without a new press. */
  readonly soundAllowed: () => boolean;
  /** Whether the game has stopped (a crash card or an engine that is down). */
  readonly stopped: () => boolean;
}

/** Starts the sound once the studio intro has gone, where the page may play
 *  sound by then; otherwise the player's first press starts it, as before. */
export async function startSoundAfterIntro(audio: OpeningAudio, page: OpeningPage): Promise<void> {
  await page.introGone();
  if (audio.started || page.stopped() || !page.soundAllowed()) return;
  audio.start();
}

/** In the desktop build, whose shell lets sound play without a gesture, starts
 *  it as the game opens ({@link startShellSound}); the web build starts it
 *  when the intro goes if the page may play sound, or else on the player's
 *  first press. */
export function startOpeningSound(audio: ShellMusicAudio & OpeningAudio): void {
  if (DESKTOP_BUILD) return startShellSound(audio, { loc: window.location, history: window.history });
  void startSoundAfterIntro(audio, {
    introGone: afterGumlarkIntro,
    soundAllowed: () => soundAllowedAfterIntro(window.navigator),
    stopped: () => isCrashed() || isEngineStopped(),
  });
}
