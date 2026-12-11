// @ts-check
// paint/heap — IRREGULAR HEAPS: a soft mass built of overlapping lobes of clearly unequal size, shaded in BANDS THAT
// FOLLOW THE FORM. The generator behind heapMass and heapFloor({ form: 'heap' }) (paint/heapfloor.js), and a tool of
// its own for anything heaped: cloud, steam, smoke, snow drifts, foam, wool, foliage crowns, piles of sacks.
//
//   heapLobes(o)             the lobes of ONE mass standing on a base line: big lobes under an arch, smaller ones on
//                            their shoulders (a broken crest), a row along the base that joins them
//   heapRow(o)               one ROW of lobes standing on a line (a band of a floor of heaps): unequal widths and
//                            heights, small lobes in the cusps and on the shoulders, no two neighbours alike
//   paintHeap(pb, lobes, o)  rasterise lobes (the one that stands in front owns the px) and shade every px by the
//                            band its lobe's form puts it in: a lit crown, crescents, shade only in the valleys
//   lobeSpread(lobes, o)     how unlike the neighbouring lobes of a row are (a check for rule "no repeated silhouette")
//
// Why bands: a ball shaded by ring × sector facets (quantNormal) takes one tone per cell from the palette snap and
// reads as a low-poly mosaic on any lobe over ~40 px. Here a px takes the band that the light of a NOTIONAL key puts
// its lobe's normal in (surface.js bandIndex: a cap round the most lit point, crescents round it), and every band has
// ONE normal along the lobe's own axis, toward the light on the crown and turned away in the shade band. The engine's
// key then gives 4–5 flat tones that step down the form. Three more terms move a px between bands before the cut:
// where it sits in the whole mass (the side toward the light is lighter), how near it is to the base (the underside
// turns away), and a CREASE where another lobe stands in front on the lee side (shade in the valleys, nowhere else).
// Band borders wander by a slow noise, single px are cleaned away: no dither, no isolated px.
// Albedo is material only: `tones` = [shade, body, rim]; the rim tone on the top `rim` bands, the shade tone on the
// lowest `shade` bands, the body tone between. Baked, a pure function of the arguments and the seed: rigid.

import { hash2, valueNoise } from '../core/rng.js';
import { rampAt } from './tone.js';
import { ditherThreshold } from './dither.js';
import { bandShare, bandOf, bandTilt } from './surface.js';

/** @typedef {import('../gfx/pixelbuf.js').PixelBuf} PixelBuf */

/** floats per lobe: cx, cy, rx, ry, group (front order: a higher group covers a lower one), bias (px it stands in
 *  front inside its group), ax, ay (its axis: unit direction its crown faces; 0, 0 = the painter's light), set (index
 *  of its tone set), tier (0 = main lobe, 1 = on a shoulder / in a cusp, 2 = base row) */
export const LOBE = 10;

const nb = (/** @type {number} */ v) => Math.round((v < -1 ? -1 : v > 1 ? 1 : v) * 127 + 128);
/** a size factor in 0..1 that is never near the one before it (`prev`; −1 = none): neighbours differ by ≥ `gap` */
function unlike(/** @type {number} */ h, /** @type {number} */ prev, /** @type {number} */ gap) {
  if (prev < 0 || Math.abs(h - prev) >= gap) return h;
  const up = prev + gap + h * (1 - gap), q = up > 1 ? prev - gap - h * (prev - gap) : up;
  return q < 0 ? Math.min(1, prev + gap) : q;
}
/** append one lobe */
function push(/** @type {number[]} */ out, /** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ rx, /** @type {number} */ ry,
  /** @type {number} */ group, /** @type {number} */ bias, /** @type {number} */ set, /** @type {number} */ tier) {
  out.push(cx, cy, Math.max(1.5, rx), Math.max(1.5, ry), group, bias, 0, 0, set, tier);
}

