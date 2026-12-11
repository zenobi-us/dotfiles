// @ts-check
// paint/ink — FRAMING INK IN TWO OR THREE TONES: the near silhouettes at the edge of a picture (a post with rope
// round it, a coil, a chain and hook, a spray of leaves) drawn in the darkest ink plus one or two inks a step up, so
// the frame has turns, caps and links INSIDE its silhouette and needs no outline to read.
//
//   inkRope(pb, x0, y0, x1, y1, width, o)   a rope / hawser / cable: the body in the darkest ink, its lay as slanted
//                                           turns in the next ink, a sag between its ends
//   inkCoil(pb, x, y, w, h, o)              rope coiled flat or wound round something: stacked turns, each with a
//                                           lighter crown line, the ends of the turns stepping in and out
//   inkPost(pb, x, y, w, h, o)              a post / bollard / pile: a cap wider than the shaft with a light edge on
//                                           its top, bands, an optional rope wound round it (inkCoil)
//   inkChain(pb, x0, y0, x1, y1, o)         chain: links seen face-on (an open ring) and edge-on (a bar) by turns
//   inkLeaves(pb, o)                        a mass of pointed leaves: most in the darkest ink, the ones that face
//                                           the light in the next, gaps between them (the scene shows through)
//   inkForm(pb, x, y, w, h, o)              tone INSIDE a silhouette that is already painted: an inner band a few px
//                                           in from the edge that faces the light, broken into dashes — a turned
//                                           edge, never an outline (the outermost px stay the darkest ink)
//
// THE TONES ARE UNLIT: every px is written with a flat normal and `inks` = [darkest, +1, +2] are final picture tones,
// not albedo for the key to model (pick them from the dark end of your palette, 4–8 % apart in value; the third is
// used sparingly: cap edges, a few leaves). Two ways to show them unlit:
//   * on a layer just past the framing line (z 0.19–0.22, `fgLight` at its default .1): the key barely reaches it, so
//     the three inks stay three dark tones; add them to the palette. Paint with occ 0.
//   * with `emis` (4–10): the px carry their own light, for a scene whose foreground light would otherwise flatten or
//     tint them. Keep it low: ink never blooms.
// Inside the engine's flat framing band (z under env.frame's z) every px becomes ONE colour: detail painted there does
// not show, so these painters belong just behind that line (or move the line: env.frame { color, z: 0.1 }).
// Baked, a pure function of the arguments and the seed.

import { hash2 } from '../core/rng.js';
import { scaleOf } from '../core/scale.js';

/** the Scale a painter's px defaults go through: `o.unit` (a k, [w, h] or a Scale), the buffer's own view, or the
 *  ambient frame (core/scale.js). Defaults are written as at 640 × 360; a size you pass is px of your own buffer.
 *  @param {any} pb @param {any} o */
const SC = (pb, o) => scaleOf(o && o.unit !== undefined && o.unit !== null ? o.unit : pb);

/** unlit option of every painter here: the brush's material becomes the unlit row; returns the id to restore
 * @param {import('../gfx/pixelbuf.js').PixelBuf} pb @returns {number} */
function unlitOn(pb) { const m = pb.matId | 0; pb.brush({ mat: UNLIT }); return m; }
const UNLIT = Object.freeze({ unlit: true });

/** @typedef {import('../gfx/pixelbuf.js').PixelBuf} PixelBuf */
/** @typedef {{ inks: ArrayLike<number>, emis?: number, seed?: number }} InkBase
 *   inks [darkest, +1, +2?] final tones (a missing third = the second) · emis 0..255 the px's own light (0) */

const ink = (/** @type {ArrayLike<number>} */ inks, /** @type {number} */ i) => inks[Math.min(inks.length - 1, Math.max(0, i))];
/** set the flat, unlit brush; returns what to restore */
function begin(/** @type {PixelBuf} */ pb, /** @type {InkBase} */ o) {
  if (!o.inks || !o.inks.length) throw new Error('paint/ink: inks needs [darkest, +1, +2] (final tones from the dark end of your palette)');
  const s = [pb.nx, pb.ny, pb.emis];
  pb.nx = 128; pb.ny = 128; if (o.emis !== undefined) pb.emis = o.emis & 255;
  return s;
}
const end = (/** @type {PixelBuf} */ pb, /** @type {number[]} */ s) => { pb.nx = s[0]; pb.ny = s[1]; pb.emis = s[2]; };

