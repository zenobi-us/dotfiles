// @ts-check
// paint/form-shape — SHAPE: which px belong to a surface. One type for every source of a silhouette, so every painter
// and every plane takes the same thing:
//
//   Shape = { x, y, w, h, m }      a box in the buffer's own px and a mask m[w · h]: 0 = out, 1..255 = in (a part id)
//
//   shapeRect(x, y, w, h) · shapeEllipse(cx, cy, rx, ry) · shapePoly([x0, y0, x1, y1, …])      ruled sources
//   shapeCurve(pts, { closed, width })       a smooth outline through points, or a stroke of a given width
//   shapeProfile(cx, y, h, half)             rows of a half-width function (a turned or tapering thing, any flare)
//   shapeBlob(cx, cy, rx, ry, { amp, lobes, seed }) · shapeLobes(cx, cy, rx, ry, { n, seed })   organic masses
//   shapeFn(x, y, w, h, fn) · shapeMask(m, w, h, x, y) · shapeOfLayer(pb, o) · shapeOfPlate(P, o)   any other source
//   shapeOp(a, b, 'or' | 'and' | 'sub') · shapeInset(s, n) · shapeMove(s, dx, dy) · shapeTrim(s)   combine
//   shapeEdge(s, { kind: 'wobble' | 'chip' | 'scallop' | 'step', amp, cell, seed, sides })       no ruled silhouette
//   shapeFields(s)                           distance to the edge and the runs to it (cached on the shape)
//   shapeSurface(s)                          the same as a Surface, for the edge treatments of surface.js
//   shapeFill(pb, s, color)                  a flat fill with the current brush (paintSurface does the real work)
//   shapeOf(desc, box, o)                    from a plan entry: positions as fractions of `box`
//
// A shape says nothing about facing, tone or light: that is the FORM (form-frame.js) and the MATERIAL
// (form-material.js); paintSurface (form-surface.js) puts the three together on any plane. Sizes are px of the
// caller's buffer; only defaults scale with the frame (core/scale.js). Everything is a function of px + seed.

import { hash2, valueNoise } from '../core/rng.js';
import { scaleOf } from '../core/scale.js';

/**
 * @typedef {{ dist: Uint8Array, raw: Uint16Array, up: Uint8Array, dn: Uint8Array, lf: Uint8Array, rt: Uint8Array, max: number }} ShapeFields
 *   dist: px to the nearest outside px (1 = an edge px, 0 outside, capped 255) · raw: the same in thirds of a px
 *   (chamfer 3-4) · up / dn / lf / rt: px run from this px to the outside in that direction (1 = an edge px) · max: the
 *   largest dist
 * @typedef {{ x: number, y: number, w: number, h: number, m: Uint8Array, f?: ShapeFields | null }} Shape
 */

/** @param {number} x @param {number} y @param {number} w @param {number} h @returns {Shape} */
function blank(x, y, w, h) {
  w = Math.max(0, Math.round(w)); h = Math.max(0, Math.round(h));
  return { x: Math.round(x), y: Math.round(y), w, h, m: new Uint8Array(w * h), f: null };
}

/** A filled rectangle. @param {number} x @param {number} y @param {number} w @param {number} h @returns {Shape} */
export function shapeRect(x, y, w, h) { const s = blank(x, y, w, h); s.m.fill(1); return s; }

/**
 * An ellipse (px centres inside it), any radii. @param {number} cx @param {number} cy @param {number} rx @param {number} ry
 * @returns {Shape}
 */
export function shapeEllipse(cx, cy, rx, ry) {
  const x0 = Math.floor(cx - rx), y0 = Math.floor(cy - ry), s = blank(x0, y0, Math.ceil(cx + rx) - x0 + 1, Math.ceil(cy + ry) - y0 + 1);
  if (!(rx > 0 && ry > 0)) return s;
  for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
    const dx = (s.x + i + 0.5 - cx) / rx, dy = (s.y + j + 0.5 - cy) / ry;
    if (dx * dx + dy * dy <= 1) s.m[j * s.w + i] = 1;
  }
  return s;
}

/**
 * A filled polygon (even-odd, px centres), from a flat list [x0, y0, x1, y1, …] or a list of [x, y] pairs.
 * @param {ArrayLike<number> | ArrayLike<ArrayLike<number>>} pts @returns {Shape}
 */
