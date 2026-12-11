// @ts-check
// fxkit/collide — ONE Collider over everything solid or wet in a scene, for particles, weather, pours and kits.
//
//   const col = createCollider({ tilemap, heightfields: [hills], rects: [[x, y, w, h], ...], water: [[x, y, w, h]],
//                                mask: (x, y) => boolean });
//   ps.update(dt, col, wind.sample);            // particles duck-type solidAt / waterAt: a Collider drops in
//   const deck = col.addRect(400, 220, 96, 6);  // a moving platform: col.moveRect(deck, x, y) each tick
//   col.surfaceY(x, y)                          // top of the solid at or below (x, y): perches, landings, shadows
//
// Every part is optional. Queries take WHOLE px where the caller can (an integer is not boxed at the call) and
// allocate nothing; rects live in one Float32Array (rows of 4: x, y, w, h; x, y = top-left).

import { unitOf } from '../core/scale.js';

/** @typedef {import('../live/core.js').Collider} Collider @typedef {{ x: number, y: number, w: number, h: number }} Box */

/**
 * @param {{ tilemap?: { solidAt: (x: number, y: number) => boolean, waterAt?: (x: number, y: number) => boolean } | null,
 *   heightfields?: Array<{ rectSolid: (x: number, y: number, w: number, h: number) => boolean }>,
 *   rects?: ArrayLike<ArrayLike<number> | Box>, water?: ArrayLike<ArrayLike<number> | Box>,
 *   mask?: ((x: number, y: number) => boolean) | null, spare?: number, reach?: number }} [o]
 *   rects / water: [x, y, w, h] rows or { x, y, w, h } boxes (solid decks, crates; pools); mask: any extra solid test (a baked layer's
 *   occluder bytes, a circle); spare: rows kept free for addRect / addWater (16); reach: px surfaceY looks down (256)
 * @returns {Collider & { addRect: (x: number, y: number, w: number, h: number) => number,
 *   moveRect: (i: number, x: number, y: number) => void, addWater: (x: number, y: number, w: number, h: number) => number,
 *   rects: Float32Array, rectCount: number, waterRects: Float32Array, waterCount: number }}
 */
export function createCollider(o = {}) {
  const tm = o.tilemap ?? null, tmWater = tm && typeof tm.waterAt === 'function' ? tm : null;
  const hfs = o.heightfields ?? [], mask = o.mask ?? null, spare = o.spare ?? 16, reach = o.reach ?? 256 * unitOf();
  const fill = (/** @type {ArrayLike<any> | undefined} */ src) => {
    const n = src ? src.length : 0, a = new Float32Array((n + spare) * 4);
    for (let i = 0; i < n; i++) {                // a row is [x, y, w, h] or a box { x, y, w, h }
      const q = /** @type {any} */ (src)[i], box = q.length === undefined;
      a[i * 4] = box ? q.x : q[0]; a[i * 4 + 1] = box ? q.y : q[1]; a[i * 4 + 2] = box ? q.w : q[2]; a[i * 4 + 3] = box ? q.h : q[3];
    }
    return a;
  };
  const R = fill(o.rects), W = fill(o.water);
  const inRows = (/** @type {Float32Array} */ a, /** @type {number} */ n, /** @type {number} */ x, /** @type {number} */ y) => {
    for (let i = 0, k = 0; i < n; i++, k += 4) if (x >= a[k] && y >= a[k + 1] && x < a[k] + a[k + 2] && y < a[k + 1] + a[k + 3]) return true;
    return false;
  };
  const col = {
    rects: R, rectCount: o.rects ? o.rects.length : 0, waterRects: W, waterCount: o.water ? o.water.length : 0,
    /** Is the px that holds (x, y) solid? @param {number} x @param {number} y */
    solidAt(x, y) {
      const ix = Math.floor(x) | 0, iy = Math.floor(y) | 0;
      if (tm && tm.solidAt(ix, iy)) return true;
      if (col.rectCount && inRows(R, col.rectCount, ix, iy)) return true;
      for (let i = 0; i < hfs.length; i++) if (hfs[i].rectSolid(ix, iy, 1, 1)) return true;
      return mask ? !!mask(ix, iy) : false;
    },
    /** Is the px that holds (x, y) water? @param {number} x @param {number} y */
    waterAt(x, y) {
      const ix = Math.floor(x) | 0, iy = Math.floor(y) | 0;
      if (tmWater && /** @type {any} */ (tmWater).waterAt(ix, iy)) return true;
      return col.waterCount ? inRows(W, col.waterCount, ix, iy) : false;
    },
    /**
     * y of the top solid px of the surface at or below (x, y): from inside a solid it looks up to its top (64 px at
     * most), from open air down to the first solid (`reach` px). Nothing found: y itself (the point stays put).
     * @param {number} x @param {number} y
     */
    surfaceY(x, y) {
      const ix = Math.floor(x) | 0;
      let iy = Math.floor(y) | 0;
      if (col.solidAt(ix, iy)) { for (let k = 0; k < 64 && col.solidAt(ix, iy - 1); k++) iy--; return iy; }
      for (let k = 1; k <= reach; k++) if (col.solidAt(ix, iy + k)) return iy + k;
      return y;
    },
    /** A solid rect (a deck, a crate); returns its row for moveRect, -1 when the table is full. */
    addRect(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) {
      if ((col.rectCount + 1) * 4 > R.length) return -1;
      const i = col.rectCount++;
      R[i * 4] = x; R[i * 4 + 1] = y; R[i * 4 + 2] = w; R[i * 4 + 3] = h;
      return i;
    },
    /** Move solid rect i (a platform that travels). */
    moveRect(/** @type {number} */ i, /** @type {number} */ x, /** @type {number} */ y) { if (i >= 0 && i < col.rectCount) { R[i * 4] = x; R[i * 4 + 1] = y; } },
    /** A body of water (a pool, the band under a createWaterSurface); returns its row, -1 when the table is full. */
    addWater(/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) {
      if ((col.waterCount + 1) * 4 > W.length) return -1;
      const i = col.waterCount++;
      W[i * 4] = x; W[i * 4 + 1] = y; W[i * 4 + 2] = w; W[i * 4 + 3] = h;
      return i;
    },
  };
  return col;
}
