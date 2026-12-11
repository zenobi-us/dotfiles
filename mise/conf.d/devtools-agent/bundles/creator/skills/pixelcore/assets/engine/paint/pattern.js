// @ts-check
// paint/pattern — parametric CONSTRUCTION patterns in world px: masonry, planks/boards, panels/plates, tiles. Each
// factory returns a sampler `at(x, y)` that fills its own result slot (`.cell`) and returns it — no allocation per px,
// a memo of the last block makes neighbouring px cheap. The pattern only says WHERE things are (joint? which block?
// where inside it?); you choose tones from your ramps, so the same pattern makes brick, stone, ice, hull plates,
// floorboards, bathroom tiles, circuit boards…
//
// What makes them read as built rather than ruled (the style's measured lessons):
//   * irregular sizes (jittered joint lattice), a per-course shift, some blocks spanning two courses;
//   * 1 px chamfered corners: joints read as rounded stones, not a grid;
//   * tone drifts by PATCHES along the courses (block centre → slow stretched noise), not per block and never a round
//     blob of blocks; ~30 % one step up, ~10 % one down (patchStep, or textureStep with { block: cell });
//   * cracks as staircases of 2 px runs (never a bare diagonal of lone px).
//
//   const wall = createMasonry({ courses: [8, 7, 9], joint: 18, jitter: 5, tall: 0.27, seed });
//   const c = wall.at(x, y);
//   const col = c.joint ? rampAt(R, 0) : rampAt(R, 2 + patchStep(c.cx, c.cy, seed));
//   pb.zb = zb + (c.joint ? 3 : 0);                          // mortar sits deeper: the light gives it form
//
// SIZES. Every px default (course heights, block and board sizes, the drift's patch size) is written as at 640 × 360
// and scales with the frame (core/scale.js; `unit` pins it); joints, seams and bevels are line weights and stay whole
// px. A size you pass is px of your own buffer.

import { hash2, valueNoise } from '../core/rng.js';
import { scaleOf, unitOf } from '../core/scale.js';

/**
 * @typedef {Object} PatternCell
 * @property {number} joint   1 on joint / mortar / seam px (incl. chamfered corners), else 0
 * @property {number} corner  1 on the chamfer px only
 * @property {number} id      0..1 hash of the block / board / panel (pick its tone with it)
 * @property {number} lx      px inside the block from its left joint (0 = the joint)
 * @property {number} ly      px inside the block from its top joint
 * @property {number} w       block width incl. its joint
 * @property {number} h       block height incl. its joint
 * @property {number} cx      world px of the block centre (feed slow tone fields with it)
 * @property {number} cy
 * @property {number} row     course / row index
 * @property {number} tall    1 if the block spans two courses
 */

/** @returns {PatternCell} */
const newCell = () => ({ joint: 0, corner: 0, id: 0, lx: 0, ly: 0, w: 0, h: 0, cx: 0, cy: 0, row: 0, tall: 0 });

/**
 * Masonry / stonework / brick: courses of the given heights (repeating), blocks from a jittered joint lattice with a
 * per-course shift, a share of upper-course blocks two courses tall, 1 px chamfered corners.
 * @param {{ courses?: number[], joint?: number, jitter?: number, tall?: number, chamfer?: boolean, seed?: number, mortar?: number, unit?: any }} [o]
 *   courses: course heights px (default [8, 7, 9, 8, 7, 9]) · joint: mean block width px (18) · jitter: ± px of each
 *   joint (5) · tall: share of blocks spanning two courses (0.27; 0 = running bond) · chamfer (true) · mortar: joint
 *   width px (1)
 * @returns {{ at: (x: number, y: number) => PatternCell, cell: PatternCell, period: number }}
 */
