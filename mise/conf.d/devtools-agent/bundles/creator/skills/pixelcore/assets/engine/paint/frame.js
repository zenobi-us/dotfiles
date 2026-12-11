// @ts-check
// paint/frame — FRAMING MASSES: the near silhouettes at the edges of a picture (rock, built members, railings,
// foliage), as SHAPED forms with facets / parts / gaps that the engine's light can model, never as round noise blobs
// or a flat band of ink.
//
//   frameRock(pb, { x, y, w, h, from: 'bottom', n: 7, ramp, body: 1, seed })         faceted rock / rubble / root mass
//   frameMember(pb, x0, y0, x1, y1, width, { ramp, body: 1, joints: 0, seed })       beam, post, girder, plank, pipe run
//   frameRail(pb, { x0, x1, y, h, ramp, gap: 36, seed })                              posts + rails + balusters
//   frameLeaves(pb, { x, y, dir: [0.2, 1], reach: 90, ramp, body: 1, seed })          a branch of pointed-leaf clusters
//
// Each part gets its own NORMAL (a rock facet, a member's lips, a leaf facing out of its cluster), so the key light
// models it on a lit framing layer (z 0.18–0.28, between the flat framing band and the play band: references/
// scenes.md §8.10). Tone steps here are MATERIAL (a facet or a board one step lighter), never light. Use the darkest
// 2–3 steps of a ramp: framing ink is the darkest value plane.
// Deterministic: a function of the arguments and seed. Bake-time only (allocates small arrays).

import { hash2 } from '../core/rng.js';
import { scaleOf } from '../core/scale.js';

/** the Scale a painter's px defaults go through: `o.unit` (a k, [w, h] or a Scale), the buffer's own view, or the
 *  ambient frame (core/scale.js). Defaults are written as at 640 × 360; a size you pass is px of your own buffer.
 *  @param {any} pb @param {any} o */
const SC = (pb, o) => scaleOf(o && o.unit !== undefined && o.unit !== null ? o.unit : pb);
import { rampAt } from './tone.js';

/** unlit option of every painter here: the brush's material becomes the unlit row; returns the id to restore
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @returns {number} */
function unlitOn(pb) { const m = pb.matId | 0; pb.brush({ mat: UNLIT }); return m; }
const UNLIT = Object.freeze({ unlit: true });

/** @typedef {import('../gfx/pixelbuf.js').PixelBuf} PixelBuf */

/** map a local point (u along the base, v away from it) to buffer px for a mass growing FROM an edge */
function toBuf(/** @type {string} */ from, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ u, /** @type {number} */ v) {
  return from === 'top' ? [x + u, y + v] : from === 'left' ? [x + v, y + u] : from === 'right' ? [x - v, y + u] : [x + u, y - v];
}

/** even-odd point-in-polygon on flat [x0, y0, x1, y1, …] */
function inside(/** @type {number[]} */ P, /** @type {number} */ px, /** @type {number} */ py) {
  let c = false;
  for (let i = 0, n = P.length >> 1, j = n - 1; i < n; j = i++) {
    const ay = P[i * 2 + 1], by = P[j * 2 + 1];
    if ((ay > py) !== (by > py) && px < P[i * 2] + ((py - ay) / (by - ay)) * (P[j * 2] - P[i * 2])) c = !c;
  }
  return c;
}

