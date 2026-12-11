// @ts-check
// paint/cliff — ROCK AS CUT FACETS: a cliff, a peak, the flank of an outcrop or a quarry wall recut into flat
// angular planes with cracks, ledges and ONE CONTINUOUS LIT FLANK on the side that faces the key.
//
//   facetCell(x, y, seed, o)            the cut facet a px lies in (FACET: id, edge, its centre): angular cells with
//                                       straight slanted borders, taller than wide — never round blobs, never squares
//   cliffFace(pb, x, y, w, h, o)        recut the rock ALREADY PAINTED in a rect (or paint it through `mask`): one
//                                       normal and one material step per facet, cracks on a share of the facet
//                                       borders and as long runs down the face, broken ledges (a lit top row over an
//                                       undercut), the flank toward the light a step lighter all the way down
//
// Why: noise texture (textureStep's clumps and patches) on a big rock reads as mottle, squares of slightly different
// tone. A hand-painted cliff is planes: each facet one tone, a few dark cracks where two planes meet, ledges that
// catch the light, and the whole sun side as one lit band that follows the silhouette. Here the tone of a facet comes
// from its NORMAL (the engine's key lights the facets that face it), the albedo moves by whole steps only for
// material (a paler or darker plane, a crack, a ledge top, the lit flank). Baked, a pure function of layer px and
// the seed: rigid. For rock texture inside other painters: textureStep(x, y, seed, { align: 'facets' }) (noise.js).
//
//   L.brush({ z: stack.planes[2].z, occ: 0 });
//   ridgeline(P, { ... }); P.flush(L, tones);                       // the silhouette, any way you like
//   cliffFace(L, 0, 40, L.w, 200, { ramp: ROCK, body: 3, lightX: 1, flank: 9, seed: 5 });
//
// SIZES: facet, ledge, flank and crack lengths are written as at 640 × 360 and scale with the frame the buffer is baked
// for (core/scale.js; `unit` pins it); a crack and a ledge row are 1 px at any size. A size you pass is px of your buffer.

import { hash2 } from '../core/rng.js';
import { scaleOf, unitOf } from '../core/scale.js';
import { rampAt } from './tone.js';
import { shapeOfLayer, shapeFn } from './form-shape.js';
import { formRelief, formFacet } from './form-frame.js';
import { patternOf } from './form-material.js';
import { paintSurface } from './form-surface.js';

/** @typedef {import('../gfx/pixelbuf.js').PixelBuf} PixelBuf */

/** Result slot of facetCell(): the facet's id (an integer hash), `edge` = how near the px is to the next facet (0 on
 *  the border … 1 deep inside), cx / cy = the facet's own centre, nid = the id of that next facet. */
export const FACET = { id: 0, edge: 0, cx: 0, cy: 0, nid: 0 };
const FC_SIZE = Object.freeze([17, 28]), FC_NONE = Object.freeze({});

/**
 * The CUT FACET of px (x, y): the nearest of a jittered grid of centres, measured in a sheared diamond metric, so the
 * cells are angular with straight borders on two slants (the look of split rock), `size` px on average and leaning
 * by `shear`. Writes FACET. A pure function of the px and the seed: continues across tiles.
 * @param {number} x @param {number} y @param {number} seed
 * @param {{ size?: ArrayLike<number> | null, shear?: number, jitter?: number }} [o]
 *   size [w, h] px of a facet ([17, 28] at 640 × 360, scaled with the ambient frame: taller than wide) · shear −1..1
 *   lean of the cut (0.35) · jitter 0..1 (0.8)
 * @returns {typeof FACET}
 */
