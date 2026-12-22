/**
 * The Gumlark studio intro's drawing kit, ported from the studio page
 * (gumlark.com, docs/intro.js) so the game draws the same lark, bubble and
 * wordmark. Everything is drawn into a 1280 x 720 scene on a 2D canvas; the
 * numbers are the art's own (the lark lives in a 100-unit box whose feet sit
 * at 41, 93 and whose beak tip sits at 76, 38). Presentation only.
 */
import { LETTERS, WORD_WIDTH } from "./letters";

/** The scene's size; the canvas may be larger (sharp screens). */
export const SCENE_WIDTH = 1280;
export const SCENE_HEIGHT = 720;

export const CREAM = "#FFF0DC";
export const NAVY = "#23395B";
export const PINK = "#FF5D8F";
const WING = "#5C7FA8";
const BEAK = "#FFB43A";
const SHINE = "#FFD3E0";
const CHEEK = "#3A5681";
const FULL_TURN = Math.PI * 2;

/** The part of a 2D canvas context the intro draws with. */
export type IntroCanvas = Pick<
  CanvasRenderingContext2D,
  | "save"
  | "restore"
  | "translate"
  | "rotate"
  | "scale"
  | "setTransform"
  | "beginPath"
  | "closePath"
  | "moveTo"
  | "lineTo"
  | "arc"
  | "rect"
  | "fill"
  | "stroke"
  | "fillRect"
  | "clip"
  | "fillStyle"
  | "strokeStyle"
  | "lineWidth"
  | "lineCap"
  | "globalAlpha"
> & { readonly canvas: { readonly width: number } };

/** `v` held between 0 and 1. */
export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
/** How far `t` is from `a` to `b`, held between 0 and 1. */
export const span = (t: number, a: number, b: number): number => clamp01((t - a) / (b - a));
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** Eases in and out. */
export const easeInOut = (k: number): number => k * k * (3 - 2 * k);
export const easeOut = (k: number): number => 1 - (1 - k) ** 3;
export const easeIn = (k: number): number => k * k * k;
/** Eases out past the end and settles back. */
export function overshoot(k: number): number {
  if (k <= 0) return 0;
  if (k >= 1) return 1;
  return 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
}
/** A fixed pseudo-random number in [0, 1) for `n`, the same on every run. */
export function noise(n: number): number {
  const s = Math.sin(n * 127.1 + 3.7) * 43758.5453;
  return s - Math.floor(s);
}

export function disc(c: IntroCanvas, x: number, y: number, r: number, fill: string): void {
  if (r <= 0) return;
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, r, 0, FULL_TURN);
  c.fill();
}

/** The outlines the intro fills, made on first use (a page with no Path2D,
 *  such as a test without a canvas, never builds them). */
interface Paths {
  readonly body: Path2D;
  readonly wing: Path2D;
  readonly letters: readonly Path2D[];
}
let paths: Paths | null = null;
function outlines(): Paths {
  paths ??= {
    body: new Path2D("M4 40L24 50C28 30 42 20 54 22C66 24 70 34 68 46C66 68 52 80 34 78C18 76 10 62 4 40Z"),
    wing: new Path2D("M22 52C34 48 46 52 50 62C40 70 26 68 22 52Z"),
    letters: LETTERS.map((l) => new Path2D(l.d)),
  };
  return paths;
}

export type Eye = "open" | "shut" | "wide";

/** Where the lark is and what it is doing. Placed by its feet (`x`, `y`) or,
 *  with `beakAt`, by its beak tip. */
export interface LarkPose {
  readonly x?: number;
  readonly y?: number;
  readonly beakAt?: readonly [number, number];
  /** Scale: screen pixels per art unit. */
  readonly s: number;
  /** Squash (positive) or stretch (negative). */
  readonly squash?: number;
  readonly rot?: number;
  /** The gum bubble's radius in art units, 0 for none. */
  readonly bubble?: number;
  /** How far the bubble has swallowed the lark, 0 to 1. */
  readonly over?: number;
  readonly wobble?: number;
  readonly eye?: Eye;
  /** The popped gum stuck to the beak, 0 to 1. */
  readonly gum?: number;
  readonly cheek?: number;
  readonly wing?: number;
  readonly legs?: number;
}

