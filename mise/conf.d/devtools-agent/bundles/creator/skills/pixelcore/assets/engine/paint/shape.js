// @ts-check
// paint/shape — generic SHAPE techniques the other kit modules do not cover: tapered-blade fans, scalloped silhouette
// edges, masses of small marks, coatings that break away block by block, and text stamped into a baked layer.
// Content-free: every brush takes your colours / tone indices and a seed.
//
//   bladeFan(pb, x, y, { n: 7, len: 30, width: 4, spread: 1.6, ramp, body: 3, seed })   tapered blades from one root
//   scallopLine(P, { base: 0.55, rMin: 6, rMax: 14, tone: 2, lit: 3, seed })            overlapping-disc silhouette edge
//   markMass(pb, mask, { w, h, ramp, body: 3, mark: [3, 2], minDist: 2.2, seed })         small marks filling a mask
//   blockBreak(x, y, { cell: [16, 8], coverage: 0.5, seed })                             coating that breaks by blocks
//   (lettering baked into a layer: stampText in ui/font.js)
//
// Why these: soft noise masses (puffMass / crownBand) read as BUBBLES when the subject is made of many small parts with
// edges (leaves, feathers, scales, shingles, crowds of small things); a smooth noise threshold makes a coating's edge
// a contour-map squiggle, while real coatings fail along the joints of what is underneath.
//
// SIZES: px defaults are written as at 640 × 360 and scale with the frame the buffer is baked for (core/scale.js;
// `unit` pins it); a mark, a lit edge and a blade's tip are whole px at any size. A size you pass is px of your buffer.

import { hash2, valueNoise } from '../core/rng.js';
import { scaleOf, unitOf } from '../core/scale.js';
import { rampAt } from './tone.js';
import { clumpTone, clusterGate } from './noise.js';
import { scatter } from './scatter.js';

/** @typedef {import('../gfx/pixelbuf.js').PixelBuf} PixelBuf */
/** @typedef {import('./plate.js').Plate} Plate */

/**
 * A fan of tapered BLADES from one root (x, y): outer blades first so inner ones overlap them, each a curved taper
 * ending in a 2 px tip; the half of each blade toward the light one ramp step up, an optional midline one step up.
 * Solves: strap-leaf plants, grass tufts, palm / fern crowns (n large, spread wide), feathers, flames, splashes, crests,
 * spikes, sun rays as solid shapes — any radiating group of pointed parts.
 * @param {PixelBuf} pb
 * @param {number} x @param {number} y root (the blades start here)
 * @param {{ n?: number, len?: number | [number, number], width?: number, spread?: number, dir?: number, droop?: number,
 *           ramp: number[], body?: number, lightX?: number, midline?: boolean, seed?: number, unit?: any }} o
 *   n blades (7) · len px or [min, max] (30, scaled) · width at the base px (4, scaled) · spread: total fan angle in radians (1.6) ·
 *   dir: centre direction in radians (−π/2 = up) · droop: px the tips sag per unit length² (0.35; 0 = straight) ·
 *   body: ramp step of the blade body (2) · lightX −1 light from the left
 */