export function shapePoly(pts) {
  const P = flatPts(pts), n = P.length >> 1;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) { const x = P[i * 2], y = P[i * 2 + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (n < 3) return blank(0, 0, 0, 0);
  const bx = Math.floor(x0), by = Math.floor(y0), s = blank(bx, by, Math.ceil(x1) - bx + 1, Math.ceil(y1) - by + 1);
  /** @type {number[]} */ const xs = [];
  for (let j = 0; j < s.h; j++) {
    const sy = by + j + 0.5;
    xs.length = 0;
    for (let i = 0, k = n - 1; i < n; k = i++) {
      const ay = P[i * 2 + 1], cy = P[k * 2 + 1];
      if ((ay <= sy && cy > sy) || (cy <= sy && ay > sy)) xs.push(P[i * 2] + ((sy - ay) / (cy - ay)) * (P[k * 2] - P[i * 2]));
    }
    xs.sort((a, b) => a - b);
    for (let q = 0; q + 1 < xs.length; q += 2) {
      const xa = Math.max(0, Math.ceil(xs[q] - 0.5) - bx), xb = Math.min(s.w - 1, Math.floor(xs[q + 1] - 0.5) - bx);
      for (let i = xa; i <= xb; i++) s.m[j * s.w + i] = 1;
    }
  }
  return s;
}

/** @param {any} pts @returns {number[]} */
function flatPts(pts) {
  /** @type {number[]} */ const out = [];
  if (!pts || !pts.length) return out;
  if (typeof pts[0] === 'number') { for (let i = 0; i + 1 < pts.length; i += 2) out.push(pts[i], pts[i + 1]); return out; }
  for (let i = 0; i < pts.length; i++) out.push(pts[i][0], pts[i][1]);
  return out;
}

/**
 * A SMOOTH outline through the given points (a closed Catmull-Rom curve, filled), or with `width` a STROKE along them
 * (open unless `closed`), its width a number or a function of t = 0..1 along the curve (a taper).
 * @param {ArrayLike<number> | ArrayLike<ArrayLike<number>>} pts
 * @param {{ closed?: boolean, width?: number | ((t: number) => number), tension?: number }} [o]
 *   closed (true without `width`, false with it) · tension 0..1 (0.5; 0 = straight segments)
 * @returns {Shape}
 */
export function shapeCurve(pts, o = {}) {
  const P = flatPts(pts), n = P.length >> 1, stroke = o.width !== undefined, closed = o.closed ?? !stroke, ten = o.tension ?? 0.5;
  if (n < 2) return blank(0, 0, 0, 0);
  /** @type {number[]} */ const C = [];
  const at = (/** @type {number} */ i) => (closed ? ((i % n) + n) % n : i < 0 ? 0 : i >= n ? n - 1 : i);
  const segs = closed ? n : n - 1;
  for (let s = 0; s < segs; s++) {
    const i0 = at(s - 1), i1 = at(s), i2 = at(s + 1), i3 = at(s + 2);
    const len = Math.hypot(P[i2 * 2] - P[i1 * 2], P[i2 * 2 + 1] - P[i1 * 2 + 1]), steps = Math.max(1, Math.ceil(len / 3));
    for (let q = 0; q < steps; q++) {
      const t = q / steps, t2 = t * t, t3 = t2 * t;
      for (let c = 0; c < 2; c++) {
        const p0 = P[i0 * 2 + c], p1 = P[i1 * 2 + c], p2 = P[i2 * 2 + c], p3 = P[i3 * 2 + c];
        const m1 = ten * (p2 - p0), m2 = ten * (p3 - p1);
        C.push((2 * t3 - 3 * t2 + 1) * p1 + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2 + (t3 - t2) * m2);
      }
    }
  }
  if (!closed) C.push(P[(n - 1) * 2], P[(n - 1) * 2 + 1]);
  if (!stroke) return shapePoly(C);
  const wf = typeof o.width === 'function' ? o.width : null, w0 = wf ? 0 : /** @type {number} */ (o.width);
  const m = C.length >> 1, last = closed ? m : m - 1;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, wm = 0;
  for (let i = 0; i < m; i++) {
    const r = (wf ? wf(i / Math.max(1, m - 1)) : w0) / 2;
    if (r > wm) wm = r;
    if (C[i * 2] < x0) x0 = C[i * 2]; if (C[i * 2] > x1) x1 = C[i * 2]; if (C[i * 2 + 1] < y0) y0 = C[i * 2 + 1]; if (C[i * 2 + 1] > y1) y1 = C[i * 2 + 1];
  }
  const bx = Math.floor(x0 - wm), by = Math.floor(y0 - wm), s = blank(bx, by, Math.ceil(x1 + wm) - bx + 1, Math.ceil(y1 + wm) - by + 1);
  for (let i = 0; i < last; i++) {
    const k = (i + 1) % m, ax = C[i * 2], ay = C[i * 2 + 1], cx = C[k * 2], cy = C[k * 2 + 1];
    const r0 = Math.max(0.5, (wf ? wf(i / Math.max(1, m - 1)) : w0) / 2), r1 = Math.max(0.5, (wf ? wf(k / Math.max(1, m - 1)) : w0) / 2), rm = Math.max(r0, r1);
    const vx = cx - ax, vy = cy - ay, l2 = vx * vx + vy * vy || 1e-6;
    const ya = Math.max(0, Math.floor(Math.min(ay, cy) - rm) - by), yb = Math.min(s.h - 1, Math.ceil(Math.max(ay, cy) + rm) - by);
    const xa = Math.max(0, Math.floor(Math.min(ax, cx) - rm) - bx), xb = Math.min(s.w - 1, Math.ceil(Math.max(ax, cx) + rm) - bx);
    for (let j = ya; j <= yb; j++) for (let q = xa; q <= xb; q++) {
      const px = bx + q + 0.5 - ax, py = by + j + 0.5 - ay;
      let t = (px * vx + py * vy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = px - vx * t, dy = py - vy * t, r = r0 + (r1 - r0) * t;
      if (dx * dx + dy * dy <= r * r) s.m[j * s.w + q] = 1;
    }
  }
  return s;
}

/**
 * A silhouette from a PROFILE: `h` rows from y down (or columns from x right with axis 'x'), row t = 0..1 spanning
 * centre(t) ± half(t) px. Anything turned, tapering, flaring or waisted: the same call for every one of them.
 * @param {number} c the centre line (x for axis 'y', y for axis 'x') @param {number} start first row (or column)
 * @param {number} len rows (or columns) @param {(t: number) => number} half half-width px at t
 * @param {{ axis?: 'x' | 'y', lean?: (t: number) => number }} [o] lean: offset px of the centre line at t
 * @returns {Shape}
 */
export function shapeProfile(c, start, len, half, o = {}) {
  const n = Math.max(0, Math.round(len)), horiz = o.axis === 'x', lean = o.lean;
  let lo = Infinity, hi = -Infinity;
  const A = new Float64Array(n * 2);
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) : 0, hw = Math.max(0, half(t)), cc = c + (lean ? lean(t) : 0);
    A[i * 2] = cc - hw; A[i * 2 + 1] = cc + hw;
    if (cc - hw < lo) lo = cc - hw; if (cc + hw > hi) hi = cc + hw;
  }
  if (!(hi > lo)) return blank(0, 0, 0, 0);
  const b0 = Math.floor(lo), span = Math.ceil(hi) - b0 + 1;
  const s = horiz ? blank(start, b0, n, span) : blank(b0, start, span, n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, Math.ceil(A[i * 2] - 0.5) - b0), b = Math.min(span - 1, Math.floor(A[i * 2 + 1] - 0.5) - b0);
    for (let q = a; q <= b; q++) s.m[horiz ? q * s.w + i : i * s.w + q] = 1;
  }
  return s;
}

