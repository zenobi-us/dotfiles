// @ts-check
// paint/form-likeness — HOW ALIKE ARE TWO PAINTED THINGS, as whole things: their silhouettes and what is inside them.
// A check that compares one-colour regions never sees that the same object was stamped six times; this one does.
//
//   const a = regionSign(layer, [x0, y0, w, h]);          // a signature: the thing normalised to a small grid
//   const b = regionSign(layer, otherBox);
//   signLikeness(a, b)  →  { shape, inner, all, flipped }  // each 0..1; all ≥ LIKENESS_TWIN = the same thing twice
//   regionLikeness(srcA, boxA, srcB, boxB)                 // both steps at once
//   likenessTable(signs) → { n, twins, mean, worst }       // every pair of a set of things
//
// The source is a PixelBuf (its filled px, optionally a depth range) or an RGBA image { width, height, data } (px that
// are not `bg` and not transparent), cut by a box or a Shape. Both things are fitted to their own bounding box and
// averaged on a g × g grid, so the measure does not depend on where they are, how big they are or what the frame is;
// a mirrored copy is a copy. Texture noise below a grid cell averages out: two instances that differ only in speckle
// are still twins, which is what the eye says too.

/** @typedef {{ g: number, occ: Float32Array, tone: Float32Array, aspect: number, area: number, range: number, w: number, h: number }} RegionSign */

/** at or above this `all`, two things read as the same thing drawn twice */
export const LIKENESS_TWIN = 0.88;

/**
 * The signature of a painted thing.
 * @param {any} src a PixelBuf, or an image { width, height, data: RGBA }
 * @param {ArrayLike<number> | import('./form-shape.js').Shape | null} [box] [x, y, w, h] px, or a Shape (its mask cuts the thing out); default: everything
 * @param {{ grid?: number, zMin?: number, zMax?: number, bg?: number | null }} [o] grid cells per side (16) · zMin /
 *   zMax (a PixelBuf: only this depth range, z not bytes) · bg (an image: this 0xRRGGBB colour is empty)
 * @returns {RegionSign}
 */
export function regionSign(src, box, o = {}) {
  const g = Math.max(4, o.grid ?? 16), isBuf = src.aux !== undefined, SW = isBuf ? src.w : src.width, SH = isBuf ? src.h : src.height;
  const rgba = isBuf ? src.albedo : src.data, aux = isBuf ? src.aux : null;
  const shape = box && /** @type {any} */ (box).m ? /** @type {import('./form-shape.js').Shape} */ (box) : null;
  const B = shape ? [shape.x, shape.y, shape.w, shape.h] : box ? /** @type {ArrayLike<number>} */ (box) : [0, 0, SW, SH];
  const x0 = Math.max(0, Math.round(B[0])), y0 = Math.max(0, Math.round(B[1])), x1 = Math.min(SW, Math.round(B[0] + B[2])), y1 = Math.min(SH, Math.round(B[1] + B[3]));
  const z0 = o.zMin === undefined ? 1 : Math.max(1, Math.round(o.zMin * 255)), z1 = o.zMax === undefined ? 255 : Math.min(255, Math.round(o.zMax * 255));
  const bg = o.bg ?? null;
  const inside = (/** @type {number} */ x, /** @type {number} */ y) => {
    if (shape && !shape.m[(y - shape.y) * shape.w + (x - shape.x)]) return false;
    const i = (y * SW + x) * 4;
    if (aux) { const z = aux[i]; return z !== 0 && z >= z0 && z <= z1; }
    if (rgba[i + 3] === 0) return false;
    return bg === null || ((rgba[i] << 16) | (rgba[i + 1] << 8) | rgba[i + 2]) !== bg;
  };
  let bx0 = x1, by0 = y1, bx1 = -1, by1 = -1, area = 0;
  const hist = new Uint32Array(256);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    if (!inside(x, y)) continue;
    if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
    const i = (y * SW + x) * 4;
    hist[Math.round(0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2])]++; area++;
  }
  const occ = new Float32Array(g * g), tone = new Float32Array(g * g).fill(0.5);
  if (!area) return { g, occ, tone, aspect: 1, area: 0, range: 0, w: 0, h: 0 };
  let lo = 0, hi = 255, acc = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= area * 0.05) { lo = v; break; } }
  acc = 0;
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= area * 0.05) { hi = v; break; } }
  const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1, cnt = new Float32Array(g * g), all = new Float32Array(g * g), sum = new Float32Array(g * g);
  for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) {
    const c = Math.min(g - 1, Math.floor(((y - by0 + 0.5) / bh) * g)) * g + Math.min(g - 1, Math.floor(((x - bx0 + 0.5) / bw) * g));
    all[c]++;
    if (!inside(x, y)) continue;
    const i = (y * SW + x) * 4;
    cnt[c]++; sum[c] += 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2];
  }
  // a thing smaller than the grid leaves cells with no px of their own: they take the nearest sampled cell
  for (let c = 0; c < g * g; c++) {
    if (!all[c]) {
      const cy = Math.floor(c / g), cx = c % g;
      const sx = Math.min(bx1, bx0 + Math.floor(((cx + 0.5) / g) * bw)), sy = Math.min(by1, by0 + Math.floor(((cy + 0.5) / g) * bh));
      const i = (sy * SW + sx) * 4, on = inside(sx, sy);
      occ[c] = on ? 1 : 0;
      if (on) tone[c] = hi - lo < 4 ? 0.5 : Math.max(0, Math.min(1, (0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2] - lo) / (hi - lo)));
      continue;
    }
    occ[c] = cnt[c] / all[c];
    if (cnt[c]) tone[c] = hi - lo < 4 ? 0.5 : Math.max(0, Math.min(1, (sum[c] / cnt[c] - lo) / (hi - lo)));
  }
  return { g, occ, tone, aspect: bw / bh, area, range: (hi - lo) / 255, w: bw, h: bh };
}