export function createMasonry(o = {}) {
  const S = scaleOf(o.unit);
  const courses = o.courses && o.courses.length ? o.courses.slice() : [8, 7, 9, 8, 7, 9].map((c) => S.px(c, 2));
  const nC = courses.length, rowY = new Int32Array(nC + 1);
  for (let i = 0; i < nC; i++) rowY[i + 1] = rowY[i] + courses[i];
  const period = rowY[nC], BP = Math.max(4, o.joint ?? S.px(18)), BJ = Math.max(0, Math.min(BP / 2 - 1, o.jitter ?? S.px(5)));
  const TALL = o.tall ?? 0.27, seed = o.seed ?? 0, cham = o.chamfer !== false, mw = Math.max(1, o.mortar ?? 1);
  const cell = newCell();
  let bCol = 0, bX0 = 0, bX1 = 0;
  let mX0 = 1, mX1 = 0, mY0 = 1, mY1 = 0, mId = 0, mRow = 0, mTall = 0, mBX = 0, mBY = 0, mBW = 0, mBH = 0;
  const jointX = (/** @type {number} */ col, /** @type {number} */ row) => col * BP + Math.round((hash2(col, row, seed + 1) - 0.5) * 2 * BJ);
  const rowShift = (/** @type {number} */ row) => (hash2(row, 17, seed) * BP) | 0;
  const blockAt = (/** @type {number} */ x, /** @type {number} */ row) => {
    const sh = rowShift(row), xx = x + sh;
    let col = Math.floor(xx / BP), b0 = jointX(col, row), b1 = jointX(col + 1, row);
    if (xx < b0) { col--; b1 = b0; b0 = jointX(col, row); } else if (xx >= b1) { col++; b0 = b1; b1 = jointX(col + 1, row); }
    bCol = col; bX0 = b0 - sh; bX1 = b1 - sh;
  };
  const isTall = (/** @type {number} */ col, /** @type {number} */ row) => TALL > 0 && hash2(col, row, seed + 3) < TALL;
  /** @param {number} x @param {number} y */
  function at(x, y) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < mX0 || x >= mX1 || y < mY0 || y >= mY1) {
      const band = Math.floor(y / period), ry = y - band * period;
      let k = nC - 1;
      while (ry < rowY[k]) k--;
      const row = band * nC + k, top = band * period + rowY[k];
      let x0, x1, y0 = top, h = courses[k], idc, idr = row, tall = 0;
      if ((row & 1) === 0) {
        blockAt(x, row);
        x0 = bX0; x1 = bX1; idc = bCol;
        if (isTall(bCol, row)) { tall = 1; h += courses[(k + 1) % nC]; }
      } else {
        blockAt(x, row - 1);
        const uc = bCol, ux0 = bX0, ux1 = bX1;
        if (isTall(uc, row - 1)) {
          tall = 1; x0 = ux0; x1 = ux1; idc = uc; idr = row - 1; const hp = courses[(k - 1 + nC) % nC]; y0 = top - hp; h += hp;
        } else {
          blockAt(x, row);
          x0 = bX0; x1 = bX1; idc = bCol;
          const sh = rowShift(row - 1);
          let c = uc, e = ux0;
          while (e > x0) { c--; if (isTall(c, row - 1)) { x0 = e; break; } e = jointX(c, row - 1) - sh; }
          c = uc; e = ux1;
          while (e < x1) { c++; if (isTall(c, row - 1)) { x1 = e; break; } e = jointX(c + 1, row - 1) - sh; }
        }
      }
      mX0 = x0; mX1 = x1; mY0 = y0; mY1 = y0 + h; mBX = x0; mBY = y0; mBW = x1 - x0; mBH = h;
      mId = hash2(idc, idr, seed + 2); mRow = idr; mTall = tall;
    }
    const lx = x - mBX, ly = y - mBY, w = mBW, h = mBH;
    let joint = lx < mw || ly < mw || w < 4 ? 1 : 0, corner = 0;
    if (!joint && cham && w >= 6 && (lx === mw || lx === w - 1) && (ly === mw || ly === h - 1)) { joint = 1; corner = 1; }
    cell.joint = joint; cell.corner = corner; cell.id = mId; cell.lx = lx; cell.ly = ly; cell.w = w; cell.h = h;
    cell.cx = mBX + w / 2; cell.cy = mBY + h / 2; cell.row = mRow; cell.tall = mTall;
    return cell;
  }
  return { at, cell, period };
}