/**
 * A ROPE from (x0, y0) to (x1, y1), `width` px thick, hanging `sag` px in the middle: the body in inks[0], its LAY as
 * slanted turns every `turn` px in inks[1] (each a short diagonal stroke across the rope, on the side toward `light`),
 * and with `fray` a few loose ends. Reads as twisted rope at 3 px and up; under 3 px it is a line with dashes.
 * Solves: mooring lines, hawsers, cables, vines, braided cord, a whip, a tail.
 * @param {PixelBuf} pb @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 @param {number} width px
 * @param {InkBase & { sag?: number, turn?: number, light?: number, fray?: number }} o
 *   sag px (0) · turn px between turns (width + 1, at least 3) · light −1 | 1 the side of the rope the turns sit on
 *   (−1: its upper / left side) · fray loose ends (0)
 * @returns {number} px written
 */
export function inkRope(pb, x0, y0, x1, y1, width, o) {
  // unlit: true = the px keep their albedo as the final tone (gfx/material.js): no light washes them, no toe lifts them
  const _um = o && /** @type {any} */ (o).unlit ? unlitOn(pb) : -1;
  try {
  const st = begin(pb, o), inks = o.inks, seed = o.seed ?? 0, sag = o.sag ?? 0, wd = Math.max(1, Math.round(width));
  const turn = Math.max(3, Math.round(o.turn ?? wd + 1)), side = (o.light ?? -1) > 0 ? 1 : -1;
  const len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(len * 1.5));
  let count = 0, run = 0, lx = x0, ly = y0;
  for (let i = 0; i <= n; i++) {
    const t = i / n, cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t + sag * 4 * t * (1 - t);
    const dx = cx - lx, dy = cy - ly, dl = Math.hypot(dx, dy) || 1;
    run += i ? dl : 0; lx = cx; ly = cy;
    // across the rope: straight down for a rope that runs sideways, sideways for one that hangs
    const steep = Math.abs(y1 - y0) + Math.abs(sag) * 2 > Math.abs(x1 - x0);
    const ph = run % turn, k = Math.floor(run / turn);
    for (let q = 0; q < wd; q++) {
      const off = q - (wd - 1) / 2, px = Math.round(steep ? cx + off : cx), py = Math.round(steep ? cy : cy + off);
      // a turn: a diagonal stroke that crosses the rope as it advances, kept off the two outer px on a thick rope
      const inner = wd < 4 || (q > 0 && q < wd - 1), on = wd >= 2 && inner && Math.abs(ph - (side > 0 ? wd - 1 - q : q) * (turn / (wd + 1)) - 0.5) < 0.9;
      pb.put(px, py, on ? ink(inks, hash2(k, 3, seed) < 0.18 ? 2 : 1) : ink(inks, 0)); count++;
    }
  }
  for (let f = 0; f < (o.fray ?? 0); f++) {
    const t = hash2(f, 5, seed), cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t + sag * 4 * t * (1 - t), L = 2 + ((hash2(f, 6, seed) * 3) | 0);
    for (let q = 0; q < L; q++) { pb.put(Math.round(cx + q * (hash2(f, 7, seed) < 0.5 ? -1 : 1)), Math.round(cy + wd / 2 + q), ink(inks, 0)); count++; }
  }
  end(pb, st);
  return count;
  } finally { if (_um >= 0) pb.matId = _um; }
}

/**
 * ROPE COILED: `turns` stacked turns filling the box (x, y, w, h), each a band with rounded ends that steps in or out
 * a px or two from the one below (a coil is never a block), its crown a line in inks[1] on the side toward `light`
 * broken by the rope's lay, the gap between two turns left in inks[0]. With `round` the turns bulge (a coil lying on
 * the ground, wider in the middle of its height); without, they are straight (rope wound round a post).
 * Solves: a coil of rope or hose, windings round a bollard or a drum, stacked rings, a spring, a turban.
 * @param {PixelBuf} pb @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {InkBase & { turns?: number, round?: number, light?: number, lay?: number }} o
 *   turns (h / 4, at least 2) · round px the middle turns stand out past the top and bottom ones (0) · light −1 | 1 the
 *   end the crown line starts from (−1 left) · lay px between the breaks of the crown line (5)
 * @returns {number} px written
 */