/**
 * An ORGANIC outline: an ellipse whose radius wanders with the angle by seeded noise (a rounded mass with no ruled
 * arc), optionally flattened where it sits (`flat` share of the lower part cut level).
 * @param {number} cx @param {number} cy @param {number} rx @param {number} ry
 * @param {{ amp?: number, lobes?: number, seed?: number, flat?: number }} [o] amp 0..0.5 share of the radius (0.16) ·
 *   lobes: swells round the outline (5) · flat 0..0.9: share of the lower half cut off level (0)
 * @returns {Shape}
 */
export function shapeBlob(cx, cy, rx, ry, o = {}) {
  const amp = o.amp ?? 0.16, lobes = Math.max(1, o.lobes ?? 5), seed = o.seed ?? 0, flat = o.flat ?? 0;
  const g = 1 + amp, s = blank(Math.floor(cx - rx * g), Math.floor(cy - ry * g), Math.ceil(rx * g * 2) + 2, Math.ceil(ry * g * 2) + 2);
  if (!(rx > 0 && ry > 0)) return s;
  const cut = cy + ry * (1 - flat);
  for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
    const y = s.y + j + 0.5;
    if (flat > 0 && y > cut) continue;
    const dx = (s.x + i + 0.5 - cx) / rx, dy = (y - cy) / ry, a = Math.atan2(dy, dx) / (Math.PI * 2) + 0.5;
    // noise on a circle (periodic in the angle): two octaves, the wide one sets the lobes
    const ca = Math.cos(a * Math.PI * 2), sa = Math.sin(a * Math.PI * 2), f = lobes / 3.2;
    const nz = valueNoise(ca * f + 9.3, sa * f + 4.1, seed + 501) * 0.7 + valueNoise(ca * f * 2.6 + 2.2, sa * f * 2.6 + 7.7, seed + 502) * 0.3;
    const r = 1 + (nz - 0.5) * 2 * amp;
    if (dx * dx + dy * dy <= r * r) s.m[j * s.w + i] = 1;
  }
  return s;
}