/**
 * The lobes of ONE HEAPED MASS standing on a level base: (x, y) = the middle of its base line, w its width, h its
 * height. Three kinds of lobe, back to front:
 *   bumps   small and middling lobes round the upper rim of every big lobe, BEHIND it: only what stands out past the
 *           big lobe shows, so the outline is a broken line of big and small arcs and the inside stays calm
 *   big     a few lobes of clearly unequal size under an arch (taller in the middle, leaned by `lean`): the mass
 *   base    a row along the base, in front, that overlaps from end to end (one piece however the others fall)
 * Every lobe gets an AXIS (where its crown sits and what its bands face): the painter's light, turned `spread` of the
 * way toward the lobe's own side of the mass when asked (0: one light for all — the mass-wide term of paintHeap gives
 * the mass its light side; > 0 lights the outer lobes a little from their own side, a softer, rounder mass).
 * @param {{ x: number, y: number, w: number, h: number, lobes?: number, lean?: number, crest?: number, spread?: number,
 *   light?: ArrayLike<number>, unequal?: number, seed?: number }} o
 *   lobes big lobes (w / (0.55 h), 2 … 12) · lean −1..1 (0) · crest bumps per big lobe (4.5) · spread 0..1 (0) ·
 *   light direction TOWARD the key ([-0.5, -1]) · unequal 0..0.6 least difference between neighbours' sizes (0.3)
 * @returns {Float32Array} LOBE floats per lobe (group 0 = bumps, 1 = big, 2 = base)
 */
export function heapLobes(o) {
  const seed = o.seed ?? 0, w = o.w, h = o.h, X = o.x, Y = o.y, lean = o.lean ?? 0, gap = o.unequal ?? 0.3;
  const nBig = Math.max(2, Math.min(12, Math.round(o.lobes ?? w / (h * 0.55)))), crest = o.crest ?? 4.5, spread = o.spread ?? 0;
  const li = o.light ?? [-0.5, -1], ll = Math.hypot(li[0], li[1]) || 1, lx = li[0] / ll, ly = li[1] / ll;
  const arch = (/** @type {number} */ u) => { const q = Math.min(1, Math.max(0, u + lean * 0.25 * Math.sin(Math.PI * u))); return Math.pow(Math.sin(Math.PI * q), 0.7); };
  /** @type {number[]} */ const out = [];
  const x0 = X - w / 2, K = 1.13;                                             // K: room for the outline's own wobble
  // big lobes: a walk across the width, each step as long as the two radii ask for; then fitted to the width
  const R = new Float32Array(nBig), U = new Float32Array(nBig);
  let prev = -1, acc = 0, top = 0;
  for (let k = 0; k < nBig; k++) {
    const q = unlike(hash2(k, 2, seed), prev, gap); prev = q;
    R[k] = 0.2 + 0.3 * q;
    acc += k ? (R[k - 1] + R[k]) * (0.6 + 0.25 * hash2(k, 1, seed)) : R[k];
    U[k] = acc;
  }
  acc += R[nBig - 1];
  for (let k = 0; k < nBig; k++) { U[k] /= acc; if (arch(U[k]) * R[k] > arch(U[top]) * R[top]) top = k; }
  for (let k = 0; k < nBig; k++) {
    const e = arch(U[k]), ry = Math.min(h / 2 / K, Math.max(3, h * R[k] * (0.55 + 0.45 * e))), rx = Math.min(w / 2 / K, ry * (1.15 + 0.3 * hash2(k, 4, seed)));
    const lift = k === top ? h - ry * K : ry * 0.45 + e * Math.max(0, h - ry * 1.6) * (0.3 + 0.6 * hash2(k, 3, seed));
    const cx = Math.min(X + w / 2 - rx * K, Math.max(x0 + rx * K, x0 + U[k] * w)), cy = Y - Math.min(h - ry * K, lift);
    // the bumps round its upper rim, behind it: unequal, some of them half its size
    const nc = Math.floor(crest + hash2(k, 5, seed));
    let pq = -1;
    for (let j = 0; j < nc; j++) {
      const a = -Math.PI * (0.06 + 0.88 * ((j + 0.15 + 0.7 * hash2(k, 8 + j, seed)) / nc));
      const q = unlike(hash2(k, 20 + j, seed), pq, gap); pq = q;
      const sry = Math.max(2.5, ry * (0.24 + 0.34 * q)), srx = sry * (1.05 + 0.4 * hash2(k, 30 + j, seed)), rr = 0.86 + 0.2 * hash2(k, 40 + j, seed);
      const scx = Math.min(X + w / 2 - srx * K, Math.max(x0 + srx * K, cx + Math.cos(a) * rx * rr));
      const scy = Math.max(Y - h + sry * K, Math.min(Y - sry * 0.3, cy + Math.sin(a) * ry * rr));
      push(out, scx, scy, srx, sry, 0, 0, 0, 1);
    }
    push(out, cx, cy, rx, ry, 1, 0, 0, 0);
  }
  // the base row: unequal, overlapping from end to end, in front
  let bx = x0, i = 0; prev = -1;
  while (bx < X + w / 2 - 1 && i < 64) {
    const q = unlike(hash2(i, 50, seed), prev, gap); prev = q;
    const ry = Math.max(3, h * (0.13 + 0.15 * q) * (0.6 + 0.4 * arch(Math.min(1, Math.max(0, (bx - x0) / w)))));
    const rx = Math.min(w / 2 / K, Math.max(ry * (1.4 + 0.6 * hash2(i, 51, seed)), 4));
    const cx = Math.min(X + w / 2 - rx * K, Math.max(x0 + rx * K, bx + rx * 0.8));
    push(out, cx, Y - ry * 0.3, rx, ry, 2, 0, 0, 2);
    bx = cx + rx * (0.55 + 0.25 * hash2(i, 52, seed)); i++;
  }
  // axes: the light, turned toward where the lobe sits in the mass (never past a quarter turn from the light)
  const L = new Float32Array(out);
  for (let k = 0; k < L.length; k += LOBE) {
    const ox = (L[k] - X) / (w / 2), oy = Math.min(-0.25, (L[k + 1] - Y) / h - 0.2), ol = Math.hypot(ox, oy) || 1;
    let ax = lx * (1 - spread) + (ox / ol) * spread, ay = ly * (1 - spread) + (oy / ol) * spread, al = Math.hypot(ax, ay) || 1;
    ax /= al; ay /= al;
    if (ax * lx + ay * ly < 0.3) { ax += lx * 0.6; ay += ly * 0.6; al = Math.hypot(ax, ay) || 1; ax /= al; ay /= al; }
    L[k + 6] = ax; L[k + 7] = ay;
  }
  return L;
}