/** distance from (px, py) to segment a–b */
function segDist(/** @type {number} */ px, /** @type {number} */ py, /** @type {number} */ ax, /** @type {number} */ ay, /** @type {number} */ bx, /** @type {number} */ by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/**
 * A FACETED rock mass standing on (or hanging from, or growing out of) a frame edge: an outline of `n` straight
 * edges with chipped notches, split into flat facets fanned from a peak; each facet faces outward (its own normal,
 * `tilt` strong), so a key from above lights the upper facets and leaves the lower ones in shade, facet by facet.
 * Some facets are a material step lighter or darker; thin creases (1 px, one step darker) run along a few seams.
 * Overlap several (2–4, the nearer one last, a z a few bytes nearer) for a pile; vary n, lean and w : h.
 * Solves: boulders, rubble heaps, rock spurs and overhangs at the frame edge, broken masonry chunks, root plates.
 * @param {PixelBuf} pb the framing layer (its brush z / occ are used; normals are set per facet)
 * @param {{ x: number, y: number, w: number, h: number, from?: 'bottom'|'top'|'left'|'right', n?: number,
 *           lean?: number, tilt?: number, chip?: number, crease?: number, ramp: ArrayLike<number>, body?: number,
 *           vary?: number, seed?: number }} o
 *   x, y: the middle of the base ON the edge it grows from (bottom: the base line; top: the hanging line; left /
 *   right: the edge column) · w across the base, h out from it (px) · n outline edges over the top (7; 4–12) ·
 *   lean −1..1 shifts the peak sideways (0) · tilt 0..1 facet normal strength (0.75) · chip 0..1 share of edges
 *   with a notch (0.35) · crease 0..1 share of seams drawn (0.5) · body ramp step (1) · vary share of facets a step
 *   up / down (0.4)
 * @returns {[number, number, number, number]} bounding box x0, y0, x1, y1 in buffer px
 */
export function frameRock(pb, o) {
  // unlit: true = the px keep their albedo as the final tone (gfx/material.js): no light washes them, no toe lifts them
  const _um = o && /** @type {any} */ (o).unlit ? unlitOn(pb) : -1;
  try {
  const from = o.from ?? 'bottom', n = Math.max(3, Math.min(14, o.n ?? 7)), seed = o.seed ?? 0;
  const hw = o.w / 2, H = o.h, lean = o.lean ?? 0, tilt = o.tilt ?? 0.75, chip = o.chip ?? 0.35;
  const crease = o.crease ?? 0.5, body = o.body ?? 1, vary = o.vary ?? 0.4, ramp = o.ramp;
  // outline in local (u, v): the base corners, then n − 1 vertices over the top; jittered radius, peak leaned
  /** @type {number[]} */ const L = [-hw, 0];
  for (let k = 1; k < n; k++) {
    const t = k / n, a = Math.PI * (1 - t) + (hash2(k, 1, seed) - 0.5) * (Math.PI / n) * 0.7;
    const r = 0.74 + 0.3 * hash2(k, 2, seed), sk = Math.sin(a);
    L.push(Math.cos(a) * hw * r + lean * hw * 0.5 * sk, sk * H * r * (0.86 + 0.14 * sk));
  }
  L.push(hw, 0);
  // notches: a vertex pushed inward between two outline vertices (silhouette breaks, never a smooth curve)
  /** @type {number[]} */ const O = [];
  const m = L.length >> 1;
  for (let k = 0; k < m; k++) {
    O.push(L[k * 2], L[k * 2 + 1]);
    if (k + 1 < m && k > 0 && k + 1 < m - 1 && hash2(k, 3, seed) < chip) {
      const ax = L[k * 2], ay = L[k * 2 + 1], bx = L[k * 2 + 2], by = L[k * 2 + 3], f = 0.35 + 0.3 * hash2(k, 4, seed);
      const mx = ax + (bx - ax) * f, my = ay + (by - ay) * f, len = Math.hypot(mx, my - H * 0.35) || 1;
      const d = Math.min(6, 2 + 0.08 * Math.hypot(bx - ax, by - ay));
      O.push(mx - (mx / len) * d, my - ((my - H * 0.35) / len) * d);
    }
  }
  // peak (fan point) and the facet seams' angles round it
  const Fu = lean * hw * 0.45 + (hash2(9, 5, seed) - 0.5) * hw * 0.2, Fv = H * (0.42 + 0.12 * hash2(9, 6, seed));
  const nv = O.length >> 1;
  /** @type {number[]} */ const B = [];
  for (let k = 0; k < nv; k++) { const p = toBuf(from, o.x, o.y, O[k * 2], O[k * 2 + 1]); B.push(p[0], p[1]); }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let k = 0; k < nv; k++) {
    x0 = Math.min(x0, B[k * 2]); x1 = Math.max(x1, B[k * 2]); y0 = Math.min(y0, B[k * 2 + 1]); y1 = Math.max(y1, B[k * 2 + 1]);
  }
  x0 = Math.floor(x0); y0 = Math.floor(y0); x1 = Math.ceil(x1); y1 = Math.ceil(y1);
  const F = toBuf(from, o.x, o.y, Fu, Fv);
  // per facet: its outward normal in BUFFER space and its material step
  const fnx = new Float64Array(nv), fny = new Float64Array(nv), fst = new Int8Array(nv);
  for (let k = 0; k < nv; k++) {
    const j = (k + 1) % nv;
    const ex = B[j * 2] - B[k * 2], ey = B[j * 2 + 1] - B[k * 2 + 1], el = Math.hypot(ex, ey) || 1;
    let nx = ey / el, ny = -ex / el;
    const mx = (B[k * 2] + B[j * 2]) / 2 - F[0], my = (B[k * 2 + 1] + B[j * 2 + 1]) / 2 - F[1];
    if (nx * mx + ny * my < 0) { nx = -nx; ny = -ny; }
    fnx[k] = nx * tilt; fny[k] = ny * tilt;
    const h = hash2(k, 7, seed);
    fst[k] = h < vary * 0.6 ? 1 : h < vary ? -1 : 0;
  }
  const base = nv - 1;                         // the edge back along the base: it faces the camera, flat
  fnx[base] = 0; fny[base] = 0;
  // seams drawn as creases (the shade side of a few facet borders)
  const seam = new Uint8Array(nv);
  for (let k = 1; k < nv - 1; k++) seam[k] = hash2(k, 8, seed) < crease ? 1 : 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + 0.5, py = y + 0.5;
    if (!inside(B, px, py)) continue;
    // facet = the fan triangle (peak, vertex k, vertex k + 1) that holds this px; a px in none (a notch that is
    // not star-shaped from the peak) takes the nearest edge
    let f = -1, best = Infinity;
    for (let k = 0; k < nv; k++) {
      const j = (k + 1) % nv, ax = B[k * 2], ay = B[k * 2 + 1], bx = B[j * 2], by = B[j * 2 + 1];
      const s1 = (ax - F[0]) * (py - F[1]) - (ay - F[1]) * (px - F[0]);
      const s2 = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
      const s3 = (F[0] - bx) * (py - by) - (F[1] - by) * (px - bx);
      if ((s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0)) { f = k; break; }
      const dd = segDist(px, py, ax, ay, bx, by);
      if (dd < best) { best = dd; f = -2 - k; }
    }
    if (f < -1) f = -2 - f;
    let step = body + fst[f];
    if (f !== base) {
      for (let k = Math.max(1, f); k <= Math.min(nv - 2, f + 1); k++) {
        if (seam[k] && segDist(px, py, F[0], F[1], B[k * 2], B[k * 2 + 1]) < 0.75) { step = body - 1; break; }
      }
    }
    pb.brush({ nx: fnx[f], ny: fny[f] }).put(x, y, rampAt(ramp, step));
  }
  pb.brush({ nx: 0, ny: 0 });
  return [x0, y0, x1, y1];
  } finally { if (_um >= 0) pb.matId = _um; }
}

