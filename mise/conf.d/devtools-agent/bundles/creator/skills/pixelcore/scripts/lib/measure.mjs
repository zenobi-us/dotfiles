// @ts-check
// measure — rows that say WHERE a picture falls short, each pure (images and typed arrays in, numbers and one line of
// text out). round.mjs prints them and feeds their gaps to the levers; record.mjs uses the motion ones.
//   repetition       per plane and screen region: silhouettes that are one shape over and over (a stamped field);
//                    massOutlines: whole masses of a plane that share one outline at other sizes; ruledRuns
//   layoutDistance   per screen region: colour and value distance to the reference, the worst regions by name
//   keyMotion        the light (or sun) view over time on px where nothing else moves: does the key move at all
//   massMotion       the area-weighted motion share, and whether each large mass (a plane) moves
//   farBand          contrast and darks of the planes behind the play plane, against the reference at the same px
//   midShare         the mid value plane's share against the reference
//   figureParts / figureClip   a figure's parts against the local background, per state over a whole clip
//   lookChecks       the measured items of the look list (routes.mjs LOOK), one row each

import { imageToOklab, oklabToRgb, resizeBox, rgbToOklab, toHex } from './image.mjs';
import { regionName } from './coverage.mjs';
import { gridFor } from './frame.mjs';
import { LOOK, ROUTES, kindFor, lookLine } from './routes.mjs';
import { figureRead, shapeBox, shapePx } from './region.mjs';
import { PLANE_LIGHT, bandMap, bandsFromDepth, depthZ, lightValues, unlitMask } from '../look.mjs';

/** @typedef {{ width: number, height: number, data: Uint8Array | Uint8ClampedArray }} Img */

/** linear-ish luma 0..1 per px (Rec. 709 on the sRGB bytes, as look.mjs) @param {Img} img */
function lumaOf(img) {
  const N = img.width * img.height, d = img.data, L = new Float32Array(N);
  for (let i = 0, p = 0; i < N; i++, p += 4) L[i] = (0.2126 * d[p] + 0.7152 * d[p + 1] + 0.0722 * d[p + 2]) / 255;
  return L;
}

/** @param {number} x @param {number} y @param {number} W @param {number} H */
const nineAt = (x, y, W, H) => Math.min(2, Math.floor((3 * y) / H)) * 3 + Math.min(2, Math.floor((3 * x) / W));
/** @param {number} k 0..8, row by row */
const nineName = (k) => regionName(k % 3, Math.floor(k / 3));

// ---------------------------------------------------------------- repetition

/**
 * Limits of the repetition row (starting values; a hand-drawn reference measures 0 %, engine scenes built from kits
 * 3 to 12 %, a field of one stamped shape 60 % and more).
 * grid: a silhouette is compared on a grid x grid occupancy map of its own box, so size does not count · tol: mean
 * occupancy difference under which two silhouettes are the same shape · aspect: their width / height may differ by this
 * (log) · scale: their linear size by this factor · twins: twins a shape needs to count as repeated (4 instances) ·
 * minArea, minW, minH: px a region needs to be a shape · maxFill: a fuller box is a plank or a brick (built parts
 * repeat by design) · maxFrame: a region over this share of the frame is a field, not a shape · minShapes: shapes a
 * plane or region needs to be judged · minShare: % of the frame a plane must hold · share: % of the shapes that may
 * repeat · margin: points the reference's own share may be passed by.
 * cell, joint, like: a region is a CELL OF A TILED MATERIAL, not a shape, when its box is no longer than `cell` of the
 * frame's shorter side and regions of like size (box sides within e^like) lie edge to edge with it (a gap of `joint`
 * of its shorter box side or 2 px) on both axes, or three or more of them: bricks, tiles, boards, scales. Things that
 * recur with space between them (heads of a row of trees, caps of a field of mounds) stay shapes at any size.
 */
export const REPEAT = Object.freeze({ grid: 8, tol: 0.16, aspect: 0.3, scale: 2.5, fill: 0.12, twins: 3, minArea: 30, minW: 6, minH: 5, maxFill: 0.88, minFill: 0.15,
  maxFrame: 0.05, minShapes: 12, minShare: 5, share: 14, margin: 10, row: 2, cell: 0.08, joint: 0.2, like: 0.4 });

/**
 * The px floors of the repetition row for a W x H frame: REPEAT.minW / minH / minArea / row are the smallest
 * silhouette that can be compared at all, so they hold as whole px up to a shorter side of 360 and grow with the
 * frame past it (a 6 x 5 px region of a 960 x 540 frame is a mark, not a shape).
 * @param {number} W @param {number} H
 */
export function repeatFloors(W, H) {
  const k = Math.max(1, Math.min(W, H) / 360);
  return { minW: Math.round(REPEAT.minW * k), minH: Math.round(REPEAT.minH * k), minArea: Math.round(REPEAT.minArea * k * k), row: Math.round(REPEAT.row * k),
    cell: Math.max(REPEAT.minW * 2, Math.round(REPEAT.cell * Math.min(W, H))) };
}

/**
 * Mechanical regularity: how many of a picture's shapes are the same silhouette over and over. A shape is a
 * 4-connected region of one colour (pixel art: a tone step of a form, a cap, a foot, a patch); its silhouette is its
 * occupancy on an 8x8 grid of its own box, so two domes of different size are still the same shape. A shape with
 * REPEAT.twins twins or more anywhere in the frame is REPEATED (the twins may sit on other planes: one painter
 * stamped on four planes is one pattern). Rows of equal domes, a tiled scallop and heaps of equal balls repeat most
 * of their shapes; drawn heaps repeat none. Planks, bricks and thin lines (full boxes) are left out, and so is every
 * cell of a tiled material, whatever its outline (a chipped brick among bricks): REPEAT.cell.
 * Give it the ALBEDO view when there is one: on the lit frame the bands of a light (a shaft, a pool's steps) are
 * one-colour regions too, and they are light, not shapes.
 * @param {Img} img the frame at native px (the albedo view when at hand)
 * @param {{ band?: ArrayLike<number> | null, bandNames?: string[], marks?: Uint8Array | null }} [o] band: a plane index per px (look.mjs bandMap)
 *   with the planes' names: the row is then given per plane too · marks: a W x H array to fill for a picture of what
 *   was judged (1 a shape, 2 a repeated shape, 3 a cell of a tiled material, 0 nothing)
 * @returns {{ shapes: number, repeated: number, share: number, rows: number, region: string, cells: number,
 *   byRegion: { name: string, shapes: number, repeated: number, share: number }[],
 *   planes: { name: string, frame: number, shapes: number, repeated: number, share: number, rows: number, region: string }[],
 *   outlines: ReturnType<typeof massOutlines>, ruled: ReturnType<typeof ruledRuns> }}
 *   outlines, ruled: with `band`, the whole masses of each plane that share one outline (massOutlines) and the straight
 *   level edges of the planes behind the play plane (ruledRuns); empty without it ·
 *   cells: regions left out as cells of a tiled material ·
 *   shapes: silhouettes judged · repeated: those with REPEAT.twins twins or more · share: repeated / shapes in % ·
 *   rows: % of the repeated shapes that stand on a baseline two or more others share (rows of them) · region: the
 *   screen region with most repeated shapes · planes: the same per plane (frame = % of the frame it holds)
 */
export function repetition(img, o = {}) {
  const W = img.width, H = img.height, N = W * H, d = img.data, R = REPEAT, G = R.grid, GG = G * G;
  const band = o.band && o.band.length === N ? o.band : null, names = o.bandNames ?? [];
  const key = new Int32Array(N), lab = new Int32Array(N).fill(-1), stack = new Int32Array(N);
  for (let i = 0, p = 0; i < N; i++, p += 4) key[i] = (d[p] << 16) | (d[p + 1] << 8) | d[p + 2];
  // one-colour regions: px count and box
  /** @type {number[]} */ const rn = [], rx0 = [], ry0 = [], rx1 = [], ry1 = [], rs = [];
  for (let s0 = 0; s0 < N; s0++) {
    if (lab[s0] >= 0) continue;
    const id = rn.length, k = key[s0];
    let sp = 0, n = 0, x0 = W, y0 = H, x1 = -1, y1 = -1;
    stack[sp++] = s0; lab[s0] = id;
    while (sp) {
      const i = stack[--sp], x = i % W, y = (i - x) / W;
      n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && lab[i - 1] < 0 && key[i - 1] === k) { lab[i - 1] = id; stack[sp++] = i - 1; }
      if (x < W - 1 && lab[i + 1] < 0 && key[i + 1] === k) { lab[i + 1] = id; stack[sp++] = i + 1; }
      if (y > 0 && lab[i - W] < 0 && key[i - W] === k) { lab[i - W] = id; stack[sp++] = i - W; }
      if (y < H - 1 && lab[i + W] < 0 && key[i + W] === k) { lab[i + W] = id; stack[sp++] = i + W; }
    }
    rn.push(n); rx0.push(x0); ry0.push(y0); rx1.push(x1); ry1.push(y1); rs.push(s0);
  }
  // the shapes: big enough, not a full box, not a field, not a cell of a tiled material
  const slot = new Int32Array(rn.length).fill(-1), F = repeatFloors(W, H);
  /** @type {number[]} */ const ids = [];
  // every region that could be a cell or a cell's neighbour (small boxes), bucketed by place
  const bs = Math.max(8, F.cell), bw = Math.ceil(W / bs), bh = Math.ceil(H / bs);
  /** @type {number[][]} */ const bucket = Array.from({ length: bw * bh }, () => []);
  for (let r = 0; r < rn.length; r++) {
    const w = rx1[r] - rx0[r] + 1, h = ry1[r] - ry0[r] + 1;
    if (w < 3 || h < 2 || Math.max(w, h) > F.cell * 1.5 || rn[r] < w * h * 0.4) continue;
    bucket[Math.min(bh - 1, Math.floor(((ry0[r] + ry1[r]) >> 1) / bs)) * bw + Math.min(bw - 1, Math.floor(((rx0[r] + rx1[r]) >> 1) / bs))].push(r);
  }
  const isCell = (/** @type {number} */ r) => {
    const w = rx1[r] - rx0[r] + 1, h = ry1[r] - ry0[r] + 1;
    if (Math.max(w, h) > F.cell) return false;
    const g = Math.max(2, Math.round(R.joint * Math.min(w, h))), cx = (rx0[r] + rx1[r]) / 2, cy = (ry0[r] + ry1[r]) / 2;
    const bx = Math.floor(cx / bs), by = Math.floor(cy / bs);
    let n = 0, hor = 0, ver = 0;
    for (let yy = Math.max(0, by - 2); yy <= Math.min(bh - 1, by + 2); yy++) for (let xx = Math.max(0, bx - 2); xx <= Math.min(bw - 1, bx + 2); xx++) for (const q of bucket[yy * bw + xx]) {
      if (q === r) continue;
      const qw = rx1[q] - rx0[q] + 1, qh = ry1[q] - ry0[q] + 1;
      // of like size; the region itself may be a FRAGMENT of a cell (cut by the frame's edge or by what stands in
      // front), so its neighbours may be up to three times its size, never much smaller
      const lw = Math.log(qw / w), lh = Math.log(qh / h);
      if (lw < -R.like || lh < -R.like || lw > 1.1 || lh > 1.1) continue;
      // edge to edge: the boxes come within a joint of each other and overlap along the other axis
      const gx = Math.max(rx0[q] - rx1[r], rx0[r] - rx1[q]) - 1, gy = Math.max(ry0[q] - ry1[r], ry0[r] - ry1[q]) - 1;
      if (gx > g || gy > g || (gx > 0 && gy > 0)) continue;
      n++;
      if (gx >= gy) hor++; else ver++;
    }
    return n >= 3 || (hor > 0 && ver > 0);
  };
  let cells = 0;
  for (let r = 0; r < rn.length; r++) {
    const w = rx1[r] - rx0[r] + 1, h = ry1[r] - ry0[r] + 1, fill = rn[r] / (w * h);
    if (rn[r] < F.minArea || w < F.minW || h < F.minH || rn[r] > N * R.maxFrame || fill > R.maxFill || fill < R.minFill) continue;
    if (isCell(r)) { cells++; slot[r] = -2; continue; }
    slot[r] = ids.length; ids.push(r);
  }
  const S = ids.length, occ = new Float32Array(S * GG), cnt = new Float32Array(GG);
  for (let i = 0; i < N; i++) {
    const s = slot[lab[i]];
    if (s < 0) continue;
    const r = ids[s], x = (i % W) - rx0[r], y = Math.floor(i / W) - ry0[r], w = rx1[r] - rx0[r] + 1, h = ry1[r] - ry0[r] + 1;
    occ[s * GG + Math.floor((y * G) / h) * G + Math.floor((x * G) / w)]++;
  }
  const asp = new Float32Array(S), fill = new Float32Array(S), size = new Float32Array(S);
  for (let s = 0; s < S; s++) {
    const r = ids[s], w = rx1[r] - rx0[r] + 1, h = ry1[r] - ry0[r] + 1;
    cnt.fill(0);
    for (let y = 0; y < h; y++) { const gy = Math.floor((y * G) / h) * G; for (let x = 0; x < w; x++) cnt[gy + Math.floor((x * G) / w)]++; }
    for (let k = 0; k < GG; k++) occ[s * GG + k] = cnt[k] ? occ[s * GG + k] / cnt[k] : 0;
    asp[s] = Math.log(w / h); fill[s] = rn[r] / (w * h); size[s] = Math.sqrt(rn[r]);
  }
  const twins = new Uint16Array(S), lim = R.tol * GG;
  for (let a = 0; a < S; a++) {
    const oa = a * GG;
    for (let b = a + 1; b < S; b++) {
      if (Math.abs(asp[a] - asp[b]) > R.aspect || Math.abs(fill[a] - fill[b]) > R.fill) continue;
      const sc = size[a] / size[b];
      if (sc > R.scale || sc * R.scale < 1) continue;
      let dsum = 0;
      const ob = b * GG;
      for (let k = 0; k < GG && dsum <= lim; k++) dsum += Math.abs(occ[oa + k] - occ[ob + k]);
      if (dsum <= lim) { twins[a]++; twins[b]++; }
    }
  }
  // where they are: screen regions and planes; rows = repeated shapes on a shared baseline
  const nb = band ? names.length : 0, regS = new Uint32Array(9), regR = new Uint32Array(9);
  const plS = new Uint32Array(Math.max(1, nb)), plR = new Uint32Array(Math.max(1, nb)), plRow = new Uint32Array(Math.max(1, nb)), plReg = new Uint32Array(Math.max(1, nb) * 9), plPx = new Uint32Array(Math.max(1, nb));
  if (band) for (let i = 0; i < N; i++) { const k = band[i]; if (k >= 0 && k < nb) plPx[k]++; }
  const base = new Uint16Array(H + 3);
  for (let s = 0; s < S; s++) if (twins[s] >= R.twins) base[ry1[ids[s]]]++;
  let repeated = 0, inRows = 0;
  for (let s = 0; s < S; s++) {
    const r = ids[s], cx = (rx0[r] + rx1[r]) >> 1, cy = (ry0[r] + ry1[r]) >> 1, g = nineAt(cx, cy, W, H), rep = twins[s] >= R.twins;
    const k = band ? band[rs[r]] : -1;
    regS[g]++;
    if (k >= 0 && k < nb) plS[k]++;
    if (!rep) continue;
    repeated++; regR[g]++;
    let mates = -1;
    for (let y = Math.max(0, ry1[r] - F.row); y <= Math.min(H - 1, ry1[r] + F.row); y++) mates += base[y];
    if (mates >= 2) inRows++;
    if (k >= 0 && k < nb) { plR[k]++; plReg[k * 9 + g]++; if (mates >= 2) plRow[k]++; }
  }
  if (o.marks && o.marks.length === N) for (let i = 0; i < N; i++) { const s = slot[lab[i]]; o.marks[i] = s === -2 ? 3 : s < 0 ? 0 : twins[s] >= R.twins ? 2 : 1; }
  const topOf = (/** @type {ArrayLike<number>} */ a, /** @type {number} */ off) => { let k = 0; for (let r = 1; r < 9; r++) if (a[off + r] > a[off + k]) k = r; return a[off + k] ? nineName(k) : ''; };
  const pc = (/** @type {number} */ a, /** @type {number} */ b) => (b ? +((100 * a) / b).toFixed(1) : 0);
  const planes = [];
  for (let k = 0; k < nb; k++) if (plPx[k]) planes.push({ name: names[k], frame: pc(plPx[k], N), shapes: plS[k], repeated: plR[k], share: pc(plR[k], plS[k]), rows: Math.round(pc(plRow[k], plR[k])), region: topOf(plReg, k * 9) });
  const byRegion = [];
  for (let g = 0; g < 9; g++) byRegion.push({ name: nineName(g), shapes: regS[g], repeated: regR[g], share: pc(regR[g], regS[g]) });
  return { shapes: S, repeated, share: pc(repeated, S), rows: Math.round(pc(inRows, repeated)), region: topOf(regR, 0), cells, byRegion, planes,
    outlines: band ? massOutlines(band, names, W, H) : [], ruled: band ? ruledRuns(key, band, names, W, H) : [] };
}

/**
 * Limits of the outline rows. A MASS is a rise of a plane's upper outline (its skyline against what lies behind it)
 * between two feet: `rise` = the least it stands over its feet and `width` its least width, as shares of the frame's
 * shorter side (never under minRise / minWidth px) · grid: its profile is read at this many places across its width,
 * as a share of its own height, so size does not count · tol: the mean difference under which two profiles are one
 * outline (a mirror image counts) · px: a profile is read in whole px, so two masses compared with EACH OTHER (a
 * row of three) may differ by `tol` plus this many px of the lower one's height · tail: a foot ends where the rise
 * falls under this share of the height ·
 * ruled: a row is RULED when level edges of bands of one colour (`band` rows deep or more, in pieces of `piece` of
 * the frame's width or longer) add up to this share of the width; a plane is named with `ruledRows` to `ruledMost`
 * such rows.
 */
export const OUTLINE = Object.freeze({ rise: 0.03, width: 0.04, minRise: 4, minWidth: 6, grid: 12, tol: 0.08, px: 0.5, tail: 0.08, ruled: 0.25, piece: 0.0625, ruledRows: 2, ruledMost: 6, band: 2 });

/**
 * Whole masses of a plane that share ONE OUTLINE at different sizes: a row of mounds, crowns or roofs drawn from one
 * profile and only scaled. The repetition row cannot see them (a patterned mass is many small one-colour regions, not
 * one silhouette) and a px-for-px copy check needs equal sizes. Read from the depth planes alone, whatever the masses
 * are painted with: per plane its upper outline against the planes behind it, cut into rises between two feet; each
 * rise's profile over its own foot line, at OUTLINE.grid places, as a share of its own height. Two masses are one
 * outline when the profiles differ by under OUTLINE.tol on average, their proportions by under REPEAT.aspect (log) and
 * their sizes by under REPEAT.scale; a family is every mass joined to another this way. A full box (a wall, a post: REPEAT.maxFill) is a built part and is left out.
 * @param {ArrayLike<number>} band a plane index per px, near to far (look.mjs bandMap) @param {string[]} names the planes' names
 * @param {number} W @param {number} H
 * @returns {{ plane: string, masses: number, alike: number, row: boolean, close: number, boxes: number[][], text: string }[]}
 *   one entry per plane with two masses or more, most alike first · alike: the masses of its largest family (1 = none
 *   alike) · row: the family stands on one baseline · close: with `row`, how many of them are one outline with
 *   each other, pair by pair (0 without a row) · boxes: [x, y, w, h] px of the family's masses
 */
