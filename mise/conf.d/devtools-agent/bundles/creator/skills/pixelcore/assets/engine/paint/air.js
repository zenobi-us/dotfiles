// @ts-check
// paint/air — SKY and AIR building blocks baked into a layer (usually the sky layer at z 1.0: unlit, unfogged, exact
// colours), plus the palette helper every translucent volume needs. Everything is a function of the layer px and a
// seed; nothing holds a colour.
//
//   skyGradient(pb, x, y, w, h, tones, o)   banded sky: undulating band edges, narrow dithered seams, an optional glow
//                                           round the sun / moon that lifts the bands near it — never a flat field
//   cloudField(P, o)                        cloud masses as TONE INDICES on a Plate: noise density stretched along x,
//                                           flat-ish bellies, the edge facing the light lit, the far side and belly in
//                                           shade, a 1–2 px rim tone on the lit edge
//   starField(pb, x, y, w, h, colors, o)    1 px stars (the one allowed lone-px exception) in clusters with empty
//                                           stretches, a few brighter 2 px / cross stars that may glow
//   lightCurtain(pb, o)                     a hanging sheet of light (any glowing band in the sky): bright hem, streaks
//                                           that fade away from it in flat levels with dithered seams
//   discBody(pb, cx, cy, r, ramp, o)        a lit disc (moon, planet, sun): whole-step terminator with a dithered seam,
//                                           crescent phase, a few darker patches, haze painted INTO it (never chopped)
//   discCover(disc, front, cx, cy, r, ramp) does the disc still read whole behind what is in front of it: share
//                                           covered, visible pieces, covering px too close to its value
//   veilTones(behind, color, amounts, mode) the colours a translucent (or additive) volume makes over what it covers:
//                                           push them into the palette or the snap turns them into unrelated hues;
//                                           mode 'mix' = mixAir, the hue-safe Oklab mix of fx blend 'mix'
//   mixAir(behind, color, a)                one hue-safe mix (no third hue between far-apart hues)
//
//   const P = new Plate(sky.w, sky.h);
//   cloudField(P, { top: 40, bottom: 130, cover: 0.5, tones: { shade: 1, body: 2, lit: 3, rim: 4 }, light: [-1, -0.4], seed });
//   P.flush(sky, [SKY[3], SKY[4], SKY[6], SKY[8]]);

import { hash2, valueNoise } from '../core/rng.js';
import { scaleOf } from '../core/scale.js';

/** the Scale a painter's px defaults go through: `o.unit` (a k, [w, h] or a Scale), the buffer's own view, or the
 *  ambient frame (core/scale.js). Defaults are written as at 640 × 360; a size you pass is px of your own buffer.
 *  @param {any} pb @param {any} o */
const SC = (pb, o) => scaleOf(o && o.unit !== undefined && o.unit !== null ? o.unit : pb);
import { hexToLinear, linearToHex, rgbToOklab, oklabToRgb, rgbToHex } from '../core/math.js';
import { ditherStep } from './dither.js';

/** 3-octave value noise stretched to full contrast (the sum clusters round 0.5): 0..1 */
const fbm3 = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ seed) => {
  const n = valueNoise(x, y, seed) * 0.55 + valueNoise(x * 2.03 + 7.1, y * 2.03 + 3.3, seed + 1) * 0.3 + valueNoise(x * 4.1 + 1.7, y * 4.1 + 9.2, seed + 2) * 0.15;
  const t = Math.min(1, Math.max(0, (n - 0.22) / 0.56));
  return t * t * (3 - 2 * t);
};

/** Oklab-ish lightness of a 0xRRGGBB colour (relative luminance, cube root): enough to tell the bright end. */
const lightness = (/** @type {number} */ c) => { const l = hexToLinear(c); return Math.cbrt(0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]); };

/**
 * +1 when a glow should move toward the END of `tones`, −1 toward the start.
 * @param {ArrayLike<number>} tones @param {'bright'|'dark'|'end'|'start'} [toward]
 */