/**
 * One straight built MEMBER from (x0, y0) to (x1, y1), `width` px across, ends cut square: a beam, post, girder,
 * plank, rail, strut or pipe run. Its two long edges are LIPS (`lip` px) whose normals face out of the member, so a
 * key from above lights the top lip and leaves the underside lip dark; the face between faces the camera. `joints`
 * > 0 cuts it into boards / segments (a 1 px seam one step darker every `joints` px, ± jitter) whose material steps
 * drift by whole steps; `bolts` > 0 adds 2 × 2 heads every `bolts` px on the face.
 * Compose posts, lintels, braces, trusses, scaffolds and railings from several members.
 * @param {PixelBuf} pb
 * @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 @param {number} width px
 * @param {{ ramp: ArrayLike<number>, body?: number, lip?: number, tilt?: number, joints?: number, bolts?: number,
 *           vary?: number, seed?: number }} o
 *   body ramp step (1) · lip px per side (1; 2 on members ≥ 10 px) · tilt lip normal strength (0.8) · joints px (0) ·
 *   bolts px (0) · vary share of segments a step up / down (0.35)
 * @returns {number} px written
 */
export function frameMember(pb, x0, y0, x1, y1, width, o) {
  // unlit: true = the px keep their albedo as the final tone (gfx/material.js): no light washes them, no toe lifts them
  const _um = o && /** @type {any} */ (o).unlit ? unlitOn(pb) : -1;
  try {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
  if (len < 1 || width < 1) return 0;
  const tx = dx / len, ty = dy / len;
  let nx = -ty, ny = tx;                          // across; make +n point DOWN-ish (the underside lip)
  if (ny < 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; }
  const hw = width / 2, ramp = o.ramp, body = o.body ?? 1, seed = o.seed ?? 0, tilt = o.tilt ?? 0.8;
  const lip = o.lip ?? (width >= 10 ? 2 : 1), joints = o.joints ?? 0, bolts = o.bolts ?? 0, vary = o.vary ?? 0.35;
  const bx0 = Math.floor(Math.min(x0, x1) - hw - 1), bx1 = Math.ceil(Math.max(x0, x1) + hw + 1);
  const by0 = Math.floor(Math.min(y0, y1) - hw - 1), by1 = Math.ceil(Math.max(y0, y1) + hw + 1);
  let count = 0;
  for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) {
    const qx = x + 0.5 - x0, qy = y + 0.5 - y0, u = qx * tx + qy * ty, v = qx * nx + qy * ny;
    if (u < 0 || u >= len || Math.abs(v) > hw) continue;
    let seg = 0, onJoint = false;
    if (joints > 0) {
      // segment edges jittered per segment so seams are not a ruled grid
      seg = Math.floor(u / joints);
      const edge = seg * joints + (hash2(seg, 11, seed) - 0.5) * joints * 0.3;
      if (u < edge) seg--;
      const e2 = (seg + 1) * joints + (hash2(seg + 1, 11, seed) - 0.5) * joints * 0.3;
      onJoint = e2 - u < 1 && u > 1 && u < len - 1;
    }
    const h = hash2(seg, 12, seed);
    let step = body + (h < vary * 0.6 ? 1 : h < vary ? -1 : 0);
    let mx = 0, my = 0;
    if (hw - Math.abs(v) < lip) { const s = v < 0 ? -1 : 1; mx = nx * s * tilt; my = ny * s * tilt; }
    if (onJoint) step = body - 1;
    if (bolts > 0 && !onJoint && Math.abs(v) < 1.01 && width >= 6) {
      const b = (u + bolts / 2) % bolts;
      if (b < 2) { step = body + 1; mx = -0.4; my = -0.4; }
    }
    pb.brush({ nx: mx, ny: my }).put(x, y, rampAt(ramp, step));
    count++;
  }
  pb.brush({ nx: 0, ny: 0 });
  return count;
  } finally { if (_um >= 0) pb.matId = _um; }
}

