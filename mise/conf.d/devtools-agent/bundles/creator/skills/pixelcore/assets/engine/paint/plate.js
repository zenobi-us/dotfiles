// @ts-check
// paint/plate — a TONE-INDEX canvas for building silhouettes and backdrop planes before anything reaches a PixelBuf.
//
// Paint indices (0 = empty, k = the k-th tone of a list you give at flush time), then CARVE openings, HANG beards from
// undersides, SHADE forms by their distance to the edge, DESPECKLE, and only then FLUSH to a layer with its brush.
// Working in indices keeps a plane to a few tones (far planes carry 2–4) and lets negative-space painting and
// pruning happen cheaply. Every function is a function of plate px + seed only: a plate painted in layer space is rigid.
//
//   const P = new Plate(layer.w, layer.h);
//   ridgeline(P, { base: 0.6, amp: 0.25, tone: 2, seed });               // (backdrop.js)
//   carveOpening(P, { x: 300, w: 140, top: -1, seed });                  // a gap in the mass (light enters there)
//   beards(P, 1, seed, { density: 0.3, max: 18 });                       // spikes off every underside, tone 1
//   P.flush(layer.brush({ z: 0.92, occ: 0 }), [farDark, farMid, farLit]);

import { hash2, valueNoise } from '../core/rng.js';
import { scaleOf } from '../core/scale.js';

/** the Scale a painter's px defaults go through: `o.unit` (a k, [w, h] or a Scale), the buffer's own view, or the
 *  ambient frame (core/scale.js). Defaults are written as at 640 × 360; a size you pass is px of your own buffer.
 *  @param {any} pb @param {any} o */
const SC = (pb, o) => scaleOf(o && o.unit !== undefined && o.unit !== null ? o.unit : pb);

const POLY_XS = new Float64Array(256);

/**
 * What is wrong with a tone list for these plate indices ('' = nothing). Plate tone k paints tones[k − 1]; 0 = empty.
 * @param {Uint8Array} d plate indices @param {ArrayLike<number>} tones @returns {string}
 */
export function checkTones(d, tones) {
  let max = 0, used1 = false;
  for (let i = 0; i < d.length; i++) { const v = d[i]; if (v > max) max = v; if (v === 1) used1 = true; }
  if (max === 0) return '';
  const n = tones.length;
  if (max > n) return `the plate uses tone ${max} but the list has ${n} colour(s): tone k paints tones[k − 1], so tones ${n + 1}…${max} paint black. Give one colour per tone, darkest first as you indexed them.`;
  if (used1 && n > max && !tones[0]) return `tone 1 paints tones[0], which is ${tones[0] === 0 ? 'black (0)' : String(tones[0])}, and the list has ${n} entries for tones 1…${max}. Tone k paints tones[k − 1]; index 0 of the PLATE is empty, not of the list: drop the placeholder at tones[0].`;
  return '';
}