export function massOutlines(band, names, W, H) {
  const O = OUTLINE, R = REPEAT, side = Math.min(W, H), G = O.grid;
  const minRise = Math.max(O.minRise, Math.round(O.rise * side)), minW = Math.max(O.minWidth, Math.round(O.width * side));
  const top = new Int32Array(W), ok = new Uint8Array(W), h = new Float32Array(W);
  let last = -1;
  for (let i = 0; i < band.length; i++) if (band[i] > last) last = band[i];
  const out = [];
  for (let k = 0; k < names.length; k++) {
    if (k >= last || names[k] === 'fore') continue;                     // nothing lies behind the farthest plane
    // the plane's upper outline: its first px from the top, where what lies above is farther
    let any = false;
    for (let x = 0; x < W; x++) {
      let y = 0;
      while (y < H && band[y * W + x] !== k) y++;
      top[x] = y; ok[x] = y > 0 && y < H && band[(y - 1) * W + x] > k ? 1 : 0;
      if (ok[x]) any = true;
    }
    if (!any) continue;
    /** @type {{ x0: number, x1: number, y: number, hh: number, sig: Float32Array, asp: number, size: number, foot: number }[]} */ const masses = [];
    const take = (/** @type {number} */ a, /** @type {number} */ b) => {
      // the rise over its foot line, the tails cut off, the foot line laid again
      for (let pass = 0; pass < 2 && b - a + 1 >= minW; pass++) {
        let hh = 0;
        for (let x = a; x <= b; x++) { h[x] = Math.max(0, top[a] + ((top[b] - top[a]) * (x - a)) / Math.max(1, b - a) - top[x]); if (h[x] > hh) hh = h[x]; }
        if (hh < minRise) return;
        let na = a, nb = b;
        while (na < nb && h[na] < O.tail * hh) na++;
        while (nb > na && h[nb] < O.tail * hh) nb--;
        na = Math.max(a, na - 1); nb = Math.min(b, nb + 1);
        if (pass === 0 && (na !== a || nb !== b)) { a = na; b = nb; continue; }
        let sum = 0;
        for (let x = a; x <= b; x++) sum += h[x];
        const w = b - a + 1;
        if (w < minW || a <= 0 || b >= W - 1 || sum / (w * hh) > R.maxFill) return;
        const sig = new Float32Array(G), cnt = new Float32Array(G);
        for (let x = a; x <= b; x++) { const g = Math.min(G - 1, Math.floor(((x - a) * G) / w)); sig[g] += h[x] / hh; cnt[g]++; }
        for (let g = 0; g < G; g++) sig[g] = cnt[g] ? sig[g] / cnt[g] : 0;
        let ty = H;
        for (let x = a; x <= b; x++) if (top[x] < ty) ty = top[x];
        masses.push({ x0: a, x1: b, y: ty, hh, sig, asp: Math.log(w / hh), size: Math.sqrt(sum), foot: (top[a] + top[b]) / 2 });
        return;
      }
    };
    // rises between feet: the turning points of the outline, a turn counting from minRise px (a zigzag with hysteresis)
    for (let s0 = 0; s0 < W;) {
      if (!ok[s0]) { s0++; continue; }
      let t = s0;
      while (t + 1 < W && ok[t + 1]) t++;
      let foot = s0, peak = -1, lowAt = s0, highAt = s0;        // top[] is y: a smaller y stands higher
      for (let x = s0; x <= t; x++) {
        if (peak < 0) {
          if (top[x] > top[lowAt]) lowAt = x;
          if (top[x] < top[highAt]) highAt = x;
          if (top[x] <= top[lowAt] - minRise) { foot = lowAt; peak = x; highAt = x; }                 // it has risen from its lowest point
        } else {
          if (top[x] < top[highAt]) highAt = x;
          if (top[x] >= top[highAt] + minRise) {
            // it has come down: the next foot is the lowest point before it rises again
            let f = x;
            while (f + 1 <= t && top[f + 1] >= top[f]) f++;
            take(foot, f);
            foot = f; peak = -1; lowAt = f; highAt = f; x = f;
          }
        }
      }
      s0 = t + 1;
    }
    if (masses.length < 2) continue;
    const M = masses.length, par = masses.map((_, i) => i), dist = new Float32Array(M * M).fill(9);
    const find = (/** @type {number} */ i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
    for (let a = 0; a < M; a++) for (let b = a + 1; b < M; b++) {
      const A = masses[a], B = masses[b], sc = A.size / B.size;
      if (Math.abs(A.asp - B.asp) > R.aspect || sc > R.scale || sc * R.scale < 1) continue;
      let d0 = 0, d1 = 0;
      for (let g = 0; g < G; g++) { d0 += Math.abs(A.sig[g] - B.sig[g]); d1 += Math.abs(A.sig[g] - B.sig[G - 1 - g]); }
      dist[a * M + b] = dist[b * M + a] = Math.min(d0, d1) / G;
      if (Math.min(d0, d1) / G <= O.tol) par[find(a)] = find(b);
    }
    /** @type {Map<number, number[]>} */ const fam = new Map();
    for (let i = 0; i < M; i++) { const r = find(i); if (!fam.has(r)) fam.set(r, []); /** @type {number[]} */ (fam.get(r)).push(i); }
    const big = [...fam.values()].sort((p, q) => q.length - p.length)[0];
    const feet = big.map((i) => masses[i].foot).sort((p, q) => p - q), mid = feet[feet.length >> 1];
    const onRow = (/** @type {number} */ i) => Math.abs(masses[i].foot - mid) <= Math.max(2, 0.02 * H);
    const row = big.length >= 3 && big.filter(onRow).length >= big.length * 0.75;
    // the members on the baseline that are one outline with EACH other (no chain of near likenesses), to the
    // tolerance plus what whole px cost a small profile
    /** @type {number[]} */ const close = [];
    for (const i of big.filter(onRow)) if (close.every((j) => dist[i * M + j] <= O.tol + O.px / Math.min(masses[i].hh, masses[j].hh))) close.push(i);
    const ws = big.map((i) => masses[i].x1 - masses[i].x0 + 1).sort((p, q) => p - q);
    out.push({ plane: names[k], masses: M, alike: big.length, row, close: row ? close.length : 0, boxes: big.map((i) => [masses[i].x0, masses[i].y, masses[i].x1 - masses[i].x0 + 1, Math.round(masses[i].hh)]),
      text: big.length > 1 ? `the ${names[k]} plane: ${big.length} of its ${M} masses share one outline, only scaled (${ws[0]} to ${ws[ws.length - 1]} px wide)${row ? ', in a row on one baseline' : ''}` : '' });
  }
  return out.sort((p, q) => q.alike - p.alike);
}

/**
 * Straight level edges on the planes behind the play plane: the edge of a band of ONE colour, OUTLINE.band rows deep
 * or more, inside a plane or along its top. A row is RULED when such edges, in pieces of OUTLINE.piece of the frame's
 * width or longer, add up to OUTLINE.ruled of the width on that one row (a rail cut by posts is still one line). One
 * is a horizon; OUTLINE.ruledRows of them on a plane read as rails, a road or ruled paper. Not bands: a thin joint
 * between courses, the rows of a texture, tiles shorter than a piece; and a plane with more than OUTLINE.ruledMost
 * such rows is a material laid in courses, not rails. Not judged: the near frame, the play plane, the farthest plane.
 * @param {ArrayLike<number>} key a colour per px (r << 16 | g << 8 | b) @param {ArrayLike<number>} band a plane index
 * per px, near to far @param {string[]} names @param {number} W @param {number} H
 * @returns {{ plane: string, rows: number, longest: number, y: number, text: string }[]} the planes with ruled rows ·
 *   longest: the most px of ruled edge on one row · y: that row
 */
export function ruledRuns(key, band, names, W, H) {
  const O = OUTLINE, need = Math.max(8, Math.round(O.ruled * W)), piece = Math.max(6, Math.round(O.piece * W)), play = names.indexOf('play'), deep = O.band;
  let last = -1;
  for (let i = 0; i < band.length; i++) if (band[i] > last) last = band[i];
  // is the px at (x, y) the edge of a band of its own colour `deep` rows deep, going `dir` (-1 up, 1 down)?
  const thick = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ dir) => {
    for (let n = 1; n < deep; n++) { const yy = y + dir * n; if (yy < 0 || yy >= H || key[yy * W + x] !== key[y * W + x]) return false; }
    return true;
  };
  const out = [];
  for (let k = play + 1; k < Math.min(last, names.length); k++) {
    if (names[k] === 'fore' || names[k] === 'play') continue;
    let rows = 0, longest = 0, at = -1, prevRow = -9;
    for (let y = 0; y < H - 1; y++) {
      // the band above the edge, and the band under it: one colour along the piece, `deep` rows deep
      let up = 0, low = 0, sumUp = 0, sumLow = 0;
      for (let x = 0; x <= W; x++) {
        let u = false, l = false;
        if (x < W) {
          const i = y * W + x, a = band[i], b = band[i + W];
          // an edge of plane k: both px on it and of two colours, or its top against a farther plane
          const edge = b === k && ((a === k && key[i] !== key[i + W]) || a > k);
          u = edge && thick(x, y, -1) && (up === 0 || key[i] === key[i - 1]);
          l = edge && thick(x, y + 1, 1) && (low === 0 || key[i + W] === key[i + W - 1]);
        }
        if (u) up++; else { if (up >= piece) sumUp += up; up = 0; }
        if (l) low++; else { if (low >= piece) sumLow += low; low = 0; }
      }
      const best = Math.max(sumUp, sumLow);
      if (best >= need) { if (y - prevRow > 1) rows++; prevRow = y; if (best > longest) { longest = best; at = y; } }
    }
    if (rows >= O.ruledRows && rows <= O.ruledMost) out.push({ plane: names[k], rows, longest, y: at,
      text: `the ${names[k]} plane: ${rows} straight level edges each run ${Math.round(O.ruled * 100)} % of the frame's width or more (the longest ${longest} px, at row ${at}): ruled runs read as a rail or a road. Step the edge, let shapes cross it, or end it short` });
  }
  return out.sort((p, q) => q.rows - p.rows);
}

/**
 * The repetition row's verdict. Judged: the whole frame, every screen region and every plane that holds
 * REPEAT.minShare % of the frame, each with REPEAT.minShapes shapes or more. Open when one repeats more of its shapes
 * than REPEAT.share % AND than the reference's own worst (its frame or its most repetitive screen region) plus the
 * margin: a reference built from repeated parts repeats too. Worst first; the text names the plane or region.
 * A plane whose whole masses share one outline REPEAT.twins + 1 times or more (massOutlines), or REPEAT.twins times
 * in a row on one baseline when those agree closely with each other (massOutlines `close`: a view may show only a
 * few of a row that runs on), is open by itself, however few shapes it has: its item counts masses, not shapes. Ruled runs (ruledRuns) are passed on as `ruled`, a
 * row to print: they never open the gate (a level horizon and the bands of a calm water are ruled by nature).
 * @param {ReturnType<typeof repetition>} now @param {ReturnType<typeof repetition> | null} [ref]
 * @returns {{ gap: number, limit: number, items: { where: string, share: number, shapes: number, rows: number, gap: number, text: string }[], text: string,
 *   ruled: ReturnType<typeof ruledRuns> }}
 *   gap: the worst row's, in margins (> 0 = open)
 */
export function repetitionGate(now, ref = null) {
  const R = REPEAT;
  // the reference's own worst: its frame, or its most repetitive screen region (a frame as good as its reference has no gap)
  let refMax = ref ? ref.share : 0;
  if (ref) for (const g of ref.byRegion) if (g.shapes >= R.minShapes && g.share > refMax) refMax = g.share;
  const limit = Math.max(R.share, refMax + R.margin);
  /** @type {{ where: string, share: number, shapes: number, rows: number, kind: string }[]} */
  const rows = [{ where: 'the frame', share: now.share, shapes: now.shapes, rows: now.rows, kind: 'frame' }];
  for (const p of now.planes) if (p.frame >= R.minShare && p.name !== 'fore') rows.push({ where: `the ${p.name} plane${p.region ? ` (${p.region})` : ''}`, share: p.share, shapes: p.shapes, rows: p.rows, kind: 'plane' });
  for (const g of now.byRegion) rows.push({ where: `the ${g.name}`, share: g.share, shapes: g.shapes, rows: now.rows, kind: 'region' });
  // ONE family (a silhouette seen R.twins + 1 times) is the smallest thing the row can find: in a region or a plane
  // of a few dozen shapes it is already over the limit by itself, so there it takes two families' worth of shapes
  const few = (/** @type {typeof rows[number]} */ p) => p.kind !== 'frame' && Math.round((p.share * p.shapes) / 100) < 2 * (R.twins + 1);
  const items = rows.filter((p) => p.shapes >= R.minShapes && !few(p)).map((p) => ({
    where: p.where, share: p.share, shapes: p.shapes, rows: p.rows, gap: +((p.share - limit) / R.margin).toFixed(3),
    text: `${p.where}: ${Math.round(p.share)} % of its ${p.shapes} shapes are one silhouette repeated ${R.twins + 1} times or more${p.rows >= 40 ? `, ${p.rows} % of them in rows on a shared baseline` : ''}${ref ? ` (reference ${Math.round(ref.share)} %)` : ''}`,
  }));
  for (const o of now.outlines ?? []) {
    // (three in a row count only when the three agree closely with each other: a chain of near likenesses is not a row of one thing)
    const small = o.alike < R.twins + 1 && o.row && (o.close ?? 0) >= R.twins;
    if (o.alike < R.twins + 1 && !small) continue;
    items.push({ where: `the ${o.plane} plane`, share: +((100 * o.alike) / o.masses).toFixed(1), shapes: o.masses, rows: o.row ? 100 : 0, gap: +(small ? 1 : o.alike / (R.twins + 1)).toFixed(3), text: o.text });
  }
  items.sort((a, b) => b.gap - a.gap);
  const open = items.filter((i) => i.gap > 0);
  return { gap: items.length ? items[0].gap : -1, limit, items, text: open.slice(0, 3).map((i) => i.text).join('; '), ruled: now.ruled ?? [] };
}

// ---------------------------------------------------------------- layout against the reference

/**
 * Limits of the layout row: the picture is compared with the reference on a grid of cols x rows SQUARE cells in the
 * frame's own aspect (64x36 at 16:9; lib/frame.mjs gridFor) of mean Oklab colours (refkit
 * compare's layout dE: 100 x the distance). A cell is OFF at `cell` or more; a screen region is named when its mean
 * distance reaches `region`; the row is open when `share` % of the frame or more is off.
 */
export const LAYOUT = Object.freeze({ cols: 64, rows: 36, cell: 14, region: 13, share: 22 });

/**
 * Colour and value distance to the reference, per screen region. Both images are box-reduced to the layout grid (so a
 * figure a few px off does not count, a wrong-coloured field does); per region (the nine of the screen, row by row):
 * the mean distance, how much lighter or darker and which way the hue is off, with both mean colours.
 * @param {Img} now @param {Img} ref any sizes (the reference is stretched to the frame's shape)
 * @returns {{ dE: number, offShare: number, grid: number[], regions: { name: string, dE: number, dL: number, dC: number, off: number, now: string, ref: string, how: string }[],
 *   worst: { name: string, dE: number, dL: number, dC: number, off: number, now: string, ref: string, how: string }[], gap: number, text: string }}
 *   dE: the mean over the grid (refkit's layout dE) · offShare: % of the grid at LAYOUT.cell or more · dL: mean L
 *   difference x 100 (+ = lighter than the reference) · dC: mean chroma-plane distance x 100 · worst: the regions at
 *   LAYOUT.region or more, worst first · gap: in margins (> 0 = open)
 */
export function layoutDistance(now, ref) {
  // the grid keeps the frame's aspect: 64 x 36 at 16:9, 36 x 64 upright, 48 x 48 square (about the same count of square cells)
  const [gc, gr] = gridFor(now.width, now.height, LAYOUT.cols * LAYOUT.rows), G = { ...LAYOUT, cols: gc, rows: gr };
  const a = imageToOklab(resizeBox(/** @type {any} */ (now), G.cols, G.rows)), b = imageToOklab(resizeBox(/** @type {any} */ (ref), G.cols, G.rows));
  const sum = new Float64Array(9 * 12), cnt = new Uint32Array(9);
  let total = 0, off = 0;
  for (let y = 0; y < G.rows; y++) for (let x = 0; x < G.cols; x++) {
    const i = (y * G.cols + x) * 3, r = nineAt(x, y, G.cols, G.rows), o = r * 12;
    const dl = a[i] - b[i], da = a[i + 1] - b[i + 1], db = a[i + 2] - b[i + 2], d = 100 * Math.hypot(dl, da, db);
    total += d; cnt[r]++;
    sum[o] += d; sum[o + 1] += dl; sum[o + 2] += da; sum[o + 3] += db; sum[o + 4] += Math.abs(dl); sum[o + 5] += Math.hypot(da, db);
    for (let k = 0; k < 3; k++) { sum[o + 6 + k] += a[i + k]; sum[o + 9 + k] += b[i + k]; }
    if (d >= G.cell) off++;
    if (d >= G.cell) cnt[r] += 1 << 16;                                             // off cells in the high half
  }
  const hexOf = (/** @type {number} */ L, /** @type {number} */ A, /** @type {number} */ B) => { const c = oklabToRgb(L, A, B); return toHex(c[0], c[1], c[2]); };
  const regions = [];
  for (let r = 0; r < 9; r++) {
    const o = r * 12, n = Math.max(1, cnt[r] & 0xffff), offN = cnt[r] >>> 16;
    const dL = (100 * sum[o + 1]) / n, da = (100 * sum[o + 2]) / n, db = (100 * sum[o + 3]) / n, aL = (100 * sum[o + 4]) / n, aC = (100 * sum[o + 5]) / n;
    // the mean shift when there is one; else the cells differ both ways (other shapes, stripes where a field should be)
    /** @type {string[]} */ const how = [];
    if (Math.abs(dL) >= 3) how.push(`${dL > 0 ? 'lighter' : 'darker'} by ${Math.abs(dL).toFixed(0)}`);
    if (Math.hypot(da, db) >= 2) how.push(Math.abs(db) >= Math.abs(da) ? (db < 0 ? 'bluer' : 'yellower') : (da > 0 ? 'redder' : 'greener'));
    if (!how.length) how.push(aL >= aC ? `values off by ${aL.toFixed(0)} both ways (other shapes, or bands where the reference has a field)` : `colours off by ${aC.toFixed(0)} both ways`);
    regions.push({ name: nineName(r), dE: +(sum[o] / n).toFixed(1), dL: +dL.toFixed(1), dC: +Math.hypot(da, db).toFixed(1), off: Math.round((100 * offN) / n),
      now: hexOf(sum[o + 6] / n, sum[o + 7] / n, sum[o + 8] / n), ref: hexOf(sum[o + 9] / n, sum[o + 10] / n, sum[o + 11] / n), how: how.join(', ') });
  }
  const worst = regions.filter((r) => r.dE >= G.region).sort((p, q) => q.dE - p.dE);
  const offShare = (100 * off) / (G.cols * G.rows);
  const text = `layout dE ${(total / (G.cols * G.rows)).toFixed(1)}, ${Math.round(offShare)} % of the frame off the reference's colour`
    + (worst.length ? `: ${worst.slice(0, 3).map((r) => `${r.name} dE ${r.dE.toFixed(0)} (${r.how}; ${r.now} vs ${r.ref})`).join('; ')}` : '');
  return { dE: +(total / (G.cols * G.rows)).toFixed(2), offShare: +offShare.toFixed(1), grid: [G.cols, G.rows], regions, worst, gap: +((offShare - G.share) / G.share).toFixed(3), text };
}

// ---------------------------------------------------------------- key motion

/**
 * Limits of the key-motion row: a light px has changed when a channel moved more than `eps` (of 255); the key moves
 * visibly when `moving` % or more of the static px changed over the sample; under `still` % it does not move at all.
 */
export const KEY_MOTION = Object.freeze({ eps: 6, moving: 3, still: 0.5 });

/**
 * Does the key move? The light view (or the sun view: the key's own term) at two or more moments of a still camera,
 * compared on STATIC px only: px whose albedo is the same in every sample (nothing moved there), so a mover or its
 * drawing does not count as light.
 * @param {Img[]} lights the `sun` or `light` view per sample, one size, in time order (2 or more)
 * @param {{ albedos?: Img[] | null, finals?: Img[] | null, eps?: number }} [o] albedos: the albedo view per sample
 *   (same count): static = unchanged in all of them; without them `finals`, read loosely: static = the px of the lit
 *   frame that never change by more than 24 (then light that changes the frame hides itself: a lower bound)
 * @returns {{ samples: number, staticPx: number, staticShare: number, changed: number, mean: number, region: string, byRegion: number[], verdict: 'moves' | 'faint' | 'still' | 'n/a' }}
 *   staticShare: % of the frame that is static · changed: % of the static px whose light changed between the first
 *   sample and any later one · mean: the mean change of those px, in 1/255 · region: where most of it is · byRegion:
 *   changed % per screen region (nine)
 */
export function keyMotion(lights, o = {}) {
  const n = lights.length;
  if (n < 2) return { samples: n, staticPx: 0, staticShare: 0, changed: NaN, mean: NaN, region: '', byRegion: [], verdict: 'n/a' };
  const W = lights[0].width, H = lights[0].height, N = W * H, eps = o.eps ?? KEY_MOTION.eps;
  const stat = new Uint8Array(N).fill(1);
  const src = o.albedos && o.albedos.length === n ? o.albedos : o.finals && o.finals.length === n ? o.finals : null, tol = o.albedos && o.albedos.length === n ? 2 : 24;
  if (src) {
    const a = src[0].data;
    for (let k = 1; k < n; k++) {
      const b = src[k].data;
      for (let i = 0, p = 0; i < N; i++, p += 4) if (stat[i] && (Math.abs(a[p] - b[p]) > tol || Math.abs(a[p + 1] - b[p + 1]) > tol || Math.abs(a[p + 2] - b[p + 2]) > tol)) stat[i] = 0;
    }
  }
  const ch = new Uint8Array(N), mag = new Float32Array(N), a = lights[0].data;
  for (let k = 1; k < n; k++) {
    const b = lights[k].data;
    for (let i = 0, p = 0; i < N; i++, p += 4) {
      if (!stat[i]) continue;
      const d = Math.max(Math.abs(a[p] - b[p]), Math.abs(a[p + 1] - b[p + 1]), Math.abs(a[p + 2] - b[p + 2]));
      if (d > eps) { ch[i] = 1; if (d > mag[i]) mag[i] = d; }
    }
  }
  const rN = new Uint32Array(9), rC = new Uint32Array(9);
  let sp = 0, cp = 0, ms = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!stat[i]) continue;
    const r = nineAt(x, y, W, H);
    sp++; rN[r]++;
    if (ch[i]) { cp++; rC[r]++; ms += mag[i]; }
  }
  let top = 0;
  const byRegion = [];
  for (let r = 0; r < 9; r++) { byRegion.push(rN[r] ? +((100 * rC[r]) / rN[r]).toFixed(2) : 0); if (rC[r] > rC[top]) top = r; }
  const changed = sp ? (100 * cp) / sp : NaN;
  const verdict = !sp ? 'n/a' : changed >= KEY_MOTION.moving ? 'moves' : changed >= KEY_MOTION.still ? 'faint' : 'still';
  return { samples: n, staticPx: sp, staticShare: +((100 * sp) / N).toFixed(1), changed: Number.isFinite(changed) ? +changed.toFixed(2) : NaN, mean: cp ? +(ms / cp).toFixed(1) : 0,
    region: cp ? nineName(top) : '', byRegion, verdict: /** @type {'moves' | 'faint' | 'still' | 'n/a'} */ (verdict) };
}

/**
 * The key-motion row as text and gap. `claims`: what the page says of its key (renderer stats.key: cookie contrast,
 * drift px/s): a key reported as moving that does not change the light view is the open case; a key that makes no
 * such claim is reported, not gated.
 * @param {ReturnType<typeof keyMotion>} km @param {{ cookie?: number | null, drift?: number | null } | null} [claims]
 * @param {{ view?: string, seconds?: number | null }} [o]
 * @returns {{ gap: number, claimed: boolean, text: string }}
 */
export function keyMotionGate(km, claims = null, o = {}) {
  const claimed = !!claims && Number(claims.cookie) > 0 && Number(claims.drift) > 0;
  if (km.verdict === 'n/a') return { gap: -1, claimed, text: 'key motion not measured' };
  const over = o.seconds ? ` over ${o.seconds} s` : '', said = claimed ? `the page reports a cloud cookie of ${Number(/** @type {any} */ (claims).cookie).toFixed(2)} drifting ${Number(/** @type {any} */ (claims).drift).toFixed(0)} px/s` : '';
  const what = `${km.changed.toFixed(1)} % of the static px change in the ${o.view || 'light'} view${over}${km.region && km.changed > 0 ? ` (most in the ${km.region})` : ''}`;
  if (km.verdict === 'moves') return { gap: -1, claimed, text: `the key moves: ${what}` };
  const gap = claimed ? (KEY_MOTION.moving - km.changed) / KEY_MOTION.moving : -0.01;
  return { gap: +gap.toFixed(3), claimed, text: claimed ? `the key does NOT visibly move: ${what}, although ${said}` : `the key is ${km.verdict === 'still' ? 'still' : 'nearly still'}: ${what}` };
}

// ---------------------------------------------------------------- motion by area and by mass

/**
 * Limits of the mass rows: a mass is a depth plane that holds `minShare` % of the frame or more; it is STATIC when
 * under `still` % of its px ever change during the sample and BARELY moves under `barely` %. Px that change while
 * under `flicker` % of its cells shift in tone are MARKS passing over a steady mass when under `sparse` % of its px
 * are away from their usual tone (by `away` levels of 255) at any one sample, and FLICKER (a boil) when more are.
 */
