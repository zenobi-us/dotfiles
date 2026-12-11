// @ts-check
// paint/tone — shading by WHOLE RAMP STEPS and atmospheric value compression per depth.
//
// A ramp is YOUR array of 0xRRGGBB colours, dark → light (build it with palette.js rampFrom / buildPalette, or measure it
// from a reference). Painters never invent colours: they pick a step, and move by whole steps (+1 lighter, −1 darker).
// Half-steps, blends and per-pixel gradients are what make procedural art look airbrushed; the palette snap then turns
// them into speckle. Nothing in this file holds a colour of its own.
//
//   const stone = rampFrom([0x1a1820, 0x5a5262, 0xb8b0a8], 6);
//   pb.put(x, y, rampAt(stone, body + (isTop ? 1 : 0)));          // a worn top one step up, never a gradient
//   const step = createStepper([stone, wood]);                     // step along whichever ramp holds a colour
//   pb.tint(x, y, step(pb.colorAt(x, y), -1));
//   const far = compressTones(stone, haze, hazeAmount(0.92));      // the same material on a far plane: fewer, closer values

import { clamp01, lerp } from '../core/math.js';
import { hexToOklab, oklabToHex } from '../core/math.js';

/**
 * Ramp colour by integer step, clamped to the ramp. Solves: "shade by steps, not by maths" — every shade a painter
 * writes is a ramp entry. @param {number[]} ramp @param {number} i step (rounded down toward 0 when fractional)
 */
export const rampAt = (ramp, i) => ramp[i <= 0 ? 0 : i >= ramp.length - 1 ? ramp.length - 1 : i | 0];

/**
 * Ramp colour at t in 0..1 (0 = darkest) whatever the ramp's length (rounded to the nearest step).
 * @param {number[]} ramp @param {number} t
 */
export const rampT = (ramp, t) => ramp[Math.round(clamp01(t) * (ramp.length - 1))];

/**
 * Index of a colour in a ramp (exact match), or −1. @param {number[]} ramp @param {number} c
 */
export function rampIndex(ramp, c) {
  for (let i = 0; i < ramp.length; i++) if (ramp[i] === c) return i;
  return -1;
}

/**
 * A stepper over a set of ramps: step(c, d) moves colour c by d whole steps along whichever ramp contains it (the
 * first one listed wins), clamped at the ramp ends. A colour in no ramp comes back unchanged — the kit never makes a
 * colour up. Built once (bake time), allocation-free per call.
 * Solves: rim / shade / wear passes over pixels that were painted from several materials.
 * @param {number[][]} ramps
 * @returns {(c: number, d: number) => number}
 */
export function createStepper(ramps) {
  /** @type {Map<number, [number[], number]>} */
  const where = new Map();
  for (const r of ramps) for (let i = 0; i < r.length; i++) if (!where.has(r[i])) where.set(r[i], [r, i]);
  return (c, d) => {
    const w = where.get(c);
    if (!w) return c;
    return rampAt(w[0], w[1] + d);
  };
}

/**
 * How much atmosphere sits between the viewer and a layer of depth z (0 near … 1 sky): 0 up to `start`, then `rate`
 * per unit of z, capped at `max`. Defaults reproduce the haze measured on the style's references: ≈ 24 % at z 0.68,
 * ≈ 48 % at 0.80, ≈ 72 % at 0.92. Use it EITHER to pre-compress far-plane tones (compressTones) OR as a target for the
 * renderer's fog (env.fog), not both at full strength — the two add up.
 * Solves: far planes that read as cut-outs because they hold as much contrast as the play plane.
 * @param {number} z @param {{ start?: number, rate?: number, max?: number }} [o]
 */
export function hazeAmount(z, o = {}) {
  const s = o.start ?? 0.56, k = o.rate ?? 2, m = o.max ?? 0.85;
  return Math.min(m, Math.max(0, (z - s) * k));
}

/**
 * Compress a colour toward a haze colour by t (Oklab: lightness AND chroma move together, hue drifts to the haze).
 * Cached per (colour, haze, t) for bake loops. Solves: atmospheric value compression of far planes and of props
 * stamped onto parallax layers — fewer, closer values with distance, never a darker or more saturated far plane.
 * @param {number} c @param {number} haze @param {number} t 0 = unchanged … 1 = the haze colour
 */
export function compressTone(c, haze, t) {
  if (t <= 0) return c;
  if (t >= 1) return haze;
  const key = c * 4096 + Math.round(t * 4095), hk = haze;
  let m = TONE_CACHE.get(hk);
  if (!m) { m = new Map(); TONE_CACHE.set(hk, m); }
  let v = m.get(key);
  if (v === undefined) {
    const a = hexToOklab(c), b = hexToOklab(haze);
    v = oklabToHex(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
    m.set(key, v);
  }
  return v;
}
/** @type {Map<number, Map<number, number>>} */
const TONE_CACHE = new Map();

/**
 * A ramp seen through atmosphere: every step compressed toward `haze` by t, and steps that end up closer than
 * `minDL` in Oklab L merged (a far plane keeps 2–4 tones that SURVIVE fog + palette snap, not 8 that blend).
 * Solves: "few tones per far plane" without hand-picking them per layer.
 * @param {number[]} ramp @param {number} haze @param {number} t @param {{ minDL?: number }} [o]
 * @returns {number[]} dark → light, length ≤ ramp.length
 */
export function compressTones(ramp, haze, t, o = {}) {
  const minDL = o.minDL ?? 0.045;
  /** @type {number[]} */ const out = [];
  let last = -1;
  for (const c of ramp) {
    const v = compressTone(c, haze, t), L = hexToOklab(v)[0];
    if (out.length && Math.abs(L - last) < minDL) continue;
    out.push(v); last = L;
  }
  return out;
}

/**
 * Pick `n` steps of a ramp spread around a centre step (for planes that may only carry a few tones).
 * @param {number[]} ramp @param {number} centre step index @param {number} n @param {number} [spread] steps between picks
 */
export function rampPick(ramp, centre, n, spread = 1) {
  /** @type {number[]} */ const out = [];
  const first = Math.round(centre - ((n - 1) * spread) / 2);
  for (let i = 0; i < n; i++) out.push(rampAt(ramp, first + i * spread));
  return out;
}