export class Plate {
  /** @param {number} w @param {number} h */
  constructor(w, h) {
    this.w = w | 0; this.h = h | 0;
    /** tone index per px (0 = empty) */
    this.d = new Uint8Array(this.w * this.h);
  }
  /** @param {number} v */
  fill(v) { this.d.fill(v); return this; }
  /** @param {number} x @param {number} y */
  get(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x] : 0; }
  /** @param {number} x @param {number} y @param {number} v */
  put(x, y, v) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = v; }
  /** inclusive horizontal run @param {number} x0 @param {number} x1 @param {number} y @param {number} v */
  hspan(x0, x1, y, v) {
    y = Math.round(y);
    if (y < 0 || y >= this.h) return;
    x0 = Math.max(0, Math.round(x0)); x1 = Math.min(this.w - 1, Math.round(x1));
    if (x1 >= x0) this.d.fill(v, y * this.w + x0, y * this.w + x1 + 1);
  }
  /** like hspan, only where the plate already holds something (recolour) */
  tspan(x0, x1, y, v) {
    y = Math.round(y);
    if (y < 0 || y >= this.h) return;
    x0 = Math.max(0, Math.round(x0)); x1 = Math.min(this.w - 1, Math.round(x1));
    for (let i = y * this.w + x0, e = y * this.w + x1; i <= e; i++) if (this.d[i]) this.d[i] = v;
  }
  /** vertical run from y0 to y1 inclusive */
  vspan(x, y0, y1, v) { for (let y = Math.max(0, Math.round(y0)); y <= Math.min(this.h - 1, Math.round(y1)); y++) this.put(x, y, v); }
  /** filled ellipse; tintOnly recolours existing px only */
  ellipse(cx, cy, rx, ry, v, tintOnly = false) {
    if (rx <= 0 || ry <= 0) return;
    for (let y = Math.max(0, Math.ceil(cy - ry)); y <= Math.min(this.h - 1, Math.floor(cy + ry)); y++) {
      const q = (y - cy) / ry, dx = rx * Math.sqrt(Math.max(0, 1 - q * q));
      if (tintOnly) this.tspan(cx - dx, cx + dx, y, v); else this.hspan(cx - dx, cx + dx, y, v);
    }
  }
  disc(cx, cy, r, v) { this.ellipse(cx, cy, r, r, v); }
  /**
   * Filled ellipse rotated by `angle` radians, inverse-mapped (no hole lattice); tintOnly recolours existing px only.
   * @param {number} cx @param {number} cy @param {number} rx @param {number} ry @param {number} angle @param {number} v
   * @param {boolean} [tintOnly]
   */
  ellipseRot(cx, cy, rx, ry, angle, v, tintOnly = false) {
    if (rx <= 0 || ry <= 0) return;
    const c = Math.cos(angle), s = Math.sin(angle);
    const ex = Math.sqrt(rx * rx * c * c + ry * ry * s * s), ey = Math.sqrt(rx * rx * s * s + ry * ry * c * c);
    for (let y = Math.max(0, Math.floor(cy - ey)); y <= Math.min(this.h - 1, Math.ceil(cy + ey)); y++) {
      for (let x = Math.max(0, Math.floor(cx - ex)); x <= Math.min(this.w - 1, Math.ceil(cx + ex)); x++) {
        const dx = x - cx, dy = y - cy, u = (dx * c + dy * s) / rx, w = (-dx * s + dy * c) / ry;
        if (u * u + w * w > 1) continue;
        const i = y * this.w + x;
        if (!tintOnly || this.d[i]) this.d[i] = v;
      }
    }
  }
  /**
   * Filled polygon from flat points [x0, y0, x1, y1, …] (even-odd, px centres on integer coordinates like the rest of
   * the plate). Any simple polygon; rotate a shape by rotating its points (inverse-mapped fill, no holes).
   * @param {ArrayLike<number>} pts @param {number} v @param {number} [n] point count
   */
  poly(pts, v, n = pts.length >> 1) {
    if (n < 3) return;
    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < n; i++) { const y = pts[i * 2 + 1]; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    const xs = POLY_XS;
    for (let y = Math.max(0, Math.ceil(minY)); y <= Math.min(this.h - 1, Math.floor(maxY)); y++) {
      let m = 0;
      for (let i = 0, j = n - 1; i < n && m < xs.length; j = i++) {
        const ay = pts[i * 2 + 1], by = pts[j * 2 + 1];
        if ((ay <= y && by > y) || (by <= y && ay > y)) xs[m++] = pts[i * 2] + ((y - ay) / (by - ay)) * (pts[j * 2] - pts[i * 2]);
      }
      // insertion sort (few crossings per row)
      for (let a = 1; a < m; a++) { const t = xs[a]; let b = a - 1; while (b >= 0 && xs[b] > t) { xs[b + 1] = xs[b]; b--; } xs[b + 1] = t; }
      for (let k = 0; k + 1 < m; k += 2) this.hspan(Math.ceil(xs[k]), Math.floor(xs[k + 1]), y, v);
    }
  }
  /** filled axis-aligned rect */
  rect(x, y, w, h, v) { for (let j = 0; j < h; j++) this.hspan(x, x + w - 1, y + j, v); }
  /**
   * Disc whose far side (along sx, sy) takes a second tone: a FORM with a lit and a shaded half, without a ruled band.
   * @param {number} cx @param {number} cy @param {number} r @param {number} v @param {number} sv shade tone (0 = none)
   * @param {number} sx @param {number} sy shade direction @param {number} cut −1..1 where the shade starts across r
   */
  blob(cx, cy, r, v, sv, sx, sy, cut) {
    const W = this.w;
    for (let y = Math.max(0, Math.ceil(cy - r)); y <= Math.min(this.h - 1, Math.floor(cy + r)); y++) {
      const dx = Math.sqrt(Math.max(0, r * r - (y - cy) * (y - cy)));
      const x0 = Math.max(0, Math.ceil(cx - dx)), x1 = Math.min(W - 1, Math.floor(cx + dx));
      for (let x = x0; x <= x1; x++) this.d[y * W + x] = sv && (x - cx) * sx + (y - cy) * sy > cut * r ? sv : v;
    }
  }
  /**
   * Thick limb along a polyline (trunk, branch, pipe, tentacle, arch): union of discs, radius rad(t) for t 0..1 along it.
   * @param {Array<[number, number]>} pts @param {(t: number) => number} rad @param {number} v
   */
  limb(pts, rad, v) {
    let total = 0; const cum = [0];
    for (let i = 1; i < pts.length; i++) { total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); cum.push(total); }
    if (total < 1) { if (pts.length) this.disc(pts[0][0], pts[0][1], rad(0), v); return; }
    for (let i = 0; i + 1 < pts.length; i++) {
      const sl = cum[i + 1] - cum[i], n = Math.max(1, Math.ceil(sl));
      for (let k = 0; k <= n; k++) {
        const f = k / n, r = rad((cum[i] + sl * f) / total);
        if (r >= 0.5) this.disc(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f, r, v);
      }
    }
  }
  /**
   * Thin polyline 1–3 px. A 1 px line steps through an EDGE, never a corner (every px keeps a 4-neighbour of its tone).
   * @param {Array<[number, number]>} pts @param {number} width @param {number} v
   */
  strip(pts, width, v) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const ax = pts[i][0], ay = pts[i][1], bx = pts[i + 1][0], by = pts[i + 1][1];
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))));
      let qx = Math.round(ax), qy = Math.round(ay);
      for (let k = 0; k <= n; k++) {
        const x = Math.round(ax + ((bx - ax) * k) / n), y = Math.round(ay + ((by - ay) * k) / n);
        if (width <= 1) { if (x !== qx && y !== qy) this.put(qx, y, v); this.put(x, y, v); qx = x; qy = y; }
        else if (width <= 2) { this.put(x, y, v); this.put(x + 1, y, v); this.put(x, y + 1, v); }
        else { this.hspan(x - 1, x + 1, y, v); this.put(x, y - 1, v); this.put(x, y + 1, v); }
      }
    }
  }
  /** pointed spike hanging from (x, y) — the stalactite / icicle / beard unit; curve = px of sideways lean at the tip */
  spike(x, y, len, baseW, v, curve = 0) {
    for (let j = 0; j < len; j++) {
      const u = j / len, hw = (baseW / 2) * Math.pow(1 - u, 0.85), cx = x + curve * u * u;
      this.hspan(cx - hw, cx + hw, Math.round(y + j), v);
    }
  }
  /** pointed spike standing UP from (x, y) (spires, grass blades, crystals, flames) */
  spire(x, y, len, baseW, v, curve = 0) {
    for (let j = 0; j < len; j++) {
      const u = j / len, hw = (baseW / 2) * Math.pow(1 - u, 0.85), cx = x + curve * u * u;
      this.hspan(cx - hw, cx + hw, Math.round(y - j), v);
    }
  }
  /**
   * A px that has none of its own tone among its 8 neighbours is a SPECK (noise at this resolution, never a shape):
   * it takes the surrounding tone (or goes, in open air). 1 px diagonal strands keep their diagonal neighbour and stay.
   * flush() runs it first.
   */
  despeckle() {
    const W = this.w, H = this.h, d = this.d;
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1, i = y * W + 1; x < W - 1; x++, i++) {
        const c = d[i];
        if (!c) continue;
        const l = d[i - 1], r = d[i + 1], u = d[i - W], n = d[i + W];
        if (l === c || r === c || u === c || n === c) continue;
        if (d[i - W - 1] === c || d[i - W + 1] === c || d[i + W - 1] === c || d[i + W + 1] === c) continue;
        d[i] = l === r || l === u || l === n ? l : r === u || r === n ? r : u;
      }
    }
    return this;
  }
  /**
   * Copy to a PixelBuf with its current brush: tone k → tones[k − 1] (index 0 = empty, so tones[0] is the colour of
   * TONE 1 — never put a placeholder for "empty" at tones[0]). Despeckles first (despeckle = false to skip).
   * Warns when the plate uses a tone the list does not have (those px would paint black), or when tone 1 would paint a
   * black / empty tones[0] while the list is longer than the tones used — a list written as if tone k read tones[k].
   * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @param {ArrayLike<number>} tones
   * @param {{ x?: number, y?: number, despeckle?: boolean }} [o] offset of the plate in the buffer
   */
  flush(pb, tones, o = {}) {
    if (o.despeckle !== false) this.despeckle();
    const W = this.w, d = this.d, ox = o.x ?? 0, oy = o.y ?? 0;
    const why = checkTones(d, tones);
    if (why) console.warn(`[plate] flush: ${why}`);
    for (let y = 0; y < this.h; y++) for (let x = 0, i = y * W; x < W; x++, i++) if (d[i]) pb.put(x + ox, y + oy, tones[d[i] - 1]);
  }
  /** Top-most filled row of column x within [y0, y1], or −1. */
  topAt(x, y0 = 0, y1 = this.h - 1) {
    if (x < 0 || x >= this.w) return -1;
    for (let y = Math.max(0, y0); y <= Math.min(this.h - 1, y1); y++) if (this.d[y * this.w + x]) return y;
    return -1;
  }
}

