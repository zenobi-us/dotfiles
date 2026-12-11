// @ts-check
// paint/scatter — PLACEMENT: where small things go (stones, tufts, lamps, windows, debris, stars, props).
// Deterministic dart-throwing on a grid with a minimum spacing, weighted by a density mask, plus clustering so things
// come in groups with empty stretches between (an even sprinkle reads as procedural). Allocates its result arrays
// once per call (bake / scene-build time, not per frame).
//
//   const pts = scatter({ x: 0, y: 0, w: 640, h: 40, minDist: 12, density: 0.6, seed,
//                         mask: (x, y) => clusterMask(x, y, seed) });      // Float32Array [x0, y0, x1, y1, …]
//   for (let i = 0; i < pts.length; i += 2) paintTuft(pts[i], pts[i + 1]);
//   const onTops = scatterRuns(ctx.surface.tops, { minDist: 20, density: 0.5, seed });   // along walkable tops

import { hash2, valueNoise } from '../core/rng.js';

/**
 * Points in a rect with a minimum spacing (Poisson-disc-like: jittered grid candidates, each accepted only if no
 * accepted point lies within `minDist`; acceptance chance = density × mask(x, y)). Same inputs → same points.
 * @param {{ x?: number, y?: number, w: number, h: number, minDist: number, density?: number, seed?: number,
 *           mask?: (x: number, y: number) => number, max?: number, tries?: number }} o
 *   density 0..1 (1 = as packed as the spacing allows; the count scales with it) · mask → 0..1 per candidate · max = cap
 *   on the count ·
 *   tries = candidates per grid cell (2)
 * @returns {Float32Array} x, y pairs (in scan order of the candidates)
 */
export function scatter(o) {
  const x0 = o.x ?? 0, y0 = o.y ?? 0, W = o.w, H = o.h, d = Math.max(1, o.minDist), seed = o.seed ?? 0;
  const dens = o.density ?? 1, mask = o.mask, max = o.max ?? Infinity, tries = o.tries ?? 2;
  const cs = d / Math.SQRT2, gw = Math.max(1, Math.ceil(W / cs)), gh = Math.max(1, Math.ceil(H / cs));
  const grid = new Int32Array(gw * gh).fill(-1);
  /** @type {number[]} */ const all = [];                             // every point that claimed its spacing
  /** @type {number[]} */ const out = [];                             // the ones kept (density × mask)
  const d2 = d * d;
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      for (let t = 0; t < tries; t++) {
        if (out.length / 2 >= max) return Float32Array.from(out);
        const px = (gx + hash2(gx * 3 + t, gy, seed + 11)) * cs, py = (gy + hash2(gx, gy * 3 + t, seed + 13)) * cs;
        if (px >= W || py >= H) continue;
        const wx = x0 + px, wy = y0 + py;
        const p = dens * (mask ? mask(wx, wy) : 1);
        let ok = true;
        const cx = (px / cs) | 0, cy = (py / cs) | 0;
        for (let j = Math.max(0, cy - 2); ok && j <= Math.min(gh - 1, cy + 2); j++) {
          for (let i = Math.max(0, cx - 2); i <= Math.min(gw - 1, cx + 2); i++) {
            const q = grid[j * gw + i];
            if (q < 0) continue;
            const ddx = all[q] - wx, ddy = all[q + 1] - wy;
            if (ddx * ddx + ddy * ddy < d2) { ok = false; break; }
          }
        }
        if (!ok || grid[cy * gw + cx] >= 0) continue;
        // the point claims its spacing whether it is kept or not, so the kept count scales with density × mask
        grid[cy * gw + cx] = all.length;
        all.push(wx, wy);
        if (p > 0 && hash2(gx + t * 7919, gy, seed + 17) < p) out.push(wx, wy);
      }
    }
  }
  return Float32Array.from(out);
}

/**
 * Cluster mask in 0..1: a slow field thresholded so about `share` of the area is populated, with soft edges.
 * Feed scatter's `mask` with it to get groups and empty stretches. @param {number} x @param {number} y @param {number} seed
 * @param {{ scale?: number, share?: number }} [o] scale = frequency per px (0.012: groups ~80 px), share (0.45)
 */
export function clusterMask(x, y, seed, o = {}) {
  const n = valueNoise(x * (o.scale ?? 0.012), y * (o.scale ?? 0.012) * 0.7, seed + 401);
  const thr = 1 - (o.share ?? 0.45);
  return n <= thr - 0.08 ? 0 : n >= thr + 0.08 ? 1 : (n - thr + 0.08) / 0.16;
}