export const MASS = Object.freeze({ minShare: 8, still: 1, barely: 6, cell: 16, tone: 1.5, coherent: 0.75, soft: 15, flicker: 5, travel: 0.5, sparse: 12, away: 10 });

/**
 * How much of each mass is AWAY from its own usual tone at one sample, on average (%). A px's usual tone is the end of
 * its own value range it sits at most often. Marks that pass over a steady mass (falling or drifting specks, sparks)
 * leave nearly every px at home at any one moment, however many px they touch over the whole sample; a surface that
 * boils has a large share of its px away from home in every frame.
 * @param {{ width: number, height: number, data: ArrayLike<number> }[]} frames one size, a still camera @param {ArrayLike<number> | null} band @param {number} nb
 * @returns {Float32Array} per band (or per third of the frame), in %
 */
export function awayShare(frames, band, nb) {
  const W = frames[0].width, H = frames[0].height, F = frames.length, out = new Float32Array(nb), cnt = new Uint32Array(nb), eps = MASS.away;
  const v = new Float32Array(F);
  for (let y = 0; y < H; y++) {
    const third = Math.min(2, Math.floor((3 * y) / H));
    for (let x = 0; x < W; x++) {
      const i = y * W + x, k = band ? band[i] : third;
      if (k < 0 || k >= nb) continue;
      let lo = Infinity, hi = -Infinity;
      for (let f = 0; f < F; f++) { const d = frames[f].data, p = i * 4, l = 0.2126 * d[p] + 0.7152 * d[p + 1] + 0.0722 * d[p + 2]; v[f] = l; if (l < lo) lo = l; if (l > hi) hi = l; }
      cnt[k]++;
      if (hi - lo <= eps) continue;
      let nLo = 0, nHi = 0;
      for (let f = 0; f < F; f++) { if (v[f] - lo <= eps) nLo++; if (hi - v[f] <= eps) nHi++; }
      out[k] += (F - Math.max(nLo, nHi)) / F;
    }
  }
  for (let k = 0; k < nb; k++) out[k] = cnt[k] ? (100 * out[k]) / cnt[k] : 0;
  return out;
}

/**
 * Motion as TONE THAT TRAVELS, not px that change. Each frame is reduced to the mean value of cells (MASS.cell units
 * on a side); a cell MOVES when its mean shifts by MASS.tone levels (of 255) or more over the sample AND the shift is
 * coherent (range / path ≥ MASS.coherent: a drift goes one way, noise goes back and forth). A slow soft drift changes
 * no px past the px threshold and still moves most cells; fast single-px noise changes many px and moves none.
 * @param {{ width: number, height: number, data: ArrayLike<number> }[]} frames one size, a still camera @param {ArrayLike<number> | null} band @param {number} nb
 * TRAVEL: the first frame against the last, per mass: when the mass's px match far better at a whole-px shift than in
 * place (the residual falls to MASS.travel of it or less), the mass travelled that far — a slow slide of flat bands
 * changes only the px at their edges, a few per cent, and is still motion.
 * @returns {{ cells: Uint32Array, soft: Uint32Array, travel: Float32Array }} per band (or per third): cells counted, cells
 *   that move, px the mass travelled over the sample (0 = it did not)
 */
export function softMotion(frames, band, nb) {
  const W = frames[0].width, H = frames[0].height, c = Math.max(12, Math.round((MASS.cell * Math.min(W, H)) / 360)), cw = Math.floor(W / c), ch = Math.floor(H / c), n = cw * ch;
  const cells = new Uint32Array(nb), soft = new Uint32Array(nb), travel = new Float32Array(nb);
  if (n < 1 || frames.length < 2) return { cells, soft, travel };
  const lo = new Float32Array(n).fill(Infinity), hi = new Float32Array(n).fill(-Infinity), pathLen = new Float32Array(n), prev = new Float32Array(n), cur = new Float32Array(n);
  for (let f = 0; f < frames.length; f++) {
    const d = frames[f].data;
    cur.fill(0);
    for (let y = 0; y < ch * c; y++) { const row = Math.floor(y / c) * cw; for (let x = 0; x < cw * c; x++) { const i = (y * W + x) * 4; cur[row + Math.floor(x / c)] += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; } }
    for (let k = 0; k < n; k++) { const v = cur[k] / (c * c); if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; if (f) pathLen[k] += Math.abs(v - prev[k]); prev[k] = v; }
  }
  for (let k = 0; k < n; k++) {
    const cx = (k % cw) * c + (c >> 1), cy = Math.floor(k / cw) * c + (c >> 1), b = band ? band[cy * W + cx] : Math.min(2, Math.floor((3 * cy) / H));
    if (b < 0 || b >= nb) continue;
    cells[b]++;
    const range = hi[k] - lo[k];
    if (range >= MASS.tone && (frames.length < 4 || range / Math.max(pathLen[k], 1e-6) >= MASS.coherent)) soft[b]++;
  }
  // travel: residual of the last frame against the first, in place and at whole-px shifts, per mass
  const A = frames[0].data, B = frames[frames.length - 1].data, reach = Math.max(4, Math.round((10 * Math.min(W, H)) / 360));
  const res = (/** @type {number} */ dx, /** @type {number} */ dy, /** @type {Float64Array} */ out) => {
    out.fill(0);
    for (let y = reach; y < H - reach; y += 2) for (let x = reach; x < W - reach; x += 2) {
      const b = band ? band[y * W + x] : Math.min(2, Math.floor((3 * y) / H));
      if (b < 0 || b >= nb) continue;
      const i = (y * W + x) * 4, j = ((y + dy) * W + x + dx) * 4;
      out[b] += Math.abs(A[i] - B[j]) + Math.abs(A[i + 1] - B[j + 1]) + Math.abs(A[i + 2] - B[j + 2]);
    }
  };
  const r0 = new Float64Array(nb), r1 = new Float64Array(nb), best = new Float64Array(nb).fill(Infinity);
  res(0, 0, r0);
  for (let d = 1; d <= reach; d++) for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
    res(dx, dy, r1);
    for (let b = 0; b < nb; b++) if (r1[b] < best[b]) { best[b] = r1[b]; if (r0[b] > 0 && r1[b] <= r0[b] * MASS.travel) travel[b] = d; }
  }
  return { cells, soft, travel };
}

/**
 * Motion by area. Tile cover counts a 40 px tile as moving when a few px in it change, so a handful of movers can
 * "cover" a frame that is nine tenths still. This is the px share (every px that ever changed), per large mass: each
 * depth plane that fills MASS.minShare % of the frame (the sea plane, the sky, the ground field), with the screen
 * region of it that moves least. Without planes the masses are the three thirds of the frame.
 * @param {ArrayLike<number>} heat per-px change count (lib/coverage.mjs motionCoverage().heat) @param {number} W @param {number} H
 * @param {{ band?: ArrayLike<number> | null, bandNames?: string[], minShare?: number, frames?: { width: number, height: number, data: ArrayLike<number> }[] | null }} [o]
 *   frames: the sampled frames of a STILL camera. With them a mass also MOVES when MASS.soft % of its cells shift in tone
 *   (softMotion: slow soft motion that changes no px past the threshold). Px that change while under MASS.flicker % of
 *   its cells shift in tone (4 frames or more) are one of two things, told apart by awayShare: MARKS that pass over a
 *   steady mass (rain, snow, sparks, motes: each px is at its usual tone at nearly every sample) — the mass has life
 *   over it and passes — or FLICKER, a surface whose px boil in place: noise, not motion
 * @returns {{ pxShare: number, masses: { name: string, frame: number, moved: number, soft: number, travel: number, away: number, verdict: 'moves' | 'marks' | 'barely' | 'static' | 'flicker', stillest: string, stillestMoved: number }[],
 *   gap: number, text: string }} pxShare: % of all px that ever changed · moved: % of the mass's px that ever changed ·
 *   gap: the stillest mass against MASS.barely, in margins (> 0 = open)
 */
export function massMotion(heat, W, H, o = {}) {
  const N = W * H, names = o.bandNames ?? [], band = o.band && o.band.length === N && names.length ? o.band : null;
  const nb = band ? names.length : 3, px = new Uint32Array(nb), mv = new Uint32Array(nb), rPx = new Uint32Array(nb * 9), rMv = new Uint32Array(nb * 9);
  let all = 0;
  for (let y = 0; y < H; y++) {
    const third = Math.min(2, Math.floor((3 * y) / H));
    for (let x = 0; x < W; x++) {
      const i = y * W + x, k = band ? band[i] : third, on = heat[i] ? 1 : 0;
      all += on;
      if (k < 0 || k >= nb) continue;
      const r = k * 9 + nineAt(x, y, W, H);
      px[k]++; rPx[r]++;
      if (on) { mv[k]++; rMv[r]++; }
    }
  }
  const label = band ? names : ['the upper third', 'the middle third', 'the lower third'];
  const fr = o.frames && o.frames.length > 1 && o.frames[0].width === W && o.frames[0].height === H ? o.frames : null, sm = fr ? softMotion(fr, band, nb) : null;
  const aw = fr && fr.length >= 4 ? awayShare(fr, band, nb) : null;
  const masses = [];
  for (let k = 0; k < nb; k++) {
    const frame = (100 * px[k]) / N;
    if (frame < (o.minShare ?? MASS.minShare) || label[k] === 'fore') continue;
    const moved = (100 * mv[k]) / px[k];
    // the part of the mass that moves least: a screen region that holds a tenth of it or more
    let sr = -1, sv = Infinity;
    for (let r = 0; r < 9; r++) { const n = rPx[k * 9 + r]; if (n < px[k] * 0.1) continue; const v = (100 * rMv[k * 9 + r]) / n; if (v < sv) { sv = v; sr = r; } }
    const soft = sm && sm.cells[k] ? (100 * sm.soft[k]) / sm.cells[k] : NaN;
    /** @type {'moves' | 'marks' | 'barely' | 'static' | 'flicker'} */ let verdict = moved < MASS.still ? 'static' : moved < MASS.barely ? 'barely' : 'moves';
    const went = sm ? sm.travel[k] : 0, away = aw ? aw[k] : NaN;
    if (soft >= MASS.soft || went > 0) verdict = 'moves';                                       // tone travels, or the whole mass slid: slow soft motion
    // px churn with no tone travelling: sparse marks passing over a steady mass, or a surface that boils in place
    else if (verdict === 'moves' && aw && soft < MASS.flicker) verdict = away < MASS.sparse ? 'marks' : 'flicker';
    masses.push({ name: label[k], frame: +frame.toFixed(1), moved: +moved.toFixed(2), soft: Number.isFinite(soft) ? +soft.toFixed(1) : NaN, travel: went, away: Number.isFinite(away) ? +away.toFixed(1) : NaN, verdict,
      stillest: sr >= 0 ? nineName(sr) : '', stillestMoved: sr >= 0 ? +sv.toFixed(2) : NaN });
  }
  const ok = (/** @type {string} */ v) => v === 'moves' || v === 'marks';
  const bad = masses.filter((m) => !ok(m.verdict)).sort((a, b) => a.moved - b.moved);
  const gap = masses.length ? Math.max(...masses.map((m) => (ok(m.verdict) ? Math.min(0, (MASS.barely - m.moved) / MASS.barely) : m.verdict === 'flicker' ? 0.25 : (MASS.barely - m.moved) / MASS.barely))) : -1;
  const text = bad.map((m) => m.verdict === 'flicker' ? `${m.name} (${Math.round(m.frame)} % of the frame) flickers but does not move: ${m.moved.toFixed(1)} % of its px change while ${m.soft.toFixed(1)} % of its cells shift in tone, and ${m.away.toFixed(0)} % of its px are off their usual tone at any one moment (a boil, not marks passing over it: give it a field that travels, in whole-px runs held at a low rate)` : `${m.name} (${Math.round(m.frame)} % of the frame) ${m.verdict === 'static' ? 'does not move' : 'barely moves'}: ${m.moved.toFixed(1)} % of its px ever change${m.verdict === 'barely' && m.stillest && band ? `, ${m.stillestMoved.toFixed(1)} % in the ${m.stillest}` : ''}`).join('; ');
  return { pxShare: +((100 * all) / N).toFixed(2), masses, gap: +gap.toFixed(3), text };
}

// ---------------------------------------------------------------- far band, mid values

/** Margins of the far-band row: its value spread (L p95 - p5, x100) may fall `spread` (a share) short of the reference's, its darks (L p10) may sit `dark` above. */
export const FAR_BAND = Object.freeze({ spread: 0.25, dark: 7, minShare: 5 });
/** Margins of the mid-value row: the mid plane's share may differ by `abs` points or `rel` of the reference's. */
export const MID_SHARE = Object.freeze({ abs: 4, rel: 0.35 });

/**
 * Contrast and darks of the far band (every plane behind the play plane, sky left out) against the reference at the
 * SAME screen px (the reference has no depth: the frame's far-band mask is laid over it, so it needs the same layout).
 * Under a day haze the far planes lose their darks: door voids, undersides and plank shadow sit at the haze's value.
 * @param {Img} now @param {Img | null} ref (stretched to the frame when its size differs) @param {ArrayLike<number>} band
 * @param {{ name: string, sky?: boolean }[]} bands
 * @returns {{ px: number, share: number, now: { p10: number, p50: number, p90: number, spread: number } | null,
 *   ref: { p10: number, p50: number, p90: number, spread: number } | null, gap: number, text: string }}
 *   Oklab L x 100; spread = p95 - p5; gap in margins (> 0 = open; -1 without a reference or a far band)
 */
export function farBand(now, ref, band, bands) {
  const W = now.width, H = now.height, N = W * H;
  const far = new Uint8Array(bands.length);
  bands.forEach((b, k) => { far[k] = b.name !== 'fore' && b.name !== 'play' && !b.sky ? 1 : 0; });
  let px = 0;
  for (let i = 0; i < N; i++) { const k = band[i]; if (k >= 0 && far[k]) px++; }
  const share = (100 * px) / N;
  if (share < FAR_BAND.minShare) return { px, share: +share.toFixed(1), now: null, ref: null, gap: -1, text: '' };
  const stat = (/** @type {Img} */ im) => {
    const lab = imageToOklab(/** @type {any} */ (im)), hist = new Uint32Array(1001);
    for (let i = 0; i < N; i++) { const k = band[i]; if (k >= 0 && far[k]) hist[Math.max(0, Math.min(1000, Math.round(lab[i * 3] * 1000)))]++; }
    const pc = (/** @type {number} */ p) => { let s = 0; for (let i = 0; i <= 1000; i++) { s += hist[i]; if (s >= p * px) return i / 10; } return 100; };
    const p5 = pc(0.05), p95 = pc(0.95);
    return { p10: pc(0.1), p50: pc(0.5), p90: pc(0.9), spread: +(p95 - p5).toFixed(1) };
  };
  const a = stat(now);
  if (!ref) return { px, share: +share.toFixed(1), now: a, ref: null, gap: -1, text: `far band: L spread ${a.spread.toFixed(0)}, darks at L ${a.p10.toFixed(0)}` };
  const r = stat(ref.width === W && ref.height === H ? ref : resizeBox(/** @type {any} */ (ref), W, H));
  const gs = r.spread > 0 ? (r.spread * (1 - FAR_BAND.spread) - a.spread) / (r.spread * FAR_BAND.spread) : -1, gd = (a.p10 - r.p10 - FAR_BAND.dark) / FAR_BAND.dark;
  const gap = Math.max(gs, gd);
  /** @type {string[]} */ const why = [];
  if (gs > 0) why.push(`its values span ${a.spread.toFixed(0)} against ${r.spread.toFixed(0)}`);
  if (gd > 0) why.push(`its darks sit at L ${a.p10.toFixed(0)} against ${r.p10.toFixed(0)}`);
  return { px, share: +share.toFixed(1), now: a, ref: r, gap: +gap.toFixed(3),
    text: why.length ? `the far band (${Math.round(share)} % of the frame) is flatter than the reference: ${why.join(', ')}` : `far band: L spread ${a.spread.toFixed(0)} vs ${r.spread.toFixed(0)}, darks at L ${a.p10.toFixed(0)} vs ${r.p10.toFixed(0)}` };
}

/**
 * The mid value plane's share (look.mjs planeMid: % of px with luma .135 to .36) against the reference's.
 * @param {number} now @param {number} ref @returns {{ now: number, ref: number, gap: number, text: string }}
 */
export function midShare(now, ref) {
  const m = Math.max(MID_SHARE.abs, MID_SHARE.rel * ref), gap = Math.abs(now - ref) / m - 1;
  return { now, ref, gap: +gap.toFixed(3), text: `mid values ${now.toFixed(0)} % of the frame vs ${ref.toFixed(0)} %${gap > 0 ? (now < ref ? ': the half-tones are missing (shade that is neither ink nor lit)' : ': too much of the frame sits in half-tone') : ''}` };
}

// ---------------------------------------------------------------- figures: parts, states, the whole clip

/** The parts a figure's box is cut into when the page gives no part masks: [name, from, to] as shares of its height. */
export const FIGURE_BANDS = Object.freeze([['head', 0, 0.34], ['body', 0.34, 0.66], ['legs', 0.66, 1]]);
/** Limits of the figure rows: a part is LOST in a sample when its colour distance to what is behind it is under `contrast`, or under `seen` of its usual px show; a state fails when a part is lost (or a lit-check problem shows) in more than `share` of its samples; a mask read from the frame is trusted when it holds `mask` of the box or more. */
export const FIGURE_CLIP = Object.freeze({ contrast: 0.12, seen: 0.5, share: 0.34, ring: 4, mask: 0.25 });

/** @typedef {{ w: number, h: number, bits: Uint8Array }} Mask */

/**
 * The px of a box that are figure when no mask is at hand: unlike every colour of the ring round the box by 20 RGB
 * units or more (as figureCheckLit reads it), cut into FIGURE_BANDS as part masks aligned with the box. A part whose
 * px take the colour of what stands beside them (navy legs on dark crates) comes out nearly empty: that is the signal.
 * @param {Img} img @param {{ x: number, y: number, w: number, h: number }} box view px
 * @returns {{ all: Mask, parts: Record<string, Mask>, px: Record<string, number> }}
 */
export function bandMasks(img, box) {
  const W = img.width, H = img.height, bx = Math.round(box.x), by = Math.round(box.y), bw = Math.max(0, Math.round(box.w)), bh = Math.max(0, Math.round(box.h)), R = FIGURE_CLIP.ring;
  const inImg = (/** @type {number} */ x, /** @type {number} */ y) => x >= 0 && y >= 0 && x < W && y < H;
  const ring = new Set();
  for (let y = by - R; y < by + bh + R; y++) for (let x = bx - R; x < bx + bw + R; x++) {
    if ((x >= bx && x < bx + bw && y >= by && y < by + bh) || !inImg(x, y)) continue;
    const i = (y * W + x) * 4;
    ring.add((img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2]);
  }
  const cols = [...ring], all = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    if (!inImg(bx + x, by + y)) continue;
    const i = ((by + y) * W + bx + x) * 4, r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
    let best = 1e9;
    for (const c of cols) { const dr = r - (c >> 16), dg = g - ((c >> 8) & 255), db = b - (c & 255), d = dr * dr + dg * dg + db * db; if (d < best) { best = d; if (best < 400) break; } }
    all[y * bw + x] = best >= 400 ? 1 : 0;
  }
  /** @type {Record<string, Mask>} */ const parts = {};
  /** @type {Record<string, number>} */ const px = {};
  for (const [name, f0, f1] of FIGURE_BANDS) {
    const bits = new Uint8Array(bw * bh), y0 = Math.round(/** @type {number} */ (f0) * bh), y1 = Math.round(/** @type {number} */ (f1) * bh);
    let n = 0;
    for (let y = y0; y < y1; y++) for (let x = 0; x < bw; x++) if (all[y * bw + x]) { bits[y * bw + x] = 1; n++; }
    parts[/** @type {string} */ (name)] = { w: bw, h: bh, bits };
    px[/** @type {string} */ (name)] = n;
  }
  return { all: { w: bw, h: bh, bits: all }, parts, px };
}

/** A finite number from a page value (the page contract sends NaN as the string "NaN"), else NaN. @param {any} v */
export const numOf = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);

/**
 * One figure at one moment, part by part: figureCheckLit (the engine's lit-frame check, passed in so this file needs
 * no engine import) with the box cut into head / body / legs. Returns the check's own report plus, per part, the px
 * found and the colour distance to what is locally behind it.
 * `trust`: the mask is read from the frame (px unlike the ring round the box), which holds on a calm background and
 * fails on a busy one, where most of the figure's px are within reach of some colour beside it. Under
 * FIGURE_CLIP.mask of the box found, the parts are NOT to be judged from it (the page's exact masks are needed).
 * @param {(img: any, box: any, o?: any) => any} figureCheckLit anim/readable.js
 * @param {Img} img the lit frame at 1x @param {{ name?: string, x?: number, y?: number, vx?: number, vy?: number, w: number, h: number, role?: string }} box
 * @returns {{ name: string, off: boolean, trust: boolean, maskPx: number, report: any, parts: Record<string, { px: number, contrast: number }> }}
 *   off: the box is outside the frame (not judged)
 */
export function figureParts(figureCheckLit, img, box) {
  const b = { x: box.vx ?? box.x ?? 0, y: box.vy ?? box.y ?? 0, w: box.w, h: box.h };
  const off = b.x + b.w <= 0 || b.y + b.h <= 0 || b.x >= img.width || b.y >= img.height || !(b.w >= 4 && b.h >= 8);
  if (off) return { name: String(box.name ?? ''), off: true, trust: false, maskPx: 0, report: null, parts: {} };
  const m = bandMasks(img, b);
  const report = figureCheckLit(img, b, { parts: m.parts, minPart: FIGURE_CLIP.contrast, ...(box.role ? { role: box.role } : {}) });
  /** @type {Record<string, { px: number, contrast: number }>} */ const parts = {};
  let maskPx = 0;
  for (const [name] of FIGURE_BANDS) { const p = report.parts[/** @type {string} */ (name)]; maskPx += m.px[/** @type {string} */ (name)]; parts[/** @type {string} */ (name)] = { px: m.px[/** @type {string} */ (name)], contrast: p ? numOf(p.contrast) : NaN }; }
  return { name: String(box.name ?? ''), off: false, trust: maskPx >= FIGURE_CLIP.mask * Math.round(b.w) * Math.round(b.h), maskPx, report, parts };
}

/** What a lit-check problem is about: its first word ("silhouette: only 30 % …" -> silhouette; head -> face). @param {string} p */
const issueOf = (p) => { const k = String(p).split(':')[0].trim().split(/\s+/)[0].toLowerCase(); return k === 'head' ? 'face' : k; };
const ISSUE_TEXT = /** @type {Record<string, string>} */ ({
  silhouette: 'silhouette melts into what is beside it', value: 'sits on the same value as its surroundings', form: 'is flattened by the light',
  face: 'face does not read (a light washes it, or hair, skin and eye sit on one value)',
});