function glowDir(tones, toward = 'bright') {
  if (toward === 'end') return 1;
  if (toward === 'start') return -1;
  const n = tones.length;
  if (n < 2) return 1;
  const endBrighter = lightness(tones[n - 1]) >= lightness(tones[0]);
  return (toward === 'dark' ? !endBrighter : endBrighter) ? 1 : -1;
}

/**
 * Banded sky over n tones (first at the top). Band edges undulate (low-frequency noise, `warp` px), every pair of
 * neighbours meets in a dithered seam about `seam` px tall, and an optional glow moves the tone index near a light
 * (sun, moon, a city's glow on low cloud, the bright patch under a water surface) by up to `glow.steps` steps TOWARD
 * THE BRIGHTER END of `tones`, elliptical, falling off as (1 − d)². Any tone order works: dark-at-top (an open sky),
 * bright-at-top (under a surface, a cave mouth, fog lit from above) or bright in the middle. The brighter end is found
 * from the colours; with TONE INDICES (a Plate) the list is just numbers, so say it: `glow.toward` 'end' | 'start'.
 * Solves: skies that are one flat colour or a few wide straight stripes; a glow that darkens a bright-top gradient.
 * @param {import('../gfx/pixelbuf.js').PixelBuf | import('./plate.js').Plate} pb a layer, or a Plate (tones = indices)
 * @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {ArrayLike<number>} tones first at the top (use 6–10 for a full-height sky)
 * @param {{ seam?: number, warp?: number, warpFreq?: number, curve?: number, seed?: number,
 *           glow?: { x: number, y: number, r: number, ry?: number, steps?: number, toward?: 'bright'|'dark'|'end'|'start' },
 *           kind?: 'bayer4'|'bayer8'|'ign' }} [o]
 *   seam px (5) · warp px of band undulation (6) · warpFreq features per px (0.006) · curve > 1 packs the bands toward the
 *   bottom (1) · glow: centre (layer px), radius px, ry (= r), steps (2), toward ('bright': the end of `tones` with the
 *   higher lightness; 'dark' the other one — a storm core, a shadow; 'end' / 'start' by position)
 */
export function skyGradient(pb, x, y, w, h, tones, o = {}) {
  const n = tones.length;
  if (!n) return;
  const S_ = SC(pb, o);
  const seed = o.seed ?? 1, warp = o.warp ?? S_.px(6), f = o.warpFreq ?? 0.006 / S_.k, curve = o.curve ?? 1;
  const bandH = h / Math.max(1, n - 1), width = Math.min(1, (o.seam ?? S_.px(5, 2)) / bandH), g = o.glow;
  const gry = g ? (g.ry ?? g.r) : 1, gst = g ? (g.steps ?? 2) * glowDir(tones, g.toward) : 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const X = x + i, Y = y + j;
    const wy = j + warp * (valueNoise(X * f, 0.5, seed) * 2 - 1 + 0.5 * (valueNoise(X * f * 2.7, Y * 0.004 + 3, seed + 1) * 2 - 1));
    let v = Math.pow(Math.min(1, Math.max(0, wy / Math.max(1, h - 1))), curve) * (n - 1);
    if (g) {
      const dx = (X - g.x) / g.r, dy = (Y - g.y) / gry, d = Math.sqrt(dx * dx + dy * dy);
      if (d < 1) v = Math.max(0, Math.min(n - 1, v + gst * (1 - d) * (1 - d)));
    }
    const s = ditherStep(X, Y, v, { width, kind: o.kind });
    pb.put(X, Y, tones[s < 0 ? 0 : s >= n ? n - 1 : s]);
  }
}