/**
 * A mass of LOBES: a core ellipse with `n` discs of seeded size round it (heaped, billowing or clustered things).
 * @param {number} cx @param {number} cy @param {number} rx @param {number} ry
 * @param {{ n?: number, r?: ArrayLike<number>, seed?: number, core?: number, top?: boolean }} [o] n lobes (7) · r [min,
 *   max] lobe radius as a share of the smaller radius ([0.3, 0.55]) · core share of the ellipse filled solid (0.7) ·
 *   top: lobes only on the upper half, the base level (false)
 * @returns {Shape}
 */
export function shapeLobes(cx, cy, rx, ry, o = {}) {
  const n = Math.max(1, o.n ?? 7), rr = o.r ?? [0.3, 0.55], seed = o.seed ?? 0, core = o.core ?? 0.7, top = !!o.top, rs = Math.min(rx, ry);
  const pad = rs * rr[1];
  const s = blank(Math.floor(cx - rx - pad), Math.floor(cy - ry - pad), Math.ceil((rx + pad) * 2) + 2, Math.ceil((ry + pad) * 2) + 2);
  const L = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = top ? Math.PI * (1 + (i + 0.15 + hash2(i, 1, seed + 511) * 0.7) / n) : Math.PI * 2 * ((i + hash2(i, 1, seed + 511) * 0.7) / n);
    const r = rs * (rr[0] + (rr[1] - rr[0]) * hash2(i, 2, seed + 512));
    L[i * 3] = cx + Math.cos(a) * Math.max(0, rx - r * 0.6); L[i * 3 + 1] = cy + Math.sin(a) * Math.max(0, ry - r * 0.6); L[i * 3 + 2] = r;
  }
  for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
    const x = s.x + i + 0.5, y = s.y + j + 0.5;
    if (top && y > cy) continue;
    const dx = (x - cx) / (rx * core), dy = (y - cy) / (ry * core);
    let inside = dx * dx + dy * dy <= 1;
    for (let q = 0; !inside && q < n; q++) { const ex = x - L[q * 3], ey = y - L[q * 3 + 1], r = L[q * 3 + 2]; inside = ex * ex + ey * ey <= r * r; }
    if (inside) s.m[j * s.w + i] = 1;
  }
  return s;
}

/**
 * A shape from any function: fn(x, y) → 0 (out) or 1..255 (in; the value is kept as the part id).
 * @param {number} x @param {number} y @param {number} w @param {number} h @param {(x: number, y: number) => number} fn
 * @returns {Shape}
 */
export function shapeFn(x, y, w, h, fn) {
  const s = blank(x, y, w, h);
  for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) { const v = fn(s.x + i, s.y + j); s.m[j * s.w + i] = v > 0 ? (v >= 255 ? 255 : v < 1 ? 1 : v | 0) : 0; }
  return s;
}