/**
 * Figures over a whole clip, per state. Each sample is one captured moment: the frame, the actor boxes, the state
 * each actor is in (when the page tells) and, when the page has one, its own lit-frame check of that moment
 * (`page`: __px.figures(), exact silhouettes and faces). Per figure and state:
 *   the lit check   the share of the state's samples in which the silhouette melts, the value or the form fails, or
 *                   the face does not read (a lamp that washes it): from the page's exact check when a sample carries
 *                   it, else from figureCheckLit on the frame (trusted only on a calm background)
 *   per part        the share of samples in which a part is LOST: its colour sits under FIGURE_CLIP.contrast from what
 *                   is behind it, or under half of its usual px show (legs that take the colour of a dark prop). From
 *                   the page's rows when they carry `parts` (figureCheckLit o.parts with part masks), else from the
 *                   box cut into head / body / legs on the frame; on a busy background that cut cannot be trusted and
 *                   the parts are "not measured" (partsFrom 'none')
 * Uses the engine's own checks: figureCheckLit per sample, occlusionOverClip for what shows over time, ribbonCheckLit
 * for cloth tails a sample carries.
 * @param {{ frame: Img, boxes: any[], states?: Record<string, string> | null, page?: any[] | null, t?: number, ribbons?: { name: string, xs: ArrayLike<number>, ys: ArrayLike<number>, n?: number, w?: number, ox?: number, oy?: number }[] }[]} samples
 * @param {{ figureCheckLit: (img: any, box: any, o?: any) => any, occlusionOverClip: (v: ArrayLike<number>, o?: any) => any, ribbonCheckLit?: (img: any, xs: any, ys: any, n: number, o?: any) => any }} fx
 *   the engine's checks (anim/readable.js)
 * @returns {{ samples: number, figures: { name: string, seen: number, off: number, exact: boolean, partsFrom: 'page' | 'bands' | 'none',
 *   states: { state: string, n: number, parts: Record<string, { lost: number, contrast: number, px: number }>, issues: Record<string, number>, face: number, hidden: number, problems: string[] }[] }[],
 *   problems: string[], gap: number, text: string }}
 *   exact: the lit check came from the page (exact masks) · lost: share 0..1 of the state's samples in which the part
 *   is lost · contrast: its median colour distance · issues: share of samples per lit-check problem · face: the face's
 *   share of them · hidden: share of the state's samples the whole figure is hidden (occlusionOverClip) · gap: the
 *   worst share against FIGURE_CLIP.share, in margins
 */
export function figureClip(samples, fx) {
  /** @typedef {{ state: string, t: number, off: boolean, parts: Record<string, { px: number, contrast: number }> | null, px: number, issues: string[], exact: boolean, from: 'page' | 'bands' | 'none' }} Row */
  /** @type {Map<string, Row[]>} */ const by = new Map();
  /** @type {string[]} */ const ribbonProblems = [];
  samples.forEach((s, si) => {
    for (const b of s.boxes || []) {
      const name = String(b.name ?? '');
      if (!name) continue;
      const r = figureParts(fx.figureCheckLit, s.frame, b);
      const pg = Array.isArray(s.page) ? s.page.find((x) => x && x.name === name) : null;
      const pgParts = pg && pg.parts && typeof pg.parts === 'object' && Object.keys(pg.parts).length ? pg.parts : null;
      const off = r.off || (!!pg && numOf(pg.px) === 0);
      /** @type {Record<string, { px: number, contrast: number }> | null} */ let parts = null;
      if (pgParts) { parts = {}; for (const k of Object.keys(pgParts)) parts[k] = { px: numOf(pgParts[k].px), contrast: numOf(pgParts[k].contrast) }; }
      else if (r.trust) parts = r.parts;
      const probs = off ? [] : pg ? (Array.isArray(pg.problems) ? pg.problems : []) : r.trust ? r.report.problems : [];
      const issues = [...new Set(probs.map(issueOf).filter((/** @type {string} */ k) => k in ISSUE_TEXT))];
      if (!by.has(name)) by.set(name, []);
      /** @type {Row[]} */ (by.get(name)).push({ state: (s.states && s.states[name]) || 'all', t: s.t ?? si, off, parts, px: off ? 0 : pg ? numOf(pg.px) : r.report.px, issues, exact: !!pg, from: pgParts ? 'page' : r.trust ? 'bands' : 'none' });
    }
    if (fx.ribbonCheckLit) for (const rb of s.ribbons || []) {
      const r = fx.ribbonCheckLit(s.frame, rb.xs, rb.ys, rb.n ?? rb.xs.length, { w: rb.w, ox: rb.ox, oy: rb.oy });
      if (!r.ok && r.points) ribbonProblems.push(`${rb.name} at sample ${si}: ${Math.round(100 * r.share)} % of its length stands off what is behind it`);
    }
  });
  const med = (/** @type {number[]} */ a) => { const v = a.filter(Number.isFinite).sort((p, q) => p - q); return v.length ? v[v.length >> 1] : NaN; };
  /** @type {string[]} */ const problems = [];
  const figures = [];
  let worst = 0;
  for (const [name, rows] of by) {
    const on = rows.filter((r) => !r.off), withParts = on.filter((r) => r.parts);
    const partNames = [...new Set(withParts.flatMap((r) => Object.keys(/** @type {any} */ (r.parts))))];
    // each part's usual px: the 90th percentile over the clip (the figure in the open)
    /** @type {Record<string, number>} */ const usual = {};
    for (const pn of partNames) { const v = withParts.map((r) => (/** @type {any} */ (r.parts)[pn] ? /** @type {any} */ (r.parts)[pn].px : 0)).sort((p, q) => p - q); usual[pn] = v.length ? v[Math.min(v.length - 1, Math.round(0.9 * (v.length - 1)))] : 0; }
    const states = [];
    for (const st of [...new Set(on.map((r) => r.state))]) {
      const rs = on.filter((r) => r.state === st), rp = rs.filter((r) => r.parts), few = !(rs.length >= 2 || samples.length === 1);
      /** @type {Record<string, { lost: number, contrast: number, px: number }>} */ const parts = {};
      /** @type {string[]} */ const sp = [];
      if (rp.length) for (const pn of partNames) {
        if (!(usual[pn] >= 4)) continue;                                           // the figure has no such part at this size
        const at = (/** @type {Row} */ r) => /** @type {any} */ (r.parts)[pn] || { px: 0, contrast: NaN };
        const seen = fx.occlusionOverClip(rp.map((r) => at(r).px), { expected: usual[pn], under: FIGURE_CLIP.seen, fps: 1, maxRun: Infinity, maxShare: 1 });
        const low = rp.filter((r) => at(r).px >= usual[pn] * FIGURE_CLIP.seen && at(r).contrast < FIGURE_CLIP.contrast).length;
        const lost = (seen.hidden + low) / rp.length, c = med(rp.map((r) => at(r).contrast));
        parts[pn] = { lost: +lost.toFixed(2), contrast: Number.isFinite(c) ? +c.toFixed(2) : NaN, px: Math.round(med(rp.map((r) => at(r).px))) };
        if (lost > FIGURE_CLIP.share && !few) {
          sp.push(`${pn} lost in ${Math.round(100 * lost)} % of its ${rp.length} sample(s) (${seen.hidden ? `${seen.hidden} with under half of its px showing: it takes the colour of what is beside it` : `colour distance ${Number.isFinite(c) ? c.toFixed(2) : '–'} to what is behind it`})`);
          worst = Math.max(worst, lost);
        }
      }
      /** @type {Record<string, number>} */ const issues = {};
      for (const k of Object.keys(ISSUE_TEXT)) {
        const share = rs.filter((r) => r.issues.includes(k)).length / rs.length;
        if (!share) continue;
        issues[k] = +share.toFixed(2);
        if (share > FIGURE_CLIP.share && !few) { sp.push(`${ISSUE_TEXT[k]} in ${Math.round(100 * share)} % of its ${rs.length} sample(s)`); worst = Math.max(worst, share); }
      }
      const occ = fx.occlusionOverClip(rs.map((r) => r.px), { fps: 1, maxRun: Infinity, maxShare: 1 });
      states.push({ state: st, n: rs.length, parts, issues, face: issues.face || 0, hidden: +occ.share.toFixed(2), problems: sp });
      for (const p of sp) problems.push(`${name}${st !== 'all' ? ` [${st}]` : ''}: ${p}`);
    }
    const from = on.some((r) => r.from === 'page') ? 'page' : on.some((r) => r.from === 'bands') ? 'bands' : 'none';
    figures.push({ name, seen: on.length, off: rows.length - on.length, exact: on.some((r) => r.exact), partsFrom: /** @type {'page' | 'bands' | 'none'} */ (from), states });
  }
  for (const p of ribbonProblems) problems.push(`cloth ${p}`);
  if (ribbonProblems.length) worst = Math.max(worst, 1);
  return { samples: samples.length, figures, problems, gap: +(problems.length ? Math.max(0.01, (worst - FIGURE_CLIP.share) / FIGURE_CLIP.share) : -1).toFixed(3), text: problems.slice(0, 3).join('; ') };
}

/**
 * One figure of figureClip as text: per state its samples, the lit-check problems by share and the parts
 * ("hero (exact masks): [run x3] ok · [idle x6] face 50 %; parts not measured (busy background: the page's part masks are needed)").
 * @param {ReturnType<typeof figureClip>['figures'][number]} g
 */
export function clipLine(g) {
  const st = g.states.map((s) => {
    const iss = Object.entries(s.issues).map(([k, v]) => `${k} ${Math.round(100 * v)} %`), parts = Object.entries(s.parts).map(([pn, q]) => `${pn} ${Number.isFinite(q.contrast) ? q.contrast.toFixed(2) : '–'}${q.lost > 0 ? ` (lost ${Math.round(100 * q.lost)} %)` : ''}`);
    return `${s.state === 'all' ? `x${s.n}` : `[${s.state} x${s.n}]`} ${[iss.join(', ') || 'ok', parts.join(', ')].filter(Boolean).join('; ')}${s.hidden > 0 ? `; hidden ${Math.round(100 * s.hidden)} %` : ''}`;
  });
  return `${g.name} (${g.exact ? 'exact masks' : 'no masks: a hint'}): ${st.join(' · ') || 'not in the frame'}${g.partsFrom === 'none' && g.seen ? '; parts not measured (busy background: the page\'s part masks are needed)' : ''}${g.off ? `; ${g.off} sample(s) off screen` : ''}`;
}

// ---------------------------------------------------------------- look list

/**
 * What a round gathered for the measured items of the look list. Every field may be missing; a check whose input is
 * missing returns no row.
 * @typedef {object} LookInput
 * @property {string} [kind] the deliverable (KINDS in routes.mjs; an alias is read too)
 * @property {{ width: number, height: number }} [size] the frame in px
 * @property {{ final?: Img, albedo?: Img, light?: Img, depth?: Img, normal?: Img, shadow?: Img, prelut?: Img, material?: Img }} [views] the page's views at one instant, each the size of the frame
 * @property {any[]} [bands] the depth planes (look.mjs bandsFromLayers or bandsFromDepth; default: read from the depth view)
 * @property {any} [plan] plan.json
 * @property {number[]} [view] the part of the plan's scene the frame shows, [x, y, w, h] in scene fractions (default:
 *   all of it when the scene is one frame; else the first view, centred on plan.start)
 * @property {any[]} [lights] the page's lights: { x, y, radius } in view px (vx, vy win over x, y), with `emis` (the
 *   lamp body's emissive byte) when known. Default: the plan's lamps
 * @property {any[]} [boxes] the page's boxes, in view px (vx, vy win over x, y)
 * @property {any} [env] the page's light environment as the page set it (litClamp, lights.dither); a field it does
 *   not set has the engine's default. No env at all (a picture from a file): what needs it is not read
 * @property {ArrayLike<number>} [unlit] the ids of the page's unlit materials (gfx/material.js), read with views.material
 * @property {{ cam?: { x: number, y: number } | null, boxes?: any[] }} [entry] a game before any input: the camera
 *   (its left, top in world px) and the page's boxes then (the hero: role 'hero', else the first)
 * @property {any} [trace] a game, one direction held from the start: { dir, world: [w, h], view: [w, h], w, off, rows }
 *   or the rows alone, each { tick, x, vx, sx | camX, w } (x: the hero's place in world px, sx: the same on screen or
 *   camX: the camera's left edge, w: its box's width; off: px from x to its box's left edge, when known: without it
 *   x is read as the box's left edge or its middle, whichever is kinder), or the text node-run.mjs --trace prints
 */
/**
 * One measured look item. measure: what was measured with its limit ("2.6 % (limit 1 %)"); text: the line printed after
 * "WARNING: " when ok is false (lookLine in routes.mjs); ref: where to read ("ref.mjs style 16").
 * @typedef {{ id: string, ok: boolean, measure: string, text: string, ref: string }} LookRow
 */

/**
 * Limits of the measured look items (the shares of the frame a plane holds are look.mjs PLANE_LIGHT's).
 *   lone        % of the frame that may be isolated single px
 *   mass        % of the frame from which a connected part of a plane, or a named region, is a mass
 *   stops       the light a mass must span (log2 p90 / p10 of the light view) to show a lit and a shade side ·
 *               oneFace: % of a mass's normals in one direction (a 16th of the range each way) from which it is a lone face ·
 *               whole: a plane whose largest connected part holds under this share of it stands in parts, and is a mass as a whole too
 *   collapse    % of the px at litClamp, or of the px at the light view's top, that ONE final colour holds, and
 *               collapseFrame: % of the frame it holds, from which a material sits at the clamp · tone: % of that
 *               colour's px an albedo tone under it must hold to be counted as one that lands on it
 *   nearTone    % of the near plane a tone must hold to count; it needs 2 · ruled: % of the near plane's inner edge
 *               in straight runs (ruledRun of the shorter side or longer) from which its edge is ruled
 *   hue, chroma, ab, grey   prelut against final: a px MOVES when both are coloured (chroma) and their hues differ by
 *               `hue` degrees and `ab` in the a, b plane, or when one is near grey and they differ by `grey` there ·
 *               snap: px of a connected area that moves, at a shorter side of 360 (it scales with the frame's area)
 *   rim, smooth, over   a glow's rim: the Oklab step between two neighbours of one albedo colour in the frame, `smooth`
 *               times their step in prelut or more, the brighter of them over litClamp x `over` in prelut, both on a
 *               surface lit to litClamp x `nearCap` or more (or over the light view's top); `snap` px of them that lie
 *               together (in touching cells of rimCell of the shorter side) fail
 *   emis        the range of a lamp body's emissive byte · dither: the most lights.dither may be
 *   shadow      % of a named thing that may lie in the key's cast shadow · shadowByte: under it a px of the shadow
 *               view is in shadow · day: % of the frame at luma .36 or more from which a frame is daylight
 *   held        the share of a named region the first view must show to hold it · near: a region that misses the
 *               first view by under this share of its width is a miss, not a later screen
 *   stall       px a tick under which the hero has stopped · stallTicks: for this long · end: within this share of
 *               the view's width of the world's end it has arrived
 *   flat        % of the frame one connected area of the play plane may hold with one normal and one light value ·
 *               bin: light values within 1 / bin of a stop are one value · oneValue: % of a named region that may sit
 *               at one light value on one normal
 *   nearShape   % of the frame from which a connected shape of the near plane is judged for its tones by itself ·
 *               nearOne: % of a shape its commonest colour must hold for the shape to be one tone
 *   clampSide   % of a surface's lit side (its px at half of its top light or more) that ONE colour at the clamp may
 *               hold · clampFrame: % of the frame that colour must hold there to count · surface: the Oklab step
 *               between two albedo neighbours over which they are two surfaces
 *   pale, paleKeep, paleAb, paleMove, paleSnap   a PALE px in a lamp's radius (prelut chroma from `pale` up) loses
 *               its hue when the frame keeps under paleKeep of that chroma along the prelut's own hue and moves by
 *               paleAb in the a, b plane and by paleMove x its chroma; paleSnap x `snap` px of them together fail
 *   amp         a step the snap AMPLIFIED: the frame's step is `amp` times prelut's or more (a quantised glow is
 *               stepped in prelut too) · thin: the widest band, as a share of the shorter side, that is a ring
 *   rays, rayStep, rings, rayShare   rings round a light: `rays` rays out of it; a ring is a band up to `thin` wide
 *               whose two ends are steps of `rayStep` or more that the snap made; more than `rings` of them on
 *               `rayShare` of the rays fail
 */
export const LOOK_LIMITS = Object.freeze({ lone: 1, mass: 2.5, stops: 0.5, whole: 0.9, oneFace: 80, collapse: 30, collapseFrame: 2.5, tone: 2, nearTone: 8, ruled: 60, ruledRun: 0.125,
  hue: 30, chroma: 0.03, ab: 0.04, grey: 0.07, snap: 30, rim: 0.045, smooth: 3, over: 1.02, nearCap: 0.8, rimCell: 0.022, emis: Object.freeze([90, 130]), dither: 0.02, shadow: 50, shadowByte: 230, day: 35,
  held: 0.5, near: 0.15, stall: 0.05, stallTicks: 6, end: 0.1,
  flat: 10, bin: 4, oneValue: 50, nearShape: 0.5, nearOne: 50, clampSide: 60, clampFrame: 1, surface: 0.12,
  pale: 0.012, paleKeep: 0.25, paleAb: 0.02, paleMove: 0.8, paleSnap: 4, amp: 1.4, thin: 0.022, rays: 32, rayStep: 0.02, rings: 3, rayShare: 0.125 });

/** the depth past which a px is behind the play plane in the default depth model (gfx/depth.js: the wall + 0.02; look.mjs DEPTH_BANDS): no lamp lights a surface there */
const BEHIND_Z = 0.63;
/** the light environment's default litClamp (gfx/lightenv.js): what a page that sets none has */
const LIT_CLAMP = 0.7;
/** sRGB byte -> linear 0..1 */
const LIN8 = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const pct1 = (/** @type {number} */ v) => (Math.round(v * 10) / 10).toFixed(1);
const hexOf = (/** @type {number} */ k) => `#${k.toString(16).padStart(6, '0')}`;
/** "a", "a and b", "a, b and 2 more" @param {string[]} a */
const listOf = (a) => (a.length <= 2 ? a.join(' and ') : `${a.slice(0, 2).join(', ')} and ${a.length - 2} more`);

/** The litClamp of the page's light environment; the engine's default where it sets none or none is known. @param {LookInput} inp */
const clampOf = (inp) => (inp.env && Number.isFinite(inp.env.litClamp) ? inp.env.litClamp : LIT_CLAMP);

/** What every check shares, made once. @param {LookInput} inp */
function lookContext(inp) {
  const v = inp.views || {}, any = v.final || v.depth || v.light || v.albedo || v.prelut || v.shadow;
  const W = inp.size?.width ?? any?.width ?? 0, H = inp.size?.height ?? any?.height ?? 0, N = W * H;
  const fits = (/** @type {any} */ im) => (im && im.width === W && im.height === H && im.data && im.data.length >= N * 4 ? /** @type {Img} */ (im) : null);
  const depth = fits(v.depth), z = depth ? depthZ(/** @type {any} */ (depth)) : null;
  const bands = z ? (Array.isArray(inp.bands) && inp.bands.length ? inp.bands : bandsFromDepth(z)) : [];
  const bmap = z ? bandMap(z, bands) : null;
  const light = fits(v.light), LV = light ? lightValues({ W, N, d: /** @type {any} */ (light.data) }, { rgb: true }) : null;
  // the light of a px for the masses: the light view; where it clips (light 2 or more) the frame before the snap
  // over the albedo, when both views are at hand and that reads over 2 (under it the px sits at the clamp or the
  // grade's shoulder: 2 stays a lower bound). `read`: 1 where the value is a reading, 0 where it is that lower bound
  const pre = fits(v.prelut), alb = fits(v.albedo);
  let lum = LV ? LV.lum : null;
  /** @type {Uint8Array | null} */ let read = null;
  if (LV) {
    read = new Uint8Array(N).fill(1);
    let copied = false;
    for (let i = 0, p = 0; i < N; i++, p += 4) {
      if (!LV.clipped[i]) continue;
      read[i] = 0;
      if (!pre || !alb) continue;
      const am = Math.max(LIN8[alb.data[p]], LIN8[alb.data[p + 1]], LIN8[alb.data[p + 2]]), pm = Math.max(LIN8[pre.data[p]], LIN8[pre.data[p + 1]], LIN8[pre.data[p + 2]]);
      if (am < 0.02 || pm >= 0.95 * Math.min(1, clampOf(inp)) || !(pm / am > 2)) continue;
      if (!copied) { lum = Float32Array.from(LV.lum); copied = true; }
      /** @type {Float32Array} */ (lum)[i] = pm / am; read[i] = 1;
    }
  }
  const material = fits(v.material), unlit = material && inp.unlit ? unlitMask(/** @type {any} */ (material), inp.unlit) : null;
  const share = new Float64Array(bands.length);
  if (bmap) { for (let i = 0; i < N; i++) if (bmap[i] >= 0) share[bmap[i]]++; for (let k = 0; k < share.length; k++) share[k] = (100 * share[k]) / Math.max(1, N); }
  const sky = bands.map((b) => !!b.sky);
  // the part of the plan's scene the frame shows
  const plan = inp.plan && typeof inp.plan === 'object' ? inp.plan : null;
  /** @type {number[] | null} */ let view = Array.isArray(inp.view) && inp.view.length === 4 ? inp.view : null;
  if (!view && plan) view = firstView(plan);
  return { W, H, N, fits, final: fits(v.final), albedo: alb, prelut: pre, shadow: fits(v.shadow), normal: fits(v.normal), light, LV, lum, read, z, bands, bmap, share, sky, unlit, plan, view };
}

/**
 * The first view of a plan, in scene fractions: all of it when the scene is one frame, else one frame centred on
 * plan.start and held inside the scene; null when the scene is wider and names no start. @param {any} plan @returns {number[] | null}
 */
export function firstView(plan) {
  const sz = Array.isArray(plan.size) ? plan.size : null, sc = Array.isArray(plan.scene) ? plan.scene : sz;
  if (!sz || !sc || !(sc[0] > 0 && sc[1] > 0)) return [0, 0, 1, 1];
  const vw = Math.min(1, sz[0] / sc[0]), vh = Math.min(1, sz[1] / sc[1]);
  if (vw >= 0.999 && vh >= 0.999) return [0, 0, 1, 1];
  if (!(Array.isArray(plan.start) && plan.start.length === 2 && plan.start.every(Number.isFinite))) return null;
  return [Math.min(1 - vw, Math.max(0, plan.start[0] - vw / 2)), Math.min(1 - vh, Math.max(0, plan.start[1] - vh / 2)), vw, vh];
}

