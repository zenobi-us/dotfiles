// @ts-check
// paint/noise — texture FIELDS for bake painters: big shapes first, detail only where a slow gate allows it.
//
// The style's surfaces are ~70 % calm (one tone over tens of px) and ~30 % detail, and the detail comes in CLUMPS
// (stones, clods, leaves: 2–9 px forms with a lit side and a dark side) — never per-pixel noise written straight to
// colour (that is speckle; the palette snap and the light make it worse). Everything here is a pure function of world
// coordinates + seed, so a texture continues across tiles, layers bake byte-identically, and nothing allocates per call.
//
//   const g = clusterGate(x, y, seed);                    // 0 = quiet zone … 1 = detail allowed
//   const k = clumpTone(x, y, seed, { cell: 7 });         // −1 dark belly / gap, 0 body, +1 lit crown (or 0 in quiet zones)
//   pb.put(x, y, rampAt(ramp, body + (g > 0.5 ? k : 0)));
//
// SIZES. Every px default (patch, clump, course and run sizes; frequencies, which are 1 / px) is written as at
// 640 × 360 and scales with the frame the layer is baked for (core/scale.js: the ambient frame bakeScene sets, or
// `unit` in the options). The 2 px marks stay 2 px. A size you pass is px of your own buffer.

import { hash2, valueNoise, worleyInto, createCellSample } from '../core/rng.js';
import { facetCell, FACET } from './cliff.js';
import { scaleOf, unitOf } from '../core/scale.js';

/** the frame unit a sampler's px defaults scale by: `o.unit` (a k, [w, h] or a Scale) or the ambient frame's @param {any} o */
const kOf = (o) => (o.unit === undefined || o.unit === null ? unitOf() : typeof o.unit === 'number' && o.unit > 0 ? o.unit : scaleOf(o.unit).k);

/** Two-octave value noise in [0, 1] (smooth, slightly rougher than one octave). */
export const fb2 = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ seed) =>
  (valueNoise(x, y, seed) * 2 + valueNoise(x * 2.03, y * 2.03, seed + 131)) / 3;

/**
 * Value noise precomputed on a coarse grid and read bilinearly: for LOW-frequency terms evaluated per pixel over a whole
 * layer (2–6× faster than calling valueNoise per pixel). Allocates its grid once.
 * @param {number} w @param {number} h @param {number} step grid spacing in px (8–16)
 * @param {number} fx @param {number} fy frequency per px @param {number} seed
 * @returns {(x: number, y: number) => number}
 */
export function noiseGrid(w, h, step, fx, fy, seed) {
  const gw = Math.ceil(w / step) + 2, gh = Math.ceil(h / step) + 2, g = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) g[j * gw + i] = valueNoise(i * step * fx, j * step * fy, seed);
  return (x, y) => {
    let u = x / step, v = y / step;
    if (u < 0) u = 0; else if (u > gw - 2) u = gw - 2;
    if (v < 0) v = 0; else if (v > gh - 2) v = gh - 2;
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * gw + i;
    return (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + gw] * (1 - a) + g[k + gw + 1] * a) * b;
  };
}

/**
 * Where detail may appear: a slow, anisotropic field in 0..1 thresholded softly. Below `quiet` → 0 (a calm stretch of
 * one tone); above → rising to 1. Default ≈ 30 % of a surface allows detail.
 * Solves: "evenly busy" procedural texture — the eye needs rests.
 * @param {number} x @param {number} y @param {number} seed
 * @param {{ fx?: number, fy?: number, quiet?: number, unit?: any }} [o] fx/fy = frequency per px (default 0.028 / 0.045
 *   at 640 × 360, scaled: patches ~35 × 22 px there); quiet = share of the field that stays calm (default 0.62)
 */
export function clusterGate(x, y, seed, o = {}) {
  const q = o.quiet ?? 0.62, k = o.fx === undefined || o.fy === undefined ? kOf(o) : 1;
  const n = valueNoise(x * (o.fx ?? 0.028 / k), y * (o.fy ?? 0.045 / k), seed + 977);
  return n <= q ? 0 : Math.min(1, (n - q) / Math.max(0.05, (1 - q) * 0.5));
}

/** Result slot of clump() / clumpTone(): the last cell sample (f1, f2, id, dx, dy — see core/rng worleyInto). */
export const CLUMP = createCellSample();

/**
 * Clumps shaded as FORMS: cellular noise whose offset to the feature point says where in the clump a px is. Returns
 * +1 on the lit crown (upper side, toward `lightY` = −1), −1 on the belly and in the gaps between clumps, 0 on the
 * body. One clump in `paleShare` is a lighter one, one in `darkShare` a darker one (tone variety by CLUMP, not by px).
 * Solves: stones, clods, leaf clusters, cobbles, bubbles — detail that reads as small objects lit from above.
 * @param {number} x @param {number} y @param {number} seed
 * @param {{ cell?: number, aspect?: number, gap?: number, paleShare?: number, darkShare?: number, lightY?: number, unit?: any }} [o]
 *   cell = clump size in px (default 8 at 640 × 360, scaled, never under 3), aspect = width / height (default 1.4),
 *   gap = crease width 0..0.3 (default 0.14)
 * @returns {-1 | 0 | 1}
 */