/** @param {RegionSign} a @param {RegionSign} b @param {boolean} flip */
function likeOne(a, b, flip) {
  const g = a.g;
  let inter = 0, uni = 0, dt = 0, nb = 0;
  for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) {
    const i = y * g + x, j = y * g + (flip ? g - 1 - x : x), oa = a.occ[i], ob = b.occ[j];
    inter += Math.min(oa, ob); uni += Math.max(oa, ob);
    if (oa > 0.5 && ob > 0.5) { dt += Math.abs(a.tone[i] - b.tone[j]); nb++; }
  }
  const ar = Math.min(a.aspect, b.aspect) / Math.max(a.aspect, b.aspect);
  const shape = uni > 0 ? (inter / uni) * Math.sqrt(ar) : 0;
  const inner = nb ? Math.max(0, 1 - 2.2 * (dt / nb)) * (1 - Math.min(1, Math.abs(a.range - b.range) * 1.5)) : 0;
  return { shape, inner, all: shape * (0.35 + 0.65 * inner) };
}

/**
 * How alike two signatures are. `shape` compares the silhouettes (overlap of the two masks fitted to one box, and
 * their proportions), `inner` what is inside (where the tones lie within each thing's own range, and how wide that
 * range is), `all` both: 1 = the same thing, LIKENESS_TWIN and over = a copy. A mirrored copy counts (`flip`).
 * @param {RegionSign} a @param {RegionSign} b @param {{ flip?: boolean }} [o] flip (true)
 * @returns {{ shape: number, inner: number, all: number, flipped: boolean }}
 */
export function signLikeness(a, b, o = {}) {
  if (a.g !== b.g) throw new Error(`signLikeness: grids differ (${a.g}, ${b.g})`);
  if (!a.area || !b.area) return { shape: 0, inner: 0, all: 0, flipped: false };
  const p = likeOne(a, b, false);
  if (o.flip === false) return { ...p, flipped: false };
  const q = likeOne(a, b, true);
  return q.all > p.all ? { ...q, flipped: true } : { ...p, flipped: false };
}

/**
 * Likeness of two painted regions (regionSign of each, then signLikeness).
 * @param {any} srcA @param {any} boxA @param {any} srcB @param {any} boxB
 * @param {{ grid?: number, zMin?: number, zMax?: number, bg?: number | null, flip?: boolean }} [o]
 */
export function regionLikeness(srcA, boxA, srcB, boxB, o = {}) {
  return signLikeness(regionSign(srcA, boxA, o), regionSign(srcB, boxB, o), o);
}

/**
 * Every pair of a set of things: how many pairs are twins, the mean likeness, and the most alike pair. For a row of
 * instances of one kind (a check wants twins = 0 and a mean well under LIKENESS_TWIN).
 * @param {ReadonlyArray<RegionSign>} signs @param {{ flip?: boolean, twin?: number }} [o]
 * @returns {{ n: number, pairs: number, twins: number, mean: number, worst: { i: number, j: number, all: number } | null }}
 */
export function likenessTable(signs, o = {}) {
  const twin = o.twin ?? LIKENESS_TWIN;
  let pairs = 0, twins = 0, sum = 0;
  /** @type {{ i: number, j: number, all: number } | null} */ let worst = null;
  for (let i = 0; i < signs.length; i++) for (let j = i + 1; j < signs.length; j++) {
    const l = signLikeness(signs[i], signs[j], o).all;
    pairs++; sum += l; if (l >= twin) twins++;
    if (!worst || l > worst.all) worst = { i, j, all: l };
  }
  return { n: signs.length, pairs, twins, mean: pairs ? sum / pairs : 0, worst };
}