/**
 * Points along surface runs (tops / undersides / walls of ctx.surface, or any [{ x, y, len }]): spaced ≥ minDist
 * along each run, `margin` px kept clear at the run ends, weighted by density × mask. For walls (`side` present) the
 * run goes DOWN from (x, y); otherwise along x.
 * @param {Array<{ x: number, y: number, len: number, side?: number }>} runs
 * @param {{ minDist: number, density?: number, seed?: number, margin?: number, mask?: (x: number, y: number) => number }} o
 * @returns {Float32Array} x, y pairs (y = the run's edge row)
 */
export function scatterRuns(runs, o) {
  const d = Math.max(1, o.minDist), dens = o.density ?? 1, seed = o.seed ?? 0, m = o.margin ?? 2;
  /** @type {number[]} */ const out = [];
  for (const r of runs) {
    const vertical = r.side !== undefined;
    let next = m;
    for (let s = m; s < r.len - m; s++) {
      if (s < next) continue;
      const x = vertical ? r.x : r.x + s, y = vertical ? r.y + s : r.y;
      const p = dens * (o.mask ? o.mask(x, y) : 1);
      // a candidate every px once the spacing is clear; accepted spacing jitters to 1–1.6 × minDist (no ruled cadence)
      if (hash2(x, y, seed + 23) < p * 0.35) { out.push(x, y); next = s + d * (1 + 0.6 * hash2(y, x, seed + 29)); }
    }
  }
  return Float32Array.from(out);
}

/**
 * VARIATION for many things built from ONE recipe (trees, rocks, houses, lamps, crates): `n` parameter sets drawn
 * from `spec`, each chosen (best of `tries` seeded candidates) to differ as much as possible from the `window`
 * instances before it, so neighbours never share a silhouette and no two read as clones. A numeric knob [min, max]
 * (or [min, max, 'int']) is drawn in that range; a list of options (['young', 'old', 'dead']) never repeats three
 * times in a row. Vary SILHOUETTE knobs first (height, lean, crown width, tier count, gaps, a dead limb), colour last.
 * Same inputs → same sets. Bake-time (allocates its result).
 * @param {number} n
 * @param {Record<string, any[]>} spec knob name → [min, max] | [min, max, 'int'] | [option, option, …]
 * @param {{ seed?: number, tries?: number, window?: number }} [o] tries (10) · window: how many previous instances it
 *   must differ from (3)
 * @returns {Array<Record<string, any>>} one object per instance (`i`: its index, plus every knob)
 */
export function varySet(n, spec, o = {}) {
  const seed = o.seed ?? 0, tries = Math.max(1, o.tries ?? 10), win = Math.max(1, o.window ?? 3);
  const keys = Object.keys(spec);
  const isNum = keys.map((k) => typeof spec[k][0] === 'number' && typeof spec[k][1] === 'number' && (spec[k].length === 2 || spec[k][2] === 'int'));
  /** @type {number[][]} */ const norm = [];
  /** @type {Array<Record<string, any>>} */ const out = [];
  for (let i = 0; i < n; i++) {
    let best = -1, bestU = /** @type {number[]} */ ([]);
    for (let c = 0; c < tries; c++) {
      const u = keys.map((_, k) => hash2(i * 131 + c, k * 17 + 3, seed));
      // options: no three equal in a row
      let ok = true;
      keys.forEach((key, k) => {
        if (isNum[k] || i < 2) return;
        const m = spec[key].length, pick = Math.min(m - 1, Math.floor(u[k] * m));
        if (pick === Math.min(m - 1, Math.floor(norm[i - 1][k] * m)) && pick === Math.min(m - 1, Math.floor(norm[i - 2][k] * m))) ok = false;
      });
      let dmin = 1e9;
      for (let j = Math.max(0, i - win); j < i; j++) {
        let d = 0;
        for (let k = 0; k < keys.length; k++) {
          const a = isNum[k] ? u[k] : Math.floor(u[k] * spec[keys[k]].length), b = isNum[k] ? norm[j][k] : Math.floor(norm[j][k] * spec[keys[k]].length);
          d += isNum[k] ? (a - b) * (a - b) : a === b ? 0 : 0.25;
        }
        dmin = Math.min(dmin, d);
      }
      const score = (ok ? 1 : 0) * 10 + Math.min(dmin, 9);
      if (score > best) { best = score; bestU = u; }
    }
    norm.push(bestU);
    /** @type {Record<string, any>} */ const r = { i };
    keys.forEach((key, k) => {
      const s = spec[key], u = bestU[k];
      if (isNum[k]) { const v = s[0] + (s[1] - s[0]) * u; r[key] = s[2] === 'int' ? Math.min(s[1], Math.floor(s[0] + (s[1] - s[0] + 1) * u)) : v; }
      else r[key] = s[Math.min(s.length - 1, Math.floor(u * s.length))];
    });
    out.push(r);
  }
  return out;
}