export function bladeFan(pb, x, y, o) {
  const n = Math.max(1, o.n ?? 7), seed = o.seed ?? 0, dir = o.dir ?? -Math.PI / 2, spread = o.spread ?? 1.6;
  const S = scaleOf(o.unit ?? pb);
  const lens = Array.isArray(o.len) ? o.len : [o.len ?? S.px(30), o.len ?? S.px(30)], w0 = o.width ?? S.px(4, 2), droop = o.droop ?? 0.35;
  const ramp = o.ramp, body = o.body ?? 2, lx = o.lightX ?? -1;
  const cBody = rampAt(ramp, body), cLit = rampAt(ramp, body + 1), cDark = rampAt(ramp, body - 1);
  // order: outermost first, alternating sides, so the middle blades lie on top
  for (let r = 0; r < n; r++) {
    const k = r % 2 === 0 ? (r >> 1) : n - 1 - (r >> 1);
    const t = n === 1 ? 0.5 : k / (n - 1);
    const a = dir + (t - 0.5) * spread + (hash2(k, 1, seed) - 0.5) * (spread / n) * 0.6;
    const L = lens[0] + (lens[1] - lens[0]) * hash2(k, 2, seed);
    const ca = Math.cos(a), sa = Math.sin(a), nx = -sa, ny = ca;
    const steps = Math.max(2, Math.ceil(L));
    for (let s = 0; s <= steps; s++) {
      const u = s / steps, along = u * L;
      const sag = droop * along * along / Math.max(1, L) * Math.abs(ca);           // tips bend down by their reach
      const cx = x + ca * along, cy = y + sa * along + sag;
      const half = Math.max(u > 0.9 ? 0.5 : 1, w0 * 0.5 * (1 - u * u * 0.85));      // ends in a ≥ 1–2 px tip
      for (let q = -Math.ceil(half); q <= Math.ceil(half); q++) {
        if (Math.abs(q) > half) continue;
        const px = Math.round(cx + nx * q), py = Math.round(cy + ny * q);
        const side = q * nx * lx > 0 ? 1 : q === 0 ? 0 : -1;                      // toward the light → lit half
        const c = o.midline && q === 0 && u < 0.85 ? cLit : side > 0 ? cLit : side < 0 && u < 0.15 ? cDark : cBody;
        pb.put(px, py, c);
      }
    }
  }
}

/**
 * SCALLOPED silhouette: overlapping discs along x whose tops form the edge, filled down to the bottom of the plate;
 * optional lit cap on the upper arc toward the light. Reads as a tree line, hedge, cloud top, crowd, rubble crest,
 * foam — anything whose edge is made of many round parts (a ridgeline at those frequencies gives a sawtooth instead).
 * @param {Plate} P
 * @param {{ base: number, tone: number, seed: number, amp?: number, rMin?: number, rMax?: number, gap?: number,
 *           lit?: number, litW?: number, lightX?: number, x0?: number, x1?: number }} o
 *   base: fraction of the plate height where the disc centres sit (top = 0) · amp: ± fraction the centres wander (0.06)
 *   · rMin / rMax px (5 / 12) · gap: spacing as a share of the radius (0.9) · lit: tone of a cap litW px thick (2)
 * @returns {Int16Array} the top y per column (−1 = none)
 */
export function scallopLine(P, o) {
  const S = scaleOf(/** @type {any} */ (o).unit ?? P);
  const W = P.w, H = P.h, seed = o.seed, rMin = o.rMin ?? S.px(5, 2), rMax = Math.max(rMin, o.rMax ?? S.px(12));
  const x0 = Math.max(0, o.x0 ?? 0), x1 = Math.min(W - 1, o.x1 ?? W - 1), lx = o.lightX ?? -1, litW = o.litW ?? 2;
  const top = new Int16Array(W).fill(-1);
  let i = 0;
  for (let cx = x0 - rMax; cx <= x1 + rMax; i++) {
    const r = rMin + (rMax - rMin) * hash2(i, 11, seed);
    const cy = H * (o.base + (o.amp ?? 0.06) * (valueNoise((cx * 0.01) / S.k, 0.5, seed) * 2 - 1)) + (hash2(i, 12, seed) - 0.5) * r * 0.6;
    for (let x = Math.max(x0, Math.floor(cx - r)); x <= Math.min(x1, Math.ceil(cx + r)); x++) {
      const dx = x - cx, h = Math.sqrt(Math.max(0, r * r - dx * dx)), y = Math.round(cy - h);
      if (y >= H) continue;
      const above = top[x] < 0 || y <= top[x];                  // this disc is the outline here (a lower one stays body)
      if (above) top[x] = Math.max(0, y);
      P.vspan(x, Math.max(0, y), H - 1, o.tone);
      if (o.lit && above && dx * lx > -r * 0.2 && h > r * 0.35) P.vspan(x, Math.max(0, y), y + litW - 1, o.lit);
    }
    cx += r * (o.gap ?? 0.9) * (0.8 + 0.4 * hash2(i, 13, seed));
  }
  return top;
}

