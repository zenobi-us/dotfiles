// @ts-check
// paint/calm — keeping BIG CALM AREAS alive (open water, a big sky, a plain far plane, a wall lost in haze) without
// busy noise. A calm area reads rich when it has a few LARGE soft shapes in 2–3 close values with clean seams, a few
// lines that follow the surface (rows of streaks), and light that moves over it (caustics, shimmer: fx, per frame).
// It reads dead as one flat colour, and noisy as speckle. Everything is a function of the layer px and a seed.
//
//   softField(pb, x, y, w, h, tones, o)    large soft structure: a slow gradient (`from` → `to` in tone steps) plus big
//                                          low-frequency shapes (`cell` px, `amp` steps), resolved to whole steps with
//                                          narrow dithered seams — 2–3 values across the area, never speckle
//   streakField(pb, x, y, w, h, colors, o) horizontal dashes in rows: swell lines and glitter on water, wind streaks,
//                                          thin cloud wisps. Rows pack toward a horizon (`gap` far → near), dashes grow
//                                          longer toward the viewer, cluster in runs, and crowd into a lit path (`focus`)
//
// Both take a PixelBuf (colours) or a Plate (tone indices; flush later) — they only call put().
// SIZES: the px defaults (shape cells, the warp, row gaps, dash lengths) are written as at 640 × 360 and scale with the
// frame the buffer is baked for (core/scale.js; `unit` pins it). A seam, a dash's height and the closest rows stay
// whole px. A size you pass is px of your own buffer.
// Light over a calm area is drawn per frame, not baked: fx.caustic (the net under a moving surface), fx.shimmer (rows
// of the frame shifted a px: heat, water, a glass pane), fx.veil (mist), particles (motes). references/scenes.md §8.21.
//
//   softField(L, 0, 120, W, 240, WATER.slice(2, 6), { from: 0.4, to: 2.6, amp: 1.2, cell: [180, 26], seed });
//   streakField(L, 0, 150, W, 210, [WATER[5], WATER[6]], { gap: [2, 8], len: [5, 34], focus: { x: 420, w: 90 }, seed });

import { hash2, valueNoise } from '../core/rng.js';
import { scaleOf } from '../core/scale.js';
import { ditherStep } from './dither.js';

/** 2-octave value noise stretched to full contrast (the sum clusters round 0.5): 0..1, smooth */
const soft2 = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ seed) => {
  const n = valueNoise(x, y, seed) * 0.7 + valueNoise(x * 2.07 + 5.3, y * 2.07 + 1.9, seed + 1) * 0.3;
  const t = Math.min(1, Math.max(0, (n - 0.2) / 0.6));
  return t * t * (3 - 2 * t);
};

/**
 * LARGE SOFT STRUCTURE over a calm area: value (in tone steps) = a slow gradient from `from` (top) to `to` (bottom)
 * + `amp` × (big low-frequency shapes − 0.5), resolved to whole steps; neighbouring steps meet in a dithered seam
 * about `seam` PX wide wherever it falls (a slow slope would otherwise smear a seam into a wide checker), so the area
 * holds 2–3 clean values with soft-edged shapes, never speckle.
 * Shapes are `cell` px ([w, h]: wide and flat for water and sky, round for a haze wall); `warp` bends the gradient.
 * Solves: open water / a big sky / a far plane / a fogged wall that reads as one flat colour.
 * @param {{ put(x: number, y: number, v: number): any }} pb a PixelBuf (tones = colours) or a Plate (tones = indices)
 * @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {ArrayLike<number>} tones the steps (first = index 0)
 * @param {{ from?: number, to?: number, amp?: number, cell?: ArrayLike<number>, seam?: number, warp?: number,
 *           curve?: number, seed?: number, kind?: 'bayer4'|'bayer8'|'ign', mask?: (x: number, y: number) => boolean, unit?: any }} [o]
 *   from / to: value in steps at the top / bottom (0 / n − 1) · amp: steps of shape relief (1.2) · cell px of the shapes
 *   ([160, 32]) · seam: px of dithered seam (2; 0 = hard edges) · warp px the gradient bends (8) · curve > 1 packs the gradient
 *   toward the bottom (1) · mask(x, y) false = leave the px
 * @returns {number} px written
 */
export function softField(pb, x, y, w, h, tones, o = {}) {
  const n = tones.length;
  if (!n) return 0;
  const from = o.from ?? 0, to = o.to ?? n - 1, amp = o.amp ?? 1.2, seed = o.seed ?? 1, curve = o.curve ?? 1;
  const S = scaleOf(/** @type {any} */ (o).unit ?? pb);
  const cx = o.cell ? o.cell[0] : S.px(160), cy = o.cell ? o.cell[1] : S.px(32), warp = o.warp ?? S.px(8), seam = o.seam ?? 2;
  const val = (/** @type {number} */ X, /** @type {number} */ Y) => {
    const wy = Y - y + warp * (valueNoise(X * 0.007, 0.5, seed + 5) * 2 - 1);
    const t = Math.pow(Math.min(1, Math.max(0, wy / Math.max(1, h - 1))), curve);
    return from + (to - from) * t + amp * (soft2(X / cx, Y / cy, seed) - 0.5);
  };
  let count = 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const X = x + i, Y = y + j;
    if (o.mask && !o.mask(X, Y)) continue;
    const v = val(X, Y);
    // the seam is `seam` PX wide wherever it falls: its width in steps = px × the local slope of the value
    const g = Math.max(Math.abs(val(X + 1, Y) - v), Math.abs(val(X, Y + 1) - v));
    const s = ditherStep(X, Y, Math.max(0, Math.min(n - 1, v)), { width: Math.min(0.6, seam * g), kind: o.kind });
    pb.put(X, Y, tones[s < 0 ? 0 : s >= n ? n - 1 : s]);
    count++;
  }
  return count;
}