/**
 * Running envelope limit: a[i] may not exceed a neighbour by more than `slope` per index (both directions). Use it on
 * height / depth arrays of silhouettes so they never jump. In place; returns a.
 * @template {{ length: number, [i: number]: number }} A @param {A} a @param {number} slope
 */
export function softCap(a, slope) {
  for (let i = 1; i < a.length; i++) if (a[i] > a[i - 1] + slope) a[i] = a[i - 1] + slope;
  for (let i = a.length - 2; i >= 0; i--) if (a[i] > a[i + 1] + slope) a[i] = a[i + 1] + slope;
  return a;
}

/**
 * NEGATIVE-SPACE painting: carve an arched, scallop-edged opening out of a filled plate. What stays between two
 * openings is a pillar / trunk / rock wall that flares at its crown and root — far more natural than drawing the pillar.
 * @param {Plate} P
 * @param {{ x: number, w: number, top: number, bottom?: number, lean?: number, flare?: number, lobes?: number, seed: number, v?: number }} h
 *   x centre, w width, top < 0 = open to the top edge, bottom beyond the plate = open column, lean px over the height,
 *   flare px the opening narrows toward its foot, lobes = scallops on the arch, v = tone written (0 = empty)
 */
export function carveOpening(P, h) {
  const H = P.h, seed = h.seed, w = h.w, top = h.top, bottom = h.bottom ?? H + 80, v = h.v ?? 0;
  const arch = w * (0.5 + 0.2 * hash2(seed, 1)), flare = h.flare ?? w * 0.3, closed = bottom < H + 20, tail = w * 0.45;
  for (let y = Math.max(0, Math.floor(top)); y < Math.min(H, bottom); y++) {
    const dy = y - top;
    let hw = w / 2;
    if (dy < arch) { const q = 1 - dy / arch; hw *= Math.sqrt(Math.max(0, 1 - q * q)); }
    let hl = hw * (1 + 0.32 * (valueNoise(y / 86, 1.3, seed) - 0.5)), hr = hw * (1 + 0.32 * (valueNoise(y / 104, 7.9, seed) - 0.5));
    const f = (y - H * 0.68) / (H * 0.32);
    if (f > 0 && !closed) { hl -= f * f * flare * (0.6 + 0.8 * hash2(seed, 2)); hr -= f * f * flare * (0.6 + 0.8 * hash2(seed, 3)); }
    if (closed) { const q = (bottom - y) / tail; if (q < 1) { const k = Math.sqrt(Math.max(0, 1 - (1 - q) * (1 - q))); hl *= k; hr *= k; } }
    const cx = h.x + (h.lean || 0) * (y / H) + (valueNoise(y / 140, 4.4, seed) - 0.5) * w * 0.22;
    if (hl + hr > 1.5) P.hspan(cx - hl, cx + hr, y, v);
  }
  const n = h.lobes ?? 3 + Math.floor(hash2(seed, 4) * 3);
  for (let i = 0; i < n; i++) {
    const s = 0.1 + 0.8 * ((i + hash2(i, 5, seed)) / n), px = h.x - w / 2 + s * w;
    const py = top + arch * (1 - Math.sqrt(Math.max(0, 1 - (2 * s - 1) * (2 * s - 1))));
    const r = w * (0.11 + 0.13 * hash2(i, 6, seed));
    if (py + r > 0) P.disc(px + (hash2(i, 7, seed) - 0.5) * 6, py + r * 0.35, r, v);
  }
}