export function facetCell(x, y, seed, o = FC_NONE) {
  const sz = o.size ?? FC_SIZE, uk = o.size ? 1 : unitOf(), fw = Math.max(3, sz[0] * uk), fh = Math.max(3, sz[1] * uk), sh = o.shear ?? 0.35, jit = o.jitter ?? 0.8;
  const gx = x / fw, gy = y / fh, ix = Math.floor(gx), iy = Math.floor(gy);
  let d1 = Infinity, d2 = Infinity, bi = 0, bj = 0, ni = 0, nj = 0, bcx = 0, bcy = 0;
  for (let j = iy - 1; j <= iy + 1; j++) for (let i = ix - 2; i <= ix + 2; i++) {
    const px = i + 0.5 + (hash2(i, j, seed + 71) - 0.5) * jit, py = j + 0.5 + (hash2(i, j, seed + 72) - 0.5) * jit;
    const dy = gy - py, dx = gx - px + sh * dy, d = Math.abs(dx) + Math.abs(dy) * 0.85 + Math.abs(dx - dy) * 0.3;
    if (d < d1) { d2 = d1; ni = bi; nj = bj; d1 = d; bi = i; bj = j; bcx = px; bcy = py; } else if (d < d2) { d2 = d; ni = i; nj = j; }
  }
  FACET.id = (hash2(bi, bj, seed + 73) * 0x7fffffff) | 0; FACET.nid = (hash2(ni, nj, seed + 73) * 0x7fffffff) | 0;
  FACET.edge = Math.min(1, (d2 - d1) * 2); FACET.cx = bcx * fw; FACET.cy = bcy * fh;
  return FACET;
}

/** the eight facings a facet may take (nx, ny): a cut face looks up-left, up, up-right, left, right, at the viewer,
 *  half left, or (one in eight of the rest) under */
const FACE = Object.freeze([-0.55, -0.6, 0, -0.8, 0.55, -0.6, -0.8, -0.15, 0.8, -0.15, 0, 0, -0.45, -0.2, 0.2, 0.4]);

/**
 * @typedef {{ count: number, facets: number, crack: number, ledge: number, flank: number, normals: number }} CliffStats
 *   px visited · distinct facets · crack px · ledge px (tops and undercuts) · px of the lit flank · px with a normal
 */

/**
 * RECUT A ROCK FACE into facets (see the header). Works on the px already painted in the rect whose depth lies in
 * zMin..zMax (paint the silhouette first with anything: a ridgeline, a polygon, the play plane's terrain), or, with
 * `mask`, paints the px the mask holds with the brush. Per px, in this order:
 *   facet    its cut facet (facetCell) gives ONE normal (one of eight facings, `up` of them looking up) × `tilt` and one
 *            material step (`vary` of the facets a step up or down)
 *   cracks   the border of two facets is a thin line `crackStep` steps down on `crack` of the borders (drawn on ONE of
 *            the two facets only: a shade line between planes, not an outline); `runs` long cracks wander down the face
 *   ledges   every `ledge` px (a level of its own per stretch of `ledgeRun` px, missing on a share of the stretches) a
 *            row a step lighter facing up over a row a step darker facing down: a ledge
 *   flank    the first `flank` px in from the silhouette edge that faces the light (`lightX` −1 left / 1 right; its
 *            width changes in flat steps from ledge to ledge) are `flankStep` steps lighter and face the light: one
 *            unbroken lit band down the sun side, cut by the cracks and ledges; the top `cap` rows of the silhouette
 *            face up and are a step lighter
 * `deep` > 0 writes that key shade (0..1, surface.js paintKeyShade's byte) into the cracks and undercuts, for a layer
 * BEHIND the play plane with env.sun.farShadow: they then stay dark under the haze. Never on the play plane (the
 * byte is the occluder there).
 * Solves: peaks, cliffs, island flanks, quarry and canyon walls, boulders, ice faces, crystal.
 * @param {PixelBuf} pb @param {number} x @param {number} y @param {number} w @param {number} h the rect to recut
 * @param {{ ramp: ArrayLike<number>, body?: number, size?: ArrayLike<number>, shear?: number, tilt?: number, up?: number,
 *   vary?: number, crack?: number, crackStep?: number, runs?: number, ledge?: number, ledgeRun?: number, ledgeShare?: number,
 *   flank?: number, flankStep?: number, flankRamp?: ArrayLike<number> | null, lightX?: number, cap?: number, deep?: number,
 *   zMin?: number, zMax?: number, mask?: ((x: number, y: number) => boolean) | null, seed?: number, unit?: any }} o
 *   (size, ledge, ledgeRun, flank and the cracks' lengths are as at 640 × 360 and scale with the frame)
 *   body ramp step (the middle one) · size [17, 28] px of a facet · shear 0.35 · tilt 0.7 · up 0.45 share of facets that
 *   look up · vary 0.25 · crack 0.4 · crackStep −2 · runs long cracks per 100 px of width (1.2; 0 = none) · ledge px
 *   between ledges (26; 0 = none) · ledgeRun 28 px · ledgeShare 0.45 · flank px (8; 0 = none) · flankStep 1 · flankRamp:
 *   the flank in another ramp (its `body` step: the lit rock's own hue) · lightX −1 | 1 (−1) · cap rows (2) · deep 0
 * `surface: true` — THE SAME FACE AS A PRESET OVER THE SURFACE PRIMITIVES (form-*.js): the px (painted, or the
 * mask's) are one shape; its form is the relief of that outline cut into facets (formFacet over formRelief: a lit
 * side, a shade side, planes); its material a 'cells' pattern whose borders crack by `crack`. `detail` 0..1 is the
 * plane's level of detail (far: a few value planes, no cracks), `wear` and `props` as on any surface. The count comes
 * back in stats.count; without it, the recut described above.
 * @returns {CliffStats}
 */