/**
 * A shape over a mask you already have (not copied): m[w · h], non-zero = in, placed at (x, y).
 * @param {Uint8Array} m @param {number} w @param {number} h @param {number} [x] @param {number} [y] @returns {Shape}
 */
export function shapeMask(m, w, h, x = 0, y = 0) {
  if (m.length < (w | 0) * (h | 0)) throw new Error(`shapeMask: mask has ${m.length} px, needs ${(w | 0) * (h | 0)}`);
  return { x: Math.round(x), y: Math.round(y), w: w | 0, h: h | 0, m, f: null };
}

/**
 * The shape of what is PAINTED in a buffer: filled px, optionally only a depth range (z, not bytes), only some albedo
 * colours, or only a box; trimmed to what it found. A drawn or imported thing becomes a shape like any other.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb
 * @param {{ zMin?: number, zMax?: number, colors?: ArrayLike<number>, x?: number, y?: number, w?: number, h?: number }} [o]
 * @returns {Shape}
 */
export function shapeOfLayer(pb, o = {}) {
  const x0 = Math.max(0, o.x ?? 0), y0 = Math.max(0, o.y ?? 0), x1 = Math.min(pb.w, x0 + (o.w ?? pb.w)), y1 = Math.min(pb.h, y0 + (o.h ?? pb.h));
  const s = blank(x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0)), u = pb.aux, a = pb.albedo;
  const z0 = o.zMin === undefined ? 1 : Math.max(1, Math.round(o.zMin * 255)), z1 = o.zMax === undefined ? 255 : Math.min(255, Math.round(o.zMax * 255));
  const cs = o.colors ? new Set(Array.from(o.colors)) : null;
  for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
    const k = ((y0 + j) * pb.w + x0 + i) * 4, z = u[k];
    if (z === 0 || z < z0 || z > z1) continue;
    if (cs && !cs.has((a[k] << 16) | (a[k + 1] << 8) | a[k + 2])) continue;
    s.m[j * s.w + i] = 1;
  }
  return shapeTrim(s);
}

/**
 * The shape of a tone plate (plate.js): px whose tone index lies in min..max, placed at (x, y) of the buffer.
 * @param {{ w: number, h: number, d: Uint8Array }} P @param {{ min?: number, max?: number, x?: number, y?: number }} [o]
 * @returns {Shape}
 */
export function shapeOfPlate(P, o = {}) {
  const lo = o.min ?? 1, hi = o.max ?? 255, s = blank(o.x ?? 0, o.y ?? 0, P.w, P.h);
  for (let i = 0; i < s.m.length; i++) { const v = P.d[i]; if (v >= lo && v <= hi) s.m[i] = v; }
  return s;
}

/** Is buffer px (x, y) inside the shape? (its part id, 0 outside) @param {Shape} s @param {number} x @param {number} y */
export function shapeHas(s, x, y) {
  const i = x - s.x, j = y - s.y;
  return i >= 0 && j >= 0 && i < s.w && j < s.h ? s.m[j * s.w + i] : 0;
}

/** Number of px in the shape. @param {Shape} s */
export function shapeArea(s) { let n = 0; for (let i = 0; i < s.m.length; i++) if (s.m[i]) n++; return n; }

/** The same shape moved by whole px (shares the mask). @param {Shape} s @param {number} dx @param {number} dy @returns {Shape} */
export function shapeMove(s, dx, dy) { return { x: s.x + Math.round(dx), y: s.y + Math.round(dy), w: s.w, h: s.h, m: s.m, f: s.f ?? null }; }

/** The shape cut to the box of its own px (a copy). @param {Shape} s @returns {Shape} */
export function shapeTrim(s) {
  let x0 = s.w, y0 = s.h, x1 = -1, y1 = -1;
  for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) if (s.m[j * s.w + i]) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
  if (x1 < 0) return blank(s.x, s.y, 0, 0);
  const t = blank(s.x + x0, s.y + y0, x1 - x0 + 1, y1 - y0 + 1);
  for (let j = 0; j < t.h; j++) for (let i = 0; i < t.w; i++) t.m[j * t.w + i] = s.m[(j + y0) * s.w + i + x0];
  return t;
}