/** log2(p90 / p10) of a list of light values (0 on black). @param {Float32Array} v @param {number} n */
function stopsIn(v, n) {
  const a = v.subarray(0, n).sort(), p10 = a[Math.floor(0.1 * n)], p90 = a[Math.min(n - 1, Math.floor(0.9 * n))], eps = 2 * LIN8[1];
  return p90 > eps ? Math.log2(p90 / Math.max(p10, eps)) : 0;
}

/** The px of each named plan region that are its own shape's, as lists of px indices. @param {ReturnType<typeof lookContext>} C */
function regionPx(C) {
  /** @type {{ name: string, rg: any, shape: any, px: Int32Array }[]} */ const out = [];
  if (!C.plan || !C.view || !C.N) return out;
  const mask = new Uint8Array(C.N), R = { width: C.W, height: C.H }, v = C.view;
  for (const rg of C.plan.regions || []) {
    if (!rg || !Array.isArray(rg.box)) continue;
    const a = [((rg.box[0] - v[0]) / v[2]) * C.W, ((rg.box[1] - v[1]) / v[3]) * C.H, (rg.box[2] / v[2]) * C.W, (rg.box[3] / v[3]) * C.H];
    const x0 = Math.max(0, Math.round(a[0])), y0 = Math.max(0, Math.round(a[1])), x1 = Math.min(C.W, Math.round(a[0] + a[2])), y1 = Math.min(C.H, Math.round(a[1] + a[3]));
    if ((x1 - x0) * (y1 - y0) < (a[2] * a[3]) / 3 || x1 <= x0 || y1 <= y0) continue;                // not in this view
    const own = shapePx(C.plan, rg, a, R, v, mask), px = new Int32Array((x1 - x0) * (y1 - y0));
    let n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * C.W + x; if (!own || mask[i]) px[n++] = i; }
    if (own) for (let y = y0; y < y1; y++) mask.fill(0, y * C.W + x0, y * C.W + x1);
    out.push({ name: String(rg.name), rg, shape: (C.plan.shapes || []).find((/** @type {any} */ s) => s.id === rg.shape) || null, px: px.subarray(0, n) });
  }
  return out;
}

/** lone-px: isolated single px (no equal 4-neighbour), % of the frame's inner px. @param {ReturnType<typeof lookContext>} C */
function loneCheck(C) {
  const im = C.final;
  if (!im || C.W < 3 || C.H < 3) return null;
  const { W, H } = C, d = im.data;
  let iso = 0, inner = 0;
  const same = (/** @type {number} */ p, /** @type {number} */ q) => d[p] === d[q] && d[p + 1] === d[q + 1] && d[p + 2] === d[q + 2];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const p = (y * W + x) * 4;
    inner++;
    if (!same(p, p - 4) && !same(p, p + 4) && !same(p, p - W * 4) && !same(p, p + W * 4)) iso++;
  }
  const v = (100 * iso) / Math.max(1, inner);
  return { ok: v < LOOK_LIMITS.lone, measure: `${pct1(v)} % (limit ${LOOK_LIMITS.lone} %)` };
}

/** plane-shares: what each depth plane holds of the frame, and the near plane's tones and edge. @param {ReturnType<typeof lookContext>} C */
function planeSharesCheck(C) {
  if (!C.bmap) return null;
  const P = PLANE_LIGHT, T = LOOK_LIMITS, { W, H, N, bmap, bands, share } = C;
  let sky = 0, play = 0, opaque = 0;
  /** @type {string[]} */ const thin = [], all = [], bad = [];
  bands.forEach((b, k) => {
    if (!(share[k] > 0)) return;
    all.push(`${b.name} ${pct1(share[k])} %`);
    if (b.sky) { sky += share[k]; return; }
    opaque += share[k];
    if (b.name === 'play') play += share[k];
    else if (b.name !== 'fore' && share[k] < P.sliver) thin.push(`${b.name} ${pct1(share[k])} %`);
  });
  if (!(opaque > 0)) return null;
  if (thin.length) bad.push(`${listOf(thin)} of the frame (a plane behind the play plane: ${P.sliver} % or more)`);
  if (play > 0 && sky + play > P.pair) bad.push(`sky ${pct1(sky)} % + play ${pct1(play)} % = ${pct1(sky + play)} % (${P.pair} % at most)`);
  const fk = bands.findIndex((b) => b.name === 'fore');
  if (fk >= 0 && share[fk] > 0) {
    if (share[fk] < P.nearLo || share[fk] > P.nearHi) bad.push(`the near plane holds ${pct1(share[fk])} % (${P.nearLo} to ${P.nearHi} %)`);
    // its tones in the frame, shape by shape: a connected part of the near plane at one depth (two layers that touch
    // are two shapes) that holds T.nearShape % of the frame is one tone when under two colours hold T.nearTone % of
    // it and its commonest holds T.nearOne %; so a flat cut-out is named beside a modelled near mass. A near plane
    // with no shape of that size is read as a whole. A FLAT BLOCK INSIDE A TONED SHAPE is read the same way by
    // itself: a connected area of one colour, of that size, with what the shape holds within half the block's own
    // thickness round it (its px over its longer side); so a one-ink bar with a toned mass painted against it on the
    // same layer is named, and a mass in two or three bands that lie along each other is not
    if (C.final && C.z) {
      const d = C.final.data, z = C.z, floor = Math.max(24, (T.nearShape / 100) * N), seen = new Uint8Array(N), stack = new Int32Array(N);
      const list = new Int32Array(N), lab = new Int32Array(N), mark = new Int32Array(N), comp = new Int32Array(N);
      /** @type {Map<number, number>} */ const round = new Map();
      let blockId = 0;
      /** @type {Map<number, number>} */ const cols = new Map(), all = new Map();
      const keyAt = (/** @type {number} */ i) => (d[i * 4] << 16) | (d[i * 4 + 1] << 8) | d[i * 4 + 2];
      /** the tones of a colour count: how many hold T.nearTone % of n, and the commonest @param {Map<number, number>} m @param {number} n */
      const tonesOf = (m, n) => { let tones = 0, top = 0, c = 0; for (const [k, q] of m) { if (q >= (T.nearTone / 100) * n) tones++; if (q > c) { c = q; top = k; } } return { one: tones < 2 && c >= (T.nearOne / 100) * n, top }; };
      /** @type {{ n: number, x0: number, y0: number, x1: number, y1: number, top: number, block?: boolean }[]} */ const cut = [];
      let shapes = 0, total = 0, whole = 0;
      const step = (/** @type {number} */ i, /** @type {number} */ q) => { const x = i % W, j = q === 0 ? i - 1 : q === 1 ? i + 1 : q === 2 ? i - W : i + W; return (q === 0 && x === 0) || (q === 1 && x === W - 1) || j < 0 || j >= N || bmap[j] !== fk || Math.abs(z[j] - z[i]) > 0.009 ? -1 : j; };
      /** the flat blocks of one toned shape (its px: list[0..n)) @param {number} n */
      const blocks = (n) => {
        for (let a = 0; a < n; a++) {
          const s1 = list[a], key = keyAt(s1);
          if (lab[s1] || /** @type {number} */ (cols.get(key)) < floor) continue;
          const id = ++blockId;
          let m = 0, x0 = W, y0 = H, x1 = -1, y1 = -1;
          comp[m++] = s1; lab[s1] = id;
          for (let h = 0; h < m; h++) {
            const i = comp[h], x = i % W, y = (i - x) / W;
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
            for (let q = 0; q < 4; q++) { const j = step(i, q); if (j >= 0 && !lab[j] && keyAt(j) === key) { lab[j] = id; comp[m++] = j; } }
          }
          if (m < floor) continue;
          // what lies round it: the shape's other px within half the block's thickness, ring by ring
          const reach = Math.max(2, Math.round(m / Math.max(x1 - x0 + 1, y1 - y0 + 1) / 2));
          round.clear(); round.set(key, m);
          let from = 0, to = m, near = 0;
          for (let r = 0; r < reach && from < to; r++) {
            let end = to;
            for (let h = from; h < to; h++) for (let q = 0; q < 4; q++) {
              const j = step(comp[h], q);
              if (j < 0 || lab[j] === id || mark[j] === id) continue;
              mark[j] = id; comp[end++] = j; near++;
              const k = keyAt(j); round.set(k, (round.get(k) ?? 0) + 1);
            }
            from = to; to = end;
          }
          if (tonesOf(round, m + near).one) cut.push({ n: m, x0, y0, x1, y1, top: key, block: true });
        }
      };
      for (let s0 = 0; s0 < N; s0++) {
        if (bmap[s0] !== fk || seen[s0]) continue;
        let sp = 0, n = 0, x0 = W, y0 = H, x1 = -1, y1 = -1;
        cols.clear();
        stack[sp++] = s0; seen[s0] = 1;
        while (sp) {
          const i = stack[--sp], x = i % W, y = (i - x) / W, key = keyAt(i);
          list[n++] = i; cols.set(key, (cols.get(key) ?? 0) + 1); all.set(key, (all.get(key) ?? 0) + 1);
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          for (let q = 0; q < 4; q++) {
            const j = q === 0 ? i - 1 : q === 1 ? i + 1 : q === 2 ? i - W : i + W;
            if ((q === 0 && x === 0) || (q === 1 && x === W - 1) || j < 0 || j >= N || seen[j] || bmap[j] !== fk || Math.abs(z[j] - z[i]) > 0.009) continue;
            seen[j] = 1; stack[sp++] = j;
          }
        }
        total += n;
        if (n < floor) continue;
        shapes++;
        const t = tonesOf(cols, n);
        if (t.one) { whole++; cut.push({ n, x0, y0, x1, y1, top: t.top }); } else blocks(n);
      }
      cut.sort((a, b) => b.n - a.n);
      // every shape a cut-out of one ink (or no shape of that size): the plane as a whole is the fault
      if ((!shapes || whole === shapes) && tonesOf(all, total).one) bad.push('the near plane is one tone (2 to 3 tones)');
      else if (cut.length) bad.push(`${cut[0].block ? 'a flat block of a near shape' : 'a near shape'} is one tone: ${pct1((100 * cut[0].n) / N)} % of the frame at ${cut[0].x0},${cut[0].y0} (${cut[0].x1 - cut[0].x0 + 1}x${cut[0].y1 - cut[0].y0 + 1}), ${hexOf(cut[0].top)}${cut.length > 1 ? `, and ${cut.length - 1} more` : ''} (each near shape, and each block of one, by itself: 2 to 3 tones)`);
    }
    const run = Math.max(6, Math.round(T.ruledRun * Math.min(W, H)));
    let edge = 0, ruled = 0;
    for (let pass = 0; pass < 2; pass++) {
      // pass 0: edges between a row and the next, counted along x; pass 1: between a column and the next, along y
      const A = pass ? W - 1 : H - 1, B = pass ? H : W;
      for (let a = 0; a < A; a++) {
        let len = 0;
        for (let b = 0; b <= B; b++) {
          let on = false;
          if (b < B) { const i = pass ? b * W + a : a * W + b, j = pass ? i + 1 : i + W; on = (bmap[i] === fk) !== (bmap[j] === fk); }
          if (on) len++;
          else { edge += len; if (len >= run) ruled += len; len = 0; }
        }
      }
    }
    if (edge >= run && (100 * ruled) / edge > T.ruled) bad.push(`${Math.round((100 * ruled) / edge)} % of the near plane's edge is ruled (straight runs of ${run} px or more; ${T.ruled} % at most)`);
  }
  return { ok: !bad.length, measure: bad.length ? bad.join('; ') : all.join(', ') };
}

/**
 * The largest connected area of the play plane that has ONE normal (none, or one direction: a 16th of the range each
 * way) and ONE light value (within 1 / LOOK_LIMITS.bin of a stop), as a share of the frame: a slab the key cannot
 * model, whatever crosses the rest of the plane (a pool on it is other light values and does not join). Light bins
 * are laid twice, half a bin apart, and the larger area counts, so a value on a bin's edge is not split. Px of an
 * unlit material, px whose light is not a reading (context `read`) and px past BEHIND_Z (a backdrop a page's layer
 * table counts to the play band: the planes behind are judged as planes) are left out; `unread` is the share of the
 * play plane's lit px whose light is no reading. @param {ReturnType<typeof lookContext>} C
 * @returns {{ n: number, share: number, x0: number, y0: number, x1: number, y1: number, normal: boolean, unread: number } | null}
 */
function flatArea(C) {
  const pk = C.bands.findIndex((b) => b.name === 'play');
  if (!C.lum || !C.read || !C.bmap || pk < 0) return null;
  const { W, H, N, bmap, z } = C, lum = C.lum, read = C.read, nd = C.normal ? C.normal.data : null, tol = PLANE_LIGHT.normalTol, eps = 2 * LIN8[1];
  const cls = new Int32Array(N), stack = new Int32Array(N), seen = new Uint8Array(N);
  let best = { n: 0, x0: 0, y0: 0, x1: 0, y1: 0, normal: false }, lit = 0, unread = 0;
  for (let phase = 0; phase < 2; phase++) {
    for (let i = 0; i < N; i++) {
      cls[i] = -1; seen[i] = 0;
      if (bmap[i] !== pk || (z && z[i] >= BEHIND_Z) || (C.unlit && C.unlit[i])) continue;
      if (!phase) { lit++; if (!read[i]) unread++; }
      if (!read[i]) continue;
      const nx = nd ? nd[i * 4] : 128, ny = nd ? nd[i * 4 + 1] : 128, dir = Math.abs(nx - 128) > tol || Math.abs(ny - 128) > tol ? 1 + (nx >> 4) * 16 + (ny >> 4) : 0;
      cls[i] = dir * 1024 + (lum[i] > eps ? 512 + Math.max(-500, Math.floor(Math.log2(lum[i]) * LOOK_LIMITS.bin + phase / 2)) : 0);
    }
    for (let s0 = 0; s0 < N; s0++) {
      const k = cls[s0];
      if (k < 0 || seen[s0]) continue;
      let sp = 0, n = 0, x0 = W, y0 = H, x1 = -1, y1 = -1;
      stack[sp++] = s0; seen[s0] = 1;
      while (sp) {
        const i = stack[--sp], x = i % W, y = (i - x) / W;
        n++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && !seen[i - 1] && cls[i - 1] === k) { seen[i - 1] = 1; stack[sp++] = i - 1; }
        if (x < W - 1 && !seen[i + 1] && cls[i + 1] === k) { seen[i + 1] = 1; stack[sp++] = i + 1; }
        if (y > 0 && !seen[i - W] && cls[i - W] === k) { seen[i - W] = 1; stack[sp++] = i - W; }
        if (y < H - 1 && !seen[i + W] && cls[i + W] === k) { seen[i + W] = 1; stack[sp++] = i + W; }
      }
      if (n > best.n) best = { n, x0, y0, x1, y1, normal: k >= 1024 };
    }
  }
  if (!lit) return null;
  return { ...best, share: (100 * best.n) / N, unread: (100 * unread) / lit };
}

/**
 * two-values: every mass shows a lit and a shade side in the light view. A mass is a connected part of a plane that
 * holds LOOK_LIMITS.mass % of the frame, a named region of the plan of that size on its own shape's px, and a whole
 * plane behind the play plane that holds PLANE_LIGHT.minShare % (a row of small things on it is one mass to the eye);
 * its light must span LOOK_LIMITS.stops (log2 p90 / p10). With the normal view the measure says which cause it is:
 * the mass's px carry no normal (a flat face) or one normal (a lone tilted face): it takes one light value whatever
 * the key; or they carry normals in more than one direction and the key is too weak against the fill to model it
 * there. Three things a span alone does not see are read beside it. (1) A pool or a shadow that crosses a slab lifts
 * its p90: a named region fails too when LOOK_LIMITS.oneValue % of it sits at one light value on one normal, and the
 * play plane fails when one connected area of it with one normal and one light value holds LOOK_LIMITS.flat % of the
 * frame (flatArea), with or without a plan. (2) Where the light view clips, the light is read from prelut over the
 * albedo (context `lum`); a mass that would fail while half of it or more is no reading is not judged, and said.
 * (3) A plane too small for any of this (no part of it a mass, under PLANE_LIGHT.minShare % in all) is named as not
 * judged instead of passing in silence. @param {ReturnType<typeof lookContext>} C
 */
function twoValuesCheck(C) {
  if (!C.LV || !C.lum || !C.read || !C.bmap) return null;
  const T = LOOK_LIMITS, P = PLANE_LIGHT, { W, H, N, bmap, bands } = C, lum = C.lum, read = C.read, need = (T.mass / 100) * N;
  // the normals of a mass: how many of its px carry one, and how many of those share the commonest direction
  const nd = C.normal ? C.normal.data : null, dirs = new Uint32Array(256);
  let nn = 0, nr = 0;
  const seeN = (/** @type {number} */ i) => {
    if (read[i]) nr++;
    if (!nd) return;
    const nx = nd[i * 4], ny = nd[i * 4 + 1];
    if (Math.abs(nx - 128) > P.normalTol || Math.abs(ny - 128) > P.normalTol) { nn++; dirs[(nx >> 4) * 16 + (ny >> 4)]++; }
  };
  const normalsOf = (/** @type {number} */ m) => {
    let top = 0;
    for (let q = 0; q < 256; q++) { if (dirs[q] > top) top = dirs[q]; dirs[q] = 0; }
    const r = { nrm: nd && m ? (100 * nn) / m : NaN, one: nn ? (100 * top) / nn : 0, unread: m ? (100 * (m - nr)) / m : 0 };
    nn = 0; nr = 0;
    return r;
  };
  /** @type {{ what: string, stops: number, share: number, nrm: number, one: number, unread: number, same?: number }[]} */ const masses = [];
  const buf = new Float32Array(N);
  // the connected parts of every plane (the sky left out, and the near frame: framing ink is held to its tones and
  // its edge by plane-shares, not to a lit and a shade side)
  const lab = new Int32Array(N).fill(-1), stack = new Int32Array(N);
  /** per plane: its lit px, those of its largest connected part, whether a part of it is already a mass under the limit, whether any part is a mass */
  const plLit = new Float64Array(bands.length), plBig = new Float64Array(bands.length), plMass = new Uint8Array(bands.length), plJudged = new Uint8Array(bands.length);
  for (let s0 = 0; s0 < N; s0++) {
    const k = bmap[s0];
    if (lab[s0] >= 0 || k < 0 || C.sky[k] || bands[k].name === 'fore') continue;
    let sp = 0, n = 0, m = 0, sx = 0, sy = 0;
    stack[sp++] = s0; lab[s0] = s0;
    while (sp) {
      const i = stack[--sp], x = i % W, y = (i - x) / W;
      n++; sx += x; sy += y;
      if (!(C.unlit && C.unlit[i])) { buf[m++] = lum[i]; seeN(i); }
      if (x > 0 && lab[i - 1] < 0 && bmap[i - 1] === k) { lab[i - 1] = s0; stack[sp++] = i - 1; }
      if (x < W - 1 && lab[i + 1] < 0 && bmap[i + 1] === k) { lab[i + 1] = s0; stack[sp++] = i + 1; }
      if (y > 0 && lab[i - W] < 0 && bmap[i - W] === k) { lab[i - W] = s0; stack[sp++] = i - W; }
      if (y < H - 1 && lab[i + W] < 0 && bmap[i + W] === k) { lab[i + W] = s0; stack[sp++] = i + W; }
    }
    plLit[k] += m;
    if (m > plBig[k]) plBig[k] = m;
    const nr1 = normalsOf(m);
    if (m < need) continue;
    plJudged[k] = 1;
    const stops = stopsIn(buf, m);
    if (stops < T.stops) plMass[k] = 1;
    masses.push({ what: `the ${bands[k].name} plane (${nineName(nineAt(Math.round(sx / n), Math.round(sy / n), W, H))}, ${Math.round((100 * n) / N)} % of the frame)`, stops, share: (100 * n) / N, ...nr1 });
  }
  // a whole plane behind the play plane that stands in parts: they may each pass, or be too small to be a mass,
  // while the plane as the eye takes it (a slope and the row of things on it) spans under the limit
  /** @type {string[]} */ const small = [];
  for (let k = 0; k < bands.length; k++) {
    const nm = bands[k].name;
    if (C.sky[k] || nm === 'fore' || !(plLit[k] > 0)) continue;
    if (nm === 'play' || plMass[k] || plLit[k] < (P.minShare / 100) * N || plBig[k] >= T.whole * plLit[k]) {
      // no part of it is a mass and it is under the share a whole plane is judged from: said, not passed
      if (!plJudged[k] && plLit[k] < (P.minShare / 100) * N) small.push(`the ${nm} plane (${pct1((100 * plLit[k]) / N)} % of the frame)`);
      continue;
    }
    let m = 0;
    for (let i = 0; i < N; i++) if (bmap[i] === k && !(C.unlit && C.unlit[i])) { buf[m++] = lum[i]; seeN(i); }
    const nr1 = normalsOf(m);
    masses.push({ what: `the ${nm} plane (all of it, ${Math.round((100 * m) / N)} % of the frame)`, stops: stopsIn(buf, m), share: (100 * m) / N, ...nr1 });
  }
  // the named regions of the plan, each on its own shape's px; and the largest share of each at ONE light value on
  // one normal (bins laid twice, half a bin apart): a pool that crosses a slab lifts its p90 and not this share
  /** @type {Map<number, number>[]} */ const groups = [new Map(), new Map()];
  const eps = 2 * LIN8[1];
  for (const r of regionPx(C)) {
    let m = 0, rd = 0;
    groups[0].clear(); groups[1].clear();
    for (let q = 0; q < r.px.length; q++) {
      const i = r.px[q];
      if (C.sky[bmap[i]] || (C.unlit && C.unlit[i])) continue;
      buf[m++] = lum[i]; seeN(i);
      if (!read[i]) continue;
      rd++;
      const nx = nd ? nd[i * 4] : 128, ny = nd ? nd[i * 4 + 1] : 128, dir = Math.abs(nx - 128) > P.normalTol || Math.abs(ny - 128) > P.normalTol ? 1 + (nx >> 4) * 16 + (ny >> 4) : 0;
      for (let ph = 0; ph < 2; ph++) { const key = dir * 1024 + (lum[i] > eps ? 512 + Math.max(-500, Math.floor(Math.log2(lum[i]) * T.bin + ph / 2)) : 0); groups[ph].set(key, (groups[ph].get(key) ?? 0) + 1); }
    }
    const mat = r.shape && r.shape.material, nr1 = normalsOf(m);
    // (a region on the sky's own shape: what stands in front of the sky there is other shapes' px, not a mass of this name)
    if (m < need || (r.shape && r.shape.plane === 'sky') || (mat && ((mat.light && mat.light.unlit) || mat.emis > 0))) continue;
    let top = 0;
    for (const g of groups) for (const c of g.values()) if (c > top) top = c;
    masses.push({ what: `region ${r.name}`, stops: stopsIn(buf, m), share: (100 * m) / N, ...nr1, same: nd && rd >= m / 2 ? (100 * top) / m : NaN });
  }
  // why, per mass: its px carry no normal (a flat face), one normal (a lone tilted face), or many, and the key does not reach over the fill
  const face = (/** @type {typeof masses[number]} */ x) => (!Number.isFinite(x.nrm) ? '' : x.nrm < P.normals ? `a flat face: ${Math.round(x.nrm)} % of its px carry a normal` : x.one >= T.oneFace ? `a lone face: ${Math.round(x.one)} % of its normals point one way` : '');
  const why = (/** @type {typeof masses[number]} */ x) => (!Number.isFinite(x.nrm) ? ''
    : face(x) ? ` (${face(x)})`
      : ` (${Math.round(x.nrm)} % of its px carry a normal, in more than one direction: the key is too weak against the fill to model it; a stronger key or less fill (ambient) on that plane, ref.mjs light 12)`);
  const short = (/** @type {string} */ w) => w.replace(/, \d+ % of the frame\)$/, ')');
  masses.sort((a, b) => a.stops - b.stops);
  // a mass under the limit whose light is no reading over half of it or more: its span is not known
  const dim = masses.filter((x) => x.stops < T.stops), flat = dim.filter((x) => x.unread < 50), unread = dim.filter((x) => x.unread >= 50);
  /** @type {string[]} */ const bad = [], notes = [];
  if (flat.length) {
    const said = flat.slice(1, 3).map((x) => `; ${x.what}: ${x.stops.toFixed(2)} stops${why(x)}`).join(''), rest = flat.slice(3);
    bad.push(`${flat[0].what}: its light spans ${flat[0].stops.toFixed(2)} stops${why(flat[0])}${said}${rest.length ? `; and ${rest.length} more mass${rest.length > 1 ? 'es' : ''} under ${T.stops} (${listOf(rest.map((x) => short(x.what)))})` : ''} (a lit and a shade side: ${T.stops} or more)`);
  }
  // a named face that a pool or a shadow crosses: its span passes while half of it or more is one light value
  const crossed = masses.filter((x) => x.stops >= T.stops && Number.isFinite(x.same) && /** @type {number} */ (x.same) >= T.oneValue && face(x)).sort((a, b) => /** @type {number} */ (b.same) - /** @type {number} */ (a.same));
  if (crossed.length) bad.push(`${crossed[0].what}: ${Math.round(/** @type {number} */ (crossed[0].same))} % of it sits at one light value (${face(crossed[0])}; a pool or a shadow that crosses it gives its ${crossed[0].stops.toFixed(2)} stops)${crossed.length > 1 ? `; and ${listOf(crossed.slice(1).map((x) => x.what))}` : ''} (one light value on a face: under ${T.oneValue} % of it)`);
  // the play plane's largest area of one normal and one light value
  const fa = flatArea(C), faBox = fa ? `at ${fa.x0},${fa.y0} (${fa.x1 - fa.x0 + 1}x${fa.y1 - fa.y0 + 1})` : '';
  if (fa && fa.share >= T.flat) bad.push(`one area of the play plane, ${pct1(fa.share)} % of the frame ${faBox}, has one light value ${fa.normal ? 'on one normal (a lone face)' : nd ? 'on px that carry no normal (a flat face)' : '(the normal view was not read)'}, whatever crosses the rest (one such area: under ${T.flat} % of the frame)`);
  if (unread.length) notes.push(`not judged: ${listOf(unread.map((x) => `${short(x.what)}, ${Math.round(x.unread)} % of it at light 2 or more, where the light view clips`))}`);
  if (small.length) notes.push(`too small to judge: ${listOf(small)}`);
  if (fa && fa.unread >= 50) notes.push(`the play plane's largest flat area was not read (${Math.round(fa.unread)} % of the plane sits at light 2 or more, where the light view clips)`);
  const tail = notes.length ? `; ${notes.join('; ')}` : '';
  if (bad.length) return { ok: false, measure: `${bad.join('; ')}${tail}` };
  const area = fa && fa.unread < 50 ? `; the play plane's largest area of one normal and one light value holds ${pct1(fa.share)} % of the frame (under ${T.flat} %)` : '';
  const judged = masses.length - unread.length;
  if (judged <= 0) return { ok: true, measure: `no mass over ${T.mass} % of the frame${masses.length ? ' was judged' : ''}${area}${tail}` };
  const least = masses.find((x) => !(x.stops < T.stops));
  return { ok: true, measure: `${judged} mass${judged > 1 ? 'es' : ''}, the flattest spans ${/** @type {typeof masses[number]} */ (least).stops.toFixed(2)} stops (${T.stops} or more)${area}${tail}` };
}