export function cliffFace(pb, x, y, w, h, o) {
  if (/** @type {any} */ (o).surface) return faceSurface(pb, x, y, w, h, /** @type {any} */ (o));
  const ramp = o.ramp, body = o.body ?? (ramp.length >> 1), seed = o.seed ?? 0, tilt = o.tilt ?? 0.7, up = o.up ?? 0.45, vary = o.vary ?? 0.25;
  const SC = scaleOf(o.unit ?? pb), uk = SC.k;
  const crack = o.crack ?? 0.4, crackStep = Math.round(o.crackStep ?? -2), ledge = Math.round(o.ledge ?? SC.px(26, 6)), ledgeRun = Math.max(6, Math.round(o.ledgeRun ?? SC.px(28)));
  const ledgeShare = o.ledgeShare ?? 0.45, flank = Math.max(0, Math.round(o.flank ?? SC.px(8, 2))), flankStep = Math.round(o.flankStep ?? 1), flankRamp = o.flankRamp ?? null;
  const lightX = (o.lightX ?? -1) > 0 ? 1 : -1, cap = Math.max(0, Math.round(o.cap ?? 2)), deep = Math.min(1, Math.max(0, o.deep ?? 0)), mask = o.mask ?? null;
  const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y)), x1 = Math.min(pb.w, Math.round(x + w)), y1 = Math.min(pb.h, Math.round(y + h));
  const W = x1 - x0, H = y1 - y0;
  /** @type {CliffStats} */ const stats = { count: 0, facets: 0, crack: 0, ledge: 0, flank: 0, normals: 0 };
  if (W <= 0 || H <= 0) return stats;
  const zb0 = o.zMin === undefined ? 1 : Math.max(1, Math.round(o.zMin * 255)), zb1 = o.zMax === undefined ? 255 : Math.round(o.zMax * 255);
  const u = pb.aux, a = pb.albedo, PW = pb.w, fo = { size: o.size ?? [Math.max(3, 17 * uk), Math.max(3, 28 * uk)], shear: o.shear };
  // 1. the rock: px of the rect that are ours
  const rock = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (mask) { if (mask(x0 + i, y0 + j)) rock[j * W + i] = 1; continue; }
    const z = u[((y0 + j) * PW + x0 + i) * 4];
    if (z !== 0 && z >= zb0 && z <= zb1) rock[j * W + i] = 1;
  }
  // 2. the long cracks: runs that wander down the face, a px wide
  const run = new Uint8Array(W * H), nRuns = Math.round(((o.runs ?? 1.2) * W) / (100 * uk));
  for (let r = 0; r < nRuns; r++) {
    let cx = Math.floor(hash2(r, 81, seed) * W), cy = Math.floor(hash2(r, 82, seed) * H * 0.8);
    const len = Math.round((14 + Math.floor(hash2(r, 83, seed) * hash2(r, 84, seed) * 70)) * uk), lean = hash2(r, 85, seed) < 0.5 ? -1 : 1;
    for (let s = 0; s < len && cy < H; s++, cy++) {
      if (cx >= 0 && cx < W) run[cy * W + cx] = 1;
      const hq = hash2(r, 90 + s, seed);
      if (hq < 0.3) cx += lean; else if (hq > 0.93) cx -= lean;
    }
  }
  // 3. per px
  const seen = new Set(), nx0 = pb.nx, ny0 = pb.ny, occ0 = pb.occ, zt0 = pb.ztest, shadeByte = Math.round(deep * 255);
  for (let j = 0; j < H; j++) {
    // the ledge index of this row and the flank's width between two ledges (flat steps)
    for (let i = 0; i < W; i++) {
      const p = j * W + i;
      if (!rock[p]) continue;
      const px = x0 + i, py = y0 + j;
      facetCell(px, py, seed, fo);
      const id = FACET.id, hq = (id & 0xffff) / 0x10000, hv = ((id >> 8) & 0xffff) / 0x10000, edge = FACET.edge, nid = FACET.nid;
      seen.add(id);
      // facing: `up` of the facets take one of the three upward facings, the rest any of the eight
      const f = hq < up ? Math.floor((hq / up) * 3) : Math.floor(((hq - up) / (1 - up)) * 8) % 8;
      let nx = FACE[f * 2] * tilt / 0.8, ny = FACE[f * 2 + 1] * tilt / 0.8, d = hv < vary * 0.5 ? 1 : hv < vary ? -1 : 0, R = ramp, sh = 0;
      // the lit flank: px in from the edge that faces the light (the first empty px toward the light is within reach)
      let fl = false;
      if (flank > 0) {
        const lk = ledge > 0 ? Math.floor((py + hash2(Math.floor(px / ledgeRun), 86, seed) * ledge) / ledge) : Math.floor(py / Math.max(6, Math.round(24 * uk)));
        const fw = Math.max(2, Math.round(flank * (0.7 + 0.6 * hash2(lk, 87, seed))));
        for (let dd = 1; dd <= fw && !fl; dd++) { const i2 = i + lightX * dd; fl = i2 < 0 || i2 >= W ? (mask ? !mask(x0 + i2, py) : !pb.has(x0 + i2, py)) : !rock[j * W + i2]; }
        if (fl) { d = flankStep; nx = lightX * 0.8 * tilt / 0.7; ny = -0.25; if (flankRamp) R = flankRamp; stats.flank++; }
      }
      // the top of the silhouette: lit rows that face up
      if (cap > 0) for (let dd = 1; dd <= cap; dd++) if (j - dd < 0 ? (mask ? !mask(px, py - dd) : !pb.has(px, py - dd)) : !rock[(j - dd) * W + i]) { d = Math.max(d, 1); nx = 0; ny = -0.8; break; }
      // ledges: a lit row over an undercut, on a share of the stretches, each stretch at its own level
      if (ledge > 0) {
        const st = Math.floor(px / ledgeRun + hash2(Math.floor(py / (ledge * 3)), 88, seed)), off = Math.floor(hash2(st, 86, seed) * ledge);
        const lk = Math.floor((py + off) / ledge), r = (py + off) - lk * ledge;
        if (hash2(st, 89 + lk, seed) < ledgeShare) {
          if (r === 0) { d = Math.max(d, fl ? flankStep : 0) + 1; nx = 0; ny = -0.85; stats.ledge++; }
          else if (r === 1) { d = Math.min(d, 0) - 1; nx = 0; ny = 0.6; sh = shadeByte; stats.ledge++; }
        }
      }
      // cracks: a share of the facet borders (the px of the facet away from the light), and the long runs
      const pair = hash2(Math.min(id, nid) & 0xffff, Math.max(id, nid) & 0xffff, seed + 92);
      if (run[p] || (edge < 0.12 && pair < crack && id * lightX > nid * lightX)) { d = crackStep; nx = 0; ny = 0; R = ramp; sh = shadeByte; stats.crack++; }
      const c = rampAt(R, body + d);
      if (mask) { pb.nx = Math.round(Math.max(-1, Math.min(1, nx)) * 127 + 128); pb.ny = Math.round(Math.max(-1, Math.min(1, ny)) * 127 + 128); pb.put(px, py, c); }
      else {
        const q = (py * PW + px) * 4;
        a[q] = (c >> 16) & 255; a[q + 1] = (c >> 8) & 255; a[q + 2] = c & 255;
        u[q + 2] = Math.round(Math.max(-1, Math.min(1, nx)) * 127 + 128); u[q + 3] = Math.round(Math.max(-1, Math.min(1, ny)) * 127 + 128);
      }
      if (sh > 0 && pb.has(px, py)) { const q = (py * PW + px) * 4; if (sh > a[q + 3]) a[q + 3] = sh; }
      stats.count++; if (nx || ny) stats.normals++;
    }
  }
  pb.nx = nx0; pb.ny = ny0; pb.occ = occ0; pb.ztest = zt0;
  stats.facets = seen.size;
  return stats;
}