/** Draws the lark. */
export function lark(c: IntroCanvas, o: LarkPose): void {
  const s = o.s;
  const q = o.squash ?? 0;
  c.save();
  if (o.beakAt) {
    c.translate(o.beakAt[0], o.beakAt[1]);
    c.rotate(o.rot ?? 0);
    c.scale(s, s);
    c.translate(-76, -38);
  } else {
    c.translate(o.x ?? 0, o.y ?? 0);
    c.rotate(o.rot ?? 0);
    c.scale(s * (1 + q * 0.6), s * (1 - q));
    c.translate(-41, -93);
  }
  c.strokeStyle = NAVY;
  c.lineWidth = 4.5;
  c.lineCap = "round";
  const swing = o.legs ?? 0;
  c.beginPath();
  c.moveTo(36, 74);
  c.lineTo(36 - swing * 7, 93);
  c.moveTo(46, 74);
  c.lineTo(46 - swing * 5, 93);
  c.stroke();
  const p = outlines();
  c.fillStyle = NAVY;
  c.fill(p.body);
  const wing = o.wing ?? 0;
  c.save();
  c.translate(24, 54);
  c.rotate(-wing * 1.1);
  c.scale(1, 1 - wing * 0.25);
  c.translate(-24, -54);
  c.fillStyle = WING;
  c.fill(p.wing);
  c.restore();
  const eye = o.eye ?? "open";
  if (eye === "shut") {
    c.strokeStyle = CREAM;
    c.lineWidth = 2.6;
    c.beginPath();
    c.arc(56, 33, 3.6, 0.25, Math.PI - 0.25);
    c.stroke();
  } else {
    disc(c, 56, 34, eye === "wide" ? 6 : 3.6, CREAM);
    if (eye === "wide") disc(c, 57.2, 34, 2.5, NAVY);
  }
  if (o.cheek) disc(c, 63, 44, 3 + o.cheek * 3.4, CHEEK);
  c.fillStyle = BEAK;
  c.beginPath();
  c.moveTo(66, 33);
  c.lineTo(77, 38);
  c.lineTo(67, 43);
  c.fill();
  if (o.gum) gumOnBeak(c, o.gum);
  const r = o.bubble ?? 0;
  if (r > 0) {
    const w = o.wobble ?? 0;
    c.save();
    c.translate(75, 38);
    c.scale(1 + w, 1 - w);
    bubble(c, r * (1 - (o.over ?? 0)), 0, r);
    c.restore();
  }
  c.restore();
}

/** Pink gum left on the beak after a pop, with a drip once it is big. */
function gumOnBeak(c: IntroCanvas, g: number): void {
  c.fillStyle = PINK;
  const blobs: readonly (readonly [number, number, number])[] = [
    [71, 36, 7],
    [64, 41, 5.5],
    [69, 44, 5],
    [77, 41, 4],
    [62, 33, 3.6],
  ];
  for (const [x, y, r] of blobs) {
    c.beginPath();
    c.arc(x, y, r * g, 0, FULL_TURN);
    c.fill();
  }
  if (g > 0.5) {
    c.fillRect(66.5, 43, 4, 9 * g);
    disc(c, 68.5, 43 + 9 * g, 2.4, PINK);
  }
}

/** A gum bubble with its shine. */
export function bubble(c: IntroCanvas, x: number, y: number, r: number): void {
  disc(c, x, y, r, PINK);
  c.strokeStyle = SHINE;
  c.lineWidth = Math.max(1, r * 0.13);
  c.lineCap = "round";
  c.beginPath();
  c.arc(x, y, r * 0.68, Math.PI * 1.12, Math.PI * 1.42);
  c.stroke();
  disc(c, x + Math.cos(4.85) * r * 0.68, y + Math.sin(4.85) * r * 0.68, r * 0.065, SHINE);
}

/** How one letter is placed: its baseline at `baseY`, the word starting at
 *  `wordX`, `size` screen pixels per font unit, lifted by `dy`, stretched by
 *  `sx` and `sy` about its middle, at opacity `alpha`. */