/**
 * headroom: a material that sits at the clamp over its lit side. Two sets of lit px are read, each by itself. AT THE
 * CLAMP: the albedo x the light reaches litClamp on a channel (with the albedo view); there the colour is scaled down
 * whole, so every value step of a ramp lands on one colour. AT THE TOP OF THE LIGHT VIEW: the light is 2 or more, how
 * far over is not known, so the product is only a lower bound and a page that raised its litClamp cannot hide them.
 * The item fails (1) OVER THE FRAME when in either set ONE final colour holds LOOK_LIMITS.collapse % of the set and
 * LOOK_LIMITS.collapseFrame % of the frame: a mass in one tone. With the albedo view the measure says how many
 * albedo tones (each LOOK_LIMITS.tone % of that colour's px) land on it: several, or one. In the set at the view's
 * top a colour of ONE albedo tone counts only when the colour itself is near the clamp (its brightest channel at
 * LOOK_LIMITS.nearCap of litClamp, or of white where the clamp is over it): a dark surface painted in one tone is one
 * colour under any light, and the clamp is not why. (2) PER SURFACE (headroomSurfaces): a small pale thing never
 * holds a third of the frame's clamped px, so each surface is read by itself. A pool that keeps its steps spreads
 * over many colours and passes both.
 * @param {ReturnType<typeof lookContext>} C @param {LookInput} inp
 */
function headroomCheck(C, inp) {
  if (!C.LV || !C.final) return null;
  const T = LOOK_LIMITS, { N, bmap } = C, clamp = clampOf(inp), rgb = /** @type {Float32Array} */ (C.LV.rgb), ad = C.albedo ? C.albedo.data : null, fd = C.final.data;
  const lit = (/** @type {number} */ i) => !((bmap && (bmap[i] < 0 || C.sky[bmap[i]])) || (C.unlit && C.unlit[i]));
  const keyOf = (/** @type {Uint8Array | Uint8ClampedArray} */ d, /** @type {number} */ i) => (d[i * 4] << 16) | (d[i * 4 + 1] << 8) | d[i * 4 + 2];
  /** @type {Map<number, number>[]} */ const cols = [new Map(), new Map()];
  const at = [0, 0];
  let n = 0;
  for (let i = 0; i < N; i++) {
    if (!lit(i)) continue;
    n++;
    const top = C.LV.clipped[i] === 1;
    const known = !!ad && Math.max(LIN8[ad[i * 4]] * rgb[i * 3], LIN8[ad[i * 4 + 1]] * rgb[i * 3 + 1], LIN8[ad[i * 4 + 2]] * rgb[i * 3 + 2]) >= clamp * 0.98;
    if (!top && !known) continue;
    const key = keyOf(fd, i);
    if (known) { at[0]++; cols[0].set(key, (cols[0].get(key) ?? 0) + 1); }
    if (top) { at[1]++; cols[1].set(key, (cols[1].get(key) ?? 0) + 1); }
  }
  if (!n) return null;
  const limit = `one colour: under ${T.collapse} % of them, or under ${T.collapseFrame} % of the frame`;
  const nearClamp = (/** @type {number} */ col) => Math.max(LIN8[col >> 16], LIN8[(col >> 8) & 255], LIN8[col & 255]) >= T.nearCap * Math.min(1, clamp);
  const sets = [0, 1].map((k) => {
    let top = 0, c = 0;
    for (const [col, q] of cols[k]) if (q > c) { c = q; top = col; }
    const one = at[k] ? (100 * c) / at[k] : 0, frame = (100 * c) / N;
    let bad = one >= T.collapse && frame >= T.collapseFrame;
    let tones = 0;
    if (bad && ad) {
      // the albedo tones under that colour in the set: several that land on one colour, or a surface painted in one
      /** @type {Map<number, number>} */ const under = new Map();
      for (let i = 0; i < N; i++) {
        if (!lit(i) || keyOf(fd, i) !== top) continue;
        const inSet = k ? C.LV.clipped[i] === 1 : Math.max(LIN8[ad[i * 4]] * rgb[i * 3], LIN8[ad[i * 4 + 1]] * rgb[i * 3 + 1], LIN8[ad[i * 4 + 2]] * rgb[i * 3 + 2]) >= clamp * 0.98;
        if (inSet) { const a = keyOf(ad, i); under.set(a, (under.get(a) ?? 0) + 1); }
      }
      for (const q of under.values()) if (q >= (T.tone / 100) * c) tones++;
    }
    // at the view's top the product is not known: one albedo tone in one colour far under the clamp is not the clamp's doing
    if (bad && k === 1 && tones < 2 && !nearClamp(top)) bad = false;
    return { k, share: (100 * at[k]) / n, one, frame, top, bad, tones, where: k ? 'at light 2 or more (the top of the light view: how far over it is not known)' : `at litClamp ${clamp}` };
  }).filter((x) => x.k === 1 || ad);
  const bad = sets.filter((x) => x.bad).sort((p, q) => q.frame - p.frame)[0];
  // per surface: those the frame-wide colour does not already name
  const sf = headroomSurfaces(C, inp), named = sf.bad.filter((x) => !bad || x.top !== bad.top);
  const sLimit = `one colour at the clamp: under ${T.clampSide} % of a surface's lit side, or under ${T.clampFrame} % of the frame`;
  const sText = (/** @type {typeof sf.bad[number]} */ x) => `${Math.round(x.side)} % of the lit side of ${x.what} is one colour ${x.known ? `at litClamp ${clamp}` : `at light 2 or more, near litClamp ${clamp}`}, ${hexOf(x.top)}, on ${pct1(x.frame)} % of the frame${x.tones > 1 ? `, where ${x.tones} albedo tones land on it` : x.tones === 1 ? ', all of one albedo tone' : ''}`;
  /** @type {string[]} */ const out = [];
  if (bad) out.push(`${pct1(bad.share)} % of the lit px sit ${bad.where} and ${Math.round(bad.one)} % of them are one colour, ${hexOf(bad.top)}, on ${pct1(bad.frame)} % of the frame${bad.tones > 1 ? `, where ${bad.tones} albedo tones land on it` : bad.tones === 1 ? ', all of one albedo tone' : ''} (${limit})`);
  if (named.length) out.push(`${sText(named[0])}${named.length > 1 ? `; and ${named.length - 1} more surface${named.length > 2 ? 's' : ''} (${listOf(named.slice(1).map((x) => `${x.what} ${hexOf(x.top)}`))})` : ''} (${sLimit})`);
  if (out.length) return { ok: false, measure: out.join('; ') };
  const most = sf.most;
  return { ok: true, measure: `${sets.map((x) => `${pct1(x.share)} % of the lit px ${x.where.replace(/ \(.*$/, '')}${x.share > 0 ? `, their commonest colour ${hexOf(x.top)} ${Math.round(x.one)} % of them and ${pct1(x.frame)} % of the frame` : ''}`).join('; ')} (${limit})${sf.read ? `; per surface${most ? `, the most one colour at the clamp holds of a lit side: ${Math.round(most.side)} %, ${hexOf(most.top)}, ${pct1(most.frame)} % of the frame` : ', none reaches the clamp'} (${sLimit})` : ''}` };
}

/**
 * headroom, per surface. A SURFACE is a connected area of lit px at one depth whose albedo neighbours are within
 * LOOK_LIMITS.surface of each other (Oklab): a wall with its courses, not the wall and the ground under it; with
 * no albedo view, an area at one depth. Its LIT SIDE is its px at half of its top light (its p90) or more: a shade
 * side is not held against it. A px is AT THE CLAMP when its albedo x light reaches litClamp, or when its light is
 * at the view's top and the frame says it is near the clamp (prelut, else the frame: its brightest channel at
 * LOOK_LIMITS.nearCap of litClamp, or of white where the clamp is over it); a px that prelut shows well over the clamp
 * is an emitter or under a glow and is left out. A surface fails when ONE final colour at the clamp holds
 * LOOK_LIMITS.clampSide % of its lit side and LOOK_LIMITS.clampFrame % of the frame, its px near the clamp
 * (LOOK_LIMITS.nearCap of it) counted with it, since the snap gives a step just under the clamp the same colour: the
 * lit side of a pale thing in one tone, whatever the ground beside it does. A pool's core is a small part of its surface's lit side and passes.
 * With no light environment (a picture from a file) the clamp is the engine's default and a surface in ONE albedo tone
 * is not failed: one tone under any light is one colour, and whether the clamp did it is not known.
 * @param {ReturnType<typeof lookContext>} C @param {LookInput} inp
 */
function headroomSurfaces(C, inp) {
  /** @type {{ what: string, side: number, frame: number, top: number, tones: number, known: boolean }[]} */ const bad = [];
  /** @type {{ side: number, frame: number, top: number } | null} */ let most = null;
  if (!C.LV || !C.final || !C.lum || !C.z || !C.bmap) return { bad, most, read: false };
  const T = LOOK_LIMITS, { W, H, N, bmap, z } = C, clamp = clampOf(inp), envKnown = !!(inp.env && typeof inp.env === 'object'), cap = Math.min(1, clamp);
  const rgb = /** @type {Float32Array} */ (C.LV.rgb), lum = C.lum, ad = C.albedo ? C.albedo.data : null, fd = C.final.data, pd = C.prelut ? C.prelut.data : null, sd = pd || fd;
  const lit = (/** @type {number} */ i) => !(bmap[i] < 0 || C.sky[bmap[i]] || (C.unlit && C.unlit[i]));
  const keyOf = (/** @type {Uint8Array | Uint8ClampedArray} */ d, /** @type {number} */ i) => (d[i * 4] << 16) | (d[i * 4 + 1] << 8) | d[i * 4 + 2];
  const topOf = (/** @type {Uint8Array | Uint8ClampedArray} */ d, /** @type {number} */ p) => Math.max(LIN8[d[p]], LIN8[d[p + 1]], LIN8[d[p + 2]]);
  /** @type {Map<number, number[]>} */ const memo = new Map();
  const labOf = (/** @type {number} */ p) => { const d = /** @type {Uint8Array | Uint8ClampedArray} */ (ad), key = (d[p] << 16) | (d[p + 1] << 8) | d[p + 2]; let v = memo.get(key); if (!v) { v = rgbToOklab(d[p], d[p + 1], d[p + 2]); memo.set(key, v); } return v; };
  const same = (/** @type {number} */ i, /** @type {number} */ j) => {
    if (Math.abs(z[i] - z[j]) > 0.009) return false;
    if (!ad) return true;
    const p = i * 4, q = j * 4;
    if (ad[p] === ad[q] && ad[p + 1] === ad[q + 1] && ad[p + 2] === ad[q + 2]) return true;
    const a = labOf(p), b = labOf(q);
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) <= T.surface;
  };
  // 0 not at the clamp · 1 known by albedo x light (at `part` of the clamp) · 2 at the view's top and near the clamp in the frame
  const atClamp = (/** @type {number} */ i, /** @type {number} */ part) => {
    const p = i * 4;
    if (pd && clamp <= 0.85 && topOf(pd, p) > clamp * 1.15) return 0;
    if (ad && Math.max(LIN8[ad[p]] * rgb[i * 3], LIN8[ad[p + 1]] * rgb[i * 3 + 1], LIN8[ad[p + 2]] * rgb[i * 3 + 2]) >= clamp * part) return 1;
    return C.LV && C.LV.clipped[i] === 1 && topOf(sd, p) >= T.nearCap * cap ? 2 : 0;
  };
  const floor = (T.clampFrame / 100) * N, seen = new Uint8Array(N), mem = new Int32Array(N), buf = new Float32Array(N);
  const regions = C.plan ? regionPx(C) : [];
  /** @type {Map<number, number>} */ const cols = new Map(), under = new Map();
  for (let s0 = 0; s0 < N; s0++) {
    if (seen[s0] || !lit(s0)) continue;
    let n = 0, head = 0;
    mem[n++] = s0; seen[s0] = 1;
    while (head < n) {
      const i = mem[head++], x = i % W, y = (i - x) / W;
      if (x > 0 && !seen[i - 1] && lit(i - 1) && same(i, i - 1)) { seen[i - 1] = 1; mem[n++] = i - 1; }
      if (x < W - 1 && !seen[i + 1] && lit(i + 1) && same(i, i + 1)) { seen[i + 1] = 1; mem[n++] = i + 1; }
      if (y > 0 && !seen[i - W] && lit(i - W) && same(i, i - W)) { seen[i - W] = 1; mem[n++] = i - W; }
      if (y < H - 1 && !seen[i + W] && lit(i + W) && same(i, i + W)) { seen[i + W] = 1; mem[n++] = i + W; }
    }
    if (n < floor) continue;
    for (let q = 0; q < n; q++) buf[q] = lum[mem[q]];
    const sorted = buf.subarray(0, n).sort(), half = sorted[Math.min(n - 1, Math.floor(0.9 * n))] / 2;
    let side = 0, known = 0;
    cols.clear();
    for (let q = 0; q < n; q++) {
      const i = mem[q];
      if (lum[i] < half) continue;
      side++;
      const c = atClamp(i, 0.98);
      if (!c) continue;
      const key = keyOf(fd, i) * 2 + (c === 1 ? 1 : 0);
      cols.set(key, (cols.get(key) ?? 0) + 1);
    }
    // the commonest colour at the clamp (its px known by the albedo and those at the view's top, together)
    let top = -1, c = 0;
    for (const [key, q] of cols) { const col = Math.floor(key / 2), all = (cols.get(col * 2) ?? 0) + (cols.get(col * 2 + 1) ?? 0); if (all > c || (all === c && q > 0 && col < top)) { c = all; top = col; known = cols.get(col * 2 + 1) ?? 0; } }
    if (top < 0 || !side) continue;
    // what that colour holds of the lit side: its px at the clamp and those NEAR it (T.nearCap of it) that the snap
    // gave the same colour, a darker step of the ramp that the clamp colour swallowed
    c = 0;
    for (let q = 0; q < n; q++) { const i = mem[q]; if (lum[i] >= half && keyOf(fd, i) === top && atClamp(i, T.nearCap)) c++; }
    const share = (100 * c) / side, frame = (100 * c) / N;
    if (!most || share > most.side) most = { side: share, frame, top };
    if (c < floor || share < T.clampSide) continue;
    // the albedo tones under that colour, the box of its px, and the named region most of them lie in
    let tones = 0, x0 = W, y0 = H, x1 = -1, y1 = -1;
    under.clear();
    for (let q = 0; q < n; q++) {
      const i = mem[q];
      if (lum[i] < half || keyOf(fd, i) !== top || !atClamp(i, T.nearCap)) continue;
      const x = i % W, y = (i - x) / W;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      seen[i] = 2;
      if (ad) { const a = keyOf(ad, i); under.set(a, (under.get(a) ?? 0) + 1); }
    }
    for (const q of under.values()) if (q >= (T.tone / 100) * c) tones++;
    // with no light environment the clamp is a guess: one albedo tone in one colour is not laid at its door
    if (!envKnown && tones < 2) { for (let q = 0; q < n; q++) if (seen[mem[q]] === 2) seen[mem[q]] = 1; continue; }
    let what = `a surface at ${x0},${y0} (${x1 - x0 + 1}x${y1 - y0 + 1})`;
    for (const r of regions) { let inR = 0; for (let q = 0; q < r.px.length; q++) if (seen[r.px[q]] === 2) inR++; if (inR >= c / 2) { what = `region ${r.name}`; break; } }
    for (let q = 0; q < n; q++) if (seen[mem[q]] === 2) seen[mem[q]] = 1;
    bad.push({ what, side: share, frame, top, tones, known: known >= c / 2 });
  }
  bad.sort((a, b) => b.frame - a.frame);
  return { bad, most, read: true };
}

/** The lamps of a round in view px: the page's, else the plan's. @param {ReturnType<typeof lookContext>} C @param {LookInput} inp */
function lampsOf(C, inp) {
  if (Array.isArray(inp.lights) && inp.lights.length) {
    return inp.lights.filter((l) => l && Number.isFinite(l.vx ?? l.x) && Number.isFinite(l.vy ?? l.y) && l.radius > 0).map((l) => ({ x: +(l.vx ?? l.x), y: +(l.vy ?? l.y), r: +l.radius }));
  }
  const v = C.view, lamps = C.plan && C.plan.light && Array.isArray(C.plan.light.lamps) ? C.plan.light.lamps : [];
  if (!v) return [];
  return lamps.filter((/** @type {any} */ l) => l && Number.isFinite(l.x) && Number.isFinite(l.y) && l.radius > 0)
    .map((/** @type {any} */ l) => ({ x: ((l.x - v[0]) / v[2]) * C.W, y: ((l.y - v[1]) / v[3]) * C.H, r: l.radius * Math.min(C.W, C.H) }));
}

/**
 * The emissive of each plan lamp's body, for a page whose lights do not say it: the glowing shape of the lamp's own
 * plane that holds the lamp's place, else the nearest one inside its reach (as world/blockout.js takes it).
 * @param {any} plan @returns {number[]}
 */
function planLampBodies(plan) {
  const lamps = plan && plan.light && Array.isArray(plan.light.lamps) ? plan.light.lamps : [], sz = plan && Array.isArray(plan.size) ? plan.size : [1, 1], sc = plan && Array.isArray(plan.scene) ? plan.scene : sz;
  /** @type {number[]} */ const out = [];
  for (const l of lamps) {
    if (!l || !Number.isFinite(l.x) || !Number.isFinite(l.y)) continue;
    const reach = (l.radius > 0 ? l.radius : 0.15) * Math.min(sz[0], sz[1]);
    let emis = 0, best = Infinity;
    for (const sh of plan.shapes || []) {
      const e = sh && sh.material && sh.material.emis, bx = e > 0 && sh.plane === l.plane ? shapeBox(sh.shape) : null;
      if (!bx) continue;
      const d = Math.hypot(Math.max(bx[0] - l.x, 0, l.x - (bx[0] + bx[2])) * sc[0], Math.max(bx[1] - l.y, 0, l.y - (bx[1] + bx[3])) * sc[1]);
      if (d <= reach && d < best) { best = d; emis = Math.round(e); }
    }
    if (emis) out.push(emis);
  }
  return out;
}