/**
 * Cloud masses as tone indices on a Plate. Density = 3-octave noise stretched by `cell` (wide: banks and streets;
 * tall: towers), shaped by the band [top, bottom] (densest a little above `bottom`: flat bellies) and cut at the
 * `cover` share. Tone per px: `lit` where the density falls toward the light (the edge that faces it), `rim` on the
 * outermost 1–2 px of that edge, `shade` on the far side and in the belly, `body` elsewhere.
 * Solves: empty skies; clouds that read as bubbles (puff discs) or as flat cut-outs.
 * @param {import('./plate.js').Plate} P
 * @param {{ top: number, bottom: number, tones: { shade: number, body: number, lit: number, rim?: number }, seed: number,
 *           cover?: number, cell?: ArrayLike<number>, light?: ArrayLike<number>, x0?: number, x1?: number,
 *           belly?: number, soft?: number }} o
 *   cover 0..1 share of the band that is cloud (0.45) · cell [x, y] px of the big shapes ([90, 22]) · light: direction
 *   TOWARD the light ([-1, -0.5]) · belly px of shade along the underside (4) · soft 0..1 how much the band edges
 *   thin the cloud (0.6)
 */
export function cloudField(P, o) {
  const seed = o.seed, cover = o.cover ?? 0.45, S_ = SC(P, o), cx = o.cell ? o.cell[0] : S_.px(90), cy = o.cell ? o.cell[1] : S_.px(22);
  const x0 = Math.max(0, o.x0 ?? 0), x1 = Math.min(P.w, o.x1 ?? P.w), top = Math.max(0, o.top), bot = Math.min(P.h, o.bottom);
  const lx0 = o.light ? o.light[0] : -1, ly0 = o.light ? o.light[1] : -0.5, ll = Math.hypot(lx0, ly0) || 1;
  const k = Math.max(2, Math.min(cx, cy) * 0.18), lx = (lx0 / ll) * k, ly = (ly0 / ll) * k;
  const soft = o.soft ?? 0.6, belly = o.belly ?? S_.px(4), thr = 1 - cover, band = Math.max(1, bot - top), t = o.tones;
  const dens = (/** @type {number} */ X, /** @type {number} */ Y) => {
    const v = (Y - top) / band;                                       // 0 top … 1 bottom
    if (v <= 0 || v >= 1) return 0;
    const prof = Math.min(1, v / 0.55) * Math.min(1, (1 - v) / 0.12);  // grows down to a firm belly
    return fbm3(X / cx, Y / cy, seed) * (1 - soft + soft * prof);
  };
  for (let Y = top; Y < bot; Y++) for (let X = x0; X < x1; X++) {
    const d = dens(X, Y);
    if (d <= thr) continue;
    const toward = dens(X + lx, Y + ly), away = dens(X - lx, Y - ly);
    let tone = t.body;
    if (toward < d - 0.035) tone = t.lit;
    else if (away < d - 0.05 || dens(X, Y + belly) <= thr) tone = t.shade;
    if (t.rim !== undefined && tone === t.lit && dens(X + lx * 0.4, Y + ly * 0.4) <= thr) tone = t.rim;
    P.put(X, Y, tone);
  }
}

/**
 * Stars: 1 px points grouped by a coarse cluster mask (rich patches, empty stretches), colours picked from `colors`
 * (dim → bright), and `bright` share drawn as a 2×2 or a 5-px cross with `emis` (they bloom a little). Returns the
 * bright stars as a flat [x0, y0, x1, y1, …] array (twinkle them per frame with fx, see references/scenes.md §8.9).
 * Stars are the one lone-pixel exception of the style; keep them off lit cloud and away from the horizon glow.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {ArrayLike<number>} colors dim → bright
 * @param {{ density?: number, bright?: number, emis?: number, seed?: number, mask?: (x: number, y: number) => boolean,
 *           fade?: number }} [o] density: stars per 10 000 px (14) · bright share (0.06) · emis of bright ones (90) ·
 *   mask(x, y) false = no star · fade 0..1: more stars at the top of the rect, fewer at the bottom, same mean (0.7)
 * @returns {number[]}
 */