/**
 * A RAILING from x0 to x1: a top rail at y, an optional middle rail, posts every `gap` px (± jitter) reaching `h`
 * px down to the base, and balusters every `spacing` px between them (0 = none). Built from frameMember, so every part
 * has a lit top lip and a dark underside. A front railing frames the play band from below without hiding it.
 * @param {PixelBuf} pb
 * @param {{ x0: number, x1: number, y: number, h: number, ramp: ArrayLike<number>, body?: number, gap?: number,
 *           post?: number, rail?: number, mid?: boolean, spacing?: number, broken?: number, seed?: number }} o
 *   gap px between posts (36) · post px (4) · rail px (3) · mid rail (true) · spacing px of balusters (0) ·
 *   broken share of balusters missing (0.15)
 * @returns {number} posts drawn
 */
export function frameRail(pb, o) {
  // unlit: true = the px keep their albedo as the final tone (gfx/material.js): no light washes them, no toe lifts them
  const _um = o && /** @type {any} */ (o).unlit ? unlitOn(pb) : -1;
  try {
  const S_ = SC(pb, o), seed = o.seed ?? 0, gap = o.gap ?? S_.px(36, 6), pw = o.post ?? S_.px(4, 2), rw = o.rail ?? S_.px(3), sp = o.spacing ?? 0;
  const base = o.y + o.h, M = { ramp: o.ramp, body: o.body ?? 1, seed, lip: 1 };
  let posts = 0;
  for (let x = o.x0, k = 0; x <= o.x1; k++) {
    frameMember(pb, x, o.y - 1, x, base, pw, { ...M, seed: seed + k });
    posts++;
    const nx = Math.min(o.x1, x + gap * (0.85 + 0.3 * hash2(k, 21, seed)));
    if (sp > 0) for (let b = x + pw / 2 + sp; b < nx - pw / 2 - 1; b += sp) {
      if (hash2(Math.round(b), 22, seed) < (o.broken ?? 0.15)) continue;
      frameMember(pb, b, o.y + rw / 2, b, base, 2, { ...M, lip: 0, seed: seed + Math.round(b) });
    }
    if (nx <= x + 1) break;
    x = nx;
  }
  frameMember(pb, o.x0 - pw, o.y + rw / 2, o.x1 + pw, o.y + rw / 2, rw, { ...M, joints: 0 });
  if (o.mid !== false) frameMember(pb, o.x0, o.y + o.h * 0.5, o.x1, o.y + o.h * 0.5, Math.max(2, rw - 1), M);
  return posts;
  } finally { if (_um >= 0) pb.matId = _um; }
}