/**
 * lamp-ramps: what the palette snap does round a lamp, lamp bodies, the lights' dither. Two things are read from
 * prelut against the frame. (1) HUE: a connected area whose px move in hue at the snap (LOOK_LIMITS.hue, ab, grey).
 * (2) A GLOW'S RIM, with the albedo and light views and the page's light environment (its litClamp, the default
 * where it sets none): two neighbours of ONE albedo colour, on a surface the light itself brings to about the cap, whose prelut
 * is smooth (they differ by a third of the frame's step at most) while the frame steps LOOK_LIMITS.rim or more, the
 * brighter of them over the lit cap. No lit surface reaches over the cap, so what lifts it there is an emitter's
 * glow, and the step is the edge of a disc or a ring the snap drew round the emitter in whatever colour lay nearest,
 * its own ramp's or another's. A pool's bands on a surface under the cap are light and are not read. A lamp body's
 * emissive is taken from the page's lights (`emis`); where they do not say it, a plan that sets a lamp's body over
 * the range is named. Three more are read round the lamps (the page's lights, else the plan's; none known: not
 * read). (3) A PALE POOL'S HUE: in a lamp's radius a px whose prelut has a hue at all (chroma LOOK_LIMITS.pale) and
 * whose frame colour keeps under LOOK_LIMITS.paleKeep of that chroma along the prelut's own hue (it went grey, or to
 * the other side) with a move of LOOK_LIMITS.paleAb and of paleMove x its chroma: the limits follow the prelut's own
 * chroma, so a faint warm pool that the snap turns to the surface's own cool or grey tones is counted, in areas of
 * paleSnap x the hue measure's px. (4) A GLOW CUT INTO RINGS where nothing is lit (glowRings): the sky, and px with
 * no normal on a plane behind the play plane. (5) RINGS ROUND A LIGHT (lightRings): bands the snap made, counted
 * along rays out of each light. Not seen by any: a glow on a play-plane surface UNDER the cap whose prelut already
 * lies nearest another ramp's colour (a faithful snap within LOOK_LIMITS.hue degrees), a pool in a few wide bands
 * of its surface's own hue, and what stands behind a lamp no light row or plan names. What could not be read is
 * said in the measure, passing or failing.
 * @param {ReturnType<typeof lookContext>} C @param {LookInput} inp
 */
function lampRampsCheck(C, inp) {
  const T = LOOK_LIMITS;
  /** @type {string[]} */ const bad = [], good = [], unread = [];
  let rimNote = '';
  const rows = Array.isArray(inp.lights) ? inp.lights : [];
  let said = false;
  for (const l of rows) {
    const e = l && (l.emis ?? l.emissive);
    if (!Number.isFinite(e)) continue;
    said = true;
    if (e < T.emis[0] || e > T.emis[1]) bad.push(`a lamp body's emissive is ${e} (${T.emis[0]} to ${T.emis[1]})`); else good.push(`lamp emissive ${e}`);
  }
  // (the plan speaks for a page it was built from: only a body it sets over the range is said, once)
  if (!said && C.plan) { const over = planLampBodies(C.plan).filter((e) => e > T.emis[1]); if (over.length) bad.push(`plan.json gives a lamp's body emissive ${Math.max(...over)} (${T.emis[0]} to ${T.emis[1]}: over it a small body blooms into a disc)`); }
  const dith = inp.env && inp.env.lights && inp.env.lights.dither;
  if (Number.isFinite(dith)) { if (dith > T.dither) bad.push(`lights.dither is ${dith} (${T.dither} at most)`); else good.push(`lights.dither ${dith}`); }
  if (C.prelut && C.final) {
    const { W, H, N } = C, pd = C.prelut.data, fd = C.final.data, mv = new Uint8Array(N);
    /** @type {Map<number, number[]>} */ const memo = new Map();
    const lab = (/** @type {Uint8Array | Uint8ClampedArray} */ d, /** @type {number} */ p) => { const key = (d[p] << 16) | (d[p + 1] << 8) | d[p + 2]; let v = memo.get(key); if (!v) { v = rgbToOklab(d[p], d[p + 1], d[p + 2]); memo.set(key, v); } return v; };
    const need = Math.max(12, Math.round(T.snap * (Math.min(W, H) / 360) ** 2)), stack = new Int32Array(N), lamps = lampsOf(C, inp);
    const lampAt = (/** @type {number} */ x, /** @type {number} */ y) => lamps.findIndex((l) => Math.hypot(x - l.x, y - l.y) <= l.r);
    // mv: 1 a px that moves in hue · 3 a pale px in a lamp's radius that loses its hue (and does not move by the first rule)
    for (let i = 0, p = 0; i < N; i++, p += 4) {
      if (pd[p] === fd[p] && pd[p + 1] === fd[p + 1] && pd[p + 2] === fd[p + 2]) continue;
      const a = lab(pd, p), b = lab(fd, p), ca = Math.hypot(a[1], a[2]), cb = Math.hypot(b[1], b[2]), dab = Math.hypot(a[1] - b[1], a[2] - b[2]);
      if (ca >= T.chroma && cb >= T.chroma) {
        let dh = Math.abs(Math.atan2(a[2], a[1]) - Math.atan2(b[2], b[1])) * (180 / Math.PI);
        if (dh > 180) dh = 360 - dh;
        if (dh >= T.hue && dab >= T.ab) mv[i] = 1;
      } else if (dab >= T.grey) mv[i] = 1;
      if (!mv[i] && lamps.length && ca >= T.pale && dab >= T.paleAb && dab >= T.paleMove * ca && a[1] * b[1] + a[2] * b[2] < T.paleKeep * ca * ca && lampAt(i % W, Math.floor(i / W)) >= 0) mv[i] = 3;
    }
    // the largest connected area that moves
    let best = 0, bx0 = 0, by0 = 0, bx1 = 0, by1 = 0, areas = 0;
    for (let s0 = 0; s0 < N; s0++) {
      if (mv[s0] !== 1) continue;
      let sp = 0, n = 0, x0 = W, y0 = H, x1 = -1, y1 = -1;
      stack[sp++] = s0; mv[s0] = 2;
      while (sp) {
        const i = stack[--sp], x = i % W, y = (i - x) / W;
        n++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && mv[i - 1] === 1) { mv[i - 1] = 2; stack[sp++] = i - 1; }
        if (x < W - 1 && mv[i + 1] === 1) { mv[i + 1] = 2; stack[sp++] = i + 1; }
        if (y > 0 && mv[i - W] === 1) { mv[i - W] = 2; stack[sp++] = i - W; }
        if (y < H - 1 && mv[i + W] === 1) { mv[i + W] = 2; stack[sp++] = i + W; }
      }
      if (n >= need) areas++;
      if (n > best) { best = n; bx0 = x0; by0 = y0; bx1 = x1; by1 = y1; }
    }
    if (best >= need) {
      // what it snapped to: its commonest final colour, and the ramp of the plan that holds it
      /** @type {Map<number, number>} */ const cols = new Map();
      for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) { const i = y * W + x; if (mv[i] !== 2) continue; const key = (fd[i * 4] << 16) | (fd[i * 4 + 1] << 8) | fd[i * 4 + 2]; cols.set(key, (cols.get(key) ?? 0) + 1); }
      let top = 0, n = 0;
      for (const [k, c] of cols) if (c > n) { n = c; top = k; }
      const ramps = C.plan && C.plan.palette && C.plan.palette.ramps ? C.plan.palette.ramps : {}, ramp = Object.keys(ramps).find((r) => Array.isArray(ramps[r]) && ramps[r].includes(top));
      const li = lampAt((bx0 + bx1) / 2, (by0 + by1) / 2);
      bad.unshift(`an area of ${best} px at ${bx0},${by0} (${bx1 - bx0 + 1}x${by1 - by0 + 1})${li >= 0 ? `, inside lamp ${li + 1}'s radius,` : lamps.length ? ', outside every lamp\'s radius,' : ''} changes hue at the palette snap: it snaps to ${hexOf(top)}${ramp ? ` of ramp ${ramp}` : ''}${areas > 1 ? ` (${areas} such areas)` : ''}`);
    } else good.unshift(`prelut and final keep their hues (the largest area that moves: ${best} px, limit ${need})`);
    // a pale pool's hue: the largest connected area of pale px that lose it, what prelut shows there and what the frame does
    if (lamps.length) {
      const pNeed = T.paleSnap * need;
      let pb = 0, px0 = 0, py0 = 0, px1 = 0, py1 = 0, pAreas = 0;
      for (let s0 = 0; s0 < N; s0++) {
        if (mv[s0] !== 3) continue;
        let sp = 0, n = 0, x0 = W, y0 = H, x1 = -1, y1 = -1;
        stack[sp++] = s0; mv[s0] = 4;
        while (sp) {
          const i = stack[--sp], x = i % W, y = (i - x) / W;
          n++;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          if (x > 0 && mv[i - 1] === 3) { mv[i - 1] = 4; stack[sp++] = i - 1; }
          if (x < W - 1 && mv[i + 1] === 3) { mv[i + 1] = 4; stack[sp++] = i + 1; }
          if (y > 0 && mv[i - W] === 3) { mv[i - W] = 4; stack[sp++] = i - W; }
          if (y < H - 1 && mv[i + W] === 3) { mv[i + W] = 4; stack[sp++] = i + W; }
        }
        if (n >= pNeed) pAreas++;
        if (n > pb) { pb = n; px0 = x0; py0 = y0; px1 = x1; py1 = y1; }
      }
      if (pb >= pNeed) {
        // the frame colour most of its px took, and the mean of prelut under that colour
        /** @type {Map<number, number>} */ const cols = new Map();
        for (let y = py0; y <= py1; y++) for (let x = px0; x <= px1; x++) { const i = y * W + x; if (mv[i] !== 4) continue; const key = (fd[i * 4] << 16) | (fd[i * 4 + 1] << 8) | fd[i * 4 + 2]; cols.set(key, (cols.get(key) ?? 0) + 1); }
        let top = 0, n = 0, r = 0, g = 0, b = 0, m = 0;
        for (const [k, c] of cols) if (c > n) { n = c; top = k; }
        for (let y = py0; y <= py1; y++) for (let x = px0; x <= px1; x++) { const i = y * W + x, p = i * 4; if (mv[i] !== 4 || ((fd[p] << 16) | (fd[p + 1] << 8) | fd[p + 2]) !== top) continue; r += pd[p]; g += pd[p + 1]; b += pd[p + 2]; m++; }
        const ramps = C.plan && C.plan.palette && C.plan.palette.ramps ? C.plan.palette.ramps : {}, ramp = Object.keys(ramps).find((q) => Array.isArray(ramps[q]) && ramps[q].includes(top));
        const li = lampAt((px0 + px1) / 2, (py0 + py1) / 2);
        bad.push(`an area of ${pb} px at ${px0},${py0} (${px1 - px0 + 1}x${py1 - py0 + 1})${li >= 0 ? `, inside lamp ${li + 1}'s radius,` : ''} loses the pool's hue at the palette snap: prelut is about ${hexOf((Math.round(r / m) << 16) | (Math.round(g / m) << 8) | Math.round(b / m))} there, the frame ${hexOf(top)}${ramp ? ` of ramp ${ramp}` : ''}${pAreas > 1 ? ` (${pAreas} such areas)` : ''}`);
      } else good.push(`no pale pool loses its hue (the largest such area: ${pb} px, limit ${pNeed})`);
    } else unread.push('a pale pool\'s hue and rings round a light were not read (no lamp is known: the page\'s lights, or the plan\'s)');
    // a glow's rim over the lit cap: the px on the brighter side of each such step, gathered where they lie together
    // (cells of LOOK_LIMITS.rimCell of the shorter side that touch: the dashes of one ring are one cluster)
    // (the page's env as it was set: a page that sets no litClamp has the default)
    const clamp = inp.env && typeof inp.env === 'object' ? (Number.isFinite(inp.env.litClamp) ? inp.env.litClamp : LIT_CLAMP) : NaN, ad = C.albedo ? C.albedo.data : null;
    if (ad && C.LV && Number.isFinite(clamp)) {
      const cs = Math.max(4, Math.round(T.rimCell * Math.min(W, H))), cw = Math.ceil(W / cs), ch = Math.ceil(H / cs);
      // is the surface itself lit to about the cap there? Its albedo x the light, or a light over the view's top (how
      // far over is not known). A px far under the cap by its own light and yet over it in prelut shows something
      // else: a mirror's picture, its own emission, air light
      const rgb = /** @type {Float32Array} */ (C.LV.rgb), top1 = C.LV.clipped;
      const atCap = (/** @type {number} */ i) => top1[i] === 1 || Math.max(LIN8[ad[i * 4]] * rgb[i * 3], LIN8[ad[i * 4 + 1]] * rgb[i * 3 + 1], LIN8[ad[i * 4 + 2]] * rgb[i * 3 + 2]) >= clamp * T.nearCap;
      const cell = new Int32Array(cw * ch), beside = new Int32Array(N).fill(-1);
      const cap = clamp * T.over, topOf = (/** @type {number} */ p) => Math.max(LIN8[pd[p]], LIN8[pd[p + 1]], LIN8[pd[p + 2]]);
      const skip = (/** @type {number} */ i) => (C.bmap && (C.bmap[i] < 0 || C.sky[C.bmap[i]])) || (C.unlit && C.unlit[i]);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, p = i * 4;
        if (skip(i)) continue;
        for (let dir = 0; dir < 2; dir++) {
          if (dir ? y + 1 >= H : x + 1 >= W) continue;
          const j = dir ? i + W : i + 1, q = j * 4;
          if ((fd[p] === fd[q] && fd[p + 1] === fd[q + 1] && fd[p + 2] === fd[q + 2]) || ad[p] !== ad[q] || ad[p + 1] !== ad[q + 1] || ad[p + 2] !== ad[q + 2] || skip(j)) continue;
          const ti = topOf(p), tj = topOf(q);
          if (Math.max(ti, tj) <= cap || !atCap(i) || !atCap(j)) continue;
          const a = lab(fd, p), b = lab(fd, q), dF = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
          if (dF < T.rim) continue;
          const pa = lab(pd, p), pb = lab(pd, q);
          if (Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]) * T.smooth > dF) continue;
          const hi = ti >= tj ? i : j, lo = hi === i ? j : i;
          if (beside[hi] >= 0) continue;
          beside[hi] = lo;
          cell[Math.floor(((hi - (hi % W)) / W) / cs) * cw + Math.floor((hi % W) / cs)]++;
        }
      }
      // clusters of cells that touch; the one with most px
      const lbl = new Int32Array(cw * ch), cst = new Int32Array(cw * ch);
      let worst = 0, wl = 0, clusters = 0, nl = 0;
      for (let c0 = 0; c0 < cell.length; c0++) {
        if (!cell[c0] || lbl[c0]) continue;
        nl++;
        let sp = 0, n = 0;
        cst[sp++] = c0; lbl[c0] = nl;
        while (sp) {
          const c = cst[--sp], cx = c % cw, cy = (c - cx) / cw;
          n += cell[c];
          for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
            const xx = cx + u, yy = cy + v;
            if (xx < 0 || yy < 0 || xx >= cw || yy >= ch || !cell[yy * cw + xx] || lbl[yy * cw + xx]) continue;
            lbl[yy * cw + xx] = nl; cst[sp++] = yy * cw + xx;
          }
        }
        if (n >= need) clusters++;
        if (n > worst) { worst = n; wl = nl; }
      }
      if (worst >= need) {
        /** @type {Map<number, number>} */ const pairs = new Map();
        let x0 = W, y0 = H, x1 = -1, y1 = -1;
        for (let i = 0; i < N; i++) {
          if (beside[i] < 0) continue;
          const x = i % W, y = (i - x) / W;
          if (lbl[Math.floor(y / cs) * cw + Math.floor(x / cs)] !== wl) continue;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          const lo = beside[i], key = ((fd[i * 4] << 16) | (fd[i * 4 + 1] << 8) | fd[i * 4 + 2]) * 16777216 + ((fd[lo * 4] << 16) | (fd[lo * 4 + 1] << 8) | fd[lo * 4 + 2]);
          pairs.set(key, (pairs.get(key) ?? 0) + 1);
        }
        let key = 0, n = 0;
        for (const [k, c] of pairs) if (c > n) { n = c; key = k; }
        const li = lampAt((x0 + x1) / 2, (y0 + y1) / 2);
        bad.push(`a glow ends in a hard edge the snap made: ${worst} px at ${x0},${y0} (${x1 - x0 + 1}x${y1 - y0 + 1})${li >= 0 ? `, inside lamp ${li + 1}'s radius,` : lamps.length ? ', outside every lamp\'s radius,' : ''} take ${hexOf(Math.floor(key / 16777216))} beside ${hexOf(key % 16777216)} on one surface, over the lit cap, where prelut is smooth: a disc or a ring round the emitter${clusters > 1 ? ` (${clusters} such places)` : ''}`);
      } else good.push(`no glow ends in a hard edge over the lit cap (${worst} px together, limit ${need})`);
    } else rimNote = `a glow's rim was not read (it takes ${!ad ? 'the albedo view' : !C.LV ? 'the light view' : 'the page\'s light environment'})`;
    // a glow cut into rings over the sky or a plane behind, and rings round each light
    if (lamps.length) {
      const gr = glowRings(C, lamps, lab, need);
      if (!gr) unread.push('a glow over the sky or a plane behind was not read (it takes the depth and the albedo views)');
      else if (gr.n >= need) {
        const li = lampAt(gr.x0 + gr.w / 2, gr.y0 + gr.h / 2);
        bad.push(`a glow is cut into rings where nothing is lit (${gr.sky ? 'the sky' : 'a plane behind the play plane'}): ${gr.n} px at ${gr.x0},${gr.y0} (${gr.w}x${gr.h})${li >= 0 ? `, inside lamp ${li + 1}'s radius,` : ''} in bands of ${gr.wMax} px or under, ${hexOf(gr.a)} beside ${hexOf(gr.b)}, where prelut is smooth${gr.clusters > 1 ? ` (${gr.clusters} such places)` : ''}`);
      } else good.push(`no glow is cut into rings over the sky or a flat plane behind (${gr.n} px together, limit ${need}${gr.normals ? '' : '; planes behind were not read: it takes the normal view'})`);
      if (gr && gr.formed >= need) unread.push(`a glow over a formed plane behind was not read for rings (${gr.formed} px with a normal inside a lamp's radius: a band there can be the form's own)`);
      const lr = lightRings(C, lamps, lab);
      const some = `${Math.ceil(T.rayShare * T.rays)} of`;
      if (lr.worst > T.rings) bad.push(`rings round lamp ${lr.lamp + 1} (at ${Math.round(lamps[lr.lamp].x)},${Math.round(lamps[lr.lamp].y)}): ${some} the ${T.rays} rays out of it cross ${lr.worst} bands of ${lr.wMax} px or under that the snap made (${T.rings} at most), ${lr.cols.map(hexOf).join(', ')}, where prelut is smooth`);
      else good.push(`no light is ringed (${lr.worst} thin band${lr.worst === 1 ? '' : 's'} the snap made on ${some} a light's ${T.rays} rays, ${T.rings} at most)`);
    }
  }
  if (rimNote) unread.push(rimNote);
  if (!bad.length && !good.length && !unread.length) return null;
  const note = unread.length ? `; ${unread.join('; ')}` : '';
  return { ok: !bad.length, measure: bad.length ? `${bad.join('; ')}${note}` : good.length ? `${good.join(', ')}${note}` : unread.join('; ') };
}

/**
 * A glow cut into rings where nothing is lit: px of the sky, or px with no normal on a plane behind the play plane,
 * inside a lamp's radius. There no key or pool models anything, so a band of one frame colour up to LOOK_LIMITS.thin
 * of the shorter side wide, on ONE albedo colour, between two steps of LOOK_LIMITS.rim or more of which one is smooth
 * in prelut (LOOK_LIMITS.smooth) and the other at least amplified by the snap (LOOK_LIMITS.amp: a quantised glow is
 * stepped in prelut too), is a ring the snap drew in a glow. Bands are read along rows and columns; a dithered seam
 * (the same colour on both sides, one px wide) is not a band. The px are gathered as a glow's rim is, in touching
 * cells; the largest gathering is returned. null without the depth and albedo views.
 * @param {ReturnType<typeof lookContext>} C @param {{ x: number, y: number, r: number }[]} lamps
 * @param {(d: Uint8Array | Uint8ClampedArray, p: number) => number[]} lab @param {number} need
 */
