// @ts-check
// lib/plan — the road from ANY input to a first render: read a picture (pixel art, a photo, a sketch, a screenshot;
// any size and aspect) into a PLAN, or fill the same plan from a text brief; render the plan's blockout in Node (no
// browser) to look at beside the reference; draw the annotated sheet.
//
// A plan is the JSON that assets/engine/world/blockout.js documents and loads: planes → shapes (shape, form,
// material) → light → motion → regions, in fractions of the scene, so it builds at any frame size.
//
// planFromImage is a FIRST PASS made of guesses a person can read and correct: regions of like colour become shapes,
// their closeness to the haze colour, their inner contrast and their height in the frame order them in depth, their
// edge direction suggests a form, hot blobs become lamps, the lit side of the masses gives the key. It traces nothing:
// every shape is a box, an ellipse or an outline of a few points, and the builder paints it with the primitives.

import { resizeBox, crop, createImage, fillRect, strokeRect, drawLabel, blit, resizeNearest, rgbToOklab, oklabToRgb } from './image.mjs';
import { extractPalette, buildRamps } from './quant.mjs';
import { labPlanes, readRect, REGION } from './region.mjs';
import { blockoutScene, validatePlan, planShapeBox, planTone, planFirstView, PLAN_VERSION } from '../../assets/engine/world/blockout.js';
import { patternMark } from '../../assets/engine/paint/form-material.js';

/** Sizes of the read. side: the shorter side of the analysis picture · minShare: the smallest region kept (share of
 *  the frame) · maxShapes · colours the picture is cut into before regions are grown · glow: how much lighter (L) the
 *  near surround of a hot blob is than the far one for it to be a lamp · lamps: the most lamps kept · points: the
 *  most points of one outline */
export const PLAN_READ = Object.freeze({ side: 128, minShare: 0.004, maxShapes: 28, cut: 12, palette: 20, glow: 0.025, lamps: 6, points: 40 });

/** @typedef {{ width: number, height: number, data: Uint8Array | Uint8ClampedArray }} Img */
const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => (v < lo ? lo : v > hi ? hi : v);
const r3 = (/** @type {number} */ v) => Math.round(v * 1000) / 1000;
const r2 = (/** @type {number} */ v) => Math.round(v * 100) / 100;
const hexOf = (/** @type {number} */ L, /** @type {number} */ a, /** @type {number} */ b) => { const c = oklabToRgb(L, a, b); return (c[0] << 16) | (c[1] << 8) | c[2]; };
const labOf = (/** @type {number} */ hex) => rgbToOklab((hex >> 16) & 255, (hex >> 8) & 255, hex & 255);

/** A frame of the picture's aspect with a shorter side of 360 (even numbers). @param {Img} img @returns {[number, number]} */
export function sizeFor(img) {
  const a = img.width / img.height, even = (/** @type {number} */ v) => Math.max(16, Math.round(v / 2) * 2);
  return a >= 1 ? [even(360 * a), 360] : [360, even(360 / a)];
}

/** Centre crop to an aspect. @param {Img} img @param {number} aspect w / h */
function cropAspect(img, aspect) {
  const a = img.width / img.height;
  if (Math.abs(a - aspect) < 0.01) return img;
  if (a > aspect) { const w = Math.round(img.height * aspect); return crop(/** @type {any} */ (img), (img.width - w) >> 1, 0, w, img.height); }
  const h = Math.round(img.width / aspect);
  return crop(/** @type {any} */ (img), 0, (img.height - h) >> 1, img.width, h);
}

/** Ramer–Douglas–Peucker on an open run of points. @param {number[][]} pts @param {number} eps @returns {number[][]} */
function simplify(pts, eps) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = /** @type {number[]} */ (stack.pop());
    const ax = pts[a][0], ay = pts[a][1], dx = pts[b][0] - ax, dy = pts[b][1] - ay, len = Math.hypot(dx, dy) || 1;
    let far = -1, fd = eps;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / len; if (d > fd) { fd = d; far = i; } }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/**
 * Cut a picture into regions of like colour: a few colours (k-means in Oklab on a blurred copy), a majority filter,
 * connected regions, and every region under `minShare` of the frame merged into the neighbour it touches most.
 * @param {ReturnType<typeof labPlanes>} P @param {Img} A @param {{ cut?: number, minShare?: number, maxShapes?: number, seed?: number }} [o]
 * @returns {{ id: Int32Array, regions: { px: number[], area: number }[] }}
 */
export function segment(P, A, o = {}) {
  const { w: W, h: H } = P, N = W * H, K = o.cut ?? PLAN_READ.cut;
  // blurred copy (3x3)
  const B = createImage(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const xx = x + u, yy = y + v; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const i = (yy * W + xx) * 4; r += A.data[i]; g += A.data[i + 1]; b += A.data[i + 2]; n++; }
    const j = (y * W + x) * 4; B.data[j] = r / n; B.data[j + 1] = g / n; B.data[j + 2] = b / n; B.data[j + 3] = 255;
  }
  const pal = extractPalette(B, K, { seed: o.seed ?? 1 }), PB = labPlanes(B);
  let lab = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    let best = 0, bd = Infinity;
    for (let k = 0; k < pal.length; k++) { const c = pal[k].oklab, d = (PB.L[i] - c[0]) ** 2 + (PB.a[i] - c[1]) ** 2 + (PB.b[i] - c[2]) ** 2; if (d < bd) { bd = d; best = k; } }
    lab[i] = best;
  }
  const cnt = new Uint16Array(pal.length);
  for (let pass = 0; pass < 2; pass++) {
    const out = new Uint8Array(N);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      cnt.fill(0);
      for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const xx = x + u, yy = y + v; if (xx >= 0 && yy >= 0 && xx < W && yy < H) cnt[lab[yy * W + xx]]++; }
      let best = lab[y * W + x];
      for (let k = 0; k < cnt.length; k++) if (cnt[k] > cnt[best]) best = k;
      out[y * W + x] = best;
    }
    lab = out;
  }
  const id = new Int32Array(N).fill(-1);
  /** @type {{ px: number[], area: number }[]} */ const regs = [];
  const stack = new Int32Array(N);
  for (let s = 0; s < N; s++) {
    if (id[s] >= 0) continue;
    const r = regs.length, px = [];
    let top = 0; stack[top++] = s; id[s] = r;
    while (top) {
      const i = stack[--top], x = i % W, y = (i / W) | 0;
      px.push(i);
      if (x > 0 && id[i - 1] < 0 && lab[i - 1] === lab[s]) { id[i - 1] = r; stack[top++] = i - 1; }
      if (x < W - 1 && id[i + 1] < 0 && lab[i + 1] === lab[s]) { id[i + 1] = r; stack[top++] = i + 1; }
      if (y > 0 && id[i - W] < 0 && lab[i - W] === lab[s]) { id[i - W] = r; stack[top++] = i - W; }
      if (y < H - 1 && id[i + W] < 0 && lab[i + W] === lab[s]) { id[i + W] = r; stack[top++] = i + W; }
    }
    regs.push({ px, area: px.length });
  }
  // merge the small into the neighbour they touch most, smallest first
  const minA = Math.max(9, N * (o.minShare ?? PLAN_READ.minShare)), maxN = o.maxShapes ?? PLAN_READ.maxShapes;
  const mergeInto = (/** @type {number} */ r) => {
    /** @type {Map<number, number>} */ const touch = new Map();
    for (const i of regs[r].px) {
      const x = i % W, y = (i / W) | 0;
      if (x > 0 && id[i - 1] !== r) touch.set(id[i - 1], (touch.get(id[i - 1]) || 0) + 1);
      if (x < W - 1 && id[i + 1] !== r) touch.set(id[i + 1], (touch.get(id[i + 1]) || 0) + 1);
      if (y > 0 && id[i - W] !== r) touch.set(id[i - W], (touch.get(id[i - W]) || 0) + 1);
      if (y < H - 1 && id[i + W] !== r) touch.set(id[i + W], (touch.get(id[i + W]) || 0) + 1);
    }
    let to = -1, n = 0;
    for (const [k, c] of touch) if (c > n) { n = c; to = k; }
    if (to < 0) return;
    for (const i of regs[r].px) id[i] = to;
    regs[to].px = regs[to].px.concat(regs[r].px); regs[to].area += regs[r].area;
    regs[r].px = []; regs[r].area = 0;
  };
  for (;;) {
    const live = regs.map((r, i) => ({ i, a: r.area })).filter((r) => r.a > 0).sort((p, q) => p.a - q.a);
    if (live.length <= 1) break;
    if (live[0].a >= minA && live.length <= maxN) break;
    mergeInto(live[0].i);
    if (regs[live[0].i].area > 0) break;                       // nothing to merge into
  }
  // compact
  const map = new Int32Array(regs.length).fill(-1), out = [];
  for (let r = 0; r < regs.length; r++) if (regs[r].area > 0) { map[r] = out.length; out.push(regs[r]); }
  for (let i = 0; i < N; i++) id[i] = map[id[i]];
  return { id, regions: out };
}

/**
 * The outer boundary of one region, traced along the px edges with the region on the right (clockwise on screen), as
 * the corners where it turns: an exact outline, concavities and all (a 4-connected region gives one closed loop).
 * @param {Int32Array} id region index per px @param {number} r the region @param {number} W @param {number} H @param {number} start index of its first px in scan order
 * @returns {number[][]} corner points [x, y] in px (px corners, so 0 … W and 0 … H)
 */
export function traceOutline(id, r, W, H, start) {
  const inR = (/** @type {number} */ x, /** @type {number} */ y) => x >= 0 && y >= 0 && x < W && y < H && id[y * W + x] === r;
  const sx = start % W, sy = (start / W) | 0, DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  /** @type {number[][]} */ const pts = [];
  let cx = sx, cy = sy, d = 0;
  for (let guard = 0; guard < 4 * (W + 1) * (H + 1); guard++) {
    // the two px ahead of this corner: on the right of the heading (the region's side) and on the left
    const rx = d === 0 || d === 3 ? cx : cx - 1, ry = d === 0 || d === 1 ? cy : cy - 1;
    const lx = d === 0 || d === 1 ? cx : cx - 1, ly = d === 1 || d === 2 ? cy : cy - 1;
    const nd = !inR(rx, ry) ? (d + 1) % 4 : inR(lx, ly) ? (d + 3) % 4 : d;
    if (nd !== d || !pts.length) pts.push([cx, cy]);
    d = nd;
    cx += DX[d]; cy += DY[d];
    if (cx === sx && cy === sy && d === 0) break;
    if (cx === sx && cy === sy && pts.length > 2) { const f = pts[0]; if (f[0] === sx && f[1] === sy) break; }
  }
  return pts;
}

/**
 * A closed outline reduced to few points: Ramer–Douglas–Peucker on its two halves (cut at its first point and the
 * point farthest from it), the tolerance doubled until at most `max` points are left. Concavities deeper than the
 * tolerance stay.
 * @param {number[][]} pts a closed loop @param {number} eps px @param {number} [max] @returns {number[][]}
 */
export function simplifyLoop(pts, eps, max = 40) {
  if (pts.length <= 4) return pts.slice();
  let far = 0, fd = -1;
  for (let i = 1; i < pts.length; i++) { const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2; if (d > fd) { fd = d; far = i; } }
  const a = pts.slice(0, far + 1), b = [...pts.slice(far), pts[0]];
  for (let e = eps; ; e *= 1.6) {
    const out = [...simplify(a, e).slice(0, -1), ...simplify(b, e).slice(0, -1)];
    if (out.length <= max || e > eps * 40) return out;
  }
}

/**
 * A mirror line: the picture on one side of it reads as the other side turned over. Read from the gradient ACROSS the
 * line, with every row's (or column's) own mean taken out: what is mirrored has that gradient with the sign turned,
 * while an upright post that crosses a level line, a tone that fades toward the line from both sides, and a thing that
 * simply continues have none of it. The reflecting side is the one with less contrast (a reflection is dimmer than
 * what it shows); two sides of equal contrast are a symmetric subject, not a mirror, so an upright line needs a
 * clearly dimmer side.
 * @param {{ w: number, h: number, L: Float32Array }} P @param {'x' | 'y'} axis 'y': a level line at y · 'x': an upright line at x
 * @returns {{ axis: 'x' | 'y', line: number, depth: number, c: number, side: 1 | -1 } | null} line, depth in px of P; side: +1 = the
 *   reflection lies below / right of the line, −1 = above / left
 */