export function starField(pb, x, y, w, h, colors, o = {}) {
  const seed = o.seed ?? 3, dens = (o.density ?? 14) / 10000, bright = o.bright ?? 0.06, fade = o.fade ?? 0.7, nc = colors.length;
  /** @type {number[]} */ const out = [];
  const emis0 = pb.emis;
  const cell = 6;                                                    // one candidate per 6×6 cell, at most
  for (let cyi = 0; cyi < Math.ceil(h / cell); cyi++) for (let cxi = 0; cxi < Math.ceil(w / cell); cxi++) {
    const X = x + cxi * cell + Math.floor(hash2(cxi, cyi, seed) * cell), Y = y + cyi * cell + Math.floor(hash2(cxi, cyi, seed + 1) * cell);
    if (X >= x + w || Y >= y + h) continue;
    const clump = valueNoise(X * 0.02, Y * 0.02, seed + 2);            // patches ~50 px
    const p = dens * cell * cell * (0.4 + 2.4 * clump * clump) * (1 - fade * (2 * (Y - y) / Math.max(1, h) - 1));
    if (hash2(cxi, cyi, seed + 3) >= p) continue;
    if (o.mask && !o.mask(X, Y)) continue;
    const r = hash2(cxi, cyi, seed + 4);
    if (r < bright) {
      const c = colors[nc - 1], half = colors[Math.max(0, nc - 2)];
      pb.brush({ emis: o.emis ?? 90 });
      if (hash2(cxi, cyi, seed + 5) < 0.5) pb.rect(X, Y, 2, 2, c);
      else { pb.put(X, Y, c); pb.brush({ emis: 0 }); pb.put(X - 1, Y, half); pb.put(X + 1, Y, half); pb.put(X, Y - 1, half); pb.put(X, Y + 1, half); }
      pb.brush({ emis: emis0 });
      out.push(X, Y);
    } else pb.put(X, Y, colors[Math.min(nc - 2 < 0 ? 0 : nc - 2, Math.floor((r - bright) / (1 - bright) * Math.max(1, nc - 1)))]);
  }
  return out;
}

/**
 * A hanging sheet of light: a hem line y(x) = y + amp · noise, streaks running `len` px away from the hem (up with
 * dir −1, down with dir +1), their length and strength varying along x; strength falls with distance from the hem
 * and is resolved to tones[0 … n−1] (faint → bright) with dithered seams. Paint it on the sky layer (exact colours;
 * make the tones with veilTones(…, 'add') over the sky behind). For a moving sheet use fx.plume / fx.veilRect with a
 * tall, narrow noise cell instead (references/scenes.md §8.18).
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb
 * @param {{ x0: number, x1: number, y: number, len: number, tones: ArrayLike<number>, seed: number, amp?: number,
 *           freq?: number, dir?: number, streak?: number, gaps?: number, slant?: number, emis?: number }} o
 *   amp px of hem wave (18) · freq waves per px (0.008) · dir −1 streaks rise from the hem (default) / +1 hang ·
 *   streak px between streaks (3) · gaps 0..1 share of the sheet left dark (0.25) · slant px of sideways lean per px
 *   of length (0) · emis (0)
 */
export function lightCurtain(pb, o) {
  const n = o.tones.length, seed = o.seed, S_ = SC(pb, o), amp = o.amp ?? S_.px(18), f = o.freq ?? 0.008 / S_.k, dir = (o.dir ?? -1) < 0 ? -1 : 1;
  const sw = Math.max(1, o.streak ?? S_.px(3)), gaps = o.gaps ?? 0.25, slant = o.slant ?? 0, emis0 = pb.emis;
  if (!n) return;
  pb.brush({ emis: o.emis ?? emis0 });
  for (let X = Math.max(0, o.x0); X < Math.min(pb.w, o.x1); X++) {
    const u = (X - o.x0) / Math.max(1, o.x1 - o.x0), ends = Math.min(1, u / 0.15, (1 - u) / 0.15);
    const hem = Math.round(o.y + amp * (valueNoise(X * f, 0.5, seed) * 2 - 1) + amp * 0.35 * Math.sin(X * f * 9.1 + seed));
    // strength of the sheet along x: smooth folds, never a hard cut
    const sheet = fbm3(X * f * 1.7, 4.5, seed + 1), fold = Math.min(1, Math.max(0, (sheet - gaps) / 0.3));
    if (fold <= 0) continue;
    const st = fbm3(X / sw, 8.5, seed + 2), st2 = valueNoise(X / (sw * 4), 6.5, seed + 4);      // fine and coarse streaks
    const s0 = ends * fold * (0.35 + 0.4 * st + 0.25 * st2);
    const L = o.len * (0.3 + 0.7 * fbm3(X * 0.03, 2.5, seed + 3)) * (0.55 + 0.45 * st) * (0.4 + 0.6 * ends);
    for (let k = 0; k < L; k++) {
      const fall = 1 - k / L, v = s0 * (k < 2 ? 1.15 : fall * fall * 0.6 + fall * 0.4) * n;   // bright hem, long soft fall
      const Y = hem + dir * k, s = ditherStep(X, Y, v, { width: 0.45 });                     // level 0 = no light
      if (s <= 0) continue;
      pb.put(X + Math.round(slant * k), Y, o.tones[Math.min(n - 1, s - 1)]);
    }
  }
  pb.brush({ emis: emis0 });
}