export function inkCoil(pb, x, y, w, h, o) {
  // unlit: true = the px keep their albedo as the final tone (gfx/material.js): no light washes them, no toe lifts them
  const _um = o && /** @type {any} */ (o).unlit ? unlitOn(pb) : -1;
  try {
  const st = begin(pb, o), inks = o.inks, seed = o.seed ?? 0;
  x = Math.round(x); y = Math.round(y); w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
  const turns = Math.max(2, Math.round(o.turns ?? h / 4)), round = o.round ?? 0, lay = Math.max(3, Math.round(o.lay ?? SC(pb, o).px(5, 3))), side = (o.light ?? -1) > 0 ? 1 : -1;
  let count = 0;
  for (let k = 0; k < turns; k++) {
    const ya = y + Math.round((k * h) / turns), yb = y + Math.round(((k + 1) * h) / turns), th = yb - ya;
    const u = turns > 1 ? (k + 0.5) / turns * 2 - 1 : 0, bulge = Math.round(round * (1 - u * u)), jog = Math.round((hash2(k, 11, seed) - 0.5) * 3);
    const xa = x - bulge + jog, xb = x + w + bulge + jog;
    for (let py = ya; py < yb; py++) {
      const r = py - ya, inset = th >= 3 && (r === 0 || r === th - 1) ? 1 : 0;                  // rounded ends
      for (let px = xa + inset; px < xb - inset; px++) {
        // the crown: the second row of a turn (the first when it is thin), from the light's end, broken by the lay
        const crown = r === (th >= 3 ? 1 : 0) && (side < 0 ? px - xa : xb - 1 - px) < (xb - xa) * (0.55 + 0.3 * hash2(k, 12, seed))
          && (px + k * 2) % lay !== 0 && px > xa + inset && px < xb - inset - 1;
        const gapRow = th >= 2 && r === th - 1 && k < turns - 1;
        pb.put(px, py, crown ? ink(inks, hash2(px >> 2, k, seed + 13) < 0.12 ? 2 : 1) : ink(inks, gapRow ? 0 : 0)); count++;
      }
    }
  }
  end(pb, st);
  return count;
  } finally { if (_um >= 0) pb.matId = _um; }
}

/**
 * A POST: a shaft `w` px wide and `h` px high standing on (x, y) = the middle of its foot, under a CAP `cap` px high
 * and `over` px wider on each side with a light top edge (inks[2] on the half toward `light`, inks[1] on the rest),
 * a shade row under the cap, `bands` rings round the shaft (a row of inks[1] broken at the far side), a light line
 * down the shaft's edge toward the light, and with `rope` > 0 that many px of rope wound round it under the cap
 * (inkCoil, standing out a px each side).
 * Solves: bollards, piles, fence and gate posts, a capstan, a chimney, a newel, a totem.
 * @param {PixelBuf} pb @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {InkBase & { cap?: number, over?: number, bands?: number, rope?: number, light?: number, taper?: number }} o
 *   cap px (3; 0 = none) · over px (2) · bands (1) · rope px of winding (0) · light −1 | 1 (−1) · taper px the shaft
 *   narrows toward the top on each side (0)
 * @returns {[number, number, number, number]} box x0, y0, x1, y1
 */