/**
 * One ROW of lobes standing on the line y from x0 to x1: a band of a floor of heaps seen from above, a hedge, a bank of
 * foam. Main lobes `width` px wide ([min, max]: drawn over the whole range, and a lobe is never within `unequal` of its
 * neighbour's size) that overlap their neighbours, their crests `rise` px ([min, max]) over the line; in the cusps
 * between them and on their shoulders stand smaller lobes (`crest` per main lobe), so the top edge is a broken line
 * of big and small arcs, never a comb of equal scallops. Each lobe is a wide dome whose centre lies under its crest:
 * the row is solid from its crests down past the line.
 * @param {{ x0: number, x1: number, y: number, width: ArrayLike<number>, rise: ArrayLike<number>, crest?: number, cusp?: number,
 *   unequal?: number, wander?: number, group?: number, set?: number | ((cx: number, cy: number, k: number) => number),
 *   inset?: boolean, seed?: number, out?: number[] }} o
 *   crest 1.2 · cusp share of the cusps with a small lobe (0.75) · unequal 0.3 · wander px the lobes' feet leave the line up / down (20 % of the mean rise) · group front
 *   order (0) · set tone set of the lobes, or a function per lobe (0) · inset: the lobes stay between x0 and x1 (false:
 *   the row runs past both ends, for a floor) · out: append to this list
 * @returns {number[]} LOBE floats per lobe (o.out when given)
 */