/**
 * cliffFace({ surface: true }): the face as one { shape, form, material } (see cliffFace).
 * @param {PixelBuf} pb @param {number} x @param {number} y @param {number} w @param {number} h @param {any} o @returns {CliffStats}
 */
function faceSurface(pb, x, y, w, h, o) {
  const S = scaleOf(o.unit ?? pb), ramp = o.ramp, seed = o.seed ?? 0, x0 = Math.round(x), y0 = Math.round(y);
  const size = o.size ?? [S.px(17, 3), S.px(28, 4)];
  const shape = o.mask ? shapeFn(x0, y0, Math.round(w), Math.round(h), (/** @type {number} */ px, /** @type {number} */ py) => (o.mask(px, py) ? 1 : 0))
    : shapeOfLayer(pb, { x: x0, y: y0, w: Math.round(w), h: Math.round(h), zMin: o.zMin, zMax: o.zMax });
  /** @type {CliffStats} */ const stats = { count: 0, facets: 0, crack: 0, ledge: 0, flank: 0, normals: 0 };
  if (!shape.w || !shape.h) return stats;
  // a recut keeps the depth the rock was painted at (the mean of its px); a mask paints at the brush's
  let z;
  if (!o.mask) { let s = 0, n = 0; for (let j = 0; j < shape.h; j++) for (let i = 0; i < shape.w; i++) if (shape.m[j * shape.w + i]) { s += pb.aux[((shape.y + j) * pb.w + shape.x + i) * 4]; n++; } if (n) z = s / n / 255; }
  const form = formFacet(formRelief({ shape, round: o.round ?? Math.max(3, Math.min(shape.w, shape.h) * 0.3), seed, unit: S }), { cell: size, tilt: (o.tilt ?? 0.7) * 0.65, shear: o.shear, seed, unit: S });
  stats.count = paintSurface(pb, shape, form, { ramp, body: o.body ?? (ramp.length >> 1), vary: o.vary ?? 0.25, wear: o.wear ?? 0, detail: o.detail ?? 1, seed, unit: S, light: o.props ?? pb.matId, occ: pb.occ,
    pattern: patternOf('cells', { cell: size, cracks: o.crack ?? 0.4, step: Math.round(o.crackStep ?? -2), shear: o.shear, seed, unit: S }) }, { z, ztest: false });
  stats.normals = stats.count;
  return stats;
}
