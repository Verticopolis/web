/**
 * Plays a Gumlark studio intro over the page: a cream layer on top of
 * everything with the clip on a canvas in the middle, and its sound when the
 * page may play sound. The game goes on loading underneath, so the intro
 * never holds the game back; it only covers it. A press, click, tap or key
 * skips to the finished logo. The logo stays up until the screen under it is
 * ready, so no loading screen shows between the intro and the game; then the
 * layer fades and goes.
 *
 * Cost: one canvas frame per display frame for about four seconds, once per
 * page load, and the sound made once (a few milliseconds) before it starts.
 */
import { html, render } from "lit-html";
import { CREAM, drawFrame, SCENE_HEIGHT, SCENE_WIDTH, type IntroCanvas, type IntroClip } from "./art";
import { SOUND_RATE } from "./synth";

/** How long a still logo shows when motion is reduced. */
export const INTRO_STILL_MS = 1200;
/** The fade at the end, in milliseconds (the layer's opacity transition). */
export const INTRO_FADE_MS = 250;
/** The layer's class; it sits above the loading screen (`#boot-cover`, z 50). */
export const INTRO_CLASS = "gumlark-intro";

/** The part of the Web Audio API the intro plays its sound with. */
export interface IntroAudio {
  readonly state: string;
  readonly destination: AudioNode;
  resume(): Promise<void>;
  close(): Promise<void>;
  createBuffer(channels: number, length: number, rate: number): AudioBuffer;
  createBufferSource(): AudioBufferSourceNode;
}

/** The page's clocks and drawing, passed in so a test can drive them. */
export interface IntroHost {
  readonly now: () => number;
  readonly frame: (step: (now: number) => void) => number;
  readonly cancelFrame: (id: number) => void;
  readonly later: (run: () => void, ms: number) => void;
  readonly context: (canvas: HTMLCanvasElement) => IntroCanvas | null;
  /** A new audio context, or null where there is no sound. */
  readonly audio: () => IntroAudio | null;
}

export interface IntroPlay {
  readonly clip: IntroClip;
  /** Where in the clip to start, in seconds: 0 for the whole intro. */
  readonly from: number;
  /** The clip's sound, made on demand; null for none (muted). */
  readonly sound: (() => Float32Array<ArrayBuffer>) | null;
  /** Shows the finished logo still for a moment instead of the motion. */
  readonly reducedMotion: boolean;
  /** Settles when the screen under the intro is ready. Until then the
   *  finished logo stays up after the motion; absent, the layer goes as soon
   *  as the motion is over. */
  readonly ready?: Promise<unknown>;
  /** Called once the layer is gone, or at once when there is nothing to show. */
  readonly gone?: () => void;
  /** Called when the clip's sound starts, so the page knows it may play sound. */
  readonly heard?: () => void;
}

/** The browser's own clocks, canvas and audio. */
export function pageHost(win: Window): IntroHost {
  return {
    now: () => win.performance.now(),
    frame: (step) => win.requestAnimationFrame(step),
    cancelFrame: (id) => win.cancelAnimationFrame(id),
    later: (run, ms) => void win.setTimeout(run, ms),
    context: (canvas) => canvas.getContext("2d"),
    audio: () => {
      const Ctx = (win as Window & { AudioContext?: typeof AudioContext }).AudioContext;
      return Ctx ? new Ctx() : null;
    },
  };
}

function layerTemplate(onPress: (e: Event) => void) {
  return html`<div
    class=${INTRO_CLASS}
    role="img"
    aria-label="Gumlark"
    style="position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; background: ${CREAM}; cursor: pointer; touch-action: none; transition: opacity ${INTRO_FADE_MS}ms ease-out"
    @pointerdown=${onPress}
  >
    <canvas
      width=${SCENE_WIDTH}
      height=${SCENE_HEIGHT}
      style="display: block; width: min(100vw, 177.78vh); aspect-ratio: 16 / 9"
    ></canvas>
  </div>`;
}

/** How the intro's sound is let go of. */
interface IntroSound {
  /** Stops it now (a skip). */
  readonly stop: () => void;
  /** Lets what is playing ring out, then lets the audio go (the motion's
   *  natural end); stops at once when nothing is playing. */
  readonly finish: () => void;
}