export function heapRow(o) {
  const seed = o.seed ?? 0, out = o.out ?? [], gap = o.unequal ?? 0.3, crest = o.crest ?? 1.2, group = o.group ?? 0, cusp = o.cusp ?? 0.75;
  const w0 = Math.max(3, o.width[0]), w1 = Math.max(w0, o.width[1]), r0 = Math.max(1, o.rise[0]), r1 = Math.max(r0, o.rise[1]);
  const wander = o.wander ?? (r0 + r1) * 0.1, setOf = o.set ?? 0;
  const set = (/** @type {number} */ cx, /** @type {number} */ cy, /** @type {number} */ k) => (typeof setOf === 'function' ? setOf(cx, cy, k) : setOf);
  const inset = !!o.inset;
  let x = inset ? o.x0 : o.x0 - w1 * 0.5 * hash2(0, 1, seed), k = 0, prev = -1, pcx = 0, ptop = 0, prx = 0;
  while ((inset ? x < o.x1 - 2 || k === 0 : x < o.x1 + w1 * 0.25) && k < 4096) {
    // sizes skewed toward the small end (many middling lobes, a few big ones), and unlike the neighbour's
    const q = unlike(Math.pow(hash2(k, 2, seed), 1.5), prev, gap); prev = q;
    let wd = w0 + (w1 - w0) * q;
    if (inset) wd = Math.max(Math.min(w0, o.x1 - o.x0), Math.min(wd, (o.x1 - x) / 1.12));
    const rx = wd * 0.5 * 1.12, rise = r0 + (r1 - r0) * Math.min(1, q * 0.75 + 0.5 * hash2(k, 3, seed));
    const ry = Math.max(rise * 1.5, rx * (0.42 + 0.2 * hash2(k, 4, seed))), cx = x + wd * 0.5;
    const foot = o.y + (hash2(k, 5, seed) - 0.5) * 2 * wander, cy = foot - rise + ry, top = cy - ry;
    const s = set(cx, cy, k);
    push(out, cx, cy, rx, ry, group, 0, s, 0);
    // a small lobe in the cusp between this lobe and the one before it, a little lower than both
    if (k > 0 && hash2(k, 6, seed) < cusp) {
      const jx = (pcx + prx + cx - rx) / 2, f = 0.3 + 0.3 * hash2(k, 7, seed), m = Math.min(prx, rx);
      const srx = Math.max(2.5, m * f * 1.3), sry = Math.max(2, srx * (0.6 + 0.25 * hash2(k, 8, seed)));
      const stop = Math.max(top, ptop) + (0.15 + 0.5 * hash2(k, 9, seed)) * Math.min(r1, rise);
      push(out, jx, stop + sry, srx, sry, group, m * 0.3, s, 1);
    }
    // the broken crest: small lobes on the shoulders of a lobe that is big enough to carry them
    const nc = wd >= 18 ? Math.floor(crest + hash2(k, 10, seed)) : 0;
    for (let j = 0; j < nc; j++) {
      const side = (hash2(k, 11 + j, seed) < 0.5 ? -1 : 1) * (j ? -1 : 1), u = side * (0.3 + 0.45 * hash2(k, 13 + j, seed));
      const f = 0.22 + 0.24 * hash2(k, 15 + j, seed), srx = Math.max(2.5, rx * f), sry = Math.max(2, srx * (0.65 + 0.3 * hash2(k, 17 + j, seed)));
      const edge = cy - ry * Math.sqrt(Math.max(0, 1 - u * u));                  // the big lobe's top edge at this place
      push(out, cx + u * rx, edge + sry * (0.35 + 0.5 * hash2(k, 19 + j, seed)), srx, sry, group, ry * 0.3, s, 1);
    }
    pcx = cx; ptop = top; prx = rx;
    x += wd * (0.62 + 0.3 * hash2(k, 21, seed));                                 // neighbours overlap by 8–38 %
    k++;
  }
  return out;
}

/**
 * How unlike the neighbouring MAIN lobes of a row are: sorts the tier-0 lobes of `group` by x and compares each with
 * the next one. `alike` = pairs whose width AND height are both within `tol` of each other (the mechanical look);
 * `ratio` = widest / narrowest. A natural row has alike = 0 and ratio ≥ 2.
 * @param {ArrayLike<number>} lobes @param {{ group?: number, tol?: number }} [o] group 0 · tol 0.12
 * @returns {{ n: number, alike: number, ratio: number, minW: number, maxW: number }}
 */
export function lobeSpread(lobes, o = {}) {
  const g = o.group ?? 0, tol = o.tol ?? 0.12;
  /** @type {number[]} */ const ix = [];
  for (let k = 0; k < lobes.length; k += LOBE) if (lobes[k + 9] === 0 && lobes[k + 4] === g) ix.push(k);
  ix.sort((a, b) => lobes[a] - lobes[b]);
  let alike = 0, minW = Infinity, maxW = 0;
  for (let i = 0; i < ix.length; i++) {
    const a = ix[i], wa = lobes[a + 2], ha = lobes[a + 3];
    minW = Math.min(minW, wa * 2); maxW = Math.max(maxW, wa * 2);
    if (i + 1 < ix.length) {
      const b = ix[i + 1], wb = lobes[b + 2], hb = lobes[b + 3];
      if (Math.abs(wa - wb) <= tol * Math.max(wa, wb) && Math.abs(ha - hb) <= tol * Math.max(ha, hb)) alike++;
    }
  }
  return { n: ix.length, alike, ratio: ix.length ? maxW / minW : 0, minW: ix.length ? minW : 0, maxW };
}