export function findMirror(P, axis) {
  const { w: W, h: H, L } = P, along = axis === 'y' ? W : H, across = axis === 'y' ? H : W;
  // the gradient ACROSS the line of a lightly blurred copy (a line that falls between two px of a reduced picture must
  // not hide the match), as G[c * along + a], with each line's own mean taken out
  const B = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const k = (dx ? 1 : 2) * (dy ? 1 : 2); v += k * L[yy * W + xx]; n += k; }
    B[y * W + x] = v / n;
  }
  const at = axis === 'y' ? (/** @type {number} */ a, /** @type {number} */ c) => B[c * W + a] : (/** @type {number} */ a, /** @type {number} */ c) => B[a * W + c];
  const G = new Float32Array(across * along), E = new Float64Array(across);
  for (let c = 1; c < across - 1; c++) {
    let m = 0;
    for (let a = 0; a < along; a++) { const g = at(a, c + 1) - at(a, c - 1); G[c * along + a] = g; m += g; }
    m /= along;
    let e = 0;
    for (let a = 0; a < along; a++) { const g = (G[c * along + a] -= m); e += g * g; }
    E[c] = e;
  }
  const minD = Math.max(5, Math.round(across * MIRROR.minDepth)), maxD = Math.round(across * MIRROR.maxDepth), need = axis === 'y' ? MIRROR.corr : MIRROR.corrUpright;
  /** @type {{ axis: 'x' | 'y', line: number, depth: number, c: number, side: 1 | -1 } | null} */ let best = null;
  let bestScore = 0;
  // two parities: the line between two px rows (row line − 1 − d ↔ line + d) and through a px row (line − 1 − d ↔ line + 1 + d)
  for (let par = 0; par < 2; par++) for (let line = Math.round(across * 0.15); line <= Math.round(across * 0.9); line++) {
    const D = Math.min(across - line - 2 - par, line - 2, maxD);
    if (D < minD) continue;
    let sab = 0, saa = 0, sbb = 0, hab = 0, haa = 0, hbb = 0;
    for (let d = 0; d < D; d++) {
      const ca = line - 1 - d, cb = line + par + d, oa = ca * along, ob = cb * along;
      // turned over, the gradient across changes sign
      let t = 0;
      for (let a = 0; a < along; a++) t -= G[oa + a] * G[ob + a];
      sab += t; saa += E[ca]; sbb += E[cb];
      if (d >= D >> 1) { hab += t; haa += E[ca]; hbb += E[cb]; }                  // the half of the band away from the line
    }
    const n = D * along;
    if (saa / n < MIRROR.energy || sbb / n < MIRROR.energy) continue;
    const c = sab / Math.sqrt(saa * sbb), ratio = Math.min(saa, sbb) / Math.max(saa, sbb);
    if (c < need || (axis === 'x' && ratio > MIRROR.dimmer)) continue;
    // one thing that is symmetric in itself (a post, an opening, a round body) matches only next to its own axis: a
    // mirror matches in the far half of the band as well, and that half holds things too
    const cFar = haa > 0 && hbb > 0 ? hab / Math.sqrt(haa * hbb) : 0;
    if (cFar < MIRROR.far || haa < saa * MIRROR.farShare || hbb < sbb * MIRROR.farShare) continue;
    const score = c * Math.sqrt(D / across);
    if (score > bestScore) { bestScore = score; best = { axis, line: line + (par ? 0.5 : 0), depth: D, c: +c.toFixed(3), side: sbb <= saa ? 1 : -1 }; }
  }
  // a level mirror reflects downward (a floor, a liquid): the dimmer side must be the lower one
  if (best && axis === 'y' && best.side < 0) return null;
  return best;
}
/** Limits of findMirror. corr: the turned-gradient correlation a level mirror needs, corrUpright: an upright one (a
 *  subject that is merely symmetric scores too, so it needs more) · minDepth, maxDepth: the band read on each side,
 *  as shares of the picture across the line · energy: the least gradient variance on each side · dimmer: an upright
 *  line's weaker side has at most this share of the stronger side's contrast · far, farShare: the half of the band
 *  away from the line must match too (far) and hold this share of the band's contrast (a thing that is symmetric in
 *  itself matches only next to its own axis). */
export const MIRROR = Object.freeze({ corr: 0.5, corrUpright: 0.6, minDepth: 0.08, maxDepth: 0.3, energy: 2e-6, dimmer: 0.6, far: 0.4, farShare: 0.12 });

/**
 * Read a picture into a plan.
 * @param {Img} img
 * @param {{ size?: [number, number], planes?: number, seed?: number, maxShapes?: number, name?: string }} [o]
 *   size: the frame to plan for (default: the picture's aspect, shorter side 360; a picture of another aspect is
 *   centre-cropped to it) · planes: planes behind the play plane (default 3)
 * @returns {any} a Plan (assets/engine/world/blockout.js)
 */