/**
 * Combine two shapes: 'or' (union, a's part ids win), 'and' (a where b is too), 'sub' (a where b is not).
 * @param {Shape} a @param {Shape} b @param {'or' | 'and' | 'sub'} op @returns {Shape}
 */
export function shapeOp(a, b, op) {
  if (op !== 'or' && op !== 'and' && op !== 'sub') throw new Error(`shapeOp: unknown op '${op}' (or, and, sub)`);
  const x0 = op === 'or' ? Math.min(a.x, b.x) : a.x, y0 = op === 'or' ? Math.min(a.y, b.y) : a.y;
  const x1 = op === 'or' ? Math.max(a.x + a.w, b.x + b.w) : a.x + a.w, y1 = op === 'or' ? Math.max(a.y + a.h, b.y + b.h) : a.y + a.h;
  const s = blank(x0, y0, x1 - x0, y1 - y0);
  for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) {
    const x = x0 + i, y = y0 + j, va = shapeHas(a, x, y), vb = shapeHas(b, x, y);
    s.m[j * s.w + i] = op === 'or' ? va || vb : op === 'and' ? (vb ? va : 0) : vb ? 0 : va;
  }
  return s;
}

/**
 * Distance to the edge and the runs to it, for a shape (cached on it): what bevels, ridges, wear and edge treatments
 * read. The outside of the box counts as outside the shape.
 * @param {Shape} s @returns {ShapeFields}
 */
export function shapeFields(s) {
  if (s.f) return s.f;
  const W = s.w, H = s.h, N = W * H, m = s.m, raw = new Uint16Array(N), BIG = 60000;
  for (let i = 0; i < N; i++) raw[i] = m[i] ? BIG : 0;
  const at = (/** @type {number} */ x, /** @type {number} */ y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : raw[y * W + x]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (!raw[i]) continue;
    const v = Math.min(at(x - 1, y) + 3, at(x, y - 1) + 3, at(x - 1, y - 1) + 4, at(x + 1, y - 1) + 4);
    if (v < raw[i]) raw[i] = v;
  }
  let max = 0;
  const dist = new Uint8Array(N);
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x; if (!raw[i]) continue;
    const v = Math.min(at(x + 1, y) + 3, at(x, y + 1) + 3, at(x + 1, y + 1) + 4, at(x - 1, y + 1) + 4);
    if (v < raw[i]) raw[i] = v;
    const d = Math.min(255, Math.max(1, Math.round(raw[i] / 3)));
    dist[i] = d; if (d > max) max = d;
  }
  const up = new Uint8Array(N), dn = new Uint8Array(N), lf = new Uint8Array(N), rt = new Uint8Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (!m[i]) continue;
    up[i] = Math.min(255, (y > 0 ? up[i - W] : 0) + 1); lf[i] = Math.min(255, (x > 0 ? lf[i - 1] : 0) + 1);
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x; if (!m[i]) continue;
    dn[i] = Math.min(255, (y < H - 1 ? dn[i + W] : 0) + 1); rt[i] = Math.min(255, (x < W - 1 ? rt[i + 1] : 0) + 1);
  }
  s.f = { dist, raw, up, dn, lf, rt, max };
  return s.f;
}

/** The shape drawn in by `n` px all round (n < 0 is not grown: use a bigger source). @param {Shape} s @param {number} n @returns {Shape} */
export function shapeInset(s, n) {
  const f = shapeFields(s), t = blank(s.x, s.y, s.w, s.h);
  for (let i = 0; i < t.m.length; i++) if (f.dist[i] > n) t.m[i] = s.m[i];
  return t;
}

/**
 * EDGE TREATMENT: no silhouette is a ruled line. Returns a new shape with px taken OFF the edge (never added, so the
 * result stays inside the source: make the source a little generous) by a seeded rule:
 *   'wobble'   the edge wanders in by 0..amp px over `cell` px (a hand-cut or worn line)
 *   'chip'     whole-px bites: one cell in three along the edge loses 1..amp px (breaks, missing pieces)
 *   'scallop'  a row of arcs `cell` px wide and up to `amp` px deep (lobed, tufted, scalloped edges)
 *   'step'     runs of `cell` px each set back by 0..amp whole px (a ragged, stepped line)
 * `sides` limits it to the edges that face one way.
 * @param {Shape} s
 * @param {{ kind?: 'wobble' | 'chip' | 'scallop' | 'step', amp?: number, cell?: number, seed?: number, share?: number,
 *   sides?: 'all' | 'top' | 'bottom' | 'left' | 'right', unit?: any }} [o]
 *   amp px (2 at 640 × 360, scaled) · cell px (8, scaled) · share of the cells a 'chip' bites (0.35)
 * @returns {Shape}
 */