/**
 * Beards: pointed spikes hanging from every underside of the plate (px filled with empty below), in clusters with
 * rests, long-tailed lengths. Solves: icicles, roots, hanging growth, stalactites, torn cloth, dripping paint on backdrops.
 * @param {Plate} P @param {number} v tone of the spikes @param {number} seed
 * @param {{ density?: number, max?: number, min?: number, scale?: number, from?: number, x0?: number, x1?: number, y0?: number, y1?: number }} [o]
 *   from: only hang from px of this tone (0 = any)
 */
export function beards(P, v, seed, o = {}) {
  const S_ = SC(P, o), density = o.density ?? 0.3, max = o.max ?? S_.px(20, 5), min = o.min ?? 3, scale = o.scale ?? 0.045 / S_.k, from = o.from ?? 0;
  const x0 = Math.max(0, o.x0 ?? 0), x1 = Math.min(P.w - 1, o.x1 ?? P.w - 1), y0 = Math.max(0, o.y0 ?? 0), y1 = Math.min(P.h - 2, o.y1 ?? P.h - 2);
  /** @type {number[]} */ const und = [];
  for (let y = y0; y <= y1; y++) for (let x = x0, i = y * P.w + x0; x <= x1; x++, i++) { const c = P.d[i]; if (c && (!from || c === from) && !P.d[i + P.w]) und.push(x, y); }
  for (let i = 0; i < und.length; i += 2) {
    const x = und[i], y = und[i + 1];
    const cl = valueNoise(x * scale, y * 0.02, seed);
    if (cl < 0.44) continue;
    if (hash2(x, y, seed + 1) > density * (cl - 0.34) * 2.6) continue;
    const len = min + Math.pow(hash2(x, y, seed + 2), 1.8) * (max - min) * (0.45 + cl * 0.8);
    P.spike(x, y + 1, len, len > 11 ? 2.4 + hash2(x, y, seed + 3) * 1.8 : len > 6 ? 2 : 1, v, (hash2(x, y, seed + 4) - 0.5) * len * 0.2);
  }
}