export function planFromImage(img, o = {}) {
  const size = o.size ?? sizeFor(img), seed = o.seed ?? 1;
  const A0 = cropAspect(img, size[0] / size[1]), s0 = Math.min(A0.width, A0.height);
  const A = s0 > PLAN_READ.side ? resizeBox(/** @type {any} */ (A0), Math.max(8, Math.round((A0.width * PLAN_READ.side) / s0)), Math.max(8, Math.round((A0.height * PLAN_READ.side) / s0))) : A0;
  const P = labPlanes(A), W = P.w, H = P.h, N = W * H, side = Math.min(W, H), unit = side / REGION.side;
  /** @type {string[]} */ const notes = [];
  const { id, regions } = segment(P, A, { seed, maxShapes: o.maxShapes });

  // ---- per-region features
  const sortedL = Float32Array.from(P.L).sort(), pL = (/** @type {number} */ q) => sortedL[Math.min(N - 1, Math.floor(q * N))];
  const medL = pL(0.5), p10 = pL(0.1);
  const R = regions.map((rg, r) => {
    let x0 = W, y0 = H, x1 = 0, y1 = 0, sL = 0, sa = 0, sb = 0, sx = 0, sy = 0, lx = 0, ly = 0, edge = 0;
    for (const i of rg.px) {
      const x = i % W, y = (i / W) | 0, l = P.L[i];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      sL += l; sa += P.a[i]; sb += P.b[i]; sx += x; sy += y; lx += l * x; ly += l * y;
      if (x === 0) edge |= 1; if (x === W - 1) edge |= 2; if (y === 0) edge |= 4; if (y === H - 1) edge |= 8;
    }
    const n = rg.area, bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    const read = readRect(P, x0, y0, bw, bh, (i) => id[i] === r, unit);
    let first = rg.px[0]; for (const i of rg.px) if (i < first) first = i;
    return { r, px: rg.px, area: n, x0, y0, x1, y1, bw, bh, L: sL / n, a: sa / n, b: sb / n, cx: sx / n, cy: sy / n, lit: [(lx / sL - sx / n) / bw, (ly / sL - sy / n) / bh], edge, read, first,
      plane: '', role: 'mass', sky: false, voidLike: false, hot: 0, depth: 0, id: '', host: -1 };
  });

  // ---- hot blobs: far brighter than their surround
  const I = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += P.L[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row; } }
  const boxMean = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ rad) => {
    const xa = Math.max(0, x - rad), ya = Math.max(0, y - rad), xb = Math.min(W, x + rad + 1), yb = Math.min(H, y + rad + 1);
    return (I[yb * (W + 1) + xb] - I[ya * (W + 1) + xb] - I[yb * (W + 1) + xa] + I[ya * (W + 1) + xa]) / ((xb - xa) * (yb - ya));
  };
  const hotAt = Math.max(pL(0.975), 0.7), wide = Math.max(4, Math.round(side / 9)), hot = new Uint8Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (P.L[i] >= hotAt && P.L[i] - boxMean(x, y, wide) >= 0.2 && boxMean(x, y, wide * 2) <= 0.5) { hot[i] = 1; R[id[i]].hot++; } }
  /** @type {{ x: number, y: number, n: number, L: number, a: number, b: number, peak: number }[]} */ const blobs = [];
  {
    const seen = new Uint8Array(N), st = new Int32Array(N);
    for (let s = 0; s < N; s++) {
      if (!hot[s] || seen[s]) continue;
      let top = 0, n = 0, sx = 0, sy = 0, sl = 0, sa = 0, sb = 0, peak = 0; st[top++] = s; seen[s] = 1;
      while (top) {
        const i = st[--top], x = i % W, y = (i / W) | 0;
        n++; sx += x; sy += y; sl += P.L[i]; sa += P.a[i]; sb += P.b[i]; if (P.L[i] > peak) peak = P.L[i];
        for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const xx = x + u, yy = y + v, j = yy * W + xx; if (xx >= 0 && yy >= 0 && xx < W && yy < H && hot[j] && !seen[j]) { seen[j] = 1; st[top++] = j; } }
      }
      if (n >= 2 && n <= N * 0.03) blobs.push({ x: sx / n, y: sy / n, n, L: sl / n, a: sa / n, b: sb / n, peak });
    }
    // a LAMP lights what is round it: the ring near the blob is lighter than the ring farther out. A hot px with no
    // falloff round it is a highlight, a glint or a pale mark, not a light source
    // (the hot px themselves left out of both rings: integral images of the px that are not hot)
    const IC = new Float64Array((W + 1) * (H + 1)), IL = new Float64Array((W + 1) * (H + 1));
    for (let y = 0; y < H; y++) { let rc = 0, rl = 0; for (let x = 0; x < W; x++) { const i = y * W + x; if (!hot[i]) { rc++; rl += P.L[i]; } IC[(y + 1) * (W + 1) + x + 1] = IC[y * (W + 1) + x + 1] + rc; IL[(y + 1) * (W + 1) + x + 1] = IL[y * (W + 1) + x + 1] + rl; } }
    const coolMean = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ rad) => {
      const xa = Math.max(0, x - rad), ya = Math.max(0, y - rad), xb = Math.min(W, x + rad + 1), yb = Math.min(H, y + rad + 1), q = (/** @type {Float64Array} */ A) => A[yb * (W + 1) + xb] - A[ya * (W + 1) + xb] - A[yb * (W + 1) + xa] + A[ya * (W + 1) + xa];
      const c = q(IC); return c > 0 ? q(IL) / c : NaN;
    };
    const glowOf = (/** @type {typeof blobs[number]} */ bl) => { const r0 = Math.max(1, Math.sqrt(bl.n / Math.PI)), x = Math.round(bl.x), y = Math.round(bl.y), g = coolMean(x, y, Math.round(r0 * 2.5 + 1)) - coolMean(x, y, Math.round(r0 * 8 + 2)); return Number.isFinite(g) ? g : 0; };
    const lit = blobs.map((bl) => ({ ...bl, glow: glowOf(bl) })).filter((bl) => bl.glow >= PLAN_READ.glow).sort((p, q) => q.glow * Math.sqrt(q.n) - p.glow * Math.sqrt(p.n));
    // blobs nearer than the reach of the stronger one are one source (a flame and its sparks, a row of panes of one window)
    /** @type {typeof blobs} */ const merged = [];
    for (const bl of lit) {
      const reach = (/** @type {typeof bl} */ q) => Math.max(3, Math.sqrt(q.n / Math.PI) * 4);
      const host = merged.find((q) => Math.hypot(q.x - bl.x, q.y - bl.y) <= Math.max(reach(/** @type {any} */ (q)), reach(bl)));
      if (host) { const t = host.n + bl.n; host.x = (host.x * host.n + bl.x * bl.n) / t; host.y = (host.y * host.n + bl.y * bl.n) / t; host.n = t; host.peak = Math.max(host.peak, bl.peak); } else merged.push({ ...bl });
    }
    blobs.length = 0;
    for (const bl of merged.slice(0, PLAN_READ.lamps)) blobs.push(bl);
  }
  for (const g of R) if (g.hot >= g.area * 0.5 && g.area <= N * 0.03) g.role = 'light';

  // ---- the open backdrop (plane 'sky'): calm regions joined to the top edge
  const calm = (/** @type {typeof R[number]} */ g) => g.read.contrast <= 6.5 && g.role !== 'light';   // value spread, not edge count: a dithered gradient is calm
  /** @type {Map<number, Set<number>>} */ const adj = new Map();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, a = id[i];
    for (const j of [x < W - 1 ? i + 1 : -1, y < H - 1 ? i + W : -1]) { if (j < 0) continue; const b = id[j]; if (a === b) continue; if (!adj.has(a)) adj.set(a, new Set()); if (!adj.has(b)) adj.set(b, new Set()); /** @type {any} */ (adj.get(a)).add(b); /** @type {any} */ (adj.get(b)).add(a); }
  }
  {
    const q = R.filter((g) => (g.edge & 4) && calm(g) && g.area >= N * 0.02);
    for (const g of q) g.sky = true;
    while (q.length) {
      const g = /** @type {typeof R[number]} */ (q.pop());
      for (const nb of adj.get(g.r) || []) {
        const h = R[nb];
        if (h.sky || !calm(h) || h.cy > H * 0.6 || Math.hypot(h.L - g.L, h.a - g.a, h.b - g.b) > 0.12) continue;
        h.sky = true; q.push(h);
      }
    }
    // an OPEN backdrop is not the darkest thing in the picture: a calm mass at the top edge that is as dark as the
    // picture's darkest tenth is a void (a ceiling, unlit depth), which is the farthest mass, not a sky
    for (const g of R) if (g.sky && g.L <= Math.max(0.12, p10 + 0.02) && g.L <= medL - 0.03) { g.sky = false; g.voidLike = true; }
    const area = R.reduce((s, g) => s + (g.sky ? g.area : 0), 0);
    if (area < N * 0.06) for (const g of R) g.sky = false;
  }
  // what each region borders, and how much: the host of a region is the larger one that the largest part of its boundary (45 % or more) lies against
  {
    /** @type {Map<number, Map<number, number>>} */ const share = new Map();
    const per = new Float64Array(R.length);
    const add = (/** @type {number} */ a, /** @type {number} */ b) => { per[a]++; if (b < 0) return; let m = share.get(a); if (!m) { m = new Map(); share.set(a, m); } m.set(b, (m.get(b) || 0) + 1); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, a = id[i];
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) { if (j < 0) add(a, -1); else if (id[j] !== a) add(a, id[j]); }
    }
    for (const g of R) {
      let to = -1, n = 0;
      for (const [k, c] of share.get(g.r) || []) if (c > n) { n = c; to = k; }
      if (to >= 0 && n >= per[g.r] * 0.45 && R[to].area > g.area * 1.5) g.host = to;
    }
  }
  const hasSky = R.some((g) => g.sky);
  if (hasSky) {
    const sa = R.filter((g) => g.sky), sl = sa.reduce((t, g) => t + g.L * g.area, 0) / sa.reduce((t, g) => t + g.area, 0);
    if (sl < medL - 0.02) notes.push('the backdrop is darker than what stands in front of it: a night sky, or the unlit depth of an interior (then it is the farthest wall, not a sky: set light.haze by eye and check which plane it belongs to)');
  }
  // the haze colour: the backdrop near its lower edge, else the calmest third of the picture
  let hz = [0, 0, 0], horizon = -1;
  {
    let n = 0;
    if (hasSky) {
      let yMax = 0; for (const g of R) if (g.sky && g.y1 > yMax) yMax = g.y1;
      let yMin = H; for (const g of R) if (g.sky && g.y0 < yMin) yMin = g.y0;
      const from = yMax - (yMax - yMin) * 0.25;
      for (const g of R) if (g.sky) for (const i of g.px) if (((i / W) | 0) >= from) { hz[0] += P.L[i]; hz[1] += P.a[i]; hz[2] += P.b[i]; n++; }
      // horizon: the median lowest backdrop px of the columns it reaches
      const low = []; for (let x = 0; x < W; x++) { let yy = -1; for (let y = H - 1; y >= 0; y--) if (R[id[y * W + x]].sky) { yy = y; break; } if (yy >= 0) low.push(yy); }
      low.sort((p, q) => p - q); horizon = low.length ? low[low.length >> 1] + 1 : -1;
    } else {
      const byCalm = R.filter((g) => g.role !== 'light').sort((p, q) => p.read.contrast - q.read.contrast);
      let acc = 0; for (const g of byCalm) { hz[0] += g.L * g.area; hz[1] += g.a * g.area; hz[2] += g.b * g.area; n += g.area; acc += g.area; if (acc > N * 0.3) break; }
      notes.push('no open backdrop was found (an interior, or a frame filled edge to edge): the haze colour is the mean of the calmest regions and depth is read from size, calm and what encloses what; set light.haze and check the planes by eye');
    }
    hz = hz.map((v) => v / Math.max(1, n));
  }

  // ---- mirror lines: a level one (a floor, a liquid) and an upright one (a pane, a polished wall)
  const mirY = findMirror(P, 'y'), mirX = findMirror(P, 'x');
  /** the px box of the reflecting side of a mirror @param {NonNullable<ReturnType<typeof findMirror>>} m */
  const mirrorBox = (m) => (m.axis === 'y' ? [0, m.line, W, m.line + m.depth * 1.25] : m.side > 0 ? [m.line, 0, m.line + m.depth * 1.25, H] : [m.line - m.depth * 1.25, 0, m.line, H]);
  const found = [mirY, mirX].filter((m) => !!m).map((m) => ({ m: /** @type {NonNullable<typeof mirY>} */ (m), box: mirrorBox(/** @type {any} */ (m)) }));
  /** the mirror a region reflects in, or null: its centre lies on the reflecting side, within the band that was read */
  const mirrorOf = (/** @type {typeof R[number]} */ g) => found.find(({ box }) => g.cx >= box[0] && g.cx <= box[2] && g.cy >= box[1] && g.cy <= box[3]) || null;
  // what lies on the reflecting side of a mirror line is the IMAGE of other things, not things: those regions become
  // ONE reflecting surface per mirror (with the shapes, below) and take no part in ordering the planes
  for (const g of R) { const mr = !g.sky && !g.voidLike && g.role !== 'light' ? mirrorOf(g) : null; if (mr) /** @type {any} */ (g).mirror = mr.m; }

  // ---- depth: near the haze colour, calm inside, high in the frame = far
  const body = R.filter((g) => !g.sky && !(/** @type {any} */ (g).mirror));
  for (const g of body) {
    const a = 1 - clamp(Math.hypot(g.L - hz[0], g.a - hz[1], g.b - hz[2]) / 0.3, 0, 1), e = 1 - clamp(g.read.contrast / 14, 0, 1), y = 1 - (g.y1 + 1) / H;
    // with an open backdrop, air says how far a mass is. Without one (an interior) the haze colour is a guess: the
    // large calm masses are the walls behind, and what stands on the frame's lower edge is near
    const big = clamp(g.area / (N * 0.25), 0, 1);
    g.depth = hasSky ? 0.5 * a + 0.2 * e + 0.3 * y : 0.45 * big * e + 0.2 * e + 0.35 * y;
    if (g.voidLike) g.depth = 1;
  }
  // what a larger mass encloses stands in FRONT of it (a thing against a wall), unless it is a darker calm hole in it
  for (const g of body.slice().sort((p, q) => q.area - p.area)) {
    if (g.host < 0 || R[g.host].sky) continue;
    const h = R[g.host], hole = g.L < h.L - 0.08 && g.read.contrast <= 6;
    if (hole) g.depth = h.depth; else if (g.depth > h.depth - 0.2) g.depth = Math.max(0, h.depth - 0.2);
  }
  // a dark, calm mass on the frame's edge is in FRONT of the play plane
  for (const g of body) if (!g.voidLike && g.role !== 'light' && g.edge && g.area <= N * 0.3 && g.L <= p10 + 0.04 && g.L <= medL - 0.15 && g.read.contrast <= 8) g.plane = 'fore';
  const mid = body.filter((g) => !g.plane && g.role !== 'light');
  const nb = clamp(o.planes ?? 3, 1, 6), k = Math.min(nb + 1, Math.max(1, mid.length));
  const cen = Array.from({ length: k }, (_, i) => { const s = mid.slice().sort((p, q) => p.depth - q.depth); return s.length ? s[Math.min(s.length - 1, Math.floor(((i + 0.5) / k) * s.length))].depth : 0; });
  const own = new Int32Array(R.length);
  for (let it = 0; it < 12; it++) {
    const sum = new Float64Array(k), wt = new Float64Array(k);
    for (const g of mid) { let b = 0; for (let c = 1; c < k; c++) if (Math.abs(g.depth - cen[c]) < Math.abs(g.depth - cen[b])) b = c; own[g.r] = b; sum[b] += g.depth * g.area; wt[b] += g.area; }
    for (let c = 0; c < k; c++) if (wt[c]) cen[c] = sum[c] / wt[c];
  }
  const rank = cen.map((c, i) => ({ c, i })).sort((p, q) => p.c - q.c).map((x) => x.i), used = rank.filter((c) => mid.some((g) => own[g.r] === c));
  const nameOf = (/** @type {number} */ c) => { const j = used.indexOf(c); return j <= 0 ? 'play' : `bg${j}`; };
  for (const g of mid) g.plane = nameOf(own[g.r]);
  for (const g of R) if (g.sky) g.plane = 'sky';
  // a reflecting surface: a level one lies on the play plane (a floor, a liquid); an upright one on the plane of the
  // largest mass it touches (the wall it is set in)
  for (const { m } of found) {
    const mine = R.filter((g) => /** @type {any} */ (g).mirror === m);
    let host = null;
    if (m.axis === 'x') for (const g of mine) for (const nbr of adj.get(g.r) || []) { const h = R[nbr]; if (!h.sky && !(/** @type {any} */ (h).mirror) && h.plane && h.plane !== 'fore' && (!host || h.area > host.area)) host = h; }
    for (const g of mine) g.plane = host ? host.plane : 'play';
  }
  // a light takes the plane of the region around it
  for (const g of R) if (g.role === 'light') { let best = null; for (const nbr of adj.get(g.r) || []) { const h = R[nbr]; if (h.role !== 'light' && (!best || h.area > best.area)) best = h; } g.plane = best ? (best.plane === 'sky' ? (used.length > 1 ? `bg${used.length - 1}` : 'play') : best.plane) : 'play'; }
  const nBg = Math.max(0, used.length - 1);
  /** @type {any[]} */ const planes = [];
  const valueOf = (/** @type {string} */ name) => { const v = []; for (const g of R) if (g.plane === name) for (const i of g.px) v.push(P.L[i]); v.sort((p, q) => p - q); return v.length ? [Math.round(v[Math.floor(v.length * 0.1)] * 100), Math.round(v[Math.floor(v.length * 0.9)] * 100)] : [0, 0]; };
  if (R.some((g) => g.plane === 'fore')) planes.push({ name: 'fore', depth: -1, value: valueOf('fore') });
  planes.push({ name: 'play', depth: 0, value: valueOf('play') });
  for (let j = 1; j <= nBg; j++) planes.push({ name: `bg${j}`, depth: r2(j / nBg), value: valueOf(`bg${j}`) });
  if (hasSky) planes.push({ name: 'sky', depth: 1, value: valueOf('sky') });

  // ---- palette as ramps
  const pal = extractPalette(/** @type {any} */ (A), PLAN_READ.palette, { seed, accents: 3 }), rampList = buildRamps(pal);
  /** @type {Record<string, number[]>} */ const ramps = {};
  for (const rp of rampList) ramps[rp.name] = rp.colors.map((/** @type {any} */ c) => parseInt(c.hex.replace('#', ''), 16));
  const rampAt = /** @type {Record<string, number>} */ ({});
  for (const k of Object.keys(ramps)) if (ramps[k].length < 2) { const c = ramps[k][0], three = rampAround(c, 3); ramps[k] = three; rampAt[k] = Math.max(0, three.indexOf(c)); }
  const rampOf = (/** @type {number} */ L, /** @type {number} */ a, /** @type {number} */ b) => {
    let name = rampList[0].name, body = 0, bd = Infinity;
    for (const rp of rampList) for (let j = 0; j < rp.colors.length; j++) { const c = rp.colors[j].oklab, d = (L - c[0]) ** 2 + 4 * ((a - c[1]) ** 2 + (b - c[2]) ** 2); if (d < bd) { bd = d; name = rp.name; body = j; } }
    return { ramp: name, body: rampAt[name] != null ? rampAt[name] : body };
  };

  // ---- shapes
  const order = ['sky', ...Array.from({ length: nBg }, (_, j) => `bg${nBg - j}`), 'play', 'fore'];
  /** @type {any[]} */ const shapes = [], motion = [];
  const counter = /** @type {Record<string, number>} */ ({});
  const fx = (/** @type {number} */ x) => r3(x / W), fy = (/** @type {number} */ y) => r3(y / H);
  for (const pn of order) for (const g of R.filter((q) => q.plane === pn && !(/** @type {any} */ (q).mirror)).sort((p, q) => q.area - p.area)) {
    counter[pn] = (counter[pn] || 0) + 1;
    g.id = `${pn}-${counter[pn]}`;
    const { x0, y0, bw, bh } = g, top = new Int32Array(bw).fill(-1), bot = new Int32Array(bw).fill(-1), lf = new Int32Array(bh).fill(-1), rt = new Int32Array(bh).fill(-1);
    for (const i of g.px) { const x = (i % W) - x0, y = ((i / W) | 0) - y0; if (top[x] < 0 || y < top[x]) top[x] = y; if (y > bot[x]) bot[x] = y; if (lf[y] < 0 || x < lf[y]) lf[y] = x; if (x > rt[y]) rt[y] = x; }
    const fill = g.area / (bw * bh);
    let inEl = 0, elA = 0;
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const u = (x + 0.5) / bw * 2 - 1, v = (y + 0.5) / bh * 2 - 1; if (u * u + v * v <= 1) { elA++; if (id[(y0 + y) * W + x0 + x] === g.r) inEl++; } }
    const elIoU = inEl / (elA + g.area - inEl);
    /** @type {any} */ let shape;
    let rough = 0;
    if (fill >= 0.88) shape = { box: [fx(x0), fy(y0), fx(bw), fy(bh)], kind: 'rect' };
    else if (elIoU >= 0.8 && bw >= 4 && bh >= 4) shape = { box: [fx(x0), fy(y0), fx(bw), fy(bh)], kind: 'ellipse' };
    else {
      // the region's own boundary, traced and reduced to a few points: concavities stay, and it does not reach over
      // its neighbours the way a hull of its column tops and bottoms would
      const loop = simplifyLoop(traceOutline(id, g.r, W, H, g.first), Math.max(1, side / 90), PLAN_READ.points);
      shape = loop.length >= 3 ? { outline: loop.map((p) => [fx(p[0]), fy(p[1])]) } : { box: [fx(x0), fy(y0), fx(bw), fy(bh)], kind: 'rect' };
    }
    // how ruled its upper edge is
    {
      let n = 0, turns = 0, prev = 0;
      for (let x = 1; x < bw; x++) { if (top[x] < 0 || top[x - 1] < 0) continue; const d = top[x] - top[x - 1]; rough += Math.abs(d); n++; if (d && prev && Math.sign(d) !== Math.sign(prev)) turns++; if (d) prev = d; }
      rough = n ? rough / n : 0;
      if (shape.outline && rough >= 0.3 && turns >= 3 && bw >= side * 0.1) shape.edge = { kind: 'wobble', amp: r3(clamp(rough * 1.5, 1, side * 0.04) / side), cell: r3(clamp(bw / (turns + 1), 2, side * 0.25) / side), sides: 'top' };
    }
    // role
    if (g.role !== 'light') {
      const nbrs = [...(adj.get(g.r) || [])].map((q) => R[q]), host = nbrs.sort((p, q) => q.area - p.area)[0];
      const enclosed = !g.edge && nbrs.length <= 2 && host && host.area > g.area * 2;
      const dHost = host ? Math.hypot(g.L - host.L, g.a - host.a, g.b - host.b) : 0;
      if (enclosed && fill >= 0.75 && g.area <= N * 0.05 && host && g.L < host.L - 0.08) g.role = 'opening';
      else if (g.area <= N * 0.015 && dHost >= 0.18 && Math.hypot(g.a, g.b) >= Math.hypot(host ? host.a : 0, host ? host.b : 0) + 0.04) g.role = 'accent';
    }
    // form
    /** @type {any} */ let form = { kind: 'flat' };
    const rd = g.read, slant = rd.edgeDir != null && rd.edgeCoherence >= 0.45 && rd.edgeDensity >= 4 && Math.min(rd.edgeDir % 90, 90 - (rd.edgeDir % 90)) > 12;
    const wideLow = bw >= W * 0.55 && g.plane !== 'sky' && g.plane !== 'fore' && ((horizon >= 0 && y0 >= horizon - 2) || (horizon < 0 && (g.edge & 8) && bh <= H * 0.4)) && bh >= H * 0.06;
    let cols = 0, c0 = 0, c2 = 0;
    { // lateral shading: a quadratic through the column means
      const xs = [], ys = [];
      for (let x = 0; x < bw; x++) { if (top[x] < 0) continue; let s = 0, n = 0; for (let y = top[x]; y <= bot[x]; y++) { const i = (y0 + y) * W + x0 + x; if (id[i] === g.r) { s += P.L[i]; n++; } } if (n) { xs.push((x + 0.5) / bw * 2 - 1); ys.push(s / n); } }
      cols = xs.length;
      if (cols >= 6) { let s0 = 0, s2 = 0, s4 = 0, t0 = 0, t2 = 0; for (let j = 0; j < cols; j++) { const t = xs[j] * xs[j]; s0++; s2 += t; s4 += t * t; t0 += ys[j]; t2 += ys[j] * t; } const det = s0 * s4 - s2 * s2; if (Math.abs(det) > 1e-9) { c2 = (s0 * t2 - s2 * t0) / det; c0 = (t0 - c2 * s2) / s0; } }
    }
    if (wideLow) form = { kind: 'plane', pitch: 65, horizon: horizon >= 0 ? fy(horizon) : fy(Math.max(0, y0 - bh * 0.5)) };
    else if ((shape.kind === 'ellipse' && g.plane !== 'sky' && g.role === 'mass') || (c2 <= -0.08 && c0 > 0 && fill >= 0.65 && cols >= 8 && g.area >= N * 0.01 && g.role === 'mass' && g.plane !== 'sky')) form = { kind: 'round', of: bh > bw * 1.6 ? 'cylinder' : bw > bh * 1.6 ? 'cylinderX' : 'sphere' };
    else if (slant) { const d = /** @type {number} */ (rd.edgeDir); form = { kind: 'plane', pitch: 35, yaw: Math.round(clamp(d > 90 ? d - 180 : d, -60, 60)) }; }
    else if (fill < 0.7 && rough >= 0.5 && rd.contrast >= 4 && g.area >= N * 0.01 && g.plane !== 'sky' && g.plane !== 'fore') form = { kind: 'relief' };
    // material
    const mat = /** @type {any} */ (rampOf(g.L, g.a, g.b));
    if (rd.edgeDensity >= 3 && rd.markSize > 0 && g.role === 'mass') {
      const ratio = rd.markH > 0 ? rd.markW / rd.markH : 1;
      const kind = rd.edgeCoherence >= 0.4 ? (ratio >= 3 ? 'streaks' : 'boards') : ratio >= 1.5 && ratio <= 4 ? 'courses' : ratio > 0.67 && ratio < 1.5 ? (rd.hairShare >= 3 ? 'panels' : 'clumps') : 'boards';
      // (the cell is the unit's SHORT side: what was measured is the mean of a mark's two sides)
      mat.pattern = { kind, cell: r3(Math.max(2, rd.markSize / patternMark(kind, 1)) / REGION.side) };
    }
    if (g.role === 'light') mat.emis = LIGHT_EMIS;
    mat.cast = defaultCast(g.plane, g.role, form, mat);
    if (g.plane === 'fore') mat.light = { unlit: true };
    shapes.push({ id: g.id, plane: pn, role: g.role, tone: hexOf(g.L, g.a, g.b), shape, form, material: mat });
    // where it would move
    if (g.role === 'light') motion.push({ shape: g.id, op: 'flicker', period: 3, why: 'a local light source' });
    else if (pn !== 'sky' && pn !== 'play' && pn !== 'fore' && g.L >= medL + 0.08 && g.cy < H * 0.5 && rd.edgeDensity <= 8 && !g.edge && form.kind !== 'plane') motion.push({ shape: g.id, op: 'move', field: 'wind', amp: 0.01, period: 40, why: 'a pale soft mass in the open upper half' });
    else if (shape.edge && rd.edgeDensity >= 12 && rd.edgeCoherence < 0.4 && (pn === 'play' || pn === 'fore' || pn === 'bg1')) motion.push({ shape: g.id, op: 'warp', field: 'wind', amp: 0.004, why: 'a rough upper edge and fine marks every way' });
  }
  // one reflecting surface per mirror line: the box its regions span, on the nearest of their planes, in their mean tone
  /** @type {{ axis: string, line: number, plane: string }[]} */ const mirrors = [];
  for (const { m, box } of found) {
    const mine = R.filter((g) => /** @type {any} */ (g).mirror === m);
    if (!mine.length) continue;
    let x0 = W, y0 = H, x1 = 0, y1 = 0, area = 0, sL = 0, sa = 0, sb = 0;
    for (const g of mine) { x0 = Math.min(x0, g.x0); y0 = Math.min(y0, g.y0); x1 = Math.max(x1, g.x1 + 1); y1 = Math.max(y1, g.y1 + 1); area += g.area; sL += g.L * g.area; sa += g.a * g.area; sb += g.b * g.area; }
    // the surface starts AT the line and does not reach past the band that was read
    if (m.axis === 'y') { y0 = Math.round(m.line); y1 = Math.min(y1, Math.round(box[3])); } else if (m.side > 0) { x0 = Math.round(m.line); x1 = Math.min(x1, Math.round(box[2])); } else { x1 = Math.round(m.line); x0 = Math.max(x0, Math.round(box[0])); }
    const plane = mine[0].plane || 'play';
    const mid = `mirror-${m.axis === 'y' ? 'level' : 'upright'}`, mat = /** @type {any} */ (rampOf(sL / area, sa / area, sb / area));
    mat.light = { reflect: 0.6, gloss: 0.4, receive: 0.6 }; mat.cast = 'none';
    shapes.push({ id: mid, plane, role: 'mass', tone: hexOf(sL / area, sa / area, sb / area), shape: { box: [fx(x0), fy(y0), fx(Math.max(1, x1 - x0)), fy(Math.max(1, y1 - y0))], kind: 'rect' }, form: { kind: 'flat' }, material: mat });
    for (const g of mine) g.id = mid;
    mirrors.push({ axis: m.axis, line: m.axis === 'y' ? fy(m.line) : fx(m.line), plane });
    if (m.axis === 'y') motion.push({ shape: mid, op: 'flow', field: 'ripple', amp: 0.004, why: 'it mirrors what is above it' });
  }
  // shapes that are instances of one kind of object: same plane, role and ramp, about the same size and aspect
  {
    /** @type {Map<string, any[]>} */ const sets = new Map();
    for (const s of shapes) {
      const b = planShapeBox(s.shape); if (!b || s.plane === 'sky' || s.role === 'light') continue;
      const key = `${s.plane}|${s.role}|${s.material.ramp}|${Math.round(Math.log2(b[2] * b[3] * 1e4))}|${Math.round(Math.log2(b[2] / b[3]) * 2)}`;
      if (!sets.has(key)) sets.set(key, []); /** @type {any} */ (sets.get(key)).push(s);
    }
    let n = 0;
    for (const list of sets.values()) if (list.length >= 3) { n++; for (const s of list) s.group = `set${n}`; }
  }

  // ---- light
  const mass = body.filter((g) => g.role === 'mass' && g.plane !== 'fore' && g.area >= N * 0.01);
  // the lit side of the masses, at the scale of a FORM: the mean step of L between two px of the masses a fourteenth
  // (and a twenty-eighth) of the frame apart. The backdrop, a void, the framing ink, the lights and what is only a
  // reflection are left out, so a silhouette against the backdrop does not count, and a form cut into a lit and a
  // shaded region counts as one. It points at the lighter side: where the key is
  const isMass = new Uint8Array(N);
  for (const g of R) if (!g.sky && !g.voidLike && g.plane !== 'fore' && g.role !== 'light' && !(/** @type {any} */ (g).mirror)) for (const i of g.px) isMass[i] = 1;
  let vx = 0, vy = 0, nX = 0, nY = 0;
  for (const st of [Math.max(2, Math.round(side / 14)), Math.max(1, Math.round(side / 28))]) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!isMass[i]) continue;
    if (x >= st && x < W - st && isMass[i - st] && isMass[i + st]) { vx += P.L[i + st] - P.L[i - st]; nX++; }
    if (y >= st && y < H - st && isMass[i - st * W] && isMass[i + st * W]) { vy += P.L[i + st * W] - P.L[i - st * W]; nY++; }
  }
  vx = nX ? vx / nX : 0; vy = nY ? vy / nY : 0;
  const skyG = R.filter((g) => g.sky), skyL = skyG.reduce((s, g) => s + g.L * g.area, 0) / Math.max(1, skyG.reduce((s, g) => s + g.area, 0));
  const massL = mass.reduce((s, g) => s + g.L * g.area, 0) / Math.max(1, mass.reduce((s, g) => s + g.area, 0)), massC = mass.reduce((s, g) => s + g.read.contrast * g.area, 0) / Math.max(1, mass.reduce((s, g) => s + g.area, 0));
  const behind = hasSky && skyL - massL >= 0.25 && massC <= 8;
  let srcX = vx, srcY = vy, litStrength = Math.hypot(vx, vy) * 4;
  if (hasSky) {
    // a source SEEN in the backdrop (a disc, a glow with a centre) says where the key is; a band that is light all
    // along the horizon says nothing about left or right, so it counts only when the masses are lit from behind
    const sp = []; for (const g of skyG) for (const i of g.px) sp.push(i);
    sp.sort((p, q) => P.L[q] - P.L[p]);
    const top = sp.slice(0, Math.max(4, Math.floor(sp.length * 0.05)));
    const spread = P.L[top[0]] - P.L[sp[sp.length >> 1]];
    if (spread >= 0.06) {
      let sx = 0, sy = 0, sxx = 0, syy = 0;
      for (const i of top) { const x = i % W, y = (i / W) | 0; sx += x; sy += y; sxx += x * x; syy += y * y; }
      const n = top.length, hx = sx / n, hy = sy / n, compact = Math.sqrt(Math.max(0, sxx / n - hx * hx)) <= W * 0.16 && Math.sqrt(Math.max(0, syy / n - hy * hy)) <= H * 0.16;
      let mx = 0, my = 0, mn = 0; for (const g of mass) { mx += g.cx * g.area; my += g.cy * g.area; mn += g.area; }
      mx = mn ? mx / mn : W / 2; my = mn ? my / mn : H / 2;
      const tx = (hx - mx) / W, ty = (hy - my) / H;
      if (behind || (compact && !(litStrength > 0.02 && tx * vx + ty * vy < 0))) { srcX = tx; srcY = ty; }
    }
  }
  if (Math.hypot(srcX, srcY) < 0.002) { srcX = -0.3; srcY = -0.6; notes.push('no lit side could be read: the key is set from the upper left; set light.key by eye'); }
  const azimuth = Math.round((((Math.atan2(-srcY, srcX) * 180) / Math.PI) + 360) % 360);
  const litPx = []; for (const g of behind ? skyG : mass) for (const i of g.px) litPx.push(i);
  litPx.sort((p, q) => P.L[q] - P.L[p]);
  let kl = 0, ka = 0, kb = 0; const nk = Math.max(1, Math.floor(litPx.length * 0.06));
  for (let j = 0; j < nk && j < litPx.length; j++) { kl += P.L[litPx[j]]; ka += P.a[litPx[j]]; kb += P.b[litPx[j]]; }
  const kc = oklabToRgb(0.92, (ka / nk) * 0.9, (kb / nk) * 0.9);
  const massLs = []; for (const g of mass) for (const i of g.px) massLs.push(P.L[i]); massLs.sort((p, q) => p - q);
  const mq = (/** @type {number} */ q) => (massLs.length ? massLs[Math.floor(q * (massLs.length - 1))] : 0.5);
  const p10of = (/** @type {string[]} */ names) => { const v = []; for (const g of R) if (names.includes(g.plane)) for (const i of g.px) v.push(P.L[i]); v.sort((p, q) => p - q); return v.length ? v[Math.floor(v.length * 0.1)] : 0.2; };
  const dHaze = (/** @type {string} */ name) => { let s = 0, n = 0; for (const g of R) if (g.plane === name) { s += Math.hypot(g.L - hz[0], g.a - hz[1], g.b - hz[2]) * g.area; n += g.area; } return n ? s / n : 0; };
  const dPlay = Math.max(0.02, dHaze('play')), share = (/** @type {string} */ name) => clamp(1 - dHaze(name) / dPlay, 0.05, 0.9);
  const hzTo = nBg ? r2(share(`bg${nBg}`)) : 0.5, hzFrom = nBg ? r2(Math.min(hzTo, share('bg1'))) : 0.2;
  const planeAt = (/** @type {number} */ x, /** @type {number} */ y) => { const g = R[id[clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1)]]; return g.plane === 'sky' ? (nBg ? `bg${nBg}` : 'play') : g.plane; };
  const lamps = blobs.map((bl) => {
    const r0 = Math.max(1, Math.sqrt(bl.n / Math.PI)), far = boxMean(Math.round(bl.x), Math.round(bl.y), Math.round(r0 * 8));
    let rad = r0 * 2;
    for (const m of [1.5, 2, 3, 4, 6, 8]) { rad = r0 * m; if (boxMean(Math.round(bl.x), Math.round(bl.y), Math.round(rad)) <= far + 0.3 * (bl.peak - far)) break; }
    return { x: fx(bl.x), y: fy(bl.y), plane: planeAt(bl.x, bl.y), color: hexOf(clamp(bl.L, 0.6, 0.95), bl.a, bl.b), radius: r3(clamp(rad / side, 0.03, 0.6)) };
  });
  if (found.length) notes.push(`mirror line(s) read from the picture (${found.map(({ m }) => `${m.axis === 'y' ? 'level' : 'upright'} at ${Math.round(100 * m.line / (m.axis === 'y' ? H : W))} %, match ${m.c}`).join('; ')}): the surface on the dimmer side reflects; check that it is a mirror and not a subject that repeats itself`);
  const light = {
    key: { azimuth, elevation: behind ? 20 : Math.round(clamp(70 - 400 * litStrength, 15, 75)), behind, color: (kc[0] << 16) | (kc[1] << 8) | kc[2], intensity: r2(clamp(0.6 + 2.2 * (mq(0.9) - mq(0.5)), 0.5, 1.6)) },
    fill: { near: r2(clamp(p10of(['play', 'fore']), 0.02, 0.9)), far: r2(clamp(p10of(nBg ? [`bg${nBg}`] : ['play']), 0.02, 0.9)) },
    haze: { color: hexOf(hz[0], hz[1], hz[2]), from: hzFrom, to: hzTo },
    lamps, mirrors,
  };
  // the largest masses, for the region checks: the box, drawn in where a shape fills little of it
  const regionsOut = shapes.filter((s) => s.role !== 'light').map((s) => ({ s, b: /** @type {number[]} */ (planShapeBox(s.shape)) })).sort((p, q) => q.b[2] * q.b[3] - p.b[2] * p.b[3]).slice(0, 8).map(({ s, b }) => {
    const g = /** @type {typeof R[number]} */ (R.find((q) => q.id === s.id)), thin = !s.id.startsWith('mirror-') && g.area / (g.bw * g.bh) < 0.6;
    const box = thin ? [clamp(g.cx / W - b[2] * 0.25, 0, 1), clamp(g.cy / H - b[3] * 0.25, 0, 1), b[2] * 0.5, b[3] * 0.5].map(r3) : b;
    return { name: s.id, box, shape: s.id };
  });
  notes.push('forms are guesses from edge direction and shading: check every pitch, yaw and horizon against the reference', 'shapes are flat regions of like colour, not objects: merge or split them where one thing was cut in two or two were joined');
  notes.push("tones are as SEEN in the picture (tones: 'seen'): its haze and light are already in them, so the blockout loads with no depth fog; when you replace a shape's material with local colour, pull it to its plane with stack.tone() or set tones: 'local'");
  return { version: PLAN_VERSION, size: [size[0], size[1]], scene: [size[0], size[1]], seed, tones: 'seen', source: { kind: 'image', name: o.name ?? '', picture: [img.width, img.height] },
    palette: { colors: Object.values(ramps).flat(), ramps }, planes, shapes, light, motion, regions: regionsOut, notes };
}

