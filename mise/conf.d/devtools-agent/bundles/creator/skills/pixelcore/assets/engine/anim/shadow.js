// @ts-check
// Soft shadows for figures, cheap: a contact shadow on the ground under the feet, and a figure's shadow thrown on
// the wall behind it by a near point light. Both are translucent dark r.fx shapes depth-tested against the scene, so
// they fall only on what lies behind the figure (the floor, the wall) and never over the figure or a nearer prop.
// Use them with figures drawn at occ 0 (the default): an occ 255 figure next to a point light throws a hard, fully
// black cone over half the room.
//
//   contactShadow(r.fx, x, floorY, w, Z.HERO + 0.004);          // under the feet; lift > 0 while it jumps or flies
//   wallShadow(r.fx, fig, x, y, lamp.x, lamp.y, Z.WALL - 0.004); // the figure's silhouette projected from the lamp
//   floorShadow(r.fx, x, floorY, w, H, fire.x, fire.y, Z.HERO + 0.004); // cast along the floor, away from a low light
//
// contactShadow: `steps` nested ellipses (default 3), each a third of `alpha`, so the core is darkest and the rim is
// a stepped falloff that reads as soft at pixel scale. It shrinks and fades with the lift (height above the ground).
// Only the LOWER half is drawn, from the ground row down: the shadow stays on the floor and never climbs the wall or
// the background that starts above the ground row. `full: true` draws the whole ellipse centred on the ground row:
// for a floor seen from above, with floor behind the feet as well as in front of them.
// wallShadow: every silhouette rect of the figure's display list is projected from the light: a point P lands at
// L + (P − L)·(1 + depth), where depth = (wall distance behind the figure) / (light distance in front of it). Far from
// the light (beyond `reach`) it fades out; a second, larger layer at half strength is the penumbra.
//
// floorShadow: the shadow a figure of height H throws along a side-view floor from a point light: its head's shadow
// lands at x + (x − lx)·H / (hL − H) (hL = the light's height above the floor), so a light overhead gives a short
// shadow under the feet and a low one (a fire, a lamp on the ground) a long one pointing away; capped at `maxLen` × H
// and faded out by `reach`. A tapered band (darker near the feet) over a contact core.
//
// Deterministic, allocation-free per frame (the fx style objects are hoisted and mutated).

import { unitOf } from '../core/scale.js';

const FX_SHADOW = { blend: /** @type {const} */ ('alpha'), lit: false, gain: 1, z: 0 };

/**
 * A soft contact shadow under a figure.
 * @param {{ style: (s: any) => any, ellipse: (x: number, y: number, rx: number, ry: number, c: number, a?: number) => any,
 *   rect?: (x: number, y: number, w: number, h: number, c: number, a?: number) => any }} fx  r.fx (a stand-in without
 *   `rect` gets the whole ellipse)
 * @param {number} x       centre between the feet (world px)
 * @param {number} y       the ground row it stands on (world px): the shadow's top row
 * @param {number} w       shadow width px (≈ 0.8–1.1 × the figure's footprint; a biped ≈ 0.5 H, a quadruped ≈ its body length)
 * @param {number} z       depth: just BEHIND the figure (its z + 0.004), so it hides under the figure's own pixels
 * @param {number} [lift]  height of the feet above the ground, px (jumping, flying): smaller and fainter (default 0)
 * @param {number} [alpha] darkness of the core 0..1 (default 0.5)
 * @param {number} [steps] nested ellipses (default 3)
 * @param {number} [color] default 0x000000 (a dark cool tone reads warmer light around it)
 * @param {boolean} [full] the whole ellipse, centred on the ground row (default false: the lower half, on the floor)
 * @returns {number} ellipses drawn
 */
export function contactShadow(fx, x, y, w, z, lift = 0, alpha = 0.5, steps = 3, color = 0x000000, full = false) {
  const k = Math.max(0, 1 - lift / Math.max(8, w * 1.5));        // fades out by a lift of 1.5 × its width
  if (k <= 0.02 || w < 1) return 0;
  FX_SHADOW.z = z;
  fx.style(FX_SHADOW);
  const rx = w * 0.5 * (0.6 + 0.4 * k), ry = Math.max(1, rx * 0.22), cy = Math.floor(y) + 0.5;
  const n = Math.max(1, steps | 0), a = (alpha * k) / n, gx = Math.floor(x), gy = Math.floor(y);
  for (let i = 0; i < n; i++) {
    const f = 1 - (0.75 * i) / n, ex = Math.max(0.6, rx * f), ey = Math.max(0.6, ry * (1 - (0.5 * i) / n));
    if (full || !fx.rect) { fx.ellipse(gx + 0.5, cy, ex, ey, color, a); continue; }
    // the lower half as rows, the widest on the ground row: row j covers the ellipse at j + 0.5 below its centre line
    for (let j = 0; j < ey; j++) {
      const q = (j + 0.5) / ey;
      if (q >= 1) break;
      const hw = Math.floor(ex * Math.sqrt(1 - q * q));
      fx.rect(gx - hw, gy + j, 2 * hw + 1, 1, color, a);
    }
  }
  return n;
}