/**
 * A MASS of small marks (leaves, scales, pebbles, shingles, sequins, a crowd at distance) filling a mask: a dark gap
 * fill first, then marks of `mark` px at a minimum spacing, each mark's tone from clumpTone (lit crowns, dark creases)
 * gated by clusterGate (calm stretches between busy ones). Reads as many small parts with forms and rests.
 * @param {PixelBuf} pb
 * @param {(x: number, y: number) => boolean} mask inside?
 * @param {{ x?: number, y?: number, w: number, h: number, ramp: number[], body?: number, gapStep?: number,
 *           mark?: [number, number], minDist?: number, density?: number, seed?: number, cell?: number, unit?: any }} o
 *   body: ramp step of a mark (2) · gapStep: ramp step of the fill behind the marks (body − 2; −1 = no fill) ·
 *   mark: [w, h] px (3 × 2: the smallest legible mark, never scaled) · minDist px (2.2) · cell: clump size px (10, scaled)
 */
export function markMass(pb, mask, o) {
  const x0 = o.x ?? 0, y0 = o.y ?? 0, seed = o.seed ?? 0, body = o.body ?? 2, ramp = o.ramp;
  const gs = o.gapStep ?? body - 2, mw = (o.mark ?? [3, 2])[0], mh = (o.mark ?? [3, 2])[1];
  if (gs >= 0) {
    const cg = rampAt(ramp, gs);
    for (let y = y0; y < y0 + o.h; y++) for (let x = x0; x < x0 + o.w; x++) if (mask(x, y)) pb.put(x, y, cg);
  }
  const pts = scatter({ x: x0, y: y0, w: o.w, h: o.h, minDist: o.minDist ?? 2.2, density: o.density ?? 1, seed, mask: (x, y) => (mask(x | 0, y | 0) ? 1 : 0) });
  const copt = { cell: o.cell ?? scaleOf(o.unit ?? pb).px(10, 4), gap: 0.08 };
  for (let k = 0; k < pts.length; k += 2) {
    const px = Math.round(pts[k]), py = Math.round(pts[k + 1]);
    const g = clusterGate(px, py, seed), ct = clumpTone(px, py, seed, copt);
    const step = body + (g > 0.3 || ct !== 0 ? ct : 0) + (hash2(px, py, seed + 5) < 0.12 ? 1 : 0);
    const c = rampAt(ramp, step), tilt = hash2(px, py, seed + 6) < 0.5 ? 0 : 1;
    for (let j = 0; j < mh; j++) for (let i = 0; i < mw; i++) {
      const x = px + i - (mw >> 1) + (j === 0 ? 0 : tilt), y = py + j - (mh >> 1);
      if (mask(x, y)) pb.put(x, y, c);
    }
  }
}

/**
 * Does the COATING survive at (x, y)? A coating (plaster, paint, render, growth, snow, enamel) that fails block by block:
 * the decision is made per cell of an underlying grid (running bond: every other row shifted half a cell), from a slow
 * noise field plus a per-cell jitter, so the broken edge steps along the joints instead of drawing a contour squiggle.
 * @param {number} x @param {number} y
 * @param {{ cell?: [number, number], coverage?: number, seed?: number, bond?: boolean, scale?: number, jitter?: number }} [o]
 *   cell [w, h] px (16 × 8 at 640 × 360, scaled with the ambient frame) · coverage 0..1 share that survives (0.5) · scale: noise feature size in cells (4) ·
 *   jitter: per-cell randomness 0..0.3 (0.07)
 */
export function blockBreak(x, y, o = {}) {
  const uk = o.cell ? 1 : unitOf(), cw = o.cell ? o.cell[0] : Math.max(4, Math.round(16 * uk)), ch = o.cell ? o.cell[1] : Math.max(2, Math.round(8 * uk)), seed = o.seed ?? 0, sc = o.scale ?? 4;
  const row = Math.floor(y / ch), col = Math.floor((x + ((o.bond ?? true) && row & 1 ? cw / 2 : 0)) / cw);
  const n = valueNoise(col / sc, row / (sc * 0.6), seed + 41) + (hash2(col, row, seed + 42) - 0.5) * 2 * (o.jitter ?? 0.07);
  return n < (o.coverage ?? 0.5);
}