export function shapeEdge(s, o = {}) {
  const S = scaleOf(o.unit), kind = o.kind ?? 'wobble', amp = Math.max(0, o.amp ?? S.px(2)), cell = Math.max(1, o.cell ?? S.px(8));
  const seed = o.seed ?? 0, sides = o.sides ?? 'all', share = o.share ?? 0.35;
  if (!['wobble', 'chip', 'scallop', 'step'].includes(kind)) throw new Error(`shapeEdge: unknown kind '${kind}' (wobble, chip, scallop, step)`);
  const f = shapeFields(s), t = blank(s.x, s.y, s.w, s.h), W = s.w;
  for (let j = 0; j < s.h; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i; if (!s.m[k]) continue;
    const d = f.dist[k];
    t.m[k] = s.m[k];
    if (d > amp + 1 || amp <= 0) continue;
    // the side this px is nearest to: 0 top, 1 bottom, 2 left, 3 right
    const u = f.up[k], b = f.dn[k], l = f.lf[k], r = f.rt[k];
    let side = 0, run = u;
    if (b < run) { side = 1; run = b; } if (l < run) { side = 2; run = l; } if (r < run) { side = 3; run = r; }
    if (sides !== 'all' && sides !== (side === 0 ? 'top' : side === 1 ? 'bottom' : side === 2 ? 'left' : 'right')) continue;
    const x = s.x + i, y = s.y + j, along = side < 2 ? x : y, salt = seed + 521 + side * 7;
    let cutIn = 0;                                        // px removed from this edge at this place
    if (kind === 'wobble') cutIn = valueNoise(x / cell, y / cell, salt) * (amp + 0.99);
    else if (kind === 'chip') {
      const c = Math.floor(along / cell), c2 = Math.floor((side < 2 ? y : x) / Math.max(2, cell * 2));
      cutIn = hash2(c, c2, salt) < share ? 1 + Math.floor(hash2(c, c2, salt + 1) * amp) : 0;
    } else if (kind === 'scallop') {
      const ph = along / cell + hash2(side, 3, salt), q = (ph - Math.floor(ph) - 0.5) * 2;
      cutIn = amp * (1 - Math.sqrt(Math.max(0, 1 - q * q))) * (0.7 + 0.6 * hash2(Math.floor(ph), 5, salt));
    } else cutIn = Math.floor(hash2(Math.floor(along / cell), 9, salt) * (amp + 0.99));
    if (run <= Math.floor(cutIn)) t.m[k] = 0;
  }
  return t;
}

/**
 * The shape as a Surface (the record the edge treatments of surface.js read: erodeEdge, edgeStep, reliefNormals,
 * castKeyShade …), in the SHAPE'S OWN px: pass `ox: shape.x, oy: shape.y` to the functions that take an offset.
 * Fields: solid, dist, distOut, up, dn, lf, rt; the run lists are empty and sky exposure is 1 everywhere.
 * @param {Shape} s @returns {any} a Surface
 */