const SS_F = { u: 0, v: 0, du: 1, dv: 1, nx: 0, ny: 0, dz: 0, k: 1, ux: 1, uy: 0, vx: 0, vy: 1 };
const SS_OUT = new Float32Array(3);

/**
 * Points scattered ON A SURFACE: spaced by `minDist` in the surface's OWN coordinates (the form's u, v), then carried to
 * the picture by the form, so on a plane that runs to a horizon they crowd and shrink with distance, and on a round
 * form they crowd toward the limb. Each point comes with `k`, the drawn size of a unit there (1 at the form's origin
 * … 0 at a horizon): scale what you place by it. Rows are ordered FAR → NEAR (small k first), so painting them in
 * order overlaps correctly. Deterministic.
 * @param {{ at: (x: number, y: number, F: any) => boolean, to?: (u: number, v: number, out: Float32Array) => boolean }} form
 *   a Form with `to` (form-frame.js)
 * @param {{ x: number, y: number, w: number, h: number, m: Uint8Array }} shape where points may land (form-shape.js)
 * @param {{ minDist: number, density?: number, seed?: number, max?: number, minK?: number,
 *   mask?: (u: number, v: number) => number }} o minDist in SURFACE px · density 0..1 (1) · max points ·
 *   minK: drop points drawn smaller than this (0.05) · mask(u, v) → 0..1 chance
 * @returns {Float32Array} rows of five: x, y, k, u, v
 */
export function scatterSurface(form, shape, o) {
  if (!form.to) throw new Error('scatterSurface: the form has no `to` (surface point → px); use a flat, plane or round form');
  // the surface box the shape covers: sample the shape's px through the form
  let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
  const step = Math.max(1, Math.floor(Math.min(shape.w, shape.h) / 48));
  for (let j = 0; j < shape.h; j += step) for (let i = 0; i < shape.w; i += step) {
    if (!shape.m[j * shape.w + i] || !form.at(shape.x + i, shape.y + j, SS_F)) continue;
    if (SS_F.u < u0) u0 = SS_F.u; if (SS_F.u > u1) u1 = SS_F.u; if (SS_F.v < v0) v0 = SS_F.v; if (SS_F.v > v1) v1 = SS_F.v;
  }
  if (!(u1 > u0) || !(v1 > v0)) return new Float32Array(0);
  const d = Math.max(1, o.minDist), minK = o.minK ?? 0.05;
  // a surface that runs far into the depth is huge in its own px: cap the candidate grid, keeping the spacing
  const CAP = 1 << 20, cs = d / Math.SQRT2;
  let w = u1 - u0 + d, h = v1 - v0 + d;
  if ((w / cs) * (h / cs) > CAP) { const f = Math.sqrt(CAP / ((w / cs) * (h / cs))); if (h > w) { v0 = v1 - h * f; h *= f; } else w *= f; }
  const pts = scatter({ x: u0 - d / 2, y: v0 - d / 2, w, h, minDist: d, density: o.density ?? 1, seed: o.seed ?? 0, mask: o.mask });
  /** @type {number[]} */ const rows = [];
  for (let i = 0; i < pts.length; i += 2) {
    if (!form.to(pts[i], pts[i + 1], SS_OUT)) continue;
    const x = Math.floor(SS_OUT[0]), y = Math.floor(SS_OUT[1]), k = SS_OUT[2];
    if (!(k >= minK)) continue;
    const a = x - shape.x, b = y - shape.y;
    if (a < 0 || b < 0 || a >= shape.w || b >= shape.h || !shape.m[b * shape.w + a]) continue;
    rows.push(x, y, k, pts[i], pts[i + 1]);
  }
  const n = rows.length / 5, order = new Uint32Array(n);
  for (let i = 0; i < n; i++) order[i] = i;
  order.sort((p, q) => rows[p * 5 + 2] - rows[q * 5 + 2] || rows[p * 5 + 1] - rows[q * 5 + 1] || rows[p * 5] - rows[q * 5]);
  const max = Math.min(n, o.max ?? Infinity), out = new Float32Array(max * 5);
  // with a cap, keep the NEAREST points (the ones that read), still far → near
  for (let i = 0; i < max; i++) { const s = order[n - max + i] * 5; for (let c = 0; c < 5; c++) out[i * 5 + c] = rows[s + c]; }
  return out;
}