/**
 * A lit disc: tone by the angle to the light, in whole ramp steps with a dithered terminator; `phase` > 0 eats a
 * crescent from the dark side (those px are left empty, the sky shows); `spots` darker patches of 2–5 px.
 * HAZE in front of it (a fog bank, a cloud wisp, a smoke drift) is painted INTO the disc, never over it as opaque
 * patches: `haze(x, y)` → 0..1 pulls that px's step toward ramp index `hazeTo` by that share, so the disc stays one
 * whole body, dimmed where the haze lies (scenes.md §8.9).
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @param {number} cx @param {number} cy @param {number} r
 * @param {ArrayLike<number>} ramp dark → light
 * @param {{ light?: ArrayLike<number>, phase?: number, spots?: number, seed?: number, from?: number, seam?: number,
 *           haze?: (x: number, y: number) => number, hazeTo?: number, markings?: boolean }} [o]
 *   light: direction TOWARD the light ([-1, -1]) · phase 0..1 (0 full) · spots (4; 0 or `markings: false` = a clean
 *   disc: no darker patches at all) · from: lowest ramp index used (1) ·
 *   seam: dither width in steps (0.35) · haze(x, y) 0..1 · hazeTo: the ramp index the haze pulls toward (`from`)
 */
export function discBody(pb, cx, cy, r, ramp, o = {}) {
  const lx0 = o.light ? o.light[0] : -1, ly0 = o.light ? o.light[1] : -1, ll = Math.hypot(lx0, ly0) || 1, lx = lx0 / ll, ly = ly0 / ll;
  const seed = o.seed ?? 5, phase = o.phase ?? 0, from = o.from ?? 1, n = ramp.length, top = n - 1, spots = o.markings === false ? 0 : o.spots ?? 4;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
    const dx = (x + 0.5 - cx) / r, dy = (y + 0.5 - cy) / r, d2 = dx * dx + dy * dy;
    if (d2 > 1) continue;
    const nz = Math.sqrt(1 - d2), lam = dx * lx + dy * ly + nz * 0.55;   // the light slightly in front
    if (phase > 0) {                                                   // the shadow disc, shifted away from the light
      const sx = dx + lx * 2 * (1 - phase), sy = dy + ly * 2 * (1 - phase);
      if (sx * sx + sy * sy < 1) continue;
    }
    let v = from + (top - from) * Math.max(0, Math.min(1, lam * 0.62 + 0.38));
    for (let k = 0; k < spots; k++) {
      const sx = cx + (hash2(k, 1, seed) * 1.3 - 0.65) * r, sy = cy + (hash2(k, 2, seed) * 1.3 - 0.65) * r;
      const sr = r * (0.12 + 0.18 * hash2(k, 3, seed)), ex = x + 0.5 - sx, ey = y + 0.5 - sy;
      if (ex * ex + ey * ey < sr * sr) { v -= 1; break; }
    }
    if (o.haze) { const a = o.haze(x, y); if (a > 0) v += ((o.hazeTo ?? from) - v) * Math.min(1, a); }
    const s = ditherStep(x, y, v, { width: o.seam ?? 0.35 });
    pb.put(x, y, ramp[Math.max(0, Math.min(top, s))]);
  }
}