export function clumpTone(x, y, seed, o = {}) {
  const cell = o.cell ?? Math.max(3, 8 * kOf(o)), asp = o.aspect ?? 1.4;
  worleyInto(CLUMP, x / (cell * asp), y / cell, seed);
  const gap = o.gap ?? 0.14, ly = o.lightY ?? -1;
  if (CLUMP.f2 - CLUMP.f1 < gap) return -1;                            // the crease between two clumps
  const dy = -CLUMP.dy * ly;                                            // > 0: px is on the lit side of its feature
  const id = CLUMP.id;
  if (id > 1 - (o.paleShare ?? 0.3)) return dy > -0.02 ? 1 : 0;         // pale clump
  if (id < (o.darkShare ?? 0.22)) return dy > 0.14 ? 0 : -1;            // dark clump
  return dy > 0.2 ? 1 : dy < -0.24 ? -1 : 0;
}

/**
 * Distance class of a px inside a mass, with the class borders WARPED by noise so tone bands never run parallel to the
 * outline (parallel bands read as "pillow shading"). Returns the index of the first bound the warped distance is under
 * (bounds.length when deeper).
 * Solves: edge band / body / deep interior zoning of terrain, trunks, walls — from a distance field (surface.dist).
 * @param {number} dist px to the nearest air @param {number} x @param {number} y @param {number} seed
 * @param {ArrayLike<number>} [bounds] default [4, 10, 19] @param {number} [warp] ± px of warp (default 3)
 */
export function warpedClass(dist, x, y, seed, bounds = DEFAULT_BOUNDS, warp = 3) {
  const last = bounds[bounds.length - 1];
  const dd = dist > last + warp + 1 ? dist : dist + (valueNoise(x * 0.09, y * 0.09, seed + 41) - 0.5) * 2 * warp;
  for (let i = 0; i < bounds.length; i++) if (dd < bounds[i]) return i;
  return bounds.length;
}
const DEFAULT_BOUNDS = Object.freeze([4, 10, 19]);

/**
 * Long, thin lenses of an alternative tone deep inside a mass (strata, grain, veins): true on the lens px.
 * @param {number} x @param {number} y @param {number} seed
 * @param {{ fx?: number, fy?: number, amount?: number, unit?: any }} [o] fx ≪ fy for horizontal strata (default 0.014 / 0.2
 *   at 640 × 360, scaled; a lens is never under 2 px thick); amount = share (0.3)
 */
export function strata(x, y, seed, o = {}) {
  const k = o.fx === undefined || o.fy === undefined ? kOf(o) : 1;
  return valueNoise(x * (o.fx ?? 0.014 / k), y * (o.fy ?? Math.min(0.5, 0.2 / k)), seed + 313) > 1 - (o.amount ?? 0.3);
}

/**
 * Long-tailed length: many short, few long (strand, drip, crack, grass blade). h = a hash in [0, 1).
 * @param {number} h @param {number} min @param {number} max @param {number} [power] default 2
 */
export const tailLen = (h, min, max, power = 2) => min + ((Math.pow(h, power) * (max - min + 1)) | 0);

/**
 * Hash in [0, 1) of an integer cell and a salt — a convenience over hash2 for per-item choices in painters.
 * @param {number} i @param {number} salt @param {number} seed
 */
export const pick01 = (i, salt, seed) => hash2(i | 0, salt | 0, seed);

// option slots reused by textureStep (no allocation per px)
const TS_NONE = Object.freeze({}), TS_GATE = { quiet: 0.62, unit: 1 }, TS_CLUMP = { cell: 7, aspect: 1.4, gap: 0.08 };

