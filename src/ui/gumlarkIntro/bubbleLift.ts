/**
 * "Bubble Lift", the Gumlark intro Verticopolis plays: the lark blows a
 * bubble, floats up on it while the wordmark drops in below, the bubble pops
 * and the lark lands on the "m", which gives under it. From the studio page
 * (gumlark.com, docs/intro.js and docs/sound.js).
 */
import {
  blinking,
  burst,
  clamp01,
  easeInOut,
  easeOut,
  lark,
  letter,
  LETTER_COUNT,
  littleBubble,
  mix,
  overshoot,
  span,
  SCENE_WIDTH,
  WORD_SCREEN_WIDTH,
  WORD_SIZE,
  type Eye,
  type IntroCanvas,
  type IntroClip,
} from "./art";
import { LETTERS } from "./letters";
import { blip, chirp, flutter, inflate, master, pluck, pop, SCALE, thud, track, whistle } from "./synth";

const POP = 2.05;
/** When the lark lands on the "m". */
const LAND = POP + 0.42;
/** The letter it lands on. */
const M = 2;
const WORD_X = (SCENE_WIDTH - WORD_SCREEN_WIDTH) / 2;
const BASE_Y = 590;
const LARK_SIZE = 2.7;
const M_X = WORD_X + (LETTERS[M]!.x + LETTERS[M]!.cx) * WORD_SIZE + 4;
/** The top of the "m", where the lark stands. */
const M_TOP = BASE_Y - 107 * WORD_SIZE;
const GROUND = 470;

/** The eye while the bubble grows and lifts. */
function liftEye(t: number, lift: number): Eye {
  if (lift > 0.08) return "wide";
  return blinking(t, 0.15) ? "shut" : "open";
}

/** The eye after the pop. */
function landEye(t: number, hit: number): Eye {
  if (hit < 0.35) return "wide";
  return blinking(t, POP + 0.95, POP + 1.15, POP + 1.95) ? "shut" : "open";
}

/** The letters drop in one by one, then the "m" and its neighbors give under the landing. */
function drawWord(c: IntroCanvas, t: number, hit: number): void {
  for (let i = 0; i < LETTER_COUNT; i++) {
    const k = span(t, 1.3 + i * 0.06, 1.3 + i * 0.06 + 0.36);
    const away = Math.abs(i - M);
    const kk = hit - away * 0.045;
    const dent = kk > 0 ? Math.exp(-kk * 8) * Math.cos(kk * 26) * (0.3 - 0.035 * away) : 0;
    letter(c, i, {
      wordX: WORD_X,
      baseY: BASE_Y,
      size: WORD_SIZE,
      dy: k < 1 ? (1 - overshoot(k)) * 200 : 0,
      sx: 1 + dent * 0.45,
      sy: 1 - dent,
      alpha: k > 0 ? 1 : 0,
    });
  }
}

/** Before the pop: the bubble grows at the beak and carries the lark up. */
function drawLift(c: IntroCanvas, t: number): void {
  const k = span(t, 0.35, 1.15);
  const bubble = k <= 0 ? 0 : easeOut(k) * 31 + Math.sin(t * 24) * 0.6 * k;
  const lift = span(t, 0.95, POP);
  const up = easeInOut(lift);
  const beakX = mix(M_X + 35 * LARK_SIZE, M_X + 30, easeInOut(span(t, 0.9, 1.5))) + Math.sin(lift * 9) * 16 * lift;
  const beakY = GROUND - 55 * LARK_SIZE - up * 150;
  const tilt = -easeInOut(span(t, 0.9, 1.3)) * 0.95;
  lark(c, {
    beakAt: [beakX, beakY],
    s: LARK_SIZE,
    rot: tilt + Math.sin(t * 7) * 0.09 * lift,
    bubble,
    wobble: Math.sin(t * 20) * 0.03,
    cheek: clamp01(k * 6) * (1 - k * 0.5),
    eye: liftEye(t, lift),
    legs: lift > 0.05 ? Math.sin(t * 22) * 0.9 * clamp01(lift * 8) : 0,
    wing: lift > 0.1 ? 0.35 + 0.35 * Math.sin(t * 26) : 0,
  });
}

/** The fall from the pop: a little rise, then down onto the "m". */
function fallHeight(f: number): number {
  const k = f < 0.28 ? -0.1 * Math.sin((f / 0.28) * 1.57) : -0.1 + 1.1 * ((f - 0.28) / 0.72) ** 2;
  return mix(330, M_TOP, k);
}

/** The shake as the gum is shaken off. */
function shake(t: number): number {
  if (t <= POP + 1.08 || t >= POP + 1.4) return 0;
  return Math.sin(t * 60) * 0.08 * (1 - span(t, POP + 1.08, POP + 1.4));
}

/** After the pop: the fall, the landing, the gum shaken off and the little bubble. */
function drawLanding(c: IntroCanvas, t: number, hit: number): void {
  const f = span(t, POP, LAND);
  const landed = hit > 0;
  const give = landed ? Math.exp(-hit * 8) * Math.cos(hit * 26) * 0.3 * 107 * WORD_SIZE : 0;
  lark(c, {
    x: mix(M_X - 4, M_X, f),
    y: landed ? M_TOP + give : fallHeight(f),
    s: LARK_SIZE,
    squash: landed ? Math.exp(-hit * 9) * 0.3 * Math.cos(hit * 26) : 0,
    rot: landed ? shake(t) : mix(-0.7, 0, f),
    eye: landEye(t, hit),
    gum: t < POP + 1.25 ? 1 : 1 - easeInOut(span(t, POP + 1.25, POP + 1.4)),
    legs: landed ? 0 : Math.sin(t * 50) * 0.9,
    wing: landed ? 0 : 0.6 + 0.4 * Math.sin(t * 60),
    bubble: littleBubble(t, POP + 1.45),
    cheek: t > POP + 1.4 && t < POP + 1.75 ? 0.7 : 0,
  });
  burst(c, t, { at: POP, x: M_X + 70, y: 180, radius: 82, bits: 20, speed: 900, seed: 5 });
}

export const BUBBLE_LIFT: IntroClip = {
  id: "bubble-lift",
  duration: 4.1,
  pop: POP,
  draw(c, t) {
    const hit = t - LAND;
    drawWord(c, t, hit);
    if (t < POP) drawLift(c, t);
    else drawLanding(c, t, hit);
  },
};

/** The sound's length in seconds, a little past the picture for the tail. */
const SOUND_SECONDS = 4.7;

/** Bubble Lift's sound, as mono samples at `SOUND_RATE`. */
export function bubbleLiftSound(): Float32Array<ArrayBuffer> {
  const tr = track(SOUND_SECONDS);
  inflate(tr, 0.36, 0.75, 190, 560, 0.26);
  whistle(tr, 1.0, 1.04, 560, 1080, 0.13);
  SCALE.forEach((f, i) => pluck(tr, 1.42 + i * 0.06, f / 2, 0.09));
  pop(tr, 2.045, false);
  whistle(tr, 2.12, 0.33, 1500, 420, 0.11);
  thud(tr, 2.47, 0.8, 230);
  pluck(tr, 2.47, 392, 0.2);
  pluck(tr, 2.55, 523.25, 0.12);
  flutter(tr, 3.13, 0.5);
  blip(tr, 3.52, 0.13);
  chirp(tr, 3.8, 0.13);
  return master(tr);
}