// ---------------------------------------------------------------- from a brief

/** The questions a brief answers, in the order to answer them. A plan from a text brief is these answers. */
export const PLAN_QUESTIONS = Object.freeze([
  'size: the frame in px, and scene: how many frames wide and tall the scene is ("2.5 frames wide" is a scene size, not a format); a scene larger than the frame: start, the point the first view is centred on (a game: where the hero stands), and which named subjects that view holds',
  'planes: how many layers of depth, nearest to farthest; which one holds what the eye (or the actor) is on; is there an open backdrop behind them all',
  'value: for each plane, how dark its darks and how light its lights are (0–100); where the lightest and the darkest thing in the frame sit',
  'shapes: the 6 to 20 largest masses, each as a box or an outline in fractions of the scene, on which plane, in what tone; each person or animal as a box of its own height (figure: true)',
  'form: which way each mass faces — face-on (flat), a turned or receding surface (plane: pitch, yaw, horizon), a round body (round), an irregular mass (relief)',
  'material: what covers each mass — the size of its marks against the frame, and whether they run in rows, in boards, in clumps or not at all',
  'light: where the key comes from (azimuth, elevation, in front of or behind the scene), its colour; how light the shade looks near and far (fill: a tone 0..1, not an ambient level); the haze colour and how much of it the farthest plane takes',
  'sources: every local light — where, what colour, how far it reaches; which shapes glow',
  'mirrors: which surfaces reflect, about which line',
  'motion: what moves, and how — carried by wind, flowing, turning, cycling, flickering — and how far',
  'regions: the 3 to 8 masses that must read right; they are compared one by one with the reference or with the plan',
]);