/**
 * Boards / planks / slats laid along x (rotate your coordinates for vertical boards): rows `width` px apart, boards
 * of jittered length ending at butt joints staggered per row, an optional gap row between boards, nail marks.
 * cell.joint = the seam between rows or a butt end; cell.nail = 1 on nail px (2 px pair, never a lone px).
 * @param {{ width?: number, length?: number, jitter?: number, gap?: number, nails?: boolean, seed?: number, unit?: any }} [o]
 *   width: board width px (5) · length: mean board length (34) · jitter: 0..0.9 length variation (0.45) · gap: 1 =
 *   seam px between rows (1) · nails (true)
 * @returns {{ at: (x: number, y: number) => PatternCell & { nail: number }, cell: PatternCell & { nail: number } }}
 */
export function createPlanks(o = {}) {
  const S = scaleOf(o.unit), bw = Math.max(2, o.width ?? S.px(5)), L = Math.max(6, o.length ?? S.px(34)), jit = o.jitter ?? 0.45, gap = o.gap ?? 1, seed = o.seed ?? 0;
  const nails = o.nails !== false;
  const cell = /** @type {PatternCell & { nail: number }} */ ({ ...newCell(), nail: 0 });
  let mRow = 1e9, mX0 = 1, mX1 = 0, mId = 0;
  const endAt = (/** @type {number} */ row, /** @type {number} */ k) => Math.round(k * L + (hash2(k, row, seed + 5) - 0.5) * L * jit) + ((hash2(row, 9, seed) * L) | 0);
  /** @param {number} x @param {number} y */
  function at(x, y) {
    x = Math.floor(x); y = Math.floor(y);
    const row = Math.floor(y / bw), ly = y - row * bw;
    if (row !== mRow || x < mX0 || x >= mX1) {
      let k = Math.floor((x - ((hash2(row, 9, seed) * L) | 0)) / L);
      let a = endAt(row, k), b = endAt(row, k + 1);
      while (x < a) { k--; b = a; a = endAt(row, k); }
      while (x >= b) { k++; a = b; b = endAt(row, k + 1); }
      mRow = row; mX0 = a; mX1 = b; mId = hash2(k, row, seed + 7);
    }
    const lx = x - mX0, w = mX1 - mX0;
    cell.joint = (gap > 0 && ly < gap) || lx === 0 ? 1 : 0; cell.corner = 0;
    cell.nail = nails && !cell.joint && bw >= 4 && (lx === 2 || lx === w - 3) && ly === ((bw + gap) >> 1) ? 1 : 0;
    if (cell.nail && hash2(mRow, mX0, seed + 8) < 0.4) cell.nail = 0;
    cell.id = mId; cell.lx = lx; cell.ly = ly; cell.w = w; cell.h = bw; cell.cx = mX0 + w / 2; cell.cy = row * bw + bw / 2;
    cell.row = row; cell.tall = 0;
    return cell;
  }
  return { at, cell };
}

/**
 * Panels / plates / tiles on a grid: cells of `w` × `h` px, alternate rows offset by `offset` (0.5 = running bond),
 * an optional size jitter of the seams, `seam` px wide joints, `bevel` px on each panel's upper/left (+1 step) and
 * lower/right (−1 step) edge reported in cell.edge, and rivet px (2 px pairs) `rivet` px inside each corner.
 * cell.edge: +1 lit-side bevel, −1 far-side bevel, 0 face. (Material bevels, 1 step: the engine still lights it.)
 * @param {{ w?: number, h?: number, offset?: number, jitter?: number, seam?: number, bevel?: number, rivet?: number, seed?: number, unit?: any }} [o]
 *   w × h px (24 × 16 at 640 × 360, scaled) · the rest as above
 * @returns {{ at: (x: number, y: number) => PatternCell & { edge: number, rivet: number }, cell: PatternCell & { edge: number, rivet: number } }}
 */