/**
 * @typedef {{ count: number, bands: Uint32Array, normals: number, x0: number, y0: number, x1: number, y1: number }} HeapStats
 *   count px written · bands px per band (0 = crown) · normals px whose normal is not flat · the px box written
 */

/**
 * RASTERISE AND SHADE lobes into a PixelBuf (see the header). The px of the rect `clip` that a lobe covers belong to
 * the lobe that stands in front there (a higher `group` covers a lower one; inside a group the lobe that stands
 * higher at that px, plus its bias). `solid`: 'column' fills every hole under the top edge of each column down to the
 * base ('base' = a level line with a 1–2 px ragged lift: one mass on a base), 'group' fills under each group down to
 * the next one (rows of a floor: no hole between two bands), 'none' paints the lobes only.
 * @param {PixelBuf} pb the brush's z / occ / emis are used; the brush normal is as it was on return
 * @param {ArrayLike<number>} lobes LOBE floats per lobe (heapLobes / heapRow)
 * @param {{ tones: ArrayLike<number>, sets?: ReadonlyArray<ArrayLike<number>> | null, clip: ArrayLike<number>, light?: ArrayLike<number>,
 *   depth?: number, steps?: number, tilt?: ArrayLike<number>, rim?: number, shade?: number, mass?: number, under?: number,
 *   base?: number, crease?: number, creaseDepth?: number, wobble?: number, solid?: 'column'|'group'|'none', ragged?: number,
 *   belly?: number, dither?: number, sparkle?: number, outline?: number, own?: number, topEdge?: number, seed?: number }} o
 *   tones [shade, body, rim, sparkle?] · sets: tone sets by a lobe's `set` (sets[0] defaults to tones) · clip [x0, y0, x1,
 *   y1] px, x1 / y1 excluded · light direction TOWARD the key ([-0.5, -1]) · depth 0.5 (bandIndex az) · steps bands (5) ·
 *   tilt signed normal length per band (bandTilt(steps)) · rim top bands in the rim tone (1; 0 = none) · shade lowest
 *   bands in the shade tone (0) · mass 0..1 how much a px's place in the whole mass moves its band (0.3) · under px over
 *   `base` that turn under (0) · base the base row (clip's y1) · crease 0..1 the share of what shows of a lobe, over the
 *   lobe that stands in front of it lower down, that falls toward the shade (0.5: the valley) · creaseDepth how far (0.5) · wobble of the band borders (0.05) · solid ('column') · ragged px of the
 *   base's lift (2.5; 'column') · own 0..1 how far down the bands a lobe's own lee edge reaches (0.8: the last band is
 *   left to the creases and the underside, so the shade tone sits in the valleys only; 1 = a full shade crescent) ·
 *   topEdge px along the top of the silhouette that never fall under the upper-middle band (0: the top edge faces up) · belly: rows from here down take the shade tone as material through a `dither` px seam
 *   (off) · sparkle share of crown tops with a 2 px dash in tones[3] (0) · outline 0..0.2 how far the lobes' outlines
 *   leave an ellipse (0.07)
 * @returns {HeapStats}
 */