/**
 * TONE PLATES inside a silhouette: recolour px of tone `from` to tone `to` in broad, clustered patches — streaks along a
 * direction (cliff faces, bark, rain-washed walls: fx ≪ fy), or blotches (fx ≈ fy) — gated by a slow field so there
 * are quiet stretches. Patches have no outline and never come as lone px (despeckle at flush).
 * Solves: far / mid planes that read as flat cut-outs (the style measures ≤ ~22 % flat area; a plane needs 2–3 tones
 * in large plates, not one tone and not noise).
 * @param {Plate} P @param {number} from @param {number} to @param {number} seed
 * @param {{ amount?: number, fx?: number, fy?: number, gate?: number, x0?: number, y0?: number, x1?: number, y1?: number }} [o]
 *   amount 0..1 share of the gated area recoloured (0.45) · fx / fy frequency per px (0.09 / 0.012: vertical streaks) ·
 *   gate: share of the plane left quiet (0.35)
 */
export function plateTexture(P, from, to, seed, o = {}) {
  const uk = SC(P, o).k, amount = o.amount ?? 0.45, fx = o.fx ?? Math.min(0.5, 0.09 / uk), fy = o.fy ?? 0.012 / uk, gate = o.gate ?? 0.35;
  const x0 = Math.max(0, o.x0 ?? 0), y0 = Math.max(0, o.y0 ?? 0), x1 = Math.min(P.w - 1, o.x1 ?? P.w - 1), y1 = Math.min(P.h - 1, o.y1 ?? P.h - 1);
  const W = P.w, d = P.d, thr = 1 - amount;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0, i = y * W + x0; x <= x1; x++, i++) {
      if (d[i] !== from) continue;
      if (valueNoise(x * 0.011, y * 0.017, seed + 5) < gate) continue;
      const n = valueNoise(x * fx, y * fy, seed) * 0.7 + valueNoise(x * fx * 2.1, y * fy * 2.1, seed + 1) * 0.3;
      if (n > thr) d[i] = to;
    }
  }
}