export function shapeSurface(s) {
  const f = shapeFields(s), W = s.w, H = s.h, N = W * H, solid = new Uint8Array(N);
  for (let i = 0; i < N; i++) solid[i] = s.m[i];
  // distance from an outside px to the shape (chamfer 3-4, in px)
  const raw = new Uint16Array(N);
  for (let i = 0; i < N; i++) raw[i] = solid[i] ? 0 : 60000;
  const at = (/** @type {number} */ x, /** @type {number} */ y) => (x < 0 || y < 0 || x >= W || y >= H ? 60000 : raw[y * W + x]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (raw[i]) raw[i] = Math.min(raw[i], at(x - 1, y) + 3, at(x, y - 1) + 3, at(x - 1, y - 1) + 4, at(x + 1, y - 1) + 4); }
  const distOut = new Uint8Array(N);
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x; if (!raw[i]) continue;
    raw[i] = Math.min(raw[i], at(x + 1, y) + 3, at(x, y + 1) + 3, at(x + 1, y + 1) + 4, at(x - 1, y + 1) + 4);
    distOut[i] = Math.min(255, Math.max(1, Math.round(raw[i] / 3)));
  }
  const tw = Math.ceil(W / 4), th = Math.ceil(H / 4), none = new Uint8Array(tw * th);
  return {
    w: W, h: H, tw, th, solid, back: new Uint8Array(N), backTile: none, dist: f.dist, distOut, up: f.up, dn: f.dn, lf: f.lf, rt: f.rt,
    skyTile: new Float32Array(tw * th).fill(1), roofTile: none, roofed: () => 0, sky: () => 1,
    tops: [], undersides: [], walls: [], slopes: [], ladders: [], corners: [],
    solidAt: (/** @type {number} */ x, /** @type {number} */ y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : solid[y * W + x]),
    distAt: (/** @type {number} */ x, /** @type {number} */ y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : f.dist[y * W + x]),
  };
}

/**
 * Fill a shape with one colour through the buffer's current brush (z-tested like any paint). For a blockout or a
 * mask-only plane; a real surface goes through paintSurface.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @param {Shape} s @param {number} color @returns {number} px asked for
 */
export function shapeFill(pb, s, color) {
  let n = 0;
  for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) if (s.m[j * s.w + i]) { pb.put(s.x + i, s.y + j, color); n++; }
  return n;
}

/**
 * A shape from a PLAN entry (plain JSON): `{ outline: [[fx, fy], …] }` · `{ box: [fx, fy, fw, fh], kind: 'rect' |
 * 'ellipse' }` · `{ mask: name, index }` (a px of masks[name] belongs when its value equals `index`; the mask is
 * stretched over `box`), each with an optional `edge: { kind, amp, cell, sides }`. Positions are fractions of `box`
 * (the scene's box in buffer px); edge lengths are fractions of the frame's shorter side.
 * @param {any} desc @param {ArrayLike<number>} box [x, y, w, h] px
 * @param {{ short?: number, seed?: number, masks?: Record<string, { w: number, h: number, data: ArrayLike<number> }> }} [o]
 *   short: px of the frame's shorter side (the ambient frame's)
 * @returns {Shape}
 */
export function shapeOf(desc, box, o = {}) {
  const bx = box[0], by = box[1], bw = box[2], bh = box[3], F = scaleOf(), short = o.short ?? Math.min(F.w, F.h);
  /** @type {Shape} */ let s;
  if (desc.outline) {
    /** @type {number[]} */ const P = [];
    for (const p of desc.outline) P.push(bx + p[0] * bw, by + p[1] * bh);
    s = shapePoly(P);
  } else if (desc.box) {
    const b = desc.box, x = bx + b[0] * bw, y = by + b[1] * bh, w = b[2] * bw, h = b[3] * bh;
    s = desc.kind === 'ellipse' ? shapeEllipse(x + w / 2, y + h / 2, w / 2, h / 2) : shapeRect(x, y, w, h);
  } else if (desc.mask !== undefined) {
    const M = o.masks && o.masks[desc.mask];
    if (!M) throw new Error(`shapeOf: mask '${desc.mask}' was not handed in (o.masks)`);
    const idx = desc.index ?? 1;
    s = shapeTrim(shapeFn(bx, by, bw, bh, (x, y) => (M.data[Math.min(M.h - 1, Math.floor(((y - by + 0.5) / bh) * M.h)) * M.w + Math.min(M.w - 1, Math.floor(((x - bx + 0.5) / bw) * M.w))] === idx ? 1 : 0)));
  } else throw new Error('shapeOf: a shape needs outline, box or mask');
  const e = desc.edge;
  if (e && e.kind) s = shapeEdge(s, { kind: e.kind, amp: Math.max(1, Math.round((e.amp ?? 0.006) * short)), cell: Math.max(2, Math.round((e.cell ?? 0.022) * short)), sides: e.sides, seed: o.seed ?? 0 });
  return s;
}