export interface LetterPlace {
  readonly wordX: number;
  readonly baseY: number;
  readonly size: number;
  readonly dy?: number;
  readonly sx?: number;
  readonly sy?: number;
  readonly alpha?: number;
}

/** Draws letter `i` of the wordmark. */
export function letter(c: IntroCanvas, i: number, at: LetterPlace): void {
  const l = LETTERS[i];
  const sx = at.sx ?? 1;
  const sy = at.sy ?? 1;
  if (!l || sx <= 0 || sy <= 0) return;
  c.save();
  c.globalAlpha = at.alpha ?? 1;
  c.translate(at.wordX + (l.x + l.cx) * at.size, at.baseY + (at.dy ?? 0));
  c.scale(at.size * sx, at.size * sy);
  c.translate(-l.cx, 0);
  c.fillStyle = NAVY;
  c.fill(outlines().letters[i]!);
  c.restore();
}

/** The letters in the wordmark. */
export const LETTER_COUNT = LETTERS.length;

/** Where a pop flings its gum. */
export interface Burst {
  /** When it popped, in seconds. */
  readonly at: number;
  readonly x: number;
  readonly y: number;
  /** The bubble's radius as it popped, in pixels. */
  readonly radius: number;
  readonly bits: number;
  readonly speed: number;
  /** Picks the bits' fixed scatter. */
  readonly seed: number;
}

/** The ring and the flying gum bits of a pop, for three quarters of a second. */
export function burst(c: IntroCanvas, t: number, b: Burst): void {
  const k = t - b.at;
  if (k < 0 || k > 0.75) return;
  if (k < 0.16) {
    const q = k / 0.16;
    c.strokeStyle = PINK;
    c.lineWidth = b.radius * 0.16 * (1 - q);
    c.beginPath();
    c.arc(b.x, b.y, b.radius * (1 + q * 0.45), 0, FULL_TURN);
    c.stroke();
  }
  for (let i = 0; i < b.bits; i++) {
    const a = (i / b.bits) * 6.283 + noise(i + b.seed) * 0.5;
    const v = b.speed * (0.55 + noise(i * 3 + b.seed));
    const d = b.radius * 0.75 + ((v * (1 - Math.exp(-k * 6))) / 6) * 3;
    const px = b.x + Math.cos(a) * d;
    const py = b.y + Math.sin(a) * d + 900 * k * k;
    const r = (5 + noise(i * 7 + b.seed) * 15) * (1 - easeIn(k / 0.75));
    c.save();
    c.translate(px, py);
    c.rotate(a);
    const stretch = 1 + 2.2 * Math.exp(-k * 9);
    c.scale(stretch, 1 / Math.sqrt(stretch));
    disc(c, 0, 0, r, i % 5 === 0 ? SHINE : PINK);
    c.restore();
  }
}

/** The wordmark's size, in screen pixels per font unit. */
export const WORD_SIZE = 0.92;
/** The wordmark's width on screen. */
export const WORD_SCREEN_WIDTH = WORD_WIDTH * WORD_SIZE;

/** True during a blink that starts at any of `at`. */
export function blinking(t: number, ...at: readonly number[]): boolean {
  return at.some((b) => t >= b && t < b + 0.12);
}

/** The logo's little bubble coming back, from `at`. */
export function littleBubble(t: number, at: number): number {
  return 13 * overshoot(span(t, at, at + 0.45));
}

/** One intro: how long it runs and how it draws a moment. */
export interface IntroClip {
  readonly id: string;
  /** Seconds. */
  readonly duration: number;
  /** When the bubble pops, in seconds: the shortened intro starts just after. */
  readonly pop: number;
  draw(c: IntroCanvas, t: number): void;
}

/** Draws `clip` at `t` seconds on a cream ground, scaled to the canvas. */
export function drawFrame(c: IntroCanvas, clip: IntroClip, t: number): void {
  const k = c.canvas.width / SCENE_WIDTH;
  c.setTransform(k, 0, 0, k, 0, 0);
  c.fillStyle = CREAM;
  c.fillRect(0, 0, SCENE_WIDTH, SCENE_HEIGHT);
  clip.draw(c, Math.min(t, clip.duration));
}

/** Only for tests: forget the outlines so a test can stub Path2D. */
export function forgetOutlines(): void {
  paths = null;
}