export function paintHeap(pb, lobes, o) {
  const tones = o.tones, sets = o.sets ?? null, seed = o.seed ?? 0;
  const cx0 = Math.max(0, Math.floor(o.clip[0])), cy0 = Math.max(0, Math.floor(o.clip[1])), cx1 = Math.min(pb.w, Math.ceil(o.clip[2])), cy1 = Math.min(pb.h, Math.ceil(o.clip[3]));
  const W = cx1 - cx0, H = cy1 - cy0, steps = Math.max(3, Math.min(6, Math.round(o.steps ?? 5))), tilt = o.tilt ?? bandTilt(steps);
  const stats = { count: 0, bands: new Uint32Array(steps), normals: 0, x0: 0, y0: 0, x1: -1, y1: -1 };
  if (W <= 0 || H <= 0) return stats;
  const li = o.light ?? [-0.5, -1], ll = Math.hypot(li[0], li[1]) || 1, lx = li[0] / ll, ly = li[1] / ll, az = o.depth ?? 0.5;
  const rimB = Math.max(0, Math.round(o.rim ?? 1)), shadeB = Math.max(0, Math.round(o.shade ?? 0)), massK = Math.min(1, Math.max(0, o.mass ?? 0.3));
  const base = o.base ?? cy1, under = o.under ?? 0, creaseK = Math.min(1, Math.max(0, o.crease ?? 0.5)), creaseD = o.creaseDepth ?? 0.5;
  const wob = o.wobble ?? 0.05, solid = o.solid ?? 'column', ragged = o.ragged ?? 2.5, wig = Math.min(0.2, Math.max(0, o.outline ?? 0.07));
  const belly = o.belly ?? Infinity, dw = o.dither ?? 2, sparkle = o.sparkle ?? 0, N = (lobes.length / LOBE) | 0;
  // 1. who owns each px: the lobe that stands in front; its ball coordinates there
  const owner = new Int32Array(W * H).fill(-1), key = new Float32Array(W * H).fill(-Infinity);
  const bxs = new Int8Array(W * H), bys = new Int8Array(W * H);
  let mx0 = Infinity, mx1 = -Infinity, my0 = Infinity, my1 = -Infinity;
  for (let k = 0; k < N; k++) {
    const q = k * LOBE, cx = lobes[q], cy = lobes[q + 1], rx = lobes[q + 2], ry = lobes[q + 3], g = lobes[q + 4], bias = lobes[q + 5];
    const p1 = hash2(k, 31, seed) * 6.283, p2 = hash2(k, 32, seed) * 6.283, m = 1 + wig * 1.6;
    const ax0 = Math.max(cx0, Math.floor(cx - rx * m)), ax1 = Math.min(cx1 - 1, Math.ceil(cx + rx * m));
    const ay0 = Math.max(cy0, Math.floor(cy - ry * m)), ay1 = Math.min(cy1 - 1, Math.ceil(cy + ry * m));
    for (let py = ay0; py <= ay1; py++) for (let px = ax0; px <= ax1; px++) {
      let dx = (px + 0.5 - cx) / rx, dy = (py + 0.5 - cy) / ry;
      if (wig > 0) { const a = Math.atan2(dy, dx), f = 1 + wig * Math.sin(3 * a + p1) + wig * 0.6 * Math.sin(5 * a + p2); dx /= f; dy /= f; }
      const d2 = dx * dx + dy * dy;
      if (d2 >= 1) continue;
      const i = (py - cy0) * W + px - cx0, kk = g * 1e5 + ry * Math.sqrt(1 - d2) + bias;
      if (kk <= key[i]) continue;
      key[i] = kk; owner[i] = k; bxs[i] = Math.round(dx * 127); bys[i] = Math.round(dy * 127);
    }
    if (cx - rx < mx0) mx0 = cx - rx; if (cx + rx > mx1) mx1 = cx + rx; if (cy - ry < my0) my0 = cy - ry; if (cy + ry > my1) my1 = cy + ry;
  }
  // 2. holes: inside one mass ('column'), or under each row down to the next (rows of a floor: 'group').
  const baseAt = new Int32Array(W);
  for (let i = 0; i < W; i++) baseAt[i] = solid === 'column' ? Math.min(cy1, Math.round(base) - ((valueNoise((cx0 + i) * 0.07, 3.1, seed) * ragged) | 0)) : cy1;
  //    'column': only TRUE holes (empty px that the outside cannot reach from the top or the sides): the hollow under
  //    an overhang at the flank stays open, a notch that opens only onto the base is closed (a level base).
  //    A filled px goes on as the lobe above it (its underside carried down), so a hole is never a flat block.
  const carry = (/** @type {number} */ p) => { owner[p] = owner[p - W]; bxs[p] = bxs[p - W]; bys[p] = bys[p - W]; };
  if (solid === 'group') {
    for (let i = 0; i < W; i++) for (let j = 1; j < H; j++) { const p = j * W + i; if (owner[p] < 0 && owner[p - W] >= 0) carry(p); }
  } else if (solid === 'column') {
    const out = new Uint8Array(W * H), Q = new Int32Array(W * H);
    let qh = 0, qt = 0;
    const seedPx = (/** @type {number} */ i, /** @type {number} */ j) => { const p = j * W + i; if (owner[p] < 0 && !out[p] && cy0 + j < baseAt[i]) { out[p] = 1; Q[qt++] = p; } };
    for (let i = 0; i < W; i++) seedPx(i, 0);
    for (let j = 0; j < H; j++) { seedPx(0, j); seedPx(W - 1, j); }
    while (qh < qt) {
      const p = Q[qh++], i = p % W, j = (p / W) | 0;
      if (i > 0) seedPx(i - 1, j); if (i < W - 1) seedPx(i + 1, j); if (j > 0) seedPx(i, j - 1); if (j < H - 1) seedPx(i, j + 1);
    }
    for (let i = 0; i < W; i++) for (let j = 1; j < H && cy0 + j < baseAt[i]; j++) { const p = j * W + i; if (owner[p] < 0 && !out[p] && owner[p - W] >= 0) carry(p); }
  }
  for (let i = 0; i < W; i++) for (let j = Math.max(0, baseAt[i] - cy0); j < H; j++) owner[j * W + i] = -1;
  // 3. the band of every px
  const band = new Int8Array(W * H).fill(-1), mcx = (mx0 + mx1) / 2, mcy = (my0 + Math.min(my1, base)) / 2;
  const mr = Math.max(1, (Math.abs(lx) * (mx1 - mx0) + Math.abs(ly) * (Math.min(my1, base) - my0)) / 2);
  const mid = steps >> 1, ownK = o.own ?? 0.8, topEdge = Math.max(0, Math.round(o.topEdge ?? 0));
  /** is px p2 another LOBE, of the same row as lobe `k` or of a row in front of it? */
  const inFront = (/** @type {number} */ p2, /** @type {number} */ k) => { const o2 = owner[p2]; return o2 >= 0 && o2 !== k && lobes[o2 * LOBE + 4] >= lobes[k * LOBE + 4]; };
  // the VALLEY: where a lobe goes on under another that stands in front of it lower down, the lower part of what shows
  // of it (the share `crease` of the way from its own top edge to the front lobe's) falls toward the shade, most at
  // the contact. Column by column, in runs of one owner: the shade follows the front lobe's crest, never a straight row.
  const val = new Uint8Array(W * H);
  if (creaseK > 0) for (let i = 0; i < W; i++) {
    for (let j = 0; j < H;) {
      const k = owner[j * W + i];
      let j1 = j;
      while (j1 + 1 < H && owner[(j1 + 1) * W + i] === k) j1++;
      if (k >= 0 && j1 + 1 < H && cy0 + j1 + 1 < baseAt[i] && inFront((j1 + 1) * W + i, k)) {
        let top = j;
        { const q = k * LOBE, dx = (cx0 + i + 0.5 - lobes[q]) / lobes[q + 2]; top = Math.min(j1, Math.max(j - 400, Math.round(lobes[q + 1] - lobes[q + 3] * Math.sqrt(Math.max(0, 1 - dx * dx)) - cy0))); }
        const reach = Math.max(2, (j1 + 1 - top) * creaseK);
        for (let jj = Math.max(j, Math.ceil(j1 + 1 - reach)); jj <= j1; jj++) val[jj * W + i] = Math.round(255 * Math.pow(1 - (j1 - jj) / reach, 1.3));
      }
      j = j1 + 1;
    }
  }
  // … and it does not jump from one column to the next: smoothed along the row, inside one lobe
  if (creaseK > 0) {
    const row = new Uint8Array(W);
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) row[i] = val[j * W + i];
      for (let i = 0; i < W; i++) {
        const k = owner[j * W + i];
        if (k < 0) continue;
        let t = 0, n = 0;
        for (let d = -3; d <= 3; d++) if (i + d >= 0 && i + d < W && owner[j * W + i + d] === k) { t += row[i + d]; n++; }
        val[j * W + i] = Math.round(t / n);
      }
    }
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = j * W + i, k = owner[p];
    if (k === -1) continue;
    const px = cx0 + i, py = cy0 + j;
    let add = wob ? (valueNoise(px * 0.11, py * 0.11, seed + 7) - 0.5) * 2 * wob : 0;
    if (under > 0 && py > baseAt[i] - under) add += 0.55 * (py - (baseAt[i] - under)) / under;
    if (val[p] > 0) add += creaseD * val[p] / 255;
    const share = massK ? 0.5 - 0.5 * Math.max(-1, Math.min(1, ((px - mcx) * lx + (py - mcy) * ly) / mr)) : 0;
    const q = k * LOBE, small = lobes[q + 3] < 6, own = lobes[q + 6] || lobes[q + 7];
    add += (hash2(k, 33, seed) - 0.5) * 0.06;
    const sl = bandShare(bxs[p] / 127, bys[p] / 127, own ? lobes[q + 6] : lx, own ? lobes[q + 7] : ly, az) * ownK;
    let lv = bandOf(sl * (1 - massK) + share * massK + add, small ? 3 : steps);
    if (small) lv = lv === 0 ? 0 : lv === 1 ? mid : steps - 2;                                      // a tiny lobe: no shade speck
    band[p] = lv;
  }
  // the top edge of the silhouette faces up: its first rows are never under the upper-middle band
  if (topEdge > 0 && mid >= 1) for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) {
    const p = j * W + i;
    if (band[p] < 0 || (j > 0 && band[p - W] >= 0)) continue;
    for (let d = 0; d < topEdge && j + d < H && owner[p + d * W] === owner[p]; d++) if (band[p + d * W] > mid - 1) band[p + d * W] = mid - 1;
  }
  // 4. no single px of a band alone among its neighbours (two passes: a lone px, then a lone pair's rest)
  for (let pass = 0; pass < 2; pass++) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = j * W + i, b = band[p];
    if (b < 0) continue;
    const l = i > 0 ? band[p - 1] : -1, r = i < W - 1 ? band[p + 1] : -1, u = j > 0 ? band[p - W] : -1, d = j < H - 1 ? band[p + W] : -1;
    if (l >= 0 && l === r && b !== l && pass === 0) { band[p] = l; continue; }                        // a 1 px upright streak
    if (b === l || b === r || b === u || b === d) continue;
    band[p] = u >= 0 ? u : l >= 0 ? l : r >= 0 ? r : d >= 0 ? d : b;
  }
  // 5. paint
  const nx0 = pb.nx, ny0 = pb.ny;
  let bx0 = Infinity, bx1 = -1, by0 = Infinity, by1 = -1;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = j * W + i, lv = band[p];
    if (lv < 0) continue;
    const k = owner[p], px = cx0 + i, py = cy0 + j, q = k >= 0 ? k * LOBE : -1;
    const T = sets && q >= 0 ? sets[lobes[q + 8] | 0] ?? tones : tones;
    const ax = q >= 0 && (lobes[q + 6] || lobes[q + 7]) ? lobes[q + 6] : lx, ay = q >= 0 && (lobes[q + 6] || lobes[q + 7]) ? lobes[q + 7] : ly, t = tilt[lv] ?? 0;
    let c = lv < rimB ? rampAt(T, 2) : lv >= steps - shadeB ? rampAt(T, 0) : rampAt(T, 1);
    if (sparkle > 0 && lv === 0 && T.length > 3 && (j === 0 || band[p - W] < 0 || owner[p - W] !== k) && hash2(px >> 1, py, seed + 9) < sparkle) c = rampAt(T, 3);
    if (py >= belly - dw) {
      const f = dw > 0 ? (py - belly) / dw + 0.5 : py >= belly ? 1 : 0;
      if (f >= 1 || (f > 0 && f > ditherThreshold(px, py))) c = rampAt(T, 0);
    }
    pb.nx = nb(ax * t); pb.ny = nb(ay * t); pb.put(px, py, c);
    stats.count++; stats.bands[lv]++;
    if (pb.nx !== 128 || pb.ny !== 128) stats.normals++;
    if (px < bx0) bx0 = px; if (px > bx1) bx1 = px; if (py < by0) by0 = py; if (py > by1) by1 = py;
  }
  pb.nx = nx0; pb.ny = ny0;
  if (stats.count) { stats.x0 = bx0; stats.y0 = by0; stats.x1 = bx1; stats.y1 = by1; }
  return stats;
}