export function createPanels(o = {}) {
  const S = scaleOf(o.unit), PW = Math.max(3, o.w ?? S.px(24)), PH = Math.max(3, o.h ?? S.px(16)), off = o.offset ?? 0, jit = o.jitter ?? 0, seam = o.seam ?? 1;
  const bev = o.bevel ?? 0, riv = o.rivet ?? 0, seed = o.seed ?? 0;
  const cell = /** @type {PatternCell & { edge: number, rivet: number }} */ ({ ...newCell(), edge: 0, rivet: 0 });
  const seamX = (/** @type {number} */ c, /** @type {number} */ r) => c * PW + Math.round((r & 1) * off * PW) + (jit > 0 ? Math.round((hash2(c, r, seed + 1) - 0.5) * jit * PW) : 0);
  /** @param {number} x @param {number} y */
  function at(x, y) {
    x = Math.floor(x); y = Math.floor(y);
    const r = Math.floor(y / PH), ly = y - r * PH;
    let c = Math.floor((x - Math.round((r & 1) * off * PW)) / PW), a = seamX(c, r), b = seamX(c + 1, r);
    while (x < a) { c--; b = a; a = seamX(c, r); }
    while (x >= b) { c++; a = b; b = seamX(c + 1, r); }
    const lx = x - a, w = b - a;
    cell.joint = lx < seam || ly < seam ? 1 : 0; cell.corner = 0;
    cell.edge = 0;
    if (!cell.joint && bev > 0) {
      if (lx < seam + bev || ly < seam + bev) cell.edge = 1;
      else if (lx >= w - bev || ly >= PH - bev) cell.edge = -1;
    }
    cell.rivet = 0;
    if (!cell.joint && riv > 0 && w > 2 * riv + 4 && PH > 2 * riv + 2) {
      const rx = lx === seam + riv || lx === seam + riv + 1 || lx === w - riv - 1 || lx === w - riv - 2;
      const ry = ly === seam + riv || ly === PH - riv - 1;
      if (rx && ry) cell.rivet = 1;
    }
    cell.id = hash2(c, r, seed + 2); cell.lx = lx; cell.ly = ly; cell.w = w; cell.h = PH;
    cell.cx = a + w / 2; cell.cy = r * PH + PH / 2; cell.row = r; cell.tall = 0;
    return cell;
  }
  return { at, cell };
}

/**
 * A hairline crack through the current block as a staircase of 2 px runs (start on the top joint, run down-left or
 * down-right): true on crack px. Works with any PatternCell of the masonry / panel samplers.
 * @param {PatternCell} c @param {number} amount 0..1 share of blocks that carry a crack
 */
export function blockCrack(c, amount) {
  const id = c.id;
  if (id >= amount || c.w < 9 || c.h < 7) return false;
  const k = id / amount;
  const sx = 3 + Math.floor(k * 977) % Math.max(1, c.w - 6), dir = k < 0.5 ? 1 : -1;
  const cx = sx + dir * (c.ly >> 1) * 2 + ((c.ly & 1) ? dir : 0);
  if (c.ly < 1 || c.ly > c.h * (0.55 + k * 0.45)) return false;
  return c.lx === cx || c.lx === cx + dir;
}

/**
 * Tone drift by PATCHES: a whole-step offset for a block from a slow field read at its centre — about `up` of the
 * blocks one step lighter and `down` one step darker, in clusters, not per block (per-block tone reads as a
 * checkerboard). The field is stretched along the courses (`aspect` 2.5): a patch is a run of blocks along a course,
 * one or two courses tall — weathering that follows the structure, not a round blob of blocks.
 * @param {number} cx @param {number} cy block centre @param {number} seed
 * @param {{ up?: number, down?: number, freq?: number, aspect?: number }} [o] defaults 0.3 / 0.1 / 0.022 / 2.5
 *   (aspect 1 = round clusters; < 1 = columns, for vertical boards). freq is per px: the default is 0.022 at
 *   640 × 360 and falls as the frame grows, so a patch covers the same share of the picture
 * @returns {-1 | 0 | 1}
 */
