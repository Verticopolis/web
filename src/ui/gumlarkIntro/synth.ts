/**
 * The intro's sound, made on the spot from a few synthesized voices, ported
 * from the studio page (gumlark.com, docs/sound.js) so the game sounds the
 * same. A score writes its voices into one mono buffer at {@link SOUND_RATE};
 * nothing is loaded from a file. The noise comes from a seeded generator, so
 * every run makes the same samples.
 */

/** Samples per second. */
export const SOUND_RATE = 48000;
const TAU = Math.PI * 2;

/** A buffer being written, with the noise generator's state. */
export interface Track {
  readonly samples: Float32Array<ArrayBuffer>;
  seed: number;
}

export function track(seconds: number): Track {
  return { samples: new Float32Array(Math.ceil(seconds * SOUND_RATE)), seed: 1 };
}

/** The next noise value, between -1 and 1. */
function noise(tr: Track): number {
  tr.seed = (tr.seed * 16807) % 2147483647;
  return tr.seed / 1073741823.5 - 1;
}

/** Adds `voice` for `length` seconds from `at`. The voice gets the seconds
 *  since it started and how far through it is (0 to 1). */
function add(tr: Track, at: number, length: number, voice: (x: number, k: number) => number): void {
  const b = tr.samples;
  const start = Math.round(at * SOUND_RATE);
  for (let i = 0; i < length * SOUND_RATE && start + i < b.length; i++) {
    const x = i / SOUND_RATE;
    b[start + i]! += voice(x, x / length);
  }
}

type Curve = (k: number, x: number) => number;

/** A tone with two overtones: `pitch` in hertz and `level` over its life. */
export function tone(tr: Track, at: number, length: number, pitch: Curve, level: Curve, overtone = 0.25): void {
  let phase = 0;
  add(tr, at, length, (x, k) => {
    phase += (TAU * pitch(k, x)) / SOUND_RATE;
    return level(k, x) * (Math.sin(phase) + overtone * Math.sin(2 * phase) + overtone * 0.4 * Math.sin(3 * phase));
  });
}

/** A bubble blowing up: a rising tone with breath under it. */
export function inflate(tr: Track, at: number, length: number, from: number, to: number, volume: number): void {
  tone(
    tr,
    at,
    length,
    (k, x) => from * (to / from) ** (k * k * 0.6 + k * 0.4) * (1 + 0.012 * Math.sin(x * 62)),
    (k) => volume * Math.min(1, k * 8, (1 - k) * 30) * (0.45 + 0.55 * k),
    0.18,
  );
  let low = 0;
  let lower = 0;
  add(tr, at, length, (_x, k) => {
    const n = noise(tr);
    low += (n - low) * (0.03 + 0.1 * k);
    lower += (low - lower) * 0.02;
    return (low - lower) * volume * 0.55 * Math.min(1, k * 6, (1 - k) * 20);
  });
}

/** A bubble popping. */
export function pop(tr: Track, at: number, big: boolean): void {
  let low = 0;
  add(tr, at, 0.16, (x) => {
    low += (noise(tr) - low) * 0.55;
    return low * 0.95 * Math.exp(-x * (big ? 48 : 75)) * Math.min(1, x * 4000);
  });
  tone(
    tr,
    at,
    0.22,
    (_k, x) => (big ? 620 : 900) * Math.exp(-x * 34) + (big ? 72 : 120),
    (k, x) => (big ? 0.85 : 0.6) * Math.exp(-x * (big ? 17 : 28)) * (1 - k),
    0.1,
  );
}

export function pluck(tr: Track, at: number, pitch: number, volume: number): void {
  tone(
    tr,
    at,
    0.55,
    () => pitch,
    (k, x) => volume * Math.exp(-x * 11) * Math.min(1, x * 600) * (1 - k),
    0.3,
  );
}

export function thud(tr: Track, at: number, volume: number, pitch = 150): void {
  tone(
    tr,
    at,
    0.2,
    (_k, x) => pitch * Math.exp(-x * 12) + 55,
    (k, x) => volume * Math.exp(-x * 24) * (1 - k),
    0.15,
  );
}

/** Two quick bird notes. */
export function chirp(tr: Track, at: number, volume: number, pitch = 2300): void {
  tone(
    tr,
    at,
    0.075,
    (k) => pitch * (1 + 0.35 * Math.sin(k * 3.14)),
    (k) => volume * Math.sin(k * 3.14),
    0.05,
  );
  tone(
    tr,
    at + 0.1,
    0.1,
    (k) => pitch * 1.18 * (1 + 0.4 * k - 0.55 * k * k),
    (k) => volume * Math.sin(k * 3.14),
    0.05,
  );
}

export function blip(tr: Track, at: number, volume: number): void {
  tone(
    tr,
    at,
    0.32,
    (k) => 300 + 420 * k,
    (k) => volume * Math.sin(k * 3.14) ** 0.6 * (1 - k * 0.4),
    0.15,
  );
}

/** Wings fluttering. */
export function flutter(tr: Track, at: number, volume: number): void {
  let low = 0;
  add(tr, at, 0.3, (x, k) => {
    low += (noise(tr) - low) * 0.25;
    return low * volume * Math.max(0, Math.sin(x * TAU * 22)) * (1 - k);
  });
}

export function whistle(tr: Track, at: number, length: number, from: number, to: number, volume: number): void {
  tone(
    tr,
    at,
    length,
    (k, x) => from + (to - from) * k + 22 * Math.sin(x * TAU * 6),
    (k) => volume * Math.min(1, k * 8, (1 - k) * 8),
    0.06,
  );
}

/** The notes the plucks climb through: C5, D5, E5, G5, A5, C6, E6. */
export const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1318.5] as const;

/** Softens the peaks so the voices never clip, at the page's level. */
export function master(tr: Track): Float32Array<ArrayBuffer> {
  const b = tr.samples;
  for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i]! * 1.1) * 0.7;
  return b;
}
