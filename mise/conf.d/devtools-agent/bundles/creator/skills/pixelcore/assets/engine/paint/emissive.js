// @ts-check
// paint/emissive — EMISSIVE ACCENTS baked into layers: windows, signs / strips, embers / sparks / glints.
//
// Conventions (how the renderer reads a baked px):
//   * aux emissive byte (pb.brush({ emis })) 0..255 = the px's own glow: drawn as albedo × emis × 4 × env.emissiveGain,
//     seen by the bloom, and — by default — it also feeds the 2D light (GI) as a light source.
//   * a CONSTANT light level for the GI that differs from the glow (flickering / breathing emitters must not make the
//     scene's light boil): occluder byte = emisGIOcc(level) with emis > 0 (the same bytes Batch styles use for emisGI).
//     emisGIOcc(0) = glows but casts no light.
//   * emitters you can walk through: occ 0. Emissive px are never outlined / rimmed / weathered by the kit.
//   * keep glow colours IN your palette (a lit window that has no palette entry snaps to an unrelated hue), and keep
//     non-emissive values under env.litClamp so lit surfaces never reach the emissive colours.
//   * a light SOURCE needs a few px: a 1 px window is a speck; ≥ 2×2 (≥ 30–40 px at high value for a flame that must
//     read as fire).
//
//   const blocks = skyline(P, {...});                     // backdrop.js
//   for (const b of blocks) windowGrid(layer, b[0], b[1], b[2], b[3], { colors: [warmLit, warmDim], dark: wallDark, seed });

import { scaleOf } from '../core/scale.js';
import { hash2, valueNoise } from '../core/rng.js';
import { EGI_STEPS } from '../gfx/batch.js';

/**
 * Occluder byte that carries a constant GI level (0..255) for an emissive baked px (same encoding as Batch emisGI).
 * @param {number} level
 */
export const emisGIOcc = (level) => 1 + Math.round((level < 0 ? 0 : level > 255 ? 255 : level) * EGI_STEPS / 255);

/**
 * WINDOWS on a facade rect: a grid of `pw`×`ph` px panes (default 2×3) with `gx`/`gy` spacing and a margin; each pane lit
 * with probability `lit` — lit panes cluster by FLOOR and by a slow field (whole floors on, others off: reads as life,
 * not noise); lit panes take colors[0] (or colors[1] for a dimmer share `dim`) with emissive `emis`, unlit ones `dark`
 * (non-emissive; omit to leave them unpainted). A lit pane may get a 1 px sill/frame split (`mullion`).
 * Uses pb's current depth; writes emis per pane and restores the brush.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {{ colors: number[], dark?: number, seed?: number, pw?: number, ph?: number, gx?: number, gy?: number, margin?: number,
 *           lit?: number, dim?: number, emis?: number, emisGI?: number, mullion?: number, unit?: any }} o
 *   pw × ph, gx / gy and margin are as at 640 × 360 and grow with the frame; a pane is never under 2 px either way
 * @returns {number} lit panes
 */
export function windowGrid(pb, x, y, w, h, o) {
  const S = scaleOf(o.unit ?? pb);
  const pw = o.pw ?? S.px(2, 2), ph = o.ph ?? S.px(3, 2), gx = o.gx ?? S.px(3, 2), gy = o.gy ?? S.px(4, 2), m = o.margin ?? S.px(3), seed = o.seed ?? 0;
  const litP = o.lit ?? 0.35, dimP = o.dim ?? 0.35, emis = o.emis ?? 200;
  const occ0 = pb.occ, emis0 = pb.emis;
  let n = 0, row = 0;
  for (let yy = y + m; yy + ph <= y + h - m; yy += ph + gy, row++) {
    const floorOn = hash2(row, (x / 8) | 0, seed + 3) < 0.5 + (litP - 0.35);
    for (let xx = x + m, col = 0; xx + pw <= x + w - m; xx += pw + gx, col++) {
      const field = valueNoise(xx * 0.05, yy * 0.08, seed + 5);
      const p = litP * (floorOn ? 1.6 : 0.4) * (0.5 + field);
      if (hash2(xx, yy, seed + 7) < p) {
        const c = hash2(yy, xx, seed + 9) < dimP && o.colors.length > 1 ? o.colors[1] : o.colors[0];
        pb.emis = emis; pb.occ = o.emisGI !== undefined ? emisGIOcc(o.emisGI) : 0;
        pb.rect(xx, yy, pw, ph, c);
        if (o.mullion !== undefined && pw >= 3) { pb.emis = 0; pb.occ = 0; pb.vline(xx + (pw >> 1), yy, yy + ph - 1, o.mullion); }
        n++;
      } else if (o.dark !== undefined) {
        pb.emis = 0; pb.occ = occ0;
        pb.rect(xx, yy, pw, ph, o.dark);
      }
    }
  }
  pb.occ = occ0; pb.emis = emis0;
  return n;
}

