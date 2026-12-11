// @ts-check
// paint/hang — things that HANG: strands, drips/beards, slack cables and loops, roots that branch downward, and
// clusters of them under every underside of a buffer. Baked (static) on the layers; the sway helpers at the bottom
// move the same shapes per frame (draw those with the Batch in front of / on the play plane — nothing behind the play
// plane may move with time: the background must stay rigid).
//
// Rules from the style's measurements:
//   * hang in CLUSTERS with RESTS (a slow mask decides where), lengths long-tailed (many short, few long);
//   * no 1 px tips or lone px: strands of 6 px and more end in a 2 px tip; a 1 px strand steps through an EDGE,
//     never a corner, so every px keeps a 4-neighbour of its own colour;
//   * a strand never crosses a floor below: once it has left the solid it stops at the next solid px;
//   * occluder follows the collision mask (over solid: blocks light like the solid; in air: blocks nothing).
//
//   hangUnder(pb, { colors: [body, tip], density: 0.35, max: 14, seed });   // beards under every underside in pb
//   strand(pb, x, y, 18, [c0, c1, tip], { solid: S.solid, w: S.w, sway: 0.06, seed });
//   cable(pb, x0, y0, x1, y1, { sag: 14, color });                           // slack line between two anchors

import { scaleOf } from '../core/scale.js';
import { hash2, valueNoise } from '../core/rng.js';

/**
 * z-tested put for decoration whose OCCLUDER follows a mask: over a solid px (mask ≠ 0) it blocks light, in the air it
 * does not. Without a mask it keeps the occluder of what it lands on (0 in empty px).
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @param {number} x @param {number} y @param {number} color
 * @param {Uint8Array | null} [solid] per px mask of pb's size (e.g. surface.solid for the play layer)
 */
export function decoPut(pb, x, y, color, solid) {
  if (x < 0 || y < 0 || x >= pb.w || y >= pb.h) return;
  const p = y * pb.w + x, i = p * 4, dz = pb.aux[i];
  if (pb.ztest && dz !== 0 && dz < pb.zb) return;
  const occ = pb.occ;
  pb.occ = solid ? (solid[p] ? 255 : 0) : dz !== 0 ? pb.albedo[i + 3] : 0;
  pb.put(x, y, color);
  pb.occ = occ;
}

/**
 * One hanging strand from (x, y), 1 px wide, `len` px: colours[0] on the upper 45 %, colours[1] below, colours[2] on
 * the 2 px tip (strands ≥ 6 px). `sway` = chance per 2 px to step sideways (0 = plumb), stepping through an edge.
 * With `solid` (+ `w` = its row width) it stops at the next solid px once it has left the solid it started in.
 * Uses pb's current brush depth/emissive; normal flat. Returns the px drawn.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @param {number} x @param {number} y @param {number} len
 * @param {number[]} colors [root, lower, tip] (1–3 colours)
 * @param {{ solid?: Uint8Array | null, w?: number, sway?: number, seed?: number }} [o]
 */
export function strand(pb, x, y, len, colors, o = {}) {
  const solid = o.solid || null, W = o.w ?? pb.w, sway = o.sway ?? 0, seed = o.seed ?? 0;
  const c0 = colors[0], c1 = colors[1] ?? c0, c2 = colors[2] ?? c1;
  const nx = pb.nx, ny = pb.ny;
  pb.nx = 128; pb.ny = 128;
  let left = false, xx = x | 0, drawn = 0;
  const tip = len >= 6 ? len - 2 : len;
  for (let k = 0; k < len; k++) {
    const yy = (y | 0) + k;
    if (yy >= pb.h) break;
    if (sway > 0 && k > 1 && (k & 1) === 0 && hash2(x + k, yy, seed) < sway * 2) {
      const nxx = xx + (hash2(yy, x, seed + 1) < 0.5 ? -1 : 1);
      if (nxx >= 0 && nxx < pb.w) { decoPut(pb, nxx, yy - 1, k - 1 >= tip ? c2 : k - 1 < len * 0.45 ? c0 : c1, solid); xx = nxx; }
    }
    if (xx < 0 || xx >= pb.w) break;
    if (solid) { if (!solid[yy * W + xx]) left = true; else if (left) break; }
    decoPut(pb, xx, yy, k >= tip ? c2 : k < len * 0.45 ? c0 : c1, solid);
    drawn++;
  }
  pb.nx = nx; pb.ny = ny;
  return drawn;
}

/**
 * Tapered drip / beard: `w0` px wide at the root narrowing to 1 (1–3: stepped; 4+: smooth taper), the left column in
 * the lit colour, the rest shaded, a 2 px tip. Same stop rule as strand(). Non-occluding in air.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @param {number} x @param {number} y @param {number} len @param {number} w0
 * @param {number[]} colors [lit, shade, tip]
 * @param {{ solid?: Uint8Array | null, w?: number }} [o]
 */