const DISC_SEEN = { visible: 0, covered: 0, pieces: 0, nearValue: 0 };
/**
 * How whole a disc (moon, sun, planet) still reads once the layers in front of it are painted: the share of the disc
 * they cover, the number of separate visible PIECES (4-connected), and the share of covering px whose value is
 * within 0.12 luma of the disc's own mean (those read as holes or blotches IN the disc, not as things in front of
 * it). A disc that reads whole: pieces ≤ 2, nearValue ≤ 0.1 (scenes.md §8.9). Bake-time check; returns a shared
 * object (copy what you keep).
 * @param {import('../gfx/pixelbuf.js').PixelBuf} disc the layer the disc is on
 * @param {Array<import('../gfx/pixelbuf.js').PixelBuf>} front the layers drawn in front of it (nearer)
 * @param {number} cx @param {number} cy @param {number} r
 * @param {ArrayLike<number>} [ramp] the disc's ramp: a px of the disc layer inside the disc whose colour is not in it
 *   counts as covered too (clouds or fog painted over the disc on its own layer)
 * @returns {{ visible: number, covered: number, pieces: number, nearValue: number }}
 */
export function discCover(disc, front, cx, cy, r, ramp) {
  const x0 = Math.floor(cx - r), y0 = Math.floor(cy - r), n = Math.ceil(cx + r) - x0 + 1, m = Math.ceil(cy + r) - y0 + 1;
  const seen = new Int32Array(n * m).fill(-1);                        // -1 outside / covered, 0 visible, >0 piece id
  const luma = (/** @type {number} */ c) => (0.2126 * ((c >> 16) & 255) + 0.7152 * ((c >> 8) & 255) + 0.0722 * (c & 255)) / 255;
  let inDisc = 0, cov = 0, sumL = 0, nL = 0;
  /** @type {number[]} */ const covL = [];
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const x = x0 + i, y = y0 + j, dx = x + 0.5 - cx, dy = y + 0.5 - cy;
    if (dx * dx + dy * dy > r * r || !disc.has(x, y)) continue;
    inDisc++;
    let c = -1;
    for (const f of front) if (f.has(x, y)) { c = f.colorAt(x, y); break; }
    if (c < 0 && ramp) { const own = disc.colorAt(x, y); let inRamp = false; for (let k = 0; k < ramp.length; k++) if (ramp[k] === own) inRamp = true; if (!inRamp) c = own; }
    if (c >= 0) { cov++; covL.push(luma(c)); } else { seen[j * n + i] = 0; sumL += luma(disc.colorAt(x, y)); nL++; }
  }
  let pieces = 0;
  const stack = [];
  for (let k = 0; k < n * m; k++) {
    if (seen[k] !== 0) continue;
    pieces++; seen[k] = pieces; stack.push(k);
    while (stack.length) {
      const q = /** @type {number} */ (stack.pop()), i = q % n, j = (q / n) | 0;
      if (i > 0 && seen[q - 1] === 0) { seen[q - 1] = pieces; stack.push(q - 1); }
      if (i < n - 1 && seen[q + 1] === 0) { seen[q + 1] = pieces; stack.push(q + 1); }
      if (j > 0 && seen[q - n] === 0) { seen[q - n] = pieces; stack.push(q - n); }
      if (j < m - 1 && seen[q + n] === 0) { seen[q + n] = pieces; stack.push(q + n); }
    }
  }
  const mean = nL ? sumL / nL : 0;
  let near = 0;
  for (const l of covL) if (Math.abs(l - mean) < 0.12) near++;
  DISC_SEEN.visible = inDisc ? (inDisc - cov) / inDisc : 0; DISC_SEEN.covered = inDisc ? cov / inDisc : 0;
  DISC_SEEN.pieces = pieces; DISC_SEEN.nearValue = cov ? near / cov : 0;
  return DISC_SEEN;
}