export function inkPost(pb, x, y, w, h, o) {
  // unlit: true = the px keep their albedo as the final tone (gfx/material.js): no light washes them, no toe lifts them
  const _um = o && /** @type {any} */ (o).unlit ? unlitOn(pb) : -1;
  try {
  const st = begin(pb, o), inks = o.inks, seed = o.seed ?? 0, side = (o.light ?? -1) > 0 ? 1 : -1;
  w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h)); x = Math.round(x); y = Math.round(y);
  const cap = Math.min(h - 1, Math.max(0, Math.round(o.cap ?? SC(pb, o).px(3)))), over = Math.round(o.over ?? 2), bands = Math.max(0, Math.round(o.bands ?? 1));
  const rope = Math.max(0, Math.round(o.rope ?? 0)), taper = o.taper ?? 0, top = y - h, xl = x - (w >> 1);
  for (let j = cap; j < h; j++) {
    const tp = Math.round(taper * (1 - (j - cap) / Math.max(1, h - cap))), a = xl + tp, b = xl + w - tp;
    for (let px = a; px < b; px++) {
      // a line of the next ink one px in from the edge toward the light, broken here and there
      const edge = w >= 5 && px === (side < 0 ? a + 1 : b - 2) && hash2(j >> 2, 21, seed) > 0.25 && j > cap + 1;
      pb.put(px, top + j, edge ? ink(inks, 1) : ink(inks, 0));
    }
  }
  for (let k = 0; k < bands; k++) {
    const by = top + cap + Math.round((h - cap) * ((k + 0.6 + 0.3 * hash2(k, 22, seed)) / (bands + 0.5)));
    if (by >= y - 1) continue;
    for (let px = xl - 1; px < xl + w + 1; px++) { const far = side < 0 ? px > xl + w * 0.7 : px < xl + w * 0.3; pb.put(px, by, far ? ink(inks, 0) : ink(inks, 1)); pb.put(px, by + 1, ink(inks, 0)); }
  }
  if (rope > 0) inkCoil(pb, xl - 1, top + cap + 2, w + 2, Math.min(rope, h - cap - 3), { inks, seed: seed + 5, light: side, emis: o.emis });
  if (cap > 0) for (let j = 0; j < cap; j++) {
    const inset = j === 0 && cap >= 3 ? 1 : 0;
    for (let px = xl - over + inset; px < xl + w + over - inset; px++) {
      const lit = side < 0 ? px < x : px >= x;
      pb.put(px, top + j, j === 0 ? ink(inks, lit ? 2 : 1) : ink(inks, j === 1 && cap >= 3 && lit ? 1 : 0));
    }
  }
  end(pb, st);
  return [xl - over - 1, top, xl + w + over, y - 1];
  } finally { if (_um >= 0) pb.matId = _um; }
}

/**
 * A CHAIN from (x0, y0) to (x1, y1): links `link` px long and `width` px across, by turns seen FACE-ON (an open ring:
 * its rim in inks[0], the hole left as it was, a glint of inks[1] on the rim toward `light`) and EDGE-ON (a bar of
 * inks[0], 2 px narrower, with a px of inks[1]); `sag` px of hang. A chain is never a dotted line.
 * Solves: anchor and hoist chains, a hook's chain, a lamp's chain, shackles, a necklace, tracks seen edge-on.
 * @param {PixelBuf} pb @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1
 * @param {InkBase & { link?: number, width?: number, sag?: number, light?: number }} o
 *   link px (6) · width px (4) · sag px (0) · light −1 | 1 (−1)
 * @returns {number} links drawn
 */
export function inkChain(pb, x0, y0, x1, y1, o) {
  // unlit: true = the px keep their albedo as the final tone (gfx/material.js): no light washes them, no toe lifts them
  const _um = o && /** @type {any} */ (o).unlit ? unlitOn(pb) : -1;
  try {
  const st = begin(pb, o), inks = o.inks, link = Math.max(4, Math.round(o.link ?? SC(pb, o).px(6, 4))), wd = Math.max(3, Math.round(o.width ?? SC(pb, o).px(4, 3)));
  const sag = o.sag ?? 0, side = (o.light ?? -1) > 0 ? 1 : -1, len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(len / (link - 1)));
  const steep = Math.abs(y1 - y0) >= Math.abs(x1 - x0);
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n, cx = Math.round(x0 + (x1 - x0) * t), cy = Math.round(y0 + (y1 - y0) * t + sag * 4 * t * (1 - t));
    const face = (k & 1) === 0, hl = link / 2, hw = (face ? wd : Math.max(1, wd - 2)) / 2;
    for (let a = -Math.ceil(hl); a <= Math.ceil(hl); a++) for (let b = -Math.ceil(hw); b <= Math.ceil(hw); b++) {
      const u = a / hl, v = b / hw, d = u * u + v * v;
      if (d > 1.05) continue;
      const rim = !face || d > 0.3 || wd < 4;
      if (!rim) continue;                                                                    // the hole of a face-on link
      const px = steep ? cx + b : cx + a, py = steep ? cy + a : cy + b;
      const glint = (steep ? b * side : b * -1) > 0 && Math.abs(u) < 0.45 && (face ? d > 0.3 : true) && hw >= 1;
      pb.put(px, py, glint && (b === Math.ceil(hw) * (steep ? side : -1) || !face) ? ink(inks, 1) : ink(inks, 0));
    }
  }
  end(pb, st);
  return n;
  } finally { if (_um >= 0) pb.matId = _um; }
}