export function drip(pb, x, y, len, w0, colors, o = {}) {
  const solid = o.solid || null, W = o.w ?? pb.w;
  const cLit = colors[0], cSh = colors[1] ?? cLit, cTip = colors[2] ?? cSh;
  const nx = pb.nx, ny = pb.ny;
  pb.nx = 128; pb.ny = 128;
  let left = false;
  for (let k = 0; k < len; k++) {
    const yy = (y | 0) + k;
    if (yy >= pb.h || x < 0 || x >= pb.w) break;
    if (solid) { if (!solid[yy * W + (x | 0)]) left = true; else if (left) break; }
    const w = w0 > 3 ? Math.max(1, Math.round(w0 * Math.pow(1 - k / len, 1.25)))
      : k < len * 0.28 ? w0 : k < len * 0.55 ? (w0 > 1 ? w0 - 1 : 1) : 1;
    const xl = (x | 0) - ((w - 1) >> 1);
    for (let j = 0; j < w; j++) decoPut(pb, xl + j, yy, k >= len - 2 && len >= 5 ? cTip : j === 0 && w > 2 ? cLit : cSh, solid);
  }
  pb.nx = nx; pb.ny = ny;
}

/**
 * Slack line between two anchors (cable, rope, vine loop, chain silhouette, a line of hung cloth): a parabola that sags `sag`
 * px at its middle, 1 px, the vertical steps filled so it stays connected, z-tested with pb's brush.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1
 * @param {{ sag?: number, color: number, solid?: Uint8Array | null, thick?: number }} o thick 2 = a second row under it
 */
export function cable(pb, x0, y0, x1, y1, o) {
  const sag = o.sag ?? Math.abs(x1 - x0) * 0.12, color = o.color, solid = o.solid || null, th = o.thick ?? 1;
  if (x1 < x0) { let t = x0; x0 = x1; x1 = t; t = y0; y0 = y1; y1 = t; }
  const n = Math.max(1, Math.round(x1 - x0));
  let py = Math.round(y0);
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = Math.round(x0) + i, y = Math.round(y0 + (y1 - y0) * t + sag * 4 * t * (1 - t));
    const step = y >= py ? 1 : -1;
    for (let yy = y === py ? y : py + step; ; yy += step) {
      decoPut(pb, x, yy, color, solid);
      if (th > 1) decoPut(pb, x, yy + 1, color, solid);
      if (yy === y) break;
    }
    py = y;
  }
}

/**
 * Root / tendril / crack that grows DOWN (or along `dir`) from (x, y) and forks: each segment wanders by a slow noise,
 * thins by `taper` per fork, and stops at `len` px or at the next solid (with `solid`). Width w0 px at the start
 * (1–3). Deterministic per seed. Solves: roots under earth, ice cracks, lightning scars, veins, vines down a wall.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @param {number} x @param {number} y
 * @param {{ len?: number, w0?: number, forks?: number, spread?: number, color: number, tip?: number, seed?: number,
 *           dir?: [number, number], solid?: Uint8Array | null, w?: number, unit?: any }} o
 *   len px (24 at 640 × 360, scaled with the frame) · w0 px (2: a line weight, whole px)
 */
export function roots(pb, x, y, o) {
  const len = o.len ?? scaleOf(o.unit ?? pb).px(24), forks = o.forks ?? 2, spread = o.spread ?? 0.7, seed = o.seed ?? 0;
  const col = o.color, tip = o.tip ?? col, solid = o.solid || null, W = o.w ?? pb.w;
  const dx0 = o.dir ? o.dir[0] : 0, dy0 = o.dir ? o.dir[1] : 1;
  /** @type {Array<[number, number, number, number, number, number]>} x, y, angle, length, width, depth */
  const stack = [[x, y, Math.atan2(dy0, dx0), len, o.w0 ?? 2, 0]];
  let guard = 0;
  while (stack.length && guard++ < 64) {
    const [sx, sy, a0, L, w, d] = /** @type {[number, number, number, number, number, number]} */ (stack.pop());
    let px = sx, py = sy, a = a0, left = false;
    let lx = Math.round(px), ly = Math.round(py);
    for (let k = 0; k < L; k++) {
      a = a0 + (valueNoise(k * 0.09, d * 7.3 + sx * 0.01, seed) - 0.5) * 1.4;
      px += Math.cos(a); py += Math.sin(a);
      const ix = Math.round(px), iy = Math.round(py);
      if (ix < 0 || iy < 0 || ix >= pb.w || iy >= pb.h) break;
      if (solid) { if (!solid[iy * W + ix]) left = true; else if (left) break; }
      const c = k >= L - 2 ? tip : col, ww = Math.max(1, Math.round(w * (1 - (0.5 * k) / L)));
      if (ix !== lx && iy !== ly) decoPut(pb, lx, iy, c, solid);                    // step through an edge
      for (let j = 0; j < ww; j++) decoPut(pb, ix + j, iy, c, solid);
      lx = ix; ly = iy;
      if (d < forks && k > 4 && k === Math.round(L * (0.35 + 0.3 * hash2(d, sx | 0, seed + 3)))) {
        const s = hash2(k, d, seed + 5) < 0.5 ? -1 : 1;
        stack.push([px, py, a + s * spread * (0.6 + 0.4 * hash2(d, k, seed + 6)), Math.round((L - k) * (0.5 + 0.3 * hash2(k, d + 1, seed))), Math.max(1, w - 1), d + 1]);
      }
    }
  }
}