function glowRings(C, lamps, lab, need) {
  if (!C.bmap || !C.z || !C.albedo || !C.prelut || !C.final) return null;
  const T = LOOK_LIMITS, { W, H, N, bmap } = C, fd = C.final.data, pd = C.prelut.data, ad = C.albedo.data, nd = C.normal ? C.normal.data : null, tol = PLANE_LIGHT.normalTol;
  const wMax = Math.max(3, Math.round(T.thin * Math.min(W, H)));
  // 1 a sky px · 2 a px with no normal behind the play plane (past the depth to which a lamp lights a surface: the
  // default depth model's, whatever band the page's layer table puts it in) · 0 anything else, or outside every lamp's radius
  // `formed`: the px behind the play plane, in a lamp's radius, that carry a normal: the key models them, a band on
  // them can be the form's own, and they are NOT read (the caller says how many)
  const where = new Uint8Array(N), z = /** @type {Float32Array} */ (C.z);
  let formed = 0;
  for (let i = 0; i < N; i++) {
    const k = bmap[i];
    if (k < 0 || (C.unlit && C.unlit[i])) continue;
    const behind = !C.sky[k] && z[i] >= BEHIND_Z && !!nd, flat = behind && Math.abs(nd[i * 4] - 128) <= tol && Math.abs(nd[i * 4 + 1] - 128) <= tol;
    const kind = C.sky[k] ? 1 : flat ? 2 : behind ? 3 : 0;
    if (!kind) continue;
    const x = i % W, y = (i - x) / W;
    for (const l of lamps) if (Math.hypot(x - l.x, y - l.y) <= l.r) { if (kind === 3) formed++; else where[i] = kind; break; }
  }
  const keyOf = (/** @type {number} */ i) => (fd[i * 4] << 16) | (fd[i * 4 + 1] << 8) | fd[i * 4 + 2];
  // 0 no hard step the snap made between two px of one albedo colour and one facing (where the normal turns, the step
  // is the edge of a facet: form, not a ring) · 1 amplified · 2 smooth in prelut
  const step = (/** @type {number} */ i, /** @type {number} */ j) => {
    const p = i * 4, q = j * 4;
    if (ad[p] !== ad[q] || ad[p + 1] !== ad[q + 1] || ad[p + 2] !== ad[q + 2]) return 0;
    if (nd && (Math.abs(nd[p] - nd[q]) > tol || Math.abs(nd[p + 1] - nd[q + 1]) > tol)) return 0;
    const a = lab(fd, p), b = lab(fd, q), dF = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    if (dF < T.rim) return 0;
    const pa = lab(pd, p), pb = lab(pd, q), dP = Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
    return dP * T.smooth <= dF ? 2 : dP * T.amp <= dF ? 1 : 0;
  };
  const ring = new Int32Array(N).fill(-1);
  for (let pass = 0; pass < 2; pass++) {
    const A = pass ? W : H, B = pass ? H : W;
    for (let a = 0; a < A; a++) {
      const at = (/** @type {number} */ b) => (pass ? b * W + a : a * W + b);
      let s = 0, prevLen = 0, prevKey = -1;
      while (s < B) {
        const k = keyOf(at(s));
        let e = s;
        while (e + 1 < B && keyOf(at(e + 1)) === k) e++;
        const len = e - s + 1;
        if (s > 0 && e + 1 < B && len <= wMax && where[at(s)]) {
          const k2 = keyOf(at(e + 1));
          let e2 = e + 1;
          while (e2 + 1 < B && e2 - e < 2 && keyOf(at(e2 + 1)) === k2) e2++;
          // a dithered seam: the same colour on both sides and one of them a single px
          const dith = prevKey === k2 && (prevLen === 1 || e2 - e === 1);
          const h1 = dith ? 0 : step(at(s - 1), at(s)), h2 = h1 ? step(at(e), at(e + 1)) : 0;
          if (h1 && h2 && h1 + h2 >= 3) for (let b = s; b <= e; b++) if (where[at(b)] && ring[at(b)] < 0) ring[at(b)] = at(s - 1);
        }
        prevLen = len; prevKey = k; s = e + 1;
      }
    }
  }
  // the px gathered in touching cells (as a glow's rim is); the gathering with most px
  const cs = Math.max(4, Math.round(T.rimCell * Math.min(W, H))), cw = Math.ceil(W / cs), ch = Math.ceil(H / cs);
  const cell = new Int32Array(cw * ch), lbl = new Int32Array(cw * ch), cst = new Int32Array(cw * ch);
  for (let i = 0; i < N; i++) if (ring[i] >= 0) cell[Math.floor(Math.floor(i / W) / cs) * cw + Math.floor((i % W) / cs)]++;
  let worst = 0, wl = 0, clusters = 0, nl = 0;
  for (let c0 = 0; c0 < cell.length; c0++) {
    if (!cell[c0] || lbl[c0]) continue;
    nl++;
    let sp = 0, n = 0;
    cst[sp++] = c0; lbl[c0] = nl;
    while (sp) {
      const c = cst[--sp], cx = c % cw, cy = (c - cx) / cw;
      n += cell[c];
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
        const xx = cx + u, yy = cy + v;
        if (xx < 0 || yy < 0 || xx >= cw || yy >= ch || !cell[yy * cw + xx] || lbl[yy * cw + xx]) continue;
        lbl[yy * cw + xx] = nl; cst[sp++] = yy * cw + xx;
      }
    }
    if (n >= need) clusters++;
    if (n > worst) { worst = n; wl = nl; }
  }
  /** @type {Map<number, number>} */ const pairs = new Map();
  let x0 = W, y0 = H, x1 = -1, y1 = -1, sky = 0;
  for (let i = 0; i < N; i++) {
    if (ring[i] < 0) continue;
    const x = i % W, y = (i - x) / W;
    if (lbl[Math.floor(y / cs) * cw + Math.floor(x / cs)] !== wl) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (where[i] === 1) sky++;
    const key = keyOf(i) * 16777216 + keyOf(ring[i]);
    pairs.set(key, (pairs.get(key) ?? 0) + 1);
  }
  let key = 0, n = 0;
  for (const [k, c] of pairs) if (c > n) { n = c; key = k; }
  return { n: worst, x0: worst ? x0 : 0, y0: worst ? y0 : 0, w: worst ? x1 - x0 + 1 : 0, h: worst ? y1 - y0 + 1 : 0, a: Math.floor(key / 16777216), b: key % 16777216, clusters, wMax, sky: sky * 2 >= worst, normals: !!nd, formed };
}

/**
 * Rings round a light: along LOOK_LIMITS.rays rays out of each light (to its radius or the frame's edge) a RING is a
 * band of one frame colour up to LOOK_LIMITS.thin of the shorter side wide whose two ends are steps of
 * LOOK_LIMITS.rayStep or more that the snap made (prelut is smooth across each: LOOK_LIMITS.smooth, so a band under
 * 3 px of a plain fall-off does not count: the frame follows prelut there). A pool that falls off in a few wide bands
 * has none; a hot core's steep fall is in prelut too and is not counted; a single px between two px of one colour, and
 * a run of px that each stand alone in the picture, is a dithered seam; a pool cut into many thin bands has one on every ray. Per light the count that LOOK_LIMITS.rayShare of its rays reach; the
 * light with the highest is returned, with the ring colours of such a ray.
 * @param {ReturnType<typeof lookContext>} C @param {{ x: number, y: number, r: number }[]} lamps
 * @param {(d: Uint8Array | Uint8ClampedArray, p: number) => number[]} lab
 */
function lightRings(C, lamps, lab) {
  const T = LOOK_LIMITS, { W, H } = C, fd = /** @type {Img} */ (C.final).data, pd = /** @type {Img} */ (C.prelut).data, wMax = Math.max(3, Math.round(T.thin * Math.min(W, H)));
  const keyOf = (/** @type {number} */ i) => (fd[i * 4] << 16) | (fd[i * 4 + 1] << 8) | fd[i * 4 + 2];
  const counts = new Int32Array(T.rays), reach = Math.max(0, Math.ceil(T.rayShare * T.rays) - 1);
  const alone = (/** @type {number} */ i) => {
    const c = keyOf(i), x = i % W;
    return !((x > 0 && keyOf(i - 1) === c) || (x + 1 < W && keyOf(i + 1) === c) || (i >= W && keyOf(i - W) === c) || (i + W < W * H && keyOf(i + W) === c));
  };
  /** @type {number[]} */ const px = [], at = [], sorted = [];
  let out = { lamp: 0, worst: 0, wMax, cols: /** @type {number[]} */ ([]) };
  for (let li = 0; li < lamps.length; li++) {
    const l = lamps[li];
    /** @type {number[][]} */ const ringCols = [];
    for (let k = 0; k < T.rays; k++) {
      const a = ((k + 0.5) * 2 * Math.PI) / T.rays, cx = Math.cos(a), sy = Math.sin(a);
      px.length = 0; at.length = 0;
      for (let t = 1; t <= l.r; t++) {
        const x = Math.round(l.x + cx * t), y = Math.round(l.y + sy * t);
        if (x < 0 || y < 0 || x >= W || y >= H) { if (px.length) break; continue; }
        const i = y * W + x;
        if (px[px.length - 1] !== i) px.push(i);
      }
      // the steps of the ray that the snap made, by the index of the px before each
      for (let q = 0; q + 1 < px.length; q++) {
        const i = px[q], j = px[q + 1];
        if (keyOf(i) === keyOf(j)) continue;
        const p = lab(fd, i * 4), n = lab(fd, j * 4), dF = Math.hypot(p[0] - n[0], p[1] - n[1], p[2] - n[2]);
        const pp = lab(pd, i * 4), pn = lab(pd, j * 4);
        at.push(dF >= T.rayStep && Math.hypot(pp[0] - pn[0], pp[1] - pn[1], pp[2] - pn[2]) * T.smooth <= dF ? q : -1 - q);
      }
      let n = 0;
      /** @type {number[]} */ const cols = [];
      for (let q = 0; q + 1 < at.length; q++) {
        if (at[q] < 0 || at[q + 1] < 0 || at[q + 1] - at[q] > wMax) continue;
        // a single px between two px of one colour is a dithered seam, not a band; so is a run of px that each stand
        // alone in the picture (no like px above, under, left or right: a ray at an angle crosses a dither in twos)
        if (at[q + 1] - at[q] === 1 && keyOf(px[at[q]]) === keyOf(px[at[q + 1] + 1])) continue;
        let lone = true;
        for (let e = at[q] + 1; lone && e <= at[q + 1]; e++) lone = alone(px[e]);
        if (lone) continue;
        n++;
        if (cols.length < 4) cols.push(keyOf(px[at[q] + 1]));
      }
      counts[k] = n; ringCols.push(cols);
    }
    sorted.length = 0;
    for (let k = 0; k < T.rays; k++) sorted.push(counts[k]);
    sorted.sort((p, q) => q - p);
    const v = sorted[reach];
    if (v > out.worst) { let k = 0; while (counts[k] !== v) k++; out = { lamp: li, worst: v, wMax, cols: ringCols[k] }; }
  }
  return out;
}

/** own-shadow: a named standing mass more than half in the key's cast shadow, in a daylight frame. @param {ReturnType<typeof lookContext>} C */
function ownShadowCheck(C) {
  if (!C.shadow || !C.final) return null;
  const T = LOOK_LIMITS, { N } = C, fd = C.final.data, sd = C.shadow.data;
  let day = 0;
  for (let i = 0, p = 0; i < N; i++, p += 4) if ((0.2126 * fd[p] + 0.7152 * fd[p + 1] + 0.0722 * fd[p + 2]) / 255 >= 0.36) day++;
  if ((100 * day) / N <= T.day) return null;                        // a night or a lamp-lit room: the key's shadow is not what makes it dark
  /** @type {string[]} */ const bad = [];
  let judged = 0, worst = 0;
  for (const r of regionPx(C)) {
    const mat = r.shape && r.shape.material;
    // what light is meant to land on (cast 'none': a ground, a back wall) and a region that asks for shade are not judged
    if (!r.shape || r.rg.expect === 'shade' || (mat && (mat.cast === 'none' || (mat.light && mat.light.unlit) || mat.emis > 0))) continue;
    let n = 0, sh = 0;
    for (let q = 0; q < r.px.length; q++) { const i = r.px[q]; if (C.bmap && C.sky[C.bmap[i]]) continue; n++; if (sd[i * 4] < T.shadowByte) sh++; }
    if (n < 64) continue;
    judged++;
    const s = (100 * sh) / n;
    if (s > worst) worst = s;
    if (s > T.shadow) bad.push(`${r.name} ${Math.round(s)} %`);
  }
  if (!judged) return null;
  return { ok: !bad.length, measure: bad.length ? `${listOf(bad)} in the key's cast shadow (a named thing: ${T.shadow} % at most)` : `${judged} named thing${judged > 1 ? 's' : ''}, the most shaded ${Math.round(worst)} % in the key's cast shadow (${T.shadow} % at most)` };
}

/** reads-at-1x: every box the page names stands off what is behind it, part by part. @param {ReturnType<typeof lookContext>} C @param {LookInput} inp */
function readsCheck(C, inp) {
  if (!C.final || !Array.isArray(inp.boxes)) return null;
  /** @type {string[]} */ const bad = [];
  let n = 0;
  for (const b of inp.boxes) {
    if (!b || !b.name || !(b.w >= 4 && b.h >= 4)) continue;
    const x = b.vx ?? b.x, y = b.vy ?? b.y;
    if (!(x + b.w > 0 && y + b.h > 0 && x < C.W && y < C.H)) continue;
    n++;
    const r = figureRead(/** @type {any} */ (C.final), [x, y, b.w, b.h]);
    if (!r.ok) bad.push(`${b.name} (its ${r.parts.filter((p) => !p.ok).map((p) => p.name).join(' and ')})`);
  }
  if (!n) return null;
  return { ok: !bad.length, measure: bad.length ? `${bad.length} of ${n} box${n > 1 ? 'es' : ''} do${bad.length === 1 ? 'es' : ''} not stand off what is behind at 1×: ${listOf(bad)}` : `${n} of ${n} box${n > 1 ? 'es' : ''} stand off what is behind at 1×` };
}

/**
 * The view a game opens on, in scene fractions of its plan: the entry camera when the round read one, else the plan's
 * own first view (firstView). @param {ReturnType<typeof lookContext>} C @param {LookInput} inp @returns {number[] | null}
 */
function openingView(C, inp) {
  const plan = C.plan, cam = inp.entry && inp.entry.cam;
  if (!plan) return null;
  if (cam && Number.isFinite(cam.x) && C.W > 0 && C.H > 0 && Array.isArray(plan.size)) {
    const sc = Array.isArray(plan.scene) ? plan.scene : plan.size, sw = (sc[0] * C.W) / plan.size[0], sh = (sc[1] * C.H) / plan.size[1];
    const vw = Math.min(1, C.W / sw), vh = Math.min(1, C.H / sh);
    return [Math.min(1 - vw, Math.max(0, cam.x / sw)), Math.min(1 - vh, Math.max(0, (Number.isFinite(cam.y) ? cam.y : 0) / sh)), vw, vh];
  }
  return firstView(plan);
}

/**
 * opening-view: the first view holds the hero, and no named region of the plan is cut by its edge or starts just past
 * it (under LOOK_LIMITS.near of a view away: a subject the opening misses by a few steps). Regions farther on are later
 * screens. @param {ReturnType<typeof lookContext>} C @param {LookInput} inp
 */
function openingCheck(C, inp) {
  const plan = C.plan, v = openingView(C, inp);
  if (!plan || !v || !Array.isArray(plan.regions) || !plan.regions.length) return null;
  const T = LOOK_LIMITS;
  // the share of a box the view shows, of what one view can show of it (a ground wider than the view is held when the view is full of it)
  const inView = (/** @type {number[]} */ b) => (Math.max(0, Math.min(b[0] + b[2], v[0] + v[2]) - Math.max(b[0], v[0])) * Math.max(0, Math.min(b[1] + b[3], v[1] + v[3]) - Math.max(b[1], v[1]))) / Math.max(1e-9, Math.min(b[2], v[2]) * Math.min(b[3], v[3]));
  /** @type {string[]} */ const bad = [], later = [];
  let held = 0;
  for (const rg of plan.regions) {
    if (!rg || !Array.isArray(rg.box)) continue;
    const s = inView(rg.box);
    if (s >= T.held) { held++; continue; }
    // how far past the view's edge it starts, in view widths (0: it is cut by the edge)
    const gap = Math.max(0, rg.box[0] - (v[0] + v[2]), v[0] - (rg.box[0] + rg.box[2])) / v[2];
    if (s > 0 || gap < T.near) bad.push(s > 0 ? `${rg.name} is cut by the first view's edge (${Math.round(100 * s)} % of it shows)` : `${rg.name} starts ${Math.round(100 * gap)} % of a view past the first view's edge`);
    else later.push(String(rg.name));
  }
  // the hero: the page's own box before any input, else the plan's figure shapes
  const boxes = inp.entry && Array.isArray(inp.entry.boxes) ? inp.entry.boxes.filter((b) => b && b.w > 0 && b.h > 0) : [], hero = boxes.find((b) => b.role === 'hero') || boxes[0];
  if (hero && C.W > 0) {
    const x = hero.vx ?? hero.x, y = hero.vy ?? hero.y;
    if (x < 0 || y < 0 || x + hero.w > C.W || y + hero.h > C.H) bad.push(`the hero (${hero.name ?? 'the first box'}) is not whole in the first view`);
  } else for (const s of plan.shapes || []) {
    const b = s && s.figure === true && s.shape && Array.isArray(s.shape.box) ? s.shape.box : null;
    if (b && inView(b) < T.held) bad.push(`the figure ${s.id} is not in the first view`);
  }
  if (!held && !bad.length) bad.push(`none of the ${plan.regions.length} named regions is in the first view`);
  const n = plan.regions.length;
  return { ok: !bad.length, measure: bad.length ? `${listOf(bad)} (${held} of ${n} named regions are in it)` : `${held} of ${n} named regions are in the first view${later.length ? ` (later screens: ${listOf(later)})` : ''}` };
}

/** The rows of a trace: objects as given, or the text node-run.mjs --trace prints. @param {any} t @returns {any[]} */
function traceRows(t) {
  const rows = Array.isArray(t) ? t : t && Array.isArray(t.rows) ? t.rows : typeof t === 'string' ? t.split('\n').map((line) => {
    const m = /^tick\s+(\d+)\s+(.*)$/.exec(line.trim());
    if (!m) return null;
    /** @type {Record<string, any>} */ const o = { tick: Number(m[1]) };
    for (const kv of m[2].split(/\s+/)) { const j = kv.indexOf('='); if (j > 0) { const v = kv.slice(j + 1); o[kv.slice(0, j)] = v === 'true' ? true : v === 'false' ? false : Number(v); } }
    return o;
  }).filter(Boolean) : [];
  return rows.filter((/** @type {any} */ r) => r && Number.isFinite(r.x));
}

/** walks-through: one direction held, the hero never stops short of the world's end and is never cut by the frame. @param {ReturnType<typeof lookContext>} C @param {LookInput} inp */
function walksCheck(C, inp) {
  const rows = traceRows(inp.trace);
  if (rows.length < 3) return null;
  const T = LOOK_LIMITS, t = inp.trace && !Array.isArray(inp.trace) && typeof inp.trace === 'object' ? inp.trace : {};
  const viewW = (Array.isArray(t.view) ? t.view[0] : 0) || C.W || 0;
  const plan = C.plan, worldW = (Array.isArray(t.world) ? t.world[0] : 0) || (plan && Array.isArray(plan.scene) && Array.isArray(plan.size) && viewW ? (plan.scene[0] * viewW) / plan.size[0] : 0);
  const x0 = rows[0].x, x1 = rows[rows.length - 1].x, far = rows.reduce((a, r) => (Math.abs(r.x - x0) > Math.abs(a - x0) ? r.x : a), x0);
  const dir = t.dir === 1 || t.dir === -1 ? t.dir : far >= x0 ? 1 : -1, wOf = (/** @type {any} */ r) => (Number.isFinite(r.w) ? r.w : Number.isFinite(t.w) ? t.w : NaN);
  const tickOf = (/** @type {number} */ k) => (Number.isFinite(rows[k].tick) ? rows[k].tick : k);
  const atEnd = (/** @type {any} */ r) => worldW > 0 && (dir > 0 ? r.x + (Number.isFinite(wOf(r)) ? wOf(r) : 0) >= worldW - T.end * (viewW || worldW) : r.x <= T.end * (viewW || worldW));
  /** @type {string[]} */ const bad = [];
  // a stop: it stands still for LOOK_LIMITS.stallTicks or more, after it has started and short of the world's end
  let started = false;
  for (let k = 1; k < rows.length; k++) {
    const dt = Math.max(1, tickOf(k) - tickOf(k - 1)), v = Math.abs(rows[k].x - rows[k - 1].x) / dt;
    if (!started) { if (v >= T.stall) started = true; continue; }
    if (v >= T.stall) continue;
    let e = k;
    while (e + 1 < rows.length && Math.abs(rows[e + 1].x - rows[e].x) / Math.max(1, tickOf(e + 1) - tickOf(e)) < T.stall) e++;
    const ticks = tickOf(e) - tickOf(k - 1), moves = e + 1 < rows.length;
    // with no world size, a stop that lasts to the end of the trace may be the world's end: only one it walks on from counts
    if (ticks >= T.stallTicks && !atEnd(rows[k]) && (worldW > 0 || moves)) { bad.push(`it stops at x ${Math.round(rows[k].x)} for ${ticks} ticks with the direction held${worldW > 0 ? ` (the world is ${Math.round(worldW)} px wide)` : ''}`); break; }
    k = e;
  }
  if (!started) bad.push(`it never moves (x ${Math.round(x0)} over ${tickOf(rows.length - 1) - tickOf(0)} ticks)`);
  // cut by the frame: its box on screen leaves the view. With the box's offset from x the cut is exact; without it
  // x may be the box's left edge or its middle, and only what is cut under both is counted
  if (viewW > 0) for (const r of rows) {
    const sx = Number.isFinite(r.sx) ? r.sx : Number.isFinite(r.camX) ? r.x - r.camX : NaN, w = wOf(r);
    if (!Number.isFinite(sx) || !Number.isFinite(w)) continue;
    const out = Number.isFinite(t.off) ? Math.max(0, -(sx + t.off), sx + t.off + w - viewW) : Math.max(0, -sx, sx + w / 2 - viewW);
    if (out >= 1) { bad.push(`the frame cuts it at x ${Math.round(r.x)} (${Math.round(out)} px${Number.isFinite(t.off) ? '' : ' or more'} of its ${Math.round(w)} outside)`); break; }
  }
  return { ok: !bad.length, measure: bad.length ? bad.join('; ') : `it walks x ${Math.round(x0)} to ${Math.round(x1)} with no stop and stays whole in the frame` };
}

/** @type {Record<string, (C: ReturnType<typeof lookContext>, inp: LookInput) => { ok: boolean, measure: string } | null>} */
const LOOK_CHECKS = { 'lone-px': loneCheck, 'plane-shares': planeSharesCheck, 'two-values': twoValuesCheck, headroom: headroomCheck, 'lamp-ramps': lampRampsCheck,
  'own-shadow': ownShadowCheck, 'reads-at-1x': readsCheck, 'opening-view': openingCheck, 'walks-through': walksCheck };

/**
 * The measured items of the look list for one round: a row per item of LOOK (routes.mjs) that is measured, applies to
 * input.kind, is measured here and had its input, passing or failing, in the order of the kind's list. Measured here:
 * lone-px (the frame), plane-shares (the depth view; the frame for the tones of each near shape), two-values (light
 * and depth; the normal view names the cause and finds the play plane's flat area; prelut and albedo read the light
 * where the light view clips), headroom (light and the frame; the albedo adds the px known to be at the clamp; depth,
 * prelut and env for each surface by itself), lamp-ramps (prelut and the frame; albedo, light and env for a glow's
 * rim; lights or the plan's lamps for a pale pool's hue and rings; depth, albedo and normal for a glow cut into rings
 * where nothing is lit), own-shadow (shadow, the frame, a plan with
 * regions), reads-at-1x (the frame, boxes), opening-view (a plan with regions; the entry camera or the plan's start)
 * and walks-through (a trace). The items a recording or the figure rows measure come from there. Never throws: a check that fails on its
 * input gives no row.
 * @param {LookInput} input @returns {LookRow[]}
 */
export function lookChecks(input) {
  /** @type {LookRow[]} */ const rows = [];
  try {
    const inp = input && typeof input === 'object' ? input : {}, kind = kindFor(inp.kind);
    if (!kind) return rows;
    const C = lookContext(inp);
    for (const id of ROUTES[kind].look) {
      const check = LOOK_CHECKS[id];
      if (!check || !LOOK[id] || !LOOK[id].measured) continue;
      /** @type {{ ok: boolean, measure: string } | null} */ let r = null;
      try { r = check(C, inp); } catch { r = null; }
      if (r) rows.push({ id, ok: r.ok, measure: r.measure, text: lookLine(id, r.measure), ref: `ref.mjs ${LOOK[id].ref}` });
    }
  } catch { /* an input no check can read: no rows */ }
  return rows;
}