/**
 * The figure's shadow thrown on the wall behind it by a point light in front of it: its silhouette projected from the
 * light, translucent, with a penumbra. Call after fig.finish(), with the root the figure is drawn at.
 * @param {{ style: (s: any) => any, rect: (x: number, y: number, w: number, h: number, c: number, a?: number) => any }} fx  r.fx
 * @param {import('./figure.js').Figure} fig
 * @param {number} x @param {number} y     the figure's drawn root
 * @param {number} lx @param {number} ly   the light (world px)
 * @param {number} z                       depth just IN FRONT of the receiving wall (Z.WALL − 0.004): hidden behind
 *                                         everything nearer (the figure, props, the floor)
 * @param {number} [depth]  wall distance behind the figure / light distance in front of it (default 0.6: the shadow is
 *                          1.6× the figure, pushed away from the light)
 * @param {number} [alpha]  core darkness (default 0.55; below ~0.35 the palette snap can swallow it)
 * @param {number} [reach]  px from the light where the shadow has faded out (default 160 as at a 360 px short side:
 *                          it scales with the frame, core/scale.js; a number you pass is px of your frame)
 * @param {number} [color]  default 0x000000
 * @returns {number} rects drawn
 */
export function wallShadow(fx, fig, x, y, lx, ly, z, depth = 0.6, alpha = 0.55, reach = 160 * unitOf(), color = 0x000000) {
  const L = fig.G.list, n = L.nSil || L.n;
  if (!n) return 0;
  const cx = x + fig.G.bb[0] - fig.G.ox + (fig.G.bb[2] - fig.G.bb[0]) / 2, cy = y + fig.G.bb[1] - fig.G.oy + (fig.G.bb[3] - fig.G.bb[1]) / 2;
  const d = Math.hypot(cx - lx, cy - ly), k = 1 - d / reach;
  if (k <= 0.02) return 0;
  FX_SHADOW.z = z;
  fx.style(FX_SHADOW);
  let drawn = 0;
  for (let layer = 0; layer < 2; layer++) {
    const s = 1 + depth * (layer ? 1.25 : 1), a = alpha * (k < 1 ? k : 1) * (layer ? 0.5 : 1);
    for (let i = 0; i < n; i++) {
      const X0 = x + L.rx[i], Y0 = y + L.ry[i], X1 = X0 + L.rw[i], Y1 = Y0 + L.rh[i];
      const a0 = Math.floor(lx + (X0 - lx) * s), a1 = Math.floor(lx + (X1 - lx) * s);
      const b0 = Math.floor(ly + (Y0 - ly) * s), b1 = Math.floor(ly + (Y1 - ly) * s);
      if (a1 > a0 && b1 > b0) { fx.rect(a0, b0, a1 - a0, b1 - b0, color, a); drawn++; }
    }
  }
  return drawn;
}

/**
 * A figure's shadow cast ALONG a side-view floor by a point light (a fire or a low lamp: long, pointing away; a light
 * overhead: short, under the feet). Translucent, depth-tested like contactShadow; call after the figure is drawn.
 * @param {{ style: (s: any) => any, ellipse: (x: number, y: number, rx: number, ry: number, c: number, a?: number) => any,
 *   band: (x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, c: number, a?: number) => any }} fx  r.fx
 * @param {number} x       centre between the feet (world px)
 * @param {number} y       the ground row it stands on
 * @param {number} w       footprint width px (≈ 0.5 H for a biped)
 * @param {number} H       the figure's height px
 * @param {number} lx @param {number} ly   the light (world px)
 * @param {number} z       just behind the figure (its z + 0.004); on a thin floor strip set fx.style({ on }) first (scenes.md §8.25)
 * @param {number} [alpha]  core darkness (default 0.45)
 * @param {number} [reach]  px from the light where it has faded out (default 200 as at a 360 px short side, scaled)
 * @param {number} [maxLen] the longest shadow, × H (default 3)
 * @param {number} [color]  default 0x000000
 * @returns {number} length px of the cast part (0: only the contact core, or out of reach)
 */
export function floorShadow(fx, x, y, w, H, lx, ly, z, alpha = 0.45, reach = 200 * unitOf(), maxLen = 3, color = 0x000000) {
  const d = Math.hypot(x - lx, y - H * 0.5 - ly), k = 1 - d / reach;
  if (k <= 0.02 || w < 1) return 0;
  const kk = k < 1 ? k : 1, hL = y - ly, dx = x - lx, cap = maxLen * H;
  let len = hL > H * 1.02 ? Math.abs(dx) * H / (hL - H) : cap;
  if (len > cap) len = cap;
  if (Math.abs(dx) < 0.5) len = 0;
  FX_SHADOW.z = z;
  fx.style(FX_SHADOW);
  const ry = Math.max(1, w * 0.11), gx = Math.floor(x) + 0.5, gy = Math.floor(y) + 0.5;
  fx.ellipse(gx, gy, Math.max(0.6, w * 0.45), ry, color, alpha * kk * 0.5);       // contact core under the feet
  if (len < 1) return 0;
  const s = dx > 0 ? 1 : -1, tip = gx + s * len;
  fx.band(gx, gy, tip, gy, ry * 2.4, ry * 1.4, color, alpha * kk * 0.55);          // the whole cast, fading by layers
  fx.band(gx, gy, gx + s * len * 0.55, gy, ry * 2.2, ry * 1.8, color, alpha * kk * 0.45);
  return Math.round(len);
}