/**
 * Clusters of hanging strands under EVERY underside already in a buffer (px filled with empty below), in a window.
 * A slow mask along x gathers them (rests between clusters), lengths are long-tailed, long ones taper (2 px wide
 * upper part when `lock` > 0). Only empty px are written (it never paints over what is there). Allocates its list
 * of underside px once per call (bake time).
 * Solves: beards, icicles, drips, roots, cobwebs, weed fringes under ledges, eaves, branches, ceilings.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb
 * @param {{ colors: number[], density?: number, min?: number, max?: number, scale?: number, lock?: number, seed?: number,
 *           x0?: number, x1?: number, y0?: number, y1?: number, from?: (x: number, y: number) => boolean }} o
 *   colors [body, tip] · density 0..1 (0.35) · min/max px (2 / 12; max and the cluster size scale with the frame,
 *   `unit` pins it) · scale: cluster frequency per px (0.06) ·
 *   lock: share of strands that are 2 px wide at the top (0.3) · from: only hang from px where this is true
 * @returns {number} strands drawn
 */
export function hangUnder(pb, o) {
  const SC = scaleOf(/** @type {any} */ (o).unit ?? pb);
  const density = o.density ?? 0.35, min = o.min ?? 2, max = o.max ?? SC.px(12, 4), sc = o.scale ?? 0.06 / SC.k, seed = o.seed ?? 0, lock = o.lock ?? 0.3;
  const body = o.colors[0], tip = o.colors[1] ?? body;
  const x0 = Math.max(0, o.x0 ?? 0), x1 = Math.min(pb.w - 1, o.x1 ?? pb.w - 1);
  const y0 = Math.max(0, o.y0 ?? 0), y1 = Math.min(pb.h - 2, o.y1 ?? pb.h - 2);
  /** @type {number[]} */ const und = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (pb.has(x, y) && !pb.has(x, y + 1) && (!o.from || o.from(x, y))) und.push(x, y);
  const ztest = pb.ztest;
  let n = 0;
  for (let i = 0; i < und.length; i += 2) {
    const x = und[i], y = und[i + 1];
    const cl = valueNoise(x * sc, y * 0.05, seed);
    if (cl < 0.44) continue;                                            // rest
    if (hash2(x, y, seed + 1) > density * (cl - 0.34) * 2.6) continue;
    const len = Math.round(min + Math.pow(hash2(x, y, seed + 2), 1.8) * (max - min) * (0.45 + cl * 0.8));
    if (len < 1) continue;
    const wide = len >= 5 && hash2(x, y, seed + 3) < lock ? Math.ceil(len * 0.5) : 0;
    for (let j = 1; j <= len; j++) {
      const c = j > len - 2 && len >= 4 ? tip : body;
      if (!pb.has(x, y + j)) pb.put(x, y + j, c); else break;
      if (j <= wide && !pb.has(x + 1, y + j)) pb.put(x + 1, y + j, c);
    }
    n++;
  }
  pb.ztest = ztest;
  return n;
}

// ---- motion (per-frame, for strands drawn with the Batch on / in front of the play plane) ---------------------------

/**
 * Ambient wind in about −1..1 at world x and time t (s): a slow swell + gust ripple travelling along x. `rate` scales
 * time per object (use windRate(seed) so things do not sway in lockstep).
 * @param {number} x @param {number} t @param {number} [rate]
 */
export function windAt(x, t, rate = 1) {
  t *= rate;
  return Math.sin(t * 0.83 + x * 0.011) * 0.55 + Math.sin(t * 1.9 + x * 0.037 + 1.3) * 0.28 + Math.sin(t * 4.3 + x * 0.09) * 0.1;
}

/** Per-object wind time scale 0.8..1.2 from a seed. @param {number} seed */
export const windRate = (seed) => 0.8 + 0.4 * hash2(seed | 0, 0x77d);

/**
 * Sideways offset (px) of the point `k` px down a strand of `len` px hanging from a pinned root, for a wind value w
 * (windAt): grows with the square of the distance from the root (a pendulum shape), `amp` px at the tip.
 * Measured good sway: p50 ≈ 1.5 px, p90 ≈ 3.5 px at the tip. Round the result when you draw.
 * @param {number} k @param {number} len @param {number} w @param {number} [amp]
 */
export const swayAt = (k, len, w, amp = 2.5) => { const u = len > 0 ? k / len : 0; return u * u * w * amp; };