let FORM_A = new Uint16Array(0), FORM_B = new Uint16Array(0), FORM_L = new Int32Array(0), FORM_W = new Float32Array(0);

/**
 * FORM SHADING of a silhouette by its distances to the edge along the light: for every px of tone `raw` in the box,
 * march toward the light (a) and away from it (b), u = a / (a + b + 1). u≈0 → 1 px RIM (in runs, not everywhere),
 * u < litAt → LIT band, u > shAt → SHADOW flank, very thick members get a DEEP core; band borders wobble slowly and
 * "strands" (a noise fast across the member, slow along it) break the bands into streaks. A function of plate px only.
 * Solves: trunks, columns, limbs, rocks, hulls — one tone family gives a lit-from-one-side volume without painting a
 * gradient. The light DIRECTION here is a material decision (where the worn / sun-bleached side is); keep it consistent
 * with the scene's key light. dir: +1 light from the upper LEFT (marches up-left), −1 from the upper RIGHT.
 * @param {Plate} P
 * @param {{ raw: number, sh: number, body: number, lit: number, rim: number, deep?: number, litAt?: number, shAt?: number }} F tone indices
 * @param {number} dir @param {number} seed
 * @param {{ x0?: number, y0?: number, x1?: number, y1?: number, strand?: number, rim?: number, rimW?: number, deepAt?: number, foot?: number }} [o]
 *   box (default whole plate) · strand 0..1 streak strength (1) · rim 0..1 share of the light edge that gets the rim
 *   (0.62) · rimW px (1) · deepAt u past which the core goes deep (0.84) · foot px at the plate bottom that drop a step
 */