/** The emissive byte a brief's `role: "light"` shape gets when it names none (a lamp's body: 90–130). */
export const LIGHT_EMIS = 110;
/** the emissive bytes a lamp's body stays a lamp at (over it a small body blooms into a disc) */
const LIGHT_RANGE = [90, 130];

/** The fill a brief gets when it names none: tones whose ambient (linear, see the template's `fill` entry) starts inside
 *  the range a scene is lit from (near about .13, far about .21). */
export const FILL = Object.freeze({ near: 0.4, far: 0.5 });

/**
 * An empty brief to fill in (JSON). @param {[number, number]} [size]
 * @param {string} [kind] 'game': the same brief shaped as a level (a scene two frames wide, a start, the ground as a
 *   slab the collision grid is made from); anything else: one frame, one mass
 */
export function planTemplate(size = [640, 360], kind = '') {
  const game = kind === 'game';
  return { _questions: PLAN_QUESTIONS,
    _fields: {
      colours: 'a number or "#rrggbb" text, anywhere a colour is asked for',
      planes: 'a count, or names nearest to farthest (the play plane and the sky are added): ["mid", "far"]; a shape may also sit on "fore" (in front) or "sky"',
      scene: '[frames wide, frames tall] · start: [x, y], the point the first view is centred on, as shares of the scene (only when the scene is larger than the frame; default: the left end, at the foot)',
      shape: '{ id, plane, box: [x, y, w, h] (kind: "ellipse" for a round one) or outline: [[x, y], …], tone, form, pattern, role, edge, emis, reflect, gloss, transl, unlit, cast, group, moves, figure }',
      figure: 'true on the box of a person or an animal: its height is the figure\'s height; it is a stand-in for a figure from the figure kit and casts nothing',
      form: '"flat" | "relief" | { kind: "plane", pitch, yaw, horizon } | { kind: "round", of: "sphere" | "dome" | "cylinder" | "cylinderX" | "cone" }, + ridged: { along: "u" | "v", period, profile }',
      pattern: '"courses" | "boards" | "panels" | "tiles" | "scales" | "weave" | "clumps" | "streaks" | "cells" | "grain" | "marks" | "none", or { kind, cell } (cell: a share of the shorter side)',
      role: '"mass" | "opening" | "accent" | "light" (a light glows at emis 110 unless it says: 90 to 130 keeps a small lamp a lamp, more blooms it into a disc) · edge: { kind: "wobble" | "chip" | "scallop" | "step", amp, cell } (shares of the shorter side) · moves: "move" | "turn" | "warp" | "flow" | "cycle" | "flicker" (see moves)',
      moves: 'an op name, or { op, field, amp, period }: shorthand for ONE motion row of this shape. For an amp or a period write them here or in a motion row for the shape (the row then wins and moves fills what it leaves out); never the same motion twice',
      cast: '"none" | "form" | "slab" (slab: ground or a ledge seen in section; in a game the slabs of the play plane are the collision grid). Left out: a mass on the play plane is "form", and "none" when a lamp stands on it (a caster shuts in a lamp that stands on it)',
      emis: 'a byte, 0 to 255 (not a share): how much the shape glows. A light\'s body is 90 to 130',
      fill: '{ near, far }: TONES 0..1, how light the shade looks near and far, not env.ambient. ambient = linear(fill) tinted toward the haze colour: 0.2 gives 0.03 (near black), 0.4 gives 0.13, 0.5 gives 0.21; an ambient.near of .10 to .20 is a fill.near of 0.35 to 0.48',
      lamp: '{ x, y, radius, color, plane } (x, y: shares of the scene; radius: a share of the shorter side)',
      mirror: '{ axis: "y" (a level line) | "x" (an upright line), line, plane } (a shape with reflect and no mirror gets its own top edge)',
      motion: '{ shape: id, op, field: "wind" | "wave" | "ripple" | "noise" | "pulse" | "disturb", amp, period } (amp: a share of the shorter side; period: seconds)',
      region: '{ name, box: [x, y, w, h], shape: id }',
    },
    size, scene: game ? [2, 1] : [1, 1], ...(game ? { start: [0.12, 1] } : {}), planes: 3, backdrop: true,
    shapes: game ? [{ id: 'ground', plane: 'play', box: [0, 0.89, 1, 0.11], tone: 0x808080, form: 'flat', pattern: 'none', role: 'mass', cast: 'slab' },
      { id: 'a', plane: 'play', box: [0.3, 0.55, 0.1, 0.34], tone: 0x9a9a9a, form: 'flat', pattern: 'none', role: 'mass' }]
      : [{ id: 'a', plane: 'play', box: [0, 0.7, 1, 0.3], tone: 0x808080, form: 'flat', pattern: 'none', role: 'mass' }],
    light: { key: { azimuth: 120, elevation: 45, behind: false, color: 0xffffff, intensity: 1 }, fill: { near: FILL.near, far: FILL.far }, haze: { color: 0x808890, from: 0.2, to: 0.6 }, lamps: [], mirrors: [] },
    motion: [], regions: [] };
}

/** A ramp of `steps` tones round one colour, dark → light. @param {number} hex @param {number} [steps] @returns {number[]} */
export function rampAround(hex, steps = 5) {
  const [L, a, b] = labOf(hex), out = [];
  for (let i = 0; i < steps; i++) { const t = (i - (steps >> 1)) / steps, l = clamp(L * (1 + t * 1.1), 0.03, 0.98), c = 1 - Math.abs(t) * 0.35; out.push(hexOf(l, a * c, b * c)); }
  return [...new Set(out)];
}

/**
 * The shape a lamp of the plan stands on: on the lamp's plane, the smallest shape that holds the lamp's place (the
 * blockout paints large shapes first, so that is the one whose px the lamp is over), or null in the open.
 * @param {any} plan shapes with `shape` descriptions @param {{ x: number, y: number, plane?: string }} lamp @returns {any | null}
 */