export function patchStep(cx, cy, seed, o = {}) {
  const f = o.freq ?? 0.022 / unitOf(), a = Math.max(0.1, o.aspect ?? 2.5), k = Math.sqrt(a);
  const n = valueNoise((cx * f) / k, cy * f * k, seed + 61);
  if (n > 1 - (o.up ?? 0.3)) return 1;
  if (n < (o.down ?? 0.1)) return -1;
  return 0;
}

/** Result slot of blockNormal(): the normal (−1..1, y down) to brush on the px. */
export const BLOCK_N = { nx: 0, ny: 0 };

/**
 * A BLOCK'S OWN NORMAL: every block / board / panel a little out of plane (a whole-block tilt of −`tilt`, 0 or +`tilt`
 * picked by its hash) plus `bevel` px on its edges facing out. Brush it on the block's px (pb.brush({ nx, ny })).
 * Why: a lamp's falloff is smooth and the palette snap cuts it into contour arcs that run straight across a wall of
 * same-tone boards (rings, or camouflage blotches once wobbled). With each board tilted its own way the light's value
 * jumps at every seam (lights.normal × tilt: ±15 % at tilt 0.5, normal 0.3), so the bands step board by board —
 * the way a painter ends each band at a different height on each board — and the bevels catch the light on every
 * joint. Use with lights.normal 0.4–0.6 (light.md §13). Writes BLOCK_N; allocation-free.
 *
 *   const c = planks.at(y, x);                                   // vertical boards: swap the axes
 *   blockNormal(c, seed, { tilt: 0.5, swap: true });
 *   L.brush({ nx: BLOCK_N.nx, ny: BLOCK_N.ny }); L.put(x, y, …);
 *
 * @param {PatternCell} c the cell of createMasonry / createPlanks / createPanels at this px
 * @param {number} seed
 * @param {{ tilt?: number, bevel?: number, axis?: 'x' | 'y' | 'xy', swap?: boolean }} [o] tilt (0.4) · bevel px (1; 0 =
 *   none) · axis of the tilt ('x': left / right, for boards and bricks; 'y': up / down; 'xy' both) · swap: the cell
 *   came from swapped axes (vertical boards: at(y, x)), so its lx / ly are the layer's y / x
 * @returns {{ nx: number, ny: number }}
 */
export function blockNormal(c, seed, o = {}) {
  const t = o.tilt ?? 0.4, bv = o.bevel ?? 1, ax = o.axis ?? 'x', sw = !!o.swap;
  const h = hash2(Math.floor(c.cx), Math.floor(c.cy), seed + 91), h2 = hash2(Math.floor(c.cy), Math.floor(c.cx), seed + 92);
  let nx = ax !== 'y' ? t * (Math.floor(h * 3) - 1) : 0, ny = ax !== 'x' ? t * (Math.floor(h2 * 3) - 1) : 0;
  if (bv > 0) {
    // the cell's own axes: lx along its row, ly across; the joint px are lx < 1 / ly < 1
    const a = c.lx, b = c.ly, w = c.w, hh = c.h;
    const e1 = a <= bv ? -1 : a >= w - bv ? 1 : 0, e2 = b <= bv ? -1 : b >= hh - bv ? 1 : 0;
    const ex = sw ? e2 : e1, ey = sw ? e1 : e2;
    if (ex) nx = 0.75 * ex;
    if (ey) ny = 0.75 * ey;
  }
  BLOCK_N.nx = nx; BLOCK_N.ny = ny;
  return BLOCK_N;
}