/**
 * A branch of POINTED-LEAF CLUSTERS reaching into the frame from an edge point (x, y) along `dir`: a stem that droops,
 * side twigs, and at each node a cluster of 5–9 leaves radiating from its centre with gaps between them. Each leaf's
 * normal faces out of its cluster, so every cluster reads as a lit form (its light side lit, its far side in shade)
 * and the mass shows the sky / scene through it — never a round blob.
 * Solves: hanging foliage at the top corners, a bush or fronds rising from the bottom edge, vines, a branch across
 * the frame, sea-grass, feathers of a wing in silhouette.
 * @param {PixelBuf} pb
 * @param {{ x: number, y: number, dir?: ArrayLike<number>, reach?: number, droop?: number, clusters?: number,
 *           leaf?: ArrayLike<number>, leaves?: number, ramp: ArrayLike<number>, body?: number, tilt?: number,
 *           stem?: number, seed?: number }} o
 *   dir: direction the branch grows (unnormalised; [0.2, 1] hangs down) · reach px (90) · droop px of sag at the tip
 *   per 100 px (14; negative for a branch that rises) · clusters along it (5) · leaf [length, width] px ([9, 4]) ·
 *   leaves per cluster (7) · body ramp step (1) · tilt leaf normal strength (0.7) · stem px (2)
 * @returns {number} leaves drawn
 */
export function frameLeaves(pb, o) {
  // unlit: true = the px keep their albedo as the final tone (gfx/material.js): no light washes them, no toe lifts them
  const _um = o && /** @type {any} */ (o).unlit ? unlitOn(pb) : -1;
  try {
  const S_ = SC(pb, o), seed = o.seed ?? 0, reach = o.reach ?? S_.px(90), nc = Math.max(1, o.clusters ?? 5), ramp = o.ramp, body = o.body ?? 1;
  const d = o.dir ?? [0.2, 1], dl = Math.hypot(d[0], d[1]) || 1, tx = d[0] / dl, ty = d[1] / dl;
  const lf = o.leaf ?? [S_.px(9, 4), S_.px(4, 2)], per = o.leaves ?? 7, tilt = o.tilt ?? 0.7, droop = (o.droop ?? 14) * reach / 100;
  const at = (/** @type {number} */ s) => [o.x + tx * reach * s, o.y + ty * reach * s + droop * s * s];
  // stem
  const sw = o.stem ?? 2;
  for (let s = 0; s < 1; s += 0.5 / reach) {
    const p = at(s);
    pb.brush({ nx: 0, ny: 0 }).rect(Math.round(p[0] - sw / 2), Math.round(p[1] - sw / 2), sw, sw, rampAt(ramp, body - 1));
  }
  let drawn = 0;
  for (let c = 0; c < nc; c++) {
    // clusters spaced along the stem, alternating sides, the last at the tip; bigger toward the base
    const s = nc === 1 ? 1 : 0.25 + 0.75 * (c / (nc - 1)), side = c % 2 ? 1 : -1;
    const p = at(s), off = (4 + 6 * hash2(c, 31, seed)) * side * (c === nc - 1 ? 0 : 1);
    const cx = p[0] - ty * off, cy = p[1] + tx * off, size = 1.15 - 0.35 * s;
    if (off) for (let k = 0; k <= 6; k++) {          // twig from the stem to the cluster
      const f = k / 6;
      pb.brush({ nx: 0, ny: 0 }).put(Math.round(p[0] + (cx - p[0]) * f), Math.round(p[1] + (cy - p[1]) * f), rampAt(ramp, body - 1));
    }
    const n = per + Math.round((hash2(c, 32, seed) - 0.5) * 3);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + (hash2(c, 33 + k, seed) - 0.5) * 0.6 + c * 0.7;
      const L = lf[0] * size * (0.75 + 0.5 * hash2(c, 50 + k, seed)), Wd = lf[1] * size;
      const ca = Math.cos(a), sa = Math.sin(a), r0 = 1.5;
      // a pointed leaf: base, two shoulders, tip
      const bx = cx + ca * r0, by = cy + sa * r0, tipx = cx + ca * (r0 + L), tipy = cy + sa * (r0 + L) + 0.08 * L;
      const mx = cx + ca * (r0 + L * 0.45), my = cy + sa * (r0 + L * 0.45);
      const h = hash2(c, 70 + k, seed);
      pb.brush({ nx: ca * tilt, ny: sa * tilt }).poly([[bx, by], [mx - sa * Wd / 2, my + ca * Wd / 2], [tipx, tipy],
        [mx + sa * Wd / 2, my - ca * Wd / 2]], rampAt(ramp, body + (h < 0.3 ? 1 : h < 0.45 ? -1 : 0)));
      drawn++;
    }
  }
  pb.brush({ nx: 0, ny: 0 });
  return drawn;
  } finally { if (_um >= 0) pb.matId = _um; }
}