export function formShade(P, F, dir, seed, o = {}) {
  const W = P.w, H = P.h, d = P.d;
  const x0 = Math.max(0, o.x0 ?? 0), y0 = Math.max(0, o.y0 ?? 0), x1 = Math.min(W - 1, o.x1 ?? W - 1), y1 = Math.min(H - 1, o.y1 ?? H - 1);
  if (x1 < x0 || y1 < y0) return;
  const RAW = F.raw;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, n = bw * bh, sx = dir >= 0 ? 1 : -1;
  if (FORM_A.length < n) { FORM_A = new Uint16Array(n + (n >> 2)); FORM_B = new Uint16Array(n + (n >> 2)); FORM_L = new Int32Array(n + (n >> 2)); }
  const A = FORM_A, B = FORM_B, L = FORM_L;
  A.fill(0, 0, n); B.fill(0, 0, n);
  let m = 0;
  for (let y = 0; y < bh; y++) {
    const row = (y0 + y) * W + x0, end = row + bw, base = y * bw - row;
    for (let j = row; j < end; j++) {
      if (d[j] !== RAW) continue;
      const i = j + base, px = j - row - sx;
      A[i] = y > 0 && px >= 0 && px < bw ? A[i - bw - sx] + 1 : 1;
      L[m++] = i;
    }
  }
  for (let q = m - 1; q >= 0; q--) {
    const i = L[q], px = (i % bw) + sx;
    B[i] = i + bw < n && px >= 0 && px < bw ? B[i + bw + sx] + 1 : 1;
  }
  if (FORM_W.length < bw + bh) FORM_W = new Float32Array(bw + bh + 64);
  const WOB = FORM_W;
  for (let x = 0; x < bw; x++) WOB[x] = (valueNoise((x0 + x) * 0.037, 1.7, seed) - 0.5) * 0.12;
  for (let y = 0; y < bh; y++) WOB[bw + y] = (valueNoise((y0 + y) * 0.031, 5.1, seed) - 0.5) * 0.12;
  const litAt = F.litAt ?? 0.3, shAt = F.shAt ?? 0.6, strand = o.strand ?? 1, foot = o.foot || 0;
  const rimAmt = o.rim ?? 0.62, rimW = o.rimW ?? 1, deepAt = o.deepAt ?? 0.84;
  for (let q = 0; q < m; q++) {
    const i = L[q], x = i % bw, y = (i - x) / bw, wx = x0 + x, wy = y0 + y;
    const a = A[i] - 1, b = B[i] - 1, t = a + b + 1, along = wx * sx + wy, u = a / t;
    let k;                                                     // 0 shadow, 1 body, 2 lit, 3 rim, −1 deep
    if (t <= 2) k = 1;
    else {
      const wob = WOB[x] + WOB[bw + y];
      k = u < litAt + wob ? 2 : u > shAt + wob ? 0 : 1;
      if (strand > 0 && t > 4 && a > 0) {
        const st = valueNoise(a * 0.55 + seed * 0.13, (along >> 1) * 0.035, seed + 77);
        if (st > 1 - 0.3 * strand && k < 2) k++; else if (st < 0.27 * strand && k > 0) k--;
      }
      if (a < rimW && valueNoise(along * 0.055, 9.9, seed) < rimAmt) k = 3;
      else if (b === 0 && t > 3 && valueNoise(along * 0.05, 3.3, seed) < 0.8) k = F.deep ? -1 : 0;
      else if (k === 0 && F.deep && t > 8 && u > deepAt + wob) k = -1;
    }
    if (foot && wy > H - foot * (0.7 + 0.6 * valueNoise(wx * 0.021, 4.4, seed))) k = k > 1 ? k - 1 : k === 1 ? 0 : k;
    d[wy * W + wx] = k === 3 ? F.rim : k === 2 ? F.lit : k === 1 ? F.body : k === 0 ? F.sh : (F.deep ?? F.sh);
  }
}