/**
 * A MASS OF POINTED LEAVES filling an ellipse (x, y, rx, ry): `count` leaves (by area) of `leaf` px, each a pointed
 * blade lying along the mass's own flow (away from its `root` point) with its own turn, placed at a least distance so
 * gaps stay open at the rim (the scene shows through: never a round blob). Most are inks[0]; the leaves that lie on
 * the side toward `light` take inks[1], a few of those inks[2], so the mass has a light side made of whole leaves.
 * Solves: a bough or bush at a corner of the frame, hanging vines, fern heads, a thatch edge, feathers, reeds.
 * @param {PixelBuf} pb
 * @param {InkBase & { x: number, y: number, rx: number, ry: number, leaf?: ArrayLike<number>, count?: number, root?: ArrayLike<number>,
 *   light?: ArrayLike<number>, lit?: number }} o
 *   leaf [length, width] px ([8, 3]) · count (the area / 14) · root [x, y] the point the leaves grow away from (the
 *   middle of the top edge) · light direction TOWARD the light ([-0.6, -0.8]) · lit share of the leaves in the lighter
 *   inks (0.35)
 * @returns {number} leaves drawn
 */
export function inkLeaves(pb, o) {
  // unlit: true = the px keep their albedo as the final tone (gfx/material.js): no light washes them, no toe lifts them
  const _um = o && /** @type {any} */ (o).unlit ? unlitOn(pb) : -1;
  try {
  const st = begin(pb, o), inks = o.inks, seed = o.seed ?? 0, S_ = SC(pb, o), lf = o.leaf ?? [S_.px(8, 4), S_.px(3, 2)], L = lf[0], Wd = lf[1];
  const n = Math.max(1, Math.round(o.count ?? (Math.PI * o.rx * o.ry) / (14 * S_.k * S_.k))), root = o.root ?? [o.x, o.y - o.ry];
  const li = o.light ?? [-0.6, -0.8], ll = Math.hypot(li[0], li[1]) || 1, lx = li[0] / ll, ly = li[1] / ll, litShare = o.lit ?? 0.35;
  let drawn = 0;
  // dark leaves first, the lighter ones over them: two passes
  for (let pass = 0; pass < 2; pass++) for (let k = 0; k < n; k++) {
    const a = hash2(k, 31, seed) * Math.PI * 2, r = Math.sqrt(hash2(k, 32, seed)), cx = o.x + Math.cos(a) * r * o.rx, cy = o.y + Math.sin(a) * r * o.ry;
    // how far toward the light this leaf sits in the mass: the lit share is the leaves on that side, with a ragged limit
    const toward = ((cx - o.x) / o.rx) * lx + ((cy - o.y) / o.ry) * ly + (hash2(k, 33, seed) - 0.5) * 0.5;
    const tone = toward > 1 - litShare * 2 ? (hash2(k, 34, seed) < 0.22 ? 2 : 1) : 0;
    if ((tone > 0) !== (pass === 1)) continue;
    let dx = cx - root[0], dy = cy - root[1];
    const dl = Math.hypot(dx, dy) || 1, tw = (hash2(k, 35, seed) - 0.5) * 1.5, ca = Math.cos(tw), sa = Math.sin(tw);
    dx /= dl; dy /= dl;
    const ux = dx * ca - dy * sa, uy = dx * sa + dy * ca, len = L * (0.7 + 0.6 * hash2(k, 36, seed));
    pb.poly([[cx - ux * len * 0.5, cy - uy * len * 0.5], [cx - uy * Wd * 0.5, cy + ux * Wd * 0.5], [cx + ux * len * 0.5, cy + uy * len * 0.5 + len * 0.08],
      [cx + uy * Wd * 0.5, cy - ux * Wd * 0.5]], ink(inks, tone));
    drawn++;
  }
  end(pb, st);
  return drawn;
  } finally { if (_um >= 0) pb.matId = _um; }
}