export function lampStandsOn(plan, lamp) {
  let best = null, area = Infinity;
  for (const s of (plan && plan.shapes) || []) {
    const d = s && s.shape, b = s && s.plane === (lamp.plane ?? 'play') && s.figure !== true ? planShapeBox(d) : null;
    if (!b || !(lamp.x >= b[0] && lamp.x <= b[0] + b[2] && lamp.y >= b[1] && lamp.y <= b[1] + b[3])) continue;
    if (Array.isArray(d.outline)) {
      let inside = false;
      for (let i = 0, j = d.outline.length - 1; i < d.outline.length; j = i++) {
        const [xi, yi] = d.outline[i], [xj, yj] = d.outline[j];
        if ((yi > lamp.y) !== (yj > lamp.y) && lamp.x < ((xj - xi) * (lamp.y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (!inside) continue;
    } else if (d.kind === 'ellipse' && ((lamp.x - b[0] - b[2] / 2) / (b[2] / 2 || 1)) ** 2 + ((lamp.y - b[1] - b[3] / 2) / (b[3] / 2 || 1)) ** 2 > 1) continue;
    if (b[2] * b[3] < area) { area = b[2] * b[3]; best = s; }
  }
  return best;
}

/**
 * What a shape casts when nobody said. A mass on the play plane or in front of it is a FORM caster: lit by its own
 * normals, throwing a short shadow ('slab' only when asked: a slab's face sits in its own umbra under its lit top,
 * which is right for ground seen in section and wrong for anything seen from its front). A surface that runs to a
 * horizon (a ground, a floor, a liquid) is what shadows land ON: none. A light source and an opening never block light.
 * @param {string} plane @param {string | undefined} role @param {any} form @param {any} material @returns {'none' | 'form'}
 */
export function defaultCast(plane, role, form, material) {
  if (plane !== 'play' && plane !== 'fore') return 'none';
  if (role === 'light' || role === 'opening' || (material && material.emis > 0)) return 'none';
  if (form && form.kind === 'plane' && form.horizon != null) return 'none';
  return 'form';
}

/** a colour written as text ("#rrggbb", "0xrrggbb", "#rgb") as its number; anything else unchanged @param {any} v */
export function colourIn(v) {
  if (typeof v !== 'string') return v;
  const m = /^\s*(?:#|0x)([0-9a-f]{6}|[0-9a-f]{3})\s*$/i.exec(v);
  if (!m) return v;
  const h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
  return parseInt(h, 16);
}

/**
 * A copy of a brief with every colour that was written as text turned into its number (JSON has no 0x…): a shape's
 * `tone`, `ramp` (an array) and `material.ramp`, `palette.ramps`, `palette.colors`, and the `color` of the key, the
 * haze and each lamp. A string that is not a colour is left as it is, so the validator still names it.
 * @param {any} b @returns {any}
 */
function briefColours(b) {
  const list = (/** @type {any} */ a) => (Array.isArray(a) ? a.map(colourIn) : a);
  const col = (/** @type {any} */ x) => (x && typeof x === 'object' && 'color' in x ? { ...x, color: colourIn(x.color) } : x);
  /** @type {any} */ const out = { ...b };
  if (Array.isArray(b.shapes)) out.shapes = b.shapes.map((/** @type {any} */ s) => {
    if (!s || typeof s !== 'object') return s;
    /** @type {any} */ const t = { ...s };
    if ('tone' in t) t.tone = colourIn(t.tone);
    if (Array.isArray(t.ramp)) t.ramp = list(t.ramp);
    if (t.material && Array.isArray(t.material.ramp)) t.material = { ...t.material, ramp: list(t.material.ramp) };
    return t;
  });
  if (b.palette && typeof b.palette === 'object') {
    out.palette = { ...b.palette };
    if (Array.isArray(b.palette.colors)) out.palette.colors = list(b.palette.colors);
    if (b.palette.ramps && typeof b.palette.ramps === 'object') { out.palette.ramps = {}; for (const k of Object.keys(b.palette.ramps)) out.palette.ramps[k] = list(b.palette.ramps[k]); }
  }
  if (b.light && typeof b.light === 'object') {
    out.light = { ...b.light, key: col(b.light.key), haze: col(b.light.haze) };
    if (out.light.key === undefined) delete out.light.key;
    if (out.light.haze === undefined) delete out.light.haze;
    if (Array.isArray(b.light.lamps)) out.light.lamps = b.light.lamps.map(col);
  }
  return out;
}

/**
 * A plan from a loosely filled brief: every default made explicit, so the validator and the builder see the same
 * thing. Lengths in the brief are fractions like in a plan; `scene` may be given in frames ([2.5, 1]).
 * @param {any} brief { size?, scene?, start?, planes?: number | (string | object)[], backdrop?, shapes: [{ id?, plane?, box | outline, kind?, tone? | ramp?, body?,
 *   form?: string | object, pattern?: string | object, role?, emis?, reflect?, unlit?, group?, figure?, moves?: string | object }], palette?: { ramps }, light?, motion?, regions? }
 *   `moves` is shorthand for one motion row: with a motion row for the same shape and op (or one that names no op) the
 *   two are ONE row, the motion row's own fields winning
 * @param {{ size?: [number, number], seed?: number }} [o] @returns {any} a Plan
 */
export function planFromBrief(brief, o = {}) {
  const b = briefColours(brief || {}), size = o.size ?? (Array.isArray(b.size) ? b.size : [640, 360]);
  const sc = Array.isArray(b.scene) ? b.scene : [1, 1], scene = [sc[0] <= 16 ? Math.round(sc[0] * size[0]) : sc[0], sc[1] <= 16 ? Math.round(sc[1] * size[1]) : sc[1]];
  /** @type {Record<string, number[]>} */ const ramps = { ...((b.palette && b.palette.ramps) || {}) };
  // planes
  /** @type {any[]} */ let planes;
  if (Array.isArray(b.planes) && b.planes.length && typeof b.planes[0] === 'object') planes = b.planes.map((/** @type {any} */ p) => ({ ...p }));
  else {
    const names = Array.isArray(b.planes) ? b.planes.map(String) : null, n = names ? names.length : clamp(Number(b.planes ?? 3) || 3, 1, 7);
    planes = [{ name: 'play', depth: 0 }];
    for (let i = 1; i <= n; i++) planes.push({ name: names ? names[i - 1] : `bg${i}`, depth: r2(i / n) });
    if (b.backdrop !== false) planes.push({ name: 'sky', depth: 1 });
  }
  const shapesIn = Array.isArray(b.shapes) ? b.shapes : [], names = new Set(planes.map((p) => p.name));
  for (const s of shapesIn) if (s && s.plane === 'fore' && !names.has('fore')) { planes.unshift({ name: 'fore', depth: -1 }); names.add('fore'); }
  let auto = 0;
  /** @type {Set<string>} ids of the shapes whose cast is the default */ const castByDefault = new Set();
  /** @type {any[]} */ const shapes = [], motion = Array.isArray(b.motion) ? b.motion.map((/** @type {any} */ m) => ({ ...m })) : [];
  for (const s of shapesIn) {
    if (!s) continue;
    const id = s.id ?? `s${++auto}`, plane = s.plane ?? 'play';
    const shape = s.shape ?? (s.outline ? { outline: s.outline } : s.box ? { box: s.box, ...(s.kind ? { kind: s.kind } : {}) } : undefined);
    if (shape && s.edge) shape.edge = s.edge;
    const form = typeof s.form === 'string' ? { kind: s.form } : s.form ?? { kind: 'flat' };
    /** @type {any} */ let material = s.material ? { ...s.material } : null;
    if (!material) {
      material = {};
      if (s.ramp != null) { material.ramp = s.ramp; if (s.body != null) material.body = s.body; }
      else if (Number.isInteger(s.tone)) { const name = `r${Object.keys(ramps).length + 1}`, same = Object.keys(ramps).find((k) => ramps[k].includes(s.tone)); if (same) { material.ramp = same; material.body = ramps[same].indexOf(s.tone); } else { ramps[name] = rampAround(s.tone); material.ramp = name; material.body = ramps[name].indexOf(s.tone) >= 0 ? ramps[name].indexOf(s.tone) : ramps[name].length >> 1; } }
      if (s.pattern != null && s.pattern !== 'none') material.pattern = typeof s.pattern === 'string' ? { kind: s.pattern, cell: 0.03 } : { cell: 0.03, ...s.pattern };
      // a light's body glows at 90–130: higher blooms a small one into a pale disc with a ring round it
      if (s.emis != null) material.emis = s.emis; else if (s.role === 'light') material.emis = LIGHT_EMIS;
      const lp = /** @type {any} */ ({});
      if (s.reflect != null) { lp.reflect = s.reflect; lp.gloss = s.gloss ?? 0.4; }
      if (s.unlit) lp.unlit = true;
      if (s.transl != null) lp.transl = s.transl;
      if (Object.keys(lp).length) material.light = lp;
      // a light source and an opening never block light
      material.cast = s.cast ?? (s.figure === true ? 'none' : defaultCast(plane, s.role, form, material));
      if (s.cast == null) castByDefault.add(id);
    }
    /** @type {any} */ const out = { id, plane, role: s.role ?? 'mass', shape, form, material };
    if (Number.isInteger(s.tone)) out.tone = s.tone;
    if (s.group) out.group = s.group;
    if (s.figure === true) out.figure = true;
    shapes.push(out);
    if (s.moves) {
      const mv = typeof s.moves === 'string' ? { op: s.moves } : { ...s.moves }, field = mv.field ?? (mv.op === 'warp' ? 'wind' : mv.op === 'flow' ? 'ripple' : undefined);
      // `moves` and a motion row for the same shape are one statement made twice: one row, the motion row's fields winning
      const have = motion.find((/** @type {any} */ m) => m.shape === id && (m.op == null || mv.op == null || m.op === mv.op));
      if (have) { for (const k of Object.keys(mv)) if (have[k] == null) have[k] = mv[k]; if (have.field == null && field && (have.op === 'warp' || have.op === 'flow')) have.field = field; }
      else motion.push({ shape: id, ...mv, ...(field ? { field } : {}) });
    }
  }
  // a row that moves a shape by a field and names none follows the op's own field
  for (const m of motion) if (m.field == null && (m.op === 'warp' || m.op === 'flow')) m.field = m.op === 'warp' ? 'wind' : 'ripple';
  // plane values from the tones on each plane
  for (const p of planes) if (!Array.isArray(p.value)) {
    const ls = shapes.filter((s) => s.plane === p.name).map((s) => labOf(planTone(s, ramps))[0] * 100);
    p.value = ls.length ? [Math.round(Math.max(0, Math.min(...ls) - 8)), Math.round(Math.min(100, Math.max(...ls) + 8))] : [20, 60];
  }
  const L = b.light || {}, far = shapes.filter((s) => s.plane === 'sky' || s.plane === planes[planes.length - 1].name);
  const hazeCol = far.length ? planTone(far[far.length - 1], ramps) : 0x808890;
  const light = {
    key: { azimuth: 120, elevation: 45, behind: false, color: 0xffffff, intensity: 1, ...(L.key || {}) },
    fill: { near: FILL.near, far: FILL.far, ...(L.fill || {}) },
    haze: { color: hazeCol, from: 0.2, to: 0.6, ...(L.haze || {}) },
    lamps: (L.lamps || []).map((/** @type {any} */ l) => ({ plane: 'play', color: 0xffd9a0, radius: 0.15, ...l })),
    mirrors: (L.mirrors || []).map((/** @type {any} */ m) => ({ axis: 'y', ...m })),
  };
  // a mass a lamp stands on takes that lamp's light: as a caster it would shut the lamp in (a small hard pool, the
  // face round it dark). Said in the brief (cast), a shape keeps what it says, and planNotes names it
  for (const l of light.lamps) { const on = lampStandsOn({ shapes }, l); if (on && on.material.cast === 'form' && castByDefault.has(on.id)) on.material.cast = 'none'; }
  // a reflecting shape with no mirror line: its own upper edge, on its plane
  for (const s of shapes) if (s.material.light && s.material.light.reflect > 0 && !light.mirrors.some((/** @type {any} */ m) => m.plane === s.plane)) { const bx = planShapeBox(s.shape); if (bx) light.mirrors.push({ axis: 'y', line: r3(bx[1]), plane: s.plane }); }
  const regions = Array.isArray(b.regions) && b.regions.length ? b.regions : shapes.filter((s) => s.role !== 'light' && planShapeBox(s.shape)).map((s) => ({ name: s.id, box: /** @type {number[]} */ (planShapeBox(s.shape)).map((v, i) => r3(i < 2 ? clamp(v, 0, 1) : v)), shape: s.id }))
    .sort((p, q) => q.box[2] * q.box[3] - p.box[2] * p.box[3]).slice(0, 8);
  // a scene larger than the frame opens somewhere: the default made explicit (the left end, at the scene's foot)
  const wide = scene[0] > size[0] || scene[1] > size[1], start = Array.isArray(b.start) ? [b.start[0], b.start[1]] : wide ? [r3(size[0] / 2 / scene[0]), r3(1 - size[1] / 2 / scene[1])] : null;
  return { version: PLAN_VERSION, size: [size[0], size[1]], scene, ...(start ? { start } : {}), seed: o.seed ?? b.seed ?? 1, tones: b.tones === 'seen' ? 'seen' : 'local', source: { kind: 'brief' }, palette: { colors: Object.values(ramps).flat(), ramps }, planes, shapes, light, motion, regions };
}

// ---------------------------------------------------------------- a blockout picture, in Node

/**
 * Render a plan's blockout to a picture with no browser: bake it (world/bake.js), then lay the planes over each other
 * with their haze, a plain key over the normals, the fill and the lamps as soft pools. It shows the COMPOSITION and
 * the light layout, for looking at beside the reference; the engine's own renderer is what a page shows.
 * @param {any} plan @param {{ view?: [number, number], cam?: number, forms?: boolean }} [o]
 *   cam: the camera's left edge in world px (default: the plan's first view, planFirstView) · forms: true = paint every shape through
 *   the surface primitives (its material's pattern in its form's own u, v); the default is FLAT fills, each with the
 *   normal of its form kind: the masses, their tones and the light's layout, which is what a first pass is for
 * @returns {Promise<{ image: Img, warnings: string[], blockout: ReturnType<typeof blockoutScene>, cam: [number, number] }>}
 *   cam: the camera the picture was taken at (world px)
 */
export async function renderBlockout(plan, o = {}) {
  const E = new URL('../../assets/engine/', import.meta.url).href;
  const { bakeScene } = await import(E + 'world/bake.js');
  /** @type {any} */ let paint = null;
  if (o.forms === true) {
    try {
      const [a, b, c, d] = await Promise.all([import(E + 'paint/form-shape.js'), import(E + 'paint/form-frame.js'), import(E + 'paint/form-material.js'), import(E + 'paint/form-surface.js')]);
      if (a.shapeOf && b.formOf && c.materialOf && d.paintSurface) paint = { shapeOf: a.shapeOf, formOf: b.formOf, materialOf: c.materialOf, paintSurface: d.paintSurface };
    } catch { paint = null; }
  }
  const view = /** @type {[number, number]} */ (o.view ?? plan.size), B = blockoutScene(plan, { view, paint });
  const baked = bakeScene({ layers: B.stack.layers, stages: B.stages, view, size: B.size, seed: B.seed });
  const [VW, VH] = view, out = createImage(VW, VH), camX = clamp(Math.round(o.cam ?? B.first[0]), 0, B.size[0] - VW), camY = B.first[1];
  const lin = (/** @type {number} */ c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const srgb = (/** @type {number} */ v) => Math.round(255 * clamp(v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055, 0, 1));
  const hz = plan.light?.haze, hzc = hz && Number.isInteger(hz.color) ? [lin((hz.color >> 16) & 255), lin((hz.color >> 8) & 255), lin(hz.color & 255)] : [0.2, 0.2, 0.22];
  for (let i = 0; i < VW * VH; i++) { out.data[i * 4] = srgb(hzc[0]); out.data[i * 4 + 1] = srgb(hzc[1]); out.data[i * 4 + 2] = srgb(hzc[2]); out.data[i * 4 + 3] = 255; }
  const sun = B.env.sun || { dir: [0.35, 0.94], color: [1, 1, 1], intensity: 1, face: 1 }, fill = plan.light?.fill || { near: 0.25, far: 0.3 };
  const hazeOf = /** @type {Record<string, { share: number, color: number[] }>} */ ({});
  const seen = plan.tones === 'seen';
  for (const p of B.stack.planes) hazeOf[p.name] = { share: seen ? 0 : p.haze, color: p.color };
  for (const Ly of baked.layers) {
    const px = Array.isArray(Ly.parallax) ? Ly.parallax[0] : Ly.parallax, py = Array.isArray(Ly.parallax) ? Ly.parallax[1] : Ly.parallax;
    const hzL = hazeOf[Ly.name], isSky = Ly.name === 'sky', front = Ly.z < 0.25;
    const fl = lin(255 * (hzL ? fill.far : fill.near));
    for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) {
      const lx = Math.floor(x + camX * px - Ly.x), ly = Math.floor(y + camY * py - Ly.y);
      if (lx < 0 || ly < 0 || lx >= Ly.width || ly >= Ly.height) continue;
      const i = (ly * Ly.width + lx) * 4;
      if (Ly.aux[i] === 0) continue;
      let r = lin(Ly.albedo[i]), g = lin(Ly.albedo[i + 1]), b = lin(Ly.albedo[i + 2]);
      const emis = Ly.aux[i + 1] / 255, mid = Ly.mat ? Ly.mat[(ly * Ly.width + lx) * 2] : 0;
      if (!isSky && !front && !mid) {
        const nx = (Ly.aux[i + 2] - 128) / 127, ny = (Ly.aux[i + 3] - 128) / 127;
        const key = clamp(sun.face + 0.6 * -(nx * sun.dir[0] + ny * sun.dir[1]), 0, 1.4) * sun.intensity * (hzL ? 0.6 : 1);
        const k = seen ? Math.max(emis, 0.82 + 0.18 * Math.min(1.3, key)) : Math.max(emis, Math.min(1.3, fl * 1.6 + key * 0.75));
        const tc = seen ? 0 : 0.4;
        r *= k * (1 - tc + tc * sun.color[0]); g *= k * (1 - tc + tc * sun.color[1]); b *= k * (1 - tc + tc * sun.color[2]);
      }
      if (hzL && emis < 0.5) { r += (hzL.color[0] - r) * hzL.share; g += (hzL.color[1] - g) * hzL.share; b += (hzL.color[2] - b) * hzL.share; }
      const j = (y * VW + x) * 4; out.data[j] = srgb(r); out.data[j + 1] = srgb(g); out.data[j + 2] = srgb(b);
    }
  }
  for (const l of B.lamps) {
    const lp = B.stack.layers.find((q) => q.name === l.layer), pp = lp ? (Array.isArray(lp.parallax) ? lp.parallax : [lp.parallax, lp.parallax]) : [1, 1];
    const cx = l.x - camX * pp[0], cy = l.y - camY * pp[1], rad = l.radius, lc = [lin((l.color >> 16) & 255), lin((l.color >> 8) & 255), lin(l.color & 255)];
    for (let y = Math.max(0, Math.floor(cy - rad)); y < Math.min(VH, Math.ceil(cy + rad)); y++) for (let x = Math.max(0, Math.floor(cx - rad)); x < Math.min(VW, Math.ceil(cx + rad)); x++) {
      const d = Math.hypot(x - cx, y - cy) / rad; if (d >= 1) continue;
      const t = (d < 0.33 ? 0.5 : d < 0.66 ? 0.25 : 0.1) * (seen ? 0.35 : 1), j = (y * VW + x) * 4;                   // three flat levels
      for (let c = 0; c < 3; c++) out.data[j + c] = srgb(lin(out.data[j + c]) * (1 + t) + lc[c] * t * 0.5);
    }
  }
  return { image: out, warnings: [...B.warnings, ...baked.stats.warnings], blockout: B, cam: [camX, camY] };
}

const PLANE_INK = [[255, 96, 96, 255], [255, 190, 80, 255], [120, 220, 120, 255], [90, 200, 255, 255], [190, 140, 255, 255], [255, 130, 220, 255], [200, 200, 200, 255], [255, 255, 140, 255]];

/**
 * The annotated sheet of a plan: the picture (when there is one), the PLAN cell with every shape's box in its plane's
 * colour, the lamps as dotted rings, the mirror lines, the key's direction and the named regions; beside it the
 * blockout when given, and a legend with the planes' value ranges and the palette ramps. The plan cell has the
 * SCENE's proportions (a scene two frames wide is drawn two frames wide) and, when the scene is larger than the
 * frame, a white rectangle marks the view the blockout beside it shows; the two labels say which is which.
 * @param {any} plan @param {{ picture?: Img | null, blockout?: Img | null, scale?: number, cam?: [number, number] | null }} [o]
 *   cam: the camera the blockout was rendered at, px of the scene at plan.size (default: the plan's first view)
 * @returns {Img}
 */
export function planSheet(plan, o = {}) {
  const [W, H] = plan.size, V = planFirstView(plan), [SW, SH] = V.size, wide = SW > W || SH > H;
  const k = o.scale ?? Math.max(1, Math.min(3, Math.round(720 / Math.max(SW, SH)))), cw = W * k, ch = H * k, pw = SW * k, ph = SH * k, pad = 6;
  const cam = o.cam ?? [V.first[0], V.first[1]];
  const cells = [o.picture ? 'reference' : null, 'plan', o.blockout ? 'blockout' : null].filter(Boolean), legendH = 14 + 10 * (plan.planes.length + Object.keys(plan.palette.ramps).length + 3);
  const widthOf = (/** @type {any} */ c) => (c === 'plan' ? pw : cw), rowH = Math.max(ch, ph);
  const sheet = createImage(pad + cells.reduce((n, c) => n + widthOf(c) + pad, 0), pad + 10 + rowH + pad + legendH, [17, 17, 17, 255]);
  const fit = (/** @type {Img} */ im, /** @type {number} */ w, /** @type {number} */ h) => { const c = cropAspect(im, w / h); return c.width >= w ? resizeBox(/** @type {any} */ (c), w, h) : resizeNearest(/** @type {any} */ (c), w, h); };
  const ink = (/** @type {string} */ plane) => PLANE_INK[Math.max(0, plan.planes.findIndex((/** @type {any} */ p) => p.name === plane)) % PLANE_INK.length];
  const white = [255, 255, 255, 255], frames = `${r2(SW / W)} × ${r2(SH / H)} frames`;
  let x = pad;
  for (const cell of cells) {
    const y = pad + 10;
    const label = cell === 'plan' && wide ? `plan: the whole scene, ${frames}; the white box is the view the blockout shows`
      : cell === 'blockout' && wide ? `blockout: x ${cam[0]}–${cam[0] + W} of ${SW}` : /** @type {string} */ (cell);
    drawLabel(sheet, x, pad, label, white, 1, [0, 0, 0, 0]);
    if (cell === 'reference') blit(sheet, fit(/** @type {Img} */ (o.picture), cw, ch), x, y);
    else if (cell === 'blockout') blit(sheet, fit(/** @type {Img} */ (o.blockout), cw, ch), x, y);
    else {
      // every mark stays inside the plan cell: a ring or a box that runs past it is cut at its edge
      const dot = (/** @type {number} */ px, /** @type {number} */ py, /** @type {number[]} */ c, /** @type {number} */ w = 1, /** @type {number} */ h = 1) => {
        const ax = Math.max(x, px), ay = Math.max(y, py), bx = Math.min(x + pw, px + w), by = Math.min(y + ph, py + h);
        if (bx > ax && by > ay) fillRect(sheet, ax, ay, bx - ax, by - ay, c);
      };
      if (o.picture) { const f = fit(o.picture, pw, ph); for (let i = 0; i < f.data.length; i += 4) { f.data[i] >>= 1; f.data[i + 1] >>= 1; f.data[i + 2] >>= 1; } blit(sheet, f, x, y); }
      for (const s of plan.shapes) {
        const b = planShapeBox(s.shape); if (!b) continue;
        const c = ink(s.plane), bx = Math.round(x + b[0] * pw), by = Math.round(y + b[1] * ph), bw = Math.max(2, Math.round(b[2] * pw)), bh = Math.max(2, Math.round(b[3] * ph));
        if (Array.isArray(s.shape.outline)) { const p = s.shape.outline; for (let i = 0; i < p.length; i++) { const a = p[i], q = p[(i + 1) % p.length], n = Math.max(1, Math.round(Math.hypot((q[0] - a[0]) * pw, (q[1] - a[1]) * ph))); for (let t = 0; t <= n; t++) dot(Math.round(x + (a[0] + (q[0] - a[0]) * t / n) * pw), Math.round(y + (a[1] + (q[1] - a[1]) * t / n) * ph), c); } }
        else { dot(bx, by, c, bw, 1); dot(bx, by + bh - 1, c, bw, 1); dot(bx, by, c, 1, bh); dot(bx + bw - 1, by, c, 1, bh); }
        if (bw > 40 && bh > 12 && bx >= x && by >= y) drawLabel(sheet, bx + 2, by + 2, `${s.id}${s.figure === true ? ' figure' : ''}${s.form && s.form.kind !== 'flat' ? ' ' + s.form.kind : ''}${s.role && s.role !== 'mass' ? ' ' + s.role : ''}`, c, 1);
      }
      for (const l of plan.light.lamps || []) {
        // a lamp's reach as a dotted ring: a dash of 2 px every 4 px of its length, whatever its radius
        const cx = x + l.x * pw, cy = y + l.y * ph, r = l.radius * Math.min(cw, ch), n = Math.max(12, Math.ceil((2 * Math.PI * r) / 4));
        for (let a = 0; a < n; a++) { const t = (a / n) * 2 * Math.PI; dot(Math.round(cx + Math.cos(t) * r), Math.round(cy + Math.sin(t) * r), white, 2, 2); }
        dot(Math.round(cx) - 1, Math.round(cy) - 1, [(l.color >> 16) & 255, (l.color >> 8) & 255, l.color & 255, 255], 3, 3);
      }
      for (const m of plan.light.mirrors || []) { if (m.axis === 'y') for (let u = 0; u < pw; u += 4) dot(x + u, Math.round(y + m.line * ph), [120, 255, 255, 255], 2, 1); else for (let v = 0; v < ph; v += 4) dot(Math.round(x + m.line * pw), y + v, [120, 255, 255, 255], 1, 2); }
      const ky = plan.light.key; if (ky) { const a = (ky.azimuth * Math.PI) / 180, ox = x + pw / 2, oy = y + ph / 2, len = Math.min(pw, ph) * 0.3; for (let t = 0; t <= len; t++) dot(Math.round(ox + Math.cos(a) * (len - t)), Math.round(oy - Math.sin(a) * (len - t)), [255, 255, 0, 255], t < 8 ? 3 : 1, t < 8 ? 3 : 1); }
      if (wide) { const vx = x + cam[0] * k, vy = y + cam[1] * k; dot(vx, vy, white, cw, 2); dot(vx, vy + ch - 2, white, cw, 2); dot(vx, vy, white, 2, ch); dot(vx + cw - 2, vy, white, 2, ch); }
    }
    x += widthOf(cell) + pad;
  }
  let ly = pad + 10 + rowH + pad;
  const ky = plan.light.key;
  drawLabel(sheet, pad, ly, `key ${ky ? `from ${ky.azimuth} deg, elevation ${ky.elevation}${ky.behind ? ', BEHIND the scene' : ''}` : '?'} (yellow, the square end is the source) · haze ${plan.light.haze ? `${Math.round(plan.light.haze.from * 100)} to ${Math.round(plan.light.haze.to * 100)} %` : '?'} · ${plan.light.lamps.length} lamp(s), each ring its reach · ${plan.light.mirrors.length} mirror(s) · ${plan.shapes.length} shapes`, [220, 220, 220, 255], 1, [0, 0, 0, 0]); ly += 12;
  for (const p of plan.planes) { const c = ink(p.name); fillRect(sheet, pad, ly, 8, 8, c); drawLabel(sheet, pad + 12, ly, `${p.name}  depth ${p.depth}  value ${p.value ? p.value.join(' to ') : '?'}  ${plan.shapes.filter((/** @type {any} */ s) => s.plane === p.name).length} shape(s)`, c, 1, [0, 0, 0, 0]); ly += 10; }
  for (const [name, ramp] of Object.entries(plan.palette.ramps)) { /** @type {number[]} */ (ramp).forEach((c, i) => fillRect(sheet, pad + i * 10, ly, 9, 8, [(c >> 16) & 255, (c >> 8) & 255, c & 255, 255])); drawLabel(sheet, pad + /** @type {number[]} */ (ramp).length * 10 + 4, ly, name, [200, 200, 200, 255], 1, [0, 0, 0, 0]); ly += 10; }
  return sheet;
}

// ---------------------------------------------------------------- what a plan will look like, before it is built

/** Limits of the plan notes. behind: the least share of the first view a plane behind the play plane shows · open: the
 *  most the sky and the play plane hold together · near: the share a near plane holds · ground: the most a slab's cut
 *  face holds · ambient: the darkest near ambient that is not close to black · in: the share of a region the first view
 *  must hold for the region to count as in it · cells: the samples across the view the shares are counted on */
export const PLAN_NOTE = Object.freeze({ behind: 0.08, open: 0.85, near: [0.1, 0.2], ground: 0.12, ambient: 0.05, in: 1 / 3, cells: 240 });

/** Is (x, y) inside a polygon (even-odd)? @param {number[][]} pts @param {number} x @param {number} y */
function inPoly(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

/**
 * How much of the first view each plane shows: the plan's shapes laid over each other, nearest plane on top, sampled
 * on a coarse grid (no bake; an edge treatment is not counted). `open` is what no shape covers.
 * @param {any} plan @returns {{ planes: { name: string, depth: number, share: number }[], open: number, first: number[], size: number[] }}
 */
export function planShares(plan) {
  const B = blockoutScene(plan, { view: plan.size }), [fx, fy, VW, VH] = B.first;
  const order = [...plan.planes].filter((/** @type {any} */ p) => p && B.layerOf[p.name]).sort((/** @type {any} */ a, /** @type {any} */ b) => (a.name === 'sky' ? 2 : a.depth) - (b.name === 'sky' ? 2 : b.depth));
  const nx = PLAN_NOTE.cells, ny = Math.max(8, Math.round((nx * VH) / VW)), count = new Map(order.map((/** @type {any} */ p) => [p.name, 0]));
  let open = 0;
  const rows = order.map((/** @type {any} */ p) => {
    const layer = B.stack.layers.find((l) => l.name === B.layerOf[p.name]), par = layer ? (Array.isArray(layer.parallax) ? layer.parallax : [layer.parallax, layer.parallax]) : [1, 1];
    const box = B.layerBox[B.layerOf[p.name]] || B.size;
    return { p, par, box, shapes: plan.shapes.filter((/** @type {any} */ s) => s.plane === p.name).map((/** @type {any} */ s) => ({ d: s.shape, b: planShapeBox(s.shape) })).filter((/** @type {any} */ q) => q.b) };
  });
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const sx = ((i + 0.5) / nx) * VW, sy = ((j + 0.5) / ny) * VH;
    let hit = null;
    for (const r of rows) {
      const u = (sx + fx * r.par[0]) / r.box[0], v = (sy + fy * r.par[1]) / r.box[1];
      if (r.shapes.some((/** @type {any} */ q) => u >= q.b[0] && u < q.b[0] + q.b[2] && v >= q.b[1] && v < q.b[1] + q.b[3]
        && (Array.isArray(q.d.outline) ? inPoly(q.d.outline, u, v) : q.d.kind === 'ellipse' ? ((u - q.b[0] - q.b[2] / 2) / (q.b[2] / 2)) ** 2 + ((v - q.b[1] - q.b[3] / 2) / (q.b[3] / 2)) ** 2 <= 1 : true))) { hit = r.p.name; break; }
    }
    if (hit) count.set(hit, /** @type {number} */ (count.get(hit)) + 1); else open++;
  }
  return { planes: order.map((/** @type {any} */ p) => ({ name: p.name, depth: p.depth, share: /** @type {number} */ (count.get(p.name)) / (nx * ny) })), open: open / (nx * ny), first: B.first, size: B.size };
}

/**
 * What a plan that loads will still get wrong in the frame, one line each, every line starting with "PLAN: ". They
 * are advice on the composition, not faults of the file: `refkit plan` and `plan-check` print them after the
 * problems and they do not change the exit code. Lines: the share of the first view each plane shows (a plane
 * behind the play plane under 8 %, the sky and the play plane over 85 % together, no near plane or one outside
 * 10–20 %), a slab's cut face over 12 % of the frame, a fill whose ambient is close to black, a shape that is moved
 * by two rows, a figure under the height it reads at, and, for a scene larger than the frame, which named regions
 * the first view holds.
 * @param {any} plan a plan with no `invalid:` line @returns {string[]}
 */
export function planNotes(plan) {
  /** @type {string[]} */ const out = [];
  const note = (/** @type {string} */ t) => out.push(`PLAN: ${t}`), pc = (/** @type {number} */ v) => `${Math.round(v * 1000) / 10} %`;
  if (!plan || !Array.isArray(plan.size) || !Array.isArray(plan.planes) || !plan.planes.some((/** @type {any} */ p) => p && p.depth === 0) || !Array.isArray(plan.shapes)) return out;
  /** @type {ReturnType<typeof planShares>} */ let S;
  try { S = planShares(plan); } catch { return out; }
  const [W, H] = plan.size;
  const play = S.planes.find((p) => p.depth === 0 && p.name !== 'sky'), sky = S.planes.find((p) => p.name === 'sky');
  const behind = S.planes.filter((p) => p.depth > 0 && p.name !== 'sky'), near = S.planes.filter((p) => p.depth < 0);
  // ---- plane shares
  for (const p of behind) if (plan.shapes.some((/** @type {any} */ s) => s.plane === p.name) && p.share < PLAN_NOTE.behind) note(`plane "${p.name}" shows ${pc(p.share)} of the first view: a plane behind the play plane reads as depth from ${pc(PLAN_NOTE.behind)} up; give it more of the frame, or merge it into its neighbour (ref.mjs primitives 4)`);
  const openShare = (sky ? sky.share : 0) + S.open + (play ? play.share : 0);
  if (play && openShare > PLAN_NOTE.open) note(`the sky and the play plane hold ${pc(openShare)} of the first view (${pc(PLAN_NOTE.open)} at most): the planes behind the play plane show ${pc(behind.reduce((n, p) => n + p.share, 0))}, too little to read as depth; let them show more (ref.mjs primitives 4)`);
  const nearShare = near.reduce((n, p) => n + p.share, 0);
  if (!near.length || nearShare === 0) note(`no shape on a plane in front of the play plane: a near plane of ${pc(PLAN_NOTE.near[0])} to ${pc(PLAN_NOTE.near[1])} of the frame, in two or three tones with a broken edge, frames a view (a shape on plane "fore"; ref.mjs primitives 4)`);
  else if (nearShare < PLAN_NOTE.near[0] * 0.5 || nearShare > PLAN_NOTE.near[1] * 1.5) note(`the near plane shows ${pc(nearShare)} of the first view: ${pc(PLAN_NOTE.near[0])} to ${pc(PLAN_NOTE.near[1])} frames a view without hiding it (ref.mjs primitives 4)`);
  // ---- ground seen in section
  const [fx, fy, VW, VH] = S.first;
  // the share of the first view the slabs' boxes cover together (sampled: two slabs that overlap count once)
  const slabs = plan.shapes.map((/** @type {any} */ s) => (play && s.plane === play.name && s.material && s.material.cast === 'slab' ? planShapeBox(s.shape) : null)).filter(Boolean);
  let hit = 0;
  const nx = PLAN_NOTE.cells, ny = Math.max(8, Math.round((nx * VH) / VW));
  if (slabs.length) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const u = (fx + ((i + 0.5) / nx) * VW) / S.size[0], v = (fy + ((j + 0.5) / ny) * VH) / S.size[1];
    if (slabs.some((/** @type {any} */ b) => u >= b[0] && u < b[0] + b[2] && v >= b[1] && v < b[1] + b[3])) hit++;
  }
  const slab = hit / (nx * ny);
  if (slab > PLAN_NOTE.ground + 0.005) note(`ground seen in section (cast 'slab') holds ${pc(slab)} of the first view (${pc(PLAN_NOTE.ground)} at most as one face): a slab's face is in its own shade, so raise the ground line, or paint its face as strata (ref.mjs surfaces 8)`);
  // ---- the fill
  const fill = plan.light && plan.light.fill, hz = plan.light && plan.light.haze;
  if (fill && typeof fill.near === 'number') {
    const lin = (/** @type {number} */ v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)), amb = lin(fill.near);
    if (amb < PLAN_NOTE.ambient) note(`light.fill.near ${fill.near} is an ambient of ${amb.toFixed(3)}${hz && Number.isInteger(hz.color) ? ' on the haze colour\'s strongest channel' : ''}: fill is a TONE (how light the shade looks), not env.ambient, and under ${PLAN_NOTE.ambient} the shade is close to black; an ambient of .10 to .20 is a fill.near of 0.35 to 0.48 (ref.mjs light 3)`);
  }
  // ---- lamps and light sources
  (plan.light && Array.isArray(plan.light.lamps) ? plan.light.lamps : []).forEach((/** @type {any} */ l, /** @type {number} */ i) => {
    const on = typeof l.x === 'number' && typeof l.y === 'number' ? lampStandsOn(plan, l) : null, cast = on && on.material && on.material.cast;
    if (cast === 'form' || cast === 'slab') note(`lamp ${i + 1} stands on shape "${on.id}" (cast '${cast}'): a mass that casts shuts in a light that stands on it (a small hard pool, the face round it dark); cast 'none' lets the lamp light it, or move the lamp off the shape`);
  });
  for (const s of plan.shapes) {
    const e = s.material && s.material.emis;
    if (typeof e === 'number' && e > 0 && e < 2) note(`shape "${s.id}" has emis ${e}: emis is a byte, 0 to 255, and ${e} glows at nothing; a light's body is ${LIGHT_RANGE[0]} to ${LIGHT_RANGE[1]} (a shape with the role light and no emis gets ${LIGHT_EMIS})`);
  }
  // ---- motion: one shape moved by two rows
  /** @type {Map<string, string[]>} */ const ops = new Map();
  for (const m of plan.motion || []) { const l = ops.get(m.shape) || []; l.push(String(m.op)); ops.set(m.shape, l); }
  for (const [shape, l] of ops) if (l.length > 1 && new Set(l).size === l.length) note(`shape "${shape}" has ${l.length} motion rows (${l.join(', ')}): each becomes an operator of its own; keep them only when the shape does all of it`);
  // ---- figures
  for (const s of plan.shapes) {
    const b = s.figure === true ? planShapeBox(s.shape) : null;
    if (!b) continue;
    const h = Math.round(b[3] * (play && s.plane === play.name ? S.size[1] : H));
    if (h < 14) note(`figure "${s.id}" is ${h} px tall at ${W}x${H}: under 14 px a body plan has no room for its parts; draw it as a tiny figure (ref.mjs characters 0.5) or make it taller`);
    else if (h < 24) note(`figure "${s.id}" is ${h} px tall at ${W}x${H}: it reads as a body with no face (a face needs 24 px; a subject the frame is about, 40) (ref.mjs characters 1)`);
  }
  // ---- the first view of a scene larger than the frame
  if (S.size[0] > W || S.size[1] > H) {
    const where = `x ${fx}–${fx + VW}${S.size[1] > H ? `, y ${fy}–${fy + VH}` : ''} of a ${S.size[0]}x${S.size[1]} scene`;
    /** @type {string[]} */ const inView = [], outside = [];
    for (const r of plan.regions || []) {
      if (!r || !Array.isArray(r.box)) continue;
      const x0 = r.box[0] * S.size[0], y0 = r.box[1] * S.size[1], w = r.box[2] * S.size[0], h = r.box[3] * S.size[1];
      const ix = Math.max(0, Math.min(fx + VW, x0 + w) - Math.max(fx, x0)), iy = Math.max(0, Math.min(fy + VH, y0 + h) - Math.max(fy, y0));
      (ix * iy >= w * h * PLAN_NOTE.in ? inView : outside).push(r.name);
    }
    if (!Array.isArray(plan.start)) note(`the scene is larger than the frame and the plan has no start: the first view is taken at the left end, at the scene's foot (${where}); set start: [x, y], the point the first view is centred on`);
    if (outside.length) note(`the first view (${where}) holds ${inView.length} of ${inView.length + outside.length} named regions${inView.length ? ` (${inView.join(', ')})` : ''}; outside it: ${outside.join(', ')}. The first view holds the hero and the subjects the brief names: move them into it, or move start (ref.mjs formats 3)`);
  }
  return out;
}

export { validatePlan };