/**
 * ROWS OF STREAKS: horizontal dashes on rows that are `gap[0]` px apart at the top (far: the horizon) and `gap[1]` px
 * at the bottom (near), dashes `len[0]` → `len[1]` px long on average (long-tailed), `density` share of each row
 * covered, in runs (a coarse noise switches stretches on and off, so rows never read as a ruled grid). A `focus`
 * column (a lit path under the sun / moon / a lamp) crowds the dashes and picks the brighter colours. Near rows may
 * be 2 px thick (`thick`). Colour per dash from `colors` (dim → bright), never a lone px (dashes ≥ 2 px).
 * Solves: open water that is a flat fill; a calm sky with nothing moving the eye; glitter / swell lines by hand.
 * @param {{ put(x: number, y: number, v: number): any }} pb a PixelBuf (colours) or a Plate (tone indices)
 * @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {ArrayLike<number>} colors dim → bright
 * @param {{ gap?: ArrayLike<number>, len?: ArrayLike<number>, density?: number, persp?: number, thick?: number,
 *           focus?: { x: number, w: number, boost?: number }, runs?: number, seed?: number,
 *           mask?: (x: number, y: number) => boolean, unit?: any }} [o]
 *   gap px between rows [far, near] ([2, 7]) · len mean dash px [far, near] ([5, 26]) · density 0..1 (0.3) · persp > 1
 *   keeps rows tight longer before they open up (1.6) · thick: rows ≥ this gap get 2 px dashes (0 = never) · focus:
 *   centre x, half width px, boost (3: density × up to 1 + boost) · runs 0..1 share of each row switched off in
 *   stretches (0.45) · mask(x, y) false = no dash px
 * @returns {number} dashes drawn
 */
export function streakField(pb, x, y, w, h, colors, o = {}) {
  const nc = colors.length;
  if (!nc || h <= 0 || w <= 0) return 0;
  const S = scaleOf(/** @type {any} */ (o).unit ?? pb);
  const seed = o.seed ?? 1, g0 = o.gap ? o.gap[0] : 2, g1 = o.gap ? o.gap[1] : S.px(7, 3), l0 = o.len ? o.len[0] : S.px(5, 3), l1 = o.len ? o.len[1] : S.px(26, 6);
  const dens = Math.max(0.02, Math.min(0.95, o.density ?? 0.3)), persp = o.persp ?? 1.6, thick = o.thick ?? 0;
  const runs = o.runs ?? 0.45, F = o.focus, boost = F ? (F.boost ?? 3) : 0;
  let count = 0, row = 0;
  for (let yy = 0; yy < h; row++) {
    const t = Math.pow(yy / Math.max(1, h - 1), persp), gap = g0 + (g1 - g0) * t, L = l0 + (l1 - l0) * t;
    const Y = y + Math.round(yy), th = thick > 0 && gap >= thick ? 2 : 1;
    let X = x - Math.floor(hash2(row, 1, seed) * L * 2);
    let k = 0;
    while (X < x + w) {
      const hl = hash2(row, k * 2 + 3, seed), hg = hash2(row, k * 2 + 4, seed);
      const len = Math.max(2, Math.round(L * (0.35 + 1.3 * hl * hl)));
      const fd = F ? Math.max(0, 1 - Math.abs(X + len / 2 - F.x) / Math.max(1, F.w)) : 0, f2 = fd * fd;
      const d = Math.min(0.95, dens * (1 + boost * f2));
      const on = valueNoise((X + len / 2) / (L * 6 + 30), row * 0.37, seed + 7) > runs * (1 - 0.8 * f2);
      if (on) {
        const ci = Math.min(nc - 1, Math.floor(Math.min(0.999, hash2(row, k * 2 + 5, seed) * 0.75 + f2 * 0.6) * nc));
        let drawn = 0;
        for (let i = 0; i < len; i++) {
          const px = X + i;
          if (px < x || px >= x + w) continue;
          for (let r = 0; r < th; r++) {
            const py = Y + r;
            if (py >= y + h || (o.mask && !o.mask(px, py))) continue;
            pb.put(px, py, colors[ci]); drawn++;
          }
        }
        if (drawn >= 2) count++;
      }
      X += len + Math.max(1, Math.round(len * (1 - d) / d * (0.5 + hg)));
      k++;
    }
    yy += Math.max(1, gap * (0.75 + 0.5 * hash2(row, 2, seed)));
  }
  return count;
}