/**
 * HUE-SAFE AIR MIX of a veil colour over what it covers, amount a (0..1) — the colour fx blend 'mix' draws. In Oklab:
 * lightness mixes linearly; when the two hues are close (within ~60°) or either is near grey, a, b mix linearly too
 * (pale mist over a blue wall stays bluish); when they are far apart (rust-red smoke over a blue sky, a cyan beam over
 * violet) the result takes the VEIL's hue at (0.35 + 0.65·a) of its chroma, so no grey-violet or other third hue
 * appears midway; in between, a blend of the two. Pure function, same numbers as the shader.
 * @param {number} behind 0xRRGGBB @param {number} color 0xRRGGBB @param {number} a 0..1 @returns {number} 0xRRGGBB
 */
export function mixAir(behind, color, a) {
  const t = Math.max(0, Math.min(1, a));
  const B = rgbToOklab((behind >> 16) & 255, (behind >> 8) & 255, behind & 255), V = rgbToOklab((color >> 16) & 255, (color >> 8) & 255, color & 255);
  const cb = Math.hypot(B[1], B[2]), cv = Math.hypot(V[1], V[2]);
  const cosd = cb > 0.02 && cv > 0.02 ? (B[1] * V[1] + B[2] * V[2]) / (cb * cv) : 1;
  const k = Math.max(0, Math.min(1, 0.5 - cosd)), tc = 0.35 + 0.65 * t;
  const A = (B[1] + (V[1] - B[1]) * t) * (1 - k) + V[1] * tc * k, Bb = (B[2] + (V[2] - B[2]) * t) * (1 - k) + V[2] * tc * k;
  const [r, g, b] = oklabToRgb(B[0] + (V[0] - B[0]) * t, A, Bb);
  return rgbToHex(r, g, b);
}

/**
 * The colours a volume of `color` makes over each colour it covers, at each amount, the way the fx pass draws it:
 * 'alpha' (mist, smoke: behind·(1 − a) + color·a in LINEAR rgb), 'add' (light, shafts, glints: behind + color·a),
 * 'mix' (fx blend 'mix': mixAir, the hue-safe Oklab mix) or 'scatter' (fx blend 'alpha' with style absorb < 1:
 * behind·(1 − a·absorb) + color·a: steam, spray, dust in a beam). Push the result into the palette; without it the
 * snap sends a thin volume over a saturated colour to an unrelated hue. With lit: true pass `color` as it looks
 * under the light where the volume shows most (colour × that light), or one set per light.
 * Which mode: a veil whose colour is far in hue from what it covers (orange smoke over blue-green water, a cyan beam over deep
 * violet) mixes to a grey-violet midway in linear rgb — draw it with `fx.style({ blend: 'mix' })` and give the
 * palette 'mix' tones. Same-family veils (pale mist over a blue-grey wall) are fine as 'alpha'. The ENGINE's air
 * (env shafts, depth fog) over a painted sky or water has its own helper: airRamps (gfx/palette.js).
 * @param {ArrayLike<number>} behind colours as they appear in the frame (sky px are exact; lit planes ≈ albedo × light)
 * @param {number} color @param {ArrayLike<number>} amounts e.g. [0.33, 0.67, 1] = the veil's levels × its alpha
 * @param {'alpha'|'add'|'mix'|'scatter'} [mode]
 * @param {number} [absorb] 'scatter' only: the fx style's absorb (default 0.35)
 * @returns {number[]} unique colours, ordered behind-major
 */
export function veilTones(behind, color, amounts, mode = 'alpha', absorb = 0.35) {
  const c = hexToLinear(color), out = [], seen = new Set();
  for (let i = 0; i < behind.length; i++) {
    const b = hexToLinear(behind[i]);
    for (let k = 0; k < amounts.length; k++) {
      const a = amounts[k];
      const keep = mode === 'add' ? 1 : mode === 'scatter' ? 1 - a * absorb : 1 - a;
      const h = mode === 'mix' ? mixAir(behind[i], color, a)
        : linearToHex([b[0] * keep + c[0] * a, b[1] * keep + c[1] * a, b[2] * keep + c[2] * a]);
      if (!seen.has(h)) { seen.add(h); out.push(h); }
    }
  }
  return out;
}