/**
 * A glowing SIGN / STRIP / SCREEN: a frame of `frame` colour (non-emissive, 1 px) around an emissive face; the face
 * carries `marks` — short horizontal strokes 1–3 px long on rows `pitch` apart in `ink` (a readable texture of "text"
 * or "data" without real letters; use the font module for real words). `dead` 0..1: the chance of a dead run, a 2–4 px
 * stripe of the face left dark (a broken tube) chosen by seed.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {{ face: number, ink?: number, frame?: number, emis?: number, inkEmis?: number, emisGI?: number, pitch?: number, seed?: number, dead?: number, unit?: any }} o
 *   pitch px between rows of marks (3 at 640 × 360, scaled, never under 2)
 */
export function glowSign(pb, x, y, w, h, o) {
  const occ0 = pb.occ, emis0 = pb.emis, seed = o.seed ?? 0;
  if (o.frame !== undefined) { pb.emis = 0; pb.rect(x - 1, y - 1, w + 2, h + 2, o.frame); }
  pb.emis = o.emis ?? 160; pb.occ = o.emisGI !== undefined ? emisGIOcc(o.emisGI) : 0;
  pb.rect(x, y, w, h, o.face);
  if (o.ink !== undefined) {
    pb.emis = o.inkEmis ?? 230;
    const pitch = o.pitch ?? scaleOf(o.unit ?? pb).px(3, 2);
    for (let r = 1; r + 1 < h; r += pitch) {
      let cx = x + 1 + (hash2(r, 1, seed) < 0.4 ? 1 : 0);
      while (cx < x + w - 1) {
        const len = 2 + Math.floor(hash2(cx, r, seed) * 2.2);
        for (let i = 0; i < len && cx + i < x + w - 1; i++) pb.put(cx + i, y + r, o.ink);
        cx += len + 1 + (hash2(cx, r + 3, seed) < 0.35 ? 1 : 0);
      }
    }
  }
  if (o.dead && hash2(seed, 77) < o.dead) {
    const dx = x + Math.floor(hash2(seed, 78) * Math.max(1, w - 3));
    pb.emis = 0;
    pb.rect(dx, y, 2 + Math.floor(hash2(seed, 79) * 3), h, o.face);
  }
  pb.occ = occ0; pb.emis = emis0;
}

/**
 * EMBERS / SPARKS / GLINTS / STARS: hot points in 2 px clumps (a horizontal or vertical pair, sometimes a plus of 5),
 * scattered in a rect where a mask allows, brightness falling with a long tail (a few hot, many dim). colors =
 * [dim, mid, hot]; emis rises with heat. Non-occluding. Solves: coals, glowing ash, star fields, sparkles on water,
 * fireflies frozen in a still.
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {{ colors: number[], count: number, seed?: number, mask?: (x: number, y: number) => number, emis?: [number, number], plus?: number }} o
 *   emis [dim, hot] bytes (60 / 230) · plus: share of hot ones drawn as a 5 px plus (0.15)
 */
export function embers(pb, x, y, w, h, o) {
  const seed = o.seed ?? 0, cols = o.colors, e0 = o.emis ? o.emis[0] : 60, e1 = o.emis ? o.emis[1] : 230, plus = o.plus ?? 0.15;
  const occ0 = pb.occ, emis0 = pb.emis;
  pb.occ = 0;
  let placed = 0;
  for (let i = 0; placed < o.count && i < o.count * 8; i++) {
    const px = x + Math.floor(hash2(i, 1, seed) * w), py = y + Math.floor(hash2(i, 2, seed) * h);
    if (o.mask && hash2(i, 3, seed) >= o.mask(px, py)) continue;
    const heat = Math.pow(hash2(i, 4, seed), 2.2);
    const ci = Math.min(cols.length - 1, Math.floor(heat * cols.length));
    pb.emis = Math.round(e0 + (e1 - e0) * heat);
    const c = cols[ci];
    pb.put(px, py, c);
    if (hash2(i, 5, seed) < 0.5) pb.put(px + 1, py, c); else pb.put(px, py + 1, c);
    if (ci === cols.length - 1 && hash2(i, 6, seed) < plus) { pb.put(px - 1, py, cols[Math.max(0, ci - 1)]); pb.put(px, py - 1, cols[Math.max(0, ci - 1)]); pb.put(px + 1, py, c); pb.put(px, py + 1, c); }
    placed++;
  }
  pb.occ = occ0; pb.emis = emis0;
  return placed;
}