/**
 * Starts the clip's sound in step with the picture, once the page lets it
 * play; returns how to let it go. `at` says where the picture is now, in
 * seconds, so sound the page lets start late still lines up with it. A page
 * that may not play sound (no press so far) stays silent. Never throws.
 */
function startSound(
  make: () => Float32Array<ArrayBuffer>,
  at: () => number,
  host: IntroHost,
  heard?: () => void,
): IntroSound {
  let audio: IntroAudio | null = null;
  let source: AudioBufferSourceNode | null = null;
  let stopped = false;
  const close = () => void audio?.close().catch(() => {});
  try {
    audio = host.audio();
  } catch {
    audio = null;
  }
  if (!audio) return { stop: () => {}, finish: () => {} };
  const ctx = audio;
  const begin = () => {
    if (stopped || source || ctx.state !== "running") return;
    try {
      const samples = make();
      const buffer = ctx.createBuffer(1, samples.length, SOUND_RATE);
      buffer.copyToChannel(samples, 0);
      source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0, at());
      heard?.();
    } catch {
      source = null; // no sound here: the picture still plays
    }
  };
  if (ctx.state === "running") begin();
  else ctx.resume().then(begin, () => {});
  const stop = () => {
    stopped = true;
    try {
      source?.stop();
    } catch {
      /* already ended */
    }
    close();
  };
  const finish = () => {
    if (!source) return stop();
    stopped = true;
    source.onended = close;
  };
  return { stop, finish };
}

/** The canvas's 2D context, or null where there is none. */
function canvasOf(host: IntroHost, canvas: HTMLCanvasElement): IntroCanvas | null {
  try {
    return host.context(canvas);
  } catch {
    return null;
  }
}

/**
 * Plays `play` over `doc`. Resolves once the motion has ended or was
 * skipped. The layer then shows the finished logo until `play.ready`
 * settles, then fades and goes. A page with no 2D
 * canvas resolves at once with nothing shown.
 */
export function playIntro(doc: Document, play: IntroPlay, host: IntroHost): Promise<void> {
  return new Promise((resolve) => {
    const holder = doc.createElement("div");
    let ended = false;
    let gone = false;
    let raf = 0;
    let sound: IntroSound | null = null;
    let ctx: IntroCanvas | null = null;
    const win = doc.defaultView;
    // A key skips the intro and goes no further, so it never also acts on
    // the screen underneath, which is not ready while the logo waits.
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      end(true);
    };
    const leave = () => {
      if (gone) return;
      gone = true;
      win?.removeEventListener("keydown", onKey, true);
      const layer = holder.firstElementChild as HTMLElement | null;
      if (layer) layer.style.opacity = "0";
      host.later(() => {
        holder.remove();
        play.gone?.();
      }, INTRO_FADE_MS);
    };
    const end = (skipped: boolean) => {
      if (ended) return;
      ended = true;
      host.cancelFrame(raf);
      if (skipped) sound?.stop();
      else sound?.finish();
      if (play.ready) {
        if (ctx) drawFrame(ctx, play.clip, play.clip.duration);
        play.ready.then(leave, leave);
      } else leave();
      resolve();
    };
    render(
      layerTemplate((e) => {
        e.preventDefault();
        end(true);
      }),
      holder,
    );
    const canvas = holder.querySelector("canvas")!;
    const ratio = win?.devicePixelRatio ?? 1;
    if (ratio > 1) {
      canvas.width = SCENE_WIDTH * 2;
      canvas.height = SCENE_HEIGHT * 2;
    }
    ctx = canvasOf(host, canvas);
    if (!ctx) {
      play.gone?.();
      resolve();
      return;
    }
    const draw = ctx;
    doc.body.append(holder);
    win?.addEventListener("keydown", onKey, true);
    if (play.reducedMotion) {
      drawFrame(draw, play.clip, play.clip.duration);
      host.later(() => end(false), INTRO_STILL_MS);
      return;
    }
    const start = host.now();
    const at = () => play.from + Math.max(0, (host.now() - start) / 1000);
    if (play.sound) sound = startSound(play.sound, at, host, play.heard);
    const step = (now: number) => {
      if (ended) return;
      const t = play.from + Math.max(0, (now - start) / 1000);
      drawFrame(draw, play.clip, t);
      if (t < play.clip.duration) raf = host.frame(step);
      else end(false);
    };
    drawFrame(draw, play.clip, play.from);
    raf = host.frame(step);
  });
}