/**
 * MATERIAL TEXTURE AT THREE SCALES as one whole-step offset for a px — the texture every big surface needs:
 *   big    tone PATCHES of 40–100 px, ±`big` steps (stains, weathering, sun-bleach, damp): the mass is not one tone;
 *   mid    CLUMPS of `cell` px shaded as small forms (clumpTone), only inside clusterGate's busy zones (~30 %);
 *   small  sparse 2 px MARKS (pits, flecks, grain), −1 step, gathered in their own drifting clusters.
 * Add it to the body step you paint (rampAt(ramp, body + textureStep(x, y, seed))). On a big flat wall lit by a lamp
 * it is also what keeps the light from drawing contour rings: where the albedo steps, the palette's light bands step
 * with it, so the falloff breaks on the material instead of forming circles (light.md §13).
 *
 * The big patches FOLLOW STRUCTURE (default `align: 'rows'`): the surface is cut into courses `course` px tall, each
 * course into runs of `run` px (staggered per course), and one patch value is read per run — so a patch edge steps
 * along course lines and run ends (strata, courses, plaster coming away by blocks), never a round blob. 'cols' does
 * the same with vertical runs (boards, bark, rain-washed streaks); 'facets' reads one value per CUT FACET (cliff.js
 * facetCell: angular cells with slanted borders — cut rock, ice, crystal; `facet` = its { size, shear }); 'none' gives
 * the free round patches (soft organic matter only). The defaults are long low strata (courses of 10 px in runs of
 * 38) with lumps twice as long as tall: on ROCK give `align: 'facets'` (or paint it with cliffFace), on masonry your
 * pattern's `block`; short runs of a few px on a 6 px course read as square mottle. With `block` (the PatternCell of createMasonry / createPlanks / createPanels at this px) the patches
 * are whole blocks / boards / panels: pass it whenever the surface has a pattern.
 * `grain` stretches everything along x (> 1: strata, planks, wind-swept; < 1: vertical streaks, bark, rain-washed).
 * A pure function of world (or layer) px + seed: continues across tiles, rigid, allocation-free.
 * @param {number} x @param {number} y @param {number} seed
 * @param {{ big?: number, bigFreq?: number, mid?: number, cell?: number, gap?: number, quiet?: number, small?: number, grain?: number,
 *   align?: 'rows' | 'cols' | 'facets' | 'none', course?: number, run?: number, block?: { cx: number, cy: number }, aspect?: number,
 *   facet?: { size?: ArrayLike<number> | null, shear?: number }, unit?: any }} [o]
 *   (px sizes and the frequency are as at 640 × 360 and scale with the frame; `unit` pins it)
 *   big steps of the patches (1; 0 = off) · bigFreq per px (0.016) · mid 0/1 clumps on (1) · cell clump size px (7) ·
 *   gap crease width between clumps (0.08: lumps of a rock face; clumpTone's 0.14 reads as cobbles or masonry) ·
 *   quiet share of the surface with no clumps (0.7) · aspect of a clump, long : tall (2.1) · small density of 2 px marks (0.035 ≈ 4 % of px; 0 = off) · grain (1)
 *   · align 'rows' | 'cols' | 'facets' | 'none' ('rows') · course px (10; your pattern's course height or board width) · run px (38)
 *   · block a PatternCell: patches by whole blocks
 * @returns {number} integer step offset, −(big + 2) … big + 1
 */
export function textureStep(x, y, seed, o = TS_NONE) {
  const g = o.grain ?? 1, gx = x / g, uk = kOf(o);
  let s = 0;
  const big = o.big ?? 1;
  if (big) {
    const f = o.bigFreq ?? 0.016 / uk, al = o.align ?? 'rows', b = o.block;
    let px = gx, py = y, fx = f, fy = f;
    if (b) { px = b.cx / g; py = b.cy; fx = f * 0.7; fy = f * 1.6; }          // whole blocks, patches along the courses
    else if (al === 'facets') { facetCell(x, y, seed + 1310, o.facet ?? TS_NONE); px = FACET.cx / g; py = FACET.cy; fx = f * 1.3; fy = f * 1.3; }   // cut rock: one value per facet
    else if (al !== 'none') {
      const cols = al === 'cols', C = Math.max(2, o.course ?? Math.round(10 * uk)), R = Math.max(4, o.run ?? Math.round(38 * uk));
      const along = cols ? y : gx, across = cols ? gx : y;
      const row = Math.floor(across / C), off = hash2(row, 7, seed + 1309) * R;
      const k = Math.floor((along + off) / R);
      const ca = (k + 0.5) * R - off, cb = (row + 0.5) * C;
      if (cols) { px = cb; py = ca; fx = f * 1.6; fy = f * 0.7; } else { px = ca; py = cb; fx = f * 0.7; fy = f * 1.6; }
    }
    const n = valueNoise(px * fx, py * fy, seed + 1301) * 0.75 + valueNoise(px * fx * 2.7, py * fy * 2.7, seed + 1302) * 0.25;
    s += n > 0.63 ? big : n < 0.33 ? -big : 0;
  }
  if (o.mid ?? 1) {
    TS_GATE.quiet = o.quiet ?? 0.7; TS_GATE.unit = uk;
    if (clusterGate(gx, y, seed + 1303, TS_GATE) > 0.5) {
      TS_CLUMP.cell = o.cell ?? Math.max(3, Math.round(7 * uk)); TS_CLUMP.aspect = (o.aspect ?? 2.1) * g; TS_CLUMP.gap = o.gap ?? 0.08;
      s += clumpTone(x, y, seed + 1304, TS_CLUMP);
    }
  }
  const small = o.small ?? 0.035;
  if (small > 0) {
    // 2×1 dabs, and a 2×2 one where its block says so; denser where a slow field says so
    const sq = hash2(x >> 1, y >> 1, seed + 1305) < 0.3;
    const id = sq ? hash2(x >> 1, y >> 1, seed + 1307) : hash2(x >> 1, y, seed + 1308);
    if (id < small * (0.4 + 1.6 * valueNoise((gx * 0.045) / uk, (y * 0.045) / uk, seed + 1306))) s -= 1;
  }
  return s;
}