/**
 * TONE INSIDE A SILHOUETTE that is already painted: in the rect, every painted px whose depth lies in zMin..zMax and
 * that sits `inset` … `inset + width` px in from the edge that faces `light` becomes inks[1] (a share `glint` of the
 * runs inks[2]), in dashes `dash` px long with gaps — the turned edge of a beam, a rock, a hull. The outermost `inset`
 * px stay as they were, so the silhouette keeps its darkest ink against the scene: an inner form line, NOT an outline.
 * Px that are not one of the inks' darkest tone (already detailed) are left alone unless `any`.
 * @param {PixelBuf} pb @param {number} x @param {number} y @param {number} w @param {number} h
 * @param {InkBase & { light?: ArrayLike<number>, inset?: number, width?: number, dash?: number, gap?: number, glint?: number,
 *   zMin?: number, zMax?: number, any?: boolean }} o
 *   light direction TOWARD the light ([-0.6, -0.8]) · inset px (2) · width px (1) · dash px (7) · gap share of the dashes
 *   left out (0.35) · glint (0.15)
 * @returns {number} px changed
 */
export function inkForm(pb, x, y, w, h, o) {
  // unlit: true = the px keep their albedo as the final tone (gfx/material.js): no light washes them, no toe lifts them
  const _um = o && /** @type {any} */ (o).unlit ? unlitOn(pb) : -1;
  try {
  if (!o.inks || !o.inks.length) throw new Error('paint/ink: inks needs [darkest, +1, +2] (final tones from the dark end of your palette)');
  const inks = o.inks, seed = o.seed ?? 0, li = o.light ?? [-0.6, -0.8], inset = Math.max(1, Math.round(o.inset ?? 2)), wd = Math.max(1, Math.round(o.width ?? 1));
  const dash = Math.max(2, Math.round(o.dash ?? SC(pb, o).px(7, 2))), gap = o.gap ?? 0.35, glint = o.glint ?? 0.15;
  const sx = li[0] < -0.3 ? -1 : li[0] > 0.3 ? 1 : 0, sy = li[1] < -0.3 ? -1 : li[1] > 0.3 ? 1 : 0;
  if (!sx && !sy) return 0;
  const zb0 = o.zMin === undefined ? 1 : Math.max(1, Math.round(o.zMin * 255)), zb1 = o.zMax === undefined ? 255 : Math.round(o.zMax * 255);
  const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y)), x1 = Math.min(pb.w, Math.round(x + w)), y1 = Math.min(pb.h, Math.round(y + h));
  const u = pb.aux, a = pb.albedo, PW = pb.w, base = inks[0];
  const mine = (/** @type {number} */ px, /** @type {number} */ py) => { if (px < 0 || py < 0 || px >= pb.w || py >= pb.h) return false; const z = u[(py * PW + px) * 4]; return z !== 0 && z >= zb0 && z <= zb1; };
  /** @type {number[]} */ const hits = [];
  for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) {
    if (!mine(px, py)) continue;
    const q = (py * PW + px) * 4;
    if (!o.any && ((a[q] << 16) | (a[q + 1] << 8) | a[q + 2]) !== base) continue;
    // distance to the edge toward the light: the first px that is not ours along (sx, sy)
    let d = 0;
    while (d <= inset + wd && mine(px + sx * (d + 1), py + sy * (d + 1))) d++;
    if (d < inset || d >= inset + wd) continue;
    if (!mine(px - 1, py) || !mine(px + 1, py) || !mine(px, py - 1) || !mine(px, py + 1) || !mine(px + sx, py + sy)) continue;   // never the outline itself
    // dashes run ALONG the edge: index them across the light's direction
    const along = sx && sy ? px - py * sx * sy : sx ? py : px, k = Math.floor(along / dash);
    if (hash2(k, 41, seed) < gap || along - k * dash === dash - 1) continue;
    hits.push(q, hash2(k, 42, seed) < glint ? 2 : 1);
  }
  for (let i = 0; i < hits.length; i += 2) {
    const q = hits[i], c = ink(inks, hits[i + 1]);
    a[q] = (c >> 16) & 255; a[q + 1] = (c >> 8) & 255; a[q + 2] = c & 255; u[q + 2] = 128; u[q + 3] = 128;
    if (o.emis !== undefined) u[q + 1] = o.emis & 255;
  }
  return hits.length >> 1;
  } finally { if (_um >= 0) pb.matId = _um; }
}
